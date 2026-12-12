"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deliverNotificationToDevices = deliverNotificationToDevices;
const notificationCleanup_js_1 = require("./notificationCleanup.js");
async function deliverNotificationToDevices(opts) {
    const validDevices = opts.devices.filter((d) => typeof d.token === 'string' && d.token.trim().length > 0);
    if (validDevices.length === 0) {
        return { deliveredCount: 0, deactivatedDeviceIds: [], lastError: 'No active registered FCM device tokens' };
    }
    const channelId = opts.category === 'deadline'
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
    const deactivatedDeviceIds = await (0, notificationCleanup_js_1.deactivateFailedTokens)(failedTargets, opts.cleanupStore);
    return {
        deliveredCount: result.successCount,
        deactivatedDeviceIds,
        lastError: result.successCount === 0 ? failedTargets[0]?.errorMessage || failedTargets[0]?.errorCode : undefined,
    };
}
//# sourceMappingURL=notificationDelivery.js.map