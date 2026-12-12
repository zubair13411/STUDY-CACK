import { describe, expect, it } from 'vitest';
import { isOfflineOrUnavailableError } from '../../packages/data/src/firebaseClient';

describe('Firestore offline/unavailable error classification', () => {
  it('identifies client-is-offline and unavailable errors for graceful local fallback', () => {
    expect(isOfflineOrUnavailableError(new Error('Failed to get document because the client is offline.'))).toBe(true);
    expect(isOfflineOrUnavailableError({ code: 'unavailable', message: 'Backend unavailable' })).toBe(true);
    expect(isOfflineOrUnavailableError(new Error('Could not reach Cloud Firestore backend.'))).toBe(true);
  });

  it('does not treat permission-denied or validation errors as offline errors', () => {
    expect(isOfflineOrUnavailableError({ code: 'permission-denied', message: 'Missing or insufficient permissions.' })).toBe(false);
    expect(isOfflineOrUnavailableError(new Error('Missing or insufficient permissions.'))).toBe(false);
  });
});
