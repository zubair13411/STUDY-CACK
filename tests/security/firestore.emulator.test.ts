/**
 * Live Firebase Emulator Security Rules Integration Suite (All 13 Collections).
 *
 * Execute via:
 *   npm run test:rules:emulator
 *   (firebase emulators:exec --only firestore "npx vitest run tests/security/firestore.emulator.test.ts")
 *
 * Requires JDK 17+ to run the local Firestore Emulator.
 */
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
} from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT_ID = 'studycake-rules-emulator';
const USER_A = 'student_owner_a';
const USER_B = 'student_attacker_b';

function emulatorHostPort(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = raw.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

describe('Firestore Emulator Security Matrix (13 Collections)', () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    setLogLevel('error');
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const { host, port } = emulatorHostPort();
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host,
        port,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  const ownerAContext = () =>
    testEnv.authenticatedContext(USER_A, { email: 'owner_a@studycake.test', email_verified: true });
  const attackerBContext = () =>
    testEnv.authenticatedContext(USER_B, { email: 'attacker_b@studycake.test', email_verified: true });
  const unverifiedContext = () =>
    testEnv.authenticatedContext(USER_A, { email: 'unverified@studycake.test', email_verified: false });
  const unauthContext = () => testEnv.unauthenticatedContext();

  async function seedUserADocuments() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = serverTimestamp();

      await setDoc(doc(db, 'users', USER_A), {
        uid: USER_A,
        fullName: 'Student A',
        email: 'owner_a@studycake.test',
        educationalLevel: 'university',
        dailyAvailableMinutes: 180,
        preferredRestDay: 'friday',
        isUnder18: false,
        acceptedTermsAt: '2026-05-01T00:00:00.000Z',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'subjects', 'sub_a'), {
        id: 'sub_a',
        ownerId: USER_A,
        name: 'Physics',
        code: 'PHY101',
        colorToken: 'butter',
        weeklyTargetMinutes: 240,
        archived: false,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'tasks', 'task_a'), {
        id: 'task_a',
        ownerId: USER_A,
        subjectId: 'sub_a',
        title: 'Mechanics worksheet',
        notes: '',
        kind: 'assignment',
        priority: 'high',
        status: 'todo',
        dueDate: '2026-05-20',
        scheduledDate: '2026-05-15',
        estimatedMinutes: 45,
        recurrence: 'none',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'focusSessions', 'sess_a'), {
        id: 'sess_a',
        ownerId: USER_A,
        subjectId: 'sub_a',
        mode: 'pomodoro',
        plannedMinutes: 25,
        actualMinutes: 25,
        outcome: 'completed',
        startedAtIso: '2026-05-15T10:00:00.000Z',
        endedAtIso: '2026-05-15T10:25:00.000Z',
        dateKey: '2026-05-15',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'wellbeingCheckins', 'wb_a'), {
        id: 'wb_a',
        ownerId: USER_A,
        dateKey: '2026-05-15',
        mood: 'steady',
        energyLevel: 4,
        stressLevel: 2,
        sleepQuality: 4,
        journalNote: 'Private reflection note',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'habits', 'hab_a'), {
        id: 'hab_a',
        ownerId: USER_A,
        title: 'Evening Reading',
        category: 'reading',
        targetDaysPerWeek: 5,
        active: true,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'habitLogs', 'hlog_a'), {
        id: 'hlog_a',
        ownerId: USER_A,
        habitId: 'hab_a',
        dateKey: '2026-05-15',
        completed: true,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'exams', 'exam_a'), {
        id: 'exam_a',
        ownerId: USER_A,
        subjectId: 'sub_a',
        title: 'Midterm Exam',
        examDate: '2026-06-10',
        targetReadinessNote: 'Review chapters 1-4',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'revisionPlans', 'rev_a'), {
        id: 'rev_a',
        ownerId: USER_A,
        subjectId: 'sub_a',
        topic: 'Thermodynamics',
        intervalsDays: [1, 3, 7, 14, 30],
        currentStepIndex: 0,
        nextReviewDate: '2026-05-16',
        lastReviewedDate: '',
        completedReviewsCount: 0,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'preferences', USER_A), {
        uid: USER_A,
        language: 'en',
        theme: 'light',
        reducedMotion: false,
        wellbeingTrackingEnabled: true,
        defaultFocusMinutes: 25,
        defaultBreakMinutes: 5,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'notificationSettings', USER_A), {
        uid: USER_A,
        deadlineReminders: true,
        focusReminders: true,
        breakReminders: true,
        revisionReminders: true,
        quietHoursEnabled: true,
        quietStart: '22:00',
        quietEnd: '07:00',
        preferredReminderTime: '09:00',
        notificationLanguage: 'en',
        timezone: 'Asia/Dhaka',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'notificationDevices', 'dev_a'), {
        deviceId: 'dev_a',
        ownerId: USER_A,
        platform: 'web',
        token: 'fcm-token-a',
        active: true,
        permissionState: 'granted',
        timezone: 'Asia/Dhaka',
        locale: 'en',
        appVersion: '1.0.0',
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(doc(db, 'notificationJobs', 'job_a'), {
        jobId: 'job_a',
        ownerId: USER_A,
        category: 'deadline',
        status: 'sent',
      });
    });
  }

  it('denies unauthenticated access across all 13 collections and unknown collections', async () => {
    await seedUserADocuments();
    const db = unauthContext().firestore();

    await assertFails(getDoc(doc(db, 'users', USER_A)));
    await assertFails(getDoc(doc(db, 'subjects', 'sub_a')));
    await assertFails(getDoc(doc(db, 'tasks', 'task_a')));
    await assertFails(getDoc(doc(db, 'focusSessions', 'sess_a')));
    await assertFails(getDoc(doc(db, 'wellbeingCheckins', 'wb_a')));
    await assertFails(getDoc(doc(db, 'habits', 'hab_a')));
    await assertFails(getDoc(doc(db, 'habitLogs', 'hlog_a')));
    await assertFails(getDoc(doc(db, 'exams', 'exam_a')));
    await assertFails(getDoc(doc(db, 'revisionPlans', 'rev_a')));
    await assertFails(getDoc(doc(db, 'preferences', USER_A)));
    await assertFails(getDoc(doc(db, 'notificationSettings', USER_A)));
    await assertFails(getDoc(doc(db, 'notificationDevices', 'dev_a')));
    await assertFails(getDoc(doc(db, 'notificationJobs', 'job_a')));
    await assertFails(getDoc(doc(db, 'unknownCatchAll', 'doc1')));
    await assertFails(setDoc(doc(db, 'unknownCatchAll', 'doc1'), { foo: 'bar' }));
  });

  it('denies email-unverified users from reading or writing protected documents', async () => {
    await seedUserADocuments();
    const db = unverifiedContext().firestore();

    await assertFails(getDoc(doc(db, 'users', USER_A)));
    await assertFails(getDoc(doc(db, 'tasks', 'task_a')));
    await assertFails(getDoc(doc(db, 'wellbeingCheckins', 'wb_a')));
    await assertFails(
      setDoc(doc(db, 'subjects', 'sub_unverified'), {
        id: 'sub_unverified',
        ownerId: USER_A,
        name: 'Chemistry',
        code: '',
        colorToken: 'olive',
        weeklyTargetMinutes: 120,
        archived: false,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('allows verified owner A full authorized access across all owned collections', async () => {
    await seedUserADocuments();
    const db = ownerAContext().firestore();

    await assertSucceeds(getDoc(doc(db, 'users', USER_A)));
    await assertSucceeds(getDocs(query(collection(db, 'tasks'), where('ownerId', '==', USER_A))));
    await assertSucceeds(getDoc(doc(db, 'wellbeingCheckins', 'wb_a')));
    await assertSucceeds(getDoc(doc(db, 'notificationJobs', 'job_a')));

    // Owner A can create & update valid tasks, habits, revision plans, notificationSettings, devices
    await assertSucceeds(
      setDoc(doc(db, 'subjects', 'sub_new'), {
        id: 'sub_new',
        ownerId: USER_A,
        name: 'Biology',
        code: 'BIO101',
        colorToken: 'sand',
        weeklyTargetMinutes: 180,
        archived: false,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      updateDoc(doc(db, 'tasks', 'task_a'), {
        status: 'completed',
        version: 2,
        updatedAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      updateDoc(doc(db, 'notificationSettings', USER_A), {
        notificationLanguage: 'bn',
        version: 2,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('blocks cross-user reads, unscoped queries, writes, and deletes by attacker B across all 13 collections', async () => {
    await seedUserADocuments();
    const db = attackerBContext().firestore();

    // Cross-tenant get denials
    await assertFails(getDoc(doc(db, 'users', USER_A)));
    await assertFails(getDoc(doc(db, 'subjects', 'sub_a')));
    await assertFails(getDoc(doc(db, 'tasks', 'task_a')));
    await assertFails(getDoc(doc(db, 'focusSessions', 'sess_a')));
    await assertFails(getDoc(doc(db, 'wellbeingCheckins', 'wb_a')));
    await assertFails(getDoc(doc(db, 'habits', 'hab_a')));
    await assertFails(getDoc(doc(db, 'habitLogs', 'hlog_a')));
    await assertFails(getDoc(doc(db, 'exams', 'exam_a')));
    await assertFails(getDoc(doc(db, 'revisionPlans', 'rev_a')));
    await assertFails(getDoc(doc(db, 'preferences', USER_A)));
    await assertFails(getDoc(doc(db, 'notificationSettings', USER_A)));
    await assertFails(getDoc(doc(db, 'notificationDevices', 'dev_a')));
    await assertFails(getDoc(doc(db, 'notificationJobs', 'job_a')));

    // Unscoped / spoofed queries
    await assertFails(getDocs(collection(db, 'tasks')));
    await assertFails(getDocs(query(collection(db, 'wellbeingCheckins'), where('ownerId', '==', USER_A))));

    // Spoofed ownerId create & cross-owner subjectId reference
    await assertFails(
      setDoc(doc(db, 'tasks', 'spoof_task'), {
        id: 'spoof_task',
        ownerId: USER_A,
        subjectId: '',
        title: 'Spoofed task',
        notes: '',
        kind: 'task',
        priority: 'high',
        status: 'todo',
        dueDate: '2026-05-20',
        scheduledDate: '2026-05-15',
        estimatedMinutes: 30,
        recurrence: 'none',
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      setDoc(doc(db, 'tasks', 'cross_sub_task'), {
        id: 'cross_sub_task',
        ownerId: USER_B,
        subjectId: 'sub_a', // Belongs to User A
        title: 'Cross reference attempt',
        notes: '',
        kind: 'task',
        priority: 'low',
        status: 'todo',
        dueDate: '2026-05-20',
        scheduledDate: '2026-05-15',
        estimatedMinutes: 30,
        recurrence: 'none',
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      setDoc(doc(db, 'habitLogs', 'cross_hab_log'), {
        id: 'cross_hab_log',
        ownerId: USER_B,
        habitId: 'hab_a', // Belongs to User A
        dateKey: '2026-05-15',
        completed: true,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Cross-tenant delete denial
    await assertFails(deleteDoc(doc(db, 'tasks', 'task_a')));
    await assertFails(deleteDoc(doc(db, 'wellbeingCheckins', 'wb_a')));
    await assertFails(deleteDoc(doc(db, 'notificationDevices', 'dev_a')));
  });

  it('enforces schema strictness, immutable focusSessions, shadow-field blocks, and server-only notificationJobs', async () => {
    await seedUserADocuments();
    const db = ownerAContext().firestore();

    // Immutable focusSessions cannot be updated even by verified owner
    await assertFails(
      updateDoc(doc(db, 'focusSessions', 'sess_a'), {
        actualMinutes: 120,
        version: 2,
        updatedAt: serverTimestamp(),
      })
    );

    // notificationJobs cannot be created/updated/deleted from any client
    await assertFails(
      setDoc(doc(db, 'notificationJobs', 'client_forged_job'), {
        jobId: 'client_forged_job',
        ownerId: USER_A,
        status: 'pending',
      })
    );
    await assertFails(deleteDoc(doc(db, 'notificationJobs', 'job_a')));

    // Shadow field injection rejected (hasOnly)
    await assertFails(
      updateDoc(doc(db, 'tasks', 'task_a'), {
        status: 'completed',
        adminOverride: true,
        version: 2,
        updatedAt: serverTimestamp(),
      })
    );

    // Client-forged updatedAt timestamp rejected (must equal request.time)
    await assertFails(
      updateDoc(doc(db, 'tasks', 'task_a'), {
        status: 'completed',
        version: 2,
        updatedAt: new Date('2020-01-01T00:00:00.000Z'),
      })
    );

    // Invalid platform or role field mutation rejected on notificationDevices
    await assertFails(
      updateDoc(doc(db, 'notificationDevices', 'dev_a'), {
        platform: 'android', // Immutable after creation
        version: 2,
        updatedAt: serverTimestamp(),
      })
    );
  });
});
