'use client';

interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

class SimpleSirenEngine {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private vibrateId: ReturnType<typeof setInterval> | null = null;
  private isPlaying = false;
  private listenerAttached = false;
  private hasUserGesture = false;

  public attachAutoUnlock() {
    if (typeof window === 'undefined' || this.listenerAttached) return;
    this.listenerAttached = true;
    const handler = () => {
      this.hasUserGesture = true;
      this.unlock();
    };
    window.addEventListener('pointerdown', handler, { once: true });
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    this.hasUserGesture = true;
    try {
      const w = window as WebkitWindow;
      const AudioCtx = window.AudioContext || w.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignore autoplay restriction
    }
  }

  public start() {
    if (typeof window === 'undefined' || this.isPlaying) return;
    try {
      const w = window as WebkitWindow;
      const AudioCtx = window.AudioContext || w.webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(880, this.ctx.currentTime);
      osc2.frequency.setValueAtTime(440, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.32, this.ctx.currentTime);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);
      osc1.start();
      osc2.start();

      this.osc1 = osc1;
      this.osc2 = osc2;
      this.gain = gain;
      this.isPlaying = true;

      let high = true;
      this.intervalId = setInterval(() => {
        if (!this.ctx || !this.osc1 || !this.osc2) return;
        const now = this.ctx.currentTime;
        this.osc1.frequency.exponentialRampToValueAtTime(high ? 1180 : 680, now + 0.24);
        this.osc2.frequency.exponentialRampToValueAtTime(high ? 590 : 340, now + 0.24);
        high = !high;
      }, 300);

      if (this.hasUserGesture && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          const pattern = [500, 200, 500];
          navigator.vibrate(pattern);
          this.vibrateId = setInterval(() => {
            try {
              navigator.vibrate(pattern);
            } catch {
              // ignore
            }
          }, 2000);
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore browser audio restriction before user gesture
    }
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.vibrateId) {
      clearInterval(this.vibrateId);
      this.vibrateId = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
    for (const osc of [this.osc1, this.osc2]) {
      if (osc) {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.osc1 = null;
    this.osc2 = null;
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        // ignore
      }
      this.gain = null;
    }
    this.isPlaying = false;
  }

  public get playing() {
    return this.isPlaying;
  }
}

export const simpleSiren = new SimpleSirenEngine();
