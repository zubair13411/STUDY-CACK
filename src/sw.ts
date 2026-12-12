/// <reference lib="webworker" />
import { initializeApp } from 'firebase/app';
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import appletConfig from '../firebase-applet-config.json';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

// Immediate activation & client claim for seamless offline PWA updates
self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Offline SPA shell fallback (never intercepts /__/ or /api/)
try {
  const navHandler = createHandlerBoundToURL('/index.html');
  const navRoute = new NavigationRoute(navHandler, {
    denylist: [/^\/__\//, /^\/api\//],
  });
  registerRoute(navRoute);
} catch {
  // Handled cleanly in injectManifest dev fallback when precache manifest is empty
}

registerRoute(
  /^https:\/\/fonts\.googleapis\.com\/.*/i,
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\/.*/i,
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  })
);

// Initialize Firebase Cloud Messaging background handler inside the single unified Service Worker
if (appletConfig?.apiKey && appletConfig?.projectId && appletConfig?.appId) {
  try {
    const app = initializeApp({
      apiKey: appletConfig.apiKey,
      authDomain: appletConfig.authDomain,
      projectId: appletConfig.projectId,
      storageBucket: appletConfig.storageBucket,
      messagingSenderId: appletConfig.messagingSenderId,
      appId: appletConfig.appId,
    });
    const messaging = getMessaging(app);

    onBackgroundMessage(messaging, (payload) => {
      const title = payload.notification?.title ?? String(payload.data?.title ?? 'STUDY CAKE');
      const body = payload.notification?.body ?? String(payload.data?.body ?? '');
      const route = typeof payload.data?.route === 'string' ? payload.data.route : '/app/notifications';
      const tag = typeof payload.data?.dedupKey === 'string' ? payload.data.dedupKey : 'studycake-push';

      void self.registration.showNotification(title, {
        body,
        tag,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        data: { route },
      });
    });
  } catch {
    // Safe fallback if browser messaging environment restricts background init
  }
}

const swScheduledTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface SwTimerCandidate {
  id?: string;
  dedupKey: string;
  category?: string;
  title?: string;
  body?: string;
  route?: string;
  scheduledAtIso: string;
  isExactStartAlarm?: boolean;
}

self.addEventListener('message', (event) => {
  const data = event.data as { type?: string; candidates?: SwTimerCandidate[] } | null;
  if (!data || data.type !== 'SC_SYNC_TIMERS' || !Array.isArray(data.candidates)) return;

  for (const timer of swScheduledTimers.values()) {
    clearTimeout(timer);
  }
  swScheduledTimers.clear();

  const nowMs = Date.now();
  for (const item of data.candidates) {
    if (!item || typeof item.dedupKey !== 'string' || typeof item.scheduledAtIso !== 'string') continue;
    const targetMs = Date.parse(item.scheduledAtIso);
    if (!Number.isFinite(targetMs)) continue;
    const delayMs = targetMs - nowMs;
    if (delayMs < 1500 || delayMs > 12 * 60 * 60 * 1000) continue;

    const handle = setTimeout(() => {
      swScheduledTimers.delete(item.dedupKey);
      void self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        const hasVisibleClient = clients.some((c) => c.visibilityState === 'visible');
        if (!hasVisibleClient && self.registration && typeof self.registration.showNotification === 'function') {
          void self.registration
            .showNotification(item.title || 'STUDY CAKE', {
              body: item.body || '',
              tag: item.dedupKey,
              icon: '/pwa-192x192.png',
              badge: '/pwa-192x192.png',
              requireInteraction: Boolean(item.isExactStartAlarm),
              data: { route: item.route || '/app/routine', id: item.id || item.dedupKey },
            })
            .catch(() => undefined);
        }
        for (const client of clients) {
          client.postMessage({
            type: 'SC_SW_FIRED',
            dedupKey: item.dedupKey,
            category: item.category || 'routine',
            title: item.title || 'STUDY CAKE',
            body: item.body || '',
            route: item.route || '/app/routine',
          });
        }
      });
    }, delayMs);

    swScheduledTimers.set(item.dedupKey, handle);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawRoute = (event.notification.data as { route?: unknown } | undefined)?.route;
  const targetRoute = typeof rawRoute === 'string' && rawRoute.startsWith('/') ? rawRoute : '/app/routine';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          void client.focus();
          client.postMessage({ type: 'SC_NAVIGATE', route: targetRoute });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetRoute);
      }
      return undefined;
    })
  );
});
