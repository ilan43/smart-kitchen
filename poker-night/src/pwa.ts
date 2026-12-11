/* PWA wiring: install prompt + service worker. Both fail quietly where not allowed
   (e.g. inside sandboxed preview frames), and the app works the same without them. */
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export const installPrompt = {
  available: false,
  ev: null as BIP | null,
  async prompt() {
    if (!this.ev) return;
    await this.ev.prompt();
    this.ev = null;
    this.available = false;
  },
};

export function initPwa() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installPrompt.ev = e as BIP;
    installPrompt.available = true;
  });
  try {
    if ('serviceWorker' in navigator && window.isSecureContext && window.top === window) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* blocked */ }); });
    }
  } catch { /* sandboxed */ }
}
