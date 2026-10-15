import { MODEL } from '../public/core.js';

export function modelProvider(env) {
  const hosted = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview';
  if (hosted) {
    const apiKey = env.OPENROUTER_API_KEY?.trim();
    return apiKey ? { endpoint: 'https://openrouter.ai/api/v1/chat/completions', apiKey, model: MODEL } : null;
  }
  // A credential-free sample server must remain offline until explicitly configured.
  if (!env.AGENTBRIDGE_BASE_URL && !env.AGENTBRIDGE_API_KEY) return null;
  const base = (env.AGENTBRIDGE_BASE_URL || 'http://127.0.0.1:8082/api/v1').replace(/\/+$/, '');
  const url = new URL(base);
  if (!['http:', 'https:'].includes(url.protocol) || url.hostname === 'openrouter.ai') throw new Error('Configure an AgentBridge HTTP endpoint.');
  return { endpoint: `${base}/chat/completions`, apiKey: env.AGENTBRIDGE_API_KEY?.trim() || 'not-needed', model: `openrouter/${MODEL}` };
}
