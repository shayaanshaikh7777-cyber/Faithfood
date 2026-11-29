class SirenGenerator {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private vibrateIntervalId: ReturnType<typeof setInterval> | null = null;
  private wakeLock: { release?: () => Promise<void> } | null = null;
  private isPlaying = false;

  public async unlockAndArm() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!this.ctx) this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume().catch(() => {});
        }
      }

      if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }

      if ('wakeLock' in navigator) {
        const wl = await (
          navigator as unknown as {
            wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock
          .request('screen')
          .catch(() => null);
        if (wl) this.wakeLock = wl;
      }
    } catch {
      // ignore
    }
  }

  public unlock() {
    this.unlockAndArm();
  }

  public notifyEmergency(title: string, body: string) {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(title, {
        body,
        requireInteraction: true,
        tag: 'ffi-emergency-alarm',
      });
    } catch {
      // fallback if service worker notification required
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

      // Dual-tone high-decibel emergency siren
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

      let high = true;
      this.intervalId = setInterval(() => {
        if (!this.ctx || !this.osc1 || !this.osc2) return;
        const now = this.ctx.currentTime;
        this.osc1.frequency.exponentialRampToValueAtTime(high ? 1180 : 680, now + 0.24);
        this.osc2.frequency.exponentialRampToValueAtTime(high ? 590 : 340, now + 0.24);
        high = !high;
      }, 300);

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        const pattern = [600, 200, 600, 200, 600];
        navigator.vibrate(pattern);
        this.vibrateIntervalId = setInterval(() => {
          navigator.vibrate(pattern);
        }, 2400);
      }

      this.osc1 = osc1;
      this.osc2 = osc2;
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

export const emergencySiren = new SirenGenerator();
