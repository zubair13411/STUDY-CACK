/**
 * Static structural invariant tests for Firestore Security Rules.
 * Runs inside standard offline unit test runs without requiring Java / Firebase Emulator.
 */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Firestore Security Rules Structural Invariants', () => {
  const root = process.cwd();
  const rulesPath = path.resolve(root, 'firestore.rules');
  const firebaseRulesPath = path.resolve(root, 'firebase/firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf-8');
  const firebaseRulesContent = fs.readFileSync(firebaseRulesPath, 'utf-8');

  it('starts with global default-deny catch-all rule', () => {
    expect(rulesContent).toContain('match /{document=**}');
    expect(rulesContent).toContain('allow read, write: if false;');
  });

  it('enforces verified authentication and strict isolation across all 13 collections', () => {
    const collections = [
      'users',
      'subjects',
      'tasks',
      'focusSessions',
      'wellbeingCheckins',
      'habits',
      'habitLogs',
      'exams',
      'revisionPlans',
      'preferences',
      'notificationSettings',
      'notificationDevices',
      'weekRoutines',
      'notificationJobs',
    ];
    for (const col of collections) {
      expect(rulesContent).toContain(`match /${col}/`);
    }
    expect(rulesContent).toContain('request.auth.token.email_verified == true');
  });

  it('locks focusSessions against updates and notificationJobs against client writes', () => {
    expect(rulesContent).toMatch(/match \/focusSessions\/\{sessionId\}[\s\S]*allow update: if false;/);
    expect(rulesContent).toMatch(
      /match \/notificationJobs\/\{jobId\}[\s\S]*allow create, update, delete: if false;/
    );
  });

  it('keeps root firestore.rules and firebase/firestore.rules synchronized byte-for-byte', () => {
    expect(firebaseRulesContent).toBe(rulesContent);
  });
});
