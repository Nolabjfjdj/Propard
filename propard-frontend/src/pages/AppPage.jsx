import PropardIcon from '../components/PropardIcon';
import { useEffect, useState, useRef } from 'react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import socket from '../socket';
import FriendList from '../components/FriendList';
import PropardAIEntry from '../components/PropardAIEntry';
import GroupChat from '../components/GroupChat';
import GroupManager from '../components/GroupManager';
import Chat from '../components/Chat';
import AddFriend from '../components/AddFriend';
import VoiceCall from '../components/VoiceCall';
import GroupVoiceCall from '../components/GroupVoiceCall';
import OfflineGame from '../components/OfflineGame';
import ProfilePage from './ProfilePage';
import {
  deriveSharedKey,
  encryptMessage,
  getStoredPrivateKeyJwk
} from '../utils/crypto';
import {
  decryptGroupKeyPackage,
  getStoredGroupKey,
  storeGroupKey
} from '../utils/groupCrypto';
import { downloadConversationFile, uploadConversationFile } from '../utils/fileUpload';

export default function AppPage({
  initialFriendId,
  initialProfileUserId,
  initialGroupId,
  initialDraft,
  onInitialDraftSent
}) {
  const { user, token, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [selectedFriend, setSelectedFriend] = useState(null);
  const [friendKeyChangeWarning, setFriendKeyChangeWarning] = useState(null);

  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupProfileOpen, setGroupProfileOpen] = useState(false);

  const [showGroupManager, setShowGroupManager] = useState(false);

  const [selectedProfile, setSelectedProfile] = useState(
    initialProfileUserId || null
  );

  const [friendListRefreshKey, setFriendListRefreshKey] =
    useState(0);

  const [showAddFriend, setShowAddFriend] = useState(false);

  const [showOfflineGame, setShowOfflineGame] = useState(false);

  const [showSidebar, setShowSidebar] = useState(false);

  const [hideIp, setHideIp] = useState(
    () =>
      localStorage.getItem('propard_hideIp') === 'true'
  );

  const [hideFriendIps, setHideFriendIps] = useState(
    () =>
      localStorage.getItem('propard_hideFriendIps') === 'true'
  );

  const [isMobile, setIsMobile] = useState(
    window.innerWidth < 768
  );

  const [friendNotFound, setFriendNotFound] = useState(false);
  const [staffAccess, setStaffAccess] = useState(() =>
    ['support', 'junior_moderator', 'moderator', 'senior_moderator', 'admin', 'owner'].includes(user?.staffRole)
  );

  const [incomingCall, setIncomingCall] = useState(null);
  const [incomingGroupCall, setIncomingGroupCall] = useState(null);

  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);

  const [deleteLoading, setDeleteLoading] = useState(false);

  const [deleteError, setDeleteError] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const [cancelLoading, setCancelLoading] = useState(false);

  const [cancelError, setCancelError] = useState('');
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaContext, setCaptchaContext] = useState(null);
  const deleteCaptchaRef = useRef(null);
  const restoreCaptchaRef = useRef(null);
  const deleteCaptchaWidgetRef = useRef(null);
  const restoreCaptchaWidgetRef = useRef(null);

  const grabRef = useRef(null);
  const sidebarRef = useRef(null);

  const [grabVisual, setGrabVisual] = useState(null);

  useEffect(() => {
    if (!token) {
      setStaffAccess(false);
      return undefined;
    }
    let cancelled = false;
    api.get('/api/staff/me', {
      headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' }
    }).then(response => {
      if (!cancelled) setStaffAccess(Boolean(response.data?.staffRole));
    }).catch(error => {
      if (!cancelled) {
        setStaffAccess(error.response?.status === 403
          ? false
          : ['support', 'junior_moderator', 'moderator', 'senior_moderator', 'admin', 'owner'].includes(user?.staffRole));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token, user?.staffRole]);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const updateViewport = () => {
      const height = viewport?.height || window.innerHeight;
      const offsetTop = viewport?.offsetTop || 0;
      root.style.setProperty('--propard-app-viewport-height', `${height}px`);
      root.style.setProperty('--propard-app-viewport-offset-top', `${offsetTop}px`);
    };
    updateViewport();
    viewport?.addEventListener('resize', updateViewport);
    viewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      root.style.removeProperty('--propard-app-viewport-height');
      root.style.removeProperty('--propard-app-viewport-offset-top');
      viewport?.removeEventListener('resize', updateViewport);
      viewport?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      socket.disconnect();
      return;
    }

    socket.auth = { token };
    socket.connect();

    return () => {
      socket.disconnect();
    };
  }, [token]);

  useEffect(() => {
    const handleFriendKeyChanged = async ({ userId } = {}) => {
      if (typeof userId !== 'string' || !userId) return;
      setFriendListRefreshKey(value => value + 1);
      if (selectedFriend?._id?.toString() !== userId || !token) return;

      try {
        const response = await api.get(`/api/auth/user/${encodeURIComponent(userId)}`, {
          headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' }
        });
        setSelectedFriend(previous => previous
          ? { ...previous, ...response.data, nickname: response.data.friendNickname || previous.nickname }
          : previous);
      } catch (error) {
        console.error('Impossible de recharger la clé publique de cet ami:', error);
        setFriendKeyChangeWarning({
          friendId: userId,
          friendName: selectedFriend.nickname || selectedFriend.displayName || selectedFriend.username || 'cet ami',
          previousFingerprint: null,
          currentFingerprint: null
        });
      }
    };

    socket.on('friendKeyChanged', handleFriendKeyChanged);
    return () => socket.off('friendKeyChanged', handleFriendKeyChanged);
  }, [selectedFriend?._id, selectedFriend?.nickname, selectedFriend?.displayName, selectedFriend?.username, token]);

  useEffect(() => {
    if (!user?.id || !selectedFriend?._id || !selectedFriend?.publicKey) return undefined;
    let cancelled = false;

    const rememberOrCompareFriendKey = async () => {
      try {
        const publicKey = typeof selectedFriend.publicKey === 'string'
          ? JSON.parse(selectedFriend.publicKey)
          : selectedFriend.publicKey;
        if (!publicKey || publicKey.kty !== 'EC' || publicKey.crv !== 'P-256' || !publicKey.x || !publicKey.y) return;

        const canonicalKey = JSON.stringify({
          kty: publicKey.kty,
          crv: publicKey.crv,
          x: publicKey.x,
          y: publicKey.y
        });
        const digest = await window.crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(canonicalKey)
        );
        const fingerprint = Array.from(new Uint8Array(digest))
          .map(value => value.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();
        if (cancelled) return;

        const storageKey = `propard_e2ee_trust_${user.id}_${selectedFriend._id}`;
        const trustedFingerprint = localStorage.getItem(storageKey);
        if (!trustedFingerprint) {
          localStorage.setItem(storageKey, fingerprint);
          setFriendKeyChangeWarning(null);
          return;
        }

        if (trustedFingerprint !== fingerprint) {
          setFriendKeyChangeWarning({
            friendId: selectedFriend._id.toString(),
            friendName: selectedFriend.nickname || selectedFriend.displayName || selectedFriend.username || 'cet ami',
            previousFingerprint: trustedFingerprint,
            currentFingerprint: fingerprint,
            storageKey
          });
        } else {
          setFriendKeyChangeWarning(current => current?.friendId === selectedFriend._id.toString() ? null : current);
        }
      } catch (error) {
        console.error('Vérification de l’empreinte E2EE impossible:', error);
      }
    };

    rememberOrCompareFriendKey();
    return () => { cancelled = true; };
  }, [user?.id, selectedFriend?._id, selectedFriend?.publicKey, selectedFriend?.nickname, selectedFriend?.displayName, selectedFriend?.username]);

  useEffect(() => {
    setSelectedProfile(initialProfileUserId || null);

    if (initialProfileUserId) {
      setSelectedFriend(null);
      setSelectedGroup(null);
      setFriendNotFound(false);
    }
  }, [initialProfileUserId]);

  useEffect(() => {
    if (!initialFriendId || !token) return;

    const loadInitialFriend = async () => {
      try {
        const res = await api.get('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const friends = res.data.friends || [];

        const match = friends.find(
          f => f.userId?._id === initialFriendId
        );

        if (match) {
          setSelectedFriend({
            ...match.userId,
            nickname: match.nickname || null
          });

          setSelectedProfile(null);
        } else {
          setFriendNotFound(true);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadInitialFriend();
  }, [initialFriendId, token]);

  useEffect(() => {
    if (!initialGroupId || !token) return;

    const loadInitialGroup = async () => {
      try {
        const res = await api.get(
          `/api/groups/${initialGroupId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        setSelectedGroup(res.data);
        setSelectedFriend(null);
        setSelectedProfile(null);
        setFriendNotFound(false);

        await api.patch(
          `/api/groups/${initialGroupId}/read`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        ).catch(err =>
          console.error(
            'Erreur marquage groupe comme lu:',
            err
          )
        );
      } catch (err) {
        console.error(err);
        setSelectedGroup(null);
      }
    };

    loadInitialGroup();
  }, [initialGroupId, token]);

  useEffect(() => {
    let pendingRequested = false;

    const requestPendingCalls = () => {
      if (!pendingRequested && socket.connected) {
        pendingRequested = true;
        socket.emit('requestPendingCalls');
      }
    };

    const handleIncomingCall = async ({ callerId, offer, videoCall = false }) => {
      try {
        const res = await api.get(
          `/api/auth/user/${callerId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        setIncomingCall({
          friend: {
            ...res.data,
            _id: callerId
          },
          offer,
          videoCall
        });
      } catch (err) {
        console.error(err);
      }
    };

    const handleGroupCallInvite = async payload => {
      if (!payload?.groupId || !payload?.callId || payload.callerId?.toString() === user?.id?.toString()) {
        return;
      }

      try {
        const res = await api.get(
          `/api/groups/${payload.groupId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        setIncomingGroupCall({
          group: res.data,
          callId: payload.callId,
          callerId: payload.callerId?.toString(),
          videoCall: Boolean(payload.videoCall)
        });
      } catch (err) {
        console.error('Impossible de récupérer le groupe de l’appel entrant:', err);
      }
    };

    const handleReconnect = () => {
      pendingRequested = false;
    };

    socket.on('incomingCall', handleIncomingCall);
    socket.on('groupCallInvite', handleGroupCallInvite);
    socket.on('authenticated', requestPendingCalls);
    socket.on('connect', handleReconnect);

    requestPendingCalls();

    return () => {
      socket.off('incomingCall', handleIncomingCall);
      socket.off('groupCallInvite', handleGroupCallInvite);
      socket.off('authenticated', requestPendingCalls);
      socket.off('connect', handleReconnect);
    };
  }, [token, user?.id]);

  const handleSelectFriend = friend => {
    setSelectedFriend(friend);
    setSelectedGroup(null);
    setSelectedProfile(null);
    setFriendNotFound(false);

    window.history.pushState(
      {},
      '',
      `/chat/${friend._id}`
    );

    if (isMobile) {
      setShowSidebar(false);
    }
  };

  const handleOpenProfile = userId => {
    setSelectedProfile(userId);
    setSelectedGroup(null);
    setSelectedFriend(null);
    setFriendNotFound(false);

    window.history.pushState(
      {},
      '',
      `/profile/${userId}`
    );

    if (isMobile) {
      setShowSidebar(false);
    }
  };

  const handleSelectGroup = group => {
    setSelectedGroup(group);
    setSelectedFriend(null);
    setSelectedProfile(null);
    setFriendNotFound(false);

    window.history.pushState(
      {},
      '',
      `/group/${group._id}`
    );

    if (isMobile) {
      setShowSidebar(false);
    }

    api.patch(
      `/api/groups/${group._id}/read`,
      {},
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    ).catch(err =>
      console.error('Erreur marquage groupe comme lu:', err)
    );
  };

  const handleGroupDeleted = () => {
    setSelectedGroup(null);
    setSelectedFriend(null);
    setSelectedProfile(null);
    setFriendNotFound(false);
    setFriendListRefreshKey(key => key + 1);
    window.history.pushState({}, '', '/');
  };

  const handleBack = () => {
    setSelectedFriend(null);
    setSelectedGroup(null);
    setSelectedProfile(null);
    setFriendNotFound(false);

    window.history.pushState({}, '', '/');
  };

  const handleProfileRelationshipChanged =
    async (action, userId, nickname) => {
      setFriendListRefreshKey(key => key + 1);

      if (
        action === 'removed' ||
        action === 'blocked'
      ) {
        if (
          selectedFriend?._id?.toString() ===
          userId?.toString()
        ) {
          setSelectedFriend(null);
        }
      }

      if (
        action === 'nicknameChanged' &&
        selectedFriend?._id?.toString() ===
          userId?.toString()
      ) {
        setSelectedFriend(prev =>
          prev
            ? {
                ...prev,
                nickname: nickname?.trim() || null
              }
            : prev
        );

        return;
      }

      if (
        action === 'added' ||
        action === 'accepted' ||
        action === 'removed' ||
        action === 'blocked' ||
        action === 'unblocked'
      ) {
        try {
          const res = await api.get('/api/auth/me', {
            headers: {
              Authorization: `Bearer ${token}`
            }
          });

          const friends = res.data.friends || [];

          const current = friends.find(
            f =>
              f.userId?._id?.toString() ===
              selectedFriend?._id?.toString()
          );

          if (current) {
            setSelectedFriend({
              ...current.userId,
              nickname: current.nickname || null
            });
          } else if (
            selectedFriend?._id?.toString() ===
            userId?.toString()
          ) {
            setSelectedFriend(null);
          }
        } catch (err) {
          console.error(err);
        }
      }
    };

  useEffect(() => {
    if (!captchaRequired || !captchaContext) return;
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!siteKey) {
      const message = 'La protection anti-bot n’est pas configurée.';
      if (captchaContext === 'restore') setCancelError(message);
      else setDeleteError(message);
      return;
    }
    const targetRef = captchaContext === 'restore' ? restoreCaptchaRef : deleteCaptchaRef;
    const widgetRef = captchaContext === 'restore' ? restoreCaptchaWidgetRef : deleteCaptchaWidgetRef;
    const renderCaptcha = () => {
      if (!targetRef.current || !window.turnstile || widgetRef.current !== null) return;
      widgetRef.current = window.turnstile.render(targetRef.current, {
        sitekey: siteKey,
        callback: value => setCaptchaToken(value),
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => {
          setCaptchaToken('');
          if (captchaContext === 'restore') setCancelError('La vérification anti-bot a échoué. Réessaie.');
          else setDeleteError('La vérification anti-bot a échoué. Réessaie.');
        }
      });
    };
    if (window.turnstile) renderCaptcha();
    else {
      const existingScript = document.querySelector('script[data-propard-turnstile]');
      if (existingScript) existingScript.addEventListener('load', renderCaptcha, { once: true });
      else {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.dataset.propardTurnstile = 'true';
        script.addEventListener('load', renderCaptcha, { once: true });
        document.head.appendChild(script);
      }
    }
    return () => {
      if (widgetRef.current !== null && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [captchaRequired, captchaContext]);

  const handleCaptchaRequired = (context) => {
    setCaptchaRequired(true);
    setCaptchaContext(context);
    setCaptchaToken('');
    const widgetRef = context === 'restore' ? restoreCaptchaWidgetRef : deleteCaptchaWidgetRef;
    if (widgetRef.current !== null && window.turnstile) {
      window.turnstile.reset(widgetRef.current);
    }
  };

  const closeDeleteModal = () => {
    setShowDeleteModal(false);
    setConfirmAction(null);
    setDeleteError('');
    setDeletePassword('');
    setCaptchaRequired(false);
    setCaptchaContext(null);
    setCaptchaToken('');
  };

  const handleAnonymize = async () => {
    if (!deletePassword || deletePassword.length > 128) {
      setDeleteError('Entre ton mot de passe actuel.');
      return;
    }
    if (captchaRequired && captchaContext === 'delete' && !captchaToken) {
      setDeleteError('Valide le CAPTCHA avant de continuer.');
      return;
    }
    setDeleteLoading(true);
    setDeleteError('');

    try {
      await api.delete('/api/auth/anonymize', {
        data: { password: deletePassword, ...(captchaToken ? { captchaToken } : {}) },
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      setCaptchaRequired(false);
      setCaptchaContext(null);
      setCaptchaToken('');

      logout();
    } catch (e) {
      if (e.response?.data?.captchaRequired) {
        handleCaptchaRequired('delete');
      } else if (captchaRequired && captchaContext === 'delete') {
        setCaptchaToken('');
        if (deleteCaptchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(deleteCaptchaWidgetRef.current);
      }
      setDeleteError(e.response?.data?.error || 'Erreur serveur');
      setDeleteLoading(false);
    }
  };

  const handleDeleteTotal = async () => {
    if (!deletePassword || deletePassword.length > 128) {
      setDeleteError('Entre ton mot de passe actuel.');
      return;
    }
    if (captchaRequired && captchaContext === 'delete' && !captchaToken) {
      setDeleteError('Valide le CAPTCHA avant de continuer.');
      return;
    }
    setDeleteLoading(true);
    setDeleteError('');

    try {
      await api.delete('/api/auth/delete', {
        data: { password: deletePassword, ...(captchaToken ? { captchaToken } : {}) },
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      setCaptchaRequired(false);
      setCaptchaContext(null);
      setCaptchaToken('');

      logout();
    } catch (e) {
      if (e.response?.data?.captchaRequired) {
        handleCaptchaRequired('delete');
      } else if (captchaRequired && captchaContext === 'delete') {
        setCaptchaToken('');
        if (deleteCaptchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(deleteCaptchaWidgetRef.current);
      }
      setDeleteError(e.response?.data?.error || 'Erreur serveur');
      setDeleteLoading(false);
    }
  };

  const handleCancelDeletion = async () => {
    if (captchaRequired && captchaContext === 'restore' && !captchaToken) {
      setCancelError('Valide le CAPTCHA avant de continuer.');
      return;
    }
    setCancelLoading(true);
    setCancelError('');

    try {
      await api.post(
        '/api/auth/cancel-deletion',
        { ...(captchaToken ? { captchaToken } : {}) },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setCaptchaRequired(false);
      setCaptchaContext(null);
      setCaptchaToken('');
      window.location.reload();
    } catch (e) {
      if (e.response?.data?.captchaRequired) {
        handleCaptchaRequired('restore');
      } else if (captchaRequired && captchaContext === 'restore') {
        setCaptchaToken('');
        if (restoreCaptchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(restoreCaptchaWidgetRef.current);
      }
      setCancelError(e.response?.data?.error || 'Erreur serveur');
      setCancelLoading(false);
    }
  };

  const lockPageSelection = locked => {
    document.body.style.userSelect =
      locked ? 'none' : '';

    document.body.style.webkitUserSelect =
      locked ? 'none' : '';
  };

  const handleGrabMoveImpl = e => {
    const g = grabRef.current;

    if (!g) return;

    if (
      g.pointerId != null &&
      e.pointerId !== g.pointerId
    ) return;

    g.raw = {
      x: e.clientX,
      y: e.clientY
    };

    const el = document.elementFromPoint(
      e.clientX,
      e.clientY
    );

    const friendZone =
      el?.closest?.('[data-friend-drop-zone]') || null;
    const groupZone =
      el?.closest?.('[data-group-drop-zone]') || null;

    let target = null;
    if (friendZone) {
      const id = friendZone.getAttribute('data-friend-id');
      if (id && !(g.sourceType === 'friend' && id === g.sourceId)) {
        target = { type: 'friend', id };
      }
    } else if (groupZone) {
      const id = groupZone.getAttribute('data-group-id');
      if (id && !(g.sourceType === 'group' && id === g.sourceId)) {
        target = { type: 'group', id };
      }
    }

    g.dragOverTarget = target;
    g.dragOverFriendId = target
      ? target.type === 'group'
        ? `group:${target.id}`
        : target.id
      : null;
  };

  const forwardGrabbedMessage = async (g, targetId) => {
    const uploadedIds = [];
    try {
      const response = await api.get(
        `/api/auth/user/${targetId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const rawPublicKey = response.data?.publicKey;
      if (!rawPublicKey) throw new Error('Clé publique du destinataire indisponible.');
      const recipientPublicKey = typeof rawPublicKey === 'string'
        ? JSON.parse(rawPublicKey)
        : rawPublicKey;
      const attachments = Array.isArray(g.msg.attachments) ? g.msg.attachments : [];
      if (attachments.length > 10) throw new Error('Ce message contient trop de fichiers pour être transféré.');
      const batchId = crypto.randomUUID();

      for (const rawAttachment of attachments) {
        const fileId = (rawAttachment?._id || rawAttachment?.fileId || rawAttachment)?.toString();
        if (!fileId) continue;
        const downloaded = await downloadConversationFile(fileId, { userId: user?.id, token });
        const file = new File([downloaded.blob], downloaded.name, {
          type: downloaded.type,
          lastModified: Date.now()
        });
        const newFileId = await uploadConversationFile({
          file,
          scope: 'private',
          recipientId: targetId,
          recipientPublicKey,
          userId: user?.id,
          token,
          batchId
        });
        uploadedIds.push(newFileId);
      }

      const myPrivateKeyJwk = await getStoredPrivateKeyJwk(user?.id);
      if (!myPrivateKeyJwk) throw new Error('Clé privée locale introuvable.');
      const sharedKey = await deriveSharedKey(myPrivateKeyJwk, recipientPublicKey);
      const encryptedContent = await encryptMessage(sharedKey, g.msg.content || '');
      socket.emit('sendMessage', {
        receiverId: targetId,
        content: encryptedContent,
        attachmentIds: uploadedIds
      });
    } catch (err) {
      await Promise.all(uploadedIds.map(id =>
        api.delete(`/api/files/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        }).catch(() => {})
      ));
      console.error('Erreur transfert de message (Grab & Send):', err);
      window.alert(err.response?.data?.error || err.message || 'Impossible de transférer le message.');
    }
  };

  const forwardGrabbedMessageToGroup = async (g, targetId) => {
    const uploadedIds = [];
    try {
      const response = await api.get(
        `/api/groups/${targetId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const targetGroup = response.data;
      let groupKey = await getStoredGroupKey(targetGroup._id, targetGroup.keyVersion);

      if (!groupKey) {
        const packageData = targetGroup.keyPackage;
        const senderId = packageData?.senderId?.toString();
        const sender = targetGroup.members?.find(
          member => member._id?.toString() === senderId
        );
        if (!packageData?.encryptedKey || !sender?.publicKey) {
          throw new Error('Clé de chiffrement du groupe indisponible.');
        }
        const privateKey = await getStoredPrivateKeyJwk(user?.id);
        if (!privateKey) throw new Error('Clé privée locale introuvable.');
        const senderPublicKey = typeof sender.publicKey === 'string'
          ? JSON.parse(sender.publicKey)
          : sender.publicKey;
        groupKey = await decryptGroupKeyPackage(
          packageData.encryptedKey,
          privateKey,
          senderPublicKey
        );
        if (!groupKey) throw new Error('Impossible de déchiffrer la clé du groupe.');
        await storeGroupKey(targetGroup._id, targetGroup.keyVersion, groupKey);
      }

      const attachments = Array.isArray(g.msg.attachments) ? g.msg.attachments : [];
      if (attachments.length > 10) throw new Error('Ce message contient trop de fichiers pour être transféré.');
      const batchId = crypto.randomUUID();

      for (const rawAttachment of attachments) {
        const fileId = (rawAttachment?._id || rawAttachment?.fileId || rawAttachment)?.toString();
        if (!fileId) continue;
        const downloaded = await downloadConversationFile(fileId, { userId: user?.id, token });
        const file = new File([downloaded.blob], downloaded.name, {
          type: downloaded.type,
          lastModified: Date.now()
        });
        const newFileId = await uploadConversationFile({
          file,
          scope: 'group',
          groupId: targetGroup._id,
          groupKeyVersion: targetGroup.keyVersion || 1,
          groupMembers: targetGroup.members,
          userId: user?.id,
          token,
          batchId
        });
        uploadedIds.push(newFileId);
      }

      const encryptedContent = await encryptMessage(groupKey, g.msg.content || '');
      socket.emit('sendGroupMessage', {
        groupId: targetGroup._id,
        content: encryptedContent,
        keyVersion: targetGroup.keyVersion || 1,
        attachmentIds: uploadedIds
      });
    } catch (err) {
      await Promise.all(uploadedIds.map(id =>
        api.delete(`/api/files/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        }).catch(() => {})
      ));
      console.error('Erreur transfert de message vers un groupe (Grab & Send):', err);
      window.alert(err.response?.data?.error || err.message || 'Impossible de transférer le message vers ce groupe.');
    }
  };

  const handleGrabEndImpl = e => {
    const g = grabRef.current;

    if (!g) return;

    if (
      g.pointerId != null &&
      e &&
      e.pointerId !== g.pointerId
    ) return;

    window.removeEventListener(
      'pointermove',
      g.moveHandler
    );

    window.removeEventListener('touchstart', g.touchStartHandler, true);
    window.removeEventListener('touchmove', g.touchMoveHandler, true);
    window.removeEventListener('touchend', g.touchEndHandler, true);
    window.removeEventListener('touchcancel', g.touchEndHandler, true);

    window.removeEventListener(
      'pointerup',
      g.endHandler
    );

    window.removeEventListener(
      'pointercancel',
      g.endHandler
    );

    cancelAnimationFrame(g.rafId);

    lockPageSelection(false);

    const target = g.dragOverTarget;

    if (target) {
      const targetKey = target.type === 'group'
        ? `group:${target.id}`
        : target.id;
      setGrabVisual(
        v =>
          v && {
            ...v,
            landing: true,
            dragOverFriendId: targetKey
          }
      );

      if (target.type === 'group') {
        forwardGrabbedMessageToGroup(g, target.id);
      } else {
        forwardGrabbedMessage(g, target.id);
      }

      setTimeout(() => {
        setGrabVisual(null);
        grabRef.current = null;

        if (g.forcedSidebarOpen) {
          setShowSidebar(false);
        }
      }, 190);
    } else {
      setGrabVisual(
        v =>
          v && {
            ...v,
            x: g.originRect.left,
            y: g.originRect.top,
            rotation: 0,
            returning: true,
            dragOverFriendId: null
          }
      );

      setTimeout(() => {
        setGrabVisual(null);
        grabRef.current = null;

        if (g.forcedSidebarOpen) {
          setShowSidebar(false);
        }
      }, 260);
    }
  };

  const handleGrabStart = (
    {
      msg,
      clientX,
      clientY,
      rect,
      pointerId
    },
    sourceConversation
  ) => {
    if (grabRef.current) return;

    const wasSidebarHidden =
      isMobile && !showSidebar;

    if (wasSidebarHidden) {
      setShowSidebar(true);
    }

    lockPageSelection(true);

    const moveHandler = e =>
      handleGrabMoveImpl(e);

    const touchStartHandler = e => {
      const g = grabRef.current;
      if (!g || g.secondaryTouchId != null) return;
      const touch = Array.from(e.changedTouches || []).find(item =>
        item.identifier !== g.primaryTouchId
      );
      if (!touch) return;
      g.secondaryTouchId = touch.identifier;
      g.scrollLastY = touch.clientY;
    };

    const touchMoveHandler = e => {
      const g = grabRef.current;
      if (!g || g.secondaryTouchId == null) return;
      const touch = Array.from(e.touches || []).find(item =>
        item.identifier === g.secondaryTouchId
      );
      if (!touch) return;
      const deltaY = g.scrollLastY - touch.clientY;
      g.scrollLastY = touch.clientY;
      if (deltaY !== 0 && sidebarRef.current) {
        e.preventDefault();
        sidebarRef.current.scrollTop += deltaY;
      }
    };

    const touchEndHandler = e => {
      const g = grabRef.current;
      if (!g || g.secondaryTouchId == null) return;
      const ended = Array.from(e.changedTouches || []).some(item =>
        item.identifier === g.secondaryTouchId
      );
      if (ended) {
        g.secondaryTouchId = null;
        g.scrollLastY = null;
      }
    };

    const endHandler = e =>
      handleGrabEndImpl(e);

    grabRef.current = {
      msg,
      sourceType: sourceConversation?.type || null,
      sourceId: sourceConversation?.id?.toString() || null,
      originRect: rect,
      pointerId:
        pointerId != null
          ? pointerId
          : null,
      primaryTouchId: null,
      secondaryTouchId: null,
      scrollLastY: null,
      raw: {
        x: clientX,
        y: clientY
      },
      prevRaw: {
        x: clientX,
        y: clientY
      },
      ghost: {
        x: rect.left,
        y: rect.top
      },
      rotation: 0,
      dragOverFriendId: null,
      dragOverTarget: null,
      forcedSidebarOpen:
        wasSidebarHidden,
      moveHandler,
      touchStartHandler,
      touchMoveHandler,
      touchEndHandler,
      endHandler,
      rafId: null
    };

    setGrabVisual({
      msgId: msg._id,
      x: rect.left,
      y: rect.top,
      width: rect.width,
      rotation: 0,
      content: msg.content,
      dragOverFriendId: null,
      landing: false,
      returning: false
    });

    window.addEventListener(
      'pointermove',
      moveHandler,
      {
        passive: false
      }
    );

    window.addEventListener('touchstart', touchStartHandler, true);
    window.addEventListener('touchmove', touchMoveHandler, { capture: true, passive: false });
    window.addEventListener('touchend', touchEndHandler, true);
    window.addEventListener('touchcancel', touchEndHandler, true);

    window.addEventListener(
      'pointerup',
      endHandler
    );

    window.addEventListener(
      'pointercancel',
      endHandler
    );

    const loop = () => {
      const g =
        grabRef.current;

      if (!g) return;

      const FOLLOW = 0.28;

      const targetX =
        g.raw.x -
        g.originRect.width / 2;

      const targetY =
        g.raw.y - 24;

      g.ghost.x +=
        (targetX - g.ghost.x) *
        FOLLOW;

      g.ghost.y +=
        (targetY - g.ghost.y) *
        FOLLOW;

      const vx =
        g.raw.x -
        g.prevRaw.x;

      g.prevRaw = {
        x: g.raw.x,
        y: g.raw.y
      };

      const targetRotation =
        Math.max(
          -8,
          Math.min(8, vx * 1.4)
        );

      g.rotation +=
        (targetRotation -
          g.rotation) *
        0.25;

      setGrabVisual(
        v =>
          v && {
            ...v,
            x: g.ghost.x,
            y: g.ghost.y,
            rotation: g.rotation,
            dragOverFriendId:
              g.dragOverFriendId
          }
      );

      g.rafId =
        requestAnimationFrame(loop);
    };

    grabRef.current.rafId =
      requestAnimationFrame(loop);
  };

  return (
    <div style={styles.layout}>
      {isMobile &&
        showSidebar && (
          <div
            style={styles.overlay}
            onClick={() =>
              setShowSidebar(false)
            }
          />
        )}

      <div
        ref={sidebarRef}
        style={{
          ...styles.sidebar,
          position: isMobile
            ? 'fixed'
            : 'relative',
          top: isMobile ? 0 : 'auto',
          left: isMobile ? 0 : 'auto',
          bottom: isMobile
            ? 0
            : 'auto',
          transform: isMobile
            ? showSidebar
              ? 'translateX(0)'
              : 'translateX(-100%)'
            : 'translateX(0)'
        }}
      >
        <div style={styles.sidebarHeader}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap'
            }}
          >
            <a
              href="/help"
              style={styles.helpLink}
            >
              help
            </a>

            {staffAccess && (
              <a
                href="/staff"
                style={styles.staffLink}
              >
                Staff
              </a>
            )}

            <span style={styles.appName}>
              Propard
              <span
                style={{
                  color: 'var(--accent)'
                }}
              >
                .
              </span>
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '6px',
              alignItems: 'center'
            }}
          >
            <a
              href="https://discord.gg/hsMdJQz6EY"
              target="_blank"
              rel="noreferrer"
              style={styles.discordLink}
              aria-label="Rejoindre le Discord de Propard"
              title="Discord"
            >
              <img src="/icons/discord.svg" alt="Discord" style={{ width: 22, height: 22, display: 'block', filter: theme === 'dark' ? 'invert(1)' : 'none' }} />
            </a>

            <button
              onClick={toggleTheme}
              style={styles.iconBtn}
            >
              {theme === 'dark'
                ? <PropardIcon name="sun" />
                : <PropardIcon name="moon" />}
            </button>

            {isMobile && (
              <button
                onClick={() =>
                  setShowSidebar(false)
                }
                style={{ ...styles.iconBtn, color: 'var(--text-primary)' }}
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {user?.pendingDeletion && (
          <div style={styles.pendingBanner}>
            <p style={styles.pendingBannerText}>
              ⏳ Compte en cours de suppression
              {user.deletionExpiresAt
                ? ` — restaurable jusqu'au ${new Date(
                    user.deletionExpiresAt
                  ).toLocaleDateString(
                    'fr-FR'
                  )}`
                : ''}
            </p>

            <button
              style={styles.pendingBannerBtn}
              onClick={handleCancelDeletion}
              disabled={cancelLoading}
            >
              {cancelLoading
                ? '...'
                : 'Annuler la suppression'}
            </button>

            {captchaRequired && captchaContext === 'restore' && <div ref={restoreCaptchaRef} style={{ marginTop: 8 }} />}

            {cancelError && (
              <p
                style={
                  styles.pendingBannerError
                }
              >
                {cancelError}
              </p>
            )}
          </div>
        )}

        <div style={styles.ipCard}>
          <p style={styles.ipLabel}>
            Ton adresse
          </p>

          <p style={styles.ipValue}>
            {hideIp
              ? '███.███.███.███'
              : user?.ipAlias}
          </p>

          <div
            style={{
              display: 'flex',
              gap: '6px',
              justifyContent: 'center'
            }}
          >
            <button
              style={styles.copyBtn}
              onClick={() =>
                navigator.clipboard.writeText(
                  user?.ipAlias
                )
              }
            >
              <><PropardIcon name="copy" size={15} /> Copier</>
            </button>

            <button
              style={styles.copyBtn}
              onClick={() => {
                const next = !hideIp;

                setHideIp(next);

                localStorage.setItem(
                  'propard_hideIp',
                  next
                );
              }}
            >
              {hideIp
                ? <><PropardIcon name="eye" size={15} /> Afficher</>
                : <><PropardIcon name="eyeOff" size={15} /> Masquer</>}
            </button>
          </div>
        </div>

        <button
          style={styles.addBtn}
          onClick={() =>
            setShowAddFriend(true)
          }
        >
          + Ajouter un ami
        </button>

        <PropardAIEntry />

        <FriendList
          token={token}
          userId={user?.id}
          selectedFriend={selectedFriend}
          selectedGroup={selectedGroup}
          onSelectFriend={handleSelectFriend}
          onSelectGroup={handleSelectGroup}
          onCreateGroup={() => setShowGroupManager(true)}
          onOpenProfile={handleOpenProfile}
          hideFriendIps={hideFriendIps}
          setHideFriendIps={value => {
            setHideFriendIps(value);

            localStorage.setItem(
              'propard_hideFriendIps',
              value
            );
          }}
          dragOverFriendId={
            grabVisual?.dragOverFriendId ||
            null
          }
          refreshKey={friendListRefreshKey}
        />

        <button
          style={styles.profileBtn}
          onClick={() =>
            handleOpenProfile(user?.id)
          }
        >
          <div style={styles.profileAvatar}>
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt=""
                style={
                  styles.profileAvatarImg
                }
              />
            ) : (
              (
                user?.displayName ||
                user?.username ||
                '?'
              )[0].toUpperCase()
            )}
          </div>

          <div style={styles.profileInfo}>
            <span style={styles.profileName}>
              {user?.displayName ||
                user?.username}
            </span>

            <span
              style={
                styles.profileUsername
              }
            >
              @{user?.username}
            </span>
          </div>
        </button>

        <button
          style={styles.logoutBtn}
          onClick={() => setShowLogoutConfirm(true)}
        >
          Déconnexion
        </button>

        <button
          style={styles.deleteAccountBtn}
          onClick={() =>
            setShowDeleteModal(true)
          }
        >
          Supprimer mon compte
        </button>
      </div>

      <div style={styles.main}>
        {!selectedFriend &&
          !selectedGroup &&
          !selectedProfile &&
          !friendNotFound && (
            <button
              type="button"
              onClick={() =>
                setShowOfflineGame(true)
              }
              style={styles.gameBtn}
              title="Propard Space"
              aria-label="Ouvrir Propard Space"
            >
              <PropardIcon name="gamepad" size={22} />
            </button>
          )}

        {isMobile &&
          !selectedFriend &&
          !selectedGroup &&
          !selectedProfile &&
          !friendNotFound && (
            <div style={styles.mobileHeader}>
              <button
                style={styles.hamburger}
                onClick={() =>
                  setShowSidebar(true)
                }
              >
                ☰
              </button>

              <span
                style={styles.mobileTitle}
              >
                Propard
              </span>

              <div
                style={{
                  width: '36px'
                }}
              />
            </div>
          )}

        {isMobile &&
          (selectedFriend ||
            (selectedGroup && !groupProfileOpen) ||
            selectedProfile ||
            friendNotFound) && (
            <div style={styles.mobileHeader}>
              <button
                style={styles.hamburger}
                onClick={handleBack}
              >
                ←
              </button>

              <div
                style={{
                  width: '36px'
                }}
              />
            </div>
          )}

        {friendKeyChangeWarning && selectedFriend?._id?.toString() === friendKeyChangeWarning.friendId && (
          <div style={styles.pendingBanner}>
            <p style={styles.pendingBannerText}>
              La clé de sécurité de {friendKeyChangeWarning.friendName} a changé. Vérifie la nouvelle empreinte avec cette personne via un canal de confiance avant d’envoyer des messages sensibles.
            </p>
            {friendKeyChangeWarning.previousFingerprint && (
              <p style={styles.pendingBannerText}>
                Ancienne empreinte : {friendKeyChangeWarning.previousFingerprint.match(/.{1,4}/g).join(' ')}
              </p>
            )}
            {friendKeyChangeWarning.currentFingerprint && (
              <p style={styles.pendingBannerText}>
                Nouvelle empreinte : {friendKeyChangeWarning.currentFingerprint.match(/.{1,4}/g).join(' ')}
              </p>
            )}
            {friendKeyChangeWarning.currentFingerprint && (
              <button
                style={styles.pendingBannerBtn}
                onClick={() => {
                  localStorage.setItem(friendKeyChangeWarning.storageKey, friendKeyChangeWarning.currentFingerprint);
                  setFriendKeyChangeWarning(null);
                }}
              >
                J’ai vérifié cette nouvelle empreinte
              </button>
            )}
          </div>
        )}

        {selectedProfile ? (
          <ProfilePage
            userId={selectedProfile}
            isMobile={isMobile}
            onBack={handleBack}
            onOpenChat={friend => {
              setSelectedProfile(null);
              setSelectedFriend(friend);

              window.history.pushState(
                {},
                '',
                `/chat/${friend._id}`
              );

              if (isMobile) {
                setShowSidebar(false);
              }
            }}
            onRelationshipChanged={
              handleProfileRelationshipChanged
            }
          />
        ) : selectedGroup ? (
          <GroupChat
            group={selectedGroup}
            token={token}
            userId={user?.id}
            hideIp={hideIp}
            onProfileVisibilityChange={setGroupProfileOpen}
            onBack={handleBack}
            onDeleted={handleGroupDeleted}
            onGrabStart={payload =>
              handleGrabStart(
                payload,
                { type: 'group', id: selectedGroup?._id }
              )
            }
            grabbedMessageId={
              grabVisual?.msgId || null
            }
          />
        ) : selectedFriend ? (
          <Chat
            friend={selectedFriend}
            initialDraft={initialDraft}
            onInitialDraftSent={onInitialDraftSent}
            token={token}
            userId={user?.id}
            readReceiptsEnabled={user?.readReceiptsEnabled !== false}
            hideFriendIps={hideFriendIps}
            hideIp={hideIp}
            isMobile={isMobile}
            onGrabStart={payload =>
              handleGrabStart(
                payload,
                { type: 'friend', id: selectedFriend?._id }
              )
            }
            grabbedMessageId={
              grabVisual?.msgId || null
            }
          />
        ) : friendNotFound ? (
          <div style={styles.empty}>
            <p
              style={{
                fontSize: '48px'
              }}
            >
              🚫
            </p>

            <p style={styles.emptyText}>
              Tu n'as pas cet ami
            </p>

            <button
              style={styles.backBtn}
              onClick={handleBack}
            >
              Retour
            </button>
          </div>
        ) : (
          <div style={styles.empty}>
            <p
              style={{
                fontSize: '48px',
                display: 'flex',
                justifyContent: 'center'
              }}
            >
              <PropardIcon name="message" size={48} />
            </p>

            <p style={styles.emptyText}>
              {isMobile
                ? 'Appuie sur ☰ pour voir tes amis'
                : 'Sélectionne un ami pour chatter'}
            </p>
          </div>
        )}

        <footer style={styles.legalFooter}>
          <span>© 2026 Propard</span>
          <a href="/privacy" style={styles.legalFooterLink}>Confidentialité</a>
          <a href="/terms" style={styles.legalFooterLink}>CGU</a>
          <a href="/copyright" style={styles.legalFooterLink}>Copyright</a>
        </footer>
      </div>

      {showAddFriend && (
        <AddFriend
          token={token}
          onClose={() =>
            setShowAddFriend(false)
          }
        />
      )}

      {showGroupManager && (
        <GroupManager
          token={token}
          onClose={() => {
            setShowGroupManager(false);
            setFriendListRefreshKey(key => key + 1);
          }}
          onCreated={group => {
            setShowGroupManager(false);
            setFriendListRefreshKey(key => key + 1);
            if (group) {
              handleSelectGroup(group);
            }
          }}
        />
      )}

      {incomingCall && (
        <VoiceCall
          friend={incomingCall.friend}
          userId={user?.id}
          token={token}
          onClose={() =>
            setIncomingCall(null)
          }
          incomingOffer={
            incomingCall.offer
          }
          videoCall={incomingCall.videoCall}
        />
      )}

      {incomingGroupCall && (
        <GroupVoiceCall
          group={incomingGroupCall.group}
          userId={user?.id}
          token={token}
          hideIp={hideIp}
          incomingCall
          callId={incomingGroupCall.callId}
          videoCall={incomingGroupCall.videoCall}
          onClose={() => setIncomingGroupCall(null)}
        />
      )}

      {grabVisual && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            width: grabVisual.width,
            maxWidth: '65%',
            padding: '10px 14px',
            borderRadius: '12px',
            background: 'var(--accent)',
            color: '#fff',
            fontSize: '14px',
            lineHeight: '1.4',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            boxShadow:
              '0 14px 30px rgba(0,0,0,0.35)',
            pointerEvents: 'none',
            userSelect: 'none',
            zIndex: 500,
            opacity:
              grabVisual.landing ? 0 : 1,
            transform: `translate(${grabVisual.x}px, ${grabVisual.y}px) rotate(${grabVisual.rotation}deg) scale(${grabVisual.landing ? 0.82 : 1.04})`,
            transition:
              grabVisual.returning
                ? 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)'
                : grabVisual.landing
                  ? 'transform 0.19s ease-out, opacity 0.19s ease-out'
                  : 'none'
          }}
        >
          {grabVisual.content}
        </div>
      )}

      {showLogoutConfirm && (
        <div
          style={styles.modalOverlay}
          onClick={() => setShowLogoutConfirm(false)}
        >
          <div
            style={styles.modal}
            onClick={e => e.stopPropagation()}
          >
            <h2 style={styles.modalTitle}>Confirmer la déconnexion</h2>
            <p style={styles.modalText}>
              Es-tu sûr de vouloir te déconnecter de Propard ?
            </p>
            <button
              type="button"
              style={styles.modalBtnCancel}
              onClick={() => setShowLogoutConfirm(false)}
            >
              Annuler
            </button>
            <button
              type="button"
              style={styles.modalBtnDanger}
              onClick={logout}
            >
              Se déconnecter
            </button>
          </div>
        </div>
      )}

      {showDeleteModal &&
        !confirmAction && (
          <div
            style={styles.modalOverlay}
            onClick={closeDeleteModal}
          >
            <div
              style={styles.modal}
              onClick={e =>
                e.stopPropagation()
              }
            >
              <h2
                style={styles.modalTitle}
              >
                Supprimer mon compte
              </h2>

              <p
                style={styles.modalText}
              >
                Choisis une option :
              </p>

              <div
                style={styles.modalOption}
              >
                <h3
                  style={
                    styles.modalOptionTitle
                  }
                >
                  Option A —
                  Anonymisation
                  (réversible 30 jours)
                </h3>

                <p
                  style={
                    styles.modalOptionDesc
                  }
                >
                  Ton pseudo est masqué
                  immédiatement mais tes
                  messages et tes amitiés
                  restent intacts. Tu peux
                  te reconnecter pendant
                  30 jours pour annuler.
                </p>

                <button
                  style={
                    styles.modalBtnWarn
                  }
                  onClick={() =>
                    setConfirmAction(
                      'anonymize'
                    )
                  }
                  disabled={deleteLoading}
                >
                  Anonymiser mon compte
                </button>
              </div>

              <div
                style={styles.modalDivider}
              />

              <div
                style={styles.modalOption}
              >
                <h3
                  style={
                    styles.modalOptionTitle
                  }
                >
                  Option B —
                  Suppression totale
                  (immédiate)
                </h3>

                <p
                  style={
                    styles.modalOptionDesc
                  }
                >
                  Ton compte et tous tes
                  messages sont
                  définitivement supprimés
                  tout de suite.
                </p>

                <button
                  style={
                    styles.modalBtnDanger
                  }
                  onClick={() =>
                    setConfirmAction(
                      'delete'
                    )
                  }
                  disabled={deleteLoading}
                >
                  Tout supprimer
                  définitivement
                </button>
              </div>

              <button
                style={
                  styles.modalBtnCancel
                }
                onClick={closeDeleteModal}
              >
                Annuler
              </button>
            </div>
          </div>
        )}

      {showDeleteModal &&
        confirmAction && (
          <div
            style={styles.modalOverlay}
            onClick={() => {
              setConfirmAction(null);
              setDeleteError('');
            }}
          >
            <div
              style={styles.modal}
              onClick={e =>
                e.stopPropagation()
              }
            >
              <h2
                style={styles.modalTitle}
              >
                {confirmAction ===
                'anonymize'
                  ? "Confirmer l'anonymisation ?"
                  : 'Confirmer la suppression définitive ?'}
              </h2>

              <p
                style={
                  styles.modalOptionDesc
                }
              >
                {confirmAction ===
                'anonymize'
                  ? 'Ton pseudo sera masqué tout de suite pour tout le monde. Tu pourras te reconnecter pendant 30 jours pour annuler.'
                  : 'Cette action supprime immédiatement et irréversiblement ton compte et tous tes messages.'}
              </p>

              <input
                type="password"
                value={deletePassword}
                onChange={e => setDeletePassword(e.target.value)}
                placeholder="Mot de passe actuel"
                autoComplete="current-password"
                maxLength={128}
                disabled={deleteLoading}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '11px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '14px'
                }}
              />
              {captchaRequired && captchaContext === 'delete' && <div ref={deleteCaptchaRef} style={{ marginTop: 12 }} />}

              {deleteError && (
                <p
                  style={styles.modalError}
                >
                  {deleteError}
                </p>
              )}

              <button
                style={
                  confirmAction ===
                  'anonymize'
                    ? styles.modalBtnWarn
                    : styles.modalBtnDanger
                }
                onClick={
                  confirmAction ===
                  'anonymize'
                    ? handleAnonymize
                    : handleDeleteTotal
                }
                disabled={deleteLoading}
              >
                {deleteLoading
                  ? '...'
                  : 'Oui, je confirme'}
              </button>

              <button
                style={
                  styles.modalBtnCancel
                }
                onClick={() => {
                  setConfirmAction(null);
                  setDeleteError('');
                  setDeletePassword('');
                }}
                disabled={deleteLoading}
              >
                Retour
              </button>
            </div>
          </div>
        )}

      {showOfflineGame && (
        <div style={styles.gameOverlay}>
          <button
            type="button"
            onClick={() =>
              setShowOfflineGame(false)
            }
            style={styles.gameCloseBtn}
            title="Retour à Propard"
            aria-label="Retour à Propard"
          >
            ← Propard
          </button>

          <OfflineGame
            manual
            onRetry={() =>
              setShowOfflineGame(false)
            }
          />
        </div>
      )}
    </div>
  );
}

const styles = {
  layout: {
    position: 'fixed',
    top: 'var(--propard-app-viewport-offset-top, 0px)',
    left: 0,
    right: 0,
    width: '100%',
    display: 'flex',
    height: 'var(--propard-app-viewport-height, 100dvh)',
    minHeight: 0,
    background: 'var(--bg-primary)',
    overflow: 'hidden',
    overscrollBehavior: 'none'
  },

  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.5)',
    zIndex: 99
  },

  sidebar: {
    width: '280px',
    flexShrink: 0,
    zIndex: 100,
    display: 'flex',
    flexDirection: 'column',
    padding: 'max(16px, env(safe-area-inset-top)) 16px 16px',
    gap: '12px',
    overflowY: 'auto',
    touchAction: 'pan-y',
    WebkitOverflowScrolling: 'touch',
    overscrollBehaviorY: 'contain',
    background: 'var(--bg-secondary)',
    borderRight: '1px solid var(--border)',
    transition: 'transform 0.25s ease'
  },

  sidebarHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },

  appName: {
    fontFamily: 'var(--font-mono)',
    fontSize: '20px',
    fontWeight: '700'
  },

  helpLink: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    textDecoration: 'none',
    marginBottom: '2px'
  },

  staffLink: {
    fontSize: '11px',
    fontWeight: '700',
    color: 'var(--accent)',
    textDecoration: 'none',
    border: '1px solid var(--accent)',
    borderRadius: '6px',
    padding: '3px 7px',
    lineHeight: 1.2
  },

  discordLink: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '6px 10px',
    fontSize: '13px',
    color: 'var(--text-secondary)',
    textDecoration: 'none',
    display: 'flex',
    alignItems: 'center'
  },

  gameBtn: {
    position: 'absolute',
    top: 'calc(env(safe-area-inset-top) + 14px)',
    right: '14px',
    width: '30px',
    height: '30px',
    padding: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    fontSize: '14px',
    cursor: 'pointer',
    opacity: 0.65,
    zIndex: 20,
    transition:
      'opacity 0.15s ease, transform 0.15s ease'
  },

  iconBtn: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '6px 10px',
    fontSize: '16px'
  },

  pendingBanner: {
    background: 'rgba(240, 180, 60, 0.12)',
    border: '1px solid var(--accent)',
    borderRadius: 'var(--radius)',
    padding: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },

  pendingBannerText: {
    fontSize: '12px',
    color: 'var(--text-primary)',
    lineHeight: '1.4'
  },

  pendingBannerBtn: {
    background: 'var(--accent)',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    padding: '8px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer'
  },

  pendingBannerError: {
    color: 'var(--danger)',
    fontSize: '12px'
  },

  ipCard: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius)',
    padding: '14px',
    textAlign: 'center'
  },

  ipLabel: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    marginBottom: '6px'
  },

  ipValue: {
    fontFamily: 'var(--font-mono)',
    fontSize: '17px',
    fontWeight: '700',
    color: 'var(--accent)',
    marginBottom: '10px'
  },

  copyBtn: {
    background: 'var(--accent-glow)',
    color: 'var(--accent)',
    border: '1px solid var(--accent)',
    borderRadius: '6px',
    padding: '5px 12px',
    fontSize: '12px',
    fontWeight: '600'
  },

  addBtn: {
    background: 'var(--accent)',
    color: '#fff',
    borderRadius: '8px',
    padding: '10px',
    fontSize: '14px',
    fontWeight: '600'
  },

  profileBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    width: '100%',
    padding: '9px',
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    color: 'var(--text-primary)',
    cursor: 'pointer',
    textAlign: 'left'
  },

  profileAvatar: {
    width: '38px',
    height: '38px',
    flexShrink: 0,
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '1px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '15px',
    fontWeight: '700',
    color: 'var(--accent)',
    overflow: 'hidden'
  },

  profileAvatarImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },

  profileInfo: {
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '2px'
  },

  profileName: {
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--text-primary)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  profileUsername: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  logoutBtn: {
    background: 'transparent',
    color: 'var(--danger)',
    border: '1px solid var(--danger)',
    borderRadius: '8px',
    padding: '8px',
    fontSize: '13px'
  },

  deleteAccountBtn: {
    background: 'transparent',
    color: 'var(--text-muted)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '8px',
    fontSize: '12px',
    marginTop: 'auto',
    cursor: 'pointer'
  },

  main: {
    position: 'relative',
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden'
  },

  legalFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: '10px',
    padding: '10px 12px',
    borderTop: '1px solid var(--border)',
    color: 'var(--text-muted)',
    fontSize: '11px',
    flexShrink: 0
  },

  legalFooterLink: {
    color: 'var(--text-muted)',
    textDecoration: 'none'
  },

  mobileHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 'max(12px, env(safe-area-inset-top)) 16px 12px',
    background: 'var(--bg-secondary)',
    borderBottom: '1px solid var(--border)'
  },

  hamburger: {
    background: 'var(--bg-tertiary)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '6px 10px',
    fontSize: '18px'
  },

  mobileTitle: {
    fontFamily: 'var(--font-mono)',
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--text-primary)'
  },

  empty: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px'
  },

  emptyText: {
    color: 'var(--text-secondary)',
    fontSize: '15px'
  },

  backBtn: {
    background: 'var(--accent)',
    color: '#fff',
    borderRadius: '8px',
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: '600',
    border: 'none',
    cursor: 'pointer',
    marginTop: '8px'
  },

  gameOverlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 1000,
    background: 'var(--bg-primary)'
  },

  gameCloseBtn: {
    position: 'fixed',
    top: 'max(12px, env(safe-area-inset-top))',
    left: '12px',
    zIndex: 1100,
    background: 'var(--bg-secondary)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
    borderRadius: '9px',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
    boxShadow:
      '0 4px 18px rgba(0,0,0,0.25)',
    opacity: 0.92
  },

  modalOverlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.7)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 300,
    padding: '16px'
  },

  modal: {
    background: 'var(--bg-secondary)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius)',
    padding: '32px',
    width: '100%',
    maxWidth: '440px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px'
  },

  modalTitle: {
    fontSize: '20px',
    fontWeight: '700',
    color: 'var(--text-primary)'
  },

  modalText: {
    fontSize: '14px',
    color: 'var(--text-secondary)'
  },

  modalOption: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },

  modalOptionTitle: {
    fontSize: '15px',
    fontWeight: '600',
    color: 'var(--text-primary)'
  },

  modalOptionDesc: {
    fontSize: '13px',
    color: 'var(--text-secondary)',
    lineHeight: '1.5'
  },

  modalDivider: {
    height: '1px',
    background: 'var(--border)'
  },

  modalBtnWarn: {
    background: 'var(--bg-tertiary)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '10px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer'
  },

  modalBtnDanger: {
    background: 'var(--danger)',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '10px',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer'
  },

  modalBtnCancel: {
    background: 'transparent',
    color: 'var(--text-muted)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '8px',
    fontSize: '13px',
    cursor: 'pointer'
  },

  modalError: {
    color: 'var(--danger)',
    fontSize: '13px',
    textAlign: 'center'
  }
};
