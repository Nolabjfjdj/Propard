import PropardIcon from './PropardIcon';
import { useEffect, useRef, useState } from 'react';
import socket from '../socket';
import { API_URL } from '../utils/api';
import { startMobileScreenCapture } from '../utils/mobileScreenCapture';

const POSITION_STORAGE_KEY = 'propard_group_voice_call_position';

const getIceServers = async (token) => {
  const endpoint = `${API_URL}/api/turn-credentials`;

  const stunServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ];

  try {
    const res = await fetch(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });

    const contentType = res.headers.get('content-type') || '';
    const raw = await res.text();

    if (!res.ok || !contentType.includes('application/json')) {
      throw new Error(`Réponse TURN invalide (${res.status})`);
    }

    const data = JSON.parse(raw);
    const iceServers = Array.isArray(data) ? data : (data.iceServers || data);

    if (!Array.isArray(iceServers)) {
      throw new Error('Liste ICE servers invalide');
    }

    return [...stunServers, ...iceServers];
  } catch (err) {
    console.error('Repli sur STUN seul:', err);
    return stunServers;
  }
};

const normalizeId = value => value?.toString();

export default function GroupVoiceCall({
  group,
  userId,
  token,
  onClose,
  friendNicknames = new Map(),
  incomingCall = false,
  callId: initialCallId = null,
  videoCall = false,
  hideIp = false
}) {
  const myId = normalizeId(userId);
  const groupId = normalizeId(group?._id);

  const [status, setStatus] = useState(
    incomingCall ? 'incoming' : 'calling'
  );
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(videoCall);
  const [mirrorEnabled, setMirrorEnabled] = useState(true);
  const [cameraFacingMode, setCameraFacingMode] = useState('user');
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenShareSettingsOpen, setScreenShareSettingsOpen] = useState(false);
  const [screenShareError, setScreenShareError] = useState('');
  const [screenShareSettings, setScreenShareSettings] = useState({ width: 2560, height: 1440, fps: 60, automatic: true, audio: true });
  const [remoteStreams, setRemoteStreams] = useState(new Map());
  const [viewingStreamId, setViewingStreamId] = useState(null);
  const remoteViewerRef = useRef(null);
  const [participants, setParticipants] = useState([]);
  const [windowPosition, setWindowPosition] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');

  const peersRef = useRef(new Map());
  const pendingCandidatesRef = useRef(new Map());
  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteAudioRef = useRef(new Map());
  const remoteMediaStreamsRef = useRef(new Map());
  const screenShareRef = useRef(null);
  const timerRef = useRef(null);
  const timerStartedRef = useRef(false);
  const callStartedAtRef = useRef(null);
  const closedRef = useRef(false);
  const callIdRef = useRef(initialCallId);
  const acceptedRef = useRef(!incomingCall);
  const joinedRef = useRef(false);
  const localReadyRef = useRef(false);
  const iceServersRef = useRef(null);
  const restartingRef = useRef(new Set());
  const cardRef = useRef(null);
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startLeft: 0,
    startTop: 0
  });

  const groupName =
    group?.name?.trim() || 'Appel de groupe';

  const getMember = id =>
    group?.members?.find(
      member => normalizeId(member?._id || member?.userId) === normalizeId(id)
    );

  const getMemberName = id => {
    const member = getMember(id);
    return (
      friendNicknames.get(normalizeId(id))?.trim() ||
      member?.nickname?.trim() ||
      member?.displayName?.trim() ||
      member?.username ||
      'Membre'
    );
  };

  const getMemberAvatar = id => getMember(id)?.avatar;

  const startTimer = (serverStartedAt = null) => {
    if (serverStartedAt) {
      const timestamp = Number(serverStartedAt);
      if (Number.isFinite(timestamp)) {
        callStartedAtRef.current = timestamp;
        setDuration(Math.max(0, Math.floor((Date.now() - timestamp) / 1000)));
      }
    }

    if (timerStartedRef.current) return;
    timerStartedRef.current = true;
    timerRef.current = setInterval(() => {
      if (callStartedAtRef.current) {
        setDuration(
          Math.max(0, Math.floor((Date.now() - callStartedAtRef.current) / 1000))
        );
      }
    }, 1000);
  };

  const formatDuration = seconds => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const clampWindowPosition = (left, top) => {
    const card = cardRef.current;
    const width = card?.offsetWidth || 330;
    const height = card?.offsetHeight || 240;
    const margin = 10;

    return {
      x: Math.min(Math.max(left, margin), Math.max(margin, window.innerWidth - width - margin)),
      y: Math.min(Math.max(top, margin), Math.max(margin, window.innerHeight - height - margin))
    };
  };

  const saveWindowPosition = position => {
    try {
      localStorage.setItem(
        POSITION_STORAGE_KEY,
        JSON.stringify(position)
      );
    } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
  };

  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem(POSITION_STORAGE_KEY) || 'null'
      );

      if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') {
        setWindowPosition(clampWindowPosition(saved.x, saved.y));
        return;
      }
    } catch (error) { console.warn('Opération ignorée:', error?.message || error); }

    const width = cardRef.current?.offsetWidth || 330;
    const height = cardRef.current?.offsetHeight || 240;
    setWindowPosition(
      clampWindowPosition(
        window.innerWidth - width - 20,
        window.innerHeight - height - 20
      )
    );
  }, []);

  useEffect(() => {
    const onResize = () => {
      setWindowPosition(prev => {
        if (!prev) return prev;
        const next = clampWindowPosition(prev.x, prev.y);
        saveWindowPosition(next);
        return next;
      });
    };

    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleDragStart = event => {
    if (event.target.closest?.('button') || !windowPosition) return;
    if (!['mouse', 'touch', 'pen'].includes(event.pointerType)) return;

    event.preventDefault();
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: windowPosition.x,
      startTop: windowPosition.y
    };
    setIsDragging(true);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
  };

  const handleDragMove = event => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    event.preventDefault();
    setWindowPosition(
      clampWindowPosition(
        drag.startLeft + event.clientX - drag.startX,
        drag.startTop + event.clientY - drag.startY
      )
    );
  };

  const handleDragEnd = event => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;

    dragRef.current.active = false;
    setIsDragging(false);

    setWindowPosition(current => {
      if (current) saveWindowPosition(current);
      return current;
    });

    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
  };

  const ensureLocalStream = async () => {
    if (localStreamRef.current) return localStreamRef.current;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: videoCall
    });

    if (closedRef.current) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('Appel fermé');
    }

    localStreamRef.current = stream;

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }

    return stream;
  };

  const getIceConfig = async () => {
    if (!iceServersRef.current) {
      iceServersRef.current = await getIceServers(token);
    }

    return {
      iceServers: iceServersRef.current
    };
  };

  const clearPending = peerId => {
    pendingCandidatesRef.current.delete(normalizeId(peerId));
  };

  const addPendingCandidates = async (peerId, peer) => {
    const id = normalizeId(peerId);
    const pending = pendingCandidatesRef.current.get(id) || [];

    for (const candidate of pending) {
      try {
        await peer.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.error('ICE candidate en attente invalide:', err);
      }
    }

    clearPending(id);
  };

  const attachRemoteStream = (peerId, stream) => {
    const id = normalizeId(peerId);
    if (!id || !stream) return;

    let audio = remoteAudioRef.current.get(id);
    if (!audio) {
      audio = new Audio();
      audio.autoplay = true;
      audio.playsInline = true;
      remoteAudioRef.current.set(id, audio);
    }

    audio.srcObject = stream;
    audio.play().catch(() => {});

    setRemoteStreams(prev => {
      const next = new Map(prev);
      next.set(id, stream);
      return next;
    });
  };

  const createPeer = async peerId => {
    const id = normalizeId(peerId);
    if (!id || id === myId || closedRef.current) return null;

    const existing = peersRef.current.get(id);
    if (existing) return existing;

    const config = await getIceConfig();
    const hasTurnServer = config.some(server => {
      const urls = Array.isArray(server.urls) ? server.urls : [server.urls];
      return urls.some(url => typeof url === 'string' && (url.startsWith('turn:') || url.startsWith('turns:')));
    });
    if (hideIp && !hasTurnServer) {
      throw new Error('Le masquage de ton IP nécessite un serveur TURN disponible.');
    }
    const peer = new RTCPeerConnection({
      iceServers: config,
      iceTransportPolicy: hideIp ? 'relay' : 'all'
    });
    if (!videoCall && typeof peer.addTransceiver === 'function') {
      peer.addTransceiver('video', { direction: 'sendrecv' });
    }

    peersRef.current.set(id, peer);

    const stream = await ensureLocalStream();
    stream.getTracks().forEach(track => peer.addTrack(track, stream));

    peer.onicecandidate = event => {
      if (!event.candidate || closedRef.current || !callIdRef.current) return;

      socket.emit('groupCallIceCandidate', {
        groupId,
        callId: callIdRef.current,
        receiverId: id,
        candidate: event.candidate
      });
    };

    peer.ontrack = event => {
      if (closedRef.current) return;
      let stream = event.streams?.[0] || remoteMediaStreamsRef.current.get(id);
      if (!stream) stream = new MediaStream();
      remoteMediaStreamsRef.current.set(id, stream);
      if (event.track && !stream.getTracks().some(track => track.id === event.track.id)) {
        stream.addTrack(event.track);
      }
      if (event.track?.kind === 'video') {
        const refreshRemoteStreams = () => setRemoteStreams(previous => new Map(previous));
        event.track.addEventListener('unmute', refreshRemoteStreams);
        event.track.addEventListener('mute', refreshRemoteStreams);
        event.track.addEventListener('ended', refreshRemoteStreams);
      }
      attachRemoteStream(id, stream);
    };

    peer.oniceconnectionstatechange = () => {
      const state = peer.iceConnectionState;

      if (state === 'connected' || state === 'completed') {
        startTimer(callStartedAtRef.current);
        setStatus('connected');
      }

      if (
        state === 'failed' &&
        acceptedRef.current &&
        !closedRef.current &&
        !restartingRef.current.has(id)
      ) {
        restartPeerIce(id).catch(err =>
          console.error('ICE restart groupe:', err)
        );
      }
    };

    return peer;
  };

  const startPeerOffer = async peerId => {
    const id = normalizeId(peerId);
    if (!id || id === myId || closedRef.current || !callIdRef.current) return;

    const peer = await createPeer(id);
    if (!peer || closedRef.current) return;

    try {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);

      if (closedRef.current) return;

      socket.emit('groupCallOffer', {
        groupId,
        callId: callIdRef.current,
        receiverId: id,
        offer
      });
    } catch (err) {
      console.error('Création offer groupe:', err);
    }
  };

  const ensurePeersForParticipants = async list => {
    if (!acceptedRef.current || closedRef.current) return;

    const ids = list
      .map(item => normalizeId(item))
      .filter(id => id && id !== myId);

    for (const id of ids) {
      await createPeer(id);

      /*
       * Une seule extrémité crée l'offer.
       * Cela évite les "glare" WebRTC quand plusieurs
       * membres rejoignent le groupe en même temps.
       */
      if (myId < id) {
        const peer = peersRef.current.get(id);
        if (
          peer &&
          peer.signalingState === 'stable' &&
          !peer.localDescription
        ) {
          await startPeerOffer(id);
        }
      }
    }
  };

  const acceptCall = async () => {
    try {
      setError('');
      acceptedRef.current = true;
      setStatus('calling');

      await ensureLocalStream();
      localReadyRef.current = true;

      if (!callIdRef.current) {
        throw new Error('Appel de groupe invalide.');
      }

      socket.emit('groupCallJoin', {
        groupId,
        callId: callIdRef.current
      });

      joinedRef.current = true;
    } catch (err) {
      console.error('Acceptation appel groupe:', err);
      setError(
        err?.name === 'NotAllowedError'
          ? 'Accès au microphone refusé.'
          : 'Impossible d’accéder au microphone.'
      );
      setStatus('error');
    }
  };

  const declineCall = () => {
    if (callIdRef.current) {
      socket.emit('groupCallLeave', {
        groupId,
        callId: callIdRef.current
      });
    }
    cleanup();
    onClose();
  };

  const cleanup = () => {
    if (closedRef.current) return;
    closedRef.current = true;

    clearInterval(timerRef.current);
    timerRef.current = null;
    timerStartedRef.current = false;

    if (screenShareRef.current) {
      screenShareRef.current.stream.getTracks().forEach(track => track.stop());
      screenShareRef.current.audioContext?.close().catch(() => {});
      screenShareRef.current = null;
    }

    for (const peer of peersRef.current.values()) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.oniceconnectionstatechange = null;
      try { peer.close(); } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
    }

    peersRef.current.clear();
    remoteMediaStreamsRef.current.clear();
    pendingCandidatesRef.current.clear();
    restartingRef.current.clear();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }

    for (const audio of remoteAudioRef.current.values()) {
      try { audio.pause(); } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
      audio.srcObject = null;
    }
    remoteAudioRef.current.clear();
    setRemoteStreams(new Map());
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
  };

  const hangUp = () => {
    if (callIdRef.current) {
      socket.emit('groupCallLeave', {
        groupId,
        callId: callIdRef.current
      });
    }
    cleanup();
    onClose();
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    const tracks = stream.getVideoTracks();
    if (!tracks.length) return;

    const nextEnabled = !cameraEnabled;
    tracks.forEach(track => {
      track.enabled = nextEnabled;
    });

    setCameraEnabled(nextEnabled);
  };

  const toggleMirror = () => setMirrorEnabled(value => !value);

  const switchCamera = async () => {
    const currentStream = localStreamRef.current;
    if (!currentStream || isScreenSharing) return;
    const nextFacingMode = cameraFacingMode === 'user' ? 'environment' : 'user';
    let replacementStream;
    try {
      replacementStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: nextFacingMode } }
      });
      const replacementTrack = replacementStream.getVideoTracks()[0];
      if (!replacementTrack) throw new Error('Caméra indisponible');
      const oldTrack = currentStream.getVideoTracks()[0];
      for (const peer of peersRef.current.values()) {
        const sender = peer.getSenders().find(item => item.track?.kind === 'video') ||
          peer.getTransceivers().find(item => item.receiver?.track?.kind === 'video')?.sender;
        if (sender) await sender.replaceTrack(replacementTrack);
      }
      const nextStream = new MediaStream([
        ...currentStream.getAudioTracks(),
        replacementTrack
      ]);
      localStreamRef.current = nextStream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = nextStream;
        localVideoRef.current.play?.().catch(() => {});
      }
      oldTrack?.stop();
      setCameraFacingMode(nextFacingMode);
    } catch (err) {
      replacementStream?.getTracks().forEach(track => track.stop());
      console.error('Changement de caméra impossible:', err);
      setError('Impossible de changer de caméra sur cet appareil.');
    }
  };

  const setScreenAudioEnabled = enabled => {
    setScreenShareSettings(previous => ({ ...previous, audio: enabled }));
    const share = screenShareRef.current;
    if (!share?.screenAudioSource || !share.audioDestination) return;
    try {
      if (enabled) share.screenAudioSource.connect(share.audioDestination);
      else share.screenAudioSource.disconnect();
    } catch (err) {
      console.error('Impossible de modifier l’audio du partage:', err);
    }
  };

  const stopScreenShare = async () => {
    const share = screenShareRef.current;
    if (!share) return;

    screenShareRef.current = null;
    share.stream.getTracks().forEach(track => track.stop());
    await share.stopCapture?.();
    share.audioContext?.close().catch(() => {});

    const cameraTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    const microphoneTrack = localStreamRef.current?.getAudioTracks()[0] || null;

    for (const peer of peersRef.current.values()) {
      const videoSender = peer.getSenders().find(sender => sender.track?.kind === 'video') ||
        peer.getTransceivers().find(transceiver => transceiver.receiver?.track?.kind === 'video')?.sender;
      const audioSender = peer.getSenders().find(sender => sender.track?.kind === 'audio') ||
        peer.getTransceivers().find(transceiver => transceiver.receiver?.track?.kind === 'audio')?.sender;
      try { if (videoSender) await videoSender.replaceTrack(cameraTrack); } catch (err) { console.error('Restauration vidéo groupe impossible:', err); }
      try { if (audioSender && microphoneTrack) await audioSender.replaceTrack(microphoneTrack); } catch (err) { console.error('Restauration audio groupe impossible:', err); }
    }

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play?.().catch(() => {});
    }
    setIsScreenSharing(false);
    setScreenShareError('');
  };

  const startScreenShare = async () => {
    setScreenShareError('');

    if (!window.Capacitor?.isNativePlatform?.() && !navigator.mediaDevices?.getDisplayMedia) {
      setScreenShareError('Le partage d’écran n’est pas pris en charge par ce navigateur ou cet appareil.');
      return;
    }
    if (!peersRef.current.size) {
      setScreenShareError('Aucun participant n’est encore connecté.');
      return;
    }

    let stream;
    let audioContext;
    let nativeCapture;

    try {
      nativeCapture = await startMobileScreenCapture();
      stream = nativeCapture?.stream || await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) throw new Error('Aucune vidéo capturée.');

      try {
        await videoTrack.applyConstraints({
          width: { ideal: Number(screenShareSettings.width) },
          height: { ideal: Number(screenShareSettings.height) },
          frameRate: screenShareSettings.automatic
            ? { ideal: Number(screenShareSettings.fps) }
            : { ideal: Number(screenShareSettings.fps), max: Number(screenShareSettings.fps) }
        });
      } catch (constraintError) {
        console.warn('Le navigateur n’a pas accepté tous les paramètres demandés:', constraintError);
      }

      const videoSenders = [];
      for (const [peerId, peer] of peersRef.current.entries()) {
        let sender = peer.getSenders().find(item => item.track?.kind === 'video') ||
          peer.getTransceivers().find(transceiver => transceiver.receiver?.track?.kind === 'video')?.sender;

        if (!sender && typeof peer.addTransceiver === 'function') {
          sender = peer.addTransceiver('video', { direction: 'sendrecv' }).sender;
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          socket.emit('groupCallOffer', {
            groupId,
            callId: callIdRef.current,
            receiverId: peerId,
            offer
          });
        }

        if (!sender) throw new Error('Impossible de créer une piste vidéo pour un participant.');
        videoSenders.push(sender);
      }
      for (const sender of videoSenders) await sender.replaceTrack(videoTrack);

      const screenAudioTrack = stream.getAudioTracks()[0];
      const microphoneTrack = localStreamRef.current?.getAudioTracks()[0];
      let mixedAudioTrack = null;
      let screenAudioSource = null;
      let audioDestination = null;
      if (screenAudioTrack && microphoneTrack) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          audioContext = new AudioContextClass();
          await audioContext.resume();
          audioDestination = audioContext.createMediaStreamDestination();
          audioContext.createMediaStreamSource(new MediaStream([microphoneTrack])).connect(audioDestination);
          screenAudioSource = audioContext.createMediaStreamSource(new MediaStream([screenAudioTrack]));
          if (screenShareSettings.audio) screenAudioSource.connect(audioDestination);
          mixedAudioTrack = audioDestination.stream.getAudioTracks()[0];

          for (const peer of peersRef.current.values()) {
            const audioSender = peer.getSenders().find(item => item.track?.kind === 'audio') ||
              peer.getTransceivers().find(transceiver => transceiver.receiver?.track?.kind === 'audio')?.sender;
            if (audioSender && mixedAudioTrack) await audioSender.replaceTrack(mixedAudioTrack);
          }
        }
      }

      screenShareRef.current = { stream, audioContext, mixedAudioTrack, screenAudioSource, audioDestination, stopCapture: nativeCapture?.stopCapture };
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play?.().catch(() => {});
      }
      videoTrack.onended = () => { void stopScreenShare(); };
      setIsScreenSharing(true);
      setScreenShareSettingsOpen(false);
    } catch (err) {
      stream?.getTracks().forEach(track => track.stop());
      await nativeCapture?.stopCapture?.();
      audioContext?.close().catch(() => {});
      console.error('Partage d’écran groupe impossible:', err);
      setScreenShareError(
        err?.name === 'NotAllowedError'
          ? 'Partage annulé ou autorisation refusée.'
          : (err?.message || 'Impossible de démarrer le partage d’écran.')
      );
    }
  };

  const toggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;

    stream.getAudioTracks().forEach(track => {
      track.enabled = !track.enabled;
    });

    setMuted(prev => !prev);
  };

  const restartPeerIce = async peerId => {
    const id = normalizeId(peerId);
    if (
      !id ||
      closedRef.current ||
      !callIdRef.current ||
      restartingRef.current.has(id)
    ) {
      return;
    }

    const peer = peersRef.current.get(id);
    if (!peer) return;

    restartingRef.current.add(id);

    try {
      const offer = await peer.createOffer({
        iceRestart: true
      });

      await peer.setLocalDescription(offer);

      socket.emit('groupCallIceRestartOffer', {
        groupId,
        callId: callIdRef.current,
        receiverId: id,
        offer
      });
    } catch (err) {
      console.error('ICE restart groupe:', err);
    } finally {
      setTimeout(() => restartingRef.current.delete(id), 5000);
    }
  };

  useEffect(() => {
    if (!videoCall) return;

    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
      localVideoRef.current.play().catch(() => {});
    }
  }, [videoCall, status]);

  const callLifecycleRef = useRef({});
  callLifecycleRef.current = {
    addPendingCandidates,
    createPeer,
    ensureLocalStream,
    ensurePeersForParticipants,
    groupId,
    incomingCall,
    myId,
    onClose,
    videoCall,
    cleanup
  };

  useEffect(() => {
    closedRef.current = false;

    const handleStarted = payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        closedRef.current
      ) {
        return;
      }

      if (payload?.callId) {
        callIdRef.current = payload.callId;

        if (payload.callStartedAt) {
          callStartedAtRef.current = Number(payload.callStartedAt);
          if (acceptedRef.current) {
            startTimer(payload.callStartedAt);
          }
        }

        if (acceptedRef.current && localReadyRef.current && !joinedRef.current) {
          socket.emit('groupCallJoin', {
            groupId: callLifecycleRef.current.groupId,
            callId: payload.callId
          });
          joinedRef.current = true;
        }
      }
    };

    const handleInvite = payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        normalizeId(payload?.callerId) === callLifecycleRef.current.myId
      ) {
        return;
      }

      if (callIdRef.current && payload?.callId &&
          callIdRef.current !== payload.callId) {
        return;
      }

      callIdRef.current = payload?.callId || callIdRef.current;
    };

    const handleParticipants = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        closedRef.current
      ) {
        return;
      }

      if (payload.callStartedAt) {
        callStartedAtRef.current = Number(payload.callStartedAt);
        startTimer(payload.callStartedAt);
      }

      const ids = Array.isArray(payload.participants)
        ? payload.participants.map(normalizeId).filter(Boolean)
        : [];

      setParticipants(ids);
      await callLifecycleRef.current.ensurePeersForParticipants(ids);
    };

    const handleOffer = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        normalizeId(payload?.senderId) === callLifecycleRef.current.myId ||
        !acceptedRef.current ||
        closedRef.current ||
        !payload?.offer
      ) {
        return;
      }

      const senderId = normalizeId(payload.senderId);
      const peer = await callLifecycleRef.current.createPeer(senderId);

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(payload.offer)
        );
        await callLifecycleRef.current.addPendingCandidates(senderId, peer);

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);

        socket.emit('groupCallAnswer', {
          groupId: callLifecycleRef.current.groupId,
          callId: callIdRef.current,
          callerId: senderId,
          answer
        });

        setStatus('connected');
        startTimer(callStartedAtRef.current);
      } catch (err) {
        console.error('groupCallOffer:', err);
      }
    };

    const handleAnswer = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        closedRef.current ||
        !payload?.answer
      ) {
        return;
      }

      const senderId = normalizeId(payload.senderId);
      const peer = peersRef.current.get(senderId);
      if (!peer) return;

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(payload.answer)
        );
        await callLifecycleRef.current.addPendingCandidates(senderId, peer);
        setStatus('connected');
        startTimer(callStartedAtRef.current);
      } catch (err) {
        console.error('groupCallAnswer:', err);
      }
    };

    const handleIceCandidate = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        closedRef.current ||
        !payload?.candidate
      ) {
        return;
      }

      const senderId = normalizeId(payload.senderId);
      const peer = peersRef.current.get(senderId);

      if (!peer) return;

      if (peer.remoteDescription) {
        try {
          await peer.addIceCandidate(
            new RTCIceCandidate(payload.candidate)
          );
        } catch (err) {
          console.error('groupCallIceCandidate:', err);
        }
      } else {
        const pending =
          pendingCandidatesRef.current.get(senderId) || [];
        pending.push(payload.candidate);
        pendingCandidatesRef.current.set(senderId, pending);
      }
    };

    const handleRestartOffer = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        closedRef.current ||
        !payload?.offer
      ) {
        return;
      }

      const senderId = normalizeId(payload.senderId);
      const peer = await callLifecycleRef.current.createPeer(senderId);

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(payload.offer)
        );
        await callLifecycleRef.current.addPendingCandidates(senderId, peer);

        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);

        socket.emit('groupCallIceRestartAnswer', {
          groupId: callLifecycleRef.current.groupId,
          callId: callIdRef.current,
          callerId: senderId,
          answer
        });
      } catch (err) {
        console.error('groupCallIceRestartOffer:', err);
      }
    };

    const handleRestartAnswer = async payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current ||
        closedRef.current ||
        !payload?.answer
      ) {
        return;
      }

      const senderId = normalizeId(payload.senderId);
      const peer = peersRef.current.get(senderId);
      if (!peer) return;

      try {
        await peer.setRemoteDescription(
          new RTCSessionDescription(payload.answer)
        );
        await callLifecycleRef.current.addPendingCandidates(senderId, peer);
      } catch (err) {
        console.error('groupCallIceRestartAnswer:', err);
      }
    };

    const handleMemberLeft = payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current
      ) {
        return;
      }

      const id = normalizeId(payload.userId);
      if (!id) return;

      const peer = peersRef.current.get(id);
      if (peer) {
        try { peer.close(); } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
        peersRef.current.delete(id);
      }

      const audio = remoteAudioRef.current.get(id);
      if (audio) {
        try { audio.pause(); } catch (error) { console.warn('Opération ignorée:', error?.message || error); }
        audio.srcObject = null;
        remoteAudioRef.current.delete(id);
      }

      setRemoteStreams(prev => {
        const next = new Map(prev);
        next.delete(id);
        return next;
      });

      setParticipants(prev =>
        prev.filter(item => normalizeId(item) !== id)
      );
    };

    const handleEnded = payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        payload?.callId !== callIdRef.current
      ) {
        return;
      }

      callLifecycleRef.current.cleanup();
      callLifecycleRef.current.onClose();
    };

    const handleError = payload => {
      if (
        normalizeId(payload?.groupId) !== callLifecycleRef.current.groupId ||
        (payload?.callId && payload.callId !== callIdRef.current)
      ) {
        return;
      }

      setError(payload?.message || 'Appel de groupe impossible.');
      setStatus('error');
    };

    socket.on('groupCallStarted', handleStarted);
    socket.on('groupCallInvite', handleInvite);
    socket.on('groupCallParticipants', handleParticipants);
    socket.on('groupCallOffer', handleOffer);
    socket.on('groupCallAnswer', handleAnswer);
    socket.on('groupCallIceCandidate', handleIceCandidate);
    socket.on('groupCallIceRestartOffer', handleRestartOffer);
    socket.on('groupCallIceRestartAnswer', handleRestartAnswer);
    socket.on('groupCallMemberLeft', handleMemberLeft);
    socket.on('groupCallEnded', handleEnded);
    socket.on('groupCallError', handleError);

    /*
     * L'appelant est déjà ajouté au call par le serveur.
     * Il doit récupérer la liste des participants après l'ouverture.
     */
    if (!callLifecycleRef.current.incomingCall) {
      acceptedRef.current = true;

      callLifecycleRef.current.ensureLocalStream()
        .then(() => {
          localReadyRef.current = true;

          if (closedRef.current) return;

          socket.emit('groupCallStart', {
            groupId: callLifecycleRef.current.groupId,
            videoCall: callLifecycleRef.current.videoCall
          });
        })
        .catch(err => {
          console.error('Micro appel groupe:', err);
          setError(
            err?.message || (err?.name === 'NotAllowedError'
              ? 'Accès au microphone refusé.'
              : 'Impossible d’accéder au microphone.')
          );
          setStatus('error');
        });
    }

    return () => {
      socket.off('groupCallStarted', handleStarted);
      socket.off('groupCallInvite', handleInvite);
      socket.off('groupCallParticipants', handleParticipants);
      socket.off('groupCallOffer', handleOffer);
      socket.off('groupCallAnswer', handleAnswer);
      socket.off('groupCallIceCandidate', handleIceCandidate);
      socket.off('groupCallIceRestartOffer', handleRestartOffer);
      socket.off('groupCallIceRestartAnswer', handleRestartAnswer);
      socket.off('groupCallMemberLeft', handleMemberLeft);
      socket.off('groupCallEnded', handleEnded);
      socket.off('groupCallError', handleError);
      callLifecycleRef.current.cleanup();
    };
  }, []);

  const participantIds = participants.filter(id => id !== myId);
  const visibleParticipants = participantIds.slice(0, 5);

  return (
    <div
      style={{
        ...styles.container,
        left: windowPosition?.x ?? 0,
        top: windowPosition?.y ?? 0
      }}
      ref={cardRef}
      onPointerDown={handleDragStart}
      onPointerMove={handleDragMove}
      onPointerUp={handleDragEnd}
      onPointerCancel={handleDragEnd}
    >
      <div
        style={{
          ...styles.card,
          cursor: isDragging ? 'grabbing' : 'default',
          userSelect: isDragging ? 'none' : 'auto'
        }}
      >
        <div style={styles.identity}>
          <div style={styles.avatar}>
            {group?.avatar ? (
              <img
                src={group.avatar}
                alt=""
                style={styles.avatarImage}
                draggable="false"
              />
            ) : (
              groupName[0]?.toUpperCase() || '?'
            )}
          </div>

          <div style={styles.identityText}>
            <p style={styles.name}>{groupName}</p>
            <p style={styles.status}>
              {status === 'incoming' && '📲 Appel entrant'}
              {status === 'calling' && '📞 Appel de groupe...'}
              {status === 'connected' && `🔊 ${formatDuration(duration)}`}
              {status === 'error' && `❌ ${error || 'Appel échoué'}`}
            </p>
          </div>
        </div>

        {(videoCall || isScreenSharing || [...remoteStreams.values()].some(stream => stream.getVideoTracks().some(track => track.readyState === 'live'))) && (status === 'connected' || status === 'calling') && (
          <div style={styles.videoGrid}>
            <div style={styles.videoTile}>
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                style={{ ...styles.videoElement, transform: mirrorEnabled ? 'scaleX(-1)' : 'none' }}
              />
              <span style={styles.videoLabel}>Vous</span>
            </div>
            {[...remoteStreams.entries()].map(([id, stream]) => {
              const hasVideo = stream.getVideoTracks().some(track => track.readyState === 'live');
              if (!hasVideo) return null;
              return (
                <div
                  key={id}
                  onClick={() => setViewingStreamId(id)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Agrandir la caméra de ${getMemberName(id)}`}
                  style={{ ...styles.videoTile, padding: 0, cursor: 'pointer', overflow: 'hidden' }}
                >
                  <video
                    autoPlay
                    playsInline
                    ref={element => {
                      if (element && element.srcObject !== stream) {
                        element.srcObject = stream;
                        element.play?.().catch(() => {});
                      }
                    }}
                    style={{ ...styles.videoElement, width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                  <span style={styles.videoLabel}>{getMemberName(id)}</span>
                </div>
              );
            })}
          </div>
        )}

        {viewingStreamId && remoteStreams.get(viewingStreamId) && (
          <div
            ref={remoteViewerRef}
            style={{ position: 'fixed', inset: 0, zIndex: 100000, background: 'rgba(0,0,0,0.96)', display: 'flex', flexDirection: 'column', padding: '12px', boxSizing: 'border-box' }}
          >
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', paddingBottom: '10px' }}>
              <button
                type="button"
                onClick={() => { try { remoteViewerRef.current?.requestFullscreen?.()?.catch?.(() => {}); } catch (error) { console.warn('Opération ignorée:', error?.message || error); } }}
                aria-label="Mettre le stream en plein écran"
                title="Mettre en plein écran"
                style={{ width: '42px', height: '42px', border: '1px solid #555', borderRadius: '10px', background: '#222', color: '#fff', fontSize: '22px', cursor: 'pointer' }}
              >⛶</button>
              <button
                type="button"
                onClick={() => {
                  setViewingStreamId(null);
                  if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {});
                }}
                aria-label="Arrêter de regarder le stream"
                title="Arrêter de regarder"
                style={{ width: '42px', height: '42px', border: '1px solid #555', borderRadius: '10px', background: '#b42332', color: '#fff', fontSize: '24px', cursor: 'pointer' }}
              >×</button>
            </div>
            <video
              autoPlay
              playsInline
              ref={element => {
                const stream = remoteStreams.get(viewingStreamId);
                if (element && stream && element.srcObject !== stream) {
                  element.srcObject = stream;
                  element.play().catch(() => {});
                }
              }}
              style={{ width: '100%', height: 'calc(100% - 54px)', objectFit: 'contain', background: '#000', borderRadius: '8px' }}
            />
          </div>
        )}

        <div style={styles.participants}>
          {visibleParticipants.length === 0 ? (
            <span style={styles.waiting}>
              En attente de participants...
            </span>
          ) : (
            visibleParticipants.map(id => (
              <div key={id} style={styles.participant}>
                <div style={styles.smallAvatar}>
                  {getMemberAvatar(id) ? (
                    <img
                      src={getMemberAvatar(id)}
                      alt=""
                      style={styles.avatarImage}
                      draggable="false"
                    />
                  ) : (
                    getMemberName(id)[0]?.toUpperCase() || '?'
                  )}
                </div>
                <span style={styles.participantName}>
                  {getMemberName(id)}
                </span>
              </div>
            ))
          )}

          {participantIds.length > 5 && (
            <span style={styles.more}>
              +{participantIds.length - 5}
            </span>
          )}
        </div>

        {screenShareSettingsOpen && status === 'connected' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px 0', color: 'var(--text-primary)', fontSize: '12px' }}>
            <label>Largeur (px)<input type="number" min="320" max="7680" value={screenShareSettings.width} onChange={event => setScreenShareSettings(prev => ({ ...prev, width: Math.max(320, Math.min(7680, Number(event.target.value) || 320)) }))} style={styles.settingInput} /></label>
            <label>Hauteur (px)<input type="number" min="240" max="4320" value={screenShareSettings.height} onChange={event => setScreenShareSettings(prev => ({ ...prev, height: Math.max(240, Math.min(4320, Number(event.target.value) || 240)) }))} style={styles.settingInput} /></label>
            <label>FPS<input type="number" min="1" max="120" value={screenShareSettings.fps} onChange={event => setScreenShareSettings(prev => ({ ...prev, fps: Math.max(1, Math.min(120, Number(event.target.value) || 1)) }))} style={styles.settingInput} /></label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><input type="checkbox" checked={screenShareSettings.automatic} onChange={event => setScreenShareSettings(prev => ({ ...prev, automatic: event.target.checked }))} /> Qualité automatique</label>
            <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: '6px' }}><input type="checkbox" checked={screenShareSettings.audio} onChange={event => setScreenAudioEnabled(event.target.checked)} /> Inclure l’audio du partage (si disponible)</label>
            <span style={{ gridColumn: '1 / -1', color: 'var(--text-secondary)' }}>Les paramètres sont des objectifs : le navigateur, l’appareil et la connexion peuvent limiter la qualité réelle.</span>
          </div>
        )}
        {screenShareError && <p role="status" style={{ color: 'var(--danger)', fontSize: '12px', margin: '6px 0' }}>{screenShareError}</p>}

        <div style={styles.buttons}>
          {status === 'incoming' ? (
            <>
              <button
                style={styles.acceptBtn}
                onClick={acceptCall}
                aria-label="Accepter"
              >
                <PropardIcon name="phone" />
              </button>
              <button
                style={styles.hangupBtn}
                onClick={declineCall}
                aria-label="Refuser"
              >
                <PropardIcon name="phoneOff" />
              </button>
            </>
          ) : (
            <>
              {(status === 'connected' || status === 'calling') && (
                <>
                  <button
                    style={{
                      ...styles.muteBtn,
                      background: muted ? 'var(--danger)' : 'var(--bg-hover)'
                    }}
                    onClick={toggleMute}
                    aria-label={muted ? 'Réactiver le micro' : 'Couper le micro'}
                  >
                    {muted ? <PropardIcon name="micOff" /> : <PropardIcon name="mic" />}
                  </button>
                  <>
                      <button
                        style={{ ...styles.muteBtn, background: isScreenSharing ? 'var(--success)' : 'var(--bg-hover)' }}
                        onClick={() => isScreenSharing ? void stopScreenShare() : void startScreenShare()}
                        aria-label={isScreenSharing ? 'Arrêter le partage d’écran' : 'Partager l’écran'}
                        title={isScreenSharing ? 'Arrêter le partage d’écran' : 'Partager l’écran'}
                      >
                        {isScreenSharing ? <PropardIcon name="stop" /> : <PropardIcon name="monitor" />}
                      </button>
                      <button
                        style={{ ...styles.muteBtn, background: screenShareSettingsOpen ? 'var(--accent-glow)' : 'var(--bg-hover)' }}
                        onClick={() => setScreenShareSettingsOpen(value => !value)}
                        aria-label="Paramètres du partage d’écran"
                        title="Paramètres du partage d’écran"
                      >
                        <PropardIcon name="settings" />
                      </button>
                    </>
                  {videoCall && (
                    <>
                    <button
                      style={{
                        ...styles.muteBtn,
                        background: cameraEnabled ? 'var(--bg-hover)' : 'var(--danger)'
                      }}
                      onClick={toggleCamera}
                      aria-label={cameraEnabled ? 'Couper la caméra' : 'Réactiver la caméra'}
                    >
                      {cameraEnabled ? <PropardIcon name="video" /> : <PropardIcon name="cameraOff" />}
                    </button>
                    <button
                      style={{ ...styles.muteBtn, background: mirrorEnabled ? 'var(--accent-glow)' : 'var(--bg-hover)' }}
                      onClick={toggleMirror}
                      aria-label={mirrorEnabled ? 'Désactiver le mode miroir' : 'Activer le mode miroir'}
                      title={mirrorEnabled ? 'Désactiver le mode miroir' : 'Activer le mode miroir'}
                    ><PropardIcon name="flip" /></button>
                    <button
                      style={{ ...styles.muteBtn, background: 'var(--bg-hover)' }}
                      onClick={() => void switchCamera()}
                      aria-label="Retourner la caméra"
                      title="Retourner la caméra"
                    ><PropardIcon name="refresh" /></button>
                    </>
                  )}
                </>
              )}

              <button
                style={styles.hangupBtn}
                onClick={hangUp}
                aria-label="Raccrocher"
              >
                <PropardIcon name="phoneOff" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    position: 'fixed',
    zIndex: 9999,
    pointerEvents: 'none',
    left: '0',
    top: '0'
  },

  card: {
    pointerEvents: 'auto',
    width: '330px',
    maxWidth: 'calc(100vw - 20px)',
    boxSizing: 'border-box',
    background: 'var(--bg-secondary)',
    border: '1px solid var(--border)',
    borderRadius: '16px',
    padding: '14px 16px',
    boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    position: 'relative'
  },

  identity: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    cursor: 'grab',
    touchAction: 'none'
  },

  avatar: {
    width: '52px',
    height: '52px',
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '2px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
    fontWeight: '700',
    color: 'var(--accent)',
    flexShrink: 0,
    overflow: 'hidden'
  },

  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    objectFit: 'cover',
    display: 'block',
    userSelect: 'none',
    pointerEvents: 'none'
  },

  identityText: {
    minWidth: 0,
    flex: 1
  },

  name: {
    margin: 0,
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--text-primary)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  status: {
    margin: '4px 0 0',
    fontSize: '12px',
    color: 'var(--text-secondary)',
    pointerEvents: 'none'
  },

  videoGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: '8px',
    maxHeight: '260px',
    overflowY: 'auto'
  },

  videoTile: {
    position: 'relative',
    minWidth: 0,
    aspectRatio: '16 / 9',
    borderRadius: '10px',
    overflow: 'hidden',
    background: '#111'
  },

  videoElement: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    display: 'block'
  },

  videoLabel: {
    position: 'absolute',
    left: '6px',
    bottom: '6px',
    maxWidth: 'calc(100% - 12px)',
    padding: '2px 6px',
    borderRadius: '6px',
    background: 'rgba(0,0,0,0.6)',
    color: '#fff',
    fontSize: '11px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  participants: {
    display: 'flex',
    flexDirection: 'column',
    gap: '7px',
    maxHeight: '150px',
    overflowY: 'auto',
    padding: '4px 0'
  },

  participant: {
    display: 'flex',
    alignItems: 'center',
    gap: '9px',
    minWidth: 0
  },

  smallAvatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '1px solid var(--accent)',
    display: 'grid',
    placeItems: 'center',
    color: 'var(--accent)',
    fontSize: '12px',
    fontWeight: '700',
    flexShrink: 0,
    overflow: 'hidden'
  },

  participantName: {
    color: 'var(--text-primary)',
    fontSize: '13px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  waiting: {
    color: 'var(--text-muted)',
    fontSize: '12px',
    textAlign: 'center'
  },

  more: {
    color: 'var(--text-muted)',
    fontSize: '12px'
  },

  buttons: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    width: '100%',
    boxSizing: 'border-box'
  },

  acceptBtn: {
    width: '46px',
    minWidth: '46px',
    maxWidth: '46px',
    height: '46px',
    minHeight: '46px',
    maxHeight: '46px',
    flex: '0 0 46px',
    padding: 0,
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    borderRadius: '50%',
    background: 'var(--success)',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    touchAction: 'manipulation'
  },

  hangupBtn: {
    width: '46px',
    minWidth: '46px',
    maxWidth: '46px',
    height: '46px',
    minHeight: '46px',
    maxHeight: '46px',
    flex: '0 0 46px',
    padding: 0,
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    borderRadius: '50%',
    background: 'var(--danger)',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    touchAction: 'manipulation'
  },

  settingInput: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    marginTop: '4px',
    padding: '6px',
    borderRadius: '6px',
    border: '1px solid var(--border)',
    background: 'var(--bg-primary)',
    color: 'var(--text-primary)'
  },

  muteBtn: {
    width: '46px',
    minWidth: '46px',
    maxWidth: '46px',
    height: '46px',
    minHeight: '46px',
    maxHeight: '46px',
    flex: '0 0 46px',
    padding: 0,
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    borderRadius: '50%',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    touchAction: 'manipulation'
  }
};
