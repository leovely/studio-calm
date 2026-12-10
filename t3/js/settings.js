// The visitor's model settings (spec §4). Profiles live in this origin's
// localStorage only. The key is never put in a URL, a prompt, a tool argument or
// a trace, and it is sent only to the router the visitor chose.

const PROFILE_KEY = 'quotehub.byok.v1';
const MODE_KEY = 'quotehub.mode.v1';

export const PROVIDERS = [
  { id: 'otari', label: 'Otari (Mozilla.ai)', baseUrl: 'https://api.otari.ai/api/v1', model: 'alibaba/qwen3.8-flash' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4.1-mini' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  { id: 'custom', label: 'Another OpenAI-compatible router', baseUrl: '', model: '' },
];

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.baseUrl || !parsed?.model || !parsed?.apiKey) return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

export function saveProfile({ baseUrl, model, apiKey, providerId }) {
  const profile = {
    providerId: providerId || 'custom',
    baseUrl: normaliseBase(baseUrl),
    model: String(model || '').trim(),
    apiKey: String(apiKey || '').trim(),
    savedAt: new Date().toISOString(),
  };
  if (!profile.baseUrl || !profile.model || !profile.apiKey) {
    throw new Error('Router URL, model and key are all needed.');
  }
  if (!/^https:\/\//.test(profile.baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(profile.baseUrl)) {
    throw new Error('Use an https:// router URL.');
  }
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export function clearProfile() {
  localStorage.removeItem(PROFILE_KEY);
}

export function normaliseBase(url) {
  const value = String(url || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  return /\/chat\/completions$/.test(value) ? value.replace(/\/chat\/completions$/, '') : value;
}

export function maskKey(key) {
  if (!key) return '';
  const tail = key.slice(-4);
  return `•••• ${tail}`;
}

export function loadMode() {
  const mode = localStorage.getItem(MODE_KEY);
  return mode === 'llm' ? 'llm' : 'scripted';
}

export function saveMode(mode) {
  localStorage.setItem(MODE_KEY, mode === 'llm' ? 'llm' : 'scripted');
}
