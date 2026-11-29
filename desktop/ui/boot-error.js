// Load before the application scripts so a startup error cannot leave a blank dashboard.
(() => {
  function report(error) {
    const detail = String(error);
    let language = navigator.language || 'en';
    try {
      language = globalThis.KaraokeI18n?.resolveLanguage(localStorage.getItem('karaokelink.language') || 'system', language) || language;
    } catch { /* Report the failure even when storage is unavailable. */ }
    const translate = globalThis.KaraokeI18n?.translate;
    const message = document.getElementById('message');
    const status = document.getElementById('status');
    if (message) {
      message.textContent = translate ? translate(language, 'errorStartup', { detail }) : `Startup error / เริ่มหน้าควบคุมไม่สำเร็จ: ${detail}`;
      message.classList.add('error');
    }
    if (status) status.textContent = translate ? translate(language, 'statusError') : 'Startup error';
  }
  window.addEventListener('error', (event) => {
    report(event.message || event.error?.message || event.target?.getAttribute?.('src') || 'Unable to load app');
  }, true);
  window.addEventListener('unhandledrejection', (event) => { report(event.reason); });
})();
