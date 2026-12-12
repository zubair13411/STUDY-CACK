/**
 * Synthesizes gentle yet unmistakable Web Audio chimes & repeating study alarms
 * without external audio files or third-party assets.
 */

class StudyAlarmAudioEngine {
  private ctx: AudioContext | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private autoStopTimer: ReturnType<typeof setTimeout> | null = null;
  private activeNodes: Array<{ stop: () => void }> = [];
  private unlockListenersBound = false;
  private pendingGainOnUnlock: number | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.pendingGainOnUnlock !== null && this.ctx?.state === 'running') {
            const gain = this.pendingGainOnUnlock;
            this.pendingGainOnUnlock = null;
            this.triggerChimeSequence(gain);
          }
        })
        .catch(() => {
          // Ignore resume restrictions before user gesture
        });
    }
    return this.ctx;
  }

  public unlockAudio(): void {
    if (typeof window === 'undefined') return;
    if (!this.unlockListenersBound) {
      this.unlockListenersBound = true;
      const unlockHandler = () => {
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'running' && this.pendingGainOnUnlock !== null) {
          const gain = this.pendingGainOnUnlock;
          this.pendingGainOnUnlock = null;
          this.triggerChimeSequence(gain);
        }
      };
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
    }
    this.ensureContext();
  }

  private triggerChimeSequence(gainPeak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      this.pendingGainOnUnlock = gainPeak;
      return;
    }
    this.pendingGainOnUnlock = null;

    const now = ctx.currentTime;
    // Warm editorial bell triad (C5 -> E5 -> G5 -> C6)
    const notes = [
      { freq: 523.25, offset: 0, duration: 0.7 },
      { freq: 659.25, offset: 0.16, duration: 0.7 },
      { freq: 783.99, offset: 0.32, duration: 0.85 },
      { freq: 1046.5, offset: 0.48, duration: 1.0 },
    ];

    for (const note of notes) {
      try {
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq, now + note.offset);

        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(note.freq * 2, now + note.offset);

        const harmGain = ctx.createGain();
        harmGain.gain.setValueAtTime(gainPeak * 0.18, now + note.offset);
        harmGain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration * 0.65);

        gain.gain.setValueAtTime(0.0001, now + note.offset);
        gain.gain.linearRampToValueAtTime(gainPeak, now + note.offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration);

        osc.connect(gain);
        harmonic.connect(harmGain);
        harmGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + note.offset);
        osc.stop(now + note.offset + note.duration + 0.05);
        harmonic.start(now + note.offset);
        harmonic.stop(now + note.offset + note.duration + 0.05);

        this.activeNodes.push(osc, harmonic);
      } catch {
        // Ignore stopped/disconnected WebAudio errors
      }
    }
  }

  public playSingleReminderChime(): void {
    this.unlockAudio();
    this.triggerChimeSequence(0.2);
  }

  public playAlarmLoop(maxDurationMs = 45_000): void {
    this.stopAlarmSound();
    this.unlockAudio();
    this.triggerChimeSequence(0.28);
    if (typeof window === 'undefined') return;

    this.loopTimer = setInterval(() => {
      this.triggerChimeSequence(0.28);
    }, 2400);

    this.autoStopTimer = setTimeout(() => {
      this.stopAlarmSound();
    }, maxDurationMs);
  }

  public stopAlarmSound(): void {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.autoStopTimer !== null) {
      clearTimeout(this.autoStopTimer);
      this.autoStopTimer = null;
    }
    for (const node of this.activeNodes) {
      try {
        node.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeNodes = [];
  }
}

export const studyAlarmAudio = new StudyAlarmAudioEngine();

export function unlockAlarmAudio(): void {
  studyAlarmAudio.unlockAudio();
}

export function playSingleReminderChime(): void {
  studyAlarmAudio.playSingleReminderChime();
}

export function playAlarmLoop(maxDurationMs?: number): void {
  studyAlarmAudio.playAlarmLoop(maxDurationMs);
}

export function stopAlarmSound(): void {
  studyAlarmAudio.stopAlarmSound();
}
