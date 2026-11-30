// Classic script loaded before the app bundle so a startup failure can never leave a blank
// window. Once the dashboard is mounted it reports through window.KaraokeBoot (translated
// message in the Host card); before that it writes a bilingual plain-text fallback.
(() => {
  function report(error) {
    const detail = String(error && error.message ? error.message : error);
    try {
      if (window.KaraokeBoot && typeof window.KaraokeBoot.report === 'function') { window.KaraokeBoot.report(detail); return; }
    } catch { /* Fall through to the static message. */ }
    const node = document.getElementById('boot-error');
    if (!node) return;
    node.textContent = 'Startup error / เริ่มหน้าควบคุมไม่สำเร็จ: ' + detail;
    node.hidden = false;
  }
  window.addEventListener('error', (event) => {
    const target = event.target;
    const source = target && target !== window && target.getAttribute ? target.getAttribute('src') || target.getAttribute('href') : '';
    report(event.message || (event.error && event.error.message) || (source ? 'Unable to load ' + source : 'Unable to load app'));
  }, true);
  window.addEventListener('unhandledrejection', (event) => { report(event.reason); });
})();
