import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import AppPage from './AppPage';

function readIncomingDraft() {
  try {
    sessionStorage.removeItem('propard_chatgpt_pending_draft');
  } catch {}

  const fragment = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const params = new URLSearchParams(fragment);
  const recipient = params.get('recipient');
  const message = params.get('message');
  const nonce = params.get('nonce');

  window.history.replaceState({}, '', window.location.pathname + window.location.search);

  if (recipient && message && nonce) {
    if (recipient.trim().length > 32 || message.length > 2000 || !/^[a-f0-9-]{16,64}$/i.test(nonce)) return null;
    try {
      if (localStorage.getItem(`propard_chatgpt_sent_${nonce}`) === 'sent') return null;
    } catch {}
    return { recipient: recipient.trim(), message, nonce };
  }

  return null;
}

export default function ChatGPTComposePage() {
  const { user, token, loading } = useAuth();
  const [draft] = useState(readIncomingDraft);
  const draftIsValid = Boolean(
    draft &&
    typeof draft.recipient === 'string' &&
    draft.recipient.trim() &&
    typeof draft.message === 'string' &&
    draft.message.length <= 2000 &&
    draft.message.trim() &&
    typeof draft.nonce === 'string' &&
    /^[a-f0-9-]{16,64}$/i.test(draft.nonce)
  );
  const [friendId, setFriendId] = useState(null);
  const [error, setError] = useState(
    draftIsValid ? '' : 'Le brouillon de message est invalide ou expiré.'
  );
  const [resolving, setResolving] = useState(draftIsValid);

  useEffect(() => {
    if (loading || !draftIsValid) return;

    if (!user || !token) {
      window.location.replace('/login?returnTo=%2Fchatgpt%2Fcompose');
      return;
    }

    let cancelled = false;
    api.get('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' }
    }).then(response => {
      if (cancelled) return;
      const friends = Array.isArray(response.data?.friends) ? response.data.friends : [];
      const match = friends.find(entry =>
        String(entry.userId?.username || '').toLowerCase() === draft.recipient.toLowerCase()
      );

      if (!match?.userId?._id) {
        setError(`@${draft.recipient} n'est pas dans ta liste d'amis Propard.`);
        setResolving(false);
        return;
      }

      setFriendId(String(match.userId._id));
      setResolving(false);
    }).catch(() => {
      if (cancelled) return;
      setError('Impossible de vérifier le destinataire sur Propard.');
      setResolving(false);
    });

    return () => { cancelled = true; };
  }, [draft, draftIsValid, loading, user, token]);

  const handleSent = () => {
    window.history.replaceState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (error) {
    return <div style={styles.page}><div style={styles.card}><h2>Envoi impossible</h2><p>{error}</p><a href="/">Retour à Propard</a></div></div>;
  }

  if (resolving || !friendId) {
    return <div style={styles.page}><div style={styles.card}><p>{loading ? 'Vérification de ta session...' : 'Préparation du message sécurisé...'}</p></div></div>;
  }

  return <AppPage initialFriendId={friendId} initialDraft={draft} onInitialDraftSent={handleSent} />;
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    padding: 24,
    background: 'var(--bg-primary)',
    color: 'var(--text-primary)'
  },
  card: {
    width: 'min(100%, 440px)',
    padding: 24,
    border: '1px solid var(--border)',
    borderRadius: 16,
    background: 'var(--bg-secondary)',
    textAlign: 'center'
  }
};
