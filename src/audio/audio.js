// All game audio is synthesised at runtime with the Web Audio API — original,
// licence-free and zero download.
//
// Music: a small step sequencer plays an original, seamlessly looping
// 8-bar arrangement (drums, bass, chord stabs, arpeggio, lead hook).
// The scheduler runs on the audio clock with look-ahead, so the loop has no
// seams, and switching screens only swaps the arrangement at the next bar —
// the music never restarts from silence when you navigate.
import { store } from '../core/store.js';

let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let musicTimer = null, step = 0, nextNoteTime = 0;
let musicMode = null, pendingMode = null;
const lastPlayed = {};

function ctx() {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  master = ac.createGain(); master.gain.value = 0.9;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
  master.connect(comp); comp.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.6; sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
  const len = ac.sampleRate;
  noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}

/** Must be called from a user gesture once (browsers block autoplay). */
export function unlockAudio() {
  const a = ctx();
  if (a && a.state === 'suspended') a.resume();
  applySettings();
}

export function applySettings() {
  if (!ac) return;
  const s = store.get().settings;
  const mv = s.music ? 0.42 * (s.musicVol ?? 0.6) : 0;
  const sv = s.sfx ? 0.75 * (s.sfxVol ?? 0.8) : 0;
  musicBus.gain.setTargetAtTime(mv, ac.currentTime, 0.15);
  sfxBus.gain.setTargetAtTime(sv, ac.currentTime, 0.05);
  if (musicMode && !musicTimer) startScheduler();
}

function tone({ f = 440, f2 = null, type = 'sine', dur = 0.15, vol = 0.3, attack = 0.005, delay = 0, bus = null, at = null }) {
  const a = ctx(); if (!a) return;
  const t0 = at ?? a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(bus || sfxBus);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.2, vol = 0.2, filter = 1200, q = 1, type = 'bandpass', delay = 0, sweep = null, bus = null, at = null }) {
  const a = ctx(); if (!a) return;
  const t0 = at ?? a.currentTime + delay;
  const src = a.createBufferSource(); src.buffer = noiseBuf;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(filter, t0); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(bus || sfxBus);
  src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.02);
}

const SFX = {
  tap: () => tone({ f: 660, f2: 880, type: 'triangle', dur: 0.07, vol: 0.18 }),
  select: () => tone({ f: 520, f2: 700, type: 'triangle', dur: 0.08, vol: 0.2 }),
  send: () => { noise({ dur: 0.18, vol: 0.12, filter: 900, sweep: 2600 }); tone({ f: 300, f2: 520, type: 'sine', dur: 0.14, vol: 0.12 }); },
  deploy: () => tone({ f: 900 + Math.random() * 200, type: 'triangle', dur: 0.035, vol: 0.05 }),
  hit: () => noise({ dur: 0.07, vol: 0.09, filter: 700, q: 3 }),
  clash: () => { noise({ dur: 0.09, vol: 0.12, filter: 3200, q: 4 }); tone({ f: 1600, f2: 900, type: 'square', dur: 0.06, vol: 0.04 }); },
  strike: () => { noise({ dur: 0.04, vol: 0.08, filter: 4200 + Math.random() * 1500, q: 8 }); },
  death: () => tone({ f: 520, f2: 180, type: 'triangle', dur: 0.12, vol: 0.07 }),
  capture: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.22, vol: 0.2, delay: i * 0.07 })),
  enemyCapture: () => [392, 330].forEach((f, i) => tone({ f, type: 'sine', dur: 0.25, vol: 0.12, delay: i * 0.09 })),
  lost: () => [392, 311, 247].forEach((f, i) => tone({ f, type: 'sawtooth', dur: 0.25, vol: 0.08, delay: i * 0.1 })),
  reinforce: () => tone({ f: 740, f2: 990, type: 'sine', dur: 0.08, vol: 0.06 }),
  upgrade: () => [440, 554, 659, 880, 1109].forEach((f, i) => tone({ f, type: 'square', dur: 0.12, vol: 0.07, delay: i * 0.05 })),
  burst: () => { tone({ f: 200, f2: 1600, type: 'sawtooth', dur: 0.45, vol: 0.1 }); noise({ dur: 0.5, vol: 0.12, filter: 500, sweep: 6000 }); tone({ f: 1320, type: 'triangle', dur: 0.4, vol: 0.12, delay: 0.3 }); },
  powerup: () => [880, 1175, 1568].forEach((f, i) => tone({ f, type: 'sine', dur: 0.25, vol: 0.14, delay: i * 0.06 })),
  rapid: () => [600, 700, 800, 900, 1000, 1100].forEach((f, i) => tone({ f, type: 'square', dur: 0.05, vol: 0.05, delay: i * 0.035 })),
  tankBoost: () => { tone({ f: 80, f2: 160, type: 'sawtooth', dur: 0.5, vol: 0.14 }); tone({ f: 600, f2: 1200, type: 'triangle', dur: 0.3, vol: 0.08, delay: 0.2 }); },
  reinforcePower: () => { [523, 784, 1047].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.2, vol: 0.13, delay: i * 0.05 })); noise({ dur: 0.25, vol: 0.06, filter: 2000 }); },
  shield: () => { tone({ f: 300, f2: 900, type: 'sine', dur: 0.35, vol: 0.18 }); tone({ f: 450, f2: 1350, type: 'sine', dur: 0.35, vol: 0.1, delay: 0.04 }); },
  shieldPop: () => { noise({ dur: 0.2, vol: 0.15, filter: 3000, sweep: 800 }); },
  warp: () => { tone({ f: 1200, f2: 300, type: 'sine', dur: 0.2, vol: 0.08 }); },
  tankMove: () => { noise({ dur: 0.6, vol: 0.14, filter: 140, q: 3, type: 'lowpass' }); tone({ f: 55, f2: 70, type: 'sawtooth', dur: 0.6, vol: 0.06 }); },
  tankShot: () => { noise({ dur: 0.25, vol: 0.22, filter: 400, type: 'lowpass', sweep: 120 }); tone({ f: 140, f2: 50, type: 'sine', dur: 0.2, vol: 0.18 }); },
  tankCapture: () => { tone({ f: 70, f2: 110, type: 'sawtooth', dur: 0.4, vol: 0.12 }); [392, 523, 659].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.15 + i * 0.06 })); },
  tankDestroyed: () => { noise({ dur: 0.7, vol: 0.3, filter: 600, type: 'lowpass', sweep: 80 }); tone({ f: 90, f2: 30, type: 'sine', dur: 0.6, vol: 0.25 }); },
  coin: () => { tone({ f: 1318, type: 'square', dur: 0.06, vol: 0.06 }); tone({ f: 1760, type: 'square', dur: 0.12, vol: 0.06, delay: 0.06 }); },
  buy: () => { [784, 988, 1175, 1568].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.16, vol: 0.14, delay: i * 0.06 })); },
  deny: () => tone({ f: 220, f2: 180, type: 'square', dur: 0.15, vol: 0.08 }),
  victory: () => {
    const notes = [523, 659, 784, 1047, 784, 1047, 1319];
    notes.forEach((f, i) => tone({ f, type: 'triangle', dur: 0.3, vol: 0.18, delay: i * 0.12 }));
    [262, 330, 392].forEach((f) => tone({ f, type: 'sine', dur: 1.4, vol: 0.1, delay: 0.84 }));
  },
  defeat: () => [440, 415, 392, 330].forEach((f, i) => tone({ f, type: 'triangle', dur: 0.45, vol: 0.14, delay: i * 0.22 })),
  tear: () => { noise({ dur: 0.35, vol: 0.28, filter: 2500, q: 0.7, sweep: 6000 }); noise({ dur: 0.2, vol: 0.15, filter: 800, delay: 0.05 }); },
  tearTick: () => noise({ dur: 0.04, vol: 0.08, filter: 3500, q: 1 }),
  reveal: () => {
    [523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone({ f, type: 'sine', dur: 1.2, vol: 0.09, delay: i * 0.08 }));
    noise({ dur: 1.2, vol: 0.06, filter: 6000, type: 'highpass' });
  },
};

/** Play a named effect (throttled per name so swarms do not get loud). */
export function sfx(name, minGap = 0.03) {
  const st = store.get().settings;
  if (!st.sfx || (st.sfxVol ?? 0.8) <= 0) return;
  const a = ctx(); if (!a || a.state !== 'running') return;
  const now = a.currentTime;
  if (lastPlayed[name] && now - lastPlayed[name] < minGap) return;
  lastPlayed[name] = now;
  SFX[name]?.();
}

// ---------- music: original 8-bar loop ----------
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// A minor → F → C → G (i–VI–III–VII), twice; second half lifts the melody.
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const BASS = [45, 41, 36, 43];
// lead hook, one entry per 8th note across 2 bars (null = rest)
const HOOK_A = [76, null, 74, 76, 79, null, 76, 74, 72, null, 69, 72, 74, null, null, null];
const HOOK_B = [79, null, 81, 79, 76, null, 74, 76, 72, 74, 76, null, 79, null, 81, null];
const ARRANGE = {
  // bpm, which layers play
  menu:   { bpm: 100, kick: [0, 8], snare: [], hat: 0.5, arp: true, lead: true, stab: false, leadVol: 0.05 },
  battle: { bpm: 124, kick: [0, 4, 8, 12], snare: [4, 12], hat: 1, arp: true, lead: true, stab: true, leadVol: 0.06 },
};

function startScheduler() {
  if (!ac || musicTimer) return;
  nextNoteTime = ac.currentTime + 0.12;
  musicTimer = setInterval(scheduleMusic, 100);
}

function scheduleMusic() {
  if (!ac) return;
  while (nextNoteTime < ac.currentTime + 0.35) {
    // arrangement swaps only on bar lines → no audible restart between screens
    if (step % 16 === 0 && pendingMode !== musicMode) { musicMode = pendingMode; }
    const arr = ARRANGE[musicMode];
    const sixteenth = 60 / (arr?.bpm || 110) / 4;
    if (arr) playStep(arr, step, nextNoteTime, sixteenth);
    nextNoteTime += sixteenth;
    step = (step + 1) % (16 * 8); // 8-bar loop
  }
  if (!musicMode && !pendingMode) { clearInterval(musicTimer); musicTimer = null; }
}

function playStep(arr, st, t, six) {
  const bar = Math.floor(st / 16), s16 = st % 16;
  const chord = CHORDS[bar % 4];
  const bus = musicBus;
  // drums
  if (arr.kick.includes(s16)) { tone({ f: 150, f2: 45, type: 'sine', dur: 0.22, vol: 0.55, at: t, bus }); }
  if (arr.snare.includes(s16)) { noise({ dur: 0.14, vol: 0.18, filter: 1800, q: 0.8, at: t, bus }); tone({ f: 220, f2: 140, type: 'triangle', dur: 0.08, vol: 0.08, at: t, bus }); }
  if (arr.hat && s16 % 2 === 0) noise({ dur: 0.035, vol: s16 % 4 === 2 ? 0.07 * arr.hat : 0.035 * arr.hat, filter: 9000, type: 'highpass', at: t, bus });
  // bass: driving 8ths on the root, octave pop on the off-beat
  if (s16 % 2 === 0) {
    const n = BASS[bar % 4] + (s16 % 8 === 6 ? 12 : 0);
    tone({ f: midi(n), type: 'triangle', dur: six * 1.7, vol: 0.22, attack: 0.01, at: t, bus });
  }
  // chord stabs on the "and" of 2 and 4 (battle)
  if (arr.stab && (s16 === 6 || s16 === 14)) chord.forEach((n) => tone({ f: midi(n + 12), type: 'square', dur: six * 1.2, vol: 0.025, at: t, bus }));
  // soft pad at bar start
  if (s16 === 0) chord.forEach((n) => tone({ f: midi(n), type: 'sine', dur: six * 15, vol: 0.04, attack: 0.25, at: t, bus }));
  // arpeggio 16ths
  if (arr.arp && s16 % 2 === 1) {
    const n = chord[(s16 >> 1) % 3] + 12 + ((s16 >> 3) % 2) * 12;
    tone({ f: midi(n), type: 'triangle', dur: six * 0.9, vol: 0.035, at: t, bus });
  }
  // lead hook in 8ths, A-section bars 0–3, B-section bars 4–7
  if (arr.lead && s16 % 2 === 0) {
    const hook = bar < 4 ? HOOK_A : HOOK_B;
    const n = hook[((bar % 2) * 8) + (s16 >> 1)];
    if (n) tone({ f: midi(n), type: 'square', dur: six * 1.8, vol: arr.leadVol, attack: 0.01, at: t, bus });
  }
}

/** Choose the music for the current screen ('menu' | 'battle' | null for silence). */
export function setMusic(mode) {
  pendingMode = mode;
  if (!musicMode && mode) { musicMode = mode; step = 0; }
  if (!ac) return;
  if (mode && !musicTimer) startScheduler();
}

export function stopMusic() { setMusic(null); }
