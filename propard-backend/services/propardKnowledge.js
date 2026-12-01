const REPOSITORY = 'Nolabjfjdj/Propard';
const RAW_BASE = 'https://raw.githubusercontent.com/Nolabjfjdj/Propard/main/';
const API_BASE = 'https://api.github.com/repos/Nolabjfjdj/Propard';
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 256;
const MAX_EXCERPT_CHARACTERS = 2200;
const MAX_EXCERPT_RANGES = 10;
const QUERY_STOP_WORDS = new Set(['propard', 'fonctionne', 'fonctionnement', 'technique', 'techniquement', 'comment', 'explique', 'expliquer', 'donne', 'donner', 'code', 'fichier', 'fichiers', 'information', 'informations', 'vraiment', 'réellement', 'cette', 'cette', 'dans', 'avec', 'pour', 'depuis', 'quelle', 'quelles', 'quels', 'est-ce', 'peux', 'peut', 'faire', 'présente', 'présenter']);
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
  cache.delete(key);
  for (const [cachedKey, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(cachedKey);
  }
  while (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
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

function selectRelevantExcerpts(content, query) {
  const lines = content.split('\n');
  const terms = [...new Set(String(query || '')
    .toLocaleLowerCase('fr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[a-z0-9_]{4,}/g) || [])]
    .filter(term => !QUERY_STOP_WORDS.has(term))
    .slice(0, 12);

  const ranked = lines.map((line, index) => {
    const normalized = line.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const score = terms.reduce((total, term) => total + (normalized.includes(term) ? Math.min(term.length, 10) : 0), 0);
    return { index, score };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_EXCERPT_RANGES)
    .sort((a, b) => a.index - b.index);

  if (!ranked.length) {
    return {
      content: lines.slice(0, 35).map((line, index) => `${index + 1}: ${line}`).join('\n').slice(0, 1400),
      excerpted: true,
      matchedTerms: []
    };
  }

  const selected = new Set();
  for (const item of ranked) {
    for (let index = Math.max(0, item.index - 2); index <= Math.min(lines.length - 1, item.index + 2); index += 1) {
      selected.add(index);
    }
  }

  let output = '';
  let previous = -2;
  for (const index of [...selected].sort((a, b) => a - b)) {
    const line = `${index + 1}: ${lines[index]}`;
    const addition = `${previous === index - 1 ? '' : '\n...\n'}${line}\n`;
    if (output.length + addition.length > MAX_EXCERPT_CHARACTERS) break;
    output += addition;
    previous = index;
  }

  return {
    content: output.trim(),
    excerpted: true,
    matchedTerms: terms.filter(term => ranked.some(item => lines[item.index].toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(term)))
  };
}

async function getPropardCodeInfo({ scope, query = '', fetchImpl = fetch, now = Date.now } = {}) {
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

  const normalizedQuery = String(query || '').trim().toLocaleLowerCase('fr').slice(0, 600);
  const key = `scope:${scope}:${normalizedQuery}`;
  const cached = readCache(key, now());
  if (cached) return cached;

  const files = await Promise.all(paths.map(async path => {
    const url = RAW_BASE + path;
    const content = await fetchText(url, fetchImpl);
    const excerpt = selectRelevantExcerpts(content, query);
    return {
      path,
      url,
      excerpted: excerpt.excerpted,
      matchedTerms: excerpt.matchedTerms,
      content: excerpt.content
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
