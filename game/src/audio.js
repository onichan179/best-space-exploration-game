// Tiny WebAudio synth: no audio files, every sound is an oscillator or filtered noise
// made here. The engine hum follows the throttle, the scan ticks while the beam runs,
// and discoveries chime. Nothing is created until the player first interacts, so the
// page stays silent on load.

let context = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;
let scanTickTimer = 0;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') void context.resume();
    return;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(context.destination);
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 42;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
  } catch {
    context = null;
  }
}

/** The engine hum follows thrust: louder and higher while burning, silent while coasting. */
export function setEngine(thrusting, speedRatio) {
  if (!context || !engineGain) return;
  const target = thrusting ? 0.05 + speedRatio * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
  engineOsc.frequency.setTargetAtTime(42 + speedRatio * 50, context.currentTime, 0.1);
}

function blip(freq, dur, type, vol, when = 0) {
  if (!context || !master) return;
  const t = context.currentTime + when;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A soft tick while the scan beam runs; the caller paces it. */
export function playScanTick(dt) {
  scanTickTimer -= dt;
  if (scanTickTimer <= 0) {
    scanTickTimer = 0.22;
    blip(1150, 0.06, 'sine', 0.12);
  }
}

/** Discovery chime: two rising notes when a survey or anomaly lands. */
export function playDiscovery() {
  blip(523, 0.16, 'sine', 0.22);
  blip(784, 0.24, 'sine', 0.22, 0.1);
  blip(1047, 0.3, 'sine', 0.16, 0.2);
}

/** A warm two-note latch when the ship docks. */
export function playDock() {
  blip(392, 0.18, 'triangle', 0.2);
  blip(587, 0.26, 'triangle', 0.2, 0.12);
}

/** A low thud for a hull knock. */
export function playBump() {
  blip(90, 0.18, 'square', 0.18);
}

/** A short warning blip when fuel runs low. */
export function playFuelWarning() {
  blip(220, 0.12, 'square', 0.14);
  blip(220, 0.12, 'square', 0.14, 0.16);
}

/** The mission-complete fanfare: four notes up the scale. */
export function playComplete() {
  blip(523, 0.2, 'sine', 0.22);
  blip(659, 0.2, 'sine', 0.22, 0.14);
  blip(784, 0.2, 'sine', 0.22, 0.28);
  blip(1047, 0.45, 'sine', 0.22, 0.42);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
