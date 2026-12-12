const { randomUUID } = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const FileAttachment = require('../models/FileAttachment');

const DEFAULT_FILE_STORAGE_LIMIT_BYTES = 5 * 1024 * 1024 * 1024;
const STORAGE_LOCK_DURATION_MS = 2 * 60 * 1000;

function getFileStorageLimitBytes(value = process.env.FILE_STORAGE_LIMIT_BYTES) {
  if (value == null || value === '') return DEFAULT_FILE_STORAGE_LIMIT_BYTES;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error('FILE_STORAGE_LIMIT_BYTES doit être un entier positif.');
  }
  return parsed;
}

function isWithinFileStorageLimit(usedBytes, requestedBytes, limitBytes) {
  return Number.isSafeInteger(usedBytes) &&
    Number.isSafeInteger(requestedBytes) &&
    Number.isSafeInteger(limitBytes) &&
    usedBytes >= 0 &&
    requestedBytes > 0 &&
    limitBytes > 0 &&
    usedBytes + requestedBytes <= limitBytes;
}

async function withUserFileStorageQuota(userId, requestedBytes, operation) {
  if (!mongoose.isValidObjectId(userId) || !Number.isSafeInteger(requestedBytes) || requestedBytes < 1 || typeof operation !== 'function') {
    throw new Error('Réservation de stockage invalide.');
  }

  const now = new Date();
  const lockId = randomUUID();
  const lockedUser = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { fileStorageLockUntil: null },
        { fileStorageLockUntil: { $exists: false } },
        { fileStorageLockUntil: { $lte: now } }
      ]
    },
    {
      $set: {
        fileStorageLockId: lockId,
        fileStorageLockUntil: new Date(now.getTime() + STORAGE_LOCK_DURATION_MS)
      }
    },
    { new: true }
  ).select('_id');

  if (!lockedUser) {
    return { allowed: false, reason: 'busy' };
  }

  try {
    const usage = await FileAttachment.aggregate([
      {
        $match: {
          sender: new mongoose.Types.ObjectId(userId),
          status: { $in: ['uploading', 'ready'] }
        }
      },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: '$originalSize' }
        }
      }
    ]);

    const usedBytes = Number(usage[0]?.totalBytes || 0);
    const limitBytes = getFileStorageLimitBytes();

    if (!isWithinFileStorageLimit(usedBytes, requestedBytes, limitBytes)) {
      return { allowed: false, reason: 'limit', usedBytes, limitBytes };
    }

    const result = await operation();
    return { allowed: true, result, usedBytes, limitBytes };
  } finally {
    await User.updateOne(
      { _id: userId, fileStorageLockId: lockId },
      { $unset: { fileStorageLockId: 1, fileStorageLockUntil: 1 } }
    );
  }
}

module.exports = {
  DEFAULT_FILE_STORAGE_LIMIT_BYTES,
  getFileStorageLimitBytes,
  isWithinFileStorageLimit,
  withUserFileStorageQuota
};
