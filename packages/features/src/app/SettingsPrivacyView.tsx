import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteUser } from 'firebase/auth';
import { Check, Copy, Download, ExternalLink, Globe, HelpCircle, Mail, MessageCircle, Send, Trash2 } from 'lucide-react';
import {
  localizeValidationMessage,
  STUDY_CAKE_LIVE_URL,
  t,
  userProfileSchema,
  type AppLanguage,
  type AppTheme,
  type EducationalLevel,
  type RestDay,
} from '../../../core/src';
import { auth, studyCakeRepo } from '../../../data/src';
import { EditorialCard, FeedbackBanner } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

export const SettingsPrivacyView: React.FC = () => {
  const navigate = useNavigate();
  const {
    uid,
    email,
    profile,
    preferences,
    language,
    theme,
    setLanguage,
    setTheme,
    saveProfile,
    savePreferences,
    clearWorkspace,
  } = useStudyCakeStore();

  const copy = t(language);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [educationalLevel, setEducationalLevel] = useState<EducationalLevel>(profile?.educationalLevel ?? 'college');
  const [dailyAvailableMinutes, setDailyAvailableMinutes] = useState(profile?.dailyAvailableMinutes ?? 180);
  const [preferredRestDay, setPreferredRestDay] = useState<RestDay>(profile?.preferredRestDay ?? 'friday');
  const [isUnder18, setIsUnder18] = useState(profile?.isUnder18 ?? false);

  const [wellbeingTrackingEnabled, setWellbeingTrackingEnabled] = useState(
    preferences?.wellbeingTrackingEnabled ?? true
  );
  const [reducedMotion, setReducedMotion] = useState(preferences?.reducedMotion ?? false);
  const [defaultFocusMinutes, setDefaultFocusMinutes] = useState(preferences?.defaultFocusMinutes ?? 25);
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState(preferences?.defaultBreakMinutes ?? 5);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [suggestionText, setSuggestionText] = useState('');
  const [copiedLiveUrl, setCopiedLiveUrl] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const handleCopyLiveWebsite = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(STUDY_CAKE_LIVE_URL);
      }
      setCopiedLiveUrl(true);
      setTimeout(() => setCopiedLiveUrl(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleSendSuggestion = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    if (!suggestionText.trim()) return;
    const subject = encodeURIComponent('Study Cake Student Suggestion & Support');
    const body = encodeURIComponent(suggestionText);
    window.location.href = `mailto:mdzubairhossain69@gmail.com?subject=${subject}&body=${body}`;
    setFeedback({ tone: 'success', message: copy.settings.suggestionSentToast });
    setSuggestionText('');
  };

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setEducationalLevel(profile.educationalLevel);
    setDailyAvailableMinutes(profile.dailyAvailableMinutes);
    setPreferredRestDay(profile.preferredRestDay);
    setIsUnder18(profile.isUnder18);
  }, [profile]);

  useEffect(() => {
    if (!preferences) return;
    setWellbeingTrackingEnabled(preferences.wellbeingTrackingEnabled);
    setReducedMotion(preferences.reducedMotion);
    setDefaultFocusMinutes(preferences.defaultFocusMinutes);
    setDefaultBreakMinutes(preferences.defaultBreakMinutes);
  }, [preferences]);

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setFeedback(null);

    const parsed = userProfileSchema.safeParse({
      fullName,
      educationalLevel,
      dailyAvailableMinutes: Number(dailyAvailableMinutes),
      preferredRestDay,
      isUnder18,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message
          ? localizeValidationMessage(parsed.error.issues[0].message, copy)
          : copy.settings.invalidProfileMsg,
      });
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      await saveProfile({
        uid,
        fullName: parsed.data.fullName,
        email: email || profile?.email || `${uid}@studycake.local`,
        educationalLevel: parsed.data.educationalLevel,
        dailyAvailableMinutes: parsed.data.dailyAvailableMinutes,
        preferredRestDay: parsed.data.preferredRestDay,
        isUnder18: parsed.data.isUnder18,
        acceptedTermsAt: profile?.acceptedTermsAt ?? now,
        version: (profile?.version ?? 0) + 1,
        createdAt: profile?.createdAt ?? now,
        updatedAt: now,
      });

      await savePreferences({
        uid,
        language,
        theme,
        reducedMotion,
        wellbeingTrackingEnabled,
        defaultFocusMinutes: Number(defaultFocusMinutes),
        defaultBreakMinutes: Number(defaultBreakMinutes),
        version: (preferences?.version ?? 0) + 1,
        createdAt: preferences?.createdAt ?? now,
        updatedAt: now,
      });

      setFeedback({ tone: 'success', message: copy.settings.savedMsg });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (!uid) return;
    setFeedback(null);
    try {
      const json = await studyCakeRepo.exportUserData(uid);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-cake-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ tone: 'success', message: copy.settings.exportDoneMsg });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleDeleteAccount = async () => {
    if (!uid) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await studyCakeRepo.deleteAllUserData(uid);
      if (auth?.currentUser) {
        await deleteUser(auth.currentUser);
      }
      clearWorkspace();
      navigate('/', { replace: true });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message:
          err instanceof Error && err.message.includes('requires-recent-login')
            ? copy.settings.recentLoginError
            : err instanceof Error
              ? err.message
              : copy.settings.deleteErrorFallback,
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34]">
        <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.settings.eyebrow}</p>
        <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.settings.title}</h1>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          language={language}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <form onSubmit={handleSaveAll} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-7 space-y-5">
          <h2 className="font-editorial text-xl">{copy.settings.profileTitle}</h2>
          <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
            {copy.settings.signedInAsPrefix} {email}
          </p>

          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold mb-1">
              {copy.settings.fullNameLabel}
            </label>
            <input
              id="set-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="set-level" className="block text-xs font-semibold mb-1">
                {copy.settings.levelLabel}
              </label>
              <select
                id="set-level"
                value={educationalLevel}
                onChange={(e) => setEducationalLevel(e.target.value as EducationalLevel)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="school">{copy.enums.educationalLevel.school}</option>
                <option value="college">{copy.enums.educationalLevel.college}</option>
                <option value="university">{copy.enums.educationalLevel.university}</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-cap" className="block text-xs font-semibold mb-1">
                {copy.settings.capacityLabel}
              </label>
              <input
                id="set-cap"
                type="number"
                min={30}
                max={960}
                value={dailyAvailableMinutes}
                onChange={(e) => setDailyAvailableMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="set-rest" className="block text-xs font-semibold mb-1">
                {copy.settings.restDayLabel}
              </label>
              <select
                id="set-rest"
                value={preferredRestDay}
                onChange={(e) => setPreferredRestDay(e.target.value as RestDay)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              >
                <option value="friday">{copy.enums.restDay.friday}</option>
                <option value="saturday">{copy.enums.restDay.saturday}</option>
                <option value="sunday">{copy.enums.restDay.sunday}</option>
                <option value="none">{copy.enums.restDay.none}</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={isUnder18}
              onChange={(e) => setIsUnder18(e.target.checked)}
              className="w-4 h-4 accent-[#24231F]"
            />
            <span>{copy.settings.under18Label}</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] disabled:opacity-50"
          >
            {saving ? copy.routine.savingAuto : copy.settings.saveChangesBtn}
          </button>
        </EditorialCard>

        <div className="lg:col-span-5 space-y-6">
          <EditorialCard warm className="space-y-4">
            <h2 className="font-editorial text-xl">{copy.settings.appearanceTitle}</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-lang" className="block text-xs font-semibold mb-1">
                  {copy.settings.languageLabel}
                </label>
                <select
                  id="set-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
                >
                  <option value="en">{copy.common.english}</option>
                  <option value="bn">{copy.common.bangla}</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-theme" className="block text-xs font-semibold mb-1">
                  {copy.settings.themeLabel}
                </label>
                <select
                  id="set-theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as AppTheme)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17]"
                >
                  <option value="light">{copy.settings.themeLight}</option>
                  <option value="dark">{copy.settings.themeDark}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="set-foc" className="block text-xs font-semibold mb-1">
                  {copy.settings.defaultFocusLabel}
                </label>
                <input
                  id="set-foc"
                  type="number"
                  min={5}
                  max={120}
                  value={defaultFocusMinutes}
                  onChange={(e) => setDefaultFocusMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="set-brk" className="block text-xs font-semibold mb-1">
                  {copy.settings.defaultBreakLabel}
                </label>
                <input
                  id="set-brk"
                  type="number"
                  min={1}
                  max={60}
                  value={defaultBreakMinutes}
                  onChange={(e) => setDefaultBreakMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#1B1A17] tabular-nums"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={wellbeingTrackingEnabled}
                onChange={(e) => setWellbeingTrackingEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#24231F]"
              />
              <span>{copy.settings.enableWellbeingLabel}</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="w-4 h-4 accent-[#24231F]"
              />
              <span>{copy.settings.reduceMotionLabel}</span>
            </label>
          </EditorialCard>

          <EditorialCard className="space-y-4">
            <h2 className="font-editorial text-xl">{copy.settings.portabilityTitle}</h2>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#24231F] dark:border-[#D8D0B9]"
            >
              <Download className="w-4 h-4" />
              <span>{copy.settings.exportBtn}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-[#C98A7A] text-[#5C2318] dark:text-[#F6D6CE]"
              >
                <Trash2 className="w-4 h-4" />
                <span>{copy.settings.deleteBtn}</span>
              </button>
            ) : (
              <div className="p-4 rounded-lg border border-[#C98A7A] bg-[#F8EAE6] dark:bg-[#3A221D] space-y-3 text-xs">
                <p className="font-semibold">{copy.settings.deleteConfirmPrompt}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDeleteAccount()}
                    className="px-4 py-2 font-semibold rounded-md bg-[#5C2318] text-white"
                  >
                    {deleting ? copy.settings.deletingBtn : copy.settings.confirmDeleteBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 rounded-md border border-[#D8D0B9]"
                  >
                    {copy.common.cancel}
                  </button>
                </div>
              </div>
            )}
          </EditorialCard>

          <EditorialCard className="space-y-4">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#34322D] dark:text-[#E8D99C]" />
              <h2 className="font-editorial text-xl">{copy.settings.liveWebsiteHeading}</h2>
            </div>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
              {copy.settings.liveWebsiteDesc}
            </p>
            <div className="p-3 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <code className="text-xs font-mono text-[#24231F] dark:text-[#FAF8F1] select-all">
                {STUDY_CAKE_LIVE_URL}
              </code>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={STUDY_CAKE_LIVE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
                >
                  <span>{copy.getApp.visitLiveSiteBtn}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={handleCopyLiveWebsite}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26]"
                >
                  {copiedLiveUrl ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLiveUrl ? copy.common.liveUrlCopied : copy.common.copyLiveUrl}</span>
                </button>
              </div>
            </div>
          </EditorialCard>

          <EditorialCard className="space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#34322D] dark:text-[#E8D99C]" />
              <h2 className="font-editorial text-xl">{copy.settings.supportTitle}</h2>
            </div>
            <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
              {copy.settings.supportDesc}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href="https://wa.me/8801888143844?text=Hi%20Study%20Cake%20Support"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#25D366] text-white hover:opacity-90 transition-opacity"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{copy.settings.whatsappBtn}</span>
              </a>
              <a
                href="mailto:mdzubairhossain69@gmail.com?subject=Study%20Cake%20Support"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
              >
                <Mail className="w-4 h-4" />
                <span>{copy.settings.emailBtn}</span>
              </a>
            </div>

            <div className="space-y-3 pt-3 border-t border-[#D8D0B9] dark:border-[#3F3C34]">
              <label htmlFor="suggestion-input" className="block text-xs font-semibold">
                {copy.settings.suggestionPrompt}
              </label>
              <textarea
                id="suggestion-input"
                rows={3}
                value={suggestionText}
                onChange={(e) => setSuggestionText(e.target.value)}
                placeholder={copy.settings.suggestionPlaceholder}
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
              />
              <button
                type="button"
                onClick={handleSendSuggestion}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#24231F] dark:border-[#E8D99C]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{copy.settings.sendSuggestionBtn}</span>
              </button>
            </div>
          </EditorialCard>
        </div>
      </form>
    </div>
  );
};
