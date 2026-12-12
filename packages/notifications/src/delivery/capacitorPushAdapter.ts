import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

export interface NativePushRegistrationHandlers {
  onToken: (token: string) => void;
  onError: (message: string) => void;
  onForegroundMessage: (title: string, body: string, route: string) => void;
  onActionNavigate: (route: string) => void;
}

export async function initializeCapacitorPush(
  handlers: NativePushRegistrationHandlers
): Promise<() => void> {
  if (!Capacitor.isNativePlatform()) {
    return () => undefined;
  }

  try {
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') {
      return () => undefined;
    }

    const regHandle = await PushNotifications.addListener('registration', (token) => {
      handlers.onToken(token.value);
    });
    const errHandle = await PushNotifications.addListener('registrationError', (err) => {
      handlers.onError(err.error || 'Native push registration error');
    });
    const fgHandle = await PushNotifications.addListener('pushNotificationReceived', (notif) => {
      const route = typeof notif.data?.route === 'string' ? notif.data.route : '/app/notifications';
      handlers.onForegroundMessage(notif.title || 'STUDY CAKE', notif.body || '', route);
    });
    const actHandle = await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const route = action.notification.data?.route;
      if (typeof route === 'string' && route.startsWith('/app')) {
        handlers.onActionNavigate(route);
      }
    });

    await PushNotifications.register();

    return () => {
      void regHandle.remove();
      void errHandle.remove();
      void fgHandle.remove();
      void actHandle.remove();
    };
  } catch (err) {
    handlers.onError(err instanceof Error ? err.message : 'Native push unavailable');
    return () => undefined;
  }
}
