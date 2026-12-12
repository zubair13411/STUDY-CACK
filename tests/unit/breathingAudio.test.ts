import { describe, expect, it, vi } from 'vitest';
import { breathingAudio } from '../../packages/features/src/app/breathingAudio';

describe('Stress Studio Breathing Audio Synthesizer', () => {
  it('manages enabled/muted state accurately', () => {
    breathingAudio.setEnabled(false);
    expect(breathingAudio.getEnabled()).toBe(false);

    breathingAudio.setEnabled(true);
    expect(breathingAudio.getEnabled()).toBe(true);
  });

  it('handles playPhase and stop safely without errors in environment without physical audio output', () => {
    expect(() => {
      // Box Breathing phase 0 (Inhale)
      breathingAudio.playPhase('box', 0, 4);
      // Box Breathing phase 1 (Hold)
      breathingAudio.playPhase('box', 1, 4);
      // Box Breathing phase 2 (Exhale)
      breathingAudio.playPhase('box', 2, 4);
      // Box Breathing phase 3 (Rest)
      breathingAudio.playPhase('box', 3, 4);
      // Stop
      breathingAudio.stop();

      // Extended Exhale phase 0 (Inhale)
      breathingAudio.playPhase('calm_exhale', 0, 4);
      // Extended Exhale phase 1 (Exhale)
      breathingAudio.playPhase('calm_exhale', 1, 6);
      // Stop
      breathingAudio.stop();
    }).not.toThrow();
  });
});
