// Bring-your-own-key client for OpenAI-compatible routers (spec §4).
//
// The key belongs to the visitor. It is read from this origin's storage, sent
// only as an Authorization header to the router the visitor chose, and never
// placed in a URL, a prompt, a tool argument or a trace.

export class LlmError extends Error {
  constructor(code, message, detail) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.detail = detail;
  }
}

const trimSlash = (url) => String(url || '').replace(/\/+$/, '');

export class LlmClient {
  constructor(profile) {
    this.profile = profile;
  }

  requestUrl() {
    const base = trimSlash(this.profile.baseUrl);
    if (/\/chat\/completions$/.test(base)) return base;
    return `${base}/chat/completions`;
  }

  async chat({ messages, tools, temperature = 0.2, timeoutMs = 60000 }) {
    if (!this.profile || !this.profile.apiKey) {
      throw new LlmError('no_key', 'No model key is set. Add one in AI model settings, or run the simulation.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const body = { model: this.profile.model, messages, temperature };
    if (tools && tools.length) { body.tools = tools; body.tool_choice = 'auto'; }
    let res;
    try {
      res = await fetch(this.requestUrl(), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.profile.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      throw new LlmError('network', `Could not reach ${this.requestUrl()}: ${err.name === 'AbortError' ? 'the request timed out' : err.message}`);
    }
    clearTimeout(timer);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new LlmError('http_error', `${this.profile.baseUrl} answered HTTP ${res.status}. ${firstLine(text)}`);
    }
    const data = await res.json().catch(() => null);
    const message = data?.choices?.[0]?.message;
    if (!message) throw new LlmError('bad_response', 'The router answered without a message. Check the model name.');
    return {
      content: typeof message.content === 'string' ? message.content : '',
      toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
      raw: message,
    };
  }
}

function firstLine(text) {
  try {
    const parsed = JSON.parse(text);
    const msg = parsed?.error?.message || parsed?.message;
    if (msg) return String(msg).slice(0, 240);
  } catch (err) { /* not JSON */ }
  return String(text || '').replace(/\s+/g, ' ').slice(0, 240);
}
