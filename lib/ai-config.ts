import 'server-only';
import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {firestore} from './firebase-admin';

export type AIProvider = 'openai' | 'anthropic';
export type AIConfigStatus = Record<AIProvider, {configured: boolean; model: string}>;

const DEFAULT_MODELS: Record<AIProvider, string> = {
  openai: 'gpt-4.1-mini',
  anthropic: 'claude-sonnet-4-5',
};

function encryptionKey() {
  const seed = process.env.AI_CONFIG_SECRET || `${process.env.FIREBASE_PROJECT_ID || 'notehub'}:${process.env.FIREBASE_PRIVATE_KEY || 'unconfigured'}`;
  return createHash('sha256').update(seed).digest();
}

function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decrypt(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const [ivValue, tagValue, encryptedValue] = value.split('.');
  if (!ivValue || !tagValue || !encryptedValue) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivValue, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(encryptedValue, 'base64url')), decipher.final()]).toString('utf8');
  } catch { return null; }
}

function safeModel(provider: AIProvider, value: unknown) {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,120}$/.test(value) ? value : DEFAULT_MODELS[provider];
}

export function defaultModel(provider: AIProvider) { return DEFAULT_MODELS[provider]; }

export async function getAISecrets(): Promise<Partial<Record<AIProvider, {apiKey: string; model: string}>>> {
  const snapshot = await firestore().collection('settings').doc('ai-config').get();
  const data = snapshot.data() || {};
  const result: Partial<Record<AIProvider, {apiKey: string; model: string}>> = {};
  for (const provider of ['openai', 'anthropic'] as AIProvider[]) {
    const record = data[provider] as {apiKey?: unknown; model?: unknown} | undefined;
    const apiKey = decrypt(record?.apiKey);
    if (apiKey) result[provider] = {apiKey, model: safeModel(provider, record?.model)};
  }
  return result;
}

export async function getAIStatus(): Promise<AIConfigStatus> {
  const secrets = await getAISecrets();
  return {
    openai: {configured: Boolean(secrets.openai), model: secrets.openai?.model || DEFAULT_MODELS.openai},
    anthropic: {configured: Boolean(secrets.anthropic), model: secrets.anthropic?.model || DEFAULT_MODELS.anthropic},
  };
}

export async function saveAIConfig(provider: AIProvider, apiKey: string, model?: string, teacherUid?: string) {
  const normalized = apiKey.trim();
  if (!normalized || normalized.length > 500) throw new Error('Enter a valid API key.');
  await firestore().collection('settings').doc('ai-config').set({
    [provider]: {apiKey: encrypt(normalized), model: safeModel(provider, model), updatedAt: new Date().toISOString(), updatedBy: teacherUid || null},
  }, {merge: true});
}

export async function removeAIConfig(provider: AIProvider) {
  await firestore().collection('settings').doc('ai-config').set({[provider]: null}, {merge: true});
}
