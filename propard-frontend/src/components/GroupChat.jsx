import PropardIcon from './PropardIcon';
import React, {
  useCallback,
  useEffect,
  useState,
  useRef,
  useMemo
} from 'react';

import api from '../utils/api';
import socket from '../socket';

import GroupProfile from './GroupProfile';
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
import GroupVoiceCall from './GroupVoiceCall';

import {
  getStoredPrivateKeyJwk,
  encryptMessage,
  decryptMessage
} from '../utils/crypto';

import {
  decryptGroupKeyPackage,
  encryptGroupKeyForMember,
  generateGroupKey,
  getStoredGroupKey,
  storeGroupKey
} from '../utils/groupCrypto';

export default function GroupChat({
  group: initialGroup,
  token,
  userId,
  hideIp = false,
  onDeleted,
  onProfileVisibilityChange,
  onGrabStart,
  grabbedMessageId
}) {
  const [group, setGroup] =
    useState(initialGroup);

  const [messages, setMessages] =
    useState([]);


  const reactionNotificationAudioRef = useRef(null);

  const [loading, setLoading] =
    useState(true);

  const [loadError, setLoadError] =
    useState(null);

  const [captchaRequired, setCaptchaRequired] =
    useState(false);

  const [captchaToken, setCaptchaToken] =
    useState('');

  const captchaRef = useRef(null);
  const captchaWidgetRef = useRef(null);

  const [input, setInput] =
    useState('');
  const [messageExpiry, setMessageExpiry] = useState(0);
  const [pollOpen, setPollOpen] = useState(false);

  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [awaitingAttachmentAck, setAwaitingAttachmentAck] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const pendingAttachmentIdsRef = useRef([]);
  const pendingDraftAttachmentIdsRef = useRef([]);


  const [key, setKey] =
    useState(null);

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

  const [showProfile, setShowProfile] =
    useState(false);

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [showConversationToolsMenu, setShowConversationToolsMenu] = useState(false);

  useEffect(() => {
    const updateMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', updateMobile);
    return () => window.removeEventListener('resize', updateMobile);
  }, []);

  useEffect(() => {
    onProfileVisibilityChange?.(showProfile);
  }, [showProfile, onProfileVisibilityChange]);

  const [groupCall, setGroupCall] =
    useState(null);

  const [friends, setFriends] =
    useState([]);

  const [mentionQuery, setMentionQuery] =
    useState(null);

  const [mentionStart, setMentionStart] =
    useState(-1);

  const [editingId, setEditingId] =
    useState(null);

  const [editContent, setEditContent] =
    useState('');

  const [contextMenu, setContextMenu] =
    useState(null);

  const [reportTarget, setReportTarget] =
    useState(null);

  const [reportReason, setReportReason] =
    useState('');

  const [reportLoading, setReportLoading] =
    useState(false);

  const [reportError, setReportError] =
    useState('');

  const [reportSuccess, setReportSuccess] =
    useState(false);

  /*
   * L'ID utilisateur peut être fourni par
   * AppPage, mais si ce n'est pas le cas,
   * on le récupère automatiquement via
   * /api/auth/me.
   */
  const [currentUserId, setCurrentUserId] =
    useState(
      userId?.toString() || null
    );

  const bottomRef =
    useRef(null);

  const longPressTimer =
    useRef(null);

  const lastTapRef =
    useRef({
      id: null,
      time: 0
    });

  const grabHoldTimerRef =
    useRef(null);

  const grabCandidateRef =
    useRef(null);

  const DOUBLE_TAP_WINDOW_MS = 300;
  const HOLD_TO_GRAB_MS = 180;
  const MOVE_CANCEL_PX = 12;

  const normalize = id =>
    id?.toString();

  const myId =
    normalize(currentUserId);

  const friendNicknames = useMemo(() => {
    const map = new Map();

    for (const friend of friends) {
      const friendId =
        friend?.userId?._id ||
        friend?.userId ||
        friend?._id;

      if (!friendId) continue;

      const nickname = friend?.nickname?.trim();
      if (nickname) {
        map.set(friendId.toString(), nickname);
      }
    }

    return map;
  }, [friends]);

  /*
   * Si AppPage fournit userId, on l'utilise.
   * Sinon on récupère l'utilisateur courant
   * depuis l'API.
   */
  useEffect(() => {
    let cancelled = false;

    if (userId) {
      setCurrentUserId(
        userId.toString()
      );

      return () => {
        cancelled = true;
      };
    }

    if (!token) {
      setCurrentUserId(null);
      return () => {
        cancelled = true;
      };
    }

    const loadCurrentUser = async () => {
      try {
        const res =
          await api.get(
            '/api/auth/me',
            {
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          );

        if (cancelled) {
          return;
        }

        const id =
          res.data?._id ||
          res.data?.id ||
          res.data?.userId;

        if (!id) {
          throw new Error(
            'ID utilisateur introuvable.'
          );
        }

        setCurrentUserId(
          id.toString()
        );
      } catch (err) {
        console.error(
          'Impossible de récupérer l’utilisateur courant:',
          err
        );

        if (!cancelled) {
          setCurrentUserId(null);
          setLoadError(
            err.response?.data?.error ||
            'Impossible de récupérer votre compte.'
          );
          setLoading(false);
        }
      }
    };

    loadCurrentUser();

    return () => {
      cancelled = true;
    };
  }, [
    userId,
    token
  ]);

  /*
   * Les invitations de groupe sont gérées globalement dans AppPage,
   * même lorsque l'utilisateur consulte une autre page.
   */

  /*
   * Récupération des surnoms d'amis.
   *
   * Les surnoms sont stockés dans User.friends,
   * pas dans Group.members.
   */
  useEffect(() => {
    let cancelled = false;

    const loadFriends = async () => {
      try {
        const res =
          await api.get(
            '/api/auth/me',
            {
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          );

        if (!cancelled) {
          setFriends(
            Array.isArray(res.data?.friends)
              ? res.data.friends
              : []
          );
        }
      } catch (err) {
        console.error(
          'Impossible de charger les surnoms:',
          err
        );
      }
    };

    if (token) {
      loadFriends();
    }

    return () => {
      cancelled = true;
    };
  }, [token]);

  /*
   * Nettoyage des timers.
   */
  useEffect(() => {
    return () => {
      clearTimeout(
        grabHoldTimerRef.current
      );

      clearTimeout(
        longPressTimer.current
      );
    };
  }, []);

  /*
   * Recharge le groupe et synchronise sa clé active.
   */
  const loadGroup = useCallback(async () => {
    if (!initialGroup?._id || !token || !myId) {
      return null;
    }

    try {
      setLoading(true);
      setLoadError(null);

      const res =
        await api.get(
          `/api/groups/${initialGroup._id}`,
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        );

      const loadedGroup = res.data;
      const keyVersion = loadedGroup.keyVersion || 1;

      let groupKey = await getStoredGroupKey(
        loadedGroup._id,
        keyVersion
      );

      if (!groupKey) {
        const packageData = loadedGroup.keyPackage;

        if (!packageData?.encryptedKey || !packageData?.senderId) {
          throw new Error(
            'Paquet de clé du groupe indisponible pour cette version.'
          );
        }

        const senderId = packageData.senderId.toString();
        const senderPublicKeyValue =
          packageData.senderPublicKey ||
          loadedGroup.members?.find(
            member => member._id?.toString() === senderId
          )?.publicKey;

        if (!senderPublicKeyValue) {
          throw new Error(
            'Clé publique du distributeur indisponible.'
          );
        }

        const privateKey = await getStoredPrivateKeyJwk(myId);

        if (!privateKey) {
          throw new Error(
            'Clé privée locale introuvable.'
          );
        }

        const senderPublicKey =
          typeof senderPublicKeyValue === 'string'
            ? JSON.parse(senderPublicKeyValue)
            : senderPublicKeyValue;

        groupKey = await decryptGroupKeyPackage(
          packageData.encryptedKey,
          privateKey,
          senderPublicKey
        );

        if (!groupKey) {
          throw new Error(
            'Impossible de déchiffrer la nouvelle clé du groupe.'
          );
        }

        await storeGroupKey(
          loadedGroup._id,
          keyVersion,
          groupKey
        );
      }

      setGroup(loadedGroup);
      setKey(groupKey);

      return loadedGroup;
    } catch (err) {
      console.error(
        'Erreur synchronisation groupe et clé:',
        err
      );

      setLoadError(
        err.response?.data?.error ||
        err.message ||
        'Impossible de synchroniser la clé du groupe.'
      );

      return null;
    } finally {
      setLoading(false);
    }
  }, [initialGroup?._id, token, myId]);

  /*
   * Charge le groupe et récupère sa clé.
   */
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      /*
       * IMPORTANT :
       * on attend maintenant que currentUserId
       * soit récupéré avant de charger la clé.
       */
      if (
        !initialGroup?._id ||
        !token ||
        !myId
      ) {
        return;
      }

      try {
        setLoading(true);
        setLoadError(null);

        const res =
          await api.get(
            `/api/groups/${initialGroup._id}`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          );

        if (cancelled) {
          return;
        }

        const loadedGroup =
          res.data;

        setGroup(
          loadedGroup
        );

        let groupKey =
          await getStoredGroupKey(
            loadedGroup._id,
            loadedGroup.keyVersion
          );

        /*
         * Si la clé n'est pas encore
         * présente localement, on utilise
         * le keyPackage personnel.
         */
        if (!groupKey) {
          const packageData =
            loadedGroup.keyPackage;

          if (!packageData) {
            throw new Error(
              'Paquet de clé du groupe indisponible.'
            );
          }

          const senderId =
            packageData.senderId
              ? packageData.senderId.toString()
              : null;

          const senderPublicKeyValue =
            packageData.senderPublicKey ||
            loadedGroup.members?.find(
              member =>
                member._id?.toString() ===
                senderId
            )?.publicKey;

          if (!senderPublicKeyValue) {
            throw new Error(
              'Clé publique du distributeur indisponible.'
            );
          }

          const privateKey =
            await getStoredPrivateKeyJwk(
              myId
            );

          if (!privateKey) {
            throw new Error(
              'Clé privée locale introuvable.'
            );
          }

          const senderPublicKey =
            typeof senderPublicKeyValue ===
            'string'
              ? JSON.parse(
                  senderPublicKeyValue
                )
              : senderPublicKeyValue;

          groupKey =
            await decryptGroupKeyPackage(
              packageData.encryptedKey,
              privateKey,
              senderPublicKey
            );

          if (!groupKey) {
            throw new Error(
              'Impossible de déchiffrer la clé du groupe.'
            );
          }

          await storeGroupKey(
            loadedGroup._id,
            loadedGroup.keyVersion,
            groupKey
          );
        }

        if (cancelled) {
          return;
        }

        setKey(groupKey);

        // Conserve les clés historiques présentes localement : les messages
        // plus anciens peuvent avoir été chiffrés avant une rotation de clé.
        const historicalKeys = [groupKey];
        for (let version = 1; version < (loadedGroup.keyVersion || 1); version += 1) {
          try {
            const oldKey = await getStoredGroupKey(loadedGroup._id, version);
            if (oldKey) historicalKeys.push(oldKey);
          } catch (keyError) {
            console.warn('Impossible de charger une ancienne clé de groupe:', keyError);
          }
        }

        const messagesRes =
          await api.get(
            `/api/groups/${loadedGroup._id}/messages`,
            {
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          );

        if (cancelled) {
          return;
        }

        const rawMessages =
          Array.isArray(
            messagesRes.data
          )
            ? messagesRes.data
            : [];

        const decrypted =
          await Promise.all(
            rawMessages.map(
              async message => {
                if (
                  message.deleted ||
                  !message.content ||
                  message.encrypted === false
                ) {
                  return message;
                }

                let plaintext = null;
                for (const messageKey of historicalKeys) {
                  plaintext = await decryptMessage(messageKey, message.content);
                  if (plaintext !== null) break;
                }

                if (plaintext === null) {
                  return {
                    ...message,
                    content: null,
                    decryptionError: true
                  };
                }

                return {
                  ...message,
                  content: plaintext,
                  decryptionError: false
                };
              }
            )
          );

        if (!cancelled) {
          setMessages(
            decrypted
          );
        }

        await api.patch(
          `/api/groups/${loadedGroup._id}/read`,
          {},
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        ).catch(() => {});

      } catch (err) {
        console.error(
          'Erreur chargement GroupChat:',
          err
        );

        if (!cancelled) {
          setLoadError(
            err.response?.data?.error ||
            err.message ||
            'Impossible de charger le groupe.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [
    initialGroup?._id,
    token,
    myId
  ]);

  /*
   * Messages en temps réel.
   */
  useEffect(() => {
    if(!initialGroup?._id) return;

    const groupId=initialGroup._id.toString();

    const setActive = active => {
      socket.emit('setActiveConversation', {
        type: 'group',
        id: groupId,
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
  }, [initialGroup?._id]);

  useEffect(() => {
    if (!initialGroup?._id) {
      return;
    }

    const groupId =
      initialGroup._id.toString();

    const handleNewGroupMessage =
      async message => {
        if (
          message.group?.toString() !==
          groupId
        ) {
          return;
        }

        const senderId = (message.sender?._id || message.sender)?.toString();
        if (senderId === myId && Array.isArray(message.attachments) && message.attachments.length) {
          const receivedIds = message.attachments.map(item => (item?._id || item?.fileId || item?.id || item)?.toString());
          const draftIds = pendingDraftAttachmentIdsRef.current;
          if (draftIds.length && draftIds.every(id => receivedIds.includes(id.toString()))) {
            pendingDraftAttachmentIdsRef.current = [];
            setPendingAttachments([]);
          }
          pendingAttachmentIdsRef.current = [];
          setAwaitingAttachmentAck(false);
        }

        let decryptedMessage = message.encrypted === false
          ? { ...message, decryptionError: false }
          : {
              ...message,
              content: null,
              decryptionError: true
            };

        if (
          message.encrypted !== false &&
          key &&
          message.content
        ) {
          const plaintext =
            await decryptMessage(
              key,
              message.content
            );

          if (plaintext !== null) {
            decryptedMessage = {
              ...message,
              content: plaintext,
              decryptionError: false
            };
          }
        }

        setMessages(prev =>
          message._id &&
          prev.some(
            current =>
              current._id?.toString() ===
              message._id?.toString()
          )
            ? prev
            : [
                ...prev,
                decryptedMessage
              ]
        );

        if (
          senderId &&
          senderId !== myId
        ) {
          await api.patch(
            `/api/groups/${groupId}/read`,
            {},
            {
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          ).catch(() => {});
        }
      };

    const handleGroupUpdated =
      async data => {
        if (
          data?.groupId?.toString() !==
          groupId
        ) {
          return;
        }

        await loadGroup();
      };

    const handleGroupDeleted =
      data => {
        if (
          data?.groupId?.toString() !==
          groupId
        ) {
          return;
        }

        onDeleted?.();
      };

    const handleGroupMessageDeleted =
      data => {
        if (
          data?.groupId?.toString() !==
          groupId
        ) {
          return;
        }

        setMessages(prev =>
          prev.filter(
            message =>
              message._id?.toString() !==
              data.messageId?.toString()
          )
        );
      };

    socket.on(
      'newGroupMessage',
      handleNewGroupMessage
    );

    socket.on(
      'groupMessageSent',
      handleNewGroupMessage
    );

    socket.on(
      'groupUpdated',
      handleGroupUpdated
    );

    socket.on(
      'groupDeleted',
      handleGroupDeleted
    );

    const handleGroupReactionsUpdated = data => {
      if (
        data?.groupId?.toString() !== groupId ||
        !data?.messageId ||
        !Array.isArray(data.reactions)
      ) return;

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

    const handleGroupMessagePinUpdated = data => {
      if (data.groupId?.toString() !== initialGroup?._id?.toString()) return;
      setMessages(prev => prev.map(message =>
        message._id?.toString() === data.messageId?.toString()
          ? { ...message, pinned: data.pinned, pinnedAt: data.pinnedAt, pinnedBy: data.pinnedBy }
          : message
      ));
    };

    socket.on('groupMessagePinUpdated', handleGroupMessagePinUpdated);

    socket.on(
      'groupMessageReactionsUpdated',
      handleGroupReactionsUpdated
    );

    socket.on(
      'groupMessageDeleted',
      handleGroupMessageDeleted
    );

    socket.on(
      'groupMessageEdited',
      handleGroupMessageEdited
    );

    const handleGroupMessageError = data => {
      setLoadError(data?.message || 'Impossible d’envoyer le message de groupe.');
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

    socket.on('groupMessageError', handleGroupMessageError);

    return () => {
      socket.off(
        'newGroupMessage',
        handleNewGroupMessage
      );

      socket.off(
        'groupMessageSent',
        handleNewGroupMessage
      );

      socket.off(
        'groupUpdated',
        handleGroupUpdated
      );

      socket.off(
        'groupDeleted',
        handleGroupDeleted
      );

      socket.off('groupMessagePinUpdated', handleGroupMessagePinUpdated);

      socket.off(
        'groupMessageReactionsUpdated',
        handleGroupReactionsUpdated
      );

      socket.off(
        'groupMessageDeleted',
        handleGroupMessageDeleted
      );

      socket.off(
        'groupMessageEdited',
        handleGroupMessageEdited
      );

      socket.off('groupMessageError', handleGroupMessageError);
    };
  }, [
    initialGroup?._id,
    key,
    messages,
    myId,
    token,
    loadGroup,
    onDeleted
  ]);

  /*
   * Scroll automatique.
   */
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

  /*
   * Fermer les menus / suggestions.
   */
  useEffect(() => {
    const close = () => {
      setContextMenu(null);
    };

    window.addEventListener(
      'click',
      close
    );

    return () => {
      window.removeEventListener(
        'click',
        close
      );
    };
  }, []);

  /*
   * Retourne le nom affiché d'un membre.
   */
  const getMemberNickname = useCallback(member => {
    const memberId =
      member?._id?.toString();

    const friend =
      friends.find(
        item =>
          item.userId?._id?.toString() ===
            memberId ||
          item.userId?.toString() ===
            memberId
      );

    return (
      friend?.nickname?.trim() ||
      member?.displayName?.trim() ||
      member?.username ||
      'Membre'
    );
  }, [friends]);

  /*
   * Liste des membres utilisable
   * pour les mentions.
   */
  const mentionMembers =
    useMemo(() => {
      if (!group?.members) {
        return [];
      }

      return group.members
        .map(member => ({
          ...member,
          mentionName:
            getMemberNickname(member)
        }))
        .filter(
          member =>
            member._id &&
            member._id.toString() !==
              myId
        );
    }, [
      group?.members,
      getMemberNickname,
      myId
    ]);

  /*
   * Suggestions @mention.
   */
  const mentionSuggestions =
    useMemo(() => {
      if (
        mentionQuery === null
      ) {
        return [];
      }

      const query =
        mentionQuery
          .trim()
          .toLowerCase();

      if (!query) {
        return mentionMembers
          .slice(0, 8);
      }

      return mentionMembers
        .filter(member => {
          const nickname =
            (
              member.mentionName ||
              ''
            ).toLowerCase();

          const username =
            (
              member.username ||
              ''
            ).toLowerCase();

          const displayName =
            (
              member.displayName ||
              ''
            ).toLowerCase();

          return (
            nickname.includes(query) ||
            username.includes(query) ||
            displayName.includes(query)
          );
        })
        .slice(0, 8);
    }, [
      mentionQuery,
      mentionMembers
    ]);

  /*
   * Analyse du texte pour savoir si
   * le curseur est actuellement après @xxx.
   */
  const updateMentionState =
    (value, cursorPosition) => {
      const beforeCursor =
        value.slice(
          0,
          cursorPosition
        );

      const atIndex =
        beforeCursor.lastIndexOf('@');

      if (atIndex === -1) {
        setMentionQuery(null);
        setMentionStart(-1);
        return;
      }

      const previous =
        beforeCursor[
          atIndex - 1
        ];

      if (
        previous &&
        !/\s/.test(previous)
      ) {
        setMentionQuery(null);
        setMentionStart(-1);
        return;
      }

      const query =
        beforeCursor.slice(
          atIndex + 1
        );

      if (
        /\s/.test(query)
      ) {
        setMentionQuery(null);
        setMentionStart(-1);
        return;
      }

      if (query.length > 40) {
        setMentionQuery(null);
        setMentionStart(-1);
        return;
      }

      setMentionStart(
        atIndex
      );

      setMentionQuery(
        query
      );
    };

  /*
   * Sélection d'une personne dans
   * la liste des mentions.
   */
  const selectMention =
    member => {
      const name =
        member.mentionName ||
        member.displayName ||
        member.username ||
        'Membre';

      const start =
        mentionStart;

      if (start < 0) {
        return;
      }

      const inputBefore =
        input.slice(
          0,
          start
        );

      const cursorEnd =
        start +
        1 +
        (
          mentionQuery?.length ||
          0
        );

      const inputAfter =
        input.slice(
          cursorEnd
        );

      const newValue =
        `${inputBefore}@${name} ${inputAfter}`;

      setInput(
        newValue
      );

      setMentionQuery(
        null
      );

      setMentionStart(
        -1
      );

      requestAnimationFrame(() => {
        const inputElement =
          document.querySelector(
            '[data-group-message-input="true"]'
          );

        if (!inputElement) {
          return;
        }

        const cursor =
          inputBefore.length +
          name.length +
          2;

        inputElement.focus();

        inputElement.setSelectionRange(
          cursor,
          cursor
        );
      });
    };


  /*
   * Menu contextuel / édition /
   * suppression / signalement.
   */
  const getContextMenuPosition =
    (x, y) => ({
      x: Math.min(
        Math.max(8, x),
        Math.max(8, window.innerWidth - 160)
      ),
      y: Math.min(
        Math.max(8, y),
        Math.max(8, window.innerHeight - 430)
      )
    });

  const openContextMenu =
    (message, x, y) => {
      if (
        !message ||
        message.deleted ||
        message.decryptionError
      ) {
        return;
      }

      const position =
        getContextMenuPosition(
          x,
          y
        );

      setContextMenu({
        message,
        x:
          position.x,
        y:
          position.y
      });
    };

  const handleBubbleContextMenu =
    (e, message) => {
      e.preventDefault();

      openContextMenu(
        message,
        e.clientX,
        e.clientY
      );
    };

  /*
   * Appui long : ouvre le même menu
   * que le clic droit sur desktop.
   *
   * Le grab reste indépendant :
   * double-tap + maintien continue
   * d'appeler onGrabStart.
   */
  const handleBubbleLongPressStart =
    (e, message) => {
      if (
        e.pointerType === 'mouse' ||
        message.deleted ||
        message.decryptionError
      ) {
        return;
      }

      clearTimeout(
        longPressTimer.current
      );

      const clientX =
        e.clientX ??
        (e.touches?.[0]?.clientX || 0);

      const clientY =
        e.clientY ??
        (e.touches?.[0]?.clientY || 0);

      longPressTimer.current =
        setTimeout(() => {
          openContextMenu(
            message,
            clientX,
            clientY
          );
        }, 500);
    };

  const cancelBubbleLongPress =
    () => {
      clearTimeout(
        longPressTimer.current
      );

      longPressTimer.current =
        null;
    };

  const isOwnGroupMessage =
    message => {
      const senderId =
        (
          message?.sender?._id ||
          message?.sender
        )?.toString();

      return (
        senderId &&
        senderId === myId
      );
    };

  const toggleGroupMessageReaction = async (messageId, emoji) => {
    try {
      const res = await api.post(
        `/api/groups/${initialGroup._id}/messages/${messageId}/reactions`,
        { emoji },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessages(prev => prev.map(message =>
        message._id?.toString() === messageId?.toString()
          ? { ...message, reactions: res.data.reactions }
          : message
      ));
    } catch (err) {
      console.error('Erreur réaction message de groupe:', err);
    }
  };

  const toggleGroupMessagePin = async (message, pinned) => {
    try {
      const res = await api.patch(
        `/api/groups/${group._id}/messages/${message._id}/pin`,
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
      console.error('Erreur épinglage du message de groupe:', error);
      setLoadError(error.response?.data?.error || 'Impossible de modifier l’épinglage.');
    }
  };

  const startEditGroupMessage =
    message => {
      if (
        !isOwnGroupMessage(message) ||
        message.deleted ||
        message.decryptionError ||
        typeof message.content !==
          'string'
      ) {
        return;
      }

      setEditingId(
        message._id
      );

      setEditContent(
        message.content
      );

      setContextMenu(
        null
      );
    };

  const cancelEditGroupMessage =
    () => {
      setEditingId(
        null
      );

      setEditContent('');
    };

  const saveEditGroupMessage =
    async messageId => {
      const plaintext =
        editContent.trim();

      if (
        !plaintext ||
        !key
      ) {
        return;
      }

      try {
        const encryptedContent =
          await encryptMessage(
            key,
            plaintext
          );

        await api.patch(
          `/api/groups/${group._id}/messages/${messageId}`,
          {
            content:
              encryptedContent,
            keyVersion: group.keyVersion || 1
          },
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        );

        /*
         * Le socket groupMessageEdited
         * mettra aussi à jour les autres
         * clients. On met le nôtre à jour
         * immédiatement.
         */
        setMessages(prev =>
          prev.map(message =>
            message._id?.toString() ===
            messageId?.toString()
              ? {
                  ...message,
                  content:
                    plaintext,
                  encrypted:
                    true,
                  edited:
                    true
                }
              : message
          )
        );

        cancelEditGroupMessage();
      } catch (err) {
        console.error(
          'Group message edit error:',
          err
        );

        setLoadError(
          err.response?.data?.error ||
          'Impossible de modifier le message.'
        );

        setTimeout(() => {
          setLoadError(null);
        }, 4000);
      }
    };

  const downloadGroupMessageMedia = async message => {
    setContextMenu(null);

    try {
      await downloadConversationMedia(message.attachments, { userId: myId, token });
    } catch (err) {
      setLoadError(err.message || 'Impossible de télécharger les médias.');
    }
  };

  const copyMessage = async message => {
    if (
      !message ||
      message.deleted ||
      message.decryptionError ||
      typeof message.content !== 'string'
    ) {
      return;
    }

    try {
      await navigator.clipboard.writeText(message.content);
    } catch (err) {
      console.error('Erreur copie du message:', err);
    }

    setContextMenu(null);
  };

  const deleteGroupMessage =
    async messageId => {
      setContextMenu(
        null
      );

      try {
        await api.delete(
          `/api/groups/${group._id}/messages/${messageId}`,
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        );

        setMessages(prev =>
          prev.filter(
            message =>
              message._id?.toString() !==
              messageId?.toString()
          )
        );
      } catch (err) {
        console.error(
          'Group message delete error:',
          err
        );

        setLoadError(
          err.response?.data?.error ||
          'Impossible de supprimer le message.'
        );

        setTimeout(() => {
          setLoadError(null);
        }, 4000);
      }
    };

  const reportConversation = async () => {
    if (!window.confirm('Signaler toute cette conversation de groupe ? L’équipe de modération pourra consulter les messages chargés des membres, y compris les vôtres (jusqu’à 2 000 messages).')) return;

    const snapshot = messages
      .filter(message => !message.deleted && !message.decryptionError && typeof message.content === 'string')
      .slice(-2000)
      .map(message => {
        const senderId = (message.sender?._id || message.sender)?.toString();
        const senderName = senderId === myId
          ? 'Moi'
          : (message.sender?.displayName || message.sender?.username || friendNicknames.get(senderId) || 'Membre du groupe');
        return {
          messageId: message._id?.toString(),
          senderId,
          senderName,
          content: message.content,
          createdAt: message.createdAt,
          edited: message.edited === true
        };
      });

    if (!snapshot.length) {
      window.alert('Aucun message lisible à inclure dans le signalement.');
      return;
    }

    try {
      await api.post('/api/reports/conversation', {
        conversationType: 'group',
        conversationId: group._id,
        conversationSnapshot: snapshot,
        ...(captchaToken ? { captchaToken } : {})
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCaptchaRequired(false);
      setCaptchaToken('');
      window.alert('Conversation de groupe signalée. Merci.');
    } catch (err) {
      handleCaptchaError(err);
      window.alert(err.response?.data?.error || 'Impossible de signaler cette conversation.');
    }
  };

  const openReport =
    message => {
      if (
        isOwnGroupMessage(message)
      ) {
        return;
      }

      setContextMenu(
        null
      );

      setReportTarget(
        message
      );

      setReportReason('');
      setReportError('');
      setReportSuccess(
        false
      );
      setCaptchaRequired(false);
      setCaptchaToken('');
    };

  const closeReport =
    () => {
      if (reportLoading) {
        return;
      }

      setReportTarget(
        null
      );

      setReportReason('');
      setReportError('');
      setReportSuccess(
        false
      );
    };

  const submitReport =
    async () => {
      if (
        !reportTarget ||
        reportLoading
      ) {
        return;
      }

      const reportedUserId =
        (
          reportTarget.sender?._id ||
          reportTarget.sender
        )?.toString();

      if (
        !reportedUserId ||
        reportedUserId === myId
      ) {
        return;
      }

      if (captchaRequired && !captchaToken) {
        setReportError('Valide le CAPTCHA avant de continuer.');
        return;
      }

      setReportLoading(
        true
      );

      setReportError('');

      try {
        await api.post(
          '/api/reports',
          {
            messageId:
              reportTarget._id,
            reportedUserId,
            content:
              reportTarget.content,
            reason:
              reportReason.trim() ||
              undefined,
            groupMessage:
              true,
            groupId:
              group._id
          },
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        );

        setReportSuccess(
          true
        );
        setCaptchaRequired(false);
        setCaptchaToken('');
      } catch (err) {
        handleCaptchaError(err);
        console.error(
          'Group message report error:',
          err
        );

        setReportError(
          err.response?.data?.error ||
          'Impossible d’envoyer le signalement.'
        );
      } finally {
        setReportLoading(
          false
        );
      }
    };

  /*
   * Message de groupe modifié
   * en temps réel.
   */
  const handleGroupMessageEdited = useCallback(
    async data => {
      if (
        data?.groupId?.toString() !==
        initialGroup?._id?.toString()
      ) {
        return;
      }

      if (
        !key ||
        !data.content
      ) {
        return;
      }

      const plaintext =
        await decryptMessage(
          key,
          data.content
        );

      if (
        plaintext === null
      ) {
        return;
      }

      setMessages(prev =>
        prev.map(message =>
          message._id?.toString() ===
          data.messageId?.toString()
            ? {
                ...message,
                content:
                  plaintext,
                encrypted:
                  true,
                edited:
                  true,
                decryptionError:
                  false
              }
            : message
        )
      );
    },
    [initialGroup?._id, key]
  );

  /*
   * Envoi du message.
   */
  const sendMessage =
    async () => {
      const plaintext = input.trim();
      const attachmentIds = pendingAttachments.map(file => file.id);

      if (!plaintext && attachmentIds.length === 0) return;

      if (!key) {
        setLoadError('Chiffrement indisponible : la clé du groupe n’est pas disponible.');
        setTimeout(() => setLoadError(null), 4000);
        return;
      }

      try {
        const encryptedContent = await encryptMessage(key, plaintext);
        if (attachmentIds.length) {
          pendingAttachmentIdsRef.current = attachmentIds;
          setAwaitingAttachmentAck(true);
        }
        socket.emit('sendGroupMessage', {
          groupId: group._id,
          content: encryptedContent,
          keyVersion: group.keyVersion || 1,
          ...(attachmentIds.length ? { attachmentIds } : {}),
          expiresIn: messageExpiry
        });
        setInput('');
        setMentionQuery(null);
        setMentionStart(-1);
      } catch (err) {
        console.error(err);
        setLoadError('Impossible de chiffrer le message.');
      }
    };


  const scheduleMessage = async dueAt => {
    const plaintext = input.trim();
    if (!plaintext || !key || !group?._id) {
      setLoadError(!key ? 'Chiffrement indisponible pour programmer ce message.' : 'Écris un message avant de le programmer.');
      return false;
    }
    const encryptedContent = await encryptMessage(key, plaintext);
    await api.post('/api/scheduled-messages', {
      groupId: group._id,
      content: encryptedContent,
      keyVersion: group.keyVersion || 1,
      dueAt
    }, { headers: { Authorization: 'Bearer ' + token } });
    setInput('');
    setMentionQuery(null);
    setMentionStart(-1);
    setLoadError(null);
    return true;
  };

  const createPoll = async (question, options, expiresIn = 0) => {
    if (!key || !group?._id) {
      setLoadError('Chiffrement indisponible pour créer ce sondage.');
      return false;
    }
    const encryptedContent = await encryptMessage(key, JSON.stringify({
      type: 'propard-poll',
      question,
      options
    }));
    socket.emit('sendGroupMessage', {
      groupId: group._id,
      content: encryptedContent,
      keyVersion: group.keyVersion || 1,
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
    if (!key || !myId || !group?._id) {
      setLoadError('Chiffrement indisponible pour ce groupe.');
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
    let completedBytes = 0;
    const uploadedIds = [];
    const batchId = crypto.randomUUID();

    try {
      for (const file of files) {
        const fileId = await uploadConversationFile({
          file,
          scope: 'group',
          groupId: group._id,
          groupKeyVersion: group.keyVersion || 1,
          groupMembers: group.members,
          userId: myId,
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
        const encryptedContent = await encryptMessage(key, input.trim());
        pendingAttachmentIdsRef.current = uploadedIds;
        setAwaitingAttachmentAck(true);
        socket.emit('sendGroupMessage', {
          groupId: group._id,
          content: encryptedContent,
          keyVersion: group.keyVersion || 1,
          attachmentIds: uploadedIds
        });
        setInput('');
        setMentionQuery(null);
        setMentionStart(-1);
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
      console.error('Erreur envoi fichiers de groupe:', error);
      setLoadError(error.response?.data?.error || error.message || 'Impossible d’envoyer les fichiers.');
    } finally {
      setUploadingFiles(false);
      setUploadProgress(0);
    }
  };

  /*
   * Format des dates.
   */
  const formatDateSeparator =
    date => {
      const d =
        new Date(date);

      const today =
        new Date();

      const yesterday =
        new Date();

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

  const shouldShowDateSeparator =
    (
      messageList,
      index
    ) => {
      if (index === 0) {
        return true;
      }

      const curr =
        new Date(
          messageList[index]
            .createdAt
        );

      const prev =
        new Date(
          messageList[index - 1]
            .createdAt
        );

      return (
        curr.toDateString() !==
        prev.toDateString()
      );
    };

  /*
   * Double-tap / grab.
   */
  const clearGrabHold =
    () => {
      clearTimeout(
        grabHoldTimerRef.current
      );

      grabHoldTimerRef.current =
        null;

      grabCandidateRef.current =
        null;
    };

  const handleBubblePointerDown =
    (e, message) => {
      if (
        message.deleted ||
        message.decryptionError
      ) {
        return;
      }

      const now =
        Date.now();

      const wasDoubleTap =
        lastTapRef.current.id ===
          message._id &&
        now -
          lastTapRef.current.time <
          DOUBLE_TAP_WINDOW_MS;

      if (wasDoubleTap) {
        lastTapRef.current = {
          id: null,
          time: 0
        };

        const rect =
          e.currentTarget
            .getBoundingClientRect();

        grabCandidateRef.current = {
          msg: message,
          startX: e.clientX,
          startY: e.clientY,
          rect,
          pointerId:
            e.pointerId
        };

        grabHoldTimerRef.current =
          setTimeout(() => {
            const candidate =
              grabCandidateRef.current;

            if (candidate) {
              if (onGrabStart) {
                onGrabStart({
                  msg:
                    candidate.msg,
                  clientX:
                    candidate.startX,
                  clientY:
                    candidate.startY,
                  rect:
                    candidate.rect,
                  pointerId:
                    candidate.pointerId
                });
              }
            }

            grabCandidateRef.current =
              null;
          }, HOLD_TO_GRAB_MS);
      } else {
        lastTapRef.current = {
          id: message._id,
          time: now
        };
      }
    };

  const handleBubblePointerMoveGrabCheck =
    e => {
      const candidate =
        grabCandidateRef.current;

      if (!candidate) {
        return;
      }

      const dx =
        e.clientX -
        candidate.startX;

      const dy =
        e.clientY -
        candidate.startY;

      if (
        Math.sqrt(
          dx * dx +
          dy * dy
        ) > MOVE_CANCEL_PX
      ) {
        clearGrabHold();
      }
    };

  const handleBubblePointerUpCancel =
    () => {
      clearGrabHold();
    };

  /*
   * Quitter le groupe / supprimer si propriétaire.
   */
  useEffect(() => {
    if (!captchaRequired) return;
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!siteKey) {
      setLoadError('La protection anti-bot n’est pas configurée.');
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
          setLoadError('La vérification anti-bot a échoué. Réessaie.');
        }
      });
    };
    if (window.turnstile) {
      renderCaptcha();
    } else {
      const existingScript = document.querySelector('script[data-propard-turnstile]');
      if (existingScript) {
        existingScript.addEventListener('load', renderCaptcha, { once: true });
      } else {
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
      if (captchaWidgetRef.current !== null && window.turnstile) {
        window.turnstile.remove(captchaWidgetRef.current);
      }
      captchaWidgetRef.current = null;
    };
  }, [captchaRequired]);

  const handleCaptchaError = err => {
    if (!err.response?.data?.captchaRequired) return;
    setCaptchaRequired(true);
    setCaptchaToken('');
    if (captchaWidgetRef.current !== null && window.turnstile) {
      window.turnstile.reset(captchaWidgetRef.current);
    }
  };

  const leaveGroup =
    async () => {
      if (!group) {
        return;
      }

      const isOwner =
        group.owner?.toString() ===
        myId;

      if (isOwner) {
        if (
          !window.confirm(
            'Supprimer définitivement ce groupe ?'
          )
        ) {
          return;
        }

        try {
          await api.delete(
            `/api/groups/${group._id}`,
            {
              data: { ...(captchaToken ? { captchaToken } : {}) },
              headers: {
                Authorization:
                  `Bearer ${token}`
              }
            }
          );

          setCaptchaRequired(false);
          setCaptchaToken('');
          onDeleted?.();
        } catch (err) {
          handleCaptchaError(err);
          console.error(err);

          setLoadError(
            err.response?.data?.error ||
            'Impossible de supprimer le groupe.'
          );
        }

        return;
      }

      try {
        const privateKey =
          await getStoredPrivateKeyJwk(
            myId
          );

        if (!privateKey) {
          throw new Error(
            'Clé privée locale introuvable.'
          );
        }

        const nextGroupKey =
          await generateGroupKey();

        const remaining =
          group.members.filter(
            member =>
              member._id?.toString() !==
              myId
          );

        const currentVersion =
          group.keyVersion || 1;

        const nextVersion =
          currentVersion + 1;

        const keyPackages = [];

        for (
          const member of remaining
        ) {
          if (!member.publicKey) {
            throw new Error(
              'Clé publique d’un membre indisponible.'
            );
          }

          const publicKey =
            typeof member.publicKey ===
            'string'
              ? JSON.parse(
                  member.publicKey
                )
              : member.publicKey;

          keyPackages.push({
            userId:
              member._id.toString(),

            senderId:
              myId,

            version:
              nextVersion,

            encryptedKey:
              await encryptGroupKeyForMember(
                nextGroupKey,
                privateKey,
                publicKey
              )
          });
        }

        await api.post(
          `/api/groups/${group._id}/leave`,
          {
            expectedKeyVersion: currentVersion,
            keyPackages,
            ...(captchaToken ? { captchaToken } : {})
          },
          {
            headers: {
              Authorization:
                `Bearer ${token}`
            }
          }
        );

        setCaptchaRequired(false);
        setCaptchaToken('');

        localStorage.removeItem(
          `propard_groupkey_${group._id}_v${group.keyVersion}`
        );

        onDeleted?.();

      } catch (err) {
        handleCaptchaError(err);
        console.error(err);

        setLoadError(
          err.response?.data?.error ||
          err.message ||
          'Impossible de quitter le groupe.'
        );
      }
    };

  if (!group) {
    return null;
  }

  /*
   * Profil du groupe.
   */
  if (showProfile) {
    return (
      <GroupProfile
        group={group}
        token={token}
        userId={myId}
        onBack={() =>
          setShowProfile(false)
        }
        onUpdated={async () => {
          await loadGroup();
        }}
      />
    );
  }

  return (
    <div style={styles.container}>

      <div
        style={styles.header}
      >

        <div
          role="button"
          tabIndex={0}
          aria-label={`Ouvrir le profil du groupe ${group.name || ''}`}
          onClick={() => setShowProfile(true)}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowProfile(true);
            }
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            cursor: 'pointer',
            flex: '1 1 auto',
            minWidth: 0
          }}
        >
          <div
            style={
              styles.headerAvatar
            }
          >
            {group.avatar ? (
              <img
                src={group.avatar}
                alt=""
                style={
                  styles.headerAvatarImage
                }
              />
            ) : (
              (
                group.name ||
                '?'
              )[0].toUpperCase()
            )}
          </div>

          <div>
            <p
              style={
                styles.headerName
              }
            >
              {group.name}
            </p>

            <p
              style={
                styles.headerIp
              }
            >
              {group.memberCount ||
                group.members?.length ||
                0}{' '}
              membre(s)
            </p>
          </div>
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
                <ConversationGallery messages={messages} token={token} userId={myId} scope="group" conversationId={group._id} />
                <ConversationSharedNote scope="group" conversationId={group._id} userId={myId} token={token} encryptionKey={key} keyVersion={group.keyVersion || 1} />
                <E2EEVerification scope="group" token={token} encryptionKey={key} keyVersion={group.keyVersion || 1} />
              </div>}
            </div>
          ) : (
            <>
          <ConversationGallery messages={messages} token={token} userId={myId} scope="group" conversationId={group._id} />
          <ConversationSharedNote scope="group" conversationId={group._id} userId={myId} token={token} encryptionKey={key} keyVersion={group.keyVersion || 1} />
          <E2EEVerification scope="group" token={token} encryptionKey={key} keyVersion={group.keyVersion || 1} />
            </>
          )}
          </>
          <button
            type="button"
            onClick={e => {
              e.stopPropagation();
              reportConversation();
            }}
            style={{ ...styles.callBtn, width: 'auto', padding: '0 7px', borderRadius: '8px', color: 'var(--danger)', fontSize: '11px', whiteSpace: 'nowrap' }}
            title="Signaler toute la conversation"
            aria-label="Signaler toute la conversation"
          >
            Signaler
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
            <button
              style={styles.callBtn}
              title="Appel vocal du groupe"
              aria-label="Appel vocal du groupe"
              onClick={e => {
                e.stopPropagation();

                if (!groupCall) {
                  setGroupCall({
                    incoming: false,
                    callId: null,
                    video: false
                  });
                }
              }}
            >
              <PropardIcon name="phone" />
            </button>
            <button
              style={styles.callBtn}
              title="Appel vidéo du groupe"
              aria-label="Appel vidéo du groupe"
              onClick={e => {
                e.stopPropagation();

                if (!groupCall) {
                  setGroupCall({
                    incoming: false,
                    callId: null,
                    video: true
                  });
                }
              }}
            >
              <PropardIcon name="video" />
            </button>
          </div>

          <button
            style={
              styles.leaveBtn
            }
            onClick={e => {
              e.stopPropagation();
              leaveGroup();
            }}
          >
            {group.owner?.toString() ===
            myId
              ? <PropardIcon name="trash" />
              : <PropardIcon name="door" />}
          </button>
        </div>

      </div>

      <div
        style={
          styles.messages
        }
      >

        {loading && (
          <p
            style={
              styles.infoText
            }
          >
            Chargement des messages...
          </p>
        )}

        {!loading && loadError && (
            <p
              style={{
                ...styles.infoText,
                color:
                  'var(--danger)'
              }}
            >
              {loadError}
            </p>
          )}

        {!loading &&
          !loadError &&
          messages
            .filter(
              message =>
                !message.deleted
            )
            .map(
              (
                message,
                index,
                messageArray
              ) => {
                const senderId =
                  (
                    message.sender?._id ||
                    message.sender
                  )?.toString();

                const isMe =
                  senderId === myId;

                const isBeingGrabbed =
                  grabbedMessageId &&
                  message._id &&
                  grabbedMessageId.toString() ===
                    message._id.toString();

                const content =
                  message.decryptionError
                    ? '🔒 Message impossible à déchiffrer'
                    : typeof message.content ===
                      'string'
                    ? message.content
                    : '';

                const isMediaOnly = Array.isArray(message.attachments) && message.attachments.length > 0 && !content;

                const showSeparator =
                  message.createdAt &&
                  shouldShowDateSeparator(
                    messageArray,
                    index
                  );

                const senderInfo =
                  message.senderInfo ||
                  (
                    typeof message.sender ===
                    'object'
                      ? message.sender
                      : null
                  );

                const senderInfoId =
                  (
                    senderInfo?._id ||
                    senderInfo?.id ||
                    message.sender
                  )?.toString();

                const senderName =
                  friendNicknames.get(senderInfoId)?.trim() ||
                  senderInfo?.displayName ||
                  senderInfo?.username ||
                  'Membre';

                return (
                  <React.Fragment
                    key={
                      message._id ||
                      index
                    }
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
                            message.createdAt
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
                          opacity:
                            isBeingGrabbed
                              ? 0
                              : 1
                        }}
                        onContextMenu={e =>
                          handleBubbleContextMenu(
                            e,
                            message
                          )
                        }
                        onPointerDown={e => {
                          handleBubbleLongPressStart(
                            e,
                            message
                          );

                          handleBubblePointerDown(
                            e,
                            message
                          );
                        }}
                        onPointerMove={e => {
                          cancelBubbleLongPress();

                          handleBubblePointerMoveGrabCheck(
                            e
                          );
                        }}
                        onPointerUp={e => {
                          cancelBubbleLongPress();

                          handleBubblePointerUpCancel(
                            e
                          );
                        }}
                        onPointerCancel={() => {
                          cancelBubbleLongPress();

                          handleBubblePointerUpCancel();
                        }}
                      >

                        {!isMe && (
                          <p
                            style={
                              styles.senderName
                            }
                          >
                            {senderName}
                          </p>
                        )}

                        {editingId ===
                        message._id ? (
                          <div
                            style={
                              styles.editContainer
                            }
                            onPointerDown={e =>
                              e.stopPropagation()
                            }
                          >
                            <textarea
                              autoFocus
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
                                    'Enter' &&
                                  !e.shiftKey
                                ) {
                                  e.preventDefault();

                                  saveEditGroupMessage(
                                    message._id
                                  );
                                }

                                if (
                                  e.key ===
                                  'Escape'
                                ) {
                                  cancelEditGroupMessage();
                                }
                              }}
                              style={
                                styles.editInput
                              }
                              rows={2}
                            />

                            <div
                              style={
                                styles.editActions
                              }
                            >
                              <button
                                type="button"
                                style={
                                  styles.editBtn
                                }
                                onClick={() =>
                                  saveEditGroupMessage(
                                    message._id
                                  )
                                }
                              >
                                ✓
                              </button>

                              <button
                                type="button"
                                style={
                                  styles.cancelBtn
                                }
                                onClick={
                                  cancelEditGroupMessage
                                }
                              >
                                ✕
                              </button>
                            </div>
                            {!message.deleted && (
                              <FileAttachments
                                attachments={message.attachments}
                                token={token}
                                userId={myId}
                              />
                            )}
                          </div>
                        ) : (
                          <>
                            {message.expiresAt && <p style={{ fontSize: '10px', color: isMe ? 'rgba(255,255,255,0.75)' : 'var(--text-secondary)', margin: '0 0 5px' }}>Message éphémère</p>}
                            {message.pinned && <p style={{ fontSize: '11px', color: isMe ? 'rgba(255,255,255,0.8)' : 'var(--text-secondary)', margin: '0 0 5px' }}>Épinglé</p>}
                            {message.messageType === 'poll' ? (
                              <PollMessage
                                content={content}
                                reactions={message.reactions}
                                userId={myId}
                                onVote={emoji => toggleGroupMessageReaction(message._id, emoji)}
                                disabled={message.decryptionError}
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
                            {message.messageType !== 'poll' && content && !message.decryptionError && (
                              <MessageTranslation text={content} />
                            )}
                            {!message.deleted && (
                              <FileAttachments
                                attachments={message.attachments}
                                token={token}
                                userId={myId}
                              />
                            )}
                          </>
                        )}

                        <div
                          style={{
                            display:
                              'flex',
                            justifyContent:
                              'flex-end',
                            alignItems:
                              'center',
                            gap: 4
                          }}
                        >

                          {message.edited && (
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
                            {message.createdAt
                              ? new Date(
                                  message.createdAt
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

                        </div>
                        {message.messageType !== 'poll' && (
                          <MessageReactions
                            reactions={message.reactions}
                            userId={myId}
                          />
                        )}

                      </div>

                    </div>

                  </React.Fragment>
                );
              }
            )}

        <div
          ref={bottomRef}
        />

      </div>


      {contextMenu && (
        <div
          style={{
            ...styles.contextMenu,
            left:
              contextMenu.x,
            top:
              contextMenu.y
          }}
          onClick={e =>
            e.stopPropagation()
          }
          onPointerDown={e =>
            e.stopPropagation()
          }
        >
          {contextMenu.message.messageType !== 'poll' && (
            <>
              <button
                type="button"
                style={styles.contextItem}
                onClick={() => setContextMenu(current => ({ ...current, showReactions: !current.showReactions }))}
              >
                Réagir
              </button>
              {contextMenu.showReactions && (
                <MessageReactions
                  reactions={contextMenu.message.reactions}
                  userId={myId}
                  showPicker
                  onReact={emoji => {
                    toggleGroupMessageReaction(contextMenu.message._id, emoji);
                    setContextMenu(null);
                  }}
                />
              )}
            </>
          )}
          <button
            type="button"
            style={styles.contextItem}
            onClick={() => toggleGroupMessagePin(contextMenu.message, !contextMenu.message.pinned)}
          >
            {contextMenu.message.pinned ? 'Désépingler' : 'Épingler'}
          </button>
          <button
            type="button"
            style={styles.contextItem}
            onClick={() =>
              copyMessage(contextMenu.message)
            }
          >
            Copier
          </button>

          {Array.isArray(contextMenu.message.attachments) && contextMenu.message.attachments.length > 0 && (
            <button
              type="button"
              style={styles.contextItem}
              onClick={() => downloadGroupMessageMedia(contextMenu.message)}
            >
              Télécharger
            </button>
          )}

          {isOwnGroupMessage(
            contextMenu.message
          ) ? (
            <>
              {contextMenu.message.messageType !== 'poll' && (
                <button
                  type="button"
                  style={
                    styles.contextItem
                  }
                  onClick={() =>
                    startEditGroupMessage(
                      contextMenu.message
                    )
                  }
                >
                  Modifier
                </button>
              )}

              <button
                type="button"
                style={
                  styles.contextItemDanger
                }
                onClick={() =>
                  deleteGroupMessage(
                    contextMenu.message._id
                  )
                }
              >
                Supprimer
              </button>
            </>
          ) : (
            <button
              type="button"
              style={
                styles.contextItem
              }
              onClick={() =>
                openReport(
                  contextMenu.message
                )
              }
            >
              Signaler
            </button>
          )}
        </div>
      )}

      {reportTarget && (
        <div
          style={styles.modalOverlay}
          onClick={closeReport}
        >
          <div
            style={styles.modal}
            onClick={e => e.stopPropagation()}
          >
            <h2 style={styles.modalTitle}>
              🚩 Signaler ce message
            </h2>

            <p style={styles.modalDesc}>
              Ce message, uniquement celui-ci, en clair, sera envoyé à l'équipe
              Propard pour modération. Le reste de ta conversation reste privé.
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
              onChange={e => setReportReason(e.target.value)}
              rows={3}
              maxLength={500}
              disabled={reportLoading || reportSuccess}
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
              <p style={styles.reportSuccess}>
                ✓ Signalement envoyé, merci.
              </p>
            ) : (
              <>
                <button
                  type="button"
                  style={styles.modalBtnDanger}
                  onClick={submitReport}
                  disabled={reportLoading || reportTarget.decryptionError}
                >
                  {reportLoading ? '...' : 'Envoyer le signalement'}
                </button>

                <button
                  type="button"
                  style={styles.modalBtnCancel}
                  onClick={closeReport}
                  disabled={reportLoading}
                >
                  Annuler
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {pendingAttachments.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
          {pendingAttachments.map(file => (
            <div key={file.id} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, maxWidth: '100%', padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--bg-tertiary)' }}>
              <PropardIcon name="file" size={17} />
              <span style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{file.name}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{(file.size / 1024 / 1024).toFixed(2)} Mo</span>
            </div>
          ))}
        </div>
      )}
      <div
        style={
          styles.inputBar
        }
      >
        {isMobile ? (
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button type="button" onClick={() => setShowComposerMenu(value => !value)} disabled={!key} style={styles.plusButton} aria-label="Ouvrir les options de message" title="Options de message">+</button>
            {showComposerMenu && <div style={styles.actionMenu}>
              <select aria-label="Durée avant disparition du message" value={messageExpiry} onChange={event => setMessageExpiry(Number(event.target.value))} disabled={!key || uploadingFiles || awaitingAttachmentAck} style={styles.menuSelect}>
            <option value={0}>Durée : Normal</option><option value={3600}>Durée : 1 heure</option><option value={86400}>Durée : 24 heures</option><option value={604800}>Durée : 7 jours</option>
          </select>
          <FileUploadButton onFilesSelected={handleFilesSelected} disabled={!key || awaitingAttachmentAck || messageExpiry > 0} uploading={uploadingFiles} progress={uploadProgress} />

          <button type="button" onClick={() => { setPollOpen(true); setShowComposerMenu(false); }} disabled={!key || uploadingFiles || awaitingAttachmentAck} style={styles.menuActionButton}>Sondage</button>
          <ScheduledMessageControl token={token} scope="group" conversationId={group?._id} disabled={!key || uploadingFiles || awaitingAttachmentAck} hasMessage={Boolean(input.trim())} onSchedule={scheduleMessage} />
          <EmojiPicker onSelect={emoji => { setInput(value => value + emoji); setShowComposerMenu(false); }} />
            </div>}
          </div>
        ) : (
          <>
        <select
          aria-label="Durée avant disparition du message"
          value={messageExpiry}
          onChange={event => setMessageExpiry(Number(event.target.value))}
          disabled={!key || uploadingFiles || awaitingAttachmentAck}
          style={{ maxWidth: 92, minWidth: 82, minHeight: 36, flexShrink: 0, whiteSpace: 'nowrap', padding: '8px 4px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)', fontSize: 10 }}
        >
          <option value={0}>Normal</option>
          <option value={3600}>1 heure</option>
          <option value={86400}>24 heures</option>
          <option value={604800}>7 jours</option>
        </select>
        <FileUploadButton
          onFilesSelected={handleFilesSelected}
          disabled={!key || awaitingAttachmentAck || messageExpiry > 0}
          uploading={uploadingFiles}
          progress={uploadProgress}
        />
        <VoiceMessageRecorder disabled={!key || uploadingFiles || awaitingAttachmentAck || messageExpiry > 0} onRecorded={handleFilesSelected} />


          </>
        )}
        <div
          style={
            styles.inputWrapper
          }
        >

          {mentionQuery !== null &&
            mentionSuggestions.length >
              0 && (
              <div
                style={
                  styles.mentionBox
                }
                onClick={e =>
                  e.stopPropagation()
                }
              >

                {mentionSuggestions.map(
                  member => {
                    const name =
                      member.mentionName ||
                      member.displayName ||
                      member.username ||
                      'Membre';

                    return (
                      <button
                        key={
                          member._id
                        }
                        type="button"
                        style={
                          styles.mentionItem
                        }
                        onMouseDown={e =>
                          e.preventDefault()
                        }
                        onClick={() =>
                          selectMention(
                            member
                          )
                        }
                      >

                        <div
                          style={
                            styles.mentionAvatar
                          }
                        >
                          {member.avatar ? (
                            <img
                              src={
                                member.avatar
                              }
                              alt=""
                              style={
                                styles.mentionAvatarImage
                              }
                            />
                          ) : (
                            name[0]
                              ? name[0].toUpperCase()
                              : '?'
                          )}
                        </div>

                        <div
                          style={
                            styles.mentionInfo
                          }
                        >
                          <span
                            style={
                              styles.mentionName
                            }
                          >
                            {name}
                          </span>

                          {member.username &&
                            name !==
                              member.username && (
                              <span
                                style={
                                  styles.mentionUsername
                                }
                              >
                                @{member.username}
                              </span>
                            )}
                        </div>

                      </button>
                    );
                  }
                )}

              </div>
            )}

          <input
            data-group-message-input="true"
            value={input}
            onChange={e => {
              const value =
                e.target.value;

              setInput(value);

              updateMentionState(
                value,
                e.target.selectionStart ??
                  value.length
              );
            }}
            onKeyDown={e => {
              if (
                e.key === 'Escape'
              ) {
                setMentionQuery(null);
                setMentionStart(-1);
                return;
              }

              if (
                e.key === 'Enter'
              ) {
                if (
                  mentionQuery !== null &&
                  mentionSuggestions.length >
                    0
                ) {
                  e.preventDefault();

                  selectMention(
                    mentionSuggestions[0]
                  );

                  return;
                }

                sendMessage();
              }
            }}
            onClick={e => {
              updateMentionState(
                e.target.value,
                e.target.selectionStart ??
                  e.target.value.length
              );
            }}
            onKeyUp={e => {
              updateMentionState(
                e.target.value,
                e.target.selectionStart ??
                  e.target.value.length
              );
            }}
            placeholder="Écrire un message..."
            style={
              styles.input
            }
            disabled={!key || uploadingFiles || awaitingAttachmentAck}
          />

        </div>

        {isMobile && <VoiceMessageRecorder disabled={!key || uploadingFiles || awaitingAttachmentAck || messageExpiry > 0} onRecorded={handleFilesSelected} />}

        {!isMobile && <>
        <button type="button" onClick={() => setPollOpen(true)} disabled={!key || uploadingFiles || awaitingAttachmentAck} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '7px 9px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: 11 }}>Sondage</button>
        <ScheduledMessageControl token={token} scope="group" conversationId={group?._id} disabled={!key || uploadingFiles || awaitingAttachmentAck} hasMessage={Boolean(input.trim())} onSchedule={scheduleMessage} />
        <EmojiPicker onSelect={emoji => setInput(value => value + emoji)} />
        </>}
        <button
          onClick={sendMessage}
          style={
            styles.btn
          }
          disabled={
            !key ||
            (!input.trim() && pendingAttachments.length === 0) ||
            uploadingFiles ||
            awaitingAttachmentAck
          }
        >
          ➤
        </button>

      </div>

      {pollOpen && <PollComposer onClose={() => setPollOpen(false)} onCreate={createPoll} />}

      {groupCall && (
        <GroupVoiceCall
          group={group}
          userId={myId}
          token={token}
          friendNicknames={friendNicknames}
          incomingCall={groupCall.incoming}
          callId={groupCall.callId}
          videoCall={groupCall.video}
          hideIp={hideIp}
          onClose={() => setGroupCall(null)}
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
    background:
      'var(--bg-secondary)',
    borderBottom:
      '1px solid var(--border)',
    flexShrink: 0
  },

  headerAvatar: {
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    background:
      'var(--accent-glow)',
    border:
      '1px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '16px',
    fontWeight: '700',
    color:
      'var(--accent)',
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
    color:
      'var(--text-primary)',
    margin: 0
  },

  headerIp: {
    fontSize: '11px',
    color:
      'var(--text-muted)',
    fontFamily:
      'var(--font-mono)',
    margin: 0
  },

  callBtn: {
    background:
      'var(--bg-tertiary)',
    border:
      '1px solid var(--border)',
    borderRadius: '8px',
    padding: '5px 7px',
    minWidth: '34px',
    minHeight: '34px',
    fontSize: '15px',
    cursor: 'pointer',
    flexShrink: 0
  },

  leaveBtn: {
    background:
      'var(--bg-tertiary)',
    border:
      '1px solid var(--border)',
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
    background:
      'var(--border)'
  },

  dateText: {
    fontSize: '11px',
    color:
      'var(--text-muted)',
    whiteSpace: 'nowrap',
    padding: '0 4px'
  },

  infoText: {
    textAlign: 'center',
    color:
      'var(--text-muted)',
    fontSize: '13px',
    padding: '20px 0'
  },

  bubble: {
    maxWidth: '65%',
    padding: '10px 14px',
    borderRadius: '12px',
    cursor: 'default',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
    touchAction: 'none'
  },

  senderName: {
    fontSize: '11px',
    fontWeight: '700',
    color:
      'var(--accent)',
    margin:
      '0 0 4px'
  },

  text: {
    color: '#fff',
    fontSize: '14px',
    lineHeight: '1.4',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    margin: 0
  },

  editedLabel: {
    fontSize: '10px',
    color:
      'rgba(255,255,255,0.4)',
    fontStyle: 'italic',
    margin: 0
  },

  msgTime: {
    fontSize: '10px',
    color:
      'rgba(255,255,255,0.4)',
    marginTop: '4px',
    marginBottom: 0
  },


  editContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '7px',
    minWidth: '190px'
  },

  editInput: {
    width: '100%',
    boxSizing: 'border-box',
    minHeight: '58px',
    resize: 'vertical',
    padding: '8px',
    borderRadius: '8px',
    border:
      '1px solid var(--border)',
    background:
      'var(--bg-secondary)',
    color:
      'var(--text-primary)',
    outline: 'none',
    fontSize: '14px',
    fontFamily:
      'inherit'
  },

  editActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '6px'
  },

  editBtn: {
    border: 0,
    borderRadius: '7px',
    padding: '5px 9px',
    background:
      'var(--accent)',
    color: '#fff',
    cursor: 'pointer',
    fontWeight: '700'
  },

  cancelBtn: {
    border:
      '1px solid var(--border)',
    borderRadius: '7px',
    padding: '5px 9px',
    background:
      'var(--bg-tertiary)',
    color:
      'var(--text-primary)',
    cursor: 'pointer'
  },

  contextMenu: {
    position: 'fixed',
    width: '160px',
    background:
      'var(--bg-secondary)',
    border:
      '1px solid var(--border)',
    borderRadius: '10px',
    boxShadow:
      'var(--shadow)',
    padding: '5px',
    zIndex: 1000
  },

  contextItem: {
    width: '100%',
    border: 0,
    background:
      'transparent',
    color:
      'var(--text-primary)',
    borderRadius: '7px',
    padding: '9px 10px',
    textAlign: 'left',
    cursor: 'pointer',
    fontSize: '13px'
  },

  contextItemDanger: {
    width: '100%',
    border: 0,
    background:
      'transparent',
    color:
      'var(--danger)',
    borderRadius: '7px',
    padding: '9px 10px',
    textAlign: 'left',
    cursor: 'pointer',
    fontSize: '13px'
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

  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '8px',
    marginTop: '12px'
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
  },

  reportSuccess: {
    color: 'var(--success)',
    fontSize: '13px',
    textAlign: 'center',
    fontWeight: '600'
  },

  spamAlert: {
    textAlign: 'center',
    padding: '8px',
    color:
      'var(--danger)',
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
    background:
      'var(--bg-secondary)',
    flexShrink: 0
  },

  inputWrapper: {
    flex: 1,
    position: 'relative',
    minWidth: 0
  },

  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '12px',
    borderRadius: '8px',
    border:
      '1px solid var(--border)',
    background:
      'var(--bg-tertiary)',
    color:
      'var(--text-primary)',
    fontSize: '16px',
    outline: 'none'
  },

  btn: {
    padding: '10px 14px',
    background:
      'var(--accent)',
    color: '#fff',
    borderRadius: '8px',
    fontSize: '16px',
    border: 0,
    cursor: 'pointer'
  },

  mentionBox: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom:
      'calc(100% + 8px)',
    background:
      'var(--bg-secondary)',
    border:
      '1px solid var(--border)',
    borderRadius: '10px',
    padding: '5px',
    boxShadow:
      'var(--shadow)',
    zIndex: 100,
    maxHeight: '240px',
    overflowY: 'auto'
  },

  mentionItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '9px',
    width: '100%',
    border: 0,
    background:
      'transparent',
    color:
      'var(--text-primary)',
    borderRadius: '7px',
    padding: '7px',
    textAlign: 'left',
    cursor: 'pointer'
  },

  mentionAvatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    background:
      'var(--accent-glow)',
    color:
      'var(--accent)',
    display: 'grid',
    placeItems: 'center',
    fontWeight: '700',
    flexShrink: 0,
    overflow: 'hidden'
  },

  mentionAvatarImage: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },

  mentionInfo: {
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '1px'
  },

  mentionName: {
    fontSize: '13px',
    fontWeight: '600',
    whiteSpace: 'nowrap',
    overflow: 'visible'
  },

  mentionUsername: {
    fontSize: '11px',
    color:
      'var(--text-muted)',
    whiteSpace: 'nowrap'
  }
};