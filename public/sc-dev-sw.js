/* Static development Service Worker for STUDY CAKE Web Notifications (zero Vite HMR imports) */
const scheduledTimers = new Map();

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SC_SYNC_TIMERS' && Array.isArray(data.candidates)) {
    for (const timer of scheduledTimers.values()) {
      clearTimeout(timer);
    }
    scheduledTimers.clear();

    const nowMs = Date.now();
    for (const item of data.candidates) {
      if (!item || typeof item.dedupKey !== 'string' || typeof item.scheduledAtIso !== 'string') continue;
      const targetMs = Date.parse(item.scheduledAtIso);
      if (!Number.isFinite(targetMs)) continue;
      const delayMs = targetMs - nowMs;
      if (delayMs < 1500 || delayMs > 12 * 60 * 60 * 1000) continue;

      const handle = setTimeout(() => {
        scheduledTimers.delete(item.dedupKey);
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
          const hasVisibleClient = clients.some((c) => c.visibilityState === 'visible');
          if (!hasVisibleClient && self.registration && typeof self.registration.showNotification === 'function') {
            self.registration
              .showNotification(item.title || 'STUDY CAKE', {
                body: item.body || '',
                tag: item.dedupKey,
                icon: '/pwa-192x192.png',
                badge: '/pwa-192x192.png',
                requireInteraction: Boolean(item.isExactStartAlarm),
                renotify: true,
                vibrate: [240, 120, 240, 120, 360],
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

      scheduledTimers.set(item.dedupKey, handle);
    }
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawRoute = event.notification.data && event.notification.data.route;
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
