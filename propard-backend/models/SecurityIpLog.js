const mongoose = require('mongoose');
const { registerModel } = require('../db/shards');

const securityIpLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  eventType: { type: String, enum: ['registration', 'password_login', 'passkey_login', 'recovery_code_login'], required: true },
  encryptedIp: { type: String, required: true, select: false },
  ipFingerprint: { type: String, required: true, select: false },
  encryptionKeyVersion: { type: Number, required: true, default: 1 },
  createdAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, {
  versionKey: false,
  minimize: true
});

securityIpLogSchema.index({ userId: 1, createdAt: -1 });
securityIpLogSchema.index({ ipFingerprint: 1, createdAt: -1 });

module.exports = registerModel('SecurityIpLog', securityIpLogSchema);
