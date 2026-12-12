/**
 * High-fidelity, soothing Web Audio synthesizer for Stress Studio breathing sessions.
 * Synthesizes organic, soft breath sounds and harmonic meditative tones
 * for Box Breathing (4-4-4-4) and Extended Exhale (4-6) without external audio files.
 */

class BreathingAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private currentSourceNodes: {
    stop: () => void;
  }[] = [];
  private isEnabled: boolean = true;

  private initContext() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ctx && !this.masterGain) {
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && !this.noiseBuffer) {
      // Generate 5 seconds of soft pink noise for organic breath texture
      const bufferSize = this.ctx.sampleRate * 5;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
      this.noiseBuffer = buffer;
    }
  }

  public setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
    if (!enabled) {
      this.stop();
    }
  }

  public getEnabled(): boolean {
    return this.isEnabled;
  }

  public stop() {
    if (!this.ctx || !this.masterGain) return;
    try {
      // Fade out immediately to avoid clicks
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);

      setTimeout(() => {
        this.currentSourceNodes.forEach((node) => {
          try {
            node.stop();
          } catch {
            // Already stopped
          }
        });
        this.currentSourceNodes = [];
        if (this.masterGain && this.ctx) {
          this.masterGain.gain.setValueAtTime(0.35, this.ctx.currentTime);
        }
      }, 90);
    } catch {
      // Fallback
    }
  }

  /**
   * Triggers the continuous acoustic sound corresponding to the active breathing phase.
   */
  public playPhase(patternId: 'box' | 'calm_exhale', phaseIdx: number, durationSec: number) {
    if (!this.isEnabled) return;
    this.initContext();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    this.stop(); // Stop previous phase smoothly

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const end = now + durationSec;

    // Local gain for this specific phase
    const phaseGain = ctx.createGain();
    phaseGain.connect(this.masterGain);

    if (patternId === 'box') {
      // Box Breathing: Inhale (4s), Hold (4s), Exhale (4s), Rest (4s)
      if (phaseIdx === 0) {
        // INHALE: Soft rising swell (warm 216Hz tone + soft breath air intake)
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(256, end);

        oscGain.gain.setValueAtTime(0.001, now);
        oscGain.gain.linearRampToValueAtTime(0.18, now + durationSec * 0.8);
        oscGain.gain.linearRampToValueAtTime(0.14, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);

        // Breath noise filter sweep upwards (simulating nasal air intake)
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.Q.value = 1.2;
        noiseFilter.frequency.setValueAtTime(250, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(650, end);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.001, now);
        noiseGain.gain.linearRampToValueAtTime(0.12, now + durationSec * 0.85);
        noiseGain.gain.linearRampToValueAtTime(0.08, end);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(phaseGain);
        noise.start(now);
        noise.stop(end);
        this.currentSourceNodes.push(noise);

      } else if (phaseIdx === 1) {
        // HOLD: Steady, gentle stillness hum (256Hz + 432Hz subtle harmony)
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(256, now);

        oscGain.gain.setValueAtTime(0.12, now);
        oscGain.gain.linearRampToValueAtTime(0.08, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);

        // Low grounding overtone
        const sub = ctx.createOscillator();
        const subGain = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(128, now);
        subGain.gain.setValueAtTime(0.05, now);
        subGain.gain.linearRampToValueAtTime(0.03, end);
        sub.connect(subGain);
        subGain.connect(phaseGain);
        sub.start(now);
        sub.stop(end);
        this.currentSourceNodes.push(sub);

      } else if (phaseIdx === 2) {
        // EXHALE: Soft descending breath sigh (warm descent from 256Hz down to 180Hz)
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(256, now);
        osc.frequency.exponentialRampToValueAtTime(180, end);

        oscGain.gain.setValueAtTime(0.14, now);
        oscGain.gain.exponentialRampToValueAtTime(0.002, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);

        // Soft ocean breath exhale
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.setValueAtTime(600, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(160, end);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.13, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, end);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(phaseGain);
        noise.start(now);
        noise.stop(end);
        this.currentSourceNodes.push(noise);

      } else {
        // REST: Calm subtle stillness tone tapering softly
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, now);

        oscGain.gain.setValueAtTime(0.04, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);
      }

    } else {
      // Extended Exhale: Inhale (4s), Extended Exhale (6s)
      if (phaseIdx === 0) {
        // INHALE (4s): Calming rise tuned to 174 Hz (deep muscle tension relief)
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(174, now);
        osc.frequency.exponentialRampToValueAtTime(220, end);

        oscGain.gain.setValueAtTime(0.001, now);
        oscGain.gain.linearRampToValueAtTime(0.18, now + durationSec * 0.8);
        oscGain.gain.linearRampToValueAtTime(0.14, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);

        // Gentle breath intake
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.Q.value = 1.0;
        noiseFilter.frequency.setValueAtTime(220, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(550, end);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.001, now);
        noiseGain.gain.linearRampToValueAtTime(0.11, now + durationSec * 0.85);
        noiseGain.gain.linearRampToValueAtTime(0.07, end);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(phaseGain);
        noise.start(now);
        noise.stop(end);
        this.currentSourceNodes.push(noise);

      } else {
        // EXTENDED EXHALE (6s): Long, slow, soothing parasympathetic exhale release
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(140, end);

        oscGain.gain.setValueAtTime(0.15, now);
        // Gradual, long release over 6 seconds
        oscGain.gain.exponentialRampToValueAtTime(0.001, end);

        osc.connect(oscGain);
        oscGain.connect(phaseGain);
        osc.start(now);
        osc.stop(end);
        this.currentSourceNodes.push(osc);

        // Long ocean breath exhale
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        noise.loop = true;
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        noiseFilter.frequency.setValueAtTime(520, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(110, end);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.14, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, end);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(phaseGain);
        noise.start(now);
        noise.stop(end);
        this.currentSourceNodes.push(noise);
      }
    }
  }
}

export const breathingAudio = new BreathingAudioEngine();
