const ITERATIONS = 600000;
const VAULT_AAD_PREFIX = 'propard-personal-vault:v2:revision:';

const bytesToBase64 = bytes => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
};

const base64ToBytes = value => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};

const deriveVaultKey = async (passphrase, salt) => {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

export async function encryptVaultData(data, passphrase, vaultRevision) {
  if (typeof passphrase !== 'string' || passphrase.length < 12 || passphrase.length > 256) {
    throw new Error('La phrase secrète doit contenir entre 12 et 256 caractères.');
  }
  if (!Number.isSafeInteger(vaultRevision) || vaultRevision < 1) {
    throw new Error('Révision du coffre-fort invalide.');
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveVaultKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const additionalData = new TextEncoder().encode(VAULT_AAD_PREFIX + vaultRevision);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData },
    key,
    plaintext
  );

  return {
    version: 2,
    vaultRevision,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext))
  };
}

export async function decryptVaultData(vault, passphrase) {
  if (
    !vault ||
    ![1, 2].includes(vault.version) ||
    typeof passphrase !== 'string' ||
    passphrase.length < 12
  ) {
    throw new Error('Données du coffre-fort ou phrase secrète invalides.');
  }
  if (vault.version === 2 && (!Number.isSafeInteger(vault.revision) || vault.revision < 1)) {
    throw new Error('Révision du coffre-fort invalide.');
  }

  const salt = base64ToBytes(vault.salt);
  const iv = base64ToBytes(vault.iv);
  const ciphertext = base64ToBytes(vault.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17) {
    throw new Error('Le coffre-fort est endommagé.');
  }

  const key = await deriveVaultKey(passphrase, salt);
  const algorithm = vault.version === 2
    ? {
        name: 'AES-GCM',
        iv,
        additionalData: new TextEncoder().encode(VAULT_AAD_PREFIX + vault.revision)
      }
    : { name: 'AES-GCM', iv };
  const plaintext = await crypto.subtle.decrypt(algorithm, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext));
}
