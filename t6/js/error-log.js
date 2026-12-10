// Keeps the page honest about its own failures: every uncaught error and rejected
// promise is recorded in one place, so a test (or a curious visitor) can read what
// broke instead of guessing from a blank screen.

const bucket = [];

export function installErrorLog() {
  if (typeof window === 'undefined' || window.__quoteHubErrors) return;
  const record = (kind, message, detail = '') => {
    bucket.push({ kind, message, detail, at: new Date().toISOString() });
    const el = document.getElementById('jsErrors');
    if (el) el.textContent = JSON.stringify(bucket, null, 2);
    console.error(`[quote-hub] ${kind}: ${message}`, detail);
  };
  window.addEventListener('error', (event) => {
    record('error', event.message || 'script error', `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    record('unhandledrejection', reason?.message || String(reason), reason?.stack?.split('\n')[1] || '');
  });
  window.__quoteHubErrors = bucket;
  window.__quoteHubErrorLog = () => bucket.slice();
}
