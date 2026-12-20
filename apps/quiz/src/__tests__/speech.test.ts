import { describe, expect, it } from 'vitest';

import {
  cleanSpeechText,
  detectSpeechLang,
  pickSpeechVoice,
} from '../utils/speech';

describe('speech helpers', () => {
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
});
