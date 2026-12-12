import { getMessaging, getToken, isSupported, onMessage, type MessagePayload, type Messaging } from 'firebase/messaging';
import { firebaseApp } from '../../../data/src';

export interface WebFcmRegistrationResult {
  configured: boolean;
  supported: boolean;
  token: string | null;
  reason?: string;
}

export function getConfiguredWebVapidKey(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const key = env.VITE_FIREBASE_VAPID_KEY?.trim();
  return key && key.length > 10 ? key : null;
}

export function isWebFcmConfigured(): boolean {
  return Boolean(firebaseApp && getConfiguredWebVapidKey());
}

async function resolveMessagingInstance(): Promise<Messaging | null> {
  if (!firebaseApp || typeof window === 'undefined') return null;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    return getMessaging(firebaseApp);
  } catch {
    return null;
  }
}

/**
 * Registers FCM Web Push against the ALREADY registered VitePWA service worker
 * (unified `/sw.js` built from `src/sw.ts`) so two SWs never collide on scope `/`.
 */
export async function registerWebFcmToken(): Promise<WebFcmRegistrationResult> {
  const vapidKey = getConfiguredWebVapidKey();
  if (!vapidKey) {
    return {
      configured: false,
      supported: false,
      token: null,
      reason: 'VITE_FIREBASE_VAPID_KEY is not configured; using Web Local Notifications.',
    };
  }

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { configured: true, supported: false, token: null, reason: 'Service Worker unavailable.' };
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return { configured: true, supported: true, token: null, reason: 'Notification permission not granted.' };
  }

  const messaging = await resolveMessagingInstance();
  if (!messaging) {
    return { configured: true, supported: false, token: null, reason: 'Firebase Messaging unsupported in this browser.' };
  }

  try {
    const swReg = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });
    return {
      configured: true,
      supported: true,
      token: token || null,
      reason: token ? undefined : 'FCM returned empty registration token.',
    };
  } catch (err) {
    return {
      configured: true,
      supported: true,
      token: null,
      reason: err instanceof Error ? err.message : 'Unable to retrieve FCM Web token.',
    };
  }
}

export async function subscribeForegroundFcmMessages(
  handler: (payload: MessagePayload) => void
): Promise<() => void> {
  const messaging = await resolveMessagingInstance();
  if (!messaging) return () => undefined;
  return onMessage(messaging, handler);
}
