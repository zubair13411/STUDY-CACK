import type { AppLanguage, NotificationCategory, NotificationSettings } from '../../core/src';

export type { NotificationCategory };
export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';
export type NotificationPermissionBlockReason =
  | 'iframe_blocked'
  | 'os_or_browser_denied'
  | 'ios_install_required'
  | 'insecure_context'
  | null;
export type NotificationDeliveryChannel =
  | 'web_notification'
  | 'fcm_web'
  | 'android_local'
  | 'android_fcm'
  | 'in_app_fallback';

export interface RenderedNotificationPayload {
  id: string;
  dedupKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
  scheduledAtIso: string;
  endAtIso?: string;
  targetCollection?: string;
  targetDocId?: string;
}

export interface ScheduledReminderCandidate extends RenderedNotificationPayload {
  numericId: number;
  deferredByQuietHours: boolean;
  isExactStartAlarm?: boolean;
}

export interface ActiveStudyAlarm {
  id: string;
  dedupKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
  scheduledAtIso: string;
  targetDocId?: string;
  isExactStartAlarm: boolean;
}

export interface NotificationDeliveryResult {
  delivered: boolean;
  deferredByQuietHours: boolean;
  channel: NotificationDeliveryChannel;
  reason?: string;
}

export interface ForegroundToastNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  route: string;
  deliveredAtIso: string;
}

export interface NotificationPlatformCapabilities {
  platform: 'web' | 'android';
  webNotificationsSupported: boolean;
  serviceWorkerSupported: boolean;
  fcmWebVapidConfigured: boolean;
  capacitorNative: boolean;
  isEmbeddedFrame: boolean;
  blockReason: NotificationPermissionBlockReason;
  permissionState: NotificationPermissionState;
}

export interface ScheduleSyncContext {
  uid: string;
  settings: NotificationSettings | null;
  language: AppLanguage;
  timezone: string;
  now?: Date;
}
