/**
 * Zero-dependency Web Audio API sound effects synthesizer for live cricket broadcasts.
 * Handles boundaries (4, 6), wickets, and umpire signals (wide, no-ball).
 */

export type CricketSoundEvent = 'four' | 'six' | 'wicket' | 'wide' | 'noball';

class CricketAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  unlock(): void {
    this.ensureContext();
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + startOffset;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq != null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startOffset: number,
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    volume: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    const start = ctx.currentTime + startOffset;
    filter.frequency.setValueAtTime(freqStart, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), start + duration);
    filter.Q.setValueAtTime(q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.08, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.03);
  }

  playUnmuteChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, 523.25, 0, 0.14, 'sine', 0.09);
    this.playTone(ctx, 659.25, 0.08, 0.2, 'sine', 0.08);
  }

  playFour(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Crisp bat crack
    this.playNoiseBurst(ctx, 0, 0.075, 'bandpass', 1800, 750, 2.2, 0.28);
    this.playTone(ctx, 210, 0, 0.06, 'triangle', 0.16, 95);
    // Rising crowd cheer swell
    this.playNoiseBurst(ctx, 0.06, 0.9, 'bandpass', 420, 1050, 0.9, 0.14);
    // Uplifting broadcast chime
    this.playTone(ctx, 523.25, 0.08, 0.22, 'triangle', 0.09);
    this.playTone(ctx, 659.25, 0.18, 0.34, 'triangle', 0.1);
  }

  playSix(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Sweet-spot booming bat strike
    this.playNoiseBurst(ctx, 0, 0.1, 'bandpass', 1650, 480, 1.8, 0.34);
    this.playTone(ctx, 165, 0, 0.12, 'sine', 0.24, 58);
    // Stadium roar
    this.playNoiseBurst(ctx, 0.08, 1.5, 'bandpass', 380, 1280, 0.75, 0.2);
    this.playNoiseBurst(ctx, 0.35, 1.1, 'bandpass', 920, 460, 1.0, 0.12);
    // Triumphant rising triad fanfare
    this.playTone(ctx, 523.25, 0.09, 0.24, 'triangle', 0.1);
    this.playTone(ctx, 659.25, 0.19, 0.24, 'triangle', 0.11);
    this.playTone(ctx, 783.99, 0.29, 0.28, 'triangle', 0.11);
    this.playTone(ctx, 1046.5, 0.4, 0.48, 'sine', 0.1);
  }

  playWicket(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Triple timber stumps rattle
    this.playNoiseBurst(ctx, 0, 0.06, 'bandpass', 2400, 900, 4.0, 0.3);
    this.playNoiseBurst(ctx, 0.06, 0.07, 'bandpass', 1950, 680, 3.6, 0.26);
    this.playNoiseBurst(ctx, 0.13, 0.08, 'bandpass', 2650, 1100, 3.8, 0.22);
    // Dramatic low brass/sub drop
    this.playTone(ctx, 293.66, 0.04, 0.26, 'sawtooth', 0.08, 220);
    this.playTone(ctx, 196.0, 0.16, 0.42, 'sawtooth', 0.09, 130);
    this.playTone(ctx, 110.0, 0.05, 0.55, 'sine', 0.24, 48);
    // Crowd gasp/roar
    this.playNoiseBurst(ctx, 0.12, 1.15, 'bandpass', 620, 320, 1.1, 0.16);
  }

  playWide(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Clean umpire two-tone signal chirp
    this.playTone(ctx, 880, 0, 0.11, 'sine', 0.085);
    this.playTone(ctx, 659.25, 0.12, 0.16, 'sine', 0.08);
  }

  playNoBall(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Distinct double-pulse umpire no-ball alert
    this.playTone(ctx, 415, 0, 0.12, 'triangle', 0.12, 392);
    this.playTone(ctx, 415, 0.16, 0.18, 'triangle', 0.13, 370);
  }

  playForEvent(event: CricketSoundEvent): void {
    switch (event) {
      case 'six':
        this.playSix();
        break;
      case 'four':
        this.playFour();
        break;
      case 'wicket':
        this.playWicket();
        break;
      case 'wide':
        this.playWide();
        break;
      case 'noball':
        this.playNoBall();
        break;
    }
  }
}

export const cricketAudio = new CricketAudioEngine();
