import api from './api';

export async function ensureAIExternalProcessingConsent(token) {
  const headers = { Authorization: `Bearer ${token}` };
  const response = await api.get('/api/ai/consent', { headers });
  if (response.data?.consentAt) return true;

  const accepted = window.confirm(
    'Pour utiliser la traduction via Propard AI ou la transcription vocale, le texte ou l’audio sera transmis à Groq, un prestataire externe. Ces données ne restent pas protégées par le chiffrement de bout en bout pendant ce traitement. Veux-tu autoriser ce traitement pour ton compte ?'
  );
  if (!accepted) return false;

  await api.post('/api/ai/consent', { confirmed: true }, { headers });
  return true;
}
