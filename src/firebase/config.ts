import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
} from 'firebase/firestore';
import { getDatabase, type Database } from 'firebase/database';
import { getStorage } from 'firebase/storage';
import appletFirebaseConfig from '../../firebase-applet-config.json';

export const ADMIN_EMAILS = [
  'saurav586kumar@gmail.com',
  'rahuldhi638@gmail.com',
  'sumitk31207@gmail.com',
] as const;

const DEFAULT_RTDB_URL = 'https://gen-lang-client-0125433687-default-rtdb.firebaseio.com';

const rawConfig = appletFirebaseConfig as {
  apiKey: string;
  authDomain: string;
  databaseURL?: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
};

export const firebaseConfig = {
  apiKey: rawConfig.apiKey,
  authDomain: rawConfig.authDomain,
  databaseURL: rawConfig.databaseURL || DEFAULT_RTDB_URL,
  projectId: rawConfig.projectId,
  storageBucket: rawConfig.storageBucket,
  messagingSenderId: rawConfig.messagingSenderId,
  appId: rawConfig.appId,
};

export const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = rawConfig.firestoreDatabaseId;

/**
 * Use Firestore memory cache + forced long-polling instead of IndexedDB persistentLocalCache
 * and raw WebChannel streaming:
 * - Prevents WebKit/Safari/iframe "Database deleted by request of the user" crashes
 * - Eliminates "Could not reach Cloud Firestore backend. Backend didn't respond within 10 seconds"
 *   hangs in embedded iframes, mobile carriers, proxies, and quota-limited environments.
 */
function createResilientFirestore(): Firestore {
  const settings = {
    localCache: memoryLocalCache(),
    experimentalForceLongPolling: true,
  };
  try {
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
}

/**
 * Avoid Firebase Auth's default indexedDBLocalPersistence (firebaseLocalStorageDb),
 * which triggers WebKit "Database deleted by request of the user" errors in Safari/iPadOS
 * and embedded preview iframes. localStorage -> sessionStorage -> memory preserves logins reliably.
 */
function createResilientAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [
        browserLocalPersistence,
        browserSessionPersistence,
        inMemoryPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

function createResilientRtdb(): Database | null {
  try {
    return getDatabase(app, firebaseConfig.databaseURL);
  } catch {
    return null;
  }
}

export const db = createResilientFirestore();
export const rtdb = createResilientRtdb();
export const auth = createResilientAuth();
export const storageBucketName = firebaseConfig.storageBucket;
export const storage = getStorage(
  app,
  storageBucketName ? `gs://${storageBucketName.replace(/^gs:\/\//, '')}` : undefined
);
/**
 * Primary Firebase GoogleAuthProvider uses basic sign-in scopes ONLY (profile & email)
 * so login never triggers Google OAuth sensitive-scope verification warnings or 100-user caps.
 * Optional Google Sheets / Tasks sync uses `workspaceGoogleProvider` only when explicitly requested.
 */
export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/tasks',
] as const;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function createWorkspaceGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });
  return provider;
}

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const FIRESTORE_QUOTA_STORAGE_KEY = 'prepskm_fs_quota_cooldown_until';

export async function testConnection(): Promise<boolean> {
  try {
    const cooldownUntil = Number(
      typeof window !== 'undefined'
        ? window.sessionStorage.getItem(FIRESTORE_QUOTA_STORAGE_KEY) || '0'
        : '0'
    );
    if (cooldownUntil > Date.now()) {
      return true;
    }
  } catch {
    // ignore storage access errors
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    if (/quota\s+limit\s+exceeded|quota\s+exceeded|resource[-_ ]exhausted/i.test(msg)) {
      try {
        window.sessionStorage.setItem(
          FIRESTORE_QUOTA_STORAGE_KEY,
          String(Date.now() + 5 * 60 * 1000)
        );
      } catch {
        // ignore
      }
      console.info(
        '[Firestore] Daily free-tier quota reached; Realtime Database & local curriculum catalog remain active until quota resets.'
      );
      return true;
    }
    if (msg.includes('the client is offline')) {
      console.warn(
        '[Firestore] Backend temporarily unreachable (offline or quota-throttled); serving Realtime Database & local catalog.'
      );
      return false;
    }
    // Permission-denied on /test/connection confirms live server reachability
    return true;
  }
}

void testConnection();
