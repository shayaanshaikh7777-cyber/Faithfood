class SirenGenerator {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private vibrateIntervalId: ReturnType<typeof setInterval> | null = null;
  private isPlaying = false;

  public unlock() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  public start() {
    if (typeof window === 'undefined' || this.isPlaying) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(780, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();

      let high = true;
      this.intervalId = setInterval(() => {
        if (!this.ctx || !this.osc) return;
        const now = this.ctx.currentTime;
        this.osc.frequency.exponentialRampToValueAtTime(high ? 1140 : 640, now + 0.25);
        high = !high;
      }, 320);

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([400, 150, 400]);
        this.vibrateIntervalId = setInterval(() => {
          navigator.vibrate([400, 150, 400]);
        }, 1200);
      }

      this.osc = osc;
      this.gain = gain;
      this.isPlaying = true;
    } catch {
      // Browser autoplay policy may block audio before first user gesture
    }
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.vibrateIntervalId) {
      clearInterval(this.vibrateIntervalId);
      this.vibrateIntervalId = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch {
        // ignore
      }
      this.osc = null;
    }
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

export const emergencySiren = new SirenGenerator();
