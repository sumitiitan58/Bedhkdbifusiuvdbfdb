import {
  getDatabase,
  goOffline,
  goOnline,
  push,
  ref,
  remove,
  serverTimestamp as rtdbServerTimestamp,
  set,
  type Database,
} from 'firebase/database';
import { app } from '../firebase/config';
import firebaseConfig from '../../firebase-applet-config.json';

let cachedDb: Database | null | undefined;

/**
 * Lazily resolves Firebase Realtime Database if a databaseURL is configured via
 * VITE_FIREBASE_DATABASE_URL or firebase-applet-config.json.
 * Returns null cleanly when RTDB is not provisioned so Firestore real-time chat continues smoothly.
 */
export function getOptionalRtdb(): Database | null {
  if (cachedDb !== undefined) return cachedDb;
  const envUrl = (import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined)?.trim();
  const cfgUrl = (firebaseConfig as { databaseURL?: string }).databaseURL?.trim();
  const databaseURL = envUrl || cfgUrl;
  if (!databaseURL) {
    cachedDb = null;
    return null;
  }
  try {
    cachedDb = getDatabase(app, databaseURL);
    return cachedDb;
  } catch {
    cachedDb = null;
    return null;
  }
}

/**
 * Connects RTDB only while a student is actively viewing a live group chat
 * and calls goOffline() immediately on unmount to keep concurrent connections minimal.
 */
export function mountRtdbGroupChatConnection(): () => void {
  const rtdb = getOptionalRtdb();
  if (!rtdb) return () => undefined;
  try {
    goOnline(rtdb);
  } catch {
    // ignore transient network errors
  }
  return () => {
    try {
      goOffline(rtdb);
    } catch {
      // ignore
    }
  };
}

/**
 * Mirrors live group chat membership & message payloads to RTDB `/group_chats/{groupId}/messages`
 * (500-char max) when RTDB is configured, matching `database.rules.json`.
 */
export async function syncRtdbGroupMembership(
  groupId: string,
  uid: string,
  role: 'owner' | 'moderator' | 'member'
): Promise<void> {
  const rtdb = getOptionalRtdb();
  if (!rtdb) return;
  try {
    await set(ref(rtdb, `group_members/${groupId}/${uid}`), role);
  } catch {
    // RTDB mirror is best-effort alongside Firestore primary stream
  }
}

export async function mirrorRtdbGroupMessage(params: {
  groupId: string;
  authorUid: string;
  authorUsername: string;
  text: string;
}): Promise<void> {
  const rtdb = getOptionalRtdb();
  if (!rtdb) return;
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) return;
  try {
    const messagesRef = ref(rtdb, `group_chats/${params.groupId}/messages`);
    await push(messagesRef, {
      authorUid: params.authorUid,
      authorUsername: params.authorUsername,
      text: cleanText,
      createdAt: rtdbServerTimestamp(),
    });
  } catch {
    // Firestore live stream remains authoritative if RTDB is unavailable
  }
}

export async function deleteRtdbGroupMessage(groupId: string, messageId: string): Promise<void> {
  const rtdb = getOptionalRtdb();
  if (!rtdb) return;
  try {
    await remove(ref(rtdb, `group_chats/${groupId}/messages/${messageId}`));
  } catch {
    // ignore
  }
}
