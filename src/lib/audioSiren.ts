interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      AlarmAudio?: {
        playAlarm?: (opts: { usage: 'USAGE_ALARM'; volume: number }) => Promise<void>;
        stopAlarm?: () => Promise<void>;
      };
    };
  };
  webkitAudioContext?: typeof AudioContext;
}

class SirenGenerator {
  private ctx: AudioContext | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private vibrateIntervalId: ReturnType<typeof setInterval> | null = null;
  private wakeLock: { release?: () => Promise<void> } | null = null;
  private isPlaying = false;
  private isDutyArmed = false;

  public async unlockAndArm() {
    if (typeof window === 'undefined') return;
    this.isDutyArmed = true;
    try {
      const w = window as CapacitorWindow;
      const AudioCtx = window.AudioContext || w.webkitAudioContext;
      if (AudioCtx) {
        if (!this.ctx) this.ctx = new AudioCtx();
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume().catch(() => {});
        }
      }

      if ('Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission().catch(() => {});
      }

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }

      await this.requestWakeLock();
    } catch {
      // ignore
    }
  }

  public async requestWakeLock() {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      const wl = await (
        navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        }
      ).wakeLock
        .request('screen')
        .catch(() => null);
      if (wl) this.wakeLock = wl;
    } catch {
      // ignore
    }
  }

  public async releaseWakeLock() {
    this.isDutyArmed = false;
    if (this.wakeLock?.release) {
      await this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  public unlock() {
    this.unlockAndArm();
  }

  public notifyEmergency(title: string, body: string, tag = 'ffi-emergency-alarm') {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const options: NotificationOptions & { vibrate?: number[] } = {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      requireInteraction: true,
      tag,
      vibrate: [600, 200, 600, 200, 600],
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch(() => {
          try {
            new Notification(title, options);
          } catch {
            // ignore
          }
        });
      return;
    }

    try {
      new Notification(title, options);
    } catch {
      // ignore
    }
  }

  public start() {
    if (typeof window === 'undefined' || this.isPlaying) return;
    const w = window as CapacitorWindow;

    // Native Android Capacitor bridge (AudioAttributes.USAGE_ALARM bypasses Silent/DND)
    try {
      if (w.Capacitor?.Plugins?.AlarmAudio?.playAlarm) {
        w.Capacitor.Plugins.AlarmAudio.playAlarm({ usage: 'USAGE_ALARM', volume: 1.0 }).catch(() => {});
      }
    } catch {
      // ignore if running in web browser
    }

    if (this.isDutyArmed && !this.wakeLock) {
      this.requestWakeLock();
    }

    try {
      const AudioCtx = window.AudioContext || w.webkitAudioContext;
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
      gain.gain.setValueAtTime(0.35, this.ctx.currentTime);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);
      osc1.start();
      osc2.start();

      // Assign refs BEFORE the interval so the closure sees them immediately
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

      if (this.isDutyArmed && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          const pattern = [600, 200, 600, 200, 600];
          navigator.vibrate(pattern);
          this.vibrateIntervalId = setInterval(() => {
            try {
              navigator.vibrate(pattern);
            } catch {
              // ignore
            }
          }, 2400);
        } catch {
          // ignore
        }
      }
    } catch {
      // Browser autoplay policy may block audio before first user gesture
    }
  }

  public stop() {
    if (typeof window !== 'undefined') {
      const w = window as CapacitorWindow;
      try {
        if (w.Capacitor?.Plugins?.AlarmAudio?.stopAlarm) {
          w.Capacitor.Plugins.AlarmAudio.stopAlarm().catch(() => {});
        }
      } catch {
        // ignore
      }
    }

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

  public unlockAudio() {
    return this.unlockAndArm();
  }

  public startSiren() {
    return this.start();
  }

  public stopSiren() {
    return this.stop();
  }
}

export const emergencySiren = new SirenGenerator();
export const AlarmAudioEngine = SirenGenerator;
export const alarmEngine = emergencySiren;
