// Procedural Web Audio sound synthesizer (zero external audio files).

let audioCtx = null;

function ensureContext(muted) {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freqStart, freqEnd, duration, type, gainPeak, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSound(kind, muted = false) {
  const ctx = ensureContext(muted);
  if (!ctx) return;

  if (kind === 'play') {
    playTone(ctx, 260, 440, 0.09, 'triangle', 0.12);
    playTone(ctx, 520, 680, 0.07, 'sine', 0.06, 0.02);
  } else if (kind === 'combo') {
    playTone(ctx, 523.25, 659.25, 0.14, 'triangle', 0.11, 0);
    playTone(ctx, 659.25, 783.99, 0.16, 'sine', 0.11, 0.07);
    playTone(ctx, 1046.5, 1318.5, 0.22, 'sine', 0.09, 0.14);
  } else if (kind === 'cycle') {
    playTone(ctx, 340, 220, 0.08, 'sine', 0.08);
    playTone(ctx, 240, 390, 0.09, 'triangle', 0.08, 0.06);
  } else if (kind === 'clash') {
    playTone(ctx, 170, 58, 0.2, 'sawtooth', 0.13);
    playTone(ctx, 420, 140, 0.14, 'triangle', 0.09, 0.02);
  } else if (kind === 'block') {
    playTone(ctx, 440, 290, 0.12, 'square', 0.07);
  } else if (kind === 'deal') {
    playTone(ctx, 300, 520, 0.06, 'sine', 0.06);
  } else if (kind === 'victory') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => playTone(ctx, n, n * 1.02, 0.26, 'triangle', 0.11, idx * 0.09));
  } else if (kind === 'defeat') {
    const notes = [349.23, 311.13, 261.63, 196.0];
    notes.forEach((n, idx) => playTone(ctx, n, n * 0.96, 0.28, 'sawtooth', 0.08, idx * 0.11));
  }
}
