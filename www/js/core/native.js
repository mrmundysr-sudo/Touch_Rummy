// Thin wrappers around Capacitor plugins. Everything degrades gracefully in a plain browser.
const cap = () => window.Capacitor;
export const isNative = () => !!(cap() && cap().isNativePlatform && cap().isNativePlatform());
export const platform = () => (cap() && cap().getPlatform ? cap().getPlatform() : 'web');
const plugin = (name) => (cap() && cap().Plugins ? cap().Plugins[name] : undefined);

let hapticsOn = true;
export const setHaptics = (on) => { hapticsOn = on; };
/** kind: light | medium | heavy | success | warning | error | select */
export function haptic(kind = 'light') {
  if (!hapticsOn) return;
  try {
    const H = plugin('Haptics');
    if (H) {
      if (kind === 'success' || kind === 'warning' || kind === 'error') H.notification({ type: kind.toUpperCase() });
      else if (kind === 'select') H.selectionChanged();
      else H.impact({ style: kind.toUpperCase() });
      return;
    }
    if (navigator.vibrate) navigator.vibrate({ light: 8, select: 6, medium: 16, heavy: 28, success: [14, 40, 22], warning: [30, 40, 30], error: [40, 60, 40] }[kind] || 10);
  } catch { /* ignore */ }
}

export async function hideSplash() { try { await plugin('SplashScreen')?.hide({ fadeOutDuration: 250 }); } catch { /* ignore */ } }
export async function immersive() {
  try { await plugin('StatusBar')?.hide(); } catch { /* ignore */ }
  try { await plugin('StatusBar')?.setOverlaysWebView?.({ overlay: true }); } catch { /* ignore */ }
}
export function onBackButton(cb) { try { plugin('App')?.addListener('backButton', cb); } catch { /* ignore */ } }
export function onAppState(cb) {
  try { plugin('App')?.addListener('appStateChange', (s) => cb(!!s.isActive)); } catch { /* ignore */ }
  document.addEventListener('visibilitychange', () => cb(!document.hidden));
}
export function exitApp() { try { plugin('App')?.exitApp(); } catch { /* ignore */ } }

// ---- persistent key/value storage (Capacitor Preferences on device, localStorage mirror everywhere)
export const storage = {
  async get(key) {
    try { const P = plugin('Preferences'); if (P) { const { value } = await P.get({ key }); if (value != null) return value; } } catch { /* fall through */ }
    try { return localStorage.getItem(key); } catch { return null; }
  },
  async set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
    try { await plugin('Preferences')?.set({ key, value }); } catch { /* ignore */ }
  },
  async remove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
    try { await plugin('Preferences')?.remove({ key }); } catch { /* ignore */ }
  }
};
