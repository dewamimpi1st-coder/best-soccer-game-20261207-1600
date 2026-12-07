// Kickoff Kings — sound: every effect is synthesized with WebAudio.
// No audio files are shipped; nothing is fetched.

let ctx = null;
let muted = false;
let crowdGain = null;

/** Create the audio context on the first user gesture (browsers require it). */
export function ensureAudio() {
  if (ctx !== null) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    crowdGain.connect(ctx.destination);
    // A low bed of crowd murmur that swells after goals.
    startCrowdBed();
  } catch {
    ctx = null;
  }
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (crowdGain && ctx) crowdGain.gain.setTargetAtTime(muted ? 0 : 0.05, ctx.currentTime, 0.1);
  return muted;
}

/** A looped, filtered noise bed: the crowd's murmur. */
function startCrowdBed() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.35;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.6;
  const g = ctx.createGain();
  g.gain.value = 0.35;
  src.connect(filter);
  filter.connect(g);
  g.connect(crowdGain);
  src.start();
}

/** Swell the crowd bed for `seconds` (a goal celebration). */
export function crowdCheer(seconds = 2.2) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setTargetAtTime(0.5, t, 0.05);
  crowdGain.gain.setTargetAtTime(0.05, t + seconds, 0.8);
}

/** A short thump: a kicked ball. Power 0..1 sets the pitch and volume. */
export function kickSound(power = 0.5) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(170 + power * 60, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.1);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.35 + power * 0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.14);
}

/** A referee's whistle: `blasts` short peeps. */
export function whistleSound(blasts = 1) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  for (let b = 0; b < blasts; b++) {
    const t = t0 + b * 0.24;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, t);
    osc.frequency.linearRampToValueAtTime(2150, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.setValueAtTime(0.12, t + 0.13);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}

/** A soft UI click. */
export function clickSound() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = 660;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.08);
}
