// Unicode ranges for Vietnamese diacritics and CJK Unified Ideographs (avoids literal non-ASCII text in source).
const VIETNAMESE_DIACRITIC_RE =
  /[\u00C0-\u00C3\u00C8-\u00CA\u00CC\u00CD\u00D2-\u00D5\u00D9\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC\u00ED\u00F2-\u00F5\u00F9\u00FA\u00FD\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u1EA0-\u1EF9]/;
const HANZI_RE = /[\u3400-\u4DBF\u4E00-\u9FFF]/;
const HANZI_RUN_RE =
  /([\u3400-\u4DBF\u4E00-\u9FFF]+(?:\s+[\u3400-\u4DBF\u4E00-\u9FFF]+)*)/g;
const PURE_PUNCT_RE =
  /^[\s.,;:!?()[\]{}"'\u201C\u201D\u2018\u2019\u2014\u2013\-\u00B7/]+$/;

export interface SpeechSegment {
  lang: string;
  text: string;
}

const CANCEL_SETTLE_MS = 100;
const RETRY_DELAY_MS = 160;
const MAX_DIAGNOSTIC_LOGS = 30;

const RETRYABLE_ERRORS = new Set([
  'audio-busy',
  'language-unavailable',
  'network',
  'synthesis-failed',
  'synthesis-unavailable',
  'voice-unavailable',
]);

export interface SpeechDiagnosticEntry {
  at: string;
  detail?: Record<string, unknown>;
  event: string;
  level: 'debug' | 'info' | 'warn';
}

export interface SpeechDiagnosticsSnapshot {
  logs: readonly SpeechDiagnosticEntry[];
  matchedViVoice: null | string;
  matchedZhVoice: null | string;
  supported: boolean;
  synthState: null | {
    paused: boolean;
    pending: boolean;
    speaking: boolean;
  };
  viVoiceCount: number;
  voicesCount: number;
  zhVoiceCount: number;
}

const speechLogs: SpeechDiagnosticEntry[] = [];

let pendingSpeakTimer: null | ReturnType<typeof setTimeout> = null;
let activeUtterance: null | SpeechSynthesisUtterance = null;
let activeEndHandler: (() => void) | null = null;
let activeErrorHandler: ((event: SpeechSynthesisErrorEvent) => void) | null =
  null;
let lastCancelledAt = 0;
let activeSequenceId = 0;

function recordSpeechLog(
  level: SpeechDiagnosticEntry['level'],
  event: string,
  detail?: Record<string, unknown>,
): void {
  const entry: SpeechDiagnosticEntry = {
    at: new Date().toISOString(),
    detail,
    event,
    level,
  };
  speechLogs.push(entry);
  if (speechLogs.length > MAX_DIAGNOSTIC_LOGS) {
    speechLogs.shift();
  }
  try {
    if (level === 'warn') {
      console.warn(`[quiz-speech] ${event}`, detail ?? {});
    }
  } catch {
    // Ignore console failures in restricted environments.
  }
}

export function clearSpeechDiagnostics(): void {
  speechLogs.length = 0;
  lastCancelledAt = 0;
}

export function getSpeechDiagnostics(): SpeechDiagnosticsSnapshot {
  const supported = isSpeechSupported();
  if (!supported) {
    return {
      logs: [...speechLogs],
      matchedViVoice: null,
      matchedZhVoice: null,
      supported: false,
      synthState: null,
      viVoiceCount: 0,
      voicesCount: 0,
      zhVoiceCount: 0,
    };
  }
  try {
    const synth = globalThis.window.speechSynthesis;
    const voices =
      typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    const viVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('vi'),
    );
    const zhVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('zh'),
    );
    const matchedVi = pickSpeechVoice(voices, 'vi-VN');
    const matchedZh = pickSpeechVoice(voices, 'zh-CN');
    return {
      logs: [...speechLogs],
      matchedViVoice: matchedVi
        ? `${matchedVi.name} (${matchedVi.lang}, local=${String(matchedVi.localService)})`
        : null,
      matchedZhVoice: matchedZh
        ? `${matchedZh.name} (${matchedZh.lang}, local=${String(matchedZh.localService)})`
        : null,
      supported: true,
      synthState: {
        paused: Boolean(synth.paused),
        pending: Boolean(synth.pending),
        speaking: Boolean(synth.speaking),
      },
      viVoiceCount: viVoices.length,
      voicesCount: voices.length,
      zhVoiceCount: zhVoices.length,
    };
  } catch {
    return {
      logs: [...speechLogs],
      matchedViVoice: null,
      matchedZhVoice: null,
      supported: true,
      synthState: null,
      viVoiceCount: 0,
      voicesCount: 0,
      zhVoiceCount: 0,
    };
  }
}

export function formatSpeechDiagnostics(): string {
  const snap = getSpeechDiagnostics();
  return JSON.stringify(snap, null, 2);
}

function clearPendingTimer(): void {
  if (pendingSpeakTimer !== null) {
    clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
}

function detachActiveUtterance(): void {
  if (!activeUtterance) return;
  if (activeEndHandler) {
    activeUtterance.removeEventListener('end', activeEndHandler);
  }
  if (activeErrorHandler) {
    activeUtterance.removeEventListener('error', activeErrorHandler);
  }
  activeUtterance = null;
  activeEndHandler = null;
  activeErrorHandler = null;
}

export function isSpeechSupported(): boolean {
  return (
    globalThis.window !== undefined &&
    'speechSynthesis' in globalThis.window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/** Returns true when Chromium/Edge userActivation explicitly reports no user gesture yet. */
export function needsUserGestureForSpeech(): boolean {
  if (typeof navigator === 'undefined') return false;
  const activation = (
    navigator as Navigator & {
      userActivation?: { hasBeenActive: boolean };
    }
  ).userActivation;
  return Boolean(activation && !activation.hasBeenActive);
}

/** Extracts contiguous Hanzi runs from mixed text so flashcard TTS reads Mandarin cleanly. */
export function extractHanziText(text: string): string {
  const matches = text.match(HANZI_RUN_RE);
  return matches ? matches.join(' ').trim() : '';
}

/** Picks vi-VN for Vietnamese diacritics, zh-CN for Hanzi-only text, else fallbackLang. */
export function detectSpeechLang(text: string, fallbackLang = 'vi-VN'): string {
  if (VIETNAMESE_DIACRITIC_RE.test(text)) return 'vi-VN';
  if (HANZI_RE.test(text)) return 'zh-CN';
  return fallbackLang;
}

/** Splits mixed Vietnamese/Latin and Hanzi text into ordered single-language TTS segments. */
export function splitSpeechSegments(
  text: string,
  fallbackLang = 'vi-VN',
): SpeechSegment[] {
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return [];
  if (!HANZI_RE.test(cleaned)) {
    return [{ lang: detectSpeechLang(cleaned, fallbackLang), text: cleaned }];
  }
  let baseLang = fallbackLang;
  if (VIETNAMESE_DIACRITIC_RE.test(cleaned)) {
    baseLang = 'vi-VN';
  } else if (fallbackLang.toLowerCase().startsWith('zh')) {
    baseLang = 'zh-CN';
  }
  const segments: SpeechSegment[] = [];
  for (const rawPart of cleaned.split(HANZI_RUN_RE)) {
    const part = rawPart.trim();
    if (!part || PURE_PUNCT_RE.test(part)) continue;
    segments.push({
      lang: HANZI_RE.test(part) ? 'zh-CN' : detectSpeechLang(part, baseLang),
      text: part,
    });
  }
  return segments.length > 0 ? segments : [{ lang: 'zh-CN', text: cleaned }];
}

/** Removes markdown backticks, normalizes unsupported math glyphs, and collapses whitespace for clearer TTS output. */
export function cleanSpeechText(text: string): string {
  return text
    .replaceAll('`', '')
    .replaceAll('\u211D', 'R')
    .replaceAll('\u2124', 'Z')
    .replaceAll('\u211A', 'Q')
    .replaceAll('\u2115', 'N')
    .replaceAll(/[\u21D2\u21D4\u2192]/g, ', ')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

/** Picks an exact BCP-47 voice match, then language-prefix match (e.g. "vi"). */
export function pickSpeechVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang: string,
  preferLocal = false,
): SpeechSynthesisVoice | undefined {
  const normalized = lang.toLowerCase();
  const prefix = normalized.split('-')[0] ?? normalized;
  const pickFrom = (pool: readonly SpeechSynthesisVoice[]) =>
    pool.find((v) => v.lang.toLowerCase() === normalized) ??
    pool.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ??
    pool.find((v) => v.lang.toLowerCase() === prefix);

  if (preferLocal) {
    const localPool = voices.filter((v) => v.localService);
    const localMatch = pickFrom(localPool);
    if (localMatch) return localMatch;
  }
  return pickFrom(voices);
}

export function stopSpeech(): void {
  activeSequenceId += 1;
  clearPendingTimer();
  detachActiveUtterance();
  if (!isSpeechSupported()) return;
  try {
    const synth = globalThis.window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      recordSpeechLog('debug', 'speak-cancel', {
        pending: Boolean(synth.pending),
        speaking: Boolean(synth.speaking),
      });
      lastCancelledAt = Date.now();
      synth.cancel();
    }
  } catch {
    // Ignore browser speech synthesis errors.
  }
}

export interface SpeakOptions {
  delayMs?: number;
  fallbackLang?: string;
  onEnd?: () => void;
  onError?: (reason: string) => void;
  onMissingVoice?: (lang: string) => void;
  rate?: number;
}

interface InternalAttemptOptions {
  attempt: number;
  forceDefaultVoice?: boolean;
  preferLocalVoice?: boolean;
}

function speakInternal(
  cleaned: string,
  lang: string,
  onEnd: (() => void) | undefined,
  options: Omit<SpeakOptions, 'onEnd'> | undefined,
  internal: InternalAttemptOptions,
): boolean {
  if (!isSpeechSupported()) return false;
  clearPendingTimer();
  detachActiveUtterance();

  try {
    const synth = globalThis.window.speechSynthesis;
    const resolvedLang = detectSpeechLang(
      cleaned,
      options?.fallbackLang ?? lang,
    );
    const voices =
      typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    const matchedVoice = internal.forceDefaultVoice
      ? undefined
      : pickSpeechVoice(voices, resolvedLang, internal.preferLocalVoice);

    // Warn early when the browser already exposed voices but none match the target language.
    if (internal.attempt === 0 && voices.length > 0 && !matchedVoice) {
      recordSpeechLog('warn', 'missing-voice', {
        resolvedLang,
        voicesCount: voices.length,
      });
      options?.onMissingVoice?.(resolvedLang);
    }

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = matchedVoice?.lang ?? resolvedLang;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
    utterance.rate = options?.rate ?? 0.95;

    const handleEnd = () => {
      if (activeUtterance === utterance) detachActiveUtterance();
      recordSpeechLog('debug', 'speak-end', {
        attempt: internal.attempt,
        lang: utterance.lang,
      });
      onEnd?.();
    };
    const handleError = (event: SpeechSynthesisErrorEvent) => {
      if (activeUtterance === utterance) detachActiveUtterance();
      const reason = event.error ?? 'unknown';
      if (reason === 'canceled' || reason === 'interrupted') {
        recordSpeechLog('debug', 'speak-interrupted', {
          attempt: internal.attempt,
          reason,
        });
        onEnd?.();
        return;
      }

      const canRetry = internal.attempt === 0 && RETRYABLE_ERRORS.has(reason);
      recordSpeechLog('warn', 'speak-error', {
        attempt: internal.attempt,
        canRetry,
        localService: matchedVoice?.localService ?? null,
        pending: Boolean(synth.pending),
        reason,
        resolvedLang,
        speaking: Boolean(synth.speaking),
        textPreview: cleaned.slice(0, 60),
        voiceName: matchedVoice?.name ?? null,
        voicesCount: voices.length,
      });

      if (canRetry) {
        // If an online/cloud voice failed, fall back to a local voice or browser default voice.
        const wasOnlineVoice = matchedVoice?.localService === false;
        const localFallback = wasOnlineVoice
          ? pickSpeechVoice(voices, resolvedLang, true)
          : undefined;
        const retryInternal: InternalAttemptOptions = {
          attempt: 1,
          forceDefaultVoice: !localFallback,
          preferLocalVoice: Boolean(localFallback),
        };
        recordSpeechLog('warn', 'speak-retry', {
          delayMs: RETRY_DELAY_MS,
          fallbackVoice: localFallback?.name ?? 'browser-default',
          reason,
        });
        pendingSpeakTimer = setTimeout(() => {
          pendingSpeakTimer = null;
          speakInternal(
            cleaned,
            lang,
            onEnd,
            { ...options, delayMs: undefined },
            retryInternal,
          );
        }, RETRY_DELAY_MS);
        return;
      }

      options?.onError?.(reason);
      onEnd?.();
    };

    activeUtterance = utterance;
    activeEndHandler = handleEnd;
    activeErrorHandler = handleError;
    utterance.addEventListener('end', handleEnd, { once: true });
    utterance.addEventListener('error', handleError, { once: true });

    const runSpeak = () => {
      if (activeUtterance !== utterance) return;
      try {
        recordSpeechLog('debug', 'speak-start', {
          attempt: internal.attempt,
          lang: utterance.lang,
          localService: matchedVoice?.localService ?? null,
          textLen: cleaned.length,
          voiceName: matchedVoice?.name ?? 'browser-default',
          voicesCount: voices.length,
        });
        synth.resume?.();
        synth.speak(utterance);
      } catch (error) {
        if (activeUtterance === utterance) detachActiveUtterance();
        recordSpeechLog('warn', 'speak-exception', {
          attempt: internal.attempt,
          message: error instanceof Error ? error.message : String(error),
        });
        options?.onError?.('exception');
        onEnd?.();
      }
    };

    // Chromium/Edge PWA can silently drop speak() called synchronously right after cancel().
    const recentlyCancelled = Date.now() - lastCancelledAt < CANCEL_SETTLE_MS;
    const needsSettle = synth.speaking || synth.pending || recentlyCancelled;
    const requestedDelay = options?.delayMs ?? 0;
    const delayMs = Math.max(
      needsSettle ? CANCEL_SETTLE_MS : 0,
      requestedDelay,
    );
    if (delayMs > 0) {
      if (synth.speaking || synth.pending) {
        lastCancelledAt = Date.now();
        synth.cancel();
      }
      recordSpeechLog('debug', 'speak-deferred', {
        attempt: internal.attempt,
        delayMs,
        pending: Boolean(synth.pending),
        recentlyCancelled,
        speaking: Boolean(synth.speaking),
      });
      pendingSpeakTimer = setTimeout(() => {
        pendingSpeakTimer = null;
        runSpeak();
      }, delayMs);
    } else {
      runSpeak();
    }
    return true;
  } catch (error) {
    detachActiveUtterance();
    recordSpeechLog('warn', 'speak-init-exception', {
      attempt: internal.attempt,
      message: error instanceof Error ? error.message : String(error),
    });
    options?.onError?.('exception');
    onEnd?.();
    return false;
  }
}

export function speakText(
  text: string,
  lang = 'vi-VN',
  onEnd?: () => void,
  options?: Omit<SpeakOptions, 'onEnd'>,
): boolean {
  if (!isSpeechSupported()) return false;
  const cleaned = cleanSpeechText(text);
  if (!cleaned) return false;
  // Invalidate any in-flight multi-segment sequence even when the next utterance has one segment.
  activeSequenceId += 1;
  const seqId = activeSequenceId;
  const segments = splitSpeechSegments(cleaned, options?.fallbackLang ?? lang);
  if (segments.length <= 1) {
    const targetLang = segments[0]?.lang ?? lang;
    return speakInternal(
      cleaned,
      targetLang,
      onEnd,
      options?.fallbackLang
        ? options
        : { ...options, fallbackLang: targetLang },
      { attempt: 0 },
    );
  }

  const warnedLangs = new Set<string>();
  const playSegment = (index: number): boolean => {
    if (seqId !== activeSequenceId) return false;
    const segment = segments[index];
    if (!segment) {
      onEnd?.();
      return true;
    }
    return speakInternal(
      segment.text,
      segment.lang,
      () => {
        if (seqId !== activeSequenceId) return;
        if (index + 1 < segments.length) {
          playSegment(index + 1);
        } else {
          onEnd?.();
        }
      },
      {
        ...options,
        delayMs: index === 0 ? options?.delayMs : undefined,
        fallbackLang: segment.lang,
        onMissingVoice: (missingLang) => {
          const prefix = missingLang.toLowerCase().split('-')[0] ?? missingLang;
          if (warnedLangs.has(prefix)) return;
          warnedLangs.add(prefix);
          options?.onMissingVoice?.(missingLang);
        },
      },
      { attempt: 0 },
    );
  };
  return playSegment(0);
}
