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
import { mirrorRtdbGroupMessage, syncRtdbGroupMembership } from './rtdbGroupChatService';

export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
export const INVITE_CODE_REGEX = /^[A-Z0-9-]+$/;
export const MAX_GROUP_MESSAGE_CHARS = 500;
export const GROUP_MESSAGE_COOLDOWN_MS = 2000;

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
  groupImageUrl?: string;
  category: CommunityRoomCategory;
  visibility: RoomVisibility;
  requireApproval?: boolean;
  frozen?: boolean;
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

export interface FollowRequestRecord {
  id: string;
  fromUid: string;
  fromUsername: string;
  fromDisplayName: string;
  toUid: string;
  toUsername: string;
  toDisplayName: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FollowRecord {
  id: string;
  followerUid: string;
  followerUsername: string;
  targetUid: string;
  targetUsername: string;
  createdAtMs: number;
}

export interface GroupJoinRequestRecord {
  uid: string;
  roomId: string;
  username: string;
  displayName: string;
  photoURL?: string;
  inviteCode?: string;
  status: 'pending' | 'approved' | 'declined';
  createdAtMs: number;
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
    groupImageUrl: typeof d.groupImageUrl === 'string' ? d.groupImageUrl : undefined,
    category: (d.category as CommunityRoomCategory) ?? 'General',
    visibility: d.visibility === 'private' ? 'private' : 'public',
    requireApproval: Boolean(d.requireApproval),
    frozen: Boolean(d.frozen),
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
  requireApproval?: boolean;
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
  const requireApproval = params.visibility === 'private' && Boolean(params.requireApproval);

  const batch = writeBatch(db);
  batch.set(doc(db, 'communityRooms', roomId), {
    id: roomId,
    name: cleanName,
    slug,
    ...(cleanDescription ? { description: cleanDescription } : {}),
    category: params.category,
    visibility: params.visibility,
    requireApproval,
    frozen: false,
    inviteCode,
    createdByUid: params.creator.uid,
    createdByUsername: params.creator.username,
    memberCount: 1,
    messageCount: 0,
    lastMessagePreview: 'Room created — invite peers & start chatting!',
    lastMessageAt: serverTimestamp(),
    isDirectMessage: false,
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
    requireApproval,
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
    void syncRtdbGroupMembership(roomId, params.creator.uid, 'owner');
    return {
      id: roomId,
      name: cleanName,
      slug,
      description: cleanDescription || undefined,
      category: params.category,
      visibility: params.visibility,
      requireApproval,
      frozen: false,
      inviteCode,
      createdByUid: params.creator.uid,
      createdByUsername: params.creator.username,
      memberCount: 1,
      messageCount: 0,
      lastMessagePreview: 'Room created — invite peers & start chatting!',
      isDirectMessage: false,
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
    void syncRtdbGroupMembership(params.room.id, params.profile.uid, 'member');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communityRooms/${params.room.id}/members/${params.profile.uid}`);
  }
}

export async function joinRoomByInviteCode(
  rawCode: string,
  profile: PublicProfileRecord
): Promise<{ roomId: string; roomName: string; pendingApproval?: boolean }> {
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
    requireApproval?: boolean;
  };

  if (codeData.visibility === 'private' && codeData.requireApproval) {
    const memberSnap = await getDoc(
      doc(db, 'communityRooms', codeData.roomId, 'members', profile.uid)
    ).catch(() => null);
    if (!memberSnap?.exists()) {
      try {
        await setDoc(doc(db, 'communityRooms', codeData.roomId, 'joinRequests', profile.uid), {
          uid: profile.uid,
          roomId: codeData.roomId,
          username: profile.username,
          displayName: profile.displayName.slice(0, 120),
          ...(profile.photoURL ? { photoURL: profile.photoURL.slice(0, 290000) } : {}),
          inviteCode: code,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `communityRooms/${codeData.roomId}/joinRequests/${profile.uid}`
        );
      }
      return { roomId: codeData.roomId, roomName: codeData.roomName, pendingApproval: true };
    }
  }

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

  return { roomId: codeData.roomId, roomName: codeData.roomName, pendingApproval: false };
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
// 2b. GROUP ADMIN CONTROLS (<60KB WEBP, ROTATE CODE, APPROVAL QUEUE, KICK)
// ==========================================

export async function compressGroupAvatarWebp(file: File): Promise<string> {
  const MAX_BYTES = 58 * 1024;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read group image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const tryEncode = (mime: string, quality: number): string => {
          try {
            return canvas.toDataURL(mime, quality);
          } catch {
            return '';
          }
        };

        let out = '';
        for (const mime of ['image/webp', 'image/jpeg']) {
          for (const q of [0.82, 0.7, 0.56, 0.44, 0.34]) {
            const candidate = tryEncode(mime, q);
            if (!candidate || (mime === 'image/webp' && !candidate.startsWith('data:image/webp'))) {
              break;
            }
            out = candidate;
            const approxBytes = Math.ceil(((candidate.length - candidate.indexOf(',') - 1) * 3) / 4);
            if (approxBytes <= MAX_BYTES) {
              resolve(candidate);
              return;
            }
          }
        }
        if (out) {
          resolve(out.slice(0, 82000));
          return;
        }
        reject(new Error('Could not compress group avatar under 60KB.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function updateGroupDetails(
  roomId: string,
  patch: { name?: string; description?: string; groupImageUrl?: string }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    const cleanName = patch.name.trim().slice(0, 60);
    if (cleanName.length >= 2) {
      payload.name = cleanName;
      payload.slug = makeRoomSlug(cleanName);
    }
  }
  if (patch.description !== undefined) {
    payload.description = patch.description.trim().slice(0, 240);
  }
  if (patch.groupImageUrl !== undefined) {
    payload.groupImageUrl = patch.groupImageUrl.slice(0, 85000);
  }
  try {
    await updateDoc(doc(db, 'communityRooms', roomId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityRooms/${roomId}`);
  }
}

export async function removeGroupMember(roomId: string, memberUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'communityRooms', roomId, 'members', memberUid));
  batch.update(doc(db, 'communityRooms', roomId), {
    memberCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityRooms/${roomId}/members/${memberUid}`);
  }
}

export async function regenerateGroupInviteCode(room: CommunityRoomRecord): Promise<string> {
  const nextCode = generateInviteCode();
  const batch = writeBatch(db);
  if (room.inviteCode) {
    batch.delete(doc(db, 'roomInviteCodes', room.inviteCode));
  }
  batch.set(doc(db, 'roomInviteCodes', nextCode), {
    code: nextCode,
    roomId: room.id,
    roomName: room.name.slice(0, 60),
    visibility: room.visibility,
    requireApproval: Boolean(room.requireApproval),
    createdByUid: room.createdByUid,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'communityRooms', room.id), {
    inviteCode: nextCode,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return nextCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communityRooms/${room.id}`);
  }
}

export function subscribeGroupJoinRequests(
  roomId: string,
  onData: (requests: GroupJoinRequestRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'communityRooms', roomId, 'joinRequests'),
    (snap) => {
      const rows: GroupJoinRequestRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            uid: String(data.uid ?? d.id),
            roomId: String(data.roomId ?? roomId),
            username: String(data.username ?? ''),
            displayName: String(data.displayName ?? 'Student'),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
            inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : undefined,
            status: (data.status as 'pending' | 'approved' | 'declined') ?? 'pending',
            createdAtMs: tsToMs(data.createdAt),
          };
        })
        .filter((r) => r.status === 'pending')
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(rows);
    },
    (err) => {
      console.warn(`joinRequests ${roomId} snapshot error:`, err.message);
      onData([]);
    }
  );
}

export async function respondToGroupJoinRequest(params: {
  room: CommunityRoomRecord;
  request: GroupJoinRequestRecord;
  adminProfile: PublicProfileRecord;
  approve: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'communityRooms', params.room.id, 'joinRequests', params.request.uid), {
    status: params.approve ? 'approved' : 'declined',
    updatedAt: serverTimestamp(),
  });

  if (params.approve) {
    batch.set(doc(db, 'communityRooms', params.room.id, 'members', params.request.uid), {
      uid: params.request.uid,
      username: params.request.username,
      displayName: params.request.displayName.slice(0, 120),
      ...(params.request.photoURL ? { photoURL: params.request.photoURL.slice(0, 290000) } : {}),
      role: 'member',
      ...(params.request.inviteCode ? { joinedViaCode: params.request.inviteCode.slice(0, 20) } : {}),
      joinedAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
    batch.update(doc(db, 'communityRooms', params.room.id), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (params.approve) {
      void syncRtdbGroupMembership(params.room.id, params.request.uid, 'member');
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `communityRooms/${params.room.id}/joinRequests/${params.request.uid}`
    );
  }
}

// ==========================================
// 2c. FOLLOW / ACCEPT SYSTEM (STRICTLY NO 1-ON-1 DMs)
// ==========================================

export async function sendFollowRequest(params: {
  fromProfile: PublicProfileRecord;
  targetPeer: PublicProfileRecord;
}): Promise<void> {
  if (params.fromProfile.uid === params.targetPeer.uid) return;
  const reqId = `${params.fromProfile.uid}_${params.targetPeer.uid}`;
  try {
    await setDoc(doc(db, 'follow_requests', reqId), {
      id: reqId,
      fromUid: params.fromProfile.uid,
      fromUsername: params.fromProfile.username,
      fromDisplayName: params.fromProfile.displayName.slice(0, 120),
      toUid: params.targetPeer.uid,
      toUsername: params.targetPeer.username,
      toDisplayName: params.targetPeer.displayName.slice(0, 120),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `follow_requests/${reqId}`);
  }
}

export async function respondToFollowRequest(params: {
  request: FollowRequestRecord;
  myProfile: PublicProfileRecord;
  accept: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'follow_requests', params.request.id), {
    status: params.accept ? 'accepted' : 'declined',
    updatedAt: serverTimestamp(),
  });
  if (params.accept) {
    const followId = `${params.request.fromUid}_${params.myProfile.uid}`;
    batch.set(doc(db, 'follows', followId), {
      id: followId,
      followerUid: params.request.fromUid,
      followerUsername: params.request.fromUsername,
      targetUid: params.myProfile.uid,
      targetUsername: params.myProfile.username,
      createdAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `follow_requests/${params.request.id}`);
  }
}

export function subscribeIncomingFollowRequests(
  uid: string,
  onData: (reqs: FollowRequestRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'follow_requests'), where('toUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: FollowRequestRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id ?? d.id),
            fromUid: String(data.fromUid ?? ''),
            fromUsername: String(data.fromUsername ?? ''),
            fromDisplayName: String(data.fromDisplayName ?? 'Student'),
            toUid: String(data.toUid ?? ''),
            toUsername: String(data.toUsername ?? ''),
            toDisplayName: String(data.toDisplayName ?? 'Student'),
            status: (data.status as 'pending' | 'accepted' | 'declined') ?? 'pending',
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(rows);
    },
    (err) => {
      console.warn('incoming follow_requests snapshot error:', err.message);
      onData([]);
    }
  );
}

export function subscribeOutgoingFollowRequests(
  uid: string,
  onData: (reqs: FollowRequestRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'follow_requests'), where('fromUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: FollowRequestRecord[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: String(data.id ?? d.id),
            fromUid: String(data.fromUid ?? ''),
            fromUsername: String(data.fromUsername ?? ''),
            fromDisplayName: String(data.fromDisplayName ?? 'Student'),
            toUid: String(data.toUid ?? ''),
            toUsername: String(data.toUsername ?? ''),
            toDisplayName: String(data.toDisplayName ?? 'Student'),
            status: (data.status as 'pending' | 'accepted' | 'declined') ?? 'pending',
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(rows);
    },
    (err) => {
      console.warn('outgoing follow_requests snapshot error:', err.message);
      onData([]);
    }
  );
}

export function subscribeFollowingList(
  uid: string,
  onData: (follows: FollowRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'follows'), where('followerUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: FollowRecord[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          followerUid: String(data.followerUid ?? ''),
          followerUsername: String(data.followerUsername ?? ''),
          targetUid: String(data.targetUid ?? ''),
          targetUsername: String(data.targetUsername ?? ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      onData(rows);
    },
    (err) => {
      console.warn('follows snapshot error:', err.message);
      onData([]);
    }
  );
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

// Note: 1-on-1 Direct Messages are intentionally disabled (Group-Only Community policy).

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
  if (params.room.frozen) {
    throw new Error('This study group is currently frozen by a moderator.');
  }
  const cleanText = params.text.trim().slice(0, MAX_GROUP_MESSAGE_CHARS);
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
    if (cleanText) {
      void mirrorRtdbGroupMessage({
        groupId: params.room.id,
        authorUid: params.profile.uid,
        authorUsername: params.profile.username,
        text: cleanText,
      });
    }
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
  const cleanText = newText.trim().slice(0, MAX_GROUP_MESSAGE_CHARS);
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
