import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Copy, Download, ExternalLink, Globe, Laptop, Smartphone, Tablet } from 'lucide-react';
import { t, STUDY_CAKE_LIVE_URL } from '../../../core/src';
import { StudyCakeWordmark } from '../../../design-system/src';
import { usePWAInstall, type DetectedPlatform } from '../../../../apps/web/src/hooks/usePWAInstall';
import { useStudyCakeStore } from '../../../../apps/web/src/store/useStudyCakeStore';

const PLATFORM_ICONS: Record<DetectedPlatform, React.FC<{ className?: string }>> = {
  android: Smartphone,
  windows: Laptop,
  macos: Laptop,
  iphone: Smartphone,
  ipad: Tablet,
  other: Globe,
};

function getVerifiedAndroidApkUrl(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const url = env.VITE_ANDROID_APK_URL?.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const GetAppPage: React.FC = () => {
  const { language, setLanguage } = useStudyCakeStore();
  const copy = t(language);
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [selectedPlatform, setSelectedPlatform] = useState<DetectedPlatform>(platform);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const verifiedApkUrl = getVerifiedAndroidApkUrl();

  const handleInstallPWA = async () => {
    const accepted = await install();
    if (accepted) {
      setInstallFeedback(copy.getApp.installedFeedback);
    }
  };

  const handleCopyLiveUrl = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(STUDY_CAKE_LIVE_URL);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F1] dark:bg-[#1B1A17] text-[#24231F] dark:text-[#FAF8F1]">
      <header className="border-b border-[#D8D0B9] dark:border-[#3F3C34] px-4 sm:px-6 min-h-16 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        <Link to="/" aria-label={copy.nav.homeAria} className="shrink-0">
          <StudyCakeWordmark />
        </Link>
        <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
            className="px-2.5 py-1.5 text-xs font-medium border border-[#D8D0B9] dark:border-[#3F3C34] rounded-lg hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] whitespace-nowrap"
          >
            {language === 'en' ? 'বাংলা' : 'EN'}
          </button>
          <Link to="/auth?mode=signup" className="hover:underline underline-offset-4 whitespace-nowrap">
            {copy.getApp.createAccountLink}
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1 sm:gap-1.5 text-[#5C584D] dark:text-[#C8C0AA] hover:underline underline-offset-4 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{copy.getApp.homeLink}</span>
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 lg:py-16 space-y-10">
        <div>
          <p className="text-xs font-medium text-[#5C584D] dark:text-[#C8C0AA]">
            {copy.getApp.detectedDevice}: {copy.getApp.platforms[platform]}
          </p>
          <h1 className="mt-2 font-editorial text-4xl sm:text-5xl text-balance">{copy.getApp.headline}</h1>
          <p className="mt-4 text-base text-[#34322D] dark:text-[#C8C0AA] max-w-2xl leading-relaxed">
            {copy.getApp.subtitle}
          </p>
        </div>

        {/* Official Live Web App Banner */}
        <div className="border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F] rounded-xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E8D99C]/60 text-[#24231F] dark:bg-[#E8D99C]/20 dark:text-[#E8D99C]">
                <Globe className="w-3 h-3" />
                {copy.common.liveWebsite}
              </span>
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl text-[#24231F] dark:text-[#FAF8F1]">
              {copy.getApp.officialWebHeading}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C584D] dark:text-[#C8C0AA] leading-relaxed">
              {copy.getApp.officialWebDesc}
            </p>
            <div className="pt-1">
              <code className="text-xs font-mono px-2.5 py-1 rounded-md bg-[#FAF8F1] dark:bg-[#1B1A17] border border-[#D8D0B9] dark:border-[#3F3C34] text-[#24231F] dark:text-[#FAF8F1]">
                {STUDY_CAKE_LIVE_URL}
              </code>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <a
              href={STUDY_CAKE_LIVE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F] hover:opacity-90 transition-opacity"
            >
              <span>{copy.getApp.visitLiveSiteBtn}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={handleCopyLiveUrl}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-medium rounded-lg border border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26] transition-colors"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUrl ? copy.common.liveUrlCopied : copy.common.copyLiveUrl}</span>
            </button>
          </div>
        </div>

        {/* Platform Switcher */}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(PLATFORM_ICONS) as DetectedPlatform[]).map((p) => {
            const Icon = PLATFORM_ICONS[p];
            const active = selectedPlatform === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setSelectedPlatform(p)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#24231F] text-[#FAF8F1] border-[#24231F] dark:bg-[#E8D99C] dark:text-[#24231F] dark:border-[#E8D99C]'
                    : 'bg-white dark:bg-[#24231F] border-[#D8D0B9] dark:border-[#3F3C34] hover:bg-[#F2E8C8]/60 dark:hover:bg-[#2E2C26]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{copy.getApp.platforms[p]}</span>
              </button>
            );
          })}
        </div>

        {installFeedback && (
          <div className="border border-[#A7B58C] bg-[#EEF2E6] text-[#2B381B] rounded-lg px-4 py-3 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{installFeedback}</span>
          </div>
        )}

        {/* Device-specific installation panel */}
        <div className="border border-[#D8D0B9] dark:border-[#3F3C34] bg-white dark:bg-[#24231F] rounded-xl p-8 space-y-6">
          {selectedPlatform === 'android' && (
            <>
              <h2 className="font-editorial text-2xl">{copy.getApp.androidHeading}</h2>
              {verifiedApkUrl ? (
                <div className="space-y-4">
                  <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">
                    {copy.getApp.androidApkConfigured}
                  </p>
                  <a
                    href={verifiedApkUrl}
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{copy.getApp.androidApkBtn}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <div className="p-5 rounded-lg bg-[#F2E8C8]/75 dark:bg-[#2E2C26] border border-[#D8D0B9] dark:border-[#3F3C34]">
                  <p className="text-sm font-semibold">{copy.getApp.androidComingSoonTitle}</p>
                  <p className="mt-1.5 text-xs text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">
                    {copy.getApp.androidComingSoonBody}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-[#D8D0B9] dark:border-[#3F3C34] flex flex-wrap items-center gap-4">
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{copy.getApp.installAndroidPwa}</span>
                  </button>
                )}
                <Link
                  to="/app"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg border border-[#24231F] dark:border-[#D8D0B9]"
                >
                  <span>{copy.getApp.openWebApp}</span>
                </Link>
              </div>
            </>
          )}

          {(selectedPlatform === 'windows' || selectedPlatform === 'macos') && (
            <>
              <h2 className="font-editorial text-2xl">
                {copy.getApp.desktopHeadingPrefix} {copy.getApp.platforms[selectedPlatform]}{' '}
                {copy.getApp.desktopHeadingSuffix}
              </h2>
              <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">{copy.getApp.desktopDesc}</p>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#34322D] dark:text-[#C8C0AA]">
                <li>{copy.getApp.desktopStep1}</li>
                <li>{copy.getApp.desktopStep2}</li>
                <li>
                  {selectedPlatform === 'windows' ? copy.getApp.desktopStep3Windows : copy.getApp.desktopStep3Macos}
                </li>
              </ol>
              <div className="pt-4 flex flex-wrap gap-3">
                {isInstallable && !isInstalled ? (
                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{copy.getApp.installDesktopBtn}</span>
                  </button>
                ) : (
                  <Link
                    to="/app"
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <span>{isInstalled ? copy.getApp.alreadyInstalledBtn : copy.getApp.openWebApp}</span>
                  </Link>
                )}
              </div>
            </>
          )}

          {selectedPlatform === 'iphone' && (
            <>
              <h2 className="font-editorial text-2xl">{copy.getApp.iphoneHeading}</h2>
              <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">{copy.getApp.iphoneDesc}</p>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#34322D] dark:text-[#C8C0AA]">
                <li>{copy.getApp.iphoneStep1}</li>
                <li>{copy.getApp.iphoneStep2}</li>
                <li>{copy.getApp.iphoneStep3}</li>
              </ol>
              <Link
                to="/app"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
              >
                <span>{copy.getApp.openSafariBtn}</span>
              </Link>
            </>
          )}

          {selectedPlatform === 'ipad' && (
            <>
              <h2 className="font-editorial text-2xl">{copy.getApp.ipadHeading}</h2>
              <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">{copy.getApp.ipadDesc}</p>
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[#34322D] dark:text-[#C8C0AA]">
                <li>{copy.getApp.ipadStep1}</li>
                <li>{copy.getApp.ipadStep2}</li>
                <li>{copy.getApp.ipadStep3}</li>
              </ol>
              <Link
                to="/app"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
              >
                <span>{copy.getApp.openWebApp}</span>
              </Link>
            </>
          )}

          {selectedPlatform === 'other' && (
            <>
              <h2 className="font-editorial text-2xl">{copy.getApp.otherHeading}</h2>
              <p className="text-sm text-[#34322D] dark:text-[#C8C0AA] leading-relaxed">{copy.getApp.otherDesc}</p>
              <div className="flex flex-wrap gap-3">
                {isInstallable && !isInstalled && (
                  <button
                    type="button"
                    onClick={handleInstallPWA}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                  >
                    <Download className="w-4 h-4" />
                    <span>{copy.getApp.installAppBtn}</span>
                  </button>
                )}
                <Link
                  to="/app"
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-[#24231F] text-[#FAF8F1] dark:bg-[#E8D99C] dark:text-[#24231F]"
                >
                  <span>{copy.getApp.openWebApp}</span>
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
