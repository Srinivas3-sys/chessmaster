// Crisp Web Audio API synthesizer for chess sounds (no external audio assets required)
class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.18,
    delaySec = 0,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  public playMove() {
    this.playTone(230, 115, 0.065, 'triangle', 0.22);
  }

  public playCapture() {
    this.playTone(340, 95, 0.085, 'sawtooth', 0.16);
    this.playTone(190, 80, 0.07, 'triangle', 0.2, 0.015);
  }

  public playCheck() {
    this.playTone(540, 440, 0.14, 'sine', 0.2);
    this.playTone(720, 620, 0.12, 'triangle', 0.12, 0.03);
  }

  public playCastle() {
    this.playTone(240, 120, 0.055, 'triangle', 0.2);
    this.playTone(270, 130, 0.055, 'triangle', 0.2, 0.075);
  }

  public playPromote() {
    this.playTone(440, 660, 0.11, 'sine', 0.16);
    this.playTone(660, 880, 0.14, 'sine', 0.14, 0.08);
  }

  public playGameStart() {
    this.playTone(330, 440, 0.1, 'sine', 0.14);
    this.playTone(440, 554, 0.14, 'sine', 0.14, 0.09);
  }

  public playGameEnd() {
    this.playTone(440, 392, 0.14, 'sine', 0.16);
    this.playTone(349, 261, 0.24, 'sine', 0.16, 0.12);
  }

  public playSuccess() {
    this.playTone(523.25, 659.25, 0.1, 'sine', 0.16);
    this.playTone(659.25, 783.99, 0.16, 'sine', 0.16, 0.09);
  }

  public playError() {
    this.playTone(220, 150, 0.16, 'sawtooth', 0.12);
  }
}

export const soundEngine = new ChessSoundEngine();
