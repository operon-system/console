export function isSpeechSupported(): boolean {
  return (
    globalThis.window !== undefined &&
    'speechSynthesis' in globalThis.window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    globalThis.window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speech synthesis errors.
  }
}

export function speakText(
  text: string,
  lang = 'vi-VN',
  onEnd?: () => void,
): boolean {
  if (!isSpeechSupported()) return false;
  const cleaned = text.trim();
  if (!cleaned) return false;
  try {
    const synth = globalThis.window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = lang;
    utterance.rate = 0.95;
    if (onEnd) {
      utterance.addEventListener('end', onEnd, { once: true });
      utterance.addEventListener('error', onEnd, { once: true });
    }
    synth.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
