import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import {
  formatClockDigits,
  formatNumber,
  t,
  type BreathingPatternCopy,
} from '../../../core/src';
import { EditorialCard } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';
import { breathingAudio } from './breathingAudio';

export const StressStudioView: React.FC = () => {
  const { language } = useStudyCakeStore();
  const copy = t(language);
  const patterns = copy.stress.patterns;
  const exercises = copy.stress.exercises;
  const prompts = copy.stress.prompts;

  const [selectedPatternId, setSelectedPatternId] = useState<'box' | 'calm_exhale'>('box');
  const selectedPattern = patterns.find((p) => p.id === selectedPatternId) ?? patterns[0];

  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(selectedPattern.phases[0].seconds);
  const [cyclesDone, setCyclesDone] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [pauseSecondsLeft, setPauseSecondsLeft] = useState(120);
  const [pauseActive, setPauseActive] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);

  // Synchronized Breathing Audio playback for Box Breathing and Extended Exhale
  useEffect(() => {
    if (running && soundEnabled) {
      const currentDuration = selectedPattern.phases[phaseIdx]?.seconds ?? 4;
      breathingAudio.playPhase(selectedPatternId, phaseIdx, currentDuration);
    } else {
      breathingAudio.stop();
    }
  }, [running, phaseIdx, selectedPatternId, soundEnabled, selectedPattern]);

  // Clean up audio playback on unmount
  useEffect(() => {
    return () => {
      breathingAudio.stop();
    };
  }, []);

  // Main breathing timer tick
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (phaseIdx + 1) % selectedPattern.phases.length;
        setPhaseIdx(nextIdx);
        if (nextIdx === 0) setCyclesDone((c) => c + 1);
        return selectedPattern.phases[nextIdx].seconds;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, phaseIdx, selectedPattern]);

  useEffect(() => {
    if (!pauseActive) return;
    const id = window.setInterval(() => {
      setPauseSecondsLeft((prev) => {
        if (prev <= 1) {
          setPauseActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pauseActive]);

  const switchPattern = (pattern: BreathingPatternCopy) => {
    setRunning(false);
    breathingAudio.stop();
    setSelectedPatternId(pattern.id);
    setPhaseIdx(0);
    setSecondsLeft(pattern.phases[0].seconds);
    setCyclesDone(0);
  };

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      breathingAudio.setEnabled(next);
      return next;
    });
  };

  const handleReset = () => {
    setRunning(false);
    breathingAudio.stop();
    setPhaseIdx(0);
    setSecondsLeft(selectedPattern.phases[0].seconds);
    setCyclesDone(0);
  };

  const currentPhase = selectedPattern.phases[phaseIdx] ?? selectedPattern.phases[0];
  const pauseClock = `${String(Math.floor(pauseSecondsLeft / 60)).padStart(2, '0')}:${String(
    pauseSecondsLeft % 60
  ).padStart(2, '0')}`;

  // Organic scale for breathing companion circle
  const circleScaleClass = !running
    ? 'scale-100'
    : selectedPatternId === 'box'
      ? phaseIdx === 0
        ? 'scale-115' // Inhale
        : phaseIdx === 1
          ? 'scale-115' // Hold
          : phaseIdx === 2
            ? 'scale-90' // Exhale
            : 'scale-90' // Rest
      : phaseIdx === 0
        ? 'scale-115' // Inhale
        : 'scale-90'; // Extended Exhale

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.stress.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.stress.title}</h1>
        <p className="mt-2 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.stress.disclaimer}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard warm className="lg:col-span-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {patterns.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => switchPattern(p)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    selectedPattern.id === p.id
                      ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                      : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34]'
                  }`}
                >
                  {p.title}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? copy.stress.soundOn : copy.stress.soundOff}
              title={soundEnabled ? copy.stress.soundOn : copy.stress.soundOff}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                soundEnabled
                  ? 'border-[#24231F] dark:border-[#E8D99C] bg-white dark:bg-[#24231F] text-[#24231F] dark:text-[#FAF8F1]'
                  : 'border-[#D8D0B9] dark:border-[#3F3C34] text-[#5C584D] dark:text-[#C8C0AA]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#A87B65]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="text-[11px]">{soundEnabled ? copy.stress.soundOn : copy.stress.soundOff}</span>
            </button>
          </div>

          <p className="text-sm text-[#34322D] dark:text-[#C8C0AA]">{selectedPattern.description}</p>

          <div className="py-10 bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl text-center">
            <div
              className={`w-36 h-36 mx-auto rounded-full border-2 border-[#24231F] dark:border-[#E8D99C] bg-[#F2E8C8]/70 dark:bg-[#2E2C26] flex flex-col items-center justify-center transition-transform duration-1000 ease-in-out shadow-xs ${circleScaleClass}`}
            >
              <span className="font-editorial text-4xl tabular-nums">
                {formatNumber(secondsLeft, language)}
              </span>
              <span className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">{copy.stress.secUnit}</span>
            </div>
            <p className="mt-5 font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1] transition-all">
              {currentPhase.label}
            </p>
            <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
              {copy.stress.completedCyclesLabel} {formatNumber(cyclesDone, language)}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-95 transition-opacity"
              >
                {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{running ? copy.stress.pauseBtn : copy.stress.beginBreathingBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{copy.common.reset}</span>
              </button>
            </div>
          </div>
        </EditorialCard>

        <div className="lg:col-span-6 space-y-6">
          <EditorialCard>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-xl">{copy.stress.mindfulPauseTitle}</h2>
                <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.stress.mindfulPauseSubtitle}</p>
              </div>
              <span className="font-editorial text-2xl tabular-nums">
                {formatClockDigits(pauseClock, language)}
              </span>
            </div>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={() => setPauseActive((v) => !v)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
              >
                {pauseActive ? copy.stress.pauseBreakBtn : copy.stress.startBreakBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPauseActive(false);
                  setPauseSecondsLeft(120);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
              >
                {copy.common.reset}
              </button>
            </div>
          </EditorialCard>

          <EditorialCard>
            <h2 className="font-editorial text-xl">{copy.stress.exercisesTitle}</h2>
            <div className="mt-4 space-y-4 divide-y divide-[#D8D0B9] dark:divide-[#3F3C34]">
              {exercises.map((ex, i) => (
                <div key={ex.id} className={i > 0 ? 'pt-4' : ''}>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold">{ex.title}</h3>
                    <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA] shrink-0">{ex.duration}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">{ex.steps}</p>
                </div>
              ))}
            </div>
          </EditorialCard>

          <EditorialCard warm>
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl">{copy.stress.reflectionTitle}</h2>
              <button
                type="button"
                onClick={() => setPromptIndex((i) => (i + 1) % prompts.length)}
                className="text-xs font-semibold underline underline-offset-4"
              >
                {copy.stress.nextPromptBtn}
              </button>
            </div>
            <p className="mt-3 font-accent italic text-xl leading-relaxed">
              “{prompts[promptIndex % prompts.length]}”
            </p>
          </EditorialCard>
        </div>
      </div>
    </div>
  );
};
