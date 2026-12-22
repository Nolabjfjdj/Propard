import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const scopeLabels = {
  'profile.read': {
    title: 'Lire ton profil',
    description: 'Voir ton nom d’utilisateur et les informations publiques de ton profil.'
  },
  'friends.read': {
    title: 'Voir ta liste d’amis',
    description: 'Consulter les noms et pseudonymes de tes amis.'
  },
  'friend_requests.read': {
    title: 'Voir tes demandes d’ami',
    description: 'Consulter les demandes d’amitié entrantes en attente.'
  },
  'groups.read': {
    title: 'Voir tes groupes',
    description: 'Consulter les noms de tes groupes et ton rôle dans chacun.'
  },
  'knowledge.read': {
    title: 'Consulter la documentation Propard',
    description: 'Lire des extraits du code source public et des informations documentées sur Propard.'
  },
  offline_access: {
    title: 'Maintenir la connexion',
    description: 'Permet de renouveler l’autorisation sans redemander ta connexion. Ne donne pas accès à des données supplémentaires.'
  }
};

function getRedirectHost(uri) {
  try {
    return new URL(uri).host;
  } catch {
    return 'domaine inconnu';
  }
}

export default function OAuthConsentPage() {
  const { token } = useAuth();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const requestId = new URLSearchParams(window.location.search).get('request_id');

  useEffect(() => {
    let active = true;

    const loadRequest = async () => {
      if (!requestId || !token) {
        setError('Cette demande de connexion est invalide ou expirée.');
        setLoading(false);
        return;
      }

      try {
        const response = await api.get(
          `/oauth/authorize/request/${encodeURIComponent(requestId)}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );

        if (active) setRequest(response.data);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.error === 'request_expired'
              ? 'Cette demande a expiré. Relance la connexion depuis ChatGPT.'
              : 'Impossible de vérifier cette demande de connexion.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadRequest();

    return () => {
      active = false;
    };
  }, [requestId, token]);

  const decide = async approved => {
    if (!requestId || !token || submitting) return;

    setSubmitting(true);
    setError('');

    try {
      const endpoint = approved
        ? '/oauth/authorize/approve'
        : '/oauth/authorize/deny';

      const response = await api.post(
        endpoint,
        { request_id: requestId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const destination = new URL(response.data.redirect_url);
      if (destination.protocol !== 'https:') {
        throw new Error('Adresse de redirection invalide.');
      }

      window.location.assign(destination.toString());
    } catch (err) {
      setError(
        err.response?.data?.error === 'request_expired'
          ? 'Cette demande a expiré. Relance la connexion depuis ChatGPT.'
          : err.message || 'Impossible de traiter ton choix.'
      );
      setSubmitting(false);
    }
  };

  return (
    <main style={styles.page}>
      <section style={styles.card}>
        <div style={styles.brand}>PROPARD</div>
        <h1 style={styles.title}>Autoriser une connexion</h1>
        {loading ? (
          <p style={styles.muted}>Vérification de la demande...</p>
        ) : error && !request ? (
          <div role="alert" style={styles.error}>{error}</div>
        ) : request ? (
          <>
            <p style={styles.intro}>
              <strong>{request.client_name}</strong> souhaite accéder à certaines informations de ton compte Propard.
            </p>
            <div style={styles.destination}>
              <span>Destination après autorisation</span>
              <strong style={styles.destinationHost}>{getRedirectHost(request.redirect_uri)}</strong>
              {!request.redirect_uri_verified && (
                <p style={styles.unverified}>Cette application n’est pas vérifiée par Propard. Vérifie soigneusement son identité avant d’autoriser.</p>
              )}
            </div>
            <div style={styles.scopeList}>
              {(request.scopes || []).map(scope => {
                const details = scopeLabels[scope];
                return (
                  <div key={scope} style={styles.scope}>
                    <div style={styles.check}>✓</div>
                    <div>
                      <div style={styles.scopeTitle}>{details?.title || scope}</div>
                      <div style={styles.scopeDescription}>{details?.description || 'Accès en lecture.'}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={styles.warning}>
              Vérifie le domaine de destination avant d’autoriser. Tes messages privés, clés de chiffrement et sauvegardes E2EE ne sont pas partagés.
            </p>
            {error && <div role="alert" style={styles.error}>{error}</div>}
            <div style={styles.actions}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => decide(false)}
                style={styles.secondary}
              >
                Refuser
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => decide(true)}
                style={styles.primary}
              >
                {submitting ? 'Traitement...' : 'Autoriser'}
              </button>
            </div>
          </>
        ) : null}
        <p style={styles.footer}>Ne valide que les connexions que tu reconnais.</p>
      </section>
    </main>
  );
}

const styles = {
  page: {
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    padding: 20,
    background: 'var(--bg-primary)',
    color: 'var(--text-primary)'
  },
  card: {
    width: '100%',
    maxWidth: 480,
    padding: 28,
    border: '1px solid var(--border)',
    borderRadius: 18,
    background: 'var(--bg-secondary)',
    boxSizing: 'border-box'
  },
  brand: {
    color: 'var(--accent)',
    fontFamily: 'var(--font-mono)',
    fontWeight: 800,
    letterSpacing: 2,
    fontSize: 13,
    marginBottom: 18
  },
  title: {
    fontSize: 24,
    margin: '0 0 16px',
    color: 'var(--text-primary)'
  },
  intro: {
    color: 'var(--text-secondary)',
    lineHeight: 1.6,
    marginBottom: 20
  },
  muted: { color: 'var(--text-secondary)' },
  destination: {
    padding: 12,
    border: '1px solid var(--border)',
    borderRadius: 10,
    color: 'var(--text-secondary)',
    fontSize: 12,
    overflowWrap: 'anywhere'
  },
  destinationHost: {
    display: 'block',
    marginTop: 6,
    fontSize: 18,
    color: 'var(--text-primary)',
    overflowWrap: 'anywhere'
  },
  unverified: {
    margin: '10px 0 0',
    color: 'var(--danger)',
    fontWeight: 700,
    lineHeight: 1.45
  },
  scopeList: {
    display: 'grid',
    gap: 12,
    margin: '20px 0'
  },
  scope: {
    display: 'flex',
    gap: 12,
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 12,
    background: 'var(--bg-primary)'
  },
  check: {
    color: 'var(--accent)',
    fontWeight: 800,
    fontSize: 18
  },
  scopeTitle: { fontWeight: 700, marginBottom: 4 },
  scopeDescription: {
    color: 'var(--text-secondary)',
    fontSize: 13,
    lineHeight: 1.45
  },
  warning: {
    padding: 12,
    borderRadius: 10,
    background: 'var(--bg-primary)',
    color: 'var(--text-secondary)',
    fontSize: 12,
    lineHeight: 1.5
  },
  error: {
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    color: 'var(--text-primary)',
    background: 'rgba(220, 38, 38, 0.12)',
    fontSize: 13
  },
  actions: {
    display: 'flex',
    gap: 10,
    marginTop: 20
  },
  primary: {
    flex: 1,
    border: 0,
    borderRadius: 10,
    padding: '12px 16px',
    background: 'var(--accent)',
    color: '#fff',
    fontWeight: 700,
    cursor: 'pointer'
  },
  secondary: {
    flex: 1,
    border: '1px solid var(--border)',
    borderRadius: 10,
    padding: '12px 16px',
    background: 'transparent',
    color: 'var(--text-primary)',
    fontWeight: 700,
    cursor: 'pointer'
  },
  footer: {
    margin: '18px 0 0',
    color: 'var(--text-secondary)',
    fontSize: 11,
    textAlign: 'center'
  }
};
