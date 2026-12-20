import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  isSoundEnabled,
  playComplete,
  playCorrect,
  playNext,
  playSelect,
  playWrong,
  resetSoundContextForTests,
  setSoundEnabled,
  toggleSound,
} from '../utils/sound';

interface FakeOsc {
  connect: ReturnType<typeof vi.fn>;
  frequency: {
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    setValueAtTime: ReturnType<typeof vi.fn>;
  };
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  type: OscillatorType;
}

describe('quiz sound utility', () => {
  let createdOscillators: FakeOsc[];
  let resumeSpy: ReturnType<typeof vi.fn>;
  let storageData: Map<string, string>;

  beforeEach(() => {
    createdOscillators = [];
    storageData = new Map();
    resumeSpy = vi.fn().mockResolvedValue(undefined);
    resetSoundContextForTests();

    vi.stubGlobal('localStorage', {
      clear: () => storageData.clear(),
      getItem: (key: string) => storageData.get(key) ?? null,
      key: (idx: number) => [...storageData.keys()][idx] ?? null,
      get length() {
        return storageData.size;
      },
      removeItem: (key: string) => {
        storageData.delete(key);
      },
      setItem: (key: string, value: string) => {
        storageData.set(key, String(value));
      },
    });

    class FakeAudioContext {
      currentTime = 1;
      destination = {};
      resume = resumeSpy;
      state = 'suspended';

      createGain() {
        return {
          connect: vi.fn(),
          gain: {
            exponentialRampToValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            setValueAtTime: vi.fn(),
          },
        };
      }

      createOscillator() {
        const osc: FakeOsc = {
          connect: vi.fn(),
          frequency: {
            exponentialRampToValueAtTime: vi.fn(),
            setValueAtTime: vi.fn(),
          },
          start: vi.fn(),
          stop: vi.fn(),
          type: 'sine',
        };
        createdOscillators.push(osc);
        return osc;
      }
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetSoundContextForTests();
  });

  it('defaults to enabled and persists mute toggle', () => {
    expect(isSoundEnabled()).toBe(true);
    expect(toggleSound()).toBe(false);
    expect(isSoundEnabled()).toBe(false);
    expect(toggleSound()).toBe(true);
    expect(isSoundEnabled()).toBe(true);
  });

  it('synthesizes layered Web Audio tones for each feedback cue', () => {
    playNext();
    expect(resumeSpy).toHaveBeenCalledTimes(1);
    expect(createdOscillators).toHaveLength(2);

    playSelect();
    expect(createdOscillators).toHaveLength(3);

    playCorrect();
    expect(createdOscillators).toHaveLength(6);

    playWrong();
    expect(createdOscillators).toHaveLength(8);

    playComplete();
    expect(createdOscillators).toHaveLength(12);
  });

  it('skips creating oscillators when muted', () => {
    setSoundEnabled(false);
    playNext();
    playCorrect();
    playWrong();
    playComplete();
    playSelect();
    expect(createdOscillators).toHaveLength(0);
  });

  it('silently no-ops when AudioContext is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => playNext()).not.toThrow();
    expect(() => playComplete()).not.toThrow();
  });
});
