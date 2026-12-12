const mongoose = require('mongoose');
const { registerModel } = require('../db/shards');

const oauthAuthorizationCodeSchema = new mongoose.Schema({
  codeHash: { type: String, required: true, unique: true, index: true, select: false },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  clientId: { type: String, required: true, index: true },
  redirectUri: { type: String, required: true, maxlength: 2048 },
  scopes: {
    type: [String],
    required: true,
    validate: value => Array.isArray(value) && value.length > 0 && value.length <= 10
  },
  codeChallenge: { type: String, required: true, match: /^[A-Za-z0-9_-]{43}$/ },
  codeChallengeMethod: { type: String, enum: ['S256'], required: true },
  audience: { type: String, required: true, maxlength: 512 },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, required: true }
});

oauthAuthorizationCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = registerModel('OAuthAuthorizationCode', oauthAuthorizationCodeSchema);
