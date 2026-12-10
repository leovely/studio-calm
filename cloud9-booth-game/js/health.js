/* Skyline Draft Blitz — local health bucket.
 * Keeps the last 20 errors in memory so booth staff (or the build verification
 * pass) can read them from the console with __skylineHealth.errors.
 * Nothing is sent anywhere. */
(function () {
  'use strict';

  var health = window.__skylineHealth = {
    errors: [],
    consoleErrors: [],
    started: new Date().toISOString()
  };

  function push(kind, message, where) {
    if (health.errors.length > 20) health.errors.shift();
    health.errors.push({ kind: kind, message: String(message), where: where || '', at: Date.now() });
    document.documentElement.setAttribute('data-skyline-errors', String(health.errors.length));
  }

  window.addEventListener('error', function (ev) {
    if (ev && ev.message) {
      push('error', ev.message, (ev.filename || '') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0));
    }
  }, true);

  window.addEventListener('unhandledrejection', function (ev) {
    push('rejection', ev && ev.reason ? (ev.reason.message || ev.reason) : 'unknown');
  });

  var originalError = console.error;
  console.error = function () {
    try {
      health.consoleErrors.push(Array.prototype.map.call(arguments, String).join(' '));
      if (health.consoleErrors.length > 20) health.consoleErrors.shift();
    } catch (e) { /* never let the bucket throw */ }
    return originalError.apply(console, arguments);
  };
})();
