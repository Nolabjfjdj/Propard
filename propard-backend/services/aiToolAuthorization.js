const TOOL_ARGUMENT_KEYS = Object.freeze({
  get_my_profile: [],
  list_my_friends: [],
  list_my_groups: [],
  prepare_private_message: ['recipient', 'content'],
  prepare_group_message: ['groupId', 'content'],
  request_last_private_message: ['recipient', 'direction'],
  request_last_group_message: ['groupId'],
  get_propard_code_info: ['scope', 'query', 'repository', 'branch', 'path', 'line_start', 'line_end']
});

const LEGACY_CODE_PATHS = Object.freeze({
  'README.md': 'overview',
  'propard-backend/routes/ai.js': 'ai',
  'propard-backend/services/groq.js': 'ai',
  'propard-backend/routes/auth.js': 'authentication',
  'propard-backend/routes/passkeys.js': 'authentication',
  'propard-backend/routes/friends.js': 'friends',
  'propard-backend/routes/groups.js': 'groups',
  'propard-backend/routes/files.js': 'files',
  'propard-backend/services/filebase.js': 'files',
  'propard-backend/routes/turn.js': 'calls',
  'propard-backend/services/callState.js': 'calls',
  'propard-backend/routes/push.js': 'notifications',
  'propard-backend/services/push.js': 'notifications',
  'propard-backend/routes/staff.js': 'staff',
  'propard-backend/middleware/staffRoles.js': 'staff',
  'propard-frontend/src/utils/crypto.js': 'encryption',
  'propard-frontend/src/utils/groupCrypto.js': 'encryption'
});

const ALLOWED_CODE_SCOPES = new Set([
  'overview', 'ai', 'authentication', 'friends', 'groups', 'files',
  'calls', 'notifications', 'staff', 'encryption', 'recent_changes'
]);

function validateToolCall(toolCall, selectedTools) {
  const name = toolCall?.function?.name;
  const selectedNames = new Set(
    (Array.isArray(selectedTools) ? selectedTools : [])
      .map(tool => tool?.function?.name)
      .filter(value => typeof value === 'string')
  );

  if (typeof name !== 'string' || !selectedNames.has(name)) {
    return { ok: false, error: 'Outil non autorisé pour cette demande.' };
  }

  let args;
  try {
    args = JSON.parse(toolCall.function.arguments || '{}');
  } catch {
    return { ok: false, error: 'Arguments invalides.' };
  }

  const allowedKeys = TOOL_ARGUMENT_KEYS[name];
  if (!args || typeof args !== 'object' || Array.isArray(args) || !allowedKeys ||
      Object.keys(args).some(key => !allowedKeys.includes(key))) {
    return { ok: false, error: 'Arguments invalides.' };
  }

  if (name === 'get_propard_code_info') {
    const scope = ALLOWED_CODE_SCOPES.has(args.scope)
      ? args.scope
      : (typeof args.path === 'string' ? LEGACY_CODE_PATHS[args.path] : null);
    const query = typeof args.query === 'string' && args.query.trim()
      ? args.query.trim().slice(0, 600)
      : (scope === 'encryption'
        ? 'Analyser les fonctions de chiffrement, stockage et récupération des clés dans les fichiers autorisés.'
        : scope === 'recent_changes'
          ? 'Derniers commits du dépôt officiel.'
          : 'Analyser les éléments pertinents du périmètre demandé.');
    if (!scope || !ALLOWED_CODE_SCOPES.has(scope)) {
      return { ok: false, error: 'Périmètre de consultation du dépôt invalide.' };
    }
    return { ok: true, name, args: { scope, query } };
  }

  if (allowedKeys.some(key => !Object.prototype.hasOwnProperty.call(args, key))) {
    return { ok: false, error: 'Arguments invalides.' };
  }

  return { ok: true, name, args };
}

module.exports = { validateToolCall };
