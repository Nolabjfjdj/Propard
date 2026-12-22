const express = require('express');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();
router.use(authMiddleware);

const vaultLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: req => 'e2ee-vault:' + req.user.id,
  message: 'Trop de modifications du coffre-fort. Réessaie plus tard.'
});

const vaultReadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyFn: req => 'e2ee-vault-read:' + req.user.id,
  message: 'Trop de consultations du coffre-fort. Réessaie plus tard.'
});

const isBase64 = value => {
  if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return false;
  return Buffer.from(value, 'base64').toString('base64') === value;
};

router.get('/', vaultReadLimiter, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+e2eeVault');
    if (!user) return res.status(404).json({ error: 'Compte introuvable.' });
    res.json({ vault: user.e2eeVault || null });
  } catch (error) {
    console.error('Vault read failed:', error);
    res.status(500).json({ error: 'Impossible de charger le coffre-fort.' });
  }
});

router.put('/', vaultLimiter, async (req, res) => {
  try {
    const { version, salt, iv, ciphertext, revision, vaultRevision } = req.body || {};
    if (
      version !== 2 ||
      !Number.isSafeInteger(revision) || revision < 0 ||
      !Number.isSafeInteger(vaultRevision) || vaultRevision !== revision + 1 ||
      !isBase64(salt) ||
      Buffer.from(salt, 'base64').length !== 16 ||
      !isBase64(iv) ||
      Buffer.from(iv, 'base64').length !== 12 ||
      !isBase64(ciphertext) ||
      Buffer.from(ciphertext, 'base64').length < 17 ||
      Buffer.byteLength(ciphertext, 'utf8') > 1200000
    ) {
      return res.status(400).json({ error: 'Données chiffrées du coffre-fort invalides ou trop volumineuses.' });
    }
    const user = await User.findById(req.user.id).select('+e2eeVault');
    if (!user) return res.status(404).json({ error: 'Compte introuvable.' });
    const currentRevision = Number.isSafeInteger(user.e2eeVault?.revision)
      ? user.e2eeVault.revision
      : 0;
    if (revision !== currentRevision) {
      return res.status(409).json({ error: 'Le coffre-fort a été modifié sur un autre appareil. Recharge-le avant de réessayer.', revision: currentRevision });
    }

    const updatedAt = new Date();
    const nextVault = {
      version: 2,
      revision: vaultRevision,
      salt,
      iv,
      ciphertext,
      updatedAt
    };
    const revisionFilter = [
      { e2eeVault: null },
      { 'e2eeVault.revision': currentRevision }
    ];
    if (currentRevision === 0) revisionFilter.push({ 'e2eeVault.revision': { $exists: false } });

    const result = await User.updateOne(
      { _id: req.user.id, $or: revisionFilter },
      { $set: { e2eeVault: nextVault } }
    );
    if (!result.modifiedCount) {
      return res.status(409).json({ error: 'Le coffre-fort a été modifié sur un autre appareil. Recharge-le avant de réessayer.' });
    }
    res.json({ success: true, updatedAt, revision: nextVault.revision });
  } catch (error) {
    console.error('Vault save failed:', error);
    res.status(500).json({ error: 'Impossible d’enregistrer le coffre-fort.' });
  }
});

router.delete('/', vaultLimiter, async (req, res) => {
  try {
    const result = await User.updateOne({ _id: req.user.id }, { $set: { e2eeVault: null } });
    if (!result.matchedCount) return res.status(404).json({ error: 'Compte introuvable.' });
    res.json({ success: true });
  } catch (error) {
    console.error('Vault delete failed:', error);
    res.status(500).json({ error: 'Impossible de supprimer le coffre-fort.' });
  }
});

module.exports = router;
