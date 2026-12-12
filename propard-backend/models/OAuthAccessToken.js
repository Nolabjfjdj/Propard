const mongoose = require('mongoose');
const { registerModel } = require('../db/shards');

const oauthAccessTokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true, index: true, select: false },
  familyId: { type: String, required: true, index: true, maxlength: 64 },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  clientId: { type: String, required: true, index: true },
  audience: { type: String, required: true, maxlength: 512 },
  scopes: {
    type: [String],
    required: true,
    validate: value => Array.isArray(value) && value.length > 0 && value.length <= 10
  },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, required: true }
});

oauthAccessTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
oauthAccessTokenSchema.index({ familyId: 1, revokedAt: 1 });

module.exports = registerModel('OAuthAccessToken', oauthAccessTokenSchema);
