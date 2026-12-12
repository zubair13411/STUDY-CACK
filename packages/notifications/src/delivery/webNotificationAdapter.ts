import type { NotificationPermissionBlockReason, NotificationPermissionState } from '../types';

export interface WebDisplayOptions {
  id: string;
  tag: string;
  title: string;
  body: string;
  route: string;
  requireInteraction?: boolean;
  onNavigate?: (route: string) => void;
}

export function isEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isIOSNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  if (!isIOS) return false;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return !isStandalone;
}

export function isWebNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof Notification !== 'undefined';
}

export function getWebPermissionState(): NotificationPermissionState {
  if (!isWebNotificationSupported()) return 'unsupported';
  try {
    return Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export function detectWebPermissionBlockReason(
  permState: NotificationPermissionState = getWebPermissionState()
): NotificationPermissionBlockReason {
  if (typeof window === 'undefined') return null;

  const hostname = window.location?.hostname || '';
  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
  if (window.isSecureContext === false && !isLocalHost) {
    return 'insecure_context';
  }

  if (isIOSNonStandalone() && permState === 'unsupported') {
    return 'ios_install_required';
  }

  if (permState === 'denied') {
    return isEmbeddedFrame() ? 'iframe_blocked' : 'os_or_browser_denied';
  }

  return null;
}

export async function requestWebPermission(): Promise<NotificationPermissionState> {
  if (!isWebNotificationSupported()) return 'unsupported';
  const current = getWebPermissionState();
  if (current === 'granted') return 'granted';
  try {
    const result = await new Promise<NotificationPermissionState>((resolve) => {
      try {
        const maybePromise = Notification.requestPermission((cbPerm) => {
          resolve(cbPerm);
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          void maybePromise.then(resolve).catch(() => resolve(getWebPermissionState()));
        }
      } catch {
        resolve(getWebPermissionState());
      }
    });
    return result;
  } catch {
    return getWebPermissionState();
  }
}

async function resolveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;

    // Wait briefly in case main.tsx SW registration is still activating
    const waited = await Promise.race<ServiceWorkerRegistration | undefined>([
      navigator.serviceWorker.ready,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1200)),
    ]);
    if (waited) return waited;

    const isDev = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
    if (isDev) {
      return await navigator.serviceWorker.register('/sc-dev-sw.js', { scope: '/' });
    }
  } catch {
    // Fallback to direct Notification API when SW is unavailable
  }
  return undefined;
}

export async function showWebNotification(opts: WebDisplayOptions): Promise<boolean> {
  if (!isWebNotificationSupported() || getWebPermissionState() !== 'granted') {
    return false;
  }

  try {
    const reg = await resolveServiceWorkerRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      try {
        const notifOpts: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
          body: opts.body,
          tag: opts.tag,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          requireInteraction: Boolean(opts.requireInteraction),
          renotify: true,
          vibrate: opts.requireInteraction ? [240, 120, 240, 120, 360] : [160, 80, 160],
          data: { route: opts.route, id: opts.id },
        };
        await reg.showNotification(opts.title, notifOpts);
        return true;
      } catch {
        // Continue to Notification constructor fallback if SW showNotification throws
      }
    }

    const notification = new Notification(opts.title, {
      body: opts.body,
      tag: opts.tag,
      icon: '/pwa-192x192.png',
      requireInteraction: Boolean(opts.requireInteraction),
      data: { route: opts.route, id: opts.id },
    });

    notification.onclick = () => {
      if (typeof window !== 'undefined') {
        window.focus();
      }
      opts.onNavigate?.(opts.route);
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function subscribeWebPermissionChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  const handleFocusOrVisibility = () => {
    if (document.visibilityState === 'visible') {
      onChange();
    }
  };

  window.addEventListener('focus', onChange);
  document.addEventListener('visibilitychange', handleFocusOrVisibility);

  let permStatus: PermissionStatus | null = null;
  const statusHandler = () => onChange();

  if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
    void navigator.permissions
      .query({ name: 'notifications' as PermissionName })
      .then((status) => {
        permStatus = status;
        if (typeof status.addEventListener === 'function') {
          status.addEventListener('change', statusHandler);
        } else {
          status.onchange = statusHandler;
        }
      })
      .catch(() => undefined);
  }

  return () => {
    window.removeEventListener('focus', onChange);
    document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    if (permStatus) {
      if (typeof permStatus.removeEventListener === 'function') {
        permStatus.removeEventListener('change', statusHandler);
      } else {
        permStatus.onchange = null;
      }
    }
  };
}
