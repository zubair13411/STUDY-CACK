import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, MailCheck, Smartphone } from 'lucide-react';
import { t, type TranslationCatalog } from '../../../core/src';
import { auth, isFirebaseConfigured } from '../../../data/src';
import { FeedbackBanner, StudyCakeWordmark } from '../../../design-system/src';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

type AuthMode = 'signup' | 'login' | 'forgot' | 'reset' | 'verify';

function normalizeAuthMode(rawMode: string | null, hasOobCode: boolean): AuthMode {
  switch (rawMode) {
    case 'login':
    case 'signin':
      return 'login';
    case 'signup':
    case 'register':
      return 'signup';
    case 'forgot':
      return 'forgot';
    case 'reset':
    case 'resetPassword':
      return 'reset';
    case 'verify':
    case 'verifyEmail':
      return 'verify';
    default:
      return hasOobCode ? 'reset' : 'signup';
  }
}

function mapAuthError(err: unknown, copy: TranslationCatalog['auth']['errors']): string {
  const code = String((err as { code?: string } | null)?.code ?? '');
  const raw = err instanceof Error ? err.message : String(err);
  const needle = `${code} ${raw}`;

  if (needle.includes('auth/email-already-in-use')) return copy.emailAlreadyInUse;
  if (
    needle.includes('auth/invalid-credential') ||
    needle.includes('auth/wrong-password') ||
    needle.includes('auth/invalid-login-credentials')
  ) {
    return copy.invalidCredential;
  }
  if (needle.includes('auth/invalid-email')) return copy.invalidEmail;
  if (needle.includes('auth/user-not-found')) return copy.userNotFound;
  if (needle.includes('auth/weak-password')) return copy.weakPassword;
  if (needle.includes('auth/operation-not-allowed')) return copy.operationNotAllowed;
  if (needle.includes('auth/popup-closed-by-user') || needle.includes('auth/cancelled-popup-request')) {
    return copy.popupClosed;
  }
  if (needle.includes('auth/popup-blocked')) return copy.popupBlocked;
  if (needle.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return host ? `${copy.unauthorizedDomainPrefix} ${host}` : copy.unauthorizedDomainPrefix;
  }
  if (needle.includes('auth/too-many-requests')) return copy.tooManyRequests;
  if (needle.includes('auth/network-request-failed')) return copy.networkFailed;
  if (needle.includes('auth/user-disabled')) return copy.userDisabled;
  if (needle.includes('auth/account-exists-with-different-credential')) {
    return copy.accountExistsDifferentCredential;
  }
  if (needle.includes('auth/expired-action-code') || needle.includes('auth/invalid-action-code')) {
    return copy.invalidActionCode;
  }
  return raw;
}

export const AuthPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { uid, email, emailVerified, language, setLanguage, refreshWorkspace, setAuthSession, clearWorkspace } =
    useStudyCakeStore();
  const copy = t(language);

  const rawModeParam = searchParams.get('mode');
  const oobCode = searchParams.get('oobCode') || '';
  const initialMode = normalizeAuthMode(rawModeParam, Boolean(oobCode));

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const m = searchParams.get('mode');
    const code = searchParams.get('oobCode');
    if (m || code) {
      setMode(normalizeAuthMode(m, Boolean(code)));
    }
  }, [searchParams]);

  // Auto-apply Firebase verification link when returning from ?mode=verifyEmail&oobCode=...
  useEffect(() => {
    if (rawModeParam !== 'verifyEmail' || !oobCode || !auth) return;
    let cancelled = false;
    setSubmitting(true);
    setErrorMsg(null);
    void (async () => {
      try {
        await applyActionCode(auth, oobCode);
        if (cancelled) return;
        const current = auth.currentUser;
        if (current) {
          await current.reload();
          await current.getIdToken(true);
          if (cancelled) return;
          setAuthSession({
            authReady: true,
            uid: current.uid,
            email: current.email,
            emailVerified: current.emailVerified,
          });
          void refreshWorkspace(current.uid);
          setSuccessMsg(copy.auth.messages.emailVerifiedViaLink);
          navigate('/app', { replace: true });
        } else {
          setSuccessMsg(copy.auth.messages.emailVerifiedViaLink);
          setMode('login');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(mapAuthError(err, copy.auth.errors));
        }
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rawModeParam, oobCode, setAuthSession, refreshWorkspace, navigate, copy.auth.errors, copy.auth.messages.emailVerifiedViaLink]);

  useEffect(() => {
    if (uid && emailVerified && mode !== 'verify' && mode !== 'reset') {
      navigate('/app', { replace: true });
    }
  }, [uid, emailVerified, mode, navigate]);

  useEffect(() => {
    if (mode !== 'verify' || !auth?.currentUser) return;
    let cancelled = false;
    const pollVerify = async () => {
      const current = auth?.currentUser;
      if (!current || cancelled) return;
      try {
        await current.reload();
        if (current.emailVerified && !cancelled) {
          await current.getIdToken(true);
          setAuthSession({
            authReady: true,
            uid: current.uid,
            email: current.email,
            emailVerified: true,
          });
          void refreshWorkspace(current.uid);
          if (!cancelled) navigate('/app', { replace: true });
        }
      } catch {
        // Ignore transient network errors
      }
    };
    const timer = setInterval(() => void pollVerify(), 4000);
    window.addEventListener('focus', pollVerify);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', pollVerify);
    };
  }, [mode, setAuthSession, refreshWorkspace, navigate]);

  const firebaseReady = isFirebaseConfigured() && Boolean(auth);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = fullName.trim();
    const cleanEmail = emailInput.trim();
    if (!cleanName) return setErrorMsg(copy.auth.errors.nameRequired);
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return setErrorMsg(copy.auth.errors.validEmailRequired);
    }
    if (password.length < 8) return setErrorMsg(copy.auth.errors.passwordMinLength);
    if (password !== confirmPassword) return setErrorMsg(copy.auth.errors.passwordsMismatch);
    if (!acceptedTerms) return setErrorMsg(copy.auth.errors.acceptTermsRequired);
    if (!auth) return setErrorMsg(copy.auth.errors.authNotConfigured);

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      localStorage.setItem(`sc_pending_name_${cred.user.uid}`, cleanName);

      try {
        await updateProfile(cred.user, { displayName: cleanName });
      } catch {
        // Profile display name will also be saved in onboarding
      }

      setAuthSession({
        authReady: true,
        uid: cred.user.uid,
        email: cred.user.email,
        emailVerified: cred.user.emailVerified,
      });
      void refreshWorkspace(cred.user.uid);

      try {
        await sendEmailVerification(cred.user);
        setSuccessMsg(copy.auth.messages.accountCreated);
      } catch {
        setErrorMsg(copy.auth.errors.verificationSendDelayed);
      }
      setMode('verify');
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !password) return setErrorMsg(copy.auth.errors.loginRequired);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setErrorMsg(copy.auth.errors.invalidEmail);
    if (!auth) return setErrorMsg(copy.auth.errors.authNotConfigured);

    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (!cred.user.emailVerified) {
        try {
          await cred.user.reload();
        } catch {
          // Ignore transient reload failures
        }
      }
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true).catch(() => undefined);
      }
      setAuthSession({
        authReady: true,
        uid: cred.user.uid,
        email: cred.user.email,
        emailVerified: cred.user.emailVerified,
      });
      if (!cred.user.emailVerified) {
        setMode('verify');
      } else {
        void refreshWorkspace(cred.user.uid);
        navigate('/app', { replace: true });
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!auth) return setErrorMsg(copy.auth.errors.authNotConfigured);

    setSubmitting(true);
    setGoogleSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      await cred.user.getIdToken(true).catch(() => undefined);
      setAuthSession({
        authReady: true,
        uid: cred.user.uid,
        email: cred.user.email,
        emailVerified: cred.user.emailVerified,
      });
      void refreshWorkspace(cred.user.uid);
      navigate('/app', { replace: true });
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
      setGoogleSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return setErrorMsg(copy.auth.errors.validEmailRequired);
    }
    if (!auth) return setErrorMsg(copy.auth.errors.authNotConfigured);

    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setSuccessMsg(copy.auth.messages.resetEmailSent);
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!oobCode) return setErrorMsg(copy.auth.errors.resetCodeMissing);
    if (password.length < 8) return setErrorMsg(copy.auth.errors.passwordMinLength);
    if (password !== confirmPassword) return setErrorMsg(copy.auth.errors.passwordsMismatch);
    if (!auth) return setErrorMsg(copy.auth.errors.authNotConfigured);

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, password);
      setSuccessMsg(copy.auth.messages.passwordUpdated);
      setMode('login');
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!auth?.currentUser) return;
    setSubmitting(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setSuccessMsg(copy.auth.messages.verificationResent);
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth?.currentUser) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await auth.currentUser.reload();
      const verified = auth.currentUser.emailVerified;
      if (verified) {
        await auth.currentUser.getIdToken(true).catch(() => undefined);
      }
      setAuthSession({
        authReady: true,
        uid: auth.currentUser.uid,
        email: auth.currentUser.email,
        emailVerified: verified,
      });
      if (verified) {
        void refreshWorkspace(auth.currentUser.uid);
        navigate('/app', { replace: true });
      } else {
        setErrorMsg(copy.auth.errors.notVerifiedYet);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err, copy.auth.errors));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    if (auth) await signOut(auth);
    clearWorkspace();
    setErrorMsg(null);
    setSuccessMsg(null);
    setMode('login');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1] flex flex-col">
      <header className="border-b border-[#D8D0B9] dark:border-[#3F3C34] px-4 sm:px-6 min-h-16 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        <Link to="/" aria-label={copy.nav.homeAria} className="shrink-0">
          <StudyCakeWordmark />
        </Link>
        <div className="flex items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="px-2.5 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] whitespace-nowrap"
          >
            {language === 'en' ? 'বাংলা' : 'EN'}
          </button>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#34322D] dark:text-[#C8C0AA] hover:underline underline-offset-4 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{copy.common.backToHome}</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Editorial Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-[#F2E8C8]/75 dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-8">
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">{copy.auth.ecosystemLabel}</p>
          <h1 className="mt-3 font-editorial text-3xl sm:text-4xl leading-tight text-[#24231F] dark:text-[#FAF8F1]">
            {mode === 'signup'
              ? copy.auth.titleSignup
              : mode === 'login'
              ? copy.auth.titleLogin
              : mode === 'verify'
              ? copy.auth.titleVerify
              : copy.auth.titleForgot}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#34322D] dark:text-[#C8C0AA]">{copy.auth.sideDescription}</p>

          <div className="mt-8 aspect-[4/3] overflow-hidden rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]">
            <img
              src="/src/assets/images/focus_sandglass_stillness_1796773219464.jpg"
              alt={copy.auth.sideImageAlt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <ul className="mt-6 space-y-2.5 text-xs text-[#34322D] dark:text-[#C8C0AA]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{copy.auth.bulletIsolation}</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{copy.auth.bulletDeterministic}</span>
            </li>
          </ul>
        </div>

        {/* Right Form Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#24231F] border border-[#D8D0B9] dark:border-[#3F3C34] rounded-xl p-7 sm:p-10">
            {!firebaseReady && (
              <div className="mb-6">
                <FeedbackBanner tone="error" message={copy.auth.firebaseNotConfigured} language={language} />
              </div>
            )}

            {uid && mode !== 'verify' && mode !== 'reset' && (
              <div className="mb-6 rounded-xl border border-[#C9B368] bg-[#F2E8C8]/65 dark:bg-[#2F2B1D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#24231F] dark:text-[#FAF8F1]">
                  {copy.auth.signedInNoticePrefix} <strong>{email || uid}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/app')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
                  >
                    {copy.auth.continueToWorkspaceBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-[#24231F]/30 dark:border-[#E8D99C]/40"
                  >
                    {copy.auth.signOutSwitch}
                  </button>
                </div>
              </div>
            )}

            {/* Segmented switch for Create Account / Sign In */}
            {mode !== 'verify' && mode !== 'reset' && (
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#F2E8C8]/70 dark:bg-[#2E2C26] border border-[#D8D0B9] dark:border-[#3F3C34] mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('signup');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'signup'
                      ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                      : 'text-[#34322D] dark:text-[#C8C0AA]'
                  }`}
                >
                  {copy.auth.tabSignup}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'login'
                      ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                      : 'text-[#34322D] dark:text-[#C8C0AA]'
                  }`}
                >
                  {copy.auth.tabLogin}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setMode('forgot');
                  }}
                  className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                    mode === 'forgot'
                      ? 'bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]'
                      : 'text-[#34322D] dark:text-[#C8C0AA]'
                  }`}
                >
                  {copy.auth.tabForgot}
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="mb-5">
                <FeedbackBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} language={language} />
              </div>
            )}
            {successMsg && (
              <div className="mb-5">
                <FeedbackBanner tone="success" message={successMsg} onDismiss={() => setSuccessMsg(null)} language={language} />
              </div>
            )}

            {mode === 'signup' && (
              <form onSubmit={handleSignup} className="space-y-4" noValidate>
                <h2 className="font-editorial text-2xl">{copy.auth.signupHeading}</h2>

                <div>
                  <label htmlFor="signup-name" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.fullNameLabel}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={copy.auth.fullNamePlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                  />
                </div>

                <div>
                  <label htmlFor="signup-email" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.emailLabel}
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={copy.auth.emailPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="signup-password" className="block text-xs font-semibold mb-1.5">
                      {copy.auth.passwordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={copy.auth.passwordPlaceholder}
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? copy.auth.hidePasswordAria : copy.auth.showPasswordAria}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="signup-confirm" className="block text-xs font-semibold mb-1.5">
                      {copy.auth.confirmPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="signup-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={copy.auth.confirmPasswordPlaceholder}
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={showConfirmPassword ? copy.auth.hidePasswordAria : copy.auth.showPasswordAria}
                        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-3 pt-1 cursor-pointer text-xs text-[#34322D] dark:text-[#C8C0AA]">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#24231F]"
                  />
                  <span>
                    {copy.auth.acceptTermsPrefix}{' '}
                    <Link to="/terms" className="underline underline-offset-2 font-medium">
                      {copy.auth.termsLink}
                    </Link>{' '}
                    {copy.auth.andText}{' '}
                    <Link to="/privacy" className="underline underline-offset-2 font-medium">
                      {copy.auth.privacyLink}
                    </Link>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {submitting ? copy.auth.creatingAccount : copy.auth.createAccountBtn}
                </button>
              </form>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4" noValidate>
                <h2 className="font-editorial text-2xl">{copy.auth.loginHeading}</h2>

                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.emailLabel}
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={copy.auth.emailPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="text-xs font-semibold">
                      {copy.auth.passwordLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setSuccessMsg(null);
                        setMode('forgot');
                      }}
                      className="text-xs underline underline-offset-4 text-[#5C584D] dark:text-[#C8C0AA]"
                    >
                      {copy.auth.forgotPasswordBtn}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17] focus:outline-none focus:ring-2 focus:ring-[#24231F] dark:focus:ring-[#E8D99C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? copy.auth.hidePasswordAria : copy.auth.showPasswordAria}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50"
                >
                  {submitting && !googleSubmitting ? copy.auth.signingIn : copy.auth.signInBtn}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleForgotPassword} className="space-y-4" noValidate>
                <h2 className="font-editorial text-2xl">{copy.auth.forgotHeading}</h2>
                <p className="text-sm text-[#5C584D] dark:text-[#C8C0AA]">{copy.auth.forgotDesc}</p>
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.emailLabel}
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder={copy.auth.emailPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50"
                >
                  {submitting ? copy.auth.sendingLink : copy.auth.sendResetLink}
                </button>
              </form>
            )}

            {mode === 'reset' && (
              <form onSubmit={handleConfirmReset} className="space-y-4" noValidate>
                <h2 className="font-editorial text-2xl">{copy.auth.resetHeading}</h2>
                <div>
                  <label htmlFor="reset-password" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.newPasswordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="reset-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? copy.auth.hidePasswordAria : copy.auth.showPasswordAria}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="reset-confirm" className="block text-xs font-semibold mb-1.5">
                    {copy.auth.confirmNewPasswordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="reset-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#FAF8F1] dark:bg-[#1B1A17]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? copy.auth.hidePasswordAria : copy.auth.showPasswordAria}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-[#5C584D] dark:text-[#C8C0AA] hover:text-[#24231F] dark:hover:text-[#FAF8F1]"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 disabled:opacity-50"
                >
                  {submitting ? copy.auth.updatingPassword : copy.auth.updatePasswordBtn}
                </button>
              </form>
            )}

            {mode === 'verify' && (
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  <MailCheck className="w-6 h-6 text-[#24231F] dark:text-[#E8D99C]" />
                  <h2 className="font-editorial text-2xl">{copy.auth.verifyHeading}</h2>
                </div>
                <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">
                  {copy.auth.verifyBodyPrefix} <strong>{email || emailInput}</strong>
                  {copy.auth.verifyBodySuffix}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleCheckVerification}
                    disabled={submitting}
                    className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90"
                  >
                    {submitting ? copy.auth.checking : copy.auth.verifiedBtn}
                  </button>
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={submitting}
                    className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34]"
                  >
                    {copy.auth.resendBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app')}
                    className="px-4 py-2.5 text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] bg-[#F2E8C8]/60 dark:bg-[#2E2C26]"
                  >
                    {copy.auth.continueOfflineBtn}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs underline underline-offset-4 text-[#5C584D] dark:text-[#C8C0AA]"
                >
                  {copy.auth.signOutSwitch}
                </button>
              </div>
            )}

            {mode !== 'verify' && mode !== 'reset' && (
              <>
                <div className="my-6 flex items-center gap-4 text-xs text-[#5C584D] dark:text-[#C8C0AA]">
                  <span className="flex-1 border-t border-[#D8D0B9] dark:border-[#3F3C34]" />
                  <span>{copy.auth.orContinueWith}</span>
                  <span className="flex-1 border-t border-[#D8D0B9] dark:border-[#3F3C34]" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-medium rounded-lg border border-[#24231F] dark:border-[#D8D0B9] bg-[#FAF8F1] dark:bg-[#1B1A17] hover:bg-[#F2E8C8]/70 dark:hover:bg-[#2E2C26] disabled:opacity-50 transition-colors"
                >
                  {googleSubmitting ? copy.auth.signingInGoogle : copy.auth.continueGoogle}
                </button>
              </>
            )}
          </div>

          {/* REQUIRED PROMINENT "Get the App" BUTTON DIRECTLY UNDERNEATH ACCOUNT CREATION FORM */}
          <div className="border border-[#24231F] dark:border-[#E8D99C] bg-[#E8D99C] dark:bg-[#2E2C26] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-editorial text-xl text-[#24231F] dark:text-[#FAF8F1]">
                {copy.auth.getAppCardTitle}
              </h3>
              <p className="mt-1 text-xs text-[#34322D] dark:text-[#C8C0AA]">{copy.auth.getAppCardDesc}</p>
            </div>
            <Link
              to="/get-app"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <Smartphone className="w-4 h-4" />
              <span>{copy.nav.getApp}</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};
