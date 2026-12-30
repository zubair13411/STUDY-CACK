import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpenCheck,
  Calendar,
  CalendarDays,
  CheckSquare,
  Clock,
  Download,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Settings,
  Smartphone,
  Wind,
  X,
} from 'lucide-react';
import {
  formatEducationalLevel,
  formatNumber,
  formatTemplate,
  t,
} from '../../../core/src';
import { auth } from '../../../data/src';
import { FeedbackBanner, LoadingState, StudyCakeWordmark, SyncStatusControl } from '../../../design-system/src';
import {
  dismissActiveStudyAlarm,
  snoozeActiveStudyAlarm,
  subscribeActiveStudyAlarm,
  subscribeForegroundNotifications,
  type ActiveStudyAlarm,
  type ForegroundToastNotification,
} from '../../../notifications/src';
import { usePWAInstall } from '../../../../apps/web/src/hooks/usePWAInstall';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';
import { OnboardingGate } from './OnboardingGate';

export const AppLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    uid,
    emailVerified,
    profile,
    dataLoading,
    dataError,
    cloudCheckStatus,
    syncStatus,
    pendingSyncCount,
    conflicts,
    language,
    setLanguage,
    setAuthSession,
    triggerSync,
    resolveConflict,
    clearWorkspace,
  } = useStudyCakeStore();

  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [foregroundToast, setForegroundToast] = useState<ForegroundToastNotification | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<ActiveStudyAlarm | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{ tone: 'info' | 'success' | 'error'; message: string } | null>(null);
  const copy = t(language);

  useEffect(() => {
    const unsub = subscribeForegroundNotifications((toast) => {
      setForegroundToast(toast);
    });
    const unsubAlarm = subscribeActiveStudyAlarm((alarm) => {
      setActiveAlarm(alarm);
    });
    return () => {
      unsub();
      unsubAlarm();
    };
  }, []);

  const navItems = [
    { to: '/app', end: true, label: copy.appNav.dashboard, icon: LayoutDashboard },
    { to: '/app/planner', label: copy.appNav.planner, icon: CalendarDays },
    { to: '/app/routine', label: copy.appNav.routine, icon: Calendar },
    { to: '/app/focus', label: copy.appNav.focus, icon: Clock },
    { to: '/app/wellbeing', label: copy.appNav.wellbeing, icon: Heart },
    { to: '/app/stress', label: copy.appNav.stress, icon: Wind },
    { to: '/app/workload', label: copy.appNav.workload, icon: Scale },
    { to: '/app/habits', label: copy.appNav.habits, icon: CheckSquare },
    { to: '/app/revision', label: copy.appNav.revision, icon: BookOpenCheck },
    { to: '/app/analytics', label: copy.appNav.analytics, icon: BarChart3 },
    { to: '/app/notifications', label: copy.appNav.notifications, icon: Bell },
    { to: '/app/settings', label: copy.appNav.settings, icon: Settings },
  ];

  const handleLogout = async () => {
    if (auth) await signOut(auth);
    clearWorkspace();
    navigate('/');
  };

  const handleVerifyCheck = async () => {
    const user = auth?.currentUser;
    if (!user) return;
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true);
        setAuthSession({
          authReady: true,
          uid: user.uid,
          email: user.email,
          emailVerified: true,
        });
        await triggerSync();
        setVerifyFeedback({ tone: 'success', message: copy.sync.verifySuccessSynced });
      } else {
        setVerifyFeedback({ tone: 'error', message: copy.auth.errors.notVerifiedYet });
      }
    } catch (err) {
      setVerifyFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : copy.auth.errors.notVerifiedYet,
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    const user = auth?.currentUser;
    if (!user) return;
    setVerifyBusy(true);
    setVerifyFeedback(null);
    try {
      await sendEmailVerification(user);
      setVerifyFeedback({ tone: 'success', message: copy.auth.messages.verificationResent });
    } catch (err) {
      setVerifyFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : copy.common.syncFailed,
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  if (uid && dataLoading && !profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] flex items-center justify-center p-6">
        <LoadingState label={copy.sync.cloudLoadingProfile} language={language} />
      </div>
    );
  }

  if (uid && !dataLoading && !profile) {
    // Protect existing verified account on a fresh phone/browser from overwriting cloud profile if offline or cloud check failed
    if (emailVerified && cloudCheckStatus !== 'checked') {
      return (
        <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-8 space-y-5 text-center">
            <StudyCakeWordmark />
            <h1 className="font-editorial text-2xl">{copy.sync.cloudFetchErrorTitle}</h1>
            <p className="text-sm text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
              {copy.sync.cloudFetchErrorDesc}
            </p>
            {dataError && <FeedbackBanner tone="error" message={dataError} language={language} />}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <button
                type="button"
                onClick={() => void triggerSync()}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
              >
                {copy.sync.retryCloudLoad}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
              >
                {copy.common.logout}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <OnboardingGate />;
  }

  return (
    <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#D8D0B9] dark:border-[#3F3C34] bg-[#F2E8C8]/45 dark:bg-[#24231F]">
        <div className="h-16 px-6 flex items-center border-b border-[#D8D0B9] dark:border-[#3F3C34]">
          <Link to="/" aria-label={copy.nav.homeAria}>
            <StudyCakeWordmark />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label={copy.appNav.workspaceNavAria}>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 px-3.5 py-2.5 text-[15px] font-medium rounded-lg transition-colors group ${
                    isActive
                      ? 'text-[#FAF8F1] dark:text-[#24231F] font-semibold'
                      : 'text-[#34322D] dark:text-[#C8C0AA] hover:bg-[#E8D99C]/40 dark:hover:bg-[#2E2C26]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.div
                        layoutId="desktopActiveNav"
                        className="absolute inset-0 bg-[#24231F] dark:bg-[#E8D99C] rounded-lg -z-10 shadow-xs"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    )}
                    <Icon className="w-4 h-4 shrink-0 transition-transform group-hover:scale-105" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] space-y-2">
          <Link
            to="/get-app"
            className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/50 dark:hover:bg-[#2E2C26]"
          >
            <Smartphone className="w-4 h-4" />
            <span>{copy.appNav.getApp}</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium rounded-lg text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-white hover:bg-[#E8D99C]/40 dark:hover:bg-[#2E2C26]"
          >
            <LogOut className="w-4 h-4" />
            <span>{copy.common.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Context Header (compact on mobile to keep sticky chrome <= 15%) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 border-b border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1]/95 dark:bg-[#1B1A17]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={copy.appNav.openMenuAria}
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-editorial text-lg truncate">{copy.brand}</span>
            <span className="hidden lg:inline text-xs text-[#5C584D] dark:text-[#C8C0AA] truncate">
              {profile
                ? `${profile.fullName} · ${formatEducationalLevel(profile.educationalLevel, copy, true)}`
                : copy.appNav.studentWorkspace}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="px-2.5 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] whitespace-nowrap"
            >
              {language === 'en' ? 'বাংলা' : 'EN'}
            </button>

            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#E8D99C] text-[#24231F] border border-[#24231F] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{copy.appNav.install}</span>
              </button>
            )}

            <SyncStatusControl
              status={syncStatus}
              pendingCount={pendingSyncCount}
              conflictCount={conflicts.length}
              onRetrySync={() => void triggerSync()}
              language={language}
            />
          </div>
        </header>

        {/* Mobile Slide-Out Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
            <div className="relative w-72 max-w-[85vw] bg-[#FAF8F1] dark:bg-[#24231F] h-full flex flex-col border-r border-[#D8D0B9] dark:border-[#3F3C34]">
              <div className="h-14 px-4 flex items-center justify-between border-b border-[#D8D0B9] dark:border-[#3F3C34]">
                <StudyCakeWordmark />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={copy.appNav.closeMenuAria}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setDrawerOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3.5 py-3 text-sm font-medium rounded-lg ${
                          isActive
                            ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                            : 'text-[#34322D] dark:text-[#C8C0AA]'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] space-y-2">
                <Link
                  to="/get-app"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/50 dark:hover:bg-[#2E2C26]"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{copy.appNav.getApp}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{copy.common.logout}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Banners: Email Verification / Sync Conflict / Errors */}
        <div className="px-4 sm:px-8 pt-4 space-y-3 max-w-6xl w-full mx-auto">
          {uid && !emailVerified && (
            <div className="border border-[#C9B368] bg-[#F2E8C8]/65 dark:bg-[#2F2B1D] rounded-xl p-4 space-y-3">
              <p className="text-xs sm:text-sm font-medium text-[#24231F] dark:text-[#FAF8F1]">
                {copy.sync.unverifiedBanner}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleVerifyCheck()}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50"
                >
                  {verifyBusy ? copy.sync.verifyChecking : copy.sync.verifyCheckBtn}
                </button>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleResendVerification()}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#24231F]/30 dark:border-[#E8D99C]/40 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-50"
                >
                  {copy.sync.resendVerifyBtn}
                </button>
              </div>
            </div>
          )}

          {verifyFeedback && (
            <FeedbackBanner
              tone={verifyFeedback.tone}
              message={verifyFeedback.message}
              onDismiss={() => setVerifyFeedback(null)}
              language={language}
            />
          )}

          {dataError && <FeedbackBanner tone="error" message={dataError} language={language} />}

          {conflicts.length > 0 && (
            <div className="border border-[#C98A7A] bg-[#F8EAE6] dark:bg-[#3A221D] rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="w-4 h-4" />
                <span>
                  {formatTemplate(copy.sync.conflictBannerTitle, {
                    count: formatNumber(conflicts.length, language),
                  })}
                </span>
              </div>
              {conflicts.map((c) => (
                <div
                  key={c.id}
                  className="p-3 bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">
                      {c.collection} · {c.docId}
                    </p>
                    <p className="text-[#5C584D] dark:text-[#C8C0AA]">{copy.sync.conflictItemHint}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => void resolveConflict(c.id, 'keep_local')}
                      className="px-3 py-1.5 font-semibold rounded-md bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                    >
                      {copy.sync.keepLocal}
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveConflict(c.id, 'merge')}
                      className="px-3 py-1.5 font-medium rounded-md border border-[#24231F] dark:border-[#E8D99C]"
                    >
                      {copy.sync.mergeBoth}
                    </button>
                    <button
                      type="button"
                      onClick={() => void resolveConflict(c.id, 'accept_remote')}
                      className="px-3 py-1.5 font-medium rounded-md border border-[#D8D0B9] dark:border-[#3F3C34]"
                    >
                      {copy.sync.acceptRemote}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <main className="flex-1 px-4 sm:px-8 py-6 pb-24 lg:pb-12 max-w-6xl w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {activeAlarm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="active-study-alarm-title"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-fadeIn"
        >
          <div className="bg-[#FAF8F1] dark:bg-[#24231F] border-2 border-[#24231F] dark:border-[#E8D99C] rounded-2xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8D99C] dark:bg-[#3F3C34] text-xs font-bold text-[#24231F] dark:text-[#FAF8F1]">
                <Bell className="w-4 h-4 animate-bounce" />
                <span>{copy.routine.alarmDialogBadge}</span>
              </div>
              <button
                type="button"
                aria-label={copy.sync.dismissToastAria}
                onClick={() => dismissActiveStudyAlarm()}
                className="p-1.5 rounded-lg hover:bg-[#F2E8C8] dark:hover:bg-[#2F2D27]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h2 id="active-study-alarm-title" className="font-editorial text-2xl text-[#24231F] dark:text-[#FAF8F1]">
                {activeAlarm.title}
              </h2>
              <p className="text-sm text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
                {activeAlarm.body}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  dismissActiveStudyAlarm();
                  navigate('/app/focus');
                }}
                className="flex-1 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
              >
                {copy.routine.alarmStartFocus}
              </button>
              <button
                type="button"
                onClick={() => snoozeActiveStudyAlarm(5)}
                className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#E8D99C]/40"
              >
                {copy.routine.alarmSnooze5m}
              </button>
              <button
                type="button"
                onClick={() => dismissActiveStudyAlarm()}
                className="px-4 py-2.5 text-xs font-medium rounded-xl border border-[#D8D0B9] dark:border-[#3F3C34]"
              >
                {copy.routine.alarmStopDismiss}
              </button>
            </div>
          </div>
        </div>
      )}

      {foregroundToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 lg:bottom-6 right-4 z-50 max-w-sm w-[calc(100%-2rem)] bg-[#FAF8F1] dark:bg-[#24231F] border border-[#24231F] dark:border-[#E8D99C] rounded-xl p-4 shadow-lg"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#24231F] dark:text-[#E8D99C]">{foregroundToast.title}</p>
              <p className="mt-1 text-xs text-[#5C584D] dark:text-[#C8C0AA]">{foregroundToast.body}</p>
              <button
                type="button"
                onClick={() => {
                  const route = foregroundToast.route;
                  setForegroundToast(null);
                  navigate(route);
                }}
                className="mt-2 text-xs font-semibold underline underline-offset-2"
              >
                {copy.common.open}
              </button>
            </div>
            <button
              type="button"
              aria-label={copy.sync.dismissToastAria}
              onClick={() => setForegroundToast(null)}
              className="p-1 rounded-md hover:bg-[#F2E8C8] dark:hover:bg-[#2F2D27]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (4 primary tabs, compact height) */}
      <nav
        aria-label={copy.appNav.mobileNavAria}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1]/95 dark:bg-[#1B1A17]/95 backdrop-blur-sm grid grid-cols-4"
      >
        {[
          { to: '/app', end: true, label: copy.appNav.mobileHome, icon: LayoutDashboard },
          { to: '/app/planner', label: copy.appNav.mobilePlanner, icon: CalendarDays },
          { to: '/app/focus', label: copy.appNav.mobileFocus, icon: Clock },
          { to: '/app/wellbeing', label: copy.appNav.mobileWellbeing, icon: Heart },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium py-1 transition-colors ${
                  isActive ? 'text-[#24231F] dark:text-[#E8D99C] font-semibold' : 'text-[#5C584D] dark:text-[#C8C0AA]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.div
                      layoutId="mobileActiveNav"
                      className="absolute top-0 w-8 h-0.5 bg-[#24231F] dark:bg-[#E8D99C] rounded-full"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};
