import PropardIcon from './PropardIcon';
import React, { useCallback, useEffect, useState, useRef } from 'react';
import api from '../utils/api';
import socket from '../socket';
import VoiceCall from './VoiceCall';
import MessageReactions from './MessageReactions';
import FileAttachments from './FileAttachments';
import ConversationGallery from './ConversationGallery';
import ConversationSharedNote from './ConversationSharedNote';
import E2EEVerification from './E2EEVerification';
import PollMessage from './PollMessage';
import PollComposer from './PollComposer';
import ScheduledMessageControl from './ScheduledMessageControl';
import VoiceMessageRecorder from './VoiceMessageRecorder';
import FileUploadButton from './FileUploadButton';
import EmojiPicker from './EmojiPicker';
import LinkText from './LinkText';
import MessageTranslation from './MessageTranslation';
import { uploadConversationFile, downloadConversationMedia } from '../utils/fileUpload';
import {
  deriveSharedKey,
  encryptMessage,
  decryptMessage,
  getStoredPrivateKeyJwk
} from '../utils/crypto';

export default function Chat({
  friend,
  token,
  userId,
  hideFriendIps,
  hideIp = false,
  onGrabStart,
  grabbedMessageId,
  readReceiptsEnabled = true,
  initialDraft = null,
  onInitialDraftSent
}) {
  const [messages, setMessages] = useState([]);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [showConversationToolsMenu, setShowConversationToolsMenu] = useState(false);

  useEffect(() => {
    const updateMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', updateMobile);
    return () => window.removeEventListener('resize', updateMobile);
  }, []);
  const reactionNotificationAudioRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [input, setInput] = useState('');
  const [incomingDraftPending, setIncomingDraftPending] = useState(false);
  const initialDraftAppliedRef = useRef(false);
  const [messageExpiry, setMessageExpiry] = useState(0);
  const [pollOpen, setPollOpen] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [awaitingAttachmentAck, setAwaitingAttachmentAck] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const pendingAttachmentIdsRef = useRef([]);
  const pendingDraftAttachmentIdsRef = useRef([]);
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [contextMenu, setContextMenu] = useState(null);
  const [inCall, setInCall] = useState(null);
  const [friendPublicKey, setFriendPublicKey] = useState(null);
  const [friendKeyLoading, setFriendKeyLoading] = useState(true);
  const [keyError, setKeyError] = useState(null);
  const [sharedKey, setSharedKey] = useState(null);

  useEffect(() => {
    const audio = new Audio('/notification.wav');
    audio.preload = 'auto';
    reactionNotificationAudioRef.current = audio;
    return () => {
      audio.pause();
      audio.currentTime = 0;
      reactionNotificationAudioRef.current = null;
    };
  }, []);

  const [reportTarget, setReportTarget] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const captchaRef = useRef(null);
  const captchaWidgetRef = useRef(null);

  const bottomRef = useRef(null);
  const longPressTimer = useRef(null);

  const lastTapRef = useRef({ id: null, time: 0 });
  const grabHoldTimerRef = useRef(null);
  const grabCandidateRef = useRef(null);
  const DOUBLE_TAP_WINDOW_MS = 300;
  const HOLD_TO_GRAB_MS = 180;
  const MOVE_CANCEL_PX = 12;

   const normalize = id => id?.toString();
  const myId = normalize(userId);

  const toggleMessageReaction = async (messageId, emoji) => {
    try {
      const res = await api.post(
        `/api/friends/messages/${messageId}/reactions`,
        { emoji },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessages(prev => prev.map(message =>
        message._id?.toString() === messageId?.toString()
          ? { ...message, reactions: res.data.reactions }
          : message
      ));
    } catch (err) {
      console.error('Erreur réaction message:', err);
    }
  };

  const toggleMessagePin = async (message, pinned) => {
    try {
      const res = await api.patch(
        `/api/friends/messages/${message._id}/pin`,
        { pinned },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessages(prev => prev.map(item =>
        item._id?.toString() === message._id?.toString()
          ? { ...item, pinned: res.data.pinned, pinnedAt: res.data.pinnedAt, pinnedBy: res.data.pinnedBy }
          : item
      ));
      setContextMenu(null);
    } catch (error) {
      console.error('Erreur épinglage du message:', error);
      setLoadError(error.response?.data?.error || 'Impossible de modifier l’épinglage.');
    }
  };

  const friendName =
    friend?.nickname?.trim() ||
    friend?.displayName?.trim() ||
    friend?.username ||
    'Ami';

  useEffect(() => {
    return () => {
      clearTimeout(grabHoldTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!captchaRequired) return;
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!siteKey) {
      setReportError('La protection anti-bot n’est pas configurée.');
      return;
    }
    const renderCaptcha = () => {
      if (!captchaRef.current || !window.turnstile || captchaWidgetRef.current !== null) return;
      captchaWidgetRef.current = window.turnstile.render(captchaRef.current, {
        sitekey: siteKey,
        callback: value => {
          setCaptchaToken(value);
        },
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => {
          setCaptchaToken('');
          setReportError('La vérification anti-bot a échoué. Réessaie.');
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
      if (captchaWidgetRef.current !== null && window.turnstile) window.turnstile.remove(captchaWidgetRef.current);
      captchaWidgetRef.current = null;
    };
  }, [captchaRequired]);

  useEffect(() => {
    if (!friend?._id) return undefined;
    let cancelled = false;

    const loadFriendKey = async () => {
      setFriendKeyLoading(true);
      setFriendPublicKey(null);
      setKeyError(null);

      try {
        let publicKey = friend.publicKey;

        if (!publicKey) {
          const res = await api.get(
            `/api/auth/user/${friend._id}`,
            {
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );

          publicKey = res.data?.publicKey;
        }

        if (cancelled) return;

        if (!publicKey) {
          setKeyError('La clé publique de cet ami est indisponible. Réessaie plus tard ou contacte le support.');
          return;
        }

        try {
          const parsedKey = typeof publicKey === 'string'
            ? JSON.parse(publicKey)
            : publicKey;

          if (!parsedKey || parsedKey.kty !== 'EC' || parsedKey.crv !== 'P-256') {
            throw new Error('Format de clé publique invalide.');
          }

          setFriendPublicKey(parsedKey);
        } catch {
          setKeyError('La clé publique de cet ami est invalide. Contacte le support Propard.');
        }
      } catch (err) {
        console.error(
          'Impossible de récupérer la clé publique de l’ami:',
          err
        );

        if (!cancelled) {
          setKeyError('Impossible de récupérer la clé publique de cet ami. Vérifie ta connexion puis réessaie.');
        }
      } finally {
        if (!cancelled) {
          setFriendKeyLoading(false);
        }
      }
    };

    loadFriendKey();

    return () => {
      cancelled = true;
    };
  }, [friend?._id, friend?.publicKey, token]);

  useEffect(() => {
    let cancelled = false;

    const createSharedKey = async () => {
      setSharedKey(null);

      if (friendKeyLoading) return;

      if (!friendPublicKey) return;

      if (!userId) {
        setKeyError('Impossible d’identifier votre compte pour déverrouiller le chiffrement.');
        return;
      }

      setKeyError(null);

      try {
        const privateKeyJwk =
          await getStoredPrivateKeyJwk(userId);

        if (!privateKeyJwk) {
          throw new Error('Aucune clé privée locale trouvée.');
        }

        const key = await deriveSharedKey(
          privateKeyJwk,
          friendPublicKey
        );

        if (!cancelled) {
          setSharedKey(key);
        }
      } catch (err) {
        console.error(
          'Erreur génération clé partagée ECDH:',
          err
        );

        if (!cancelled) {
          setSharedKey(null);
          setKeyError(
            err.message === 'Aucune clé privée locale trouvée.'
              ? 'Votre clé privée de chiffrement est introuvable sur cet appareil. Ne réinstalle pas Propard et ne réinitialise pas tes données : contacte le support pour vérifier la sauvegarde E2EE.'
              : 'Impossible de déverrouiller le chiffrement de cette conversation. Contacte le support Propard.'
          );
        }
      }
    };

    createSharedKey();

    return () => {
      cancelled = true;
    };
  }, [friendPublicKey, friendKeyLoading, userId]);

  const decryptMessages = async (rawMessages, key) => {
    return Promise.all(
      rawMessages.map(async msg => {
        if (!msg.content || msg.deleted || msg.encrypted === false) {
          return {
            ...msg,
            decryptionError: false
          };
        }

        if (!key) {
          return {
            ...msg,
            content: null,
            decryptionError: true
          };
        }

        const plaintext = await decryptMessage(
          key,
          msg.content
        );

        return plaintext === null
          ? {
              ...msg,
              content: null,
              decryptionError: true
            }
          : {
              ...msg,
              content: plaintext,
              decryptionError: false
            };
      })
    );
  };

  useEffect(() => {
    if (!friend?._id) return undefined;
    let cancelled = false;

    const fetchMessages = async () => {
      if (!sharedKey) {
        if (!friendKeyLoading) {
          setLoading(false);
          setLoadError(
            keyError || 'Impossible de préparer le chiffrement de cette conversation.'
          );
        }
        return;
      }

      setLoading(true);
      setLoadError(null);

      try {
        const res = await api.get(
          `/api/friends/messages/${friend._id}`,
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        if (cancelled) return;

        const rawMessages = Array.isArray(res.data)
          ? res.data
          : [];

        const decrypted = await decryptMessages(
          rawMessages,
          sharedKey
        );

        if (!cancelled) {
          setMessages(decrypted);
        }

        await api.patch(
          `/api/friends/messages/read/${friend._id}`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        ).catch(() => {});
      } catch (err) {
        console.error('fetchMessages error:', err);

        if (!cancelled) {
          setLoadError(
            'Impossible de charger les messages.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchMessages();

    return () => {
      cancelled = true;
    };
  }, [friend?._id, token, sharedKey, friendKeyLoading, keyError]);

  useEffect(() => {
    const conversationId = friend?._id?.toString();
    if(!conversationId) return;

    const setActive = active => {
      socket.emit('setActiveConversation', {
        type: 'private',
        id: conversationId,
        active
      });
    };

    const handleVisibilityChange = () => {
      setActive(document.visibilityState === 'visible');
    };

    setActive(document.visibilityState === 'visible');
    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
      setActive(false);
    };
  }, [friend?._id]);

  useEffect(() => {
    if (!friend?._id) return undefined;
    const handleNewMessage = async msg => {
      const senderId = (
        msg.sender?._id ||
        msg.sender
      )?.toString();

      const receiverId = (
        msg.receiver?._id ||
        msg.receiver
      )?.toString();

      const friendId = normalize(friend._id);

      const belongsToConversation =
        (
          senderId === myId ||
          senderId === friendId
        ) &&
        (
          receiverId === myId ||
          receiverId === friendId
        );

      if (!belongsToConversation) {
        return;
      }

      if (senderId === myId && Array.isArray(msg.attachments) && msg.attachments.length) {
        const receivedIds = msg.attachments.map(item => (item?._id || item?.fileId || item?.id || item)?.toString());
        const draftIds = pendingDraftAttachmentIdsRef.current;
        if (draftIds.length && draftIds.every(id => receivedIds.includes(id.toString()))) {
          pendingDraftAttachmentIdsRef.current = [];
          setPendingAttachments([]);
        }
        pendingAttachmentIdsRef.current = [];
        setAwaitingAttachmentAck(false);
      }

      let decryptedMessage = msg.encrypted === false
        ? { ...msg, decryptionError: false }
        : {
            ...msg,
            content: null,
            decryptionError: true
          };

      if (msg.encrypted !== false && sharedKey && msg.content) {
        const plaintext = await decryptMessage(
          sharedKey,
          msg.content
        );

        if (plaintext !== null) {
          decryptedMessage = {
            ...msg,
            content: plaintext,
            decryptionError: false
          };
        }
      }

      setMessages(prev =>
        msg._id &&
        prev.some(
          x =>
            x._id?.toString() ===
            msg._id?.toString()
        )
          ? prev
          : [...prev, decryptedMessage]
      );

      if (
        senderId === friendId &&
        receiverId === myId
      ) {
        try {
          await api.patch(
            `/api/friends/messages/read/${friendId}`,
            {},
            {
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );
        } catch (err) {
          console.error(
            'Erreur marquage message comme lu:',
            err
          );
        }
      }
    };

    const handleDeleted = ({ messageId }) => {
      setMessages(prev =>
        prev.filter(
          m =>
            m._id?.toString() !==
            messageId?.toString()
        )
      );
    };

    const handleMessagesRead = data => {
      if (
        data?.readerId?.toString() !== normalize(friend._id) ||
        !Array.isArray(data.messageIds)
      ) return;

      const readIds = new Set(data.messageIds.map(id => id.toString()));
      setMessages(prev => prev.map(message =>
        readIds.has(message._id?.toString())
          ? { ...message, read: true, readReceiptSent: true }
          : message
      ));
    };

    const handleEdited = async ({ messageId, content }) => {
      if (!messageId || !content) return;

      if (!sharedKey) {
        setMessages(prev =>
          prev.map(m =>
            m._id?.toString() === messageId?.toString()
              ? {
                  ...m,
                  content: null,
                  encrypted: true,
                  decryptionError: true,
                  edited: true
                }
              : m
          )
        );
        return;
      }

      const plaintext = await decryptMessage(
        sharedKey,
        content
      );

      setMessages(prev =>
        prev.map(m =>
          m._id?.toString() === messageId?.toString()
            ? {
                ...m,
                content:
                  plaintext !== null
                    ? plaintext
                    : null,
                encrypted: true,
                decryptionError:
                  plaintext === null,
                edited: true
              }
            : m
        )
      );
    };

    socket.on(
      'newMessage',
      handleNewMessage
    );

    socket.on(
      'messageSent',
      handleNewMessage
    );

    socket.on('messagesRead', handleMessagesRead);

    const handleReactionsUpdated = data => {
      if (!data?.messageId || !Array.isArray(data.reactions)) return;

      const targetMessage = messages.find(message =>
        message._id?.toString() === data.messageId.toString()
      );
      const messageSenderId = (
        targetMessage?.sender?._id || targetMessage?.sender
      )?.toString();
      const previousReactions = new Set(
        (targetMessage?.reactions || []).map(reaction =>
          `${reaction.userId?.toString() || ''}:${reaction.emoji}`
        )
      );
      const hasIncomingReaction = data.reactions.some(reaction =>
        reaction.userId?.toString() !== myId &&
        !previousReactions.has(`${reaction.userId?.toString() || ''}:${reaction.emoji}`)
      );

      if (messageSenderId === myId && hasIncomingReaction) {
        const audio = reactionNotificationAudioRef.current;
        if (audio) {
          audio.currentTime = 0;
          audio.play().catch(error => {
            console.warn('Lecture du son de notification impossible:', error);
          });
        }
      }

      setMessages(prev => prev.map(message =>
        message._id?.toString() === data.messageId.toString()
          ? { ...message, reactions: data.reactions }
          : message
      ));
    };

    const handleMessagePinUpdated = data => {
      setMessages(prev => prev.map(message =>
        message._id?.toString() === data.messageId?.toString()
          ? { ...message, pinned: data.pinned, pinnedAt: data.pinnedAt, pinnedBy: data.pinnedBy }
          : message
      ));
    };

    socket.on('messagePinUpdated', handleMessagePinUpdated);

    socket.on(
      'messageReactionsUpdated',
      handleReactionsUpdated
    );

    socket.on(
      'messageDeleted',
      handleDeleted
    );

    socket.on(
      'messageEdited',
      handleEdited
    );

    const handleMessageError = data => {
      setLoadError(data?.message || 'Impossible d’envoyer le message.');
      const pendingIds = pendingAttachmentIdsRef.current;
      pendingAttachmentIdsRef.current = [];
      setAwaitingAttachmentAck(false);
      if (pendingDraftAttachmentIdsRef.current.some(id => pendingIds.includes(id))) {
        pendingDraftAttachmentIdsRef.current = [];
        setPendingAttachments([]);
      }
      Promise.all(pendingIds.map(id =>
        api.delete(`/api/files/${id}`, {
          headers: { Authorization: `Bearer ${token}` }
        }).catch(() => {})
      ));
    };

    socket.on('messageError', handleMessageError);

    return () => {
      socket.off(
        'newMessage',
        handleNewMessage
      );

      socket.off(
        'messageSent',
        handleNewMessage
      );

      socket.off('messagesRead', handleMessagesRead);

      socket.off('messagePinUpdated', handleMessagePinUpdated);

      socket.off(
        'messageReactionsUpdated',
        handleReactionsUpdated
      );

      socket.off(
        'messageDeleted',
        handleDeleted
      );

      socket.off(
        'messageEdited',
        handleEdited
      );

      socket.off('messageError', handleMessageError);
    };
  }, [
    friend?._id,
    messages,
    myId,
    sharedKey,
    token
  ]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: 'smooth'
    });
  }, [messages]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setMessages(previous => {
        const now = Date.now();
        const visible = previous.filter(message =>
          !message.expiresAt || new Date(message.expiresAt).getTime() > now
        );
        return visible.length === previous.length ? previous : visible;
      });
    }, 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const close = () => {
      setContextMenu(null);
    };

    window.addEventListener(
      'click',
      close
    );

    window.addEventListener(
      'touchstart',
      close
    );

    return () => {
      window.removeEventListener(
        'click',
        close
      );

      window.removeEventListener(
        'touchstart',
        close
      );
    };
  }, []);

  const sendMessage = useCallback(async () => {
    const plaintext = input.trim();
    const attachmentIds = pendingAttachments.map(file => file.id);

    if (!plaintext && attachmentIds.length === 0) return false;

    if (!sharedKey) {
      setLoadError(
        'Chiffrement indisponible : la clé de chiffrement de votre ami n’est pas disponible.'
      );
      setTimeout(() => setLoadError(null), 4000);
      return false;
    }

    try {
      const encryptedContent = await encryptMessage(sharedKey, plaintext);
      if (attachmentIds.length) {
        pendingAttachmentIdsRef.current = attachmentIds;
        setAwaitingAttachmentAck(true);
      }
      socket.emit('sendMessage', {
        receiverId: friend._id,
        content: encryptedContent,
        ...(attachmentIds.length ? { attachmentIds } : {}),
        expiresIn: messageExpiry
      });
      setInput('');
      if (incomingDraftPending && initialDraft?.nonce) {
        try {
          localStorage.setItem(`propard_chatgpt_sent_${initialDraft.nonce}`, 'sent');
        } catch {}
        sessionStorage.removeItem('propard_chatgpt_pending_draft');
        setIncomingDraftPending(false);
        onInitialDraftSent?.();
      }
      return true;
    } catch (err) {
      console.error(err);
      setLoadError('Impossible de chiffrer le message.');
      return false;
    }
  }, [input, pendingAttachments, sharedKey, friend?._id, messageExpiry, incomingDraftPending, initialDraft?.nonce, onInitialDraftSent]);

  useEffect(() => {
    if (!initialDraft?.message || !initialDraft?.nonce || !sharedKey || initialDraftAppliedRef.current) return;

    const sentKey = `propard_chatgpt_sent_${initialDraft.nonce}`;
    try {
      if (localStorage.getItem(sentKey) === 'sent') {
        sessionStorage.removeItem('propard_chatgpt_pending_draft');
        initialDraftAppliedRef.current = true;
        return;
      }
    } catch {}

    setInput(initialDraft.message);
    setIncomingDraftPending(true);
    initialDraftAppliedRef.current = true;
    sessionStorage.removeItem('propard_chatgpt_pending_draft');
  }, [initialDraft, sharedKey]);

  const scheduleMessage = async dueAt => {
    const plaintext = input.trim();
    if (!plaintext || !sharedKey || !friend?._id) {
      setLoadError(!sharedKey ? 'Chiffrement indisponible pour programmer ce message.' : 'Écris un message avant de le programmer.');
      return false;
    }
    const encryptedContent = await encryptMessage(sharedKey, plaintext);
    await api.post('/api/scheduled-messages', {
      recipientId: friend._id,
      content: encryptedContent,
      dueAt
    }, { headers: { Authorization: 'Bearer ' + token } });
    setInput('');
    setLoadError(null);
    return true;
  };

  const createPoll = async (question, options, expiresIn = 0) => {
    if (!sharedKey || !friend?._id) {
      setLoadError('Chiffrement indisponible pour créer ce sondage.');
      return false;
    }
    const encryptedContent = await encryptMessage(sharedKey, JSON.stringify({
      type: 'propard-poll',
      question,
      options
    }));
    socket.emit('sendMessage', {
      receiverId: friend._id,
      content: encryptedContent,
      messageType: 'poll',
      expiresIn
    });
    return true;
  };

  const handleFilesSelected = async (files, options = {}) => {
    if (messageExpiry > 0) {
      setLoadError('Les messages éphémères sont actuellement limités au texte, sans pièce jointe.');
      return;
    }
    if (!sharedKey || !friendPublicKey) {
      setLoadError('Chiffrement indisponible pour cette conversation.');
      return;
    }

    const totalSize = files.reduce((total, file) => total + file.size, 0);
    const maxBatchSize = 2 * 1024 * 1024 * 1024;
    if (files.length > 10 || totalSize > maxBatchSize) {
      setLoadError('La sélection est limitée à 10 fichiers et 2 Go au total.');
      return;
    }

    setUploadingFiles(true);
    setUploadProgress(0);
    const uploadedIds = [];
    const batchId = crypto.randomUUID();
    let completedBytes = 0;

    try {
      for (const file of files) {
        const fileId = await uploadConversationFile({
          file,
          scope: 'private',
          recipientId: friend._id,
          recipientPublicKey: friendPublicKey,
          userId,
          token,
          batchId,
          onProgress: progress => {
            setUploadProgress(Math.min(99, Math.round((completedBytes + file.size * progress / 100) / totalSize * 100)));
          }
        });
        uploadedIds.push(fileId);
        completedBytes += file.size;
      }

      if (options.immediate) {
        const encryptedContent = await encryptMessage(sharedKey, input.trim());
        pendingAttachmentIdsRef.current = uploadedIds;
        setAwaitingAttachmentAck(true);
        socket.emit('sendMessage', { receiverId: friend._id, content: encryptedContent, attachmentIds: uploadedIds });
        setInput('');
      } else {
        pendingDraftAttachmentIdsRef.current = [
          ...pendingDraftAttachmentIdsRef.current,
          ...uploadedIds
        ];
        setPendingAttachments(previous => [
          ...previous,
          ...files.map((file, index) => ({ id: uploadedIds[index], name: file.name, size: file.size, type: file.type }))
        ]);
      }
    } catch (error) {
      await Promise.all(uploadedIds.map(id => api.delete(`/api/files/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => {})));
      console.error('Erreur envoi fichiers:', error);
      setLoadError(error.response?.data?.error || error.message || 'Impossible d’envoyer les fichiers.');
    } finally {
      setUploadingFiles(false);
      setUploadProgress(0);
    }
  };

  const downloadMessageMedia = async msg => {
    setContextMenu(null);

    try {
      await downloadConversationMedia(msg.attachments, { userId: myId, token });
    } catch (err) {
      setLoadError(err.message || 'Impossible de télécharger les médias.');
    }
  };

  const copyMessage = async msg => {
    if (
      !msg ||
      msg.deleted ||
      msg.decryptionError ||
      typeof msg.content !== 'string'
    ) {
      return;
    }

    try {
      await navigator.clipboard.writeText(msg.content);
    } catch (err) {
      console.error('Erreur copie du message:', err);
    }

    setContextMenu(null);
  };

  const deleteMessage = async msgId => {
    setMessages(prev =>
      prev.filter(m => m._id !== msgId)
    );

    setContextMenu(null);

    try {
      await api.delete(
        `/api/friends/messages/${msgId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );
    } catch (err) {
      console.error(err);
    }
  };

  const startEdit = msg => {
    if (
      msg.decryptionError ||
      typeof msg.content !== 'string'
    ) {
      return;
    }

    setEditingId(msg._id);
    setEditContent(msg.content);
    setContextMenu(null);
  };

  const saveEdit = async msgId => {
    const plaintext = editContent.trim();

    if (!plaintext || !sharedKey) {
      return;
    }

    try {
      const encryptedContent =
        await encryptMessage(
          sharedKey,
          plaintext
        );

      await api.patch(
        `/api/friends/messages/${msgId}`,
        {
          content: encryptedContent
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setMessages(prev =>
        prev.map(m =>
          m._id === msgId
            ? {
                ...m,
                content: plaintext,
                encrypted: true,
                decryptionError: false,
                edited: true
              }
            : m
        )
      );

      setEditingId(null);
      setEditContent('');
    } catch (err) {
      console.error(
        'Erreur modification message:',
        err
      );
    }
  };

  const reportConversation = async () => {
    if (!window.confirm('Signaler toute cette conversation ? L’équipe de modération pourra consulter les messages chargés des deux participants, y compris les vôtres (jusqu’à 2 000 messages).')) return;

    const snapshot = messages
      .filter(msg => !msg.deleted && !msg.decryptionError && typeof msg.content === 'string')
      .slice(-2000)
      .map(msg => {
        const senderId = (msg.sender?._id || msg.sender)?.toString();
        return {
          messageId: msg._id?.toString(),
          senderId,
          senderName: senderId === myId ? 'Moi' : friendName,
          content: msg.content,
          createdAt: msg.createdAt,
          edited: msg.edited === true
        };
      });

    if (!snapshot.length) {
      window.alert('Aucun message lisible à inclure dans le signalement.');
      return;
    }

    try {
      await api.post('/api/reports/conversation', {
        conversationType: 'private',
        conversationId: friend._id,
        reportedUserId: friend._id,
        conversationSnapshot: snapshot,
        ...(captchaToken ? { captchaToken } : {})
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCaptchaRequired(false);
      setCaptchaToken('');
      window.alert('Conversation signalée. Merci.');
    } catch (err) {
      if (err.response?.data?.captchaRequired) {
        setCaptchaRequired(true);
        setCaptchaToken('');
        if (captchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(captchaWidgetRef.current);
      }
      window.alert(err.response?.data?.error || 'Impossible de signaler cette conversation.');
    }
  };

  const openReport = msg => {
    setReportTarget(msg);
    setReportReason('');
    setReportError('');
    setReportSuccess(false);
    setContextMenu(null);
  };

  const closeReport = () => {
    setReportTarget(null);
    setReportReason('');
    setReportError('');
    setReportSuccess(false);
    setCaptchaRequired(false);
    setCaptchaToken('');
  };

  const submitReport = async () => {
    if (!reportTarget || reportTarget.decryptionError) return;
    if (captchaRequired && !captchaToken) {
      setReportError('Valide le CAPTCHA avant de continuer.');
      return;
    }

    const senderId = (
      reportTarget.sender?._id ||
      reportTarget.sender
    )?.toString();

    setReportLoading(true);
    setReportError('');

    try {
      await api.post(
        '/api/reports',
        {
          messageId: reportTarget._id,
          reportedUserId: senderId,
          content: reportTarget.content,
          reason: reportReason.trim() || undefined,
          ...(captchaToken ? { captchaToken } : {})
        },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setReportSuccess(true);
      setCaptchaRequired(false);
      setCaptchaToken('');

      setTimeout(() => {
        closeReport();
      }, 1800);
    } catch (err) {
      if (err.response?.data?.captchaRequired) {
        setCaptchaRequired(true);
        setCaptchaToken('');
        if (captchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(captchaWidgetRef.current);
      }
      setReportError(
        err.response?.data?.error ||
        'Erreur lors de l’envoi du signalement.'
      );
    } finally {
      setReportLoading(false);
    }
  };

  const getMenuPosition = (
    x,
    y,
    isTouch = false
  ) => {
    const menuWidth = Math.min(160, window.innerWidth - 16);
    const menuHeight = Math.min(430, window.innerHeight - 16);
    const margin = 8;

    let left = isTouch
      ? x - menuWidth / 2
      : x - menuWidth - margin;

    let top = isTouch
      ? y - menuHeight - 16
      : y;

    left = Math.max(
      margin,
      Math.min(
        left,
        window.innerWidth -
          menuWidth -
          margin
      )
    );

    top = Math.max(
      margin,
      Math.min(
        top,
        window.innerHeight -
          menuHeight -
          margin
      )
    );

    return {
      left,
      top
    };
  };

  const handleRightClick = (
    e,
    msg
  ) => {
    if (msg.deleted) {
      return;
    }

    e.preventDefault();

    setContextMenu({
      ...getMenuPosition(
        e.clientX,
        e.clientY
      ),
      msg
    });
  };

  const handleTouchStart = (
    e,
    msg
  ) => {
    if (msg.deleted) {
      return;
    }

    const touch = e.touches[0];

    longPressTimer.current =
      setTimeout(() => {
        setContextMenu({
          ...getMenuPosition(
            touch.clientX,
            touch.clientY,
            true
          ),
          msg
        });
      }, 500);
  };

  const handleTouchEnd = () => {
    clearTimeout(
      longPressTimer.current
    );
  };

  const handleTouchMove = () => {
    clearTimeout(
      longPressTimer.current
    );
  };

  const clearGrabHold = () => {
    clearTimeout(grabHoldTimerRef.current);
    grabHoldTimerRef.current = null;
    grabCandidateRef.current = null;
  };

  const handleBubblePointerDown = (e, msg) => {
    if (msg.deleted || msg.decryptionError) return;

    const now = Date.now();
    const wasDoubleTap =
      lastTapRef.current.id === msg._id &&
      now - lastTapRef.current.time < DOUBLE_TAP_WINDOW_MS;

    if (wasDoubleTap) {
      lastTapRef.current = { id: null, time: 0 };

      const rect = e.currentTarget.getBoundingClientRect();

      grabCandidateRef.current = {
        msg,
        startX: e.clientX,
        startY: e.clientY,
        rect,
        pointerId: e.pointerId
      };

      grabHoldTimerRef.current = setTimeout(() => {
        const c = grabCandidateRef.current;

        if (c) {
          clearTimeout(longPressTimer.current);

          if (onGrabStart) {
            onGrabStart({
              msg: c.msg,
              clientX: c.startX,
              clientY: c.startY,
              rect: c.rect,
              pointerId: c.pointerId
            });
          }
        }

        grabCandidateRef.current = null;
      }, HOLD_TO_GRAB_MS);
    } else {
      lastTapRef.current = {
        id: msg._id,
        time: now
      };
    }
  };

  const handleBubblePointerMoveGrabCheck = e => {
    const c = grabCandidateRef.current;

    if (!c) return;

    const dx = e.clientX - c.startX;
    const dy = e.clientY - c.startY;

    if (
      Math.sqrt(dx * dx + dy * dy) >
      MOVE_CANCEL_PX
    ) {
      clearGrabHold();
    }
  };

  const handleBubblePointerUpCancel = () => {
    clearGrabHold();
  };

  const formatDateSeparator = date => {
    const d = new Date(date);
    const today = new Date();
    const yesterday = new Date();

    yesterday.setDate(
      yesterday.getDate() - 1
    );

    if (
      d.toDateString() ===
      today.toDateString()
    ) {
      return "Aujourd'hui";
    }

    if (
      d.toDateString() ===
      yesterday.toDateString()
    ) {
      return 'Hier';
    }

    return d.toLocaleDateString(
      'fr-FR',
      {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }
    );
  };

  const shouldShowDateSeparator = (
    messages,
    index
  ) => {
    if (index === 0) return true;

    const curr = new Date(
      messages[index].createdAt
    );

    const prev = new Date(
      messages[index - 1].createdAt
    );

    return (
      curr.toDateString() !==
      prev.toDateString()
    );
  };

  if (!friend || !friend._id) return <div style={styles.container} />;

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div style={styles.headerAvatar}>
          {friend.avatar ? (
            <img
              src={friend.avatar}
              alt=""
              style={styles.headerAvatarImage}
            />
          ) : (
            friendName[0]
              ? friendName[0].toUpperCase()
              : '?'
          )}
        </div>

        <div>
          <p style={styles.headerName}>
            {friendName}
          </p>

          <p style={styles.headerIp}>
            {hideFriendIps
              ? '███.███.███.███'
              : friend.ipAlias}
          </p>
        </div>

        <div
          style={{
            marginLeft: 'auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '6px',
            flex: '0 1 auto',
            flexWrap: 'wrap',
            minWidth: 0,
            maxWidth: '100%'
          }}
        >
<>
          {isMobile ? (
            <div style={{ position: 'relative' }}>
              <button type="button" onClick={() => setShowConversationToolsMenu(value => !value)} style={styles.callBtn} title="Outils de conversation" aria-label="Outils de conversation">⋯</button>
              {showConversationToolsMenu && <div style={styles.headerActionMenu}>
                <ConversationGallery messages={messages} token={token} userId={userId} scope="private" conversationId={friend._id} />
                <ConversationSharedNote scope="private" conversationId={friend._id} userId={myId} token={token} encryptionKey={sharedKey} />
                <E2EEVerification scope="private" token={token} encryptionKey={sharedKey} friendPublicKey={friendPublicKey} />
              </div>}
            </div>
          ) : (
            <>
          <ConversationGallery messages={messages} token={token} userId={userId} scope="private" conversationId={friend._id} />
          <ConversationSharedNote scope="private" conversationId={friend._id} userId={myId} token={token} encryptionKey={sharedKey} />
          <E2EEVerification scope="private" token={token} encryptionKey={sharedKey} friendPublicKey={friendPublicKey} />
            </>
          )}
          </>
          <button
            type="button"
            onClick={reportConversation}
            style={{ ...styles.callBtn, width: 'auto', padding: '0 7px', borderRadius: '8px', color: 'var(--danger)', fontSize: '11px', whiteSpace: 'nowrap' }}
            title="Signaler toute la conversation"
            aria-label="Signaler toute la conversation"
          >
            Signaler
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button
              style={styles.callBtn}
              title="Appel vocal"
              aria-label="Appel vocal"
              onClick={() => setInCall({ video: false })}
            >
              <PropardIcon name="phone" />
            </button>
            <button
              style={styles.callBtn}
              title="Appel vidéo"
              aria-label="Appel vidéo"
              onClick={() => setInCall({ video: true })}
            >
              <PropardIcon name="video" />
            </button>
          </div>

          <div
            style={{
              ...styles.onlineDot,
              background:
                friend.isOnline
                  ? 'var(--success)'
                  : 'var(--text-muted)'
            }}
          />
        </div>
      </div>

      <div style={styles.messages}>
        {loading && (
          <p style={styles.infoText}>
            Chargement des messages...
          </p>
        )}

        {!loading && loadError && (
          <p
            style={{
              ...styles.infoText,
              color: 'var(--danger)'
            }}
          >
            {loadError}
          </p>
        )}

        {!loading &&
          !loadError &&
          messages
            .filter(msg => !msg.deleted)
            .map((msg, i, arr) => {
              const senderId = (
                msg.sender?._id ||
                msg.sender
              )?.toString();

              const isMe =
                senderId === myId;

              const isBeingGrabbed =
                grabbedMessageId &&
                msg._id &&
                grabbedMessageId.toString() ===
                  msg._id.toString();

              const content =
                msg.decryptionError
                  ? '🔒 Message impossible à déchiffrer'
                  : typeof msg.content ===
                    'string'
                  ? msg.content
                  : '';

              const isMediaOnly = Array.isArray(msg.attachments) && msg.attachments.length > 0 && !content;

              const showSeparator =
                msg.createdAt &&
                shouldShowDateSeparator(
                  arr,
                  i
                );

              return (
                <React.Fragment
                  key={msg._id || i}
                >
                  {showSeparator && (
                    <div
                      style={
                        styles.dateSeparator
                      }
                    >
                      <div
                        style={
                          styles.dateLine
                        }
                      />

                      <span
                        style={
                          styles.dateText
                        }
                      >
                        {formatDateSeparator(
                          msg.createdAt
                        )}
                      </span>

                      <div
                        style={
                          styles.dateLine
                        }
                      />
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent:
                        isMe
                          ? 'flex-end'
                          : 'flex-start'
                    }}
                  >
                    <div
                      style={{
                        ...styles.bubble,
                        background: isMediaOnly
                          ? 'transparent'
                          : isMe
                            ? 'var(--accent)'
                            : 'var(--bg-tertiary)',
                        padding: isMediaOnly ? 0 : '10px 14px',
                        opacity: isBeingGrabbed ? 0 : 1
                      }}
                      onContextMenu={e =>
                        handleRightClick(
                          e,
                          msg
                        )
                      }
                      onTouchStart={e =>
                        handleTouchStart(
                          e,
                          msg
                        )
                      }
                      onTouchEnd={
                        handleTouchEnd
                      }
                      onTouchMove={
                        handleTouchMove
                      }
                      onPointerDown={e =>
                        handleBubblePointerDown(e, msg)
                      }
                      onPointerMove={
                        handleBubblePointerMoveGrabCheck
                      }
                      onPointerUp={
                        handleBubblePointerUpCancel
                      }
                      onPointerCancel={
                        handleBubblePointerUpCancel
                      }
                    >
                      {editingId ===
                      msg._id ? (
                        <div
                          style={{
                            display: 'flex',
                            flexDirection:
                              'column',
                            gap: 6
                          }}
                        >
                          <input
                            style={
                              styles.editInput
                            }
                            value={
                              editContent
                            }
                            onChange={e =>
                              setEditContent(
                                e.target.value
                              )
                            }
                            onKeyDown={e => {
                              if (
                                e.key ===
                                'Enter'
                              ) {
                                saveEdit(
                                  msg._id
                                );
                              }

                              if (
                                e.key ===
                                'Escape'
                              ) {
                                setEditingId(
                                  null
                                );
                              }
                            }}
                            autoFocus
                          />

                          <div
                            style={{
                              display: 'flex',
                              gap: 4,
                              justifyContent:
                                'flex-end'
                            }}
                          >
                            <button
                              style={
                                styles.editBtn
                              }
                              onClick={() =>
                                saveEdit(
                                  msg._id
                                )
                              }
                            >
                              ✓
                            </button>

                            <button
                              style={
                                styles.cancelBtn
                              }
                              onClick={() =>
                                setEditingId(
                                  null
                                )
                              }
                            >
                              ✕
                            </button>
                          </div>
                          <FileAttachments
                            attachments={msg.attachments}
                            token={token}
                            userId={userId}
                          />
                        </div>
                      ) : (
                        <>
                          {msg.expiresAt && <p style={{ fontSize: '10px', color: isMe ? 'rgba(255,255,255,0.75)' : 'var(--text-secondary)', margin: '0 0 5px' }}>Message éphémère</p>}
                          {msg.pinned && <p style={{ fontSize: '11px', color: isMe ? 'rgba(255,255,255,0.8)' : 'var(--text-secondary)', margin: '0 0 5px' }}>Épinglé</p>}
                          {msg.messageType === 'poll' ? (
                            <PollMessage
                              content={content}
                              reactions={msg.reactions}
                              userId={myId}
                              onVote={emoji => toggleMessageReaction(msg._id, emoji)}
                              disabled={msg.decryptionError}
                            />
                          ) : content && (
                            <p
                              style={{
                                ...styles.text,
                                color: isMe ? '#fff' : 'var(--text-primary)'
                              }}
                            >
                              <LinkText text={content} />
                            </p>
                          )}
                          {msg.messageType !== 'poll' && content && !msg.decryptionError && (
                            <MessageTranslation text={content} />
                          )}
                          <FileAttachments
                            attachments={msg.attachments}
                            token={token}
                            userId={userId}
                          />

                          <div
                            style={{
                              display: 'flex',
                              justifyContent:
                                'flex-end',
                              alignItems:
                                'center',
                              gap: 4
                            }}
                          >
                            {msg.edited && (
                              <p
                                style={{
                                  ...styles.editedLabel,
                                  color: isMe ? 'rgba(255,255,255,0.65)' : 'var(--text-secondary)'
                                }}
                              >
                                modifié
                              </p>
                            )}

                            <p
                              style={{
                                ...styles.msgTime,
                                color: isMediaOnly ? 'var(--text-secondary)' : isMe ? 'rgba(255,255,255,0.7)' : 'var(--text-secondary)'
                              }}
                            >
                              {msg.createdAt
                                ? new Date(
                                    msg.createdAt
                                  ).toLocaleTimeString(
                                    'fr-FR',
                                    {
                                      hour: '2-digit',
                                      minute:
                                        '2-digit'
                                    }
                                  )
                                : ''}
                            </p>
                            {isMe && readReceiptsEnabled && msg.read && msg.readReceiptSent !== false && (
                              <span
                                style={{
                                  fontSize: '10px',
                                  color: 'rgba(255,255,255,0.75)',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                Vu
                              </span>
                            )}
                          </div>
                          {msg.messageType !== 'poll' && (
                            <MessageReactions
                              reactions={msg.reactions}
                              userId={myId}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}

        <div ref={bottomRef} />
      </div>

      {contextMenu && (() => {
        const senderId = (
          contextMenu.msg.sender?._id ||
          contextMenu.msg.sender
        )?.toString();

        const isMe = senderId === myId;

        return (
          <div
            style={{
              ...styles.contextMenu,
              top: contextMenu.top,
              left: contextMenu.left
            }}
            onClick={e => e.stopPropagation()}
            onTouchStart={e => e.stopPropagation()}
          >
            {contextMenu.msg.messageType !== 'poll' && (
              <>
                <button
                  style={styles.contextItem}
                  onClick={() => setContextMenu(current => ({ ...current, showReactions: !current.showReactions }))}
                >
                  Réagir
                </button>
                {contextMenu.showReactions && (
                  <MessageReactions
                    reactions={contextMenu.msg.reactions}
                    userId={myId}
                    showPicker
                    onReact={emoji => {
                      toggleMessageReaction(contextMenu.msg._id, emoji);
                      setContextMenu(null);
                    }}
                  />
                )}
              </>
            )}
            <button
              style={styles.contextItem}
              onClick={() => toggleMessagePin(contextMenu.msg, !contextMenu.msg.pinned)}
            >
              {contextMenu.msg.pinned ? 'Désépingler' : 'Épingler'}
            </button>
            <button
              style={styles.contextItem}
              onClick={() =>
                copyMessage(contextMenu.msg)
              }
            >
              Copier
            </button>

            {Array.isArray(contextMenu.msg.attachments) && contextMenu.msg.attachments.length > 0 && (
              <button
                style={styles.contextItem}
                onClick={() => downloadMessageMedia(contextMenu.msg)}
              >
                Télécharger
              </button>
            )}

            {isMe ? (
              <>
                {contextMenu.msg.messageType !== 'poll' && (
                  <button
                    style={styles.contextItem}
                    onClick={() =>
                      startEdit(
                        contextMenu.msg
                      )
                    }
                  >
                    Modifier
                  </button>
                )}

                <button
                  style={{
                    ...styles.contextItem,
                    color: 'var(--danger)'
                  }}
                  onClick={() =>
                    deleteMessage(
                      contextMenu.msg._id
                    )
                  }
                >
                  Supprimer
                </button>
              </>
            ) : (
              <button
                style={{
                  ...styles.contextItem,
                  color: 'var(--danger)'
                }}
                onClick={() =>
                  openReport(
                    contextMenu.msg
                  )
                }
              >
                Signaler
              </button>
            )}
          </div>
        );
      })()}

       {incomingDraftPending && (
        <div role="status" style={{ padding: '8px 12px', margin: '0 12px 8px', borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', fontSize: 12 }}>
          Brouillon reçu de ChatGPT, vérifie le message puis clique sur Envoyer.
        </div>
      )}
       {pendingAttachments.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
          {pendingAttachments.map(file => (
            <div key={file.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '100%', padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--bg-tertiary)' }}>
              <PropardIcon name="paperclip" size={17} />
              <span style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{file.name}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{(file.size / 1024 / 1024).toFixed(2)} Mo</span>
            </div>
          ))}
        </div>
      )}
       <div style={styles.inputBar}>
        {isMobile ? (
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button type="button" onClick={() => setShowComposerMenu(value => !value)} disabled={!sharedKey} style={styles.plusButton} aria-label="Ouvrir les options de message" title="Options de message">+</button>
            {showComposerMenu && <div style={styles.actionMenu}>
              <select aria-label="Durée avant disparition du message" value={messageExpiry} onChange={event => setMessageExpiry(Number(event.target.value))} disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck} style={styles.menuSelect}>
            <option value={0}>Durée : Normal</option><option value={3600}>Durée : 1 heure</option><option value={86400}>Durée : 24 heures</option><option value={604800}>Durée : 7 jours</option>
          </select>
          <FileUploadButton onFilesSelected={handleFilesSelected} disabled={!sharedKey || awaitingAttachmentAck || messageExpiry > 0} uploading={uploadingFiles} progress={uploadProgress} />

          <button type="button" onClick={() => { setPollOpen(true); setShowComposerMenu(false); }} disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck} style={styles.menuActionButton}>Sondage</button>
          <ScheduledMessageControl token={token} scope="private" conversationId={friend?._id} disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck} hasMessage={Boolean(input.trim())} onSchedule={scheduleMessage} />
          <EmojiPicker onSelect={emoji => { setInput(value => value + emoji); setShowComposerMenu(false); }} />
            </div>}
          </div>
        ) : (
          <>
        <select
          aria-label="Durée avant disparition du message"
          value={messageExpiry}
          onChange={event => setMessageExpiry(Number(event.target.value))}
          disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck}
          style={{ maxWidth: 92, minWidth: 82, minHeight: 36, flexShrink: 0, whiteSpace: 'nowrap', padding: '8px 4px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', fontSize: 10 }}
        >
          <option value={0}>Normal</option>
          <option value={3600}>1 heure</option>
          <option value={86400}>24 heures</option>
          <option value={604800}>7 jours</option>
        </select>
        <FileUploadButton
          onFilesSelected={handleFilesSelected}
          disabled={!sharedKey || awaitingAttachmentAck || messageExpiry > 0}
          uploading={uploadingFiles}
          progress={uploadProgress}
        />
        <VoiceMessageRecorder disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck || messageExpiry > 0} onRecorded={handleFilesSelected} />

          </>
        )}
        <input
          value={input}
          disabled={uploadingFiles || awaitingAttachmentAck}
          onChange={e =>
            setInput(e.target.value)
          }
          onKeyDown={e =>
            e.key === 'Enter' &&
            sendMessage()
          }
          placeholder={`Message à ${
            friendName
          }...`}
          style={styles.input}
        />

        {isMobile && <VoiceMessageRecorder disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck || messageExpiry > 0} onRecorded={handleFilesSelected} />}

        {!isMobile && <>
        <button type="button" onClick={() => setPollOpen(true)} disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: 11 }}>Sondage</button>
        <ScheduledMessageControl token={token} scope="private" conversationId={friend?._id} disabled={!sharedKey || uploadingFiles || awaitingAttachmentAck} hasMessage={Boolean(input.trim())} onSchedule={scheduleMessage} />
        <EmojiPicker onSelect={emoji => setInput(value => value + emoji)} />
        </>}
        <button
          onClick={sendMessage}
          style={styles.btn}
          disabled={(!input.trim() && pendingAttachments.length === 0) || uploadingFiles || awaitingAttachmentAck}
        >
          ➤
        </button>
      </div>

      {pollOpen && <PollComposer onClose={() => setPollOpen(false)} onCreate={createPoll} />}

      {reportTarget && (
        <div
          style={styles.modalOverlay}
          onClick={closeReport}
        >
          <div
            style={styles.modal}
            onClick={e =>
              e.stopPropagation()
            }
          >
            <h2 style={styles.modalTitle}>
              🚩 Signaler ce message
            </h2>

            <p style={styles.modalDesc}>
              Ce message, uniquement celui-ci,
              en clair, sera envoyé à l'équipe
              Propard pour modération. Le reste
              de ta conversation reste privé.
            </p>

            <p style={styles.reportedContent}>
              {reportTarget.decryptionError
                ? '🔒 Message impossible à déchiffrer'
                : reportTarget.content}
            </p>

            <textarea
              style={styles.reportTextarea}
              placeholder="Motif (optionnel)"
              value={reportReason}
              onChange={e =>
                setReportReason(
                  e.target.value
                )
              }
              rows={3}
              disabled={
                reportLoading ||
                reportSuccess
              }
            />

            {captchaRequired && (
              <div style={{ padding: '8px 12px' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Vérification anti-bot requise pour continuer.
                </p>
                <div ref={captchaRef} />
              </div>
            )}

            {reportError && (
              <p style={styles.modalError}>
                {reportError}
              </p>
            )}

            {reportSuccess ? (
              <p
                style={
                  styles.reportSuccess
                }
              >
                ✓ Signalement envoyé, merci.
              </p>
            ) : (
              <>
                <button
                  style={
                    styles.modalBtnDanger
                  }
                  onClick={submitReport}
                  disabled={
                    reportLoading ||
                    reportTarget.decryptionError
                  }
                >
                  {reportLoading
                    ? '...'
                    : 'Envoyer le signalement'}
                </button>

                <button
                  style={
                    styles.modalBtnCancel
                  }
                  onClick={closeReport}
                  disabled={
                    reportLoading
                  }
                >
                  Annuler
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {inCall && (
        <VoiceCall
          friend={friend}
          userId={userId}
          token={token}
          onClose={() =>
            setInCall(null)
          }
          videoCall={inCall.video}
          hideIp={hideIp}
          incomingOffer={null}
        />
      )}
    </div>
  );
}

const styles = {
  container: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    minHeight: 0,
    minWidth: 0,
    position: 'relative'
  },

  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 12px',
    flexWrap: 'wrap',
    background: 'var(--bg-secondary)',
    borderBottom:
      '1px solid var(--border)',
    flexShrink: 0
  },

  headerAvatar: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '1px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '16px',
    fontWeight: '700',
    color: 'var(--accent)',
    flexShrink: 0,
    overflow: 'hidden'
  },

  headerAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    objectFit: 'cover',
    display: 'block'
  },

  headerName: {
    fontSize: '15px',
    fontWeight: '600',
    color: 'var(--text-primary)'
  },

  headerIp: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    fontFamily: 'var(--font-mono)'
  },

  onlineDot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    flexShrink: 0
  },

  callBtn: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '5px 7px',
    minWidth: '34px',
    minHeight: '34px',
    fontSize: '15px',
    cursor: 'pointer',
    flexShrink: 0
  },

  messages: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    overscrollBehaviorY: 'contain',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },

  dateSeparator: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    margin: '8px 0'
  },

  dateLine: {
    flex: 1,
    height: '1px',
    background: 'var(--border)'
  },

  dateText: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    padding: '0 4px'
  },

  infoText: {
    textAlign: 'center',
    color: 'var(--text-muted)',
    fontSize: '13px',
    padding: '20px 0'
  },

  bubble: {
    maxWidth: '65%',
    padding: '10px 14px',
    borderRadius: '12px',
    cursor: 'context-menu',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
    touchAction: 'none'
  },

  text: {
    color: '#fff',
    fontSize: '14px',
    lineHeight: '1.4',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere'
  },

  editedLabel: {
    fontSize: '10px',
    color: 'rgba(255,255,255,0.4)',
    fontStyle: 'italic'
  },

  msgTime: {
    fontSize: '10px',
    color: 'rgba(255,255,255,0.4)',
    marginTop: '4px'
  },

  editInput: {
    background:
      'rgba(255,255,255,0.1)',
    border:
      '1px solid rgba(255,255,255,0.3)',
    borderRadius: '6px',
    padding: '6px 10px',
    color: '#fff',
    fontSize: '14px',
    width: '100%'
  },

  editBtn: {
    background: 'var(--success)',
    color: '#fff',
    borderRadius: '6px',
    padding: '3px 8px',
    fontSize: '13px'
  },

  cancelBtn: {
    background:
      'rgba(255,255,255,0.2)',
    color: '#fff',
    borderRadius: '6px',
    padding: '3px 8px',
    fontSize: '13px'
  },

  contextMenu: {
    position: 'fixed',
    background: 'var(--bg-secondary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '4px',
    zIndex: 200,
    boxShadow: 'var(--shadow)',
    display: 'flex',
    flexDirection: 'column',
    minWidth: '150px'
  },

  contextItem: {
    background: 'transparent',
    color: 'var(--text-primary)',
    padding: '10px 14px',
    borderRadius: '6px',
    fontSize: '14px',
    textAlign: 'left',
    cursor: 'pointer'
  },

  spamAlert: {
    textAlign: 'center',
    padding: '8px',
    color: 'var(--danger)',
    fontSize: '13px',
    fontWeight: '600',
    background:
      'rgba(240,91,91,0.1)',
    borderTop:
      '1px solid var(--danger)'
  },

  plusButton: {
    width: '38px', height: '38px', border: '1px solid var(--border)', borderRadius: '10px',
    background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '25px', lineHeight: 1,
    cursor: 'pointer', flexShrink: 0
  },
  headerActionMenu: {
    position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 50,
    display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '8px',
    minWidth: '190px', maxWidth: 'min(260px, calc(100vw - 32px))', maxHeight: 'min(60vh, 420px)',
    overflowY: 'auto', padding: '10px', border: '1px solid var(--border)', borderRadius: '12px',
    background: 'var(--bg-secondary)', boxShadow: '0 8px 28px rgba(0,0,0,.24)'
  },
  actionMenu: {
    position: 'absolute', bottom: 'calc(100% + 10px)', left: 0, zIndex: 50,
    display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '8px',
    minWidth: '190px', maxWidth: 'min(260px, calc(100vw - 32px))', maxHeight: 'min(60vh, 420px)',
    overflowY: 'auto', padding: '10px', border: '1px solid var(--border)', borderRadius: '12px',
    background: 'var(--bg-secondary)', boxShadow: '0 8px 28px rgba(0,0,0,.24)'
  },
  menuSelect: {
    width: '100%', minHeight: '36px', padding: '7px 8px', border: '1px solid var(--border)',
    borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '12px'
  },
  menuActionButton: {
    width: '100%', minHeight: '36px', padding: '7px 10px', border: '1px solid var(--border)',
    borderRadius: '8px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: '12px', cursor: 'pointer'
  },

  inputBar: {
    display: 'flex',
    flexWrap: 'wrap',
    padding: '16px',
    gap: '8px',
    borderTop:
      '1px solid var(--border)',
    background: 'var(--bg-secondary)',
    flexShrink: 0
  },

  input: {
    flex: 1,
    minWidth: 0,
    padding: '12px',
    borderRadius: '8px',
    border:
      '1px solid var(--border)',
    background:
      'var(--bg-tertiary)',
    color: 'var(--text-primary)',
    fontSize: '16px'
  },

  btn: {
    padding: '10px 14px',
    background: 'var(--accent)',
    color: '#fff',
    borderRadius: '8px',
    fontSize: '16px'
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
    padding: '28px',
    width: '100%',
    maxWidth: '420px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },

  modalTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: 'var(--text-primary)'
  },

  modalDesc: {
    fontSize: '13px',
    color: 'var(--text-secondary)',
    lineHeight: '1.5'
  },

  reportedContent: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '10px',
    fontSize: '13px',
    color: 'var(--text-primary)',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    maxHeight: '120px',
    overflowY: 'auto'
  },

  reportTextarea: {
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border)',
    borderRadius: '8px',
    padding: '10px',
    color: 'var(--text-primary)',
    fontSize: '13px',
    resize: 'vertical',
    fontFamily: 'inherit'
  },

  reportSuccess: {
    color: 'var(--success)',
    fontSize: '13px',
    textAlign: 'center',
    fontWeight: '600'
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