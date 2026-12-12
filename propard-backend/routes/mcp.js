const express = require('express');
const router = express.Router();

const mongoose = require('mongoose');

const User = require('../models/User');
const Group = require('../models/Group');
const OAuthAccessToken = require('../models/OAuthAccessToken');
const OAuthRefreshToken = require('../models/OAuthRefreshToken');
const OAuthClient = require('../models/OAuthClient');

const { createOAuthResourceService } = require('../services/oauthResourceService');
const { hashOpaqueToken } = require('../services/oauthCrypto');
const { createRateLimiter } = require('../middleware/rateLimit');
const { getClientIp } = require('../utils/clientIp');
const { getPropardCodeInfo, SCOPES } = require('../services/propardKnowledge');

const MCP_PROTOCOL_VERSION = '2025-03-26';
const RESOURCE_METADATA_URL = 'https://propard.site/.well-known/oauth-protected-resource/api/mcp';
const allowedMcpOrigins = new Set(
  (process.env.MCP_ALLOWED_ORIGINS || process.env.FRONTEND_ORIGINS || 'https://propard.site')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean)
);

const resourceService = createOAuthResourceService({
  OAuthAccessToken,
  OAuthRefreshToken,
  OAuthClient,
  User
});

const mcpLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyFn: req => {
    const token = bearerToken(req);
    return token && token.length >= 32 && token.length <= 512
      ? `mcp:token:${hashOpaqueToken(token)}`
      : `mcp:ip:${getClientIp(req) || 'unknown'}`;
  },
  message: 'Trop de requêtes MCP.'
});


const friendActionBuckets = new Map();
const FRIEND_ACTION_WINDOW_MS = 10 * 60 * 1000;
const FRIEND_ACTION_LIMITS = { send: 5, accept: 10, decline: 10 };

function enforceFriendActionLimit(userId, action) {
  const now = Date.now();
  for (const [key, bucket] of friendActionBuckets) {
    if (now - bucket.startedAt >= FRIEND_ACTION_WINDOW_MS) friendActionBuckets.delete(key);
  }
  const key = `${userId}:${action}`;
  let bucket = friendActionBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= FRIEND_ACTION_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    friendActionBuckets.set(key, bucket);
  }
  if (bucket.count >= FRIEND_ACTION_LIMITS[action]) {
    throw Object.assign(new Error('Limite d’actions atteinte. Réessaie après quelques minutes.'), { code: 'rate_limited' });
  }
  bucket.count += 1;
}

const DISABLED_MCP_WRITE_TOOLS = new Set([
  'propard_send_friend_request',
  'propard_accept_friend_request',
  'propard_decline_friend_request'
]);

const tools = [
  {
    name: 'propard_get_my_profile',
    title: 'Lire mon profil Propard',
    description: 'Read the authenticated Propard user’s public profile. Requires profile.read. Returns only username, display name, status message, and profile badge.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: {
      type: 'object',
      properties: {
        username: { type: 'string' },
        displayName: { type: ['string', 'null'] },
        statusMessage: { type: ['string', 'null'] },
        profileBadge: { type: ['string', 'null'] }
      },
      required: ['username', 'displayName', 'statusMessage', 'profileBadge'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: {
      securitySchemes: [{ type: 'oauth2', scopes: ['profile.read'] }]
    }
  },
  {
    name: 'propard_list_friends',
    title: 'Lister mes amis Propard',
    description: 'List the authenticated Propard user’s friends. Requires friends.read. Returns only usernames, display names, nicknames, and profile badges.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: {
      type: 'object',
      properties: {
        friends: {
          type: 'array',
          items: {
        type: 'object',
        properties: {
          username: { type: 'string' },
          displayName: { type: ['string', 'null'] },
          nickname: { type: ['string', 'null'] },
          profileBadge: { type: ['string', 'null'] }
        },
        required: ['username', 'displayName', 'nickname', 'profileBadge'],
        additionalProperties: false
          }
        }
      },
      required: ['friends'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: {
      securitySchemes: [{ type: 'oauth2', scopes: ['friends.read'] }]
    }
  },
  {
    name: 'propard_list_groups',
    title: 'Lister mes groupes Propard',
    description: 'List groups the authenticated Propard user belongs to. Requires groups.read. Returns only group names, member counts, and the user’s role.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: {
      type: 'object',
      properties: {
        groups: {
          type: 'array',
          items: {
        type: 'object',
        properties: {
          groupId: { type: 'string' },
          name: { type: 'string' },
          memberCount: { type: 'integer', minimum: 0 },
          myRole: { type: 'string' }
        },
        required: ['groupId', 'name', 'memberCount', 'myRole'],
        additionalProperties: false
          }
        }
      },
      required: ['groups'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: {
      securitySchemes: [{ type: 'oauth2', scopes: ['groups.read'] }]
    }
  },
  {
    name: 'propard_get_code_info',
    title: 'Comprendre le fonctionnement de Propard',
    description: 'Read relevant excerpts from the public Propard source code and recent public changes to explain how a feature works. Does not access private user data. Requires knowledge.read.',
    inputSchema: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          enum: ['overview', 'ai', 'authentication', 'friends', 'groups', 'files', 'calls', 'notifications', 'staff', 'encryption', 'recent_changes']
        },
        query: { type: 'string', minLength: 1, maxLength: 600 }
      },
      required: ['scope', 'query'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        repository: { type: 'string' },
        branch: { type: 'string' },
        scope: { type: 'string' },
        retrievedAt: { type: 'string' },
        source: { type: 'string' },
        commits: { type: 'array', items: { type: 'object' } },
        files: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              url: { type: 'string' },
              excerpted: { type: 'boolean' },
              matchedTerms: { type: 'array', items: { type: 'string' } },
              content: { type: 'string' }
            },
            required: ['path', 'url', 'excerpted', 'matchedTerms', 'content'],
            additionalProperties: false
          }
        }
      },
      required: ['repository', 'branch'],
      additionalProperties: true
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    _meta: {
      securitySchemes: [{ type: 'oauth2', scopes: ['knowledge.read'] }]
    }
  }
,
  {
    name: 'propard_list_friend_requests',
    title: 'Lister mes demandes d’amitié',
    description: 'List incoming pending friend requests for the authenticated user. Does not accept or decline requests. Requires friend_requests.read.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: {
      type: 'object',
      properties: {
        requests: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              userId: { type: 'string' },
              username: { type: 'string' },
              displayName: { type: ['string', 'null'] },
              profileBadge: { type: ['string', 'null'] },
              createdAt: { type: ['string', 'null'] }
            },
            required: ['userId', 'username', 'displayName', 'profileBadge', 'createdAt'],
            additionalProperties: false
          }
        }
      },
      required: ['requests'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['friend_requests.read'] }] }
  },
  {
    name: 'propard_get_group_info',
    title: 'Consulter les informations d’un groupe',
    description: 'Read basic information and member names/roles for one group the authenticated user belongs to. Does not read messages or encryption keys. Requires groups.read.',
    inputSchema: {
      type: 'object',
      properties: { groupId: { type: 'string', minLength: 1, maxLength: 64 } },
      required: ['groupId'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: {
        groupId: { type: 'string' },
        name: { type: 'string' },
        memberCount: { type: 'integer', minimum: 0 },
        myRole: { type: 'string' },
        members: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              username: { type: 'string' },
              displayName: { type: ['string', 'null'] },
              role: { type: 'string' }
            },
            required: ['username', 'displayName', 'role'],
            additionalProperties: false
          }
        }
      },
      required: ['groupId', 'name', 'memberCount', 'myRole', 'members'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['groups.read'] }] }
  },

  {
    name: 'propard_send_friend_request',
    title: 'Envoyer une demande d’ami',
    description: 'Send a friend request to a Propard username. This changes account state and requires the separate friends.write permission. The user must explicitly request the action.',
    inputSchema: {
      type: 'object',
      properties: { username: { type: 'string', minLength: 3, maxLength: 32 } },
      required: ['username'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: { success: { type: 'boolean' }, message: { type: 'string' } },
      required: ['success', 'message'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['friends.write'] }] }
  },
  {
    name: 'propard_accept_friend_request',
    title: 'Accepter une demande d’ami',
    description: 'Accept an incoming friend request by the sender userId returned by propard_list_friend_requests. This changes account state and requires friend_requests.write. Only use after the user explicitly confirms.',
    inputSchema: {
      type: 'object',
      properties: { fromUserId: { type: 'string', minLength: 1, maxLength: 64 } },
      required: ['fromUserId'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: { success: { type: 'boolean' }, message: { type: 'string' } },
      required: ['success', 'message'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['friend_requests.write'] }] }
  },
  {
    name: 'propard_decline_friend_request',
    title: 'Refuser une demande d’ami',
    description: 'Decline an incoming friend request by the sender userId returned by propard_list_friend_requests. This changes account state and requires friend_requests.write. Only use after the user explicitly confirms.',
    inputSchema: {
      type: 'object',
      properties: { fromUserId: { type: 'string', minLength: 1, maxLength: 64 } },
      required: ['fromUserId'],
      additionalProperties: false
    },
    outputSchema: {
      type: 'object',
      properties: { success: { type: 'boolean' }, message: { type: 'string' } },
      required: ['success', 'message'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    _meta: { securitySchemes: [{ type: 'oauth2', scopes: ['friend_requests.write'] }] }
  }

].filter(tool => !DISABLED_MCP_WRITE_TOOLS.has(tool.name));

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function bearerToken(req) {
  const value = req.get('authorization') || '';
  const match = /^Bearer\s+([^\s]+)$/i.exec(value);
  return match ? match[1] : null;
}

function sendAuthChallenge(res, scope, error, description) {
  const safeDescription = String(description || 'Authorization is required.')
    .replace(/["\\]/g, '')
    .slice(0, 180);
  const challenge = `Bearer resource_metadata="${RESOURCE_METADATA_URL}", error="${error}", error_description="${safeDescription}", scope="${scope}"`;
  res.setHeader('WWW-Authenticate', challenge);
  return challenge;
}

function toolAuthError(res, id, scope, error, description) {
  const challenge = sendAuthChallenge(res, scope, error, description);
  return res.status(200).json({
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: `Authentication required: ${description}` }],
      _meta: { 'mcp/www_authenticate': [challenge] },
      isError: true
    }
  });
}

function hasOnlyEmptyArguments(args) {
  return args && typeof args === 'object' && !Array.isArray(args) && Object.keys(args).length === 0;
}

async function getMyProfile(userId) {
  const user = await User.findById(userId)
    .select('username displayName statusMessage profileBadge')
    .lean();

  if (!user) throw new Error('Profil introuvable.');

  return {
    username: user.username,
    displayName: user.displayName || null,
    statusMessage: user.statusMessage || null,
    profileBadge: user.profileBadge || null
  };
}

async function listFriends(userId) {
  const owner = await User.findById(userId).select('friends').lean();
  if (!owner) throw new Error('Compte introuvable.');

  const friendEntries = Array.isArray(owner.friends) ? owner.friends : [];
  const ids = friendEntries
    .map(entry => entry.userId?.toString())
    .filter(Boolean);

  if (!ids.length) return { friends: [] };

  const users = await User.find({ _id: { $in: ids } })
    .select('username displayName profileBadge')
    .lean();

  const byId = new Map(users.map(user => [user._id.toString(), user]));

  const friends = friendEntries.flatMap(entry => {
    const id = entry.userId?.toString();
    const friend = id ? byId.get(id) : null;
    if (!friend) return [];

    return [{
      username: friend.username,
      displayName: friend.displayName || null,
      nickname: entry.nickname || null,
      profileBadge: friend.profileBadge || null
    }];
  });

  return { friends };
}

async function listGroups(userId) {
  const groups = await Group.find({ 'members.userId': userId })
    .select('name members.userId members.role')
    .lean();

  const result = groups.map(group => {
    const members = Array.isArray(group.members) ? group.members : [];
    const membership = members.find(member => member.userId?.toString() === userId);

    return {
      groupId: group._id.toString(),
      name: group.name,
      memberCount: members.length,
      myRole: membership?.role || 'member'
    };
  });

  return { groups: result };
}

async function listFriendRequests(userId) {
  const owner = await User.findById(userId)
    .select('friendRequests')
    .populate('friendRequests.from', 'username displayName profileBadge')
    .lean();
  if (!owner) throw new Error('Compte introuvable.');

  const requests = (Array.isArray(owner.friendRequests) ? owner.friendRequests : [])
    .flatMap(request => {
      const sender = request.from;
      if (!sender || !sender.username) return [];
      return [{
        userId: sender._id.toString(),
        username: sender.username,
        displayName: sender.displayName || null,
        profileBadge: sender.profileBadge || null,
        createdAt: request.createdAt ? new Date(request.createdAt).toISOString() : null
      }];
    });

  return { requests };
}

async function getGroupInfo(userId, groupId) {
  if (typeof groupId !== 'string' || !mongoose.isValidObjectId(groupId)) {
    throw Object.assign(new Error('Identifiant de groupe invalide.'), { code: 'invalid_arguments' });
  }

  const group = await Group.findOne({
    _id: groupId,
    'members.userId': userId
  })
    .select('name members.userId members.role')
    .populate('members.userId', 'username displayName')
    .lean();

  if (!group) throw new Error('Groupe introuvable ou accès refusé.');

  const members = (Array.isArray(group.members) ? group.members : [])
    .flatMap(member => {
      const user = member.userId;
      if (!user || !user.username) return [];
      return [{
        username: user.username,
        displayName: user.displayName || null,
        role: member.role || 'member'
      }];
    });
  const myMembership = (group.members || []).find(member =>
    (member.userId?._id || member.userId)?.toString() === userId.toString()
  );

  return {
    groupId: group._id.toString(),
    name: group.name,
    memberCount: members.length,
    myRole: myMembership?.role || 'member',
    members
  };
}


async function sendFriendRequest(userId, username, app) {
  enforceFriendActionLimit(userId, 'send');
  if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 32) {
    throw Object.assign(new Error('Nom d’utilisateur invalide.'), { code: 'invalid_arguments' });
  }
  const targetUser = await User.findOne({ username: username.trim() });
  if (!targetUser) throw new Error('Aucun utilisateur trouvé.');
  if (targetUser._id.toString() === userId.toString()) throw new Error('Impossible de s’ajouter soi-même.');

  const [currentUser, target] = await Promise.all([
    User.findById(userId),
    User.findById(targetUser._id)
  ]);
  if (!currentUser || !target) throw new Error('Utilisateur introuvable.');

  const targetBlockedMe = (target.blockedUsers || []).some(id => id.toString() === userId.toString());
  const iBlockedTarget = (currentUser.blockedUsers || []).some(id => id.toString() === target._id.toString());
  if (targetBlockedMe || iBlockedTarget) throw new Error('Impossible d’envoyer une demande à cet utilisateur.');
  if ((currentUser.friends || []).some(friend => friend.userId.toString() === target._id.toString())) {
    throw new Error('Vous êtes déjà amis.');
  }
  if ((target.friendRequests || []).some(request => request.from.toString() === userId.toString())) {
    throw new Error('Demande déjà envoyée.');
  }
  if ((target.friendRequests || []).length >= 200) throw new Error('Impossible d’envoyer une demande à cet utilisateur.');

  target.friendRequests.push({ from: userId });
  await target.save();

  const io = app?.get('io');
  const emitToUser = app?.get('emitToUser');
  if (io && emitToUser) {
    emitToUser(io, target._id.toString(), 'friendRequestReceived', { fromUserId: userId.toString() });
  }

  try {
    const { sendPushNotification } = require('../services/push');
    void sendPushNotification(target._id.toString(), {
      title: 'Nouvelle demande d’ami',
      body: `${currentUser.displayName || currentUser.username} t’a envoyé une demande d’ami`,
      url: '/',
      tag: `friend-request-${userId.toString()}`,
      data: { type: 'friend-request', fromUserId: userId.toString() }
    });
  } catch (error) {
    console.error('MCP friend request push notification failed:', error.message);
  }

  return { success: true, message: "Demande d'ami envoyée." };
}

async function acceptFriendRequest(userId, fromUserId) {
  enforceFriendActionLimit(userId, 'accept');
  if (typeof fromUserId !== 'string' || !mongoose.isValidObjectId(fromUserId)) {
    throw Object.assign(new Error('ID invalide.'), { code: 'invalid_arguments' });
  }
  const [currentUser, fromUser] = await Promise.all([
    User.findById(userId),
    User.findById(fromUserId)
  ]);
  if (!currentUser || !fromUser) throw new Error("Cet utilisateur n'existe plus.");

  const requestIndex = (currentUser.friendRequests || []).findIndex(request => request.from.toString() === fromUserId);
  if (requestIndex === -1) throw new Error('Demande introuvable.');

  const blocked =
    (currentUser.blockedUsers || []).some(id => id.toString() === fromUserId) ||
    (fromUser.blockedUsers || []).some(id => id.toString() === userId.toString());
  if (blocked) {
    currentUser.friendRequests = (currentUser.friendRequests || []).filter(request => request.from.toString() !== fromUserId);
    await currentUser.save();
    throw new Error("Impossible d'accepter cette demande.");
  }
  currentUser.friendRequests.splice(requestIndex, 1);
  if (!(currentUser.friends || []).some(friend => friend.userId.toString() === fromUserId)) {
    currentUser.friends.push({ userId: fromUserId, nickname: null });
  }
  if (!(fromUser.friends || []).some(friend => friend.userId.toString() === userId.toString())) {
    fromUser.friends.push({ userId, nickname: null });
  }
  await currentUser.save();
  await fromUser.save();
  return { success: true, message: 'Ami ajouté avec succès.' };
}

async function declineFriendRequest(userId, fromUserId) {
  enforceFriendActionLimit(userId, 'decline');
  if (typeof fromUserId !== 'string' || !mongoose.isValidObjectId(fromUserId)) {
    throw Object.assign(new Error('ID invalide.'), { code: 'invalid_arguments' });
  }
  const user = await User.findById(userId);
  if (!user) throw new Error('Utilisateur introuvable.');
  const requestIndex = (user.friendRequests || []).findIndex(request => request.from.toString() === fromUserId);
  if (requestIndex === -1) throw new Error('Demande introuvable.');

  user.friendRequests.splice(requestIndex, 1);
  await user.save();
  return { success: true, message: 'Demande refusée.' };
}

async function callTool(name, args, principal, app) {
  const definition = tools.find(tool => tool.name === name);
  if (!definition) throw Object.assign(new Error('Outil inconnu.'), { code: 'unknown_tool' });
  const argumentKeys = name === 'propard_get_code_info'
    ? ['scope', 'query']
    : name === 'propard_get_group_info'
      ? ['groupId']
      : name === 'propard_send_friend_request'
        ? ['username']
        : ['propard_accept_friend_request', 'propard_decline_friend_request'].includes(name)
          ? ['fromUserId']
          : [];
  const requiredArguments = name === 'propard_get_code_info'
    ? ['scope', 'query']
    : name === 'propard_get_group_info'
      ? ['groupId']
      : name === 'propard_send_friend_request'
        ? ['username']
        : ['propard_accept_friend_request', 'propard_decline_friend_request'].includes(name)
          ? ['fromUserId']
          : [];
  if (
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    Object.keys(args).some(key => !argumentKeys.includes(key)) ||
    requiredArguments.some(key => !Object.prototype.hasOwnProperty.call(args, key)) ||
    (argumentKeys.length === 0 && !hasOnlyEmptyArguments(args))
  ) {
    throw Object.assign(new Error('Arguments invalides.'), { code: 'invalid_arguments' });
  }

  if (name === 'propard_get_my_profile') {
    if (!principal.scopes.includes('profile.read')) {
      throw Object.assign(new Error('Le scope profile.read doit être autorisé.'), { code: 'missing_scope', scope: 'profile.read' });
    }
    return getMyProfile(principal.userId);
  }

  if (name === 'propard_list_friends') {
    if (!principal.scopes.includes('friends.read')) {
      throw Object.assign(new Error('Le scope friends.read doit être autorisé.'), { code: 'missing_scope', scope: 'friends.read' });
    }
    return listFriends(principal.userId);
  }

  if (name === 'propard_list_groups') {
    if (!principal.scopes.includes('groups.read')) {
      throw Object.assign(new Error('Le scope groups.read doit être autorisé.'), { code: 'missing_scope', scope: 'groups.read' });
    }
    return listGroups(principal.userId);
  }

  if (name === 'propard_list_friend_requests') {
    if (!principal.scopes.includes('friend_requests.read')) {
      throw Object.assign(new Error('Le scope friend_requests.read doit être autorisé.'), { code: 'missing_scope', scope: 'friend_requests.read' });
    }
    return listFriendRequests(principal.userId);
  }

  if (name === 'propard_get_group_info') {
    if (!principal.scopes.includes('groups.read')) {
      throw Object.assign(new Error('Le scope groups.read doit être autorisé.'), { code: 'missing_scope', scope: 'groups.read' });
    }
    return getGroupInfo(principal.userId, args.groupId);
  }

  if (name === 'propard_send_friend_request') {
    if (!principal.scopes.includes('friends.write')) {
      throw Object.assign(new Error('Le scope friends.write doit être autorisé.'), { code: 'missing_scope', scope: 'friends.write' });
    }
    return sendFriendRequest(principal.userId, args.username, app);
  }

  if (name === 'propard_accept_friend_request') {
    if (!principal.scopes.includes('friend_requests.write')) {
      throw Object.assign(new Error('Le scope friend_requests.write doit être autorisé.'), { code: 'missing_scope', scope: 'friend_requests.write' });
    }
    return acceptFriendRequest(principal.userId, args.fromUserId);
  }

  if (name === 'propard_decline_friend_request') {
    if (!principal.scopes.includes('friend_requests.write')) {
      throw Object.assign(new Error('Le scope friend_requests.write doit être autorisé.'), { code: 'missing_scope', scope: 'friend_requests.write' });
    }
    return declineFriendRequest(principal.userId, args.fromUserId);
  }

  if (name === 'propard_get_code_info') {
    if (!principal.scopes.includes('knowledge.read')) {
      throw Object.assign(new Error('Le scope knowledge.read doit être autorisé.'), { code: 'missing_scope', scope: 'knowledge.read' });
    }
    const scope = args?.scope;
    const query = args?.query;
    const allowedScopes = new Set([...Object.keys(SCOPES), 'recent_changes']);
    if (
      !allowedScopes.has(scope) ||
      typeof query !== 'string' ||
      !query.trim() ||
      query.length > 600
    ) {
      throw Object.assign(new Error('Le périmètre ou la recherche est invalide.'), { code: 'invalid_arguments' });
    }
    return getPropardCodeInfo({ scope, query: query.trim() });
  }

  throw Object.assign(new Error('Outil indisponible.'), { code: 'unknown_tool' });
}

router.post('/api/mcp', mcpLimiter, async (req, res) => {
  const payload = req.body;
  const id = payload && Object.prototype.hasOwnProperty.call(payload, 'id')
    ? payload.id
    : null;

  if (
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload) ||
    payload.jsonrpc !== '2.0' ||
    typeof payload.method !== 'string'
  ) {
    return res.status(400).json(rpcError(id, -32600, 'Invalid Request'));
  }

  const origin = req.get('origin');
  if (origin && !allowedMcpOrigins.has(origin)) {
    return res.status(403).json(rpcError(id, -32000, 'Forbidden Origin'));
  }

  const accept = req.get('accept') || '';
  if (!accept.includes('application/json') || !accept.includes('text/event-stream')) {
    return res.status(406).json(rpcError(id, -32000, 'Not Acceptable'));
  }

  if (payload.method !== 'initialize' && req.get('MCP-Protocol-Version') !== MCP_PROTOCOL_VERSION) {
    return res.status(400).json(rpcError(id, -32600, 'Unsupported or missing MCP protocol version'));
  }

  if (payload.method.startsWith('notifications/')) {
    return res.status(202).end();
  }

  if (payload.method === 'initialize') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'Propard', version: '1.0.0' },
        instructions: 'Propard exposes scoped profile, friend, friend-request, group, and public source-code knowledge tools. Friend-request actions require separate write scopes and explicit user intent. Only use information covered by the OAuth scopes granted by the account owner. Private messages, group messages, files, E2EE keys, key backups, passwords, recovery codes, sessions, and private staff or security records are never available through this server.'
      }
    });
  }

  if (payload.method === 'ping') {
    return res.json({ jsonrpc: '2.0', id, result: {} });
  }

  if (payload.method === 'tools/list') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: { tools }
    });
  }

  if (payload.method === 'tools/call') {
    const name = payload.params?.name;
    const args = payload.params?.arguments ?? {};
    const requiredScope = name === 'propard_get_my_profile'
      ? 'profile.read'
      : name === 'propard_list_friends'
        ? 'friends.read'
        : name === 'propard_list_groups'
          ? 'groups.read'
          : name === 'propard_get_code_info'
            ? 'knowledge.read'
            : name === 'propard_list_friend_requests'
              ? 'friend_requests.read'
              : name === 'propard_get_group_info'
                ? 'groups.read'
                : name === 'propard_send_friend_request'
                  ? 'friends.write'
                  : ['propard_accept_friend_request', 'propard_decline_friend_request'].includes(name)
                    ? 'friend_requests.write'
                    : null;

    if (!requiredScope) {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: 'Outil inconnu.' }],
          isError: true
        }
      });
    }

    const token = bearerToken(req);
    if (!token) {
      return toolAuthError(res, id, requiredScope, 'invalid_token', 'Une autorisation Propard valide est nécessaire.');
    }

    let principal;
    try {
      principal = await resourceService.authenticateAccessToken(token);
    } catch (error) {
      console.error('MCP token validation failed:', error.message);
      return res.status(503).json(rpcError(id, -32603, 'Authentication service unavailable'));
    }

    if (!principal) {
      return toolAuthError(res, id, requiredScope, 'invalid_token', 'Le jeton Propard est invalide, expiré ou révoqué.');
    }

    try {
      const result = await callTool(name, args, principal, req.app);
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
          isError: false
        }
      });
    } catch (error) {
      if (error.code === 'missing_scope') {
        return toolAuthError(res, id, error.scope, 'insufficient_scope', error.message);
      }

      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: error.message || 'Erreur pendant l’exécution de l’outil.' }],
          isError: true
        }
      });
    }
  }

  return res.status(200).json(rpcError(id, -32601, 'Method not found'));
});

router.get('/api/mcp', (req, res) => {
  res.setHeader('Allow', 'POST');
  return res.status(405).json({ error: 'Method Not Allowed' });
});

router.delete('/api/mcp', (req, res) => {
  res.setHeader('Allow', 'POST');
  return res.status(405).json({ error: 'Method Not Allowed' });
});

module.exports = router;
module.exports.tools = tools;
module.exports.toolAuthError = toolAuthError;
module.exports.MCP_PROTOCOL_VERSION = MCP_PROTOCOL_VERSION;
