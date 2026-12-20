const SOUND_MUTED_KEY = 'operon-quiz-sound-muted';

type AudioContextConstructor = new () => AudioContext;

interface ToneSpec {
  delay?: number;
  duration: number;
  frequency: number;
  frequencyEnd?: number;
  gain: number;
  type?: OscillatorType;
}

let audioCtx: AudioContext | null = null;

function resolveAudioContextCtor(): AudioContextConstructor | null {
  if (globalThis.window === undefined) return null;
  const win = globalThis.window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function getAudioContext(): AudioContext | null {
  const Ctor = resolveAudioContextCtor();
  if (!Ctor) return null;
  try {
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTones(tones: readonly ToneSpec[]) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const baseTime = ctx.currentTime;
    for (const tone of tones) {
      const start = baseTime + (tone.delay ?? 0);
      const end = start + tone.duration;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = tone.type ?? 'triangle';
      osc.frequency.setValueAtTime(tone.frequency, start);
      if (tone.frequencyEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(tone.frequencyEnd, end);
      }

      // Soft attack avoids clicks; exponential ramp gives a snappy, natural decay.
      const peak = Math.max(0.001, tone.gain);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    }
  } catch {
    // Ignore audio errors on restricted or headless browsers.
  }
}

export function isSoundEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(SOUND_MUTED_KEY) !== '1';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    if (enabled) {
      globalThis.localStorage?.removeItem(SOUND_MUTED_KEY);
    } else {
      globalThis.localStorage?.setItem(SOUND_MUTED_KEY, '1');
    }
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

export function toggleSound(): boolean {
  const next = !isSoundEnabled();
  setSoundEnabled(next);
  if (next) {
    playSelect();
  }
  return next;
}

/** Subtle crisp tap when picking an option. */
export function playSelect(): void {
  playTones([
    {
      duration: 0.055,
      frequency: 520,
      frequencyEnd: 640,
      gain: 0.05,
      type: 'sine',
    },
  ]);
}

/** Lively upward two-note chime when advancing to the next question. */
export function playNext(): void {
  playTones([
    {
      duration: 0.095,
      frequency: 587.33,
      frequencyEnd: 783.99,
      gain: 0.11,
      type: 'triangle',
    },
    {
      delay: 0.055,
      duration: 0.15,
      frequency: 1046.5,
      gain: 0.08,
      type: 'sine',
    },
  ]);
}

/** Bright ascending triad chime for a correct answer. */
export function playCorrect(): void {
  playTones([
    {
      delay: 0,
      duration: 0.12,
      frequency: 523.25,
      gain: 0.1,
      type: 'triangle',
    },
    {
      delay: 0.055,
      duration: 0.14,
      frequency: 659.25,
      gain: 0.1,
      type: 'triangle',
    },
    {
      delay: 0.11,
      duration: 0.22,
      frequency: 783.99,
      gain: 0.09,
      type: 'sine',
    },
  ]);
}

/** Soft low double-tone for an incorrect answer. */
export function playWrong(): void {
  playTones([
    {
      delay: 0,
      duration: 0.13,
      frequency: 311.13,
      frequencyEnd: 277.18,
      gain: 0.08,
      type: 'triangle',
    },
    {
      delay: 0.1,
      duration: 0.18,
      frequency: 246.94,
      frequencyEnd: 220,
      gain: 0.07,
      type: 'sine',
    },
  ]);
}

/** Upbeat four-note arpeggio when completing a quiz session. */
export function playComplete(): void {
  playTones([
    {
      delay: 0,
      duration: 0.13,
      frequency: 523.25,
      gain: 0.1,
      type: 'triangle',
    },
    {
      delay: 0.07,
      duration: 0.13,
      frequency: 659.25,
      gain: 0.1,
      type: 'triangle',
    },
    {
      delay: 0.14,
      duration: 0.14,
      frequency: 783.99,
      gain: 0.1,
      type: 'triangle',
    },
    {
      delay: 0.21,
      duration: 0.28,
      frequency: 1046.5,
      gain: 0.11,
      type: 'sine',
    },
  ]);
}

/** Test-only helper to clear the cached AudioContext between test cases. */
export function resetSoundContextForTests(): void {
  audioCtx = null;
}
