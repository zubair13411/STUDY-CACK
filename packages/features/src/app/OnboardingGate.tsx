import React, { useState } from 'react';
import {
  localizeValidationMessage,
  t,
  userProfileSchema,
  type EducationalLevel,
  type RestDay,
  type UserProfile,
} from '../../../core/src';
import { auth, flushSyncQueue } from '../../../data/src';
import { FeedbackBanner, StudyCakeWordmark } from '../../../design-system/src';
import { detectDeviceTimezone } from '../../../notifications/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const OnboardingGate: React.FC = () => {
  const {
    uid,
    email,
    language,
    setLanguage,
    theme,
    saveProfile,
    savePreferences,
    saveNotificationSettings,
  } = useStudyCakeStore();
  const copy = t(language);

  const pendingName =
    (uid && localStorage.getItem(`sc_pending_name_${uid}`)) ||
    auth?.currentUser?.displayName ||
    '';

  const [fullName, setFullName] = useState(pendingName);
  const [educationalLevel, setEducationalLevel] = useState<EducationalLevel>('college');
  const [dailyAvailableMinutes, setDailyAvailableMinutes] = useState(180);
  const [preferredRestDay, setPreferredRestDay] = useState<RestDay>('friday');
  const [isUnder18, setIsUnder18] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!uid) return;

    const parsed = userProfileSchema.safeParse({
      fullName,
      educationalLevel,
      dailyAvailableMinutes: Number(dailyAvailableMinutes),
      preferredRestDay,
      isUnder18,
    });

    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue ? localizeValidationMessage(issue.message, copy) : copy.onboarding.checkDetailsError);
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const profile: UserProfile = {
        uid,
        fullName: parsed.data.fullName,
        email: email || `${uid}@studycake.local`,
        educationalLevel: parsed.data.educationalLevel,
        dailyAvailableMinutes: parsed.data.dailyAvailableMinutes,
        preferredRestDay: parsed.data.preferredRestDay,
        isUnder18: parsed.data.isUnder18,
        acceptedTermsAt: now,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };

      await savePreferences({
        uid,
        language,
        theme,
        reducedMotion: false,
        wellbeingTrackingEnabled: true,
        defaultFocusMinutes: 25,
        defaultBreakMinutes: 5,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      await saveNotificationSettings({
        uid,
        deadlineReminders: true,
        focusReminders: true,
        breakReminders: true,
        revisionReminders: true,
        quietHoursEnabled: true,
        quietStart: '22:00',
        quietEnd: '07:00',
        preferredReminderTime: '09:00',
        notificationLanguage: language,
        timezone: detectDeviceTimezone(),
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      await saveProfile(profile);
      localStorage.removeItem(`sc_pending_name_${uid}`);
      await Promise.race([
        flushSyncQueue({ force: true, ownerUid: uid }),
        new Promise<void>((resolve) => setTimeout(resolve, 3500)),
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.onboarding.saveError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1] flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-8 sm:p-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <StudyCakeWordmark />
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="px-2.5 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26]"
          >
            {language === 'en' ? 'বাংলা' : 'EN'}
          </button>
        </div>

        <div>
          <h1 className="font-editorial text-3xl">{copy.onboarding.heading}</h1>
          <p className="mt-2 text-sm text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
            {copy.onboarding.subtitle}
          </p>
        </div>

        {error && (
          <FeedbackBanner tone="error" message={error} onDismiss={() => setError(null)} language={language} />
        )}

        <form onSubmit={handleComplete} className="space-y-5">
          <div>
            <label htmlFor="onboard-name" className="block text-xs font-semibold mb-1.5">
              {copy.onboarding.nameLabel}
            </label>
            <input
              id="onboard-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={copy.onboarding.namePlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold mb-2">{copy.onboarding.levelLabel}</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { value: 'school', label: copy.enums.educationalLevel.school },
                  { value: 'college', label: copy.enums.educationalLevel.college },
                  { value: 'university', label: copy.enums.educationalLevel.university },
                ] as { value: EducationalLevel; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setEducationalLevel(opt.value)}
                  className={`px-3.5 py-3 text-xs font-semibold rounded-lg border text-left transition-colors ${
                    educationalLevel === opt.value
                      ? 'bg-[#E8D99C] border-[#24231F] text-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F]'
                      : 'border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onboard-capacity" className="block text-xs font-semibold mb-1.5">
                {copy.onboarding.capacityLabel}
              </label>
              <input
                id="onboard-capacity"
                type="number"
                min={30}
                max={720}
                step={15}
                value={dailyAvailableMinutes}
                onChange={(e) => setDailyAvailableMinutes(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="onboard-rest" className="block text-xs font-semibold mb-1.5">
                {copy.onboarding.restDayLabel}
              </label>
              <select
                id="onboard-rest"
                value={preferredRestDay}
                onChange={(e) => setPreferredRestDay(e.target.value as RestDay)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="friday">{copy.enums.restDay.friday}</option>
                <option value="saturday">{copy.enums.restDay.saturday}</option>
                <option value="sunday">{copy.enums.restDay.sunday}</option>
                <option value="none">{copy.enums.restDay.noneFlexible}</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-3 text-xs text-[#34322D] dark:text-[#C8C0AA] cursor-pointer">
            <input
              type="checkbox"
              checked={isUnder18}
              onChange={(e) => setIsUnder18(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#24231F]"
            />
            <span>{copy.onboarding.under18Label}</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 px-5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50"
          >
            {saving ? copy.onboarding.savingBtn : copy.onboarding.submitBtn}
          </button>
        </form>
      </div>
    </div>
  );
};
