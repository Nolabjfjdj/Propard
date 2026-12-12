const mongoose = require('mongoose');
const { registerModel } = require('../db/shards');

const oauthClientSchema = new mongoose.Schema({
  clientId: { type: String, required: true, unique: true, index: true, maxlength: 512 },
  clientName: { type: String, required: true, trim: true, maxlength: 120 },
  redirectUris: {
    type: [{ type: String, required: true, maxlength: 2048 }],
    required: true,
    validate: value => Array.isArray(value) && value.length > 0 && value.length <= 20
  },
  tokenEndpointAuthMethod: { type: String, enum: ['none'], default: 'none', required: true },
  grantTypes: {
    type: [String],
    default: ['authorization_code', 'refresh_token'],
    validate: value => Array.isArray(value) && value.every(item => ['authorization_code', 'refresh_token'].includes(item))
  },
  responseTypes: {
    type: [String],
    default: ['code'],
    validate: value => Array.isArray(value) && value.every(item => item === 'code')
  },
  scopes: {
    type: [String],
    default: ['profile.read', 'friends.read', 'groups.read', 'offline_access'],
    validate: value => Array.isArray(value) && value.every(item => ['profile.read', 'friends.read', 'groups.read', 'offline_access'].includes(item))
  },
  disabledAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now, required: true }
});

module.exports = registerModel('OAuthClient', oauthClientSchema);
