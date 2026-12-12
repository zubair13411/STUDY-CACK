import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import appletConfig from '../../../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

interface RawFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

function resolveFirebaseConfig(): RawFirebaseConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const fromApplet = appletConfig as RawFirebaseConfig;
  const appletHasCore = Boolean(
    fromApplet.apiKey &&
      fromApplet.projectId &&
      fromApplet.appId &&
      fromApplet.projectId !== 'remixed-project-id'
  );

  const rawEnvDbId = env.VITE_FIREBASE_FIRESTORE_DATABASE_ID?.trim() || undefined;
  const envDbIdLooksValid = Boolean(rawEnvDbId && !rawEnvDbId.endsWith('-'));

  const fromEnv: RawFirebaseConfig = {
    apiKey: env.VITE_FIREBASE_API_KEY || undefined,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || undefined,
    projectId: env.VITE_FIREBASE_PROJECT_ID || undefined,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
    appId: env.VITE_FIREBASE_APP_ID || undefined,
    firestoreDatabaseId: envDbIdLooksValid ? rawEnvDbId : undefined,
  };

  if (appletHasCore) {
    return {
      apiKey: fromApplet.apiKey,
      authDomain: fromApplet.authDomain || fromEnv.authDomain,
      projectId: fromApplet.projectId,
      storageBucket: fromApplet.storageBucket || fromEnv.storageBucket,
      messagingSenderId: fromApplet.messagingSenderId || fromEnv.messagingSenderId,
      appId: fromApplet.appId,
      firestoreDatabaseId: fromApplet.firestoreDatabaseId || fromEnv.firestoreDatabaseId,
    };
  }

  if (fromEnv.apiKey && fromEnv.projectId && fromEnv.appId) {
    return fromEnv;
  }

  return fromApplet;
}

const resolvedConfig = resolveFirebaseConfig();

export function isFirebaseConfigured(): boolean {
  return Boolean(
    resolvedConfig.apiKey &&
      resolvedConfig.projectId &&
      resolvedConfig.appId &&
      resolvedConfig.projectId !== 'remixed-project-id'
  );
}

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured()) {
  app = initializeApp({
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    storageBucket: resolvedConfig.storageBucket,
    messagingSenderId: resolvedConfig.messagingSenderId,
    appId: resolvedConfig.appId,
  });
  authInstance = getAuth(app);

  const databaseId = resolvedConfig.firestoreDatabaseId || undefined;
  if (typeof window !== 'undefined') {
    try {
      dbInstance = initializeFirestore(
        app,
        {
          experimentalForceLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        databaseId
      );
    } catch {
      dbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    }
  } else {
    dbInstance = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
  }
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;

export function isOfflineOrUnavailableError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'unavailable') return true;
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    message.includes('the client is offline') ||
    message.includes('could not reach cloud firestore backend') ||
    message.includes('failed to get document because the client is offline') ||
    message.includes('network error') ||
    message.includes('failed to fetch')
  );
}

export async function testConnection(): Promise<{ online: boolean; configured: boolean; error?: string }> {
  if (!db) {
    return { online: false, configured: false, error: 'Firebase configuration missing' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { online: false, configured: true, error: 'Browser is offline' };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { online: true, configured: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isOfflineOrUnavailableError(error)) {
      console.warn('Firestore backend unreachable; operating with local offline storage:', message);
      return { online: false, configured: true, error: message };
    }
    // Permission denied on test/connection confirms Firestore server reachability
    return { online: true, configured: true };
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
