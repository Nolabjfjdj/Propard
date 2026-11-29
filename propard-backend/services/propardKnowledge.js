const REPOSITORY = 'Nolabjfjdj/Propard';
const RAW_BASE = 'https://raw.githubusercontent.com/Nolabjfjdj/Propard/main/';
const API_BASE = 'https://api.github.com/repos/Nolabjfjdj/Propard';
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_FILE_CHARACTERS = 10000;
const cache = new Map();

const SCOPES = Object.freeze({
  overview: ['README.md'],
  ai: ['propard-backend/routes/ai.js', 'propard-backend/services/groq.js'],
  authentication: ['propard-backend/routes/auth.js', 'propard-backend/routes/passkeys.js'],
  friends: ['propard-backend/routes/friends.js'],
  groups: ['propard-backend/routes/groups.js'],
  files: ['propard-backend/routes/files.js', 'propard-backend/services/filebase.js'],
  calls: ['propard-backend/routes/turn.js', 'propard-backend/services/callState.js'],
  notifications: ['propard-backend/routes/push.js', 'propard-backend/services/push.js'],
  staff: ['propard-backend/routes/staff.js', 'propard-backend/middleware/staffRoles.js'],
  encryption: ['propard-frontend/src/utils/crypto.js', 'propard-frontend/src/utils/groupCrypto.js']
});

function readCache(key, now) {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= now) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function writeCache(key, value, now) {
  cache.set(key, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}

async function fetchText(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { Accept: 'text/plain, application/vnd.github+json', 'User-Agent': 'Propard-AI' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = new Error(`GitHub a répondu avec le statut HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  const text = await response.text();
  if (text.length > 200000) throw new Error('Le fichier distant dépasse la taille autorisée.');
  return text;
}

async function getRecentChanges(fetchImpl) {
  const url = `${API_BASE}/commits?sha=main&per_page=8`;
  const response = await fetchImpl(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Propard-AI' },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = new Error(`GitHub a répondu avec le statut HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  const commits = await response.json();
  if (!Array.isArray(commits)) throw new Error('Réponse GitHub inattendue.');
  return {
    repository: REPOSITORY,
    branch: 'main',
    source: url,
    commits: commits.slice(0, 8).map(item => ({
      sha: item.sha,
      date: item.commit?.author?.date || null,
      message: String(item.commit?.message || '').slice(0, 300),
      url: item.html_url
    }))
  };
}

async function getPropardCodeInfo({ scope, fetchImpl = fetch, now = Date.now } = {}) {
  if (scope === 'recent_changes') {
    const key = `recent_changes`;
    const cached = readCache(key, now());
    if (cached) return cached;
    return writeCache(key, await getRecentChanges(fetchImpl), now());
  }

  const paths = SCOPES[scope];
  if (!paths) {
    const error = new Error('Sujet de consultation du dépôt non pris en charge.');
    error.status = 400;
    throw error;
  }

  const key = `scope:${scope}`;
  const cached = readCache(key, now());
  if (cached) return cached;

  const files = await Promise.all(paths.map(async path => {
    const url = RAW_BASE + path;
    const content = await fetchText(url, fetchImpl);
    const truncated = content.length > MAX_FILE_CHARACTERS;
    return {
      path,
      url,
      truncated,
      content: truncated ? content.slice(0, MAX_FILE_CHARACTERS) : content
    };
  }));

  return writeCache(key, {
    repository: REPOSITORY,
    branch: 'main',
    scope,
    retrievedAt: new Date(now()).toISOString(),
    files
  }, now());
}

module.exports = { getPropardCodeInfo, SCOPES };
