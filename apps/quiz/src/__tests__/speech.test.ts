import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  cleanSpeechText,
  detectSpeechLang,
  pickSpeechVoice,
  speakText,
  stopSpeech,
} from '../utils/speech';

describe('speech helpers', () => {
  afterEach(() => {
    stopSpeech();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('detects Vietnamese diacritics regardless of UI locale', () => {
    expect(
      detectSpeechLang('Đếm nhanh xem có bao nhiêu quả dâu', 'en-US'),
    ).toBe('vi-VN');
    expect(detectSpeechLang('What is the output of Java main?', 'en-US')).toBe(
      'en-US',
    );
    expect(detectSpeechLang('2 + 3 = ?', 'vi-VN')).toBe('vi-VN');
  });

  it('cleans markdown backticks and extra whitespace', () => {
    expect(cleanSpeechText('Thay thế `PermGen`   bằng gì?')).toBe(
      'Thay thế PermGen bằng gì?',
    );
  });

  it('prefers exact BCP-47 voice match before language prefix fallback', () => {
    const voices = [
      { lang: 'en-US', name: 'English US' },
      { lang: 'vi', name: 'Generic VI' },
      { lang: 'vi-VN', name: 'HoaiMy' },
    ] as SpeechSynthesisVoice[];

    expect(pickSpeechVoice(voices, 'vi-VN')?.name).toBe('HoaiMy');
    expect(
      pickSpeechVoice(
        voices.filter((v) => v.lang !== 'vi-VN'),
        'vi-VN',
      )?.name,
    ).toBe('Generic VI');
    expect(pickSpeechVoice(voices, 'ja-JP')).toBeUndefined();
  });

  it('defers speakText briefly right after stopSpeech so browsers do not drop the next question', () => {
    vi.useFakeTimers();
    const speak = vi.fn();
    const cancel = vi.fn();
    const resume = vi.fn();
    const getVoices = vi.fn(() => [{ lang: 'vi-VN', name: 'HoaiMy' }]);

    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: unknown = null;
      private listeners = new Map<string, Set<EventListener>>();
      constructor(text: string) {
        this.text = text;
      }
      addEventListener(type: string, fn: EventListener) {
        const set = this.listeners.get(type) ?? new Set();
        set.add(fn);
        this.listeners.set(type, set);
      }
      removeEventListener(type: string, fn: EventListener) {
        this.listeners.get(type)?.delete(fn);
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        getVoices,
        pending: false,
        resume,
        speaking: false,
      },
    });
    Object.assign(window.speechSynthesis, { speak });

    stopSpeech();
    expect(cancel).toHaveBeenCalledTimes(1);

    const started = speakText('Câu hỏi số 2', 'vi-VN');
    expect(started).toBe(true);
    expect(speak).not.toHaveBeenCalled();

    vi.advanceTimersByTime(75);
    expect(speak).toHaveBeenCalledTimes(1);
    expect((speak.mock.calls[0]?.[0] as MockUtterance | undefined)?.text).toBe(
      'Câu hỏi số 2',
    );
  });
});
