import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, ExternalLink, History, Moon, Send, ShieldAlert, Smartphone, Trash2 } from 'lucide-react';
import {
  formatLocalizedDate,
  formatLocalizedDateTime,
  formatNumber,
  formatPlatformName,
  formatTemplate,
  formatTimeString,
  getDueRevisionPlans,
  localizeValidationMessage,
  notificationSettingsSchema,
  t,
  toDateKey,
  type AppLanguage,
} from '../../../core/src';
import type { LocalNotificationDeviceRecord, LocalNotificationHistoryEntry } from '../../../data/src';
import { EditorialCard, FeedbackBanner } from '../../../design-system/src';
import {
  clearUserNotificationHistory,
  detectDeviceTimezone,
  dispatchImmediateNotification,
  getNotificationCapabilities,
  getRoutineAlarmsOverrideQuietHours,
  getUserNotificationHistory,
  isTimestampInQuietHours,
  listUserNotificationDevices,
  playSingleReminderChime,
  registerNotificationDeviceForUser,
  removeDeviceById,
  requestPlatformNotificationPermission,
  setRoutineAlarmsOverrideQuietHours,
  subscribePlatformPermissionChanges,
  type NotificationPlatformCapabilities,
} from '../../../notifications/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

const COMMON_TIMEZONES = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'UTC',
];

export const NotificationsView: React.FC = () => {
  const {
    uid,
    language,
    notificationSettings,
    tasks,
    revisionPlans,
    saveNotificationSettings,
  } = useStudyCakeStore();

  const copy = t(language);
  const detectedTz = useMemo(() => detectDeviceTimezone(), []);
  const timezoneChoices = useMemo(() => {
    const list = [detectedTz, ...COMMON_TIMEZONES];
    return Array.from(new Set(list));
  }, [detectedTz]);

  const [deadlineReminders, setDeadlineReminders] = useState(notificationSettings?.deadlineReminders ?? true);
  const [focusReminders, setFocusReminders] = useState(notificationSettings?.focusReminders ?? true);
  const [breakReminders, setBreakReminders] = useState(notificationSettings?.breakReminders ?? true);
  const [revisionReminders, setRevisionReminders] = useState(notificationSettings?.revisionReminders ?? true);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(notificationSettings?.quietHoursEnabled ?? true);
  const [quietStart, setQuietStart] = useState(notificationSettings?.quietStart ?? '22:00');
  const [quietEnd, setQuietEnd] = useState(notificationSettings?.quietEnd ?? '07:00');
  const [preferredReminderTime, setPreferredReminderTime] = useState(
    notificationSettings?.preferredReminderTime ?? '09:00'
  );
  const [notificationLanguage, setNotificationLanguage] = useState<AppLanguage>(
    notificationSettings?.notificationLanguage ?? language
  );
  const [timezone, setTimezone] = useState(notificationSettings?.timezone ?? detectedTz);
  const [overrideQuietAlarms, setOverrideQuietAlarms] = useState(() => getRoutineAlarmsOverrideQuietHours());

  const [capabilities, setCapabilities] = useState<NotificationPlatformCapabilities | null>(null);
  const [devices, setDevices] = useState<LocalNotificationDeviceRecord[]>([]);
  const [history, setHistory] = useState<LocalNotificationHistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  const resolveBlockMessage = useCallback(
    (caps: NotificationPlatformCapabilities | null) => {
      if (caps?.blockReason === 'iframe_blocked') return copy.notifications.enableIframeMsg;
      if (caps?.blockReason === 'ios_install_required') return copy.notifications.enableIosInstallMsg;
      if (caps?.blockReason === 'insecure_context') return copy.notifications.enableInsecureMsg;
      return copy.notifications.enableDeniedMsg;
    },
    [copy.notifications]
  );

  const refreshDeviceAndHistory = useCallback(async () => {
    const caps = await getNotificationCapabilities();
    setCapabilities(caps);
    if (!uid) return;
    const [devs, hist] = await Promise.all([
      listUserNotificationDevices(uid),
      getUserNotificationHistory(uid),
    ]);
    setDevices(devs);
    setHistory(hist);
  }, [uid]);

  useEffect(() => {
    void refreshDeviceAndHistory();
    return subscribePlatformPermissionChanges((caps) => {
      setCapabilities(caps);
    });
  }, [refreshDeviceAndHistory]);

  useEffect(() => {
    if (!notificationSettings) return;
    setDeadlineReminders(notificationSettings.deadlineReminders);
    setFocusReminders(notificationSettings.focusReminders);
    setBreakReminders(notificationSettings.breakReminders);
    setRevisionReminders(notificationSettings.revisionReminders);
    setQuietHoursEnabled(notificationSettings.quietHoursEnabled);
    setQuietStart(notificationSettings.quietStart);
    setQuietEnd(notificationSettings.quietEnd);
    setPreferredReminderTime(notificationSettings.preferredReminderTime ?? '09:00');
    setNotificationLanguage(notificationSettings.notificationLanguage ?? language);
    setTimezone(notificationSettings.timezone ?? detectedTz);
  }, [notificationSettings, language, detectedTz]);

  const todayKey = toDateKey();
  const inQuietHours = isTimestampInQuietHours(new Date(), quietStart, quietEnd, quietHoursEnabled, timezone);
  const hasTimezoneMismatch = Boolean(timezone && timezone !== detectedTz);

  const upcomingReminders = useMemo(() => {
    const items: { title: string; detail: string }[] = [];
    if (deadlineReminders) {
      for (const taskItem of tasks.filter((x) => x.status !== 'completed' && x.dueDate <= todayKey)) {
        items.push({
          title: `${copy.notifications.queueDeadlinePrefix} ${taskItem.title}`,
          detail: `${copy.notifications.queueDuePrefix} ${formatLocalizedDate(taskItem.dueDate, language, 'medium')}`,
        });
      }
    }
    if (revisionReminders) {
      for (const r of getDueRevisionPlans(revisionPlans, todayKey)) {
        items.push({
          title: `${copy.notifications.queueRevisionPrefix} ${r.topic}`,
          detail: `${copy.notifications.queueScheduledPrefix} ${formatLocalizedDate(r.nextReviewDate, language, 'medium')}`,
        });
      }
    }
    return items;
  }, [deadlineReminders, revisionReminders, tasks, revisionPlans, todayKey, copy, language]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    setFeedback(null);

    const parsed = notificationSettingsSchema.safeParse({
      deadlineReminders,
      focusReminders,
      breakReminders,
      revisionReminders,
      quietHoursEnabled,
      quietStart,
      quietEnd,
      preferredReminderTime,
      notificationLanguage,
      timezone,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'error',
        message: parsed.error.issues[0]?.message
          ? localizeValidationMessage(parsed.error.issues[0].message, copy)
          : copy.notifications.invalidSettingMsg,
      });
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      await saveNotificationSettings({
        uid,
        ...parsed.data,
        version: (notificationSettings?.version ?? 0) + 1,
        createdAt: notificationSettings?.createdAt ?? now,
        updatedAt: now,
      });
      setFeedback({ tone: 'success', message: copy.notifications.savedMsg });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    } finally {
      setSaving(false);
    }
  };

  const handleEnableNotifications = async () => {
    if (!uid) return;
    setFeedback(null);
    try {
      const perm = await requestPlatformNotificationPermission();
      const latestCaps = await getNotificationCapabilities();
      setCapabilities(latestCaps);
      const reg = await registerNotificationDeviceForUser({
        uid,
        language: notificationLanguage,
        timezone,
      });
      await refreshDeviceAndHistory();

      if (perm === 'granted') {
        setFeedback({
          tone: 'success',
          message: reg.token ? copy.notifications.enableSuccessToken : copy.notifications.enableSuccessLocal,
        });
      } else if (perm === 'denied' || latestCaps.blockReason) {
        setFeedback({
          tone: 'error',
          message: resolveBlockMessage(latestCaps),
        });
      } else {
        setFeedback({
          tone: 'info',
          message: copy.notifications.enableDismissedMsg,
        });
      }
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleSyncDeviceTimezone = async () => {
    if (!uid) return;
    setTimezone(detectedTz);
    setSaving(true);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      await saveNotificationSettings({
        uid,
        deadlineReminders,
        focusReminders,
        breakReminders,
        revisionReminders,
        quietHoursEnabled,
        quietStart,
        quietEnd,
        preferredReminderTime,
        notificationLanguage,
        timezone: detectedTz,
        version: (notificationSettings?.version ?? 0) + 1,
        createdAt: notificationSettings?.createdAt ?? now,
        updatedAt: now,
      });
      setFeedback({ tone: 'success', message: copy.notifications.savedMsg });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!uid) return;
    setFeedback(null);
    try {
      playSingleReminderChime();
      const result = await dispatchImmediateNotification({
        uid,
        category: 'test',
        targetDocId: `test_${Date.now()}`,
        settings: {
          uid,
          deadlineReminders,
          focusReminders,
          breakReminders,
          revisionReminders,
          quietHoursEnabled,
          quietStart,
          quietEnd,
          preferredReminderTime,
          notificationLanguage,
          timezone,
          version: notificationSettings?.version ?? 1,
          createdAt: notificationSettings?.createdAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        language: notificationLanguage,
        bypassQuietHours: true,
      });

      await refreshDeviceAndHistory();
      setFeedback({
        tone: 'success',
        message:
          result.channel === 'android_local'
            ? copy.notifications.testSentAndroid
            : result.channel === 'web_notification'
              ? copy.notifications.testSentWeb
              : copy.notifications.testSentInApp,
      });
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    if (!uid) return;
    try {
      await removeDeviceById(uid, deviceId);
      await refreshDeviceAndHistory();
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  const handleClearHistory = async () => {
    if (!uid) return;
    try {
      await clearUserNotificationHistory(uid);
      await refreshDeviceAndHistory();
    } catch (err) {
      setFeedback({ tone: 'error', message: err instanceof Error ? err.message : copy.common.syncFailed });
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#D8D0B9] dark:border-[#3F3C34] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.notifications.eyebrow}</p>
          <h1 className="mt-1 font-editorial text-3xl sm:text-4xl">{copy.notifications.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleEnableNotifications()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#24231F] dark:border-[#E8D99C]"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {capabilities?.permissionState === 'granted'
                ? copy.notifications.refreshBtn
                : copy.notifications.enableBtn}
            </span>
          </button>
          <button
            type="button"
            onClick={() => void handleSendTest()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{copy.notifications.sendTestBtn}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          language={language}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <EditorialCard className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="flex items-start gap-3">
          {capabilities?.permissionState === 'granted' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#A87B65]" />
          )}
          <div className="space-y-1.5 min-w-0">
            <p className="font-semibold">{copy.notifications.permissionStatusTitle}</p>
            <p className="text-[#5C584D] dark:text-[#C8C0AA]">
              {!capabilities
                ? copy.notifications.checkingPermission
                : capabilities.permissionState === 'granted'
                  ? copy.notifications.permissionGrantedLabel
                  : capabilities.permissionState === 'denied'
                    ? copy.notifications.permissionDeniedLabel
                    : capabilities.permissionState === 'default'
                      ? copy.notifications.permissionDefaultLabel
                      : copy.notifications.permissionUnsupportedLabel}
            </p>
            {capabilities && (capabilities.permissionState === 'denied' || capabilities.blockReason) && (
              <div className="pt-1 space-y-2">
                <p className="text-[#5C2318] dark:text-[#F6D6CE] leading-relaxed">
                  {resolveBlockMessage(capabilities)}
                </p>
                {capabilities.blockReason === 'iframe_blocked' && typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{copy.notifications.openNewTabBtn}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3">
          <Moon className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">{copy.notifications.quietHoursTitle}</p>
            <p className="text-[#5C584D] dark:text-[#C8C0AA]">
              {inQuietHours
                ? `${copy.notifications.quietActivePrefix} (${formatTimeString(quietStart, language)} – ${formatTimeString(quietEnd, language)} · ${timezone})`
                : quietHoursEnabled
                  ? `${copy.notifications.quietPausedUntil} ${formatTimeString(quietStart, language)} (${timezone})`
                  : copy.notifications.quietDisabled}
            </p>
            <p className="text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">
              {capabilities?.fcmWebVapidConfigured
                ? copy.notifications.fcmConfigured
                : copy.notifications.localOnlyConfigured}
            </p>
          </div>
        </div>
      </EditorialCard>

      {hasTimezoneMismatch && (
        <div className="p-4 rounded-xl bg-[#FAF8F1] dark:bg-[#24231F] border border-[#C9B368] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="text-[#24231F] dark:text-[#FAF8F1]">
            {formatTemplate(copy.notifications.timezoneMismatchNotice, {
              saved: timezone,
              device: detectedTz,
            })}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSyncDeviceTimezone()}
            className="px-3.5 py-2 font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] shrink-0 self-start sm:self-auto"
          >
            {copy.notifications.syncDeviceTimezoneBtn}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <EditorialCard className="lg:col-span-7">
          <form onSubmit={handleSave} className="space-y-5">
            <h2 className="font-editorial text-xl">{copy.notifications.categoriesTitle}</h2>

            {[
              {
                label: copy.notifications.catDeadlineTitle,
                desc: copy.notifications.catDeadlineDesc,
                val: deadlineReminders,
                set: setDeadlineReminders,
              },
              {
                label: copy.notifications.catFocusTitle,
                desc: copy.notifications.catFocusDesc,
                val: focusReminders,
                set: setFocusReminders,
              },
              {
                label: copy.notifications.catBreakTitle,
                desc: copy.notifications.catBreakDesc,
                val: breakReminders,
                set: setBreakReminders,
              },
              {
                label: copy.notifications.catRevisionTitle,
                desc: copy.notifications.catRevisionDesc,
                val: revisionReminders,
                set: setRevisionReminders,
              },
            ].map((row) => (
              <label key={row.label} className="flex items-start justify-between gap-4 py-2 cursor-pointer">
                <div>
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{row.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={row.val}
                  onChange={(e) => row.set(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#24231F]"
                />
              </label>
            ))}

            <div className="pt-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="preferred-reminder-time" className="block text-xs font-semibold mb-1">
                  {copy.notifications.preferredTimeLabel}
                </label>
                <input
                  id="preferred-reminder-time"
                  type="time"
                  value={preferredReminderTime}
                  onChange={(e) => setPreferredReminderTime(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                />
              </div>

              <div>
                <label htmlFor="notification-language" className="block text-xs font-semibold mb-1">
                  {copy.notifications.notifLangLabel}
                </label>
                <select
                  id="notification-language"
                  value={notificationLanguage}
                  onChange={(e) => setNotificationLanguage(e.target.value === 'bn' ? 'bn' : 'en')}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  <option value="en">{copy.common.english}</option>
                  <option value="bn">{copy.common.bangla}</option>
                </select>
              </div>

              <div>
                <label htmlFor="notification-timezone" className="block text-xs font-semibold mb-1">
                  {copy.notifications.timezoneLabel}
                </label>
                <select
                  id="notification-timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                >
                  {timezoneChoices.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] space-y-4">
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Moon className="w-4 h-4" />
                  <div>
                    <p className="text-sm font-medium">{copy.notifications.quietHoursToggleTitle}</p>
                    <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                      {copy.notifications.quietHoursToggleDesc}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={quietHoursEnabled}
                  onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#24231F]"
                />
              </label>

              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-sm font-medium">{copy.notifications.overrideQuietAlarmsLabel}</p>
                    <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                      {copy.notifications.overrideQuietAlarmsDesc}
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={overrideQuietAlarms}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setOverrideQuietAlarms(checked);
                    setRoutineAlarmsOverrideQuietHours(checked);
                  }}
                  className="mt-1 w-4 h-4 accent-[#24231F]"
                />
              </label>

              {quietHoursEnabled && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="quiet-start" className="block text-xs font-semibold mb-1">
                      {copy.notifications.quietStartLabel}
                    </label>
                    <input
                      id="quiet-start"
                      type="time"
                      value={quietStart}
                      onChange={(e) => setQuietStart(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                    />
                  </div>
                  <div>
                    <label htmlFor="quiet-end" className="block text-xs font-semibold mb-1">
                      {copy.notifications.quietEndLabel}
                    </label>
                    <input
                      id="quiet-end"
                      type="time"
                      value={quietEnd}
                      onChange={(e) => setQuietEnd(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                    />
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] disabled:opacity-50"
            >
              {saving ? copy.routine.savingAuto : copy.notifications.saveSettingsBtn}
            </button>
          </form>
        </EditorialCard>

        <div className="lg:col-span-5 space-y-6">
          <EditorialCard warm className="space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4" />
              <h2 className="font-editorial text-xl">{copy.notifications.queuePreviewTitle}</h2>
            </div>

            {inQuietHours ? (
              <p className="text-xs text-[#34322D] dark:text-[#C8C0AA]">
                {formatTemplate(copy.notifications.queueQuietPaused, {
                  start: formatTimeString(quietStart, language),
                  end: formatTimeString(quietEnd, language),
                })}
              </p>
            ) : upcomingReminders.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.notifications.queueEmpty}</p>
            ) : (
              <ul className="space-y-2.5">
                {upcomingReminders.map((r, i) => (
                  <li
                    key={i}
                    className="p-3 rounded-lg bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] text-xs"
                  >
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-[#5C584D] dark:text-[#C8C0AA]">{r.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </EditorialCard>

          <EditorialCard className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4" />
                <h2 className="font-editorial text-lg">{copy.notifications.devicesTitle}</h2>
              </div>
              <span className="text-xs text-[#5C584D] dark:text-[#C8C0AA] tabular-nums">
                {formatNumber(devices.length, language)}
              </span>
            </div>

            {devices.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.notifications.devicesEmpty}</p>
            ) : (
              <ul className="space-y-2">
                {devices.map((d) => (
                  <li
                    key={d.deviceId}
                    className="p-3 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        {formatPlatformName(d.platform, copy)} ·{' '}
                        {d.active ? copy.enums.platform.active : copy.enums.platform.inactive} ·{' '}
                        {d.locale === 'bn' ? copy.common.bangla : copy.common.english}
                      </p>
                      <p className="text-[#5C584D] dark:text-[#C8C0AA] truncate">
                        {d.timezone} ·{' '}
                        {d.token ? copy.notifications.fcmTokenPresent : copy.notifications.localChannelOnly}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`${copy.notifications.removeDeviceAriaPrefix} ${d.deviceId}`}
                      onClick={() => void handleRemoveDevice(d.deviceId)}
                      className="p-1.5 rounded-md border border-[#D8D0B9] dark:border-[#3F3C34] hover:border-[#9B5A48]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </EditorialCard>

          <EditorialCard className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4" />
                <h2 className="font-editorial text-lg">{copy.notifications.deliveryLogTitle}</h2>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearHistory()}
                  className="text-xs underline text-[#5C584D] dark:text-[#C8C0AA]"
                >
                  {copy.notifications.clearLogBtn}
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[#5C584D] dark:text-[#C8C0AA]">{copy.notifications.deliveryLogEmpty}</p>
            ) : (
              <ul className="space-y-2 max-h-60 overflow-y-auto">
                {history.slice(0, 12).map((h) => (
                  <li
                    key={h.id}
                    className="p-2.5 rounded-lg bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] text-xs"
                  >
                    <p className="font-semibold">{h.title}</p>
                    <p className="text-[#5C584D] dark:text-[#C8C0AA]">{h.body}</p>
                    <p className="mt-1 text-[11px] text-[#5C584D] dark:text-[#C8C0AA]">
                      {h.channel} · {formatLocalizedDateTime(h.deliveredAtIso, language)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </EditorialCard>
        </div>
      </div>
    </div>
  );
};
