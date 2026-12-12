const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_FILE_STORAGE_LIMIT_BYTES,
  getFileStorageLimitBytes,
  isWithinFileStorageLimit
} = require('./fileStorageQuota');

test('uses a five GiB per-user storage limit by default', () => {
  assert.equal(getFileStorageLimitBytes(''), DEFAULT_FILE_STORAGE_LIMIT_BYTES);
  assert.equal(DEFAULT_FILE_STORAGE_LIMIT_BYTES, 5 * 1024 * 1024 * 1024);
});

test('accepts a positive configured storage limit', () => {
  assert.equal(getFileStorageLimitBytes('1073741824'), 1073741824);
});

test('rejects invalid storage limit configuration', () => {
  assert.throws(() => getFileStorageLimitBytes('0'));
  assert.throws(() => getFileStorageLimitBytes('not-a-number'));
});

test('allows an upload that stays within the storage quota', () => {
  assert.equal(isWithinFileStorageLimit(900, 100, 1000), true);
});

test('rejects an upload that exceeds the storage quota', () => {
  assert.equal(isWithinFileStorageLimit(901, 100, 1000), false);
});

test('rejects invalid quota values', () => {
  assert.equal(isWithinFileStorageLimit(-1, 100, 1000), false);
  assert.equal(isWithinFileStorageLimit(0, 0, 1000), false);
});
