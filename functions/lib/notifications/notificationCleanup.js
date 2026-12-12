"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isInvalidTokenErrorCode = isInvalidTokenErrorCode;
exports.deactivateFailedTokens = deactivateFailedTokens;
const INVALID_TOKEN_CODES = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
    'messaging/mismatched-credential',
]);
function isInvalidTokenErrorCode(code) {
    if (!code)
        return false;
    return INVALID_TOKEN_CODES.has(code);
}
async function deactivateFailedTokens(devices, store) {
    const deactivated = [];
    for (const d of devices) {
        if (isInvalidTokenErrorCode(d.errorCode)) {
            await store.deactivateDevice(d.deviceId);
            deactivated.push(d.deviceId);
        }
    }
    return deactivated;
}
//# sourceMappingURL=notificationCleanup.js.map