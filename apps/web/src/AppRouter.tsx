import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { MotionConfig } from 'motion/react';
import { auth, subscribeToCloudWorkspace } from '@/packages/data/src';
import {
  clearScheduledWebTimers,
  detectDeviceTimezone,
  initializeNotificationRuntimeListeners,
  subscribeNotificationNavigation,
  syncDeviceScheduledNotifications,
} from '@/packages/notifications/src';
import { ErrorBoundary, LoadingState } from '@/packages/design-system/src';
import {
  AnalyticsView,
  AppLayout,
  AuthPage,
  ContactPage,
  DashboardView,
  DocsPage,
  FocusLabView,
  GetAppPage,
  HabitStudioView,
  HomePage,
  NotificationsView,
  PlannerView,
  PrivacyPage,
  RevisionLabView,
  SettingsPrivacyView,
  StressStudioView,
  TermsPage,
  WellbeingView,
  WorkloadEngineView,
  WeekRoutineView,
} from '@/packages/features/src';
import { t } from '@/packages/core/src';
import {
  applyCapacitorStatusBarTheme,
  initializeCapacitorBridge,
} from './native/capacitorBridge';
import { useStudyCakeStore } from './store/useStudyCakeStore';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, uid, language } = useStudyCakeStore();
  const copy = t(language);
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] flex items-center justify-center">
        <LoadingState label={copy.common.checkingSession} language={language} />
      </div>
    );
  }
  if (!uid) {
    return <Navigate to="/auth?mode=login" replace />;
  }
  return <>{children}</>;
};

const NotificationRuntimeBridge: React.FC = () => {
  const navigate = useNavigate();
  const {
    uid,
    language,
    theme,
    notificationSettings,
    tasks,
    revisionPlans,
    subjects,
    weekRoutine,
    completedRoutineIdsByDate,
  } = useStudyCakeStore();

  useEffect(() => {
    void applyCapacitorStatusBarTheme(theme);
  }, [theme]);

  useEffect(() => {
    let cleanupCap: (() => void) | undefined;
    void initializeCapacitorBridge(
      {
        getCurrentPath: () => window.location.pathname,
        onNavigateBack: () => navigate(-1),
        onForegroundResume: () => {
          const state = useStudyCakeStore.getState();
          if (state.uid) {
            void state.triggerSync();
          }
        },
        onNetworkReconnect: () => {
          const state = useStudyCakeStore.getState();
          if (state.uid) {
            void state.retrySync();
          }
        },
      },
      useStudyCakeStore.getState().theme
    ).then((fn) => {
      cleanupCap = fn;
    });

    const unsubNav = subscribeNotificationNavigation((route) => {
      if (route.startsWith('/')) {
        navigate(route);
      }
    });

    let cleanupListeners: (() => void) | undefined;
    void initializeNotificationRuntimeListeners({
      getUid: () => useStudyCakeStore.getState().uid,
      getLanguage: () => useStudyCakeStore.getState().language,
      getTimezone: () =>
        useStudyCakeStore.getState().notificationSettings?.timezone || detectDeviceTimezone(),
    }).then((fn) => {
      cleanupListeners = fn;
    });

    return () => {
      cleanupCap?.();
      unsubNav();
      cleanupListeners?.();
    };
  }, [navigate]);

  useEffect(() => {
    if (!uid) {
      clearScheduledWebTimers();
      return;
    }
    void syncDeviceScheduledNotifications({
      uid,
      tasks,
      revisionPlans,
      weekRoutine,
      subjects,
      settings: notificationSettings,
      language,
      completedRoutineIdsByDate,
    });
  }, [uid, tasks, revisionPlans, weekRoutine, subjects, notificationSettings, language, completedRoutineIdsByDate]);

  return null;
};

export const AppRouter: React.FC = () => {
  const {
    uid,
    emailVerified,
    language,
    preferences,
    setAuthSession,
    refreshWorkspace,
    hydrateFromLocalSnapshot,
    triggerSync,
    clearWorkspace,
  } = useStudyCakeStore();

  useEffect(() => {
    if (!auth) {
      setAuthSession({ authReady: true, uid: null, email: null, emailVerified: false });
      return;
    }

    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      void (async () => {
        if (!active) return;
        if (user) {
          if (!user.emailVerified && (typeof navigator === 'undefined' || navigator.onLine)) {
            try {
              await user.reload();
              if (user.emailVerified) {
                await user.getIdToken(true);
              }
            } catch {
              // Ignore transient network errors; background poll will retry
            }
          }
          if (!active) return;
          setAuthSession({
            authReady: true,
            uid: user.uid,
            email: user.email,
            emailVerified: user.emailVerified,
          });
          void refreshWorkspace(user.uid);
        } else {
          setAuthSession({
            authReady: true,
            uid: null,
            email: null,
            emailVerified: false,
          });
          clearWorkspace();
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [setAuthSession, refreshWorkspace, clearWorkspace]);

  // Live Firestore listeners across PC <-> Phone when verified
  useEffect(() => {
    if (!uid || !emailVerified) return;
    const unsubscribe = subscribeToCloudWorkspace(
      uid,
      () => {
        void hydrateFromLocalSnapshot(uid);
      },
      () => {
        // Structured error already logged by handleFirestoreError; sync status updates cleanly
      }
    );
    return () => unsubscribe();
  }, [uid, emailVerified, hydrateFromLocalSnapshot]);

  // Auto-check email verification when unverified and resync on tab focus / visibility return
  useEffect(() => {
    if (!uid) return;

    const checkVerificationOrSync = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const currentUser = auth?.currentUser;
      if (!currentUser || currentUser.uid !== uid) return;

      if (!currentUser.emailVerified) {
        try {
          await currentUser.reload();
          if (currentUser.emailVerified) {
            await currentUser.getIdToken(true);
            setAuthSession({
              authReady: true,
              uid: currentUser.uid,
              email: currentUser.email,
              emailVerified: true,
            });
            await triggerSync();
          }
        } catch {
          // Ignore transient network errors during background reload check
        }
      } else {
        void triggerSync();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkVerificationOrSync();
      }
    };

    window.addEventListener('focus', checkVerificationOrSync);
    document.addEventListener('visibilitychange', onVisibility);

    let pollId: ReturnType<typeof setInterval> | null = null;
    if (!emailVerified) {
      void checkVerificationOrSync();
      pollId = setInterval(() => {
        void checkVerificationOrSync();
      }, 4500);
    }

    return () => {
      window.removeEventListener('focus', checkVerificationOrSync);
      document.removeEventListener('visibilitychange', onVisibility);
      if (pollId !== null) clearInterval(pollId);
    };
  }, [uid, emailVerified, setAuthSession, triggerSync]);

  return (
    <ErrorBoundary language={language}>
      <MotionConfig reducedMotion={preferences?.reducedMotion ? 'always' : 'user'}>
        <BrowserRouter>
          <NotificationRuntimeBridge />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/get-app" element={<GetAppPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/docs" element={<DocsPage />} />
            <Route path="/contact" element={<ContactPage />} />

            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardView />} />
              <Route path="planner" element={<PlannerView />} />
              <Route path="routine" element={<WeekRoutineView />} />
              <Route path="focus" element={<FocusLabView />} />
              <Route path="wellbeing" element={<WellbeingView />} />
              <Route path="stress" element={<StressStudioView />} />
              <Route path="workload" element={<WorkloadEngineView />} />
              <Route path="habits" element={<HabitStudioView />} />
              <Route path="revision" element={<RevisionLabView />} />
              <Route path="analytics" element={<AnalyticsView />} />
              <Route path="notifications" element={<NotificationsView />} />
              <Route path="settings" element={<SettingsPrivacyView />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </MotionConfig>
    </ErrorBoundary>
  );
};
