// Web-Audio based sound + music. Buffers are decoded lazily after the first user gesture (iOS/Android autoplay rules).
import { audioPaths, AUDIO_ROOTS } from './assets.js';

class AudioManager {
  constructor() {
    this.ctx = null; this.buffers = new Map(); this.loading = new Map();
    this.sfxOn = true; this.musicOn = true; this.voicesOn = true;
    this.musicSrc = null; this.suspended = false;
  }
  setPrefs({ sfx, music, voices }) {
    this.sfxOn = sfx; this.voicesOn = voices;
    const wasMusic = this.musicOn; this.musicOn = music;
    if (this.ctx) { if (music && !wasMusic) this.startMusic(); if (!music) this.stopMusic(); }
  }
  /** Call from a user gesture. */
  async unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.22; this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended' && !this.suspended) { try { await this.ctx.resume(); } catch { /* ignore */ } }
    if (this.musicOn) this.startMusic();
  }
  async buffer(name) {
    if (this.buffers.has(name)) return this.buffers.get(name);
    if (this.loading.has(name)) return this.loading.get(name);
    const rel = audioPaths()[name];
    if (!rel || !this.ctx) return null;
    const p = (async () => {
      for (const root of AUDIO_ROOTS) {
        try {
          const r = await fetch(root + rel);
          if (!r.ok) continue;
          const data = await r.arrayBuffer();
          const buf = await new Promise((res, rej) => this.ctx.decodeAudioData(data, res, rej));
          this.buffers.set(name, buf);
          return buf;
        } catch { /* try next root */ }
      }
      return null;
    })();
    this.loading.set(name, p);
    return p;
  }
  preload(names) { return Promise.all(names.map((n) => this.buffer(n))); }
  async play(name, { vol = 1, rate = 1, voice = false } = {}) {
    if (!this.ctx || this.suspended) return;
    if (voice ? !this.voicesOn : !this.sfxOn) return;
    const buf = await this.buffer(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(this.sfxGain); src.start();
  }
  async startMusic() {
    if (!this.ctx || this.musicSrc || !this.musicOn) return;
    const buf = await this.buffer('music');
    if (!buf || this.musicSrc || !this.musicOn) return;
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(this.musicGain); src.start();
    this.musicSrc = src;
  }
  stopMusic() { try { this.musicSrc?.stop(); } catch { /* ignore */ } this.musicSrc = null; }
  setActive(active) {
    if (!this.ctx) return;
    this.suspended = !active;
    if (active) this.ctx.resume?.().catch(() => {}); else this.ctx.suspend?.().catch(() => {});
  }
}
export const audio = new AudioManager();
export const sfx = (name, opts) => audio.play(name, opts);
