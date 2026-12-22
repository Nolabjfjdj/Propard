import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../utils/api';
import socket from '../socket';
import PropardIcon from './PropardIcon';

export default function FriendList({
  token,
  userId,
  selectedFriend,
  selectedGroup,
  onSelectFriend,
  onSelectGroup,
  onCreateGroup,
  onOpenProfile,
  hideFriendIps,
  setHideFriendIps,
  dragOverFriendId,
  refreshKey
}) {
  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [requestUsers, setRequestUsers] = useState({});
  const [unread, setUnread] = useState({});
  const [groups, setGroups] = useState([]);
  const [folderData, setFolderData] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('propard_conversation_folders_' + (userId || 'local')) || '{}');
      return {
        names: Array.isArray(saved.names) ? saved.names.filter(name => typeof name === 'string').slice(0, 30) : [],
        assignments: saved.assignments && typeof saved.assignments === 'object' ? saved.assignments : {}
      };
    } catch {
      return { names: [], assignments: {} };
    }
  });
  const [activeFolder, setActiveFolder] = useState('all');
  const [editingFolderKey, setEditingFolderKey] = useState(null);
  const folderEditedRef = useRef(false);
  const folderDataRef = useRef(folderData);

  useEffect(() => {
    folderDataRef.current = folderData;
  }, [folderData]);

  const saveFolderData = next => {
    folderEditedRef.current = true;
    setFolderData(next);
    try {
      localStorage.setItem('propard_conversation_folders_' + (userId || 'local'), JSON.stringify(next));
    } catch (error) {
      console.warn('Impossible de sauvegarder les dossiers de conversations:', error);
    }
    if (token && userId) {
      api.put('/api/conversation-folders', next, {
        headers: { Authorization: 'Bearer ' + token }
      }).catch(error => {
        console.warn('Synchronisation des dossiers impossible:', error.response?.data?.error || error.message);
      });
    }
  };

  useEffect(() => {
    if (!token || !userId) return undefined;
    let cancelled = false;
    folderEditedRef.current = false;
    api.get('/api/conversation-folders', {
      headers: { Authorization: 'Bearer ' + token }
    }).then(response => {
      if (cancelled || folderEditedRef.current) return;
      const remote = response.data?.folders;
      if (remote && Array.isArray(remote.names) && remote.assignments && typeof remote.assignments === 'object') {
        const synced = {
          names: remote.names.filter(name => typeof name === 'string').slice(0, 30),
          assignments: remote.assignments
        };
        setFolderData(synced);
        try {
          localStorage.setItem('propard_conversation_folders_' + userId, JSON.stringify(synced));
        } catch (error) {
          console.warn('Cache locale des dossiers indisponible:', error);
        }
      } else {
        api.put('/api/conversation-folders', folderDataRef.current, {
          headers: { Authorization: 'Bearer ' + token }
        }).catch(error => {
          console.warn('Migration des dossiers locaux impossible:', error.response?.data?.error || error.message);
        });
      }
    }).catch(error => {
      console.warn('Chargement des dossiers synchronisés impossible:', error.response?.data?.error || error.message);
    });
    return () => {
      cancelled = true;
    };
  }, [token, userId]);

  const createFolder = () => {
    if (folderData.names.length >= 30) {
      window.alert('La limite de 30 dossiers est atteinte.');
      return;
    }
    const name = window.prompt('Nom du dossier (24 caractères maximum) :');
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 24) : '';
    if (!cleanName) return;
    const existing = folderData.names.find(item => item.toLowerCase() === cleanName.toLowerCase());
    if (existing) {
      setActiveFolder(existing);
      return;
    }
    const next = { ...folderData, names: [...folderData.names, cleanName].slice(0, 30) };
    saveFolderData(next);
    setActiveFolder(cleanName);
  };

  const assignFolder = (key, folder) => {
    const assignments = { ...folderData.assignments };
    if (folder) assignments[key] = folder;
    else delete assignments[key];
    saveFolderData({ ...folderData, assignments });
  };

  const deleteActiveFolder = () => {
    if (!activeFolder || activeFolder === 'all') return;
    if (!window.confirm('Supprimer le dossier « ' + activeFolder + ' » ? Les conversations seront replacées sans dossier.')) return;
    const assignments = { ...folderData.assignments };
    for (const key of Object.keys(assignments)) {
      if (assignments[key] === activeFolder) delete assignments[key];
    }
    saveFolderData({
      names: folderData.names.filter(name => name !== activeFolder),
      assignments
    });
    setActiveFolder('all');
  };

  const isInActiveFolder = key => activeFolder === 'all' || (folderData.assignments[key] || '') === activeFolder;
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [requestActionError, setRequestActionError] = useState('');
  const captchaRef = useRef(null);
  const captchaWidgetRef = useRef(null);

  const notificationAudioRef = useRef(null);

  useEffect(() => {
    const audio = new Audio('/notification.wav');
    audio.preload = 'auto';

    notificationAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.currentTime = 0;
      notificationAudioRef.current = null;
    };
  }, []);

  const playNotificationSound = useCallback(() => {
    const audio = notificationAudioRef.current;

    if (!audio) return;

    audio.currentTime = 0;

    const playPromise = audio.play();

    if (playPromise !== undefined) {
      playPromise.catch(err => {
        console.warn(
          'Lecture du son de notification impossible:',
          err
        );
      });
    }
  }, []);

  const fetchGroups = useCallback(async () => {
    try {
      const res = await api.get(
        '/api/groups',
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setGroups(res.data || []);
    } catch (err) {
      console.error(
        'Erreur récupération groupes:',
        err
      );
    }
  }, [token]);

  const fetchUnread = useCallback(async () => {
    try {
      const res = await api.get(
        '/api/friends/unread',
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      setUnread(res.data || {});
    } catch (err) {
      console.error(
        'Erreur récupération messages non lus:',
        err
      );
    }
  }, [token]);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get(
        '/api/auth/me',
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const friendsList = res.data.friends || [];
      const requestsList = res.data.friendRequests || [];

      setFriends(friendsList);

      const validRequests = [];
      const usersMap = {};

      for (const req of requestsList) {
        try {
          const userRes = await api.get(
            `/api/auth/user/${req.from}`,
            {
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );

          usersMap[req.from] = userRes.data;
          validRequests.push(req);
        } catch (error) {
          console.warn('Demande d’ami ignorée car son profil est indisponible:', error.message);
        }
      }

      setRequests(validRequests);
      setRequestUsers(usersMap);
    } catch (err) {
      console.error(
        'Erreur récupération données amis:',
        err
      );
    }
  }, [token]);

  useEffect(() => {
    if (!captchaRequired) return;
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!siteKey) {
      window.setTimeout(() => setRequestActionError('La protection anti-bot n’est pas configurée.'), 0);
      return;
    }
    const renderCaptcha = () => {
      if (!captchaRef.current || !window.turnstile || captchaWidgetRef.current !== null) return;
      captchaWidgetRef.current = window.turnstile.render(captchaRef.current, {
        sitekey: siteKey,
        callback: value => setCaptchaToken(value),
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => {
          setCaptchaToken('');
          setRequestActionError('La vérification anti-bot a échoué. Réessaie.');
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

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      fetchData();
      fetchUnread();
      fetchGroups();
    }, 0);

    const interval = setInterval(() => {
      fetchData();
      fetchUnread();
      fetchGroups();
    }, 5000);

    return () => {
      window.clearTimeout(initialLoad);
      clearInterval(interval);
    };
  }, [fetchData, fetchUnread, fetchGroups, refreshKey]);

  useEffect(() => {
    const handleFriendRequest = () => {
      fetchData();
      playNotificationSound();
    };

    socket.on('friendRequestReceived', handleFriendRequest);

    return () => {
      socket.off('friendRequestReceived', handleFriendRequest);
    };
  }, [fetchData, playNotificationSound]);

  useEffect(() => {
    const handleNew = async (msg) => {
      const senderId = (
        msg.sender?._id ||
        msg.sender
      )?.toString();

      if (!senderId || senderId === userId?.toString()) return;

      const selectedId =
        selectedFriend?._id?.toString();

      if (selectedId === senderId) {
        setUnread(prev => ({
          ...prev,
          [senderId]: 0
        }));

        try {
          await api.patch(
            `/api/friends/messages/read/${senderId}`,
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

        return;
      }

      setUnread(prev => ({
        ...prev,
        [senderId]: (prev[senderId] || 0) + 1
      }));

      playNotificationSound();
    };

    socket.on('newMessage', handleNew);

    return () => {
      socket.off('newMessage', handleNew);
    };
  }, [selectedFriend, token, userId, playNotificationSound]);

  useEffect(() => {
    const refreshGroups = () => {
      fetchGroups();
    };

    socket.on('newGroupMessage', refreshGroups);
    socket.on('groupUpdated', refreshGroups);
    socket.on('groupDeleted', refreshGroups);
    socket.on('groupCreated', refreshGroups);

    return () => {
      socket.off('newGroupMessage', refreshGroups);
      socket.off('groupUpdated', refreshGroups);
      socket.off('groupDeleted', refreshGroups);
      socket.off('groupCreated', refreshGroups);
    };
  }, [fetchGroups]);

  const acceptRequest = async (fromUserId) => {
    if (captchaRequired && !captchaToken) {
      setRequestActionError('Valide le CAPTCHA avant de continuer.');
      return;
    }
    setRequestActionError('');
    try {
      await api.post(
        '/api/friends/accept',
        { fromUserId, ...(captchaToken ? { captchaToken } : {}) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCaptchaRequired(false);
      setCaptchaToken('');
      await fetchData();
    } catch (err) {
      if (err.response?.data?.captchaRequired) {
        setCaptchaRequired(true);
        setCaptchaToken('');
        if (captchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(captchaWidgetRef.current);
      }
      setRequestActionError(err.response?.data?.error || 'Impossible de traiter la demande.');
      console.error('Erreur acceptation demande:', err);
    }
  };

  const declineRequest = async (fromUserId) => {
    if (captchaRequired && !captchaToken) {
      setRequestActionError('Valide le CAPTCHA avant de continuer.');
      return;
    }
    setRequestActionError('');
    try {
      await api.post(
        '/api/friends/decline',
        { fromUserId, ...(captchaToken ? { captchaToken } : {}) },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCaptchaRequired(false);
      setCaptchaToken('');
      await fetchData();
    } catch (err) {
      if (err.response?.data?.captchaRequired) {
        setCaptchaRequired(true);
        setCaptchaToken('');
        if (captchaWidgetRef.current !== null && window.turnstile) window.turnstile.reset(captchaWidgetRef.current);
      }
      setRequestActionError(err.response?.data?.error || 'Impossible de traiter la demande.');
      console.error('Erreur refus demande:', err);
    }
  };

  const handleSelect = async (friend) => {
    const friendId = friend?._id?.toString();

    if (!friendId) return;

    setUnread(prev => ({
      ...prev,
      [friendId]: 0
    }));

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
        'Erreur marquage messages comme lus:',
        err
      );
    }

    const friendship = friends.find(
      f => f.userId?._id?.toString() === friendId
    );

    window.history.pushState(
      {},
      '',
      `/chat/${friendId}`
    );

    onSelectFriend({
      ...friend,
      nickname: friendship?.nickname || null
    });
  };

  const handleOpenProfile = (e, friend) => {
    e.stopPropagation();

    const friendId = friend?._id?.toString();

    if (!friendId || !onOpenProfile) return;

    onOpenProfile(friendId);
  };

  return (
    <div style={styles.container}>
      {requests.length > 0 && (
        <div>
          <p style={styles.sectionTitle}>
            Demandes ({requests.length})
          </p>

          {requests.map(req => (
            <div
              key={req.from}
              style={styles.requestItem}
            >
              <div
                style={styles.requestUser}
                onClick={(e) =>
                  handleOpenProfile(
                    e,
                    requestUsers[req.from]
                  )
                }
              >
                <div style={styles.requestAvatar}>
                  {requestUsers[req.from]?.avatar ? (
                    <img
                      src={requestUsers[req.from].avatar}
                      alt=""
                      style={styles.avatarImg}
                    />
                  ) : (
                    (
                      requestUsers[req.from]?.displayName ||
                      requestUsers[req.from]?.username ||
                      '?'
                    )[0].toUpperCase()
                  )}
                </div>

                <p style={styles.requestName}>
                  {requestUsers[req.from]?.displayName ||
                    requestUsers[req.from]?.username ||
                    '...'}
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '4px'
                }}
              >
                <button
                  style={styles.acceptBtn}
                  onClick={() =>
                    acceptRequest(req.from)
                  }
                >
                  ✓
                </button>

                <button
                  style={styles.declineBtn}
                  onClick={() =>
                    declineRequest(req.from)
                  }
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {captchaRequired && (
        <div style={{ padding: '8px 12px' }}>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            Vérification anti-bot requise pour continuer.
          </p>
          <div ref={captchaRef} />
        </div>
      )}
      {requestActionError && (
        <p style={{ padding: '0 12px', fontSize: '12px', color: 'var(--danger)' }}>
          {requestActionError}
        </p>
      )}

      <div style={{ display: 'flex', gap: 6, padding: '6px 4px', alignItems: 'center' }}>
        <select
          aria-label="Filtrer les conversations par dossier"
          value={activeFolder}
          onChange={event => setActiveFolder(event.target.value)}
          style={{ flex: 1, minWidth: 0, padding: '7px 8px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontSize: 12 }}
        >
          <option value="all">Toutes les conversations</option>
          <option value="">Sans dossier</option>
          {folderData.names.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        {activeFolder !== 'all' && activeFolder !== '' && (
          <button type="button" onClick={deleteActiveFolder} style={{ ...styles.hideIpBtn, whiteSpace: 'nowrap', color: 'var(--danger)' }} title="Supprimer ce dossier">Supprimer</button>
        )}
        <button type="button" onClick={createFolder} style={{ ...styles.hideIpBtn, whiteSpace: 'nowrap', color: 'var(--accent)' }} title="Créer un dossier">+ Dossier</button>
      </div>

      <div style={styles.sectionHeader}>
        <p style={styles.sectionTitle}>
          Groupes — {groups.length}
        </p>

        <button
          style={styles.hideIpBtn}
          onClick={() => onCreateGroup?.()}
          title="Créer un groupe"
          aria-label="Créer un groupe"
        >
          +
        </button>
      </div>

      {groups.length === 0 ? (
        <p style={styles.empty}>
          Crée ton premier groupe !
        </p>
      ) : (
        groups.filter(group => isInActiveFolder('group:' + group?._id?.toString())).map(group => {
          const groupId = group?._id?.toString();
          const unreadCount = group?.unreadCount || 0;

          const isDropTarget = dragOverFriendId === `group:${groupId}`;

          return (
            <div
              key={groupId}
              data-group-drop-zone="true"
              data-group-id={groupId}
              style={{
                ...styles.friendItem,
                background: isDropTarget
                  ? 'var(--accent-glow)'
                  : selectedGroup?._id?.toString() === groupId
                    ? 'var(--bg-hover)'
                    : 'transparent',
                boxShadow: isDropTarget ? '0 0 0 2px var(--accent)' : 'none',
                transform: isDropTarget ? 'scale(1.03)' : 'scale(1)'
              }}
              onClick={() => {
                setGroups(prev =>
                  prev.map(item =>
                    item._id?.toString() === groupId
                      ? { ...item, unreadCount: 0 }
                      : item
                  )
                );
                onSelectGroup?.(group);
              }}
            >
              <div style={styles.avatar}>
                {group?.avatar ? (
                  <img
                    src={group.avatar}
                    alt=""
                    style={styles.avatarImg}
                  />
                ) : (
                  (group?.name || 'G')[0].toUpperCase()
                )}
              </div>

              <div style={styles.friendInfo}>
                <div style={styles.friendName}>
                  <span style={styles.conversationName}>{group?.name || 'Groupe'}</span>
                  {folderData.assignments['group:' + groupId] && (
                    <span style={styles.folderLabel}>{folderData.assignments['group:' + groupId]}</span>
                  )}
                </div>

                <p style={styles.friendIp}>
                  {group?.members?.length || 0} membre(s)
                </p>
              </div>

              <div style={styles.folderControl} onClick={event => event.stopPropagation()}>
                {editingFolderKey === 'group:' + groupId ? (
                  <select
                    aria-label={'Dossier du groupe ' + (group?.name || '')}
                    autoFocus
                    value={folderData.assignments['group:' + groupId] || ''}
                    onChange={event => {
                      assignFolder('group:' + groupId, event.target.value);
                      setEditingFolderKey(null);
                    }}
                    onBlur={() => setEditingFolderKey(null)}
                    style={styles.folderSelect}
                  >
                    <option value="">Sans dossier</option>
                    {folderData.names.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                ) : (
                  <>
                    <button
                      type="button"
                      style={styles.editFolderBtn}
                      onClick={() => setEditingFolderKey('group:' + groupId)}
                      title="Modifier le dossier"
                      aria-label={'Modifier le dossier du groupe ' + (group?.name || '')}
                    >
                      <PropardIcon name="pencil" size={16} />
                    </button>
                  </>
                )}
              </div>

              {unreadCount > 0 && (
                <div style={styles.badge}>
                  <span style={styles.badgeIcon}>
                    <PropardIcon name="message" size={15} />
                  </span>
                  <span style={styles.badgeCount}>
                    {unreadCount}
                  </span>
                </div>
              )}
            </div>
          );
        })
      )}

      <div style={styles.sectionHeader}>
        <p style={styles.sectionTitle}>
          Amis — {friends.filter(friend => friend.userId).length}
        </p>

        <button
          style={styles.hideIpBtn}
          onClick={() =>
            setHideFriendIps(!hideFriendIps)
          }
        >
          {hideFriendIps ? <PropardIcon name="eye" /> : <PropardIcon name="eyeOff" />}
        </button>
      </div>

      {friends.length === 0 && (
        <p style={styles.empty}>
          Ajoute ton premier ami !
        </p>
      )}

      {friends
        .filter(friend => friend.userId && isInActiveFolder('friend:' + friend.userId?._id?.toString()))
        .map(friend => {
          const friendUser = friend.userId;
          const friendId = friendUser?._id?.toString();

          const unreadCount =
            unread[friendId] || 0;

          const isDropTarget =
            !!dragOverFriendId &&
            dragOverFriendId.toString() === friendId;

          return (
            <div
              key={friendId}
              data-friend-drop-zone="true"
              data-friend-id={friendId}
              style={{
                ...styles.friendItem,
                background: isDropTarget
                  ? 'var(--accent-glow)'
                  : selectedFriend?._id?.toString() === friendId
                    ? 'var(--bg-hover)'
                    : 'transparent',
                boxShadow: isDropTarget
                  ? '0 0 0 2px var(--accent)'
                  : 'none',
                transform: isDropTarget
                  ? 'scale(1.03)'
                  : 'scale(1)'
              }}
              onClick={() =>
                handleSelect(friendUser)
              }
            >
              <div
                style={styles.avatarButton}
                onClick={(e) =>
                  handleOpenProfile(e, friendUser)
                }
                title="Voir le profil"
              >
                <div style={styles.avatar}>
                  {friendUser?.avatar ? (
                    <img
                      src={friendUser.avatar}
                      alt=""
                      style={styles.avatarImg}
                    />
                  ) : (
                    (
                      friendUser?.displayName ||
                      friendUser?.username ||
                      '?'
                    )[0].toUpperCase()
                  )}
                </div>
              </div>

              <div
                style={styles.friendInfo}
                onClick={(e) =>
                  handleOpenProfile(e, friendUser)
                }
                title="Voir le profil"
              >
                <div style={styles.friendName}>
                  <span style={styles.conversationName}>
                    {friend.nickname ||
                      friendUser?.displayName ||
                      friendUser?.username}
                  </span>
                  {folderData.assignments['friend:' + friendId] && (
                    <span style={styles.folderLabel}>{folderData.assignments['friend:' + friendId]}</span>
                  )}
                </div>

                <p style={styles.friendIp}>
                  {hideFriendIps
                    ? '███.███.███.███'
                    : friendUser?.ipAlias}
                </p>
              </div>

              <div style={styles.folderControl} onClick={event => event.stopPropagation()}>
                {editingFolderKey === 'friend:' + friendId ? (
                  <select
                    aria-label={'Dossier de ' + (friend.nickname || friendUser?.username || 'cet ami')}
                    autoFocus
                    value={folderData.assignments['friend:' + friendId] || ''}
                    onChange={event => {
                      assignFolder('friend:' + friendId, event.target.value);
                      setEditingFolderKey(null);
                    }}
                    onBlur={() => setEditingFolderKey(null)}
                    style={styles.folderSelect}
                  >
                    <option value="">Sans dossier</option>
                    {folderData.names.map(name => <option key={name} value={name}>{name}</option>)}
                  </select>
                ) : (
                  <>
                    <button
                      type="button"
                      style={styles.editFolderBtn}
                      onClick={() => setEditingFolderKey('friend:' + friendId)}
                      title="Modifier le dossier"
                      aria-label={'Modifier le dossier de ' + (friend.nickname || friendUser?.username || 'cet ami')}
                    >
                      <PropardIcon name="pencil" size={16} />
                    </button>
                  </>
                )}
              </div>

              {isDropTarget ? (
                <div style={styles.dropHint}>
                  <PropardIcon name="message" size={16} />
                </div>
              ) : unreadCount > 0 ? (
                <div style={styles.badge}>
                  <span style={styles.badgeIcon}>
                    <PropardIcon name="message" size={15} />
                  </span>

                  <span style={styles.badgeCount}>
                    {unreadCount}
                  </span>
                </div>
              ) : (
                <div
                  style={{
                    ...styles.dot,
                    background:
                      friendUser?.isOnline
                        ? 'var(--success)'
                        : 'var(--text-muted)'
                  }}
                />
              )}
            </div>
          );
        })}
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    flex: 1
  },

  sectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },

  folderControl: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
    flexShrink: 0
  },

  folderLabel: {
    display: 'inline-block',
    flex: '0 0 auto',
    maxWidth: '88px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: '10px',
    color: 'var(--text-muted)'
  },

  editFolderBtn: {
    background: 'transparent',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontSize: '13px',
    lineHeight: 1,
    padding: '5px',
    flexShrink: 0
  },

  folderSelect: {
    maxWidth: 92,
    minWidth: 0,
    padding: '5px 4px',
    border: '1px solid var(--border)',
    borderRadius: 6,
    background: 'var(--bg-tertiary)',
    color: 'var(--text-secondary)',
    fontSize: 10,
    cursor: 'pointer'
  },

  sectionTitle: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    marginBottom: '6px',
    padding: '0 4px'
  },

  requestItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px',
    background: 'var(--bg-tertiary)',
    borderRadius: '8px',
    marginBottom: '4px',
    gap: '8px'
  },

  requestUser: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    minWidth: 0,
    flex: 1,
    cursor: 'pointer'
  },

  requestAvatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '1px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '13px',
    fontWeight: '700',
    color: 'var(--accent)',
    overflow: 'hidden',
    flexShrink: 0
  },

  requestName: {
    fontSize: '13px',
    fontWeight: '600',
    color: 'var(--text-primary)',
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },

  acceptBtn: {
    background: 'var(--success)',
    color: '#fff',
    borderRadius: '6px',
    padding: '3px 8px',
    fontSize: '14px'
  },

  declineBtn: {
    background: 'var(--danger)',
    color: '#fff',
    borderRadius: '6px',
    padding: '3px 8px',
    fontSize: '14px'
  },

  friendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '8px',
    borderRadius: '8px',
    cursor: 'pointer',
    transition:
      'background 0.15s, transform 0.15s, box-shadow 0.15s'
  },

  avatarButton: {
    flexShrink: 0,
    cursor: 'pointer'
  },

  avatar: {
    width: '36px',
    height: '36px',
    borderRadius: '50%',
    background: 'var(--accent-glow)',
    border: '1px solid var(--accent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '14px',
    fontWeight: '700',
    color: 'var(--accent)',
    flexShrink: 0,
    overflow: 'hidden'
  },

  avatarImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },

  friendInfo: {
    flex: 1,
    minWidth: 0,
    cursor: 'pointer'
  },

  friendName: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    minWidth: 0,
    fontSize: '14px',
    fontWeight: '500',
    color: 'var(--text-primary)'
  },

  conversationName: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    flex: '0 1 auto'
  },

  friendIp: {
    fontSize: '11px',
    color: 'var(--text-muted)',
    fontFamily: 'var(--font-mono)'
  },

  dot: {
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    flexShrink: 0
  },

  badge: {
    display: 'flex',
    alignItems: 'center',
    gap: '3px',
    background: '#1a3a1a',
    border: '1px solid var(--success)',
    borderRadius: '12px',
    padding: '2px 7px',
    flexShrink: 0
  },

  badgeIcon: {
    fontSize: '11px'
  },

  badgeCount: {
    fontSize: '11px',
    fontWeight: '700',
    color: 'var(--success)'
  },

  dropHint: {
    fontSize: '16px',
    flexShrink: 0
  },

  hideIpBtn: {
    background: 'transparent',
    border: 'none',
    fontSize: '14px',
    cursor: 'pointer',
    padding: '2px 4px',
    marginBottom: '6px'
  },

  empty: {
    fontSize: '13px',
    color: 'var(--text-muted)',
    padding: '4px'
  }
};
