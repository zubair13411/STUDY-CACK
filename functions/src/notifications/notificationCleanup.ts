export interface DeviceCleanupStore {
  deactivateDevice(deviceId: string): Promise<void>;
}

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
]);

export function isInvalidTokenErrorCode(code?: string): boolean {
  if (!code) return false;
  return INVALID_TOKEN_CODES.has(code);
}

export async function deactivateFailedTokens(
  devices: Array<{ deviceId: string; errorCode?: string }>,
  store: DeviceCleanupStore
): Promise<string[]> {
  const deactivated: string[] = [];
  for (const d of devices) {
    if (isInvalidTokenErrorCode(d.errorCode)) {
      await store.deactivateDevice(d.deviceId);
      deactivated.push(d.deviceId);
    }
  }
  return deactivated;
}
