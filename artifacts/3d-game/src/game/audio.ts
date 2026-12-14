export type GameSound =
  | 'step'
  | 'jetpack'
  | 'mine'
  | 'scan'
  | 'engine'
  | 'warp'
  | 'sentinel'
  | 'pickup';

type AudioContextWithWebkit = typeof window & {
  webkitAudioContext?: typeof AudioContext;
};

let context: AudioContext | null = null;
let master: GainNode | null = null;
let ambientGain: GainNode | null = null;
let engineGain: GainNode | null = null;
let currentVolume = 0.55;
let ambienceStarted = false;
let engineOscillator: OscillatorNode | null = null;
let lastFootstepAt = -Infinity;

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const AudioContextConstructor = window.AudioContext ?? (window as AudioContextWithWebkit).webkitAudioContext;
    if (!AudioContextConstructor) return null;
    context = new AudioContextConstructor();
    master = context.createGain();
    master.gain.value = currentVolume;
    master.connect(context.destination);
  }
  return context;
}

export function setAudioVolume(volume: number) {
  currentVolume = Math.max(0, Math.min(1, volume));
  if (master && context) {
    master.gain.setTargetAtTime(currentVolume, context.currentTime, 0.04);
  }
}

export function unlockGameAudio() {
  const audio = ensureContext();
  if (!audio || !master) return;
  void audio.resume();
  if (ambienceStarted) return;
  ambienceStarted = true;

  const pad = audio.createGain();
  pad.gain.value = 0.035;
  pad.connect(master);
  [55, 82.41, 110].forEach((frequency, index) => {
    const oscillator = audio.createOscillator();
    oscillator.type = index === 2 ? 'sine' : 'triangle';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = index * 4 - 4;
    oscillator.connect(pad);
    oscillator.start();
  });
  ambientGain = pad;
}

function tone(frequencies: number[], duration: number, wave: OscillatorType = 'sine', level = 0.15, endFrequency?: number) {
  const audio = ensureContext();
  if (!audio || !master) return;
  void audio.resume();
  const now = audio.currentTime;
  const voice = audio.createOscillator();
  const envelope = audio.createGain();
  voice.type = wave;
  voice.frequency.setValueAtTime(frequencies[0] ?? 220, now);
  if (frequencies.length > 1) {
    frequencies.slice(1).forEach((frequency, index) => {
      voice.frequency.setValueAtTime(frequency, now + ((index + 1) / frequencies.length) * duration);
    });
  }
  if (endFrequency) voice.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.001, level), now + 0.025);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  voice.connect(envelope);
  envelope.connect(master);
  voice.start(now);
  voice.stop(now + duration + 0.03);
}

export function playGameSound(sound: GameSound) {
  unlockGameAudio();
  switch (sound) {
    case 'step':
      if (audioStepThrottled()) break;
      tone([105], 0.07, 'triangle', 0.035, 68);
      break;
    case 'jetpack':
      tone([115, 235], 0.34, 'sawtooth', 0.09, 74);
      break;
    case 'mine':
      tone([780, 420, 155], 0.2, 'sawtooth', 0.08, 90);
      break;
    case 'scan':
      tone([480, 720, 1080], 0.42, 'sine', 0.09);
      break;
    case 'engine':
      if (engineGain && context) {
        engineGain.gain.setTargetAtTime(0.015, context.currentTime, 0.35);
      } else if (context && master) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 43;
        gain.gain.value = 0.015;
        oscillator.connect(gain);
        gain.connect(master);
        oscillator.start();
        engineOscillator = oscillator;
        engineGain = gain;
      }
      break;
    case 'warp':
      tone([130, 260, 520], 1.25, 'sawtooth', 0.12, 950);
      break;
    case 'sentinel':
      tone([880, 520, 880], 0.55, 'square', 0.08);
      break;
    case 'pickup':
      tone([520, 780, 1040], 0.26, 'triangle', 0.07);
      break;
  }
}

export function stopShipEngine() {
  if (engineGain && context) {
    engineGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.2);
    try {
      engineOscillator?.stop(context.currentTime + 0.8);
    } catch {
      // The oscillator may already be scheduled to stop.
    }
    engineOscillator = null;
    engineGain = null;
  }
  if (ambientGain && context) ambientGain.gain.setTargetAtTime(0.02, context.currentTime, 0.4);
}

function audioStepThrottled() {
  const now = context?.currentTime ?? 0;
  if (now - lastFootstepAt < 0.14) return true;
  lastFootstepAt = now;
  return false;
}
