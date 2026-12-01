import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { compressImageToDataUrl } from '../utils/instantUpload';

export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
export const INVITE_CODE_REGEX = /^[A-Z0-9-]+$/;

export const COMMUNITY_CATEGORIES = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'Doubts',
  'Study Group',
  'Exam Strategy',
  'General',
] as const;

export type CommunityRoomCategory = (typeof COMMUNITY_CATEGORIES)[number];
export type RoomVisibility = 'public' | 'private';

export const QUICK_REACTION_EMOJIS = ['👍', '🔥', '❤️', '💡', '🎯', '😂', '👏', '🤯'] as const;

export interface PublicProfileRecord {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  cohortId: string;
  targetExam?: string;
  bio?: string;
  statusNote?: string;
  dailyFocusGoalHours?: number;
  isOnline?: boolean;
  lastSeenAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface UserJoinedRoomRecord {
  roomId: string;
  roomName: string;
  roomSlug: string;
  visibility: RoomVisibility;
  category?: string;
  role: 'owner' | 'moderator' | 'member';
  joinedAtMs: number;
}

export interface CommunityRoomRecord {
  id: string;
  name: string;
  slug: string;
  description?: string;
  category: CommunityRoomCategory;
  visibility: RoomVisibility;
  inviteCode: string;
  createdByUid: string;
  createdByUsername: string;
  memberCount: number;
  messageCount: number;
  lastMessagePreview?: string;
  lastMessageAtMs?: number;
  isDirectMessage?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoomMemberRecord {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  role: 'owner' | 'moderator' | 'member';
  joinedViaCode?: string;
  joinedAtMs: number;
  lastActiveAtMs?: number;
}

export interface CommunityMessageRecord {
  id: string;
  roomId: string;
  roomVisibility: RoomVisibility;
  authorUid: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL?: string;
  authorExamTag?: string;
  text: string;
  imageUrl?: string;
  replyToId?: string;
  replyToUsername?: string;
  replyToSnippet?: string;
  reactions: Record<string, string[]>;
  isPinned?: boolean;
  edited?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoomInviteRecord {
  id: string;
  roomId: string;
  roomName: string;
  roomVisibility: RoomVisibility;
  inviteCode: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  toUid: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

function tsToMs(val: unknown): number {
  if (!val) return Date.now();
  if (typeof val === 'number') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
}

export function isValidUsernameFormat(raw: string): boolean {
  return USERNAME_REGEX.test(raw);
}

export function suggestUsernames(displayName: string, email?: string): string[] {
  const base = normalizeUsername(
    displayName || (email ? email.split('@')[0] : 'aspirant')
  );
  const root = base.length >= 3 ? base.slice(0, 16) : `prep_${base || 'user'}`;
  const suffix1 = String(Math.floor(10 + Math.random() * 89));
  const suffix2 = String(Math.floor(100 + Math.random() * 899));
  const candidates = [
    root,
    `${root}_${suffix1}`,
    `${root}_jee`,
    `${root}_${suffix2}`,
  ]
    .map((c) => c.slice(0, 24))
    .filter((c) => USERNAME_REGEX.test(c));
  return Array.from(new Set(candidates));
}

function makeRoomSlug(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return `#${slug || 'study-room'}`;
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i += 1) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PREPS-${part}`;
}

export function isRecentlyOnline(lastSeenAtMs?: number, isOnline?: boolean): boolean {
  if (!lastSeenAtMs) return Boolean(isOnline);
  return Date.now() - lastSeenAtMs < 3 * 60 * 1000;
}

// ==========================================
// 1. UNIQUE USERNAME & PUBLIC PROFILE
// ==========================================

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string
): Promise<{ normalized: string; valid: boolean; available: boolean; reason?: string }> {
  const normalized = normalizeUsername(rawUsername);
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      normalized,
      valid: false,
      available: false,
      reason: 'Use 3–24 lowercase letters, numbers, or underscores.',
    };
  }
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    if (!snap.exists()) {
      return { normalized, valid: true, available: true };
    }
    const existingUid = String((snap.data() as { uid?: string }).uid ?? '');
    if (currentUid && existingUid === currentUid) {
      return { normalized, valid: true, available: true };
    }
    return {
      normalized,
      valid: true,
      available: false,
      reason: `@${normalized} is already taken. Try another unique handle.`,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${normalized}`);
  }
}

export async function claimOrUpdateUsername(params: {
  uid: string;
  username: string;
  displayName: string;
  photoURL?: string;
  cohortId: string;
  targetExam?: string;
  bio?: string;
  statusNote?: string;
  dailyFocusGoalHours?: number;
}): Promise<PublicProfileRecord> {
  const normalized = normalizeUsername(params.username);
  if (!USERNAME_REGEX.test(normalized)) {
    throw new Error('Username must be 3–24 characters using only lowercase letters, numbers, or underscores.');
  }

  const profileRef = doc(db, 'publicProfiles', params.uid);
  const newClaimRef = doc(db, 'usernames', normalized);

  try {
    await runTransaction(db, async (tx) => {
      const [claimSnap, profileSnap] = await Promise.all([
        tx.get(newClaimRef),
        tx.get(profileRef),
      ]);

      if (claimSnap.exists()) {
        const ownerUid = String((claimSnap.data() as { uid?: string }).uid ?? '');
        if (ownerUid !== params.uid) {
          throw new Error(`@${normalized} is already taken by another student.`);
        }
      }

      const oldUsername = profileSnap.exists()
        ? String((profileSnap.data() as { username?: string }).username ?? '')
        : '';

      if (oldUsername && oldUsername !== normalized) {
        const oldClaimRef = doc(db, 'usernames', oldUsername);
        const oldSnap = await tx.get(oldClaimRef);
        if (oldSnap.exists() && (oldSnap.data() as { uid?: string }).uid === params.uid) {
          tx.delete(oldClaimRef);
        }
      }

      if (!claimSnap.exists()) {
        tx.set(newClaimRef, {
          username: normalized,
          uid: params.uid,
          createdAt: serverTimestamp(),
        });
      }

      const cleanDisplayName = (params.displayName || normalized).trim().slice(0, 120) || normalized;
      const cleanCohort = (params.cohortId || 'class-12-jee').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'class-12-jee';
      const optionalFields: Record<string, unknown> = {
        ...(params.photoURL ? { photoURL: params.photoURL.slice(0, 290000) } : {}),
        ...(params.targetExam ? { targetExam: params.targetExam.trim().slice(0, 80) } : {}),
        ...(params.bio ? { bio: params.bio.trim().slice(0, 240) } : {}),
        ...(params.statusNote ? { statusNote: params.statusNote.trim().slice(0, 160) } : {}),
        ...(typeof params.dailyFocusGoalHours === 'number'
          ? { dailyFocusGoalHours: Math.max(1, Math.min(18, Math.round(params.dailyFocusGoalHours))) }
          : {}),
      };

      if (profileSnap.exists()) {
        tx.update(profileRef, {
          username: normalized,
          displayName: cleanDisplayName,
          cohortId: cleanCohort,
          ...optionalFields,
          isOnline: true,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(profileRef, {
          uid: params.uid,
          username: normalized,
          displayName: cleanDisplayName,
          cohortId: cleanCohort,
          ...optionalFields,
          isOnline: true,
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    const freshSnap = await getDoc(profileRef);
    return mapPublicProfile(freshSnap.data() as Record<string, unknown>, params.uid);
  } catch (err) {
    if (err instanceof Error && err.message.includes('already taken')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${params.uid}`);
  }
}

export async function updatePublicProfileDetails(
  uid: string,
  patch: {
    displayName?: string;
    targetExam?: string;
    bio?: string;
    statusNote?: string;
    dailyFocusGoalHours?: number;
    isOnline?: boolean;
  }
): Promise<void> {
  const refDoc = doc(db, 'publicProfiles', uid);
  const payload: Record<string, unknown> = {
    ...(patch.displayName !== undefined ? { displayName: patch.displayName.trim().slice(0, 120) || 'Student' } : {}),
    ...(patch.targetExam !== undefined ? { targetExam: patch.targetExam.trim().slice(0, 80) } : {}),
    ...(patch.bio !== undefined ? { bio: patch.bio.trim().slice(0, 240) } : {}),
    ...(patch.statusNote !== undefined ? { statusNote: patch.statusNote.trim().slice(0, 160) } : {}),
    ...(patch.dailyFocusGoalHours !== undefined
      ? { dailyFocusGoalHours: Math.max(1, Math.min(18, Math.round(patch.dailyFocusGoalHours))) }
      : {}),
    ...(patch.isOnline !== undefined ? { isOnline: patch.isOnline } : {}),
    lastSeenAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(refDoc, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function lookupUserByUsername(rawUsername: string): Promise<PublicProfileRecord | null> {
  const normalized = normalizeUsername(rawUsername);
  if (!USERNAME_REGEX.test(normalized)) return null;
  try {
    const claimSnap = await getDoc(doc(db, 'usernames', normalized));
    if (!claimSnap.exists()) return null;
    const uid = String((claimSnap.data() as { uid?: string }).uid ?? '');
    if (!uid) return null;
    const profSnap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!profSnap.exists()) return null;
    return mapPublicProfile(profSnap.data() as Record<string, unknown>, uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${normalized}`);
  }
}

function mapPublicProfile(d: Record<string, unknown>, id: string): PublicProfileRecord {
  return {
    uid: String(d.uid ?? id),
    username: String(d.username ?? ''),
    displayName: String(d.displayName ?? 'Student'),
    photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
    cohortId: String(d.cohortId ?? 'class-12-jee'),
    targetExam: typeof d.targetExam === 'string' ? d.targetExam : undefined,
    bio: typeof d.bio === 'string' ? d.bio : undefined,
    statusNote: typeof d.statusNote === 'string' ? d.statusNote : undefined,
    dailyFocusGoalHours: typeof d.dailyFocusGoalHours === 'number' ? d.dailyFocusGoalHours : undefined,
    isOnline: Boolean(d.isOnline),
    lastSeenAtMs: d.lastSeenAt ? tsToMs(d.lastSeenAt) : undefined,
    createdAtMs: d.createdAt ? tsToMs(d.createdAt) : undefined,
    updatedAtMs: d.updatedAt ? tsToMs(d.updatedAt) : undefined,
  };
}

export function subscribePublicProfile(
  uid: string,
  onData: (profile: PublicProfileRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'publicProfiles', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapPublicProfile(snap.data() as Record<string, unknown>, snap.id));
    },
    (err) => {
      console.warn('publicProfile snapshot error:', err.message);
      onData(null);
    }
  );
}

export function subscribePublicDirectory(
  onData: (peers: PublicProfileRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'publicProfiles'), where('username', '>=', ''));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapPublicProfile(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => (b.lastSeenAtMs ?? 0) - (a.lastSeenAtMs ?? 0));
      onData(rows);
    },
    (err) => {
      console.warn('publicProfiles directory snapshot error:', err.message);
      onData([]);
    }
  );
}

// ==========================================
// 2. LIVE ROOMS (PUBLIC + PRIVATE + STARTER)
// ==========================================

function mapRoom(d: Record<string, unknown>, id: string): CommunityRoomRecord {
  return {
    id: String(d.id ?? id),
    name: String(d.name ?? 'Study Room'),
    slug: String(d.slug ?? '#study-room'),
    description: typeof d.description === 'string' ? d.description : undefined,
    category: (d.category as CommunityRoomCategory) ?? 'General',
    visibility: d.visibility === 'private' ? 'private' : 'public',
    inviteCode: String(d.inviteCode ?? ''),
    createdByUid: String(d.createdByUid ?? ''),
    createdByUsername: String(d.createdByUsername ?? ''),
    memberCount: typeof d.memberCount === 'number' ? d.memberCount : 1,
    messageCount: typeof d.messageCount === 'number' ? d.messageCount : 0,
    lastMessagePreview: typeof d.lastMessagePreview === 'string' ? d.lastMessagePreview : undefined,
    lastMessageAtMs: d.lastMessageAt ? tsToMs(d.lastMessageAt) : undefined,
    isDirectMessage: Boolean(d.isDirectMessage),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export function subscribePublicRooms(
  onData: (rooms: CommunityRoomRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'communityRooms'), where('visibility', '==', 'public'));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => mapRoom(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => (b.lastMessageAtMs ?? b.createdAtMs) - (a.lastMessageAtMs ?? a.createdAtMs));
      onData(rows);
    },
    (err) => {
      console.warn('public rooms snapshot error:', err.message);
      onData([]);
    }
  );
}

export function subscribeUserJoinedRooms(
  uid: string,
  onData: (rooms: UserJoinedRoomRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users', uid, 'joinedRooms'),
    (snap) => {
      const rows: UserJoinedRoomRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            roomId: String(data.roomId ?? d.id),
            roomName: String(data.roomName ?? 'Study Room'),
            roomSlug: String(data.roomSlug ?? '#room'),
            visibility: (data.visibility === 'private' ? 'private' : 'public') as RoomVisibility,
            category: typeof data.category === 'string' ? data.category : undefined,
            role: (data.role as 'owner' | 'moderator' | 'member') ?? 'member',
            joinedAtMs: tsToMs(data.joinedAt),
          };
        })
        .sort((a, b) => b.joinedAtMs - a.joinedAtMs);
      onData(rows);
    },
    (err) => {
      console.warn('joinedRooms snapshot error:', err.message);
      onData([]);
    }
  );
}

export function subscribeRoomById(
  roomId: string,
  onData: (room: CommunityRoomRecord | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'communityRooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapRoom(snap.data() as Record<string, unknown>, snap.id));
    },
    (err) => {
      console.warn(`room ${roomId} snapshot error:`, err.message);
      onData(null);
    }
  );
}

export function subscribeRoomMembers(
  roomId: string,
  onData: (members: RoomMemberRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'communityRooms', roomId, 'members'),
    (snap) => {
      const rows: RoomMemberRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            uid: String(data.uid ?? d.id),
            username: String(data.username ?? ''),
            displayName: String(data.displayName ?? 'Student'),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
            role: (data.role as 'owner' | 'moderator' | 'member') ?? 'member',
            joinedViaCode: typeof data.joinedViaCode === 'string' ? data.joinedViaCode : undefined,
            joinedAtMs: tsToMs(data.joinedAt),
            lastActiveAtMs: data.lastActiveAt ? tsToMs(data.lastActiveAt) : undefined,
          };
        })
        .sort((a, b) => {
          if (a.role === 'owner' && b.role !== 'owner') return -1;
          if (b.role === 'owner' && a.role !== 'owner') return 1;
          return a.joinedAtMs - b.joinedAtMs;
        });
      onData(rows);
    },
    (err) => {
      console.warn(`members ${roomId} snapshot error:`, err.message);
      onData([]);
    }
  );
}

export async function ensureStarterPublicRooms(creator: PublicProfileRecord): Promise<void> {
  const starters: Array<{
    id: string;
    name: string;
    slug: string;
    description: string;
    category: CommunityRoomCategory;
    inviteCode: string;
  }> = [
    {
      id: 'official_physics_doubts',
      name: 'Physics Doubts & Mechanics',
      slug: '#physics-doubts',
      description: 'Post JEE/NEET Physics questions, FBD sketches, and KaTeX derivations.',
      category: 'Physics',
      inviteCode: 'PREPS-PHY01',
    },
    {
      id: 'official_chemistry_doubts',
      name: 'Organic & Physical Chemistry',
      slug: '#chemistry-doubts',
      description: 'Mechanisms, named reactions, thermodynamics, and NCERT line-by-line doubts.',
      category: 'Chemistry',
      inviteCode: 'PREPS-CHM01',
    },
    {
      id: 'official_maths_bio_hub',
      name: 'Maths & NEET Biology Hub',
      slug: '#maths-bio-hub',
      description: 'Calculus, Coordinate Geometry, Genetics, and NCERT Biology active recall.',
      category: 'Doubts',
      inviteCode: 'PREPS-MB001',
    },
    {
      id: 'official_general_lounge',
      name: 'All-India Aspirant Lounge',
      slug: '#aspirant-lounge',
      description: 'Daily study targets, accountability check-ins, mock scores, and study groups.',
      category: 'General',
      inviteCode: 'PREPS-ALL01',
    },
  ];

  for (const room of starters) {
    const roomRef = doc(db, 'communityRooms', room.id);
    const snap = await getDoc(roomRef).catch(() => null);
    if (snap && snap.exists()) continue;

    try {
      const batch = writeBatch(db);
      batch.set(roomRef, {
        id: room.id,
        name: room.name,
        slug: room.slug,
        description: room.description,
        category: room.category,
        visibility: 'public',
        inviteCode: room.inviteCode,
        createdByUid: creator.uid,
        createdByUsername: creator.username,
        memberCount: 1,
        messageCount: 0,
        lastMessagePreview: 'Room live — say hello or drop a doubt!',
        lastMessageAt: serverTimestamp(),
        isDirectMessage: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'communityRooms', room.id, 'members', creator.uid), {
        uid: creator.uid,
        username: creator.username,
        displayName: creator.displayName,
        ...(creator.photoURL ? { photoURL: creator.photoURL.slice(0, 290000) } : {}),
        role: 'owner',
        joinedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      batch.set(doc(db, 'roomInviteCodes', room.inviteCode), {
        code: room.inviteCode,
        roomId: room.id,
        roomName: room.name,
        visibility: 'public',
        createdByUid: creator.uid,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', creator.uid, 'joinedRooms', room.id), {
        roomId: room.id,
        roomName: room.name,
        roomSlug: room.slug,
        visibility: 'public',
        category: room.category,
        role: 'owner',
        joinedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch {
      // Another user may have initialized concurrently
    }
  }
}

export async function createCommunityRoom(params: {
  creator: PublicProfileRecord;
  name: string;
  description?: string;
  category: CommunityRoomCategory;
  visibility: RoomVisibility;
  customRoomId?: string;
  isDirectMessage?: boolean;
}): Promise<CommunityRoomRecord> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Room name must be at least 2 characters.');
  }
  const roomId = params.customRoomId || makeSafeId('room');
  const slug = makeRoomSlug(cleanName);
  const inviteCode = generateInviteCode();
  const cleanDescription = (params.description ?? '').trim().slice(0, 240);

  const batch = writeBatch(db);
  batch.set(doc(db, 'communityRooms', roomId), {
    id: roomId,
    name: cleanName,
    slug,
    ...(cleanDescription ? { description: cleanDescription } : {}),
    category: params.category,
    visibility: params.visibility,
    inviteCode,
    createdByUid: params.creator.uid,
    createdByUsername: params.creator.username,
    memberCount: 1,
    messageCount: 0,
    lastMessagePreview: 'Room created — invite peers & start chatting!',
    lastMessageAt: serverTimestamp(),
    isDirectMessage: Boolean(params.isDirectMessage),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'communityRooms', roomId, 'members', params.creator.uid), {
    uid: params.creator.uid,
    username: params.creator.username,
    displayName: params.creator.displayName,
    ...(params.creator.photoURL ? { photoURL: params.creator.photoURL.slice(0, 290000) } : {}),
    role: 'owner',
    joinedAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
  });
  batch.set(doc(db, 'roomInviteCodes', inviteCode), {
    code: inviteCode,
    roomId,
    roomName: cleanName,
    visibility: params.visibility,
    createdByUid: params.creator.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', params.creator.uid, 'joinedRooms', roomId), {
    roomId,
    roomName: cleanName,
    roomSlug: slug,
    visibility: params.visibility,
    category: params.category,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id: roomId,
      name: cleanName,
      slug,
      description: cleanDescription || undefined,
      category: params.category,
      visibility: params.visibility,
      inviteCode,
      createdByUid: params.creator.uid,
      createdByUsername: params.creator.username,
      memberCount: 1,
      messageCount: 0,
      lastMessagePreview: 'Room created — invite peers & start chatting!',
      isDirectMessage: Boolean(params.isDirectMessage),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityRooms/${roomId}`);
  }
}

export async function joinCommunityRoom(params: {
  room: Pick<CommunityRoomRecord, 'id' | 'name' | 'slug' | 'visibility' | 'category'>;
  profile: PublicProfileRecord;
  viaCode?: string;
}): Promise<void> {
  const memberRef = doc(db, 'communityRooms', params.room.id, 'members', params.profile.uid);
  const existingMember = await getDoc(memberRef).catch(() => null);

  const batch = writeBatch(db);
  if (!existingMember?.exists()) {
    batch.set(memberRef, {
      uid: params.profile.uid,
      username: params.profile.username,
      displayName: params.profile.displayName,
      ...(params.profile.photoURL ? { photoURL: params.profile.photoURL.slice(0, 290000) } : {}),
      role: 'member',
      ...(params.viaCode ? { joinedViaCode: params.viaCode.trim().toUpperCase().slice(0, 20) } : {}),
      joinedAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityRooms', params.room.id), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'users', params.profile.uid, 'joinedRooms', params.room.id), {
    roomId: params.room.id,
    roomName: params.room.name.slice(0, 60),
    roomSlug: params.room.slug.slice(0, 64),
    visibility: params.room.visibility,
    category: params.room.category,
    role: existingMember?.exists()
      ? ((existingMember.data() as { role?: 'owner' | 'moderator' | 'member' }).role ?? 'member')
      : 'member',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communityRooms/${params.room.id}/members/${params.profile.uid}`);
  }
}

export async function joinRoomByInviteCode(
  rawCode: string,
  profile: PublicProfileRecord
): Promise<{ roomId: string; roomName: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!INVITE_CODE_REGEX.test(code)) {
    throw new Error('Invalid invite code format. Example: PREPS-7K4M2B');
  }

  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'roomInviteCodes', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `roomInviteCodes/${code}`);
  }

  if (!codeSnap.exists()) {
    throw new Error(`No room found with invite code "${code}". Check the code and try again.`);
  }

  const codeData = codeSnap.data() as {
    roomId: string;
    roomName: string;
    visibility: RoomVisibility;
  };

  await joinCommunityRoom({
    room: {
      id: codeData.roomId,
      name: codeData.roomName,
      slug: makeRoomSlug(codeData.roomName),
      visibility: codeData.visibility,
      category: 'Study Group',
    },
    profile,
    viaCode: code,
  });

  return { roomId: codeData.roomId, roomName: codeData.roomName };
}

export async function leaveCommunityRoom(roomId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'communityRooms', roomId, 'members', uid));
  batch.delete(doc(db, 'users', uid, 'joinedRooms', roomId));
  batch.update(doc(db, 'communityRooms', roomId), {
    memberCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityRooms/${roomId}/members/${uid}`);
  }
}

export async function deleteCommunityRoom(room: CommunityRoomRecord, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'joinedRooms', room.id));
    if (room.inviteCode) {
      await deleteDoc(doc(db, 'roomInviteCodes', room.inviteCode)).catch(() => undefined);
    }
    await deleteDoc(doc(db, 'communityRooms', room.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityRooms/${room.id}`);
  }
}

// ==========================================
// 3. DIRECT @USERNAME INVITES & 1:1 PEER ROOMS
// ==========================================

export async function sendRoomInviteByUsername(params: {
  room: CommunityRoomRecord;
  fromProfile: PublicProfileRecord;
  targetUsername: string;
}): Promise<PublicProfileRecord> {
  const target = await lookupUserByUsername(params.targetUsername);
  if (!target) {
    throw new Error(`No student found with username @${normalizeUsername(params.targetUsername)}.`);
  }
  if (target.uid === params.fromProfile.uid) {
    throw new Error('You are already in this room.');
  }

  const inviteId = `${params.room.id}_${target.uid}`;
  try {
    await setDoc(doc(db, 'roomInvites', inviteId), {
      id: inviteId,
      roomId: params.room.id,
      roomName: params.room.name.slice(0, 60),
      roomVisibility: params.room.visibility,
      inviteCode: params.room.inviteCode,
      fromUid: params.fromProfile.uid,
      fromUsername: params.fromProfile.username,
      fromDisplayName: params.fromProfile.displayName.slice(0, 120),
      toUid: target.uid,
      toUsername: target.username,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return target;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `roomInvites/${inviteId}`);
  }
}

export async function startDirectRoomWithPeer(params: {
  fromProfile: PublicProfileRecord;
  peer: PublicProfileRecord;
}): Promise<CommunityRoomRecord> {
  const sortedUids = [params.fromProfile.uid, params.peer.uid].sort();
  const dmId = `dm_${sortedUids[0].slice(0, 20)}_${sortedUids[1].slice(0, 20)}`.replace(/[^a-zA-Z0-9_-]/g, '');

  const existingJoined = await getDoc(doc(db, 'users', params.fromProfile.uid, 'joinedRooms', dmId)).catch(() => null);
  if (existingJoined?.exists()) {
    const existingRoom = await getDoc(doc(db, 'communityRooms', dmId)).catch(() => null);
    if (existingRoom?.exists()) {
      return mapRoom(existingRoom.data() as Record<string, unknown>, dmId);
    }
  }

  const room = await createCommunityRoom({
    creator: params.fromProfile,
    name: `@${params.fromProfile.username} & @${params.peer.username}`,
    description: `Private 1:1 study room between @${params.fromProfile.username} and @${params.peer.username}.`,
    category: 'Study Group',
    visibility: 'private',
    customRoomId: dmId,
    isDirectMessage: true,
  });

  await sendRoomInviteByUsername({
    room,
    fromProfile: params.fromProfile,
    targetUsername: params.peer.username,
  });

  return room;
}

export function subscribeIncomingInvites(
  uid: string,
  onData: (invites: RoomInviteRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'roomInvites'), where('toUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: RoomInviteRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id ?? d.id),
            roomId: String(data.roomId ?? ''),
            roomName: String(data.roomName ?? 'Study Room'),
            roomVisibility: (data.roomVisibility === 'private' ? 'private' : 'public') as RoomVisibility,
            inviteCode: String(data.inviteCode ?? ''),
            fromUid: String(data.fromUid ?? ''),
            fromUsername: String(data.fromUsername ?? ''),
            fromDisplayName: String(data.fromDisplayName ?? 'Student'),
            toUid: String(data.toUid ?? ''),
            toUsername: String(data.toUsername ?? ''),
            status: (data.status as 'pending' | 'accepted' | 'declined') ?? 'pending',
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .filter((i) => i.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(rows);
    },
    (err) => {
      console.warn('roomInvites snapshot error:', err.message);
      onData([]);
    }
  );
}

export async function respondToRoomInvite(params: {
  invite: RoomInviteRecord;
  profile: PublicProfileRecord;
  accept: boolean;
}): Promise<string | null> {
  if (params.accept) {
    await joinCommunityRoom({
      room: {
        id: params.invite.roomId,
        name: params.invite.roomName,
        slug: makeRoomSlug(params.invite.roomName),
        visibility: params.invite.roomVisibility,
        category: 'Study Group',
      },
      profile: params.profile,
      viaCode: params.invite.inviteCode,
    });
  }

  try {
    await updateDoc(doc(db, 'roomInvites', params.invite.id), {
      status: params.accept ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
    });
    return params.accept ? params.invite.roomId : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `roomInvites/${params.invite.id}`);
  }
}

// ==========================================
// 4. REAL-TIME MESSAGES, IMAGES & REACTIONS
// ==========================================

export function subscribeRoomMessages(
  roomId: string,
  roomVisibility: RoomVisibility,
  isMember: boolean,
  onData: (messages: CommunityMessageRecord[]) => void
): Unsubscribe {
  const baseCol = collection(db, 'communityRooms', roomId, 'messages');
  const q =
    roomVisibility === 'public' && !isMember
      ? query(baseCol, where('roomVisibility', '==', 'public'))
      : baseCol;

  return onSnapshot(
    q,
    (snap) => {
      const rows: CommunityMessageRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id ?? d.id),
            roomId: String(data.roomId ?? roomId),
            roomVisibility: (data.roomVisibility === 'private' ? 'private' : 'public') as RoomVisibility,
            authorUid: String(data.authorUid ?? ''),
            authorUsername: String(data.authorUsername ?? 'student'),
            authorDisplayName: String(data.authorDisplayName ?? 'Student'),
            authorPhotoURL: typeof data.authorPhotoURL === 'string' ? data.authorPhotoURL : undefined,
            authorExamTag: typeof data.authorExamTag === 'string' ? data.authorExamTag : undefined,
            text: String(data.text ?? ''),
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
            replyToId: typeof data.replyToId === 'string' ? data.replyToId : undefined,
            replyToUsername: typeof data.replyToUsername === 'string' ? data.replyToUsername : undefined,
            replyToSnippet: typeof data.replyToSnippet === 'string' ? data.replyToSnippet : undefined,
            reactions: (data.reactions as Record<string, string[]>) ?? {},
            isPinned: Boolean(data.isPinned),
            edited: Boolean(data.edited),
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(rows);
    },
    (err) => {
      console.warn(`messages ${roomId} snapshot error:`, err.message);
      onData([]);
    }
  );
}

export async function compressCommunityChatImage(file: File): Promise<string> {
  const result = await compressImageToDataUrl(file, 960, 235000);
  return result.dataUrl;
}

export async function sendCommunityMessage(params: {
  room: CommunityRoomRecord;
  profile: PublicProfileRecord;
  text: string;
  imageDataUrl?: string | null;
  replyTo?: CommunityMessageRecord | null;
  examTag?: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 2000);
  const cleanImg = params.imageDataUrl ? params.imageDataUrl.slice(0, 275000) : '';
  if (!cleanText && !cleanImg) return;

  const messageId = makeSafeId('msg');
  const preview = cleanText
    ? `@${params.profile.username}: ${cleanText}`.slice(0, 155)
    : `@${params.profile.username} shared an image`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'communityRooms', params.room.id, 'messages', messageId), {
    id: messageId,
    roomId: params.room.id,
    roomVisibility: params.room.visibility,
    authorUid: params.profile.uid,
    authorUsername: params.profile.username,
    authorDisplayName: params.profile.displayName.slice(0, 120),
    ...(params.profile.photoURL ? { authorPhotoURL: params.profile.photoURL.slice(0, 290000) } : {}),
    ...(params.examTag ? { authorExamTag: params.examTag.slice(0, 40) } : {}),
    text: cleanText,
    ...(cleanImg ? { imageUrl: cleanImg } : {}),
    ...(params.replyTo
      ? {
          replyToId: params.replyTo.id,
          replyToUsername: params.replyTo.authorUsername.slice(0, 30),
          replyToSnippet: (params.replyTo.text || '📷 Shared image').slice(0, 150),
        }
      : {}),
    reactions: {},
    isPinned: false,
    edited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'communityRooms', params.room.id), {
    messageCount: increment(1),
    lastMessagePreview: preview,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `communityRooms/${params.room.id}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(params: {
  roomId: string;
  message: CommunityMessageRecord;
  emoji: string;
  uid: string;
}): Promise<void> {
  const nextReactions: Record<string, string[]> = {};
  for (const [k, list] of Object.entries(params.message.reactions ?? {})) {
    if (Array.isArray(list) && list.length > 0) {
      nextReactions[k] = list.slice(0, 60);
    }
  }

  const currentList = nextReactions[params.emoji] ?? [];
  if (currentList.includes(params.uid)) {
    const filtered = currentList.filter((id) => id !== params.uid);
    if (filtered.length > 0) {
      nextReactions[params.emoji] = filtered;
    } else {
      delete nextReactions[params.emoji];
    }
  } else {
    if (Object.keys(nextReactions).length >= 12 && !nextReactions[params.emoji]) {
      return;
    }
    nextReactions[params.emoji] = [...currentList, params.uid].slice(0, 60);
  }

  try {
    await updateDoc(doc(db, 'communityRooms', params.roomId, 'messages', params.message.id), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityRooms/${params.roomId}/messages/${params.message.id}`);
  }
}

export async function editCommunityMessage(
  roomId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = newText.trim().slice(0, 2000);
  if (!cleanText) return;
  try {
    await updateDoc(doc(db, 'communityRooms', roomId, 'messages', messageId), {
      text: cleanText,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityRooms/${roomId}/messages/${messageId}`);
  }
}

export async function togglePinCommunityMessage(
  roomId: string,
  messageId: string,
  isPinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'communityRooms', roomId, 'messages', messageId), {
      isPinned: !isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityRooms/${roomId}/messages/${messageId}`);
  }
}

export async function deleteCommunityMessage(roomId: string, messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityRooms', roomId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityRooms/${roomId}/messages/${messageId}`);
  }
}
