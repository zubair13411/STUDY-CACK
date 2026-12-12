import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { AppTheme } from '@/packages/core/src';
import { ensureAndroidNotificationChannels } from '@/packages/notifications/src';

export interface CapacitorBridgeCallbacks {
  getCurrentPath: () => string;
  onNavigateBack: () => void;
  onForegroundResume: () => void;
  onNetworkReconnect: () => void;
}

export async function applyCapacitorStatusBarTheme(theme: AppTheme): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({
      color: theme === 'dark' ? '#1B1A17' : '#FAF8F1',
    });
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Non-fatal on unsupported WebViews or older OEM overlays
  }
}

export async function hideCapacitorSplash(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide();
  } catch {
    // Already hidden
  }
}

export async function initializeCapacitorBridge(
  callbacks: CapacitorBridgeCallbacks,
  initialTheme: AppTheme
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => undefined;
  }

  await applyCapacitorStatusBarTheme(initialTheme);
  await ensureAndroidNotificationChannels();

  if (Capacitor.getPlatform() === 'android') {
    try {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
    } catch {
      // Optional keyboard plugin tuning
    }
  }

  const rootRoutes = new Set(['/', '/app', '/auth']);

  const backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
    const path = callbacks.getCurrentPath();
    if (!canGoBack || rootRoutes.has(path)) {
      void CapApp.exitApp();
      return;
    }
    callbacks.onNavigateBack();
  });

  const appStateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      callbacks.onForegroundResume();
    }
  });

  const netHandle = await Network.addListener('networkStatusChange', (status) => {
    if (status.connected) {
      callbacks.onNetworkReconnect();
    }
  });

  await hideCapacitorSplash();

  return () => {
    void backHandle.remove();
    void appStateHandle.remove();
    void netHandle.remove();
  };
}
