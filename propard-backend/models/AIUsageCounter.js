const mongoose = require('mongoose');
const { registerModel } = require('../db/shards');

const aiUsageCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, default: 0, min: 0 },
  updatedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true }
}, { versionKey: false });

aiUsageCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = registerModel('AIUsageCounter', aiUsageCounterSchema);
