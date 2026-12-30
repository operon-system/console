import type { PlayQuestionItem } from '../utils/session';

import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveDefaultQuizLocale } from '../bootstrap';
import QuizFeedbackPanel from '../components/play/QuizFeedbackPanel.vue';
import QuizVoiceGuideDialog from '../components/QuizVoiceGuideDialog.vue';
import {
  buildFeedbackSpeech,
  useQuizSpeech,
} from '../composables/useQuizSpeech';
import { $t } from '../locales';
import * as speechUtils from '../utils/speech';
import {
  cleanSpeechText,
  clearSpeechDiagnostics,
  detectSpeechLang,
  extractHanziText,
  getSpeechDiagnostics,
  needsUserGestureForSpeech,
  pickSpeechVoice,
  speakText,
  splitSpeechSegments,
  stopSpeech,
} from '../utils/speech';

describe('speech helpers', () => {
  afterEach(() => {
    stopSpeech();
    clearSpeechDiagnostics();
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

  it('cleans markdown backticks, math blackboard glyphs, and extra whitespace', () => {
    expect(cleanSpeechText('Thay thế `PermGen`   bằng gì?')).toBe(
      'Thay thế PermGen bằng gì?',
    );
    expect(cleanSpeechText('x ∈ ℝ ⇒ x² ≥ 0')).toBe('x ∈ R , x² ≥ 0');
  });

  it('prefers exact BCP-47 voice match before language prefix fallback', () => {
    const voices = [
      { lang: 'en-US', localService: true, name: 'English US' },
      { lang: 'vi', localService: true, name: 'Generic VI' },
      { lang: 'vi-VN', localService: false, name: 'HoaiMy' },
    ] as SpeechSynthesisVoice[];

    expect(pickSpeechVoice(voices, 'vi-VN')?.name).toBe('HoaiMy');
    expect(pickSpeechVoice(voices, 'vi-VN', true)?.name).toBe('Generic VI');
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
    const getVoices = vi.fn(() => [
      { lang: 'vi-VN', localService: true, name: 'HoaiMy' },
    ]);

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
        paused: false,
        pending: false,
        resume,
        speak,
        speaking: true,
      },
    });

    stopSpeech();
    expect(cancel).toHaveBeenCalledTimes(1);

    const started = speakText('Câu hỏi số 2', 'vi-VN');
    expect(started).toBe(true);
    expect(speak).not.toHaveBeenCalled();

    vi.advanceTimersByTime(110);
    expect(speak).toHaveBeenCalledTimes(1);
    expect((speak.mock.calls[0]?.[0] as MockUtterance | undefined)?.text).toBe(
      'Câu hỏi số 2',
    );
  });

  it('retries with local fallback voice and records diagnostics when online voice fails transiently', () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(200);
    const onlineVoice = {
      lang: 'vi-VN',
      localService: false,
      name: 'HoaiMy Online',
    } as SpeechSynthesisVoice;
    const localVoice = {
      lang: 'vi',
      localService: true,
      name: 'An Local',
    } as SpeechSynthesisVoice;

    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: null | SpeechSynthesisVoice = null;
      private listeners = new Map<string, Set<(event: unknown) => void>>();
      constructor(text: string) {
        this.text = text;
      }
      addEventListener(type: string, fn: (event: unknown) => void) {
        const set = this.listeners.get(type) ?? new Set();
        set.add(fn);
        this.listeners.set(type, set);
      }
      emit(type: string, payload: unknown) {
        for (const fn of this.listeners.get(type) ?? []) {
          fn(payload);
        }
      }
      removeEventListener(type: string, fn: (event: unknown) => void) {
        this.listeners.get(type)?.delete(fn);
      }
    }

    let calls = 0;
    const speak = vi.fn((utt: MockUtterance) => {
      calls += 1;
      if (calls === 1) {
        utt.emit('error', { error: 'synthesis-failed' });
      } else {
        utt.emit('end', {});
      }
    });

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [onlineVoice, localVoice],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });

    const onError = vi.fn();
    const onEnd = vi.fn();
    speakText('Câu hỏi toán', 'vi-VN', onEnd, { onError });
    expect(speak).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();

    vi.advanceTimersByTime(170);
    expect(speak).toHaveBeenCalledTimes(2);
    expect((speak.mock.calls[1]?.[0] as MockUtterance | undefined)?.voice).toBe(
      localVoice,
    );
    expect(onError).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);

    const diag = getSpeechDiagnostics();
    expect(diag.voicesCount).toBe(2);
    expect(diag.viVoiceCount).toBe(2);
    expect(diag.logs.some((entry) => entry.event === 'speak-error')).toBe(true);
    expect(diag.logs.some((entry) => entry.event === 'speak-retry')).toBe(true);
    expect(diag.logs.some((entry) => entry.event === 'speak-end')).toBe(true);
  });

  it('does not cancel or delay speakText when speechSynthesis is idle', () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(200);
    const speak = vi.fn();
    const cancel = vi.fn();

    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
      addEventListener() {}
      removeEventListener() {}
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel,
        getVoices: () => [
          { lang: 'vi-VN', localService: true, name: 'Local VI' },
        ],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });

    stopSpeech();
    expect(cancel).not.toHaveBeenCalled();

    speakText('Xin chao', 'vi-VN');
    expect(speak).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('detects when user activation is required for automatic speech', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      navigator,
      'userActivation',
    );
    try {
      Object.defineProperty(navigator, 'userActivation', {
        configurable: true,
        value: { hasBeenActive: false },
      });
      expect(needsUserGestureForSpeech()).toBe(true);

      Object.defineProperty(navigator, 'userActivation', {
        configurable: true,
        value: { hasBeenActive: true },
      });
      expect(needsUserGestureForSpeech()).toBe(false);

      Object.defineProperty(navigator, 'userActivation', {
        configurable: true,
        value: undefined,
      });
      expect(needsUserGestureForSpeech()).toBe(false);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(navigator, 'userActivation', originalDescriptor);
      } else {
        Reflect.deleteProperty(navigator, 'userActivation');
      }
    }
  });

  it('detects Hanzi, extracts Hanzi for flashcard TTS, and splits mixed Vi/Zh segments', () => {
    expect(detectSpeechLang('你好', 'vi-VN')).toBe('zh-CN');
    expect(detectSpeechLang('Từ 你好 có nghĩa là gì?', 'zh-CN')).toBe('vi-VN');
    expect(extractHanziText('买 (mǎi)')).toBe('买');
    expect(extractHanziText('你好世界 · hello')).toBe('你好世界');
    expect(splitSpeechSegments('Từ 你好 nghĩa là gì?', 'zh-CN')).toEqual([
      { lang: 'vi-VN', text: 'Từ' },
      { lang: 'zh-CN', text: '你好' },
      { lang: 'vi-VN', text: 'nghĩa là gì?' },
    ]);
    expect(splitSpeechSegments('谢谢你', 'vi-VN')).toEqual([
      { lang: 'zh-CN', text: '谢谢你' },
    ]);
  });

  it('speaks mixed Vietnamese and Hanzi segments sequentially with matching voices', () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(200);
    const viVoice = {
      lang: 'vi-VN',
      localService: true,
      name: 'HoaiMy',
    } as SpeechSynthesisVoice;
    const zhVoice = {
      lang: 'zh-CN',
      localService: true,
      name: 'Xiaoxiao',
    } as SpeechSynthesisVoice;

    const spoken: Array<{ lang: string; text: string; voice?: string }> = [];
    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: null | SpeechSynthesisVoice = null;
      private listeners = new Map<string, Set<(event: unknown) => void>>();
      constructor(text: string) {
        this.text = text;
      }
      addEventListener(type: string, fn: (event: unknown) => void) {
        const set = this.listeners.get(type) ?? new Set();
        set.add(fn);
        this.listeners.set(type, set);
      }
      emit(type: string, payload: unknown) {
        for (const fn of this.listeners.get(type) ?? []) {
          fn(payload);
        }
      }
      removeEventListener(type: string, fn: (event: unknown) => void) {
        this.listeners.get(type)?.delete(fn);
      }
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [viVoice, zhVoice],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak: (utt: MockUtterance) => {
          spoken.push({
            lang: utt.lang,
            text: utt.text,
            voice: utt.voice?.name,
          });
          utt.emit('end', {});
        },
        speaking: false,
      },
    });

    const onEnd = vi.fn();
    speakText('Từ 你好 là gì?', 'zh-CN', onEnd);
    expect(spoken).toEqual([
      { lang: 'vi-VN', text: 'Từ', voice: 'HoaiMy' },
      { lang: 'zh-CN', text: '你好', voice: 'Xiaoxiao' },
      { lang: 'vi-VN', text: 'là gì?', voice: 'HoaiMy' },
    ]);
    expect(onEnd).toHaveBeenCalledTimes(1);

    const diag = getSpeechDiagnostics();
    expect(diag.zhVoiceCount).toBe(1);
    expect(diag.matchedZhVoice).toContain('Xiaoxiao');
    vi.unstubAllGlobals();
  });
});

describe('quiz default locale and voice guide UX', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to vi-VN in GMT+7 (-420 min) and en-US otherwise', () => {
    expect(resolveDefaultQuizLocale(-420)).toBe('vi-VN');
    expect(resolveDefaultQuizLocale(0)).toBe('en-US');
    expect(resolveDefaultQuizLocale(480)).toBe('en-US');
  });

  it('shows only the matching OS card and Windows speech settings trigger', () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
    });
    const wrapper = mount(QuizVoiceGuideDialog, {
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          Dialog: { template: '<div><slot /></div>' },
          DialogContent: { template: '<div><slot /></div>' },
          DialogDescription: { template: '<div><slot /></div>' },
          DialogFooter: { template: '<div><slot /></div>' },
          DialogHeader: { template: '<div><slot /></div>' },
          DialogTitle: { template: '<div><slot /></div>' },
        },
      },
      props: { open: true },
    });

    const card = wrapper.get('[data-testid="quiz-voice-guide-card"]');
    expect(card.attributes('data-device')).toBe('windows-other');
    expect(wrapper.find('[data-testid="quiz-open-win-speech"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="quiz-voice-test-btn"]').exists()).toBe(
      true,
    );
  });
});

describe('event-driven speech interruption and feedback', () => {
  afterEach(() => {
    localStorage.clear();
    stopSpeech();
    clearSpeechDiagnostics();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('invalidates an active multi-segment sequence when interrupted by single-segment speech', () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(200);
    const active: Array<{
      emit: (type: string, payload?: unknown) => void;
      text: string;
    }> = [];
    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: null | SpeechSynthesisVoice = null;
      private listeners = new Map<string, Set<(event: unknown) => void>>();
      constructor(text: string) {
        this.text = text;
      }
      addEventListener(type: string, fn: (event: unknown) => void) {
        const set = this.listeners.get(type) ?? new Set();
        set.add(fn);
        this.listeners.set(type, set);
      }
      emit(type: string, payload: unknown = {}) {
        for (const fn of this.listeners.get(type) ?? []) {
          fn(payload);
        }
      }
      removeEventListener(type: string, fn: (event: unknown) => void) {
        this.listeners.get(type)?.delete(fn);
      }
    }

    const speak = vi.fn((utt: MockUtterance) => {
      active.push(utt);
    });
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [
          { lang: 'vi-VN', localService: true, name: 'HoaiMy' },
          { lang: 'zh-CN', localService: true, name: 'Xiaoxiao' },
        ],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });

    const firstOnEnd = vi.fn();
    speakText('Từ 你好 là gì?', 'zh-CN', firstOnEnd);
    expect(active).toHaveLength(1);
    const staleSegment = active[0];
    if (!staleSegment) throw new Error('Expected first utterance');

    const feedbackOnEnd = vi.fn();
    speakText('Chính xác.', 'vi-VN', feedbackOnEnd);
    expect(active).toHaveLength(2);

    // Late end callback from segment 0 must not advance to segment 1 (你好).
    staleSegment.emit('end');
    expect(active).toHaveLength(2);
    expect(firstOnEnd).not.toHaveBeenCalled();

    const feedbackUtt = active[1];
    if (!feedbackUtt) throw new Error('Expected feedback utterance');
    feedbackUtt.emit('end');
    expect(feedbackOnEnd).toHaveBeenCalledTimes(1);
  });

  it('defers speech by requested delayMs to avoid overlapping answer chimes', () => {
    vi.useFakeTimers();
    vi.advanceTimersByTime(200);
    const speak = vi.fn();
    class MockUtterance {
      lang = '';
      rate = 1;
      text: string;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
      addEventListener() {}
      removeEventListener() {}
    }

    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [
          { lang: 'vi-VN', localService: true, name: 'HoaiMy' },
        ],
        paused: false,
        pending: false,
        resume: vi.fn(),
        speak,
        speaking: false,
      },
    });

    speakText('Chính xác.', 'vi-VN', undefined, { delayMs: 320 });
    expect(speak).not.toHaveBeenCalled();

    vi.advanceTimersByTime(310);
    expect(speak).not.toHaveBeenCalled();

    vi.advanceTimersByTime(20);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('maps shuffled optionOrder to displayed letters and skips trace lines in feedback speech', () => {
    const item: PlayQuestionItem = {
      optionOrder: [2, 0, 3, 1],
      question: {
        correctIndices: [0],
        durationSeconds: 45,
        explanation: 'Vì 0 nằm ở vị trí B sau khi trộn.',
        id: 'q-1',
        mediaContent: 'console.log(1)',
        mediaType: 'code',
        options: ['Đúng gốc 0', 'Sai gốc 1', 'Sai gốc 2', 'Sai gốc 3'],
        orderNo: 0,
        points: 1,
        question: 'Kết quả là gì?',
        questionType: 'single',
        quizId: 'quiz-1',
        trace: [{ line: 1, note: 'In ra số 1' }],
        wrongCount: 0,
      },
    };

    expect(buildFeedbackSpeech(item, true, false)).toBe(
      `${$t('quiz.correctBadge')}.`,
    );
    expect(buildFeedbackSpeech(item, true, true)).toBe(
      `${$t('quiz.correctBadge')}. Vì 0 nằm ở vị trí B sau khi trộn.`,
    );
    const wrongScript = buildFeedbackSpeech(item, false, false);
    expect(wrongScript).toContain(`${$t('quiz.wrongBadge')}.`);
    expect(wrongScript).toContain(
      `${$t('quiz.correctAnswer')}: B. Đúng gốc 0.`,
    );
    expect(wrongScript).toContain('Vì 0 nằm ở vị trí B sau khi trộn.');
    expect(wrongScript).not.toContain('In ra số 1');
  });

  it('preserves listening on select, honors manual stop, and ignores check/radio clicks on gesture unlock', () => {
    vi.spyOn(speechUtils, 'isSpeechSupported').mockReturnValue(true);
    const gestureSpy = vi
      .spyOn(speechUtils, 'needsUserGestureForSpeech')
      .mockReturnValue(false);
    const speakSpy = vi.spyOn(speechUtils, 'speakText').mockReturnValue(true);

    const Harness = defineComponent({
      setup() {
        const speech = useQuizSpeech(vi.fn(), () => 'vi-VN');
        return { speech };
      },
      render() {
        return h('div', [
          h('button', { 'data-testid': 'quiz-check-btn' }),
          h('button', { role: 'radio' }),
        ]);
      },
    });
    const wrapper = mount(Harness);
    const { speech } = wrapper.vm;

    // Select stops playback while remembering listening intent for the subsequent check.
    speech.speakQuestion('Câu 1', ['A', 'B']);
    expect(speech.speakingQuestion.value).toBe(true);
    speech.stopReading({ preserveListening: true });
    expect(speech.speakingQuestion.value).toBe(false);
    expect(speech.shouldSpeakFeedbackOnCheck()).toBe(true);

    // Feedback transitions speakingFeedback without marking main question speaker active.
    speech.speakFeedback('Chính xác.', { delayMs: 320 });
    expect(speech.speakingFeedback.value).toBe(true);
    expect(speech.speakingQuestion.value).toBe(false);
    expect(speakSpy).toHaveBeenLastCalledWith(
      'Chính xác.',
      expect.any(String),
      expect.any(Function),
      expect.objectContaining({ delayMs: 320 }),
    );

    // Manual stop suppresses feedback on check even with autoRead enabled, until next question resets.
    speech.autoRead.value = true;
    speech.stopReadingManually();
    expect(speech.shouldSpeakFeedbackOnCheck()).toBe(false);
    speech.resetQuestionSpeech();
    expect(speech.shouldSpeakFeedbackOnCheck()).toBe(true);

    // Armed gesture unlock must ignore clicks on check button and radio options.
    speakSpy.mockClear();
    gestureSpy.mockReturnValue(true);
    speech.speakQuestion('Câu 2', ['A', 'B'], { isAuto: true });
    wrapper
      .get('[data-testid="quiz-check-btn"]')
      .element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(speakSpy).not.toHaveBeenCalled();

    speech.speakQuestion('Câu 2', ['A', 'B'], { isAuto: true });
    wrapper
      .get('[role="radio"]')
      .element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(speakSpy).not.toHaveBeenCalled();

    wrapper.unmount();
  });

  it('renders feedback speaker button when enabled and emits toggleSpeak', async () => {
    const item: PlayQuestionItem = {
      optionOrder: [0, 1],
      question: {
        correctIndices: [0],
        durationSeconds: 30,
        explanation: 'Giải thích mẫu',
        id: 'q-fb',
        mediaContent: '',
        mediaType: 'none',
        options: ['Đúng', 'Sai'],
        orderNo: 0,
        points: 1,
        question: 'Câu hỏi mẫu?',
        questionType: 'single',
        quizId: 'quiz-fb',
        wrongCount: 0,
      },
    };
    const wrapper = mount(QuizFeedbackPanel, {
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          Alert: { template: '<div><slot /></div>' },
          AlertDescription: { template: '<div><slot /></div>' },
          AlertTitle: { template: '<div><slot /></div>' },
          Badge: { template: '<span><slot /></span>' },
          Button: { template: '<button><slot /></button>' },
        },
      },
      props: {
        isChecked: true,
        isCurrentCorrect: true,
        item,
        selected: [0],
        showSpeakButton: true,
        speakingFeedback: false,
        submitError: null,
      },
    });

    await wrapper
      .get('[data-testid="quiz-read-feedback-btn"]')
      .trigger('click');
    expect(wrapper.emitted('toggleSpeak')).toHaveLength(1);
  });
});
