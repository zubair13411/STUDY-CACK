import { deactivateFailedTokens, type DeviceCleanupStore } from './notificationCleanup.js';

export interface ActiveDeviceTarget {
  deviceId: string;
  token: string;
  platform: 'web' | 'android';
}

export interface MulticastSendInput {
  tokens: string[];
  title: string;
  body: string;
  data: Record<string, string>;
  androidChannelId: string;
}

export interface MulticastSendResponse {
  successCount: number;
  failureCount: number;
  responses: Array<{ success: boolean; errorCode?: string; errorMessage?: string }>;
}

export interface PushSenderPort {
  sendMulticast(input: MulticastSendInput): Promise<MulticastSendResponse>;
}

export async function deliverNotificationToDevices(opts: {
  devices: ActiveDeviceTarget[];
  title: string;
  body: string;
  route: string;
  category: string;
  dedupKey: string;
  sender: PushSenderPort;
  cleanupStore: DeviceCleanupStore;
}): Promise<{ deliveredCount: number; deactivatedDeviceIds: string[]; lastError?: string }> {
  const validDevices = opts.devices.filter((d) => typeof d.token === 'string' && d.token.trim().length > 0);
  if (validDevices.length === 0) {
    return { deliveredCount: 0, deactivatedDeviceIds: [], lastError: 'No active registered FCM device tokens' };
  }

  const channelId =
    opts.category === 'routine'
      ? 'studycake-routine'
      : opts.category === 'deadline'
        ? 'studycake-deadlines'
        : opts.category === 'focus'
          ? 'studycake-focus'
          : opts.category === 'break'
            ? 'studycake-breaks'
            : opts.category === 'revision'
              ? 'studycake-revision'
              : 'studycake-general';

  const result = await opts.sender.sendMulticast({
    tokens: validDevices.map((d) => d.token),
    title: opts.title,
    body: opts.body,
    data: {
      route: opts.route,
      category: opts.category,
      dedupKey: opts.dedupKey,
    },
    androidChannelId: channelId,
  });

  const failedTargets = validDevices
    .map((device, index) => ({
      deviceId: device.deviceId,
      errorCode: result.responses[index]?.errorCode,
      errorMessage: result.responses[index]?.errorMessage,
    }))
    .filter((_, index) => !result.responses[index]?.success);

  const deactivatedDeviceIds = await deactivateFailedTokens(failedTargets, opts.cleanupStore);

  return {
    deliveredCount: result.successCount,
    deactivatedDeviceIds,
    lastError: result.successCount === 0 ? failedTargets[0]?.errorMessage || failedTargets[0]?.errorCode : undefined,
  };
}
