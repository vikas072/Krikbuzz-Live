/**
 * Lightweight Web Speech API helper for optional spoken live cricket commentary.
 * Safely no-ops on browsers without SpeechSynthesis support.
 */

class SpeechCommentaryEngine {
  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancel failures
    }
  }

  speak(text: string, isHighImpact = false): void {
    if (!this.isSupported() || !text.trim()) return;
    try {
      // Cancel older utterance so live deliveries never fall behind
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-IN';
      utterance.rate = isHighImpact ? 1.08 : 1.02;
      utterance.pitch = isHighImpact ? 1.06 : 1.0;
      utterance.volume = 0.92;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore autoplay / speech synthesis restrictions
    }
  }
}

export const speechCommentary = new SpeechCommentaryEngine();
