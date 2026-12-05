import { storage } from './native.js';

export const DEFAULT_PREFS = {
  sfx: true, music: true, voices: true, haptics: true,
  fourColor: false, autoSort: true, sortMode: 'suit', speed: 'normal',
  opponents: 2, difficulty: 'medium', target: 100, aceInHand: 15, scoring: 'table', meldOut: false,
  playerName: 'You', seenHelp: false
};
export const DEFAULT_STATS = { games: 0, wins: 0, hands: 0, handsWon: 0, rummies: 0, points: 0, streak: 0, bestStreak: 0, bestHand: 0, byDifficulty: {} };

const K_PREFS = 'touchrummy.prefs.v1', K_STATS = 'touchrummy.stats.v1', K_SAVE = 'touchrummy.save.v1';
export const prefs = { ...DEFAULT_PREFS };
export const stats = { ...DEFAULT_STATS };
const listeners = new Set();
export const onPrefsChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export async function initStore() {
  try { Object.assign(prefs, JSON.parse((await storage.get(K_PREFS)) || '{}')); } catch { /* defaults */ }
  try { Object.assign(stats, JSON.parse((await storage.get(K_STATS)) || '{}')); } catch { /* defaults */ }
}
export function setPref(key, value) {
  prefs[key] = value;
  storage.set(K_PREFS, JSON.stringify(prefs));
  listeners.forEach((fn) => fn(key, value));
}
export function saveStats() { storage.set(K_STATS, JSON.stringify(stats)); }
export function resetStats() { Object.assign(stats, structuredClone(DEFAULT_STATS)); saveStats(); }

let saveTimer = 0;
export function saveGame(state, ui = {}) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => storage.set(K_SAVE, JSON.stringify({ v: 1, state, ui, at: Date.now() })), 120);
}
export async function loadGame() {
  try {
    const raw = await storage.get(K_SAVE);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s && s.v === 1 && s.state && s.state.phase !== 'gameOver' ? s : null;
  } catch { return null; }
}
export function clearSavedGame() { clearTimeout(saveTimer); return storage.remove(K_SAVE); }
