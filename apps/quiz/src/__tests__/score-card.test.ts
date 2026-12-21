import { afterEach, describe, expect, it, vi } from 'vitest';

import { shareOrDownloadScoreCard, wrapText } from '../utils/score-card';

const SAMPLE_PAYLOAD = {
  accuracyPct: 90,
  dateLabel: '21/12/2026',
  labels: {
    accuracy: 'Accuracy',
    score: 'Score',
    time: 'Time',
  },
  maxScore: 10,
  score: 9,
  timeText: '02:30',
  title: 'Test Score Card',
};

function makeMeasureCtx(charWidth = 10) {
  return {
    measureText: (text: string) => ({ width: text.length * charWidth }),
  } as unknown as Pick<CanvasRenderingContext2D, 'measureText'>;
}

describe('score-card helper', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fills the final line and ellipsizes overflow instead of dropping words after line 1', () => {
    const ctx = makeMeasureCtx(10);
    // maxWidth 100 fits 10 chars per line
    const wrapped = wrapText(ctx, 'AAA BBB CCC DDD EEE FFF', 100, 2);
    expect(wrapped).toHaveLength(2);
    expect(wrapped[0]).toBe('AAA BBB');
    expect(wrapped[1]).toBe('CCC DDD…');

    const exact = wrapText(ctx, 'AAA BBB CCC DDD', 100, 2);
    expect(exact).toEqual(['AAA BBB', 'CCC DDD']);
  });

  it('wraps space-free Chinese titles by character instead of truncating on line 1', () => {
    const ctx = makeMeasureCtx(10);
    // maxWidth 60 fits 6 chars per line
    const exact = wrapText(ctx, '初级汉语综合模拟测试题库', 60, 2);
    expect(exact).toEqual(['初级汉语综合', '模拟测试题库']);

    const overflow = wrapText(ctx, '初级汉语综合模拟测试题库大全', 60, 2);
    expect(overflow).toEqual(['初级汉语综合', '模拟测试题…']);
  });

  it('returns cancelled when the OS share sheet is aborted', async () => {
    const fakeCtx = {
      arcTo: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fill: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 10 }),
      moveTo: vi.fn(),
      stroke: vi.fn(),
    };
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      if (tag === 'canvas') {
        return {
          getContext: () => fakeCtx,
          height: 0,
          toBlob: (cb: (b: Blob | null) => void) =>
            cb(new Blob(['png'], { type: 'image/png' })),
          width: 0,
        } as unknown as HTMLCanvasElement;
      }
      return origCreate(tag);
    });

    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: vi
        .fn()
        .mockRejectedValue(new DOMException('aborted', 'AbortError')),
    });

    const outcome = await shareOrDownloadScoreCard(SAMPLE_PAYLOAD);
    expect(outcome).toBe('cancelled');
  });
});
