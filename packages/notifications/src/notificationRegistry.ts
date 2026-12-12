import type { AppLanguage, NotificationDeviceRecord } from '../../core/src';
import {
  enqueueSyncOperation,
  localDb,
  type LocalNotificationDeviceRecord,
} from '../../data/src';
import { detectDeviceTimezone, normalizeTimezone } from './quietHours';
import { isCapacitorNative } from './delivery/capacitorLocalAdapter';

const DEVICE_STORAGE_KEY = 'sc_notification_device_id_v1';
export const APP_VERSION = '1.0.0';

export function getOrCreateStableDeviceId(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  if (typeof localStorage === 'undefined') {
    return `dev_${safeUid}_node`;
  }
  const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
    return `${existing}_${safeUid}`.slice(0, 120);
  }
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  const baseId = `dev_${raw}`;
  localStorage.setItem(DEVICE_STORAGE_KEY, baseId);
  return `${baseId}_${safeUid}`.slice(0, 120);
}

export async function listUserNotificationDevices(ownerId: string): Promise<LocalNotificationDeviceRecord[]> {
  if (!ownerId) return [];
  return localDb.notificationDevices.where('ownerId').equals(ownerId).toArray();
}

export async function upsertDeviceRegistration(input: {
  ownerId: string;
  token?: string;
  permissionState: 'granted' | 'denied' | 'default' | 'prompt';
  active?: boolean;
  timezone?: string;
  locale: AppLanguage;
}): Promise<NotificationDeviceRecord> {
  const deviceId = getOrCreateStableDeviceId(input.ownerId);
  const existing = await localDb.notificationDevices.get(deviceId);
  const now = new Date().toISOString();
  const prevVersion = existing?.version ?? 0;

  const record: NotificationDeviceRecord = {
    deviceId,
    ownerId: input.ownerId,
    platform: isCapacitorNative() ? 'android' : 'web',
    token: input.token ?? existing?.token ?? '',
    active: input.active ?? input.permissionState === 'granted',
    permissionState: input.permissionState,
    timezone: normalizeTimezone(input.timezone ?? detectDeviceTimezone()),
    locale: input.locale,
    appVersion: APP_VERSION,
    version: prevVersion + 1,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await localDb.notificationDevices.put(record);
  await enqueueSyncOperation({
    ownerId: input.ownerId,
    collection: 'notificationDevices',
    docId: deviceId,
    action: 'upsert',
    payload: record as unknown as Record<string, unknown>,
    expectedVersion: prevVersion,
  });

  return record;
}

export async function deactivateCurrentDevice(ownerId: string): Promise<void> {
  const deviceId = getOrCreateStableDeviceId(ownerId);
  const existing = await localDb.notificationDevices.get(deviceId);
  if (!existing || existing.ownerId !== ownerId) return;

  const updated: LocalNotificationDeviceRecord = {
    ...existing,
    active: false,
    token: '',
    version: existing.version + 1,
    updatedAt: new Date().toISOString(),
  };

  await localDb.notificationDevices.put(updated);
  await enqueueSyncOperation({
    ownerId,
    collection: 'notificationDevices',
    docId: deviceId,
    action: 'upsert',
    payload: updated as unknown as Record<string, unknown>,
    expectedVersion: existing.version,
  });
}

export async function removeDeviceById(ownerId: string, deviceId: string): Promise<void> {
  const existing = await localDb.notificationDevices.get(deviceId);
  if (!existing || existing.ownerId !== ownerId) return;

  await localDb.notificationDevices.delete(deviceId);
  await enqueueSyncOperation({
    ownerId,
    collection: 'notificationDevices',
    docId: deviceId,
    action: 'delete',
    payload: null,
    expectedVersion: existing.version,
  });
}
