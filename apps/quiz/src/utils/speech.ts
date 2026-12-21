// Unicode ranges for Vietnamese diacritics and D-stroke (avoids literal non-ASCII text in source).
const VIETNAMESE_DIACRITIC_RE =
  /[\u00C0-\u00C3\u00C8-\u00CA\u00CC\u00CD\u00D2-\u00D5\u00D9\u00DA\u00DD\u00E0-\u00E3\u00E8-\u00EA\u00EC\u00ED\u00F2-\u00F5\u00F9\u00FA\u00FD\u0102\u0103\u0110\u0111\u0128\u0129\u0168\u0169\u01A0\u01A1\u01AF\u01B0\u1EA0-\u1EF9]/;

let pendingSpeakTimer: null | ReturnType<typeof setTimeout> = null;
let activeUtterance: null | SpeechSynthesisUtterance = null;
let activeEndHandler: (() => void) | null = null;
let activeErrorHandler: ((event: SpeechSynthesisErrorEvent) => void) | null =
  null;
let lastCancelledAt = 0;

const CANCEL_SETTLE_MS = 70;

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

/** Picks vi-VN when Vietnamese diacritics appear, regardless of current UI language. */
export function detectSpeechLang(text: string, fallbackLang = 'vi-VN'): string {
  return VIETNAMESE_DIACRITIC_RE.test(text) ? 'vi-VN' : fallbackLang;
}

/** Removes markdown backticks and collapses whitespace for clearer TTS output. */
export function cleanSpeechText(text: string): string {
  return text.replaceAll('`', '').replaceAll(/\s+/g, ' ').trim();
}

/** Picks an exact BCP-47 voice match, then language-prefix match (e.g. "vi"). */
export function pickSpeechVoice(
  voices: readonly SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | undefined {
  const normalized = lang.toLowerCase();
  const prefix = normalized.split('-')[0] ?? normalized;
  return (
    voices.find((v) => v.lang.toLowerCase() === normalized) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ??
    voices.find((v) => v.lang.toLowerCase() === prefix)
  );
}

export function stopSpeech(): void {
  clearPendingTimer();
  detachActiveUtterance();
  if (!isSpeechSupported()) return;
  try {
    lastCancelledAt = Date.now();
    globalThis.window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis errors.
  }
}

export interface SpeakOptions {
  fallbackLang?: string;
  onEnd?: () => void;
  onError?: (reason: string) => void;
  onMissingVoice?: (lang: string) => void;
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
    const matchedVoice = pickSpeechVoice(voices, resolvedLang);

    // Warn early when the browser already exposed voices but none match the target language.
    if (voices.length > 0 && !matchedVoice) {
      options?.onMissingVoice?.(resolvedLang);
    }

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = matchedVoice?.lang ?? resolvedLang;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
    utterance.rate = 0.95;

    const handleEnd = () => {
      if (activeUtterance === utterance) detachActiveUtterance();
      onEnd?.();
    };
    const handleError = (event: SpeechSynthesisErrorEvent) => {
      if (activeUtterance === utterance) detachActiveUtterance();
      const reason = event.error ?? 'unknown';
      if (reason !== 'canceled' && reason !== 'interrupted') {
        options?.onError?.(reason);
      }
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
        synth.resume?.();
        synth.speak(utterance);
      } catch {
        if (activeUtterance === utterance) detachActiveUtterance();
        options?.onError?.('exception');
        onEnd?.();
      }
    };

    // Chromium/Edge PWA can silently drop speak() called synchronously right after cancel().
    const recentlyCancelled = Date.now() - lastCancelledAt < CANCEL_SETTLE_MS;
    if (synth.speaking || synth.pending || recentlyCancelled) {
      if (synth.speaking || synth.pending) {
        lastCancelledAt = Date.now();
        synth.cancel();
      }
      pendingSpeakTimer = setTimeout(() => {
        pendingSpeakTimer = null;
        runSpeak();
      }, CANCEL_SETTLE_MS);
    } else {
      runSpeak();
    }
    return true;
  } catch {
    detachActiveUtterance();
    options?.onError?.('exception');
    onEnd?.();
    return false;
  }
}
