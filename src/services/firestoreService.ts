import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Query,
  type DocumentData,
} from 'firebase/firestore';
import { onValue, ref as rtdbRef, set as rtdbSet } from 'firebase/database';
import { deleteObject, ref } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, rtdb, storage } from '../firebase/config';
import type {
  ChapterRecord,
  ClassGroupRecord,
  IQConfig,
  MockTestRecord,
  SectionRecord,
  StudyMaterialRecord,
  SubjectRecord,
  TestAttemptRecord,
  TestQuestionRecord,
  UserProfile,
  UserProgressData,
  VideoLectureRecord,
} from '../types';
import {
  STARTER_CHAPTERS,
  STARTER_LECTURES,
  STARTER_MATERIALS,
  STARTER_QUESTIONS,
  STARTER_SECTIONS,
  STARTER_SUBJECTS,
  STARTER_TESTS,
} from './starterCatalog';
import { STARTER_CLASS_GROUPS } from './platformRegistry';
import { JEE_2027_PCM_CHAPTERS } from '../data/jee2027PcmSyllabus';
import {
  CONCISE_NOTES_SECTION,
  JEE_CONCISE_CHAPTERS,
  JEE_CONCISE_MATERIALS,
} from '../data/jeeConciseNotesCatalog';
import { DEFAULT_IQ_CONFIG } from '../utils/scoringEngine';
import { instantUploadAsset } from '../utils/instantUpload';
import {
  deleteFirestorePdfChunks,
  isFirestorePdfUri,
} from '../utils/firestorePdfStore';
import { generateCleanSlug } from '../utils/seoHelpers';
import { assertAuthorizedAdminSession, expandWithDropperMirror } from '../utils/cohortSync';
import {
  deleteMockTestFromRtdb,
  deleteServerMaterialIfPresent,
  saveMockTestMetadataToRtdb,
  saveQuestionToRtdb,
  uploadPdfToFirebaseStorage,
} from '../utils/serverPdfUpload';
import { assertFirestoreMetadataOnlyPdfPayload } from '../utils/pdfStorageHelpers';

export function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

// ==========================================
// INSTANT NON-BLOCKING FILE UPLOAD
// ==========================================
export async function uploadPlatformFile(params: {
  folder: 'materials' | 'lectures' | 'questions' | 'avatars' | 'thumbnails';
  file: File;
  kind?: 'image' | 'avatar' | 'thumbnail' | 'document' | 'video';
  materialId?: string;
  onProgress?: (percent: number) => void;
}): Promise<{ downloadUrl: string; storagePath: string; mode: string }> {
  // Strictly restrict all content management uploads (PDFs, lectures, questions, thumbnails)
  // to authorized Admin Gmail accounts; students may only upload their own profile avatars.
  if (params.folder !== 'avatars') {
    assertAuthorizedAdminSession();
  }
  const res = await instantUploadAsset({
    file: params.file,
    folder: params.folder,
    kind: params.kind,
    materialId: params.materialId,
    onProgress: params.onProgress,
  });
  return {
    downloadUrl: res.downloadUrl,
    storagePath: res.storagePath,
    mode: res.mode,
  };
}

export async function deleteStorageFileIfPresent(storagePath?: string): Promise<void> {
  if (!storagePath || storagePath.trim().length === 0) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    console.warn('Could not remove Storage object (may already be deleted):', storagePath, err);
  }
}

// ==========================================
// QUOTA-SAFE BOUNDED COLLECTION READS & LIVE ADMIN SYNC
// ==========================================
const CATALOG_CACHE_TTL_MS = 10 * 60 * 1000;
const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const QUOTA_STORAGE_KEY = 'prepskm_fs_quota_cooldown_until';
const CATALOG_SESSION_PREFIX = 'prepskm_fs_cat_v1_';

let fsQuotaCooldownUntil = 0;
let quotaNoticeLogged = false;
const catalogMemoryCache = new Map<string, { expiresAt: number; data: unknown }>();

function readCatalogCache<T>(cacheKey: string): T[] | null {
  const mem = catalogMemoryCache.get(cacheKey);
  if (mem && mem.expiresAt > Date.now()) {
    return mem.data as T[];
  }
  try {
    const raw = window.sessionStorage.getItem(`${CATALOG_SESSION_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { expiresAt?: number; data?: T[] };
    if (parsed && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now() && Array.isArray(parsed.data)) {
      catalogMemoryCache.set(cacheKey, { expiresAt: parsed.expiresAt, data: parsed.data });
      return parsed.data;
    }
  } catch {
    // ignore cache read errors
  }
  return null;
}

function writeCatalogCache<T>(cacheKey: string, data: T[]): void {
  const expiresAt = Date.now() + CATALOG_CACHE_TTL_MS;
  catalogMemoryCache.set(cacheKey, { expiresAt, data });
  try {
    const serialized = JSON.stringify({ expiresAt, data });
    if (serialized.length < 350_000) {
      window.sessionStorage.setItem(`${CATALOG_SESSION_PREFIX}${cacheKey}`, serialized);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function isFirestoreQuotaExhausted(): boolean {
  if (Date.now() < fsQuotaCooldownUntil) return true;
  try {
    const stored = Number(window.sessionStorage.getItem(QUOTA_STORAGE_KEY) || '0');
    if (stored > Date.now()) {
      fsQuotaCooldownUntil = stored;
      return true;
    }
  } catch {
    // ignore storage access errors
  }
  return false;
}

function recordFirestoreQuotaIfExhausted(err: unknown, label: string): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (
    /quota\s+limit\s+exceeded|quota\s+exceeded|resource[-_ ]exhausted|client\s+is\s+offline|could\s+not\s+reach\s+cloud\s+firestore/i.test(
      msg
    )
  ) {
    fsQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
    try {
      window.sessionStorage.setItem(QUOTA_STORAGE_KEY, String(fsQuotaCooldownUntil));
    } catch {
      // ignore storage access errors
    }
    if (!quotaNoticeLogged) {
      quotaNoticeLogged = true;
      console.info(
        `[Firestore] Daily free-tier read quota reached (${label}); serving Realtime Database & local curriculum catalog until quota resets.`
      );
    }
    return true;
  }
  return false;
}

function subscribeOrFetchCatalog<T>(params: {
  cacheKey: string;
  firestoreQuery: Query<DocumentData>;
  liveSync: boolean;
  mapDocs: (docs: Array<{ data: () => DocumentData }>) => T[];
  onData: (items: T[]) => void;
}): () => void {
  const { cacheKey, firestoreQuery, liveSync, mapDocs, onData } = params;

  if (isFirestoreQuotaExhausted()) {
    onData([]);
    return () => {};
  }

  if (!liveSync) {
    const cached = readCatalogCache<T>(cacheKey);
    if (cached) {
      onData(cached);
      return () => {};
    }

    let cancelled = false;
    getDocs(firestoreQuery)
      .then((snap) => {
        if (cancelled) return;
        const rows = mapDocs(snap.docs);
        writeCatalogCache(cacheKey, rows);
        onData(rows);
      })
      .catch((err) => {
        if (cancelled) return;
        if (!recordFirestoreQuotaIfExhausted(err, cacheKey)) {
          console.warn(`${cacheKey} fetch error:`, err instanceof Error ? err.message : String(err));
        }
        onData([]);
      });
    return () => {
      cancelled = true;
    };
  }

  return onSnapshot(
    firestoreQuery,
    (snap) => {
      const rows = mapDocs(snap.docs);
      writeCatalogCache(cacheKey, rows);
      onData(rows);
    },
    (err) => {
      if (!recordFirestoreQuotaIfExhausted(err, cacheKey)) {
        console.warn(`${cacheKey} snapshot error:`, err.message);
      }
      onData([]);
    }
  );
}

export function subscribeClassGroups(
  onData: (items: ClassGroupRecord[]) => void,
  liveSync = false
) {
  return subscribeOrFetchCatalog<ClassGroupRecord>({
    cacheKey: 'classGroups',
    firestoreQuery: query(collection(db, 'classGroups'), limit(50)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => d.data() as ClassGroupRecord)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    onData,
  });
}

export function subscribeSubjects(onData: (items: SubjectRecord[]) => void, liveSync = false) {
  return subscribeOrFetchCatalog<SubjectRecord>({
    cacheKey: 'subjects',
    firestoreQuery: query(collection(db, 'subjects'), limit(50)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => d.data() as SubjectRecord)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    onData,
  });
}

export function subscribeSections(onData: (items: SectionRecord[]) => void, liveSync = false) {
  return subscribeOrFetchCatalog<SectionRecord>({
    cacheKey: 'sections',
    firestoreQuery: query(collection(db, 'sections'), limit(50)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => d.data() as SectionRecord)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    onData,
  });
}

export function subscribeChapters(onData: (items: ChapterRecord[]) => void, liveSync = false) {
  return subscribeOrFetchCatalog<ChapterRecord>({
    cacheKey: 'chapters',
    firestoreQuery: query(collection(db, 'chapters'), limit(150)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => d.data() as ChapterRecord)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    onData,
  });
}

export function subscribeMaterials(
  onData: (items: StudyMaterialRecord[]) => void,
  liveSync = false
) {
  return subscribeOrFetchCatalog<StudyMaterialRecord>({
    cacheKey: 'materials',
    firestoreQuery: query(collection(db, 'materials'), limit(300)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => {
          const data = d.data() as StudyMaterialRecord;
          return { ...data, createdAtIso: toIsoString(data.createdAt) };
        })
        .sort((a, b) => (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '')),
    onData,
  });
}

export function subscribeLectures(onData: (items: VideoLectureRecord[]) => void, liveSync = false) {
  return subscribeOrFetchCatalog<VideoLectureRecord>({
    cacheKey: 'lectures',
    firestoreQuery: query(collection(db, 'lectures'), limit(100)),
    liveSync,
    mapDocs: (docs) =>
      docs
        .map((d) => {
          const data = d.data() as VideoLectureRecord;
          return { ...data, createdAtIso: toIsoString(data.createdAt) };
        })
        .sort((a, b) => (a.lectureNumber ?? 0) - (b.lectureNumber ?? 0)),
    onData,
  });
}

export function subscribeMockTests(isAdmin: boolean, onData: (items: MockTestRecord[]) => void) {
  const q = isAdmin
    ? query(collection(db, 'mockTests'), limit(100))
    : query(collection(db, 'mockTests'), where('status', '==', 'published'), limit(100));

  return subscribeOrFetchCatalog<MockTestRecord>({
    cacheKey: isAdmin ? 'mockTests:admin' : 'mockTests:public',
    firestoreQuery: q,
    liveSync: isAdmin,
    mapDocs: (docs) =>
      docs
        .map((d) => {
          const data = d.data() as MockTestRecord;
          return { ...data, createdAtIso: toIsoString(data.createdAt) };
        })
        .sort((a, b) => (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '')),
    onData,
  });
}

export function subscribeQuestions(isAdmin: boolean, onData: (items: TestQuestionRecord[]) => void) {
  const q = isAdmin
    ? query(collection(db, 'questions'), limit(200))
    : query(collection(db, 'questions'), where('testStatus', '==', 'published'), limit(200));

  return subscribeOrFetchCatalog<TestQuestionRecord>({
    cacheKey: isAdmin ? 'questions:admin' : 'questions:public',
    firestoreQuery: q,
    liveSync: isAdmin,
    mapDocs: (docs) =>
      docs
        .map((d) => d.data() as TestQuestionRecord)
        .sort((a, b) => (a.questionNumber ?? 0) - (b.questionNumber ?? 0)),
    onData,
  });
}

export function subscribeUserAttempts(userId: string, onData: (items: TestAttemptRecord[]) => void) {
  if (isFirestoreQuotaExhausted()) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'testAttempts'), where('userId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => {
          const data = d.data() as TestAttemptRecord;
          return { ...data, submittedAtIso: toIsoString(data.submittedAt) };
        })
        .sort((a, b) => a.submittedAtIso.localeCompare(b.submittedAtIso));
      onData(rows);
    },
    (err) => {
      if (recordFirestoreQuotaIfExhausted(err, 'testAttempts')) {
        onData([]);
        return;
      }
      handleFirestoreError(err, OperationType.LIST, 'testAttempts');
    }
  );
}

export function subscribeIqSettings(onData: (cfg: IQConfig) => void, liveSync = false) {
  if (isFirestoreQuotaExhausted()) {
    onData(DEFAULT_IQ_CONFIG);
    return () => {};
  }
  const docRef = doc(db, 'platformSettings', 'iqScoring');
  if (!liveSync) {
    let cancelled = false;
    getDoc(docRef)
      .then((snap) => {
        if (cancelled) return;
        onData(snap.exists() ? (snap.data() as IQConfig) : DEFAULT_IQ_CONFIG);
      })
      .catch((err) => {
        if (cancelled) return;
        recordFirestoreQuotaIfExhausted(err, 'iqScoring');
        onData(DEFAULT_IQ_CONFIG);
      });
    return () => {
      cancelled = true;
    };
  }
  return onSnapshot(
    docRef,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as IQConfig);
      } else {
        onData(DEFAULT_IQ_CONFIG);
      }
    },
    (err) => {
      recordFirestoreQuotaIfExhausted(err, 'iqScoring');
      onData(DEFAULT_IQ_CONFIG);
    }
  );
}

// ==========================================
// USER PROFILE & PROGRESS PERSISTENCE
// ==========================================
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function checkAdminDocExists(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function upsertUserProfile(
  profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const refDoc = doc(db, 'users', profile.uid);
  const optionalFields = {
    ...(profile.photoURL !== undefined ? { photoURL: profile.photoURL.slice(0, 290000) } : {}),
    ...(profile.bio !== undefined ? { bio: profile.bio.slice(0, 300) } : {}),
    ...(profile.targetExam !== undefined ? { targetExam: profile.targetExam.slice(0, 80) } : {}),
    ...(profile.targetYear !== undefined ? { targetYear: profile.targetYear.slice(0, 16) } : {}),
  };

  try {
    if (isNew) {
      await setDoc(refDoc, {
        uid: profile.uid,
        displayName: profile.displayName.slice(0, 120),
        email: profile.email.slice(0, 200),
        ...optionalFields,
        cohortId: profile.cohortId,
        role: profile.role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        displayName: profile.displayName.slice(0, 120),
        ...optionalFields,
        cohortId: profile.cohortId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export async function fetchUserProgress(uid: string): Promise<UserProgressData | null> {
  try {
    const snap = await getDoc(doc(db, 'userProgress', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId: uid,
      plannerCompletedDays: (data.plannerCompletedDays as number[]) ?? [],
      weeklySchedule: (data.weeklySchedule as UserProgressData['weeklySchedule']) ?? [],
      manzilProgress: (data.manzilProgress as UserProgressData['manzilProgress']) ?? {},
      lectureWatchState: (data.lectureWatchState as UserProgressData['lectureWatchState']) ?? {},
      bookmarkedMaterials: (data.bookmarkedMaterials as string[]) ?? [],
      recentMaterials: (data.recentMaterials as string[]) ?? [],
      focusSessionsMinutes: (data.focusSessionsMinutes as number) ?? 0,
      updatedAtIso: toIsoString(data.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userProgress/${uid}`);
  }
}

export async function saveUserProgress(progress: UserProgressData): Promise<void> {
  const path = `userProgress/${progress.userId}`;
  try {
    await setDoc(doc(db, 'userProgress', progress.userId), {
      userId: progress.userId,
      plannerCompletedDays: progress.plannerCompletedDays.slice(0, 120),
      weeklySchedule: (progress.weeklySchedule ?? []).slice(0, 80),
      manzilProgress: progress.manzilProgress ?? {},
      lectureWatchState: progress.lectureWatchState ?? {},
      bookmarkedMaterials: progress.bookmarkedMaterials.slice(0, 200),
      recentMaterials: progress.recentMaterials.slice(0, 50),
      focusSessionsMinutes: Math.max(0, Math.round(progress.focusSessionsMinutes)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveTestAttemptToFirestore(attempt: TestAttemptRecord): Promise<void> {
  const path = `testAttempts/${attempt.id}`;
  try {
    await setDoc(doc(db, 'testAttempts', attempt.id), {
      id: attempt.id,
      userId: attempt.userId,
      testId: attempt.testId,
      testTitle: attempt.testTitle.slice(0, 200),
      destination: attempt.destination,
      cohortId: attempt.cohortId,
      score: attempt.score,
      maxScore: attempt.maxScore,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unattemptedCount: attempt.unattemptedCount,
      accuracyPercent: attempt.accuracyPercent,
      totalTimeSeconds: attempt.totalTimeSeconds,
      avgTimePerQuestion: attempt.avgTimePerQuestion,
      iqScore: attempt.iqScore,
      roomExitWarnings: Math.max(0, Math.min(100, Math.round(attempt.roomExitWarnings ?? 0))),
      paceSummary: attempt.paceSummary,
      subjectScores: attempt.subjectScores.slice(0, 15),
      chapterScores: attempt.chapterScores.slice(0, 100),
      questionTimings: attempt.questionTimings.slice(0, 300),
      answers: attempt.answers,
      submittedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ==========================================
// ADMIN CRUD MUTATIONS
// ==========================================
export async function saveClassGroup(
  group: Omit<ClassGroupRecord, 'createdAt' | 'updatedAt'>,
  isEdit: boolean
) {
  const path = `classGroups/${group.id}`;
  const cleanPayload = {
    id: group.id,
    name: group.name.trim().slice(0, 60),
    order: group.order,
    subClasses: group.subClasses.slice(0, 15),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'classGroups', group.id), {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'classGroups', group.id), {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteClassGroupDoc(groupId: string) {
  try {
    await deleteDoc(doc(db, 'classGroups', groupId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `classGroups/${groupId}`);
  }
}

export async function saveSubject(subject: Omit<SubjectRecord, 'createdAt' | 'updatedAt'>, isEdit: boolean) {
  const path = `subjects/${subject.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'subjects', subject.id), {
        name: subject.name.trim().slice(0, 80),
        code: subject.code.trim().toUpperCase().slice(0, 24),
        order: subject.order,
        cohorts: subject.cohorts.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'subjects', subject.id), {
        id: subject.id,
        name: subject.name.trim().slice(0, 80),
        code: subject.code.trim().toUpperCase().slice(0, 24),
        order: subject.order,
        cohorts: subject.cohorts.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSubjectDoc(subjectId: string) {
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function saveSection(section: Omit<SectionRecord, 'createdAt' | 'updatedAt'>, isEdit: boolean) {
  const path = `sections/${section.id}`;
  const payload = {
    id: section.id,
    name: section.name.trim().slice(0, 80),
    slug: section.slug.trim().slice(0, 80),
    order: section.order,
    description: (section.description ?? '').trim().slice(0, 300),
    scope: section.scope ?? 'all',
    subjectIds: (section.subjectIds ?? []).slice(0, 30),
    chapterIds: (section.chapterIds ?? []).slice(0, 50),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'sections', section.id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sections', section.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteSectionDoc(sectionId: string) {
  try {
    await deleteDoc(doc(db, 'sections', sectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `sections/${sectionId}`);
  }
}

export async function saveChapter(chapter: Omit<ChapterRecord, 'createdAt' | 'updatedAt'>, isEdit: boolean) {
  assertAuthorizedAdminSession();
  const path = `chapters/${chapter.id}`;
  const syncedCohorts = expandWithDropperMirror(chapter.cohorts).cohorts.slice(0, 30);
  try {
    const optionalSyllabusFields = {
      ...(typeof chapter.syllabusNumber === 'number' ? { syllabusNumber: chapter.syllabusNumber } : {}),
      ...(chapter.classLabel ? { classLabel: chapter.classLabel } : {}),
      ...(chapter.branch ? { branch: chapter.branch } : {}),
      ...(chapter.examScope ? { examScope: chapter.examScope } : {}),
      ...(chapter.topicsSummary ? { topicsSummary: chapter.topicsSummary } : {}),
    };
    if (isEdit) {
      await updateDoc(doc(db, 'chapters', chapter.id), {
        subjectId: chapter.subjectId,
        name: chapter.name.trim().slice(0, 140),
        order: chapter.order,
        cohorts: syncedCohorts,
        weightageMarks: chapter.weightageMarks,
        difficulty: chapter.difficulty,
        ...optionalSyllabusFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'chapters', chapter.id), {
        id: chapter.id,
        subjectId: chapter.subjectId,
        name: chapter.name.trim().slice(0, 140),
        order: chapter.order,
        cohorts: syncedCohorts,
        weightageMarks: chapter.weightageMarks,
        difficulty: chapter.difficulty,
        ...optionalSyllabusFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteChapterDoc(chapterId: string) {
  try {
    await deleteDoc(doc(db, 'chapters', chapterId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chapters/${chapterId}`);
  }
}

export function buildMaterialFirestorePayload(
  mat: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>
) {
  const safeId = mat.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || makeSafeDocId('mat');
  const safeSubjectId =
    mat.subjectId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'subj-physics';
  const safeChapterId =
    mat.chapterId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'ch-phy-basic-maths';
  const rawCohorts =
    Array.isArray(mat.cohorts) && mat.cohorts.length > 0
      ? mat.cohorts
      : ['class-11-jee', 'class-12-jee', 'jee-dropper'];
  const syncedCohorts = expandWithDropperMirror(rawCohorts).cohorts.slice(0, 30);
  const finalCohorts =
    syncedCohorts.length > 0 ? syncedCohorts : ['class-11-jee', 'class-12-jee', 'jee-dropper'];

  const safeTitle = (mat.title.trim() || mat.fileName?.replace(/\.pdf$/i, '') || 'Study Material').slice(0, 200);
  const safeSection = (mat.sectionName?.trim() || 'Short Notes').slice(0, 80);
  const safeResourceType = (mat.resourceType?.trim() || safeSection).slice(0, 80);

  const resolvedSlug = generateCleanSlug(mat.slug?.trim() || mat.seoSlug?.trim() || safeTitle, safeId);
  const resolvedSeoDesc = (
    mat.seoDescription?.trim() ||
    mat.description?.trim() ||
    `${safeTitle} — free chapter-wise ${safeSection} PDF & study notes on Prepskm.`
  ).slice(0, 320);

  const payload = {
    id: safeId,
    title: safeTitle,
    slug: resolvedSlug,
    seoSlug: resolvedSlug,
    seoDescription: resolvedSeoDesc,
    isPublished: mat.isPublished ?? true,
    subjectId: safeSubjectId,
    chapterId: safeChapterId,
    sectionName: safeSection,
    resourceType: safeResourceType,
    mediaType: mat.mediaType ?? 'pdf',
    cohorts: finalCohorts,
    ...(mat.serialCode ? { serialCode: mat.serialCode.trim().toUpperCase().slice(0, 40) } : {}),
    fileUrl: mat.fileUrl.trim().slice(0, 740000),
    ...(mat.thumbnailUrl ? { thumbnailUrl: mat.thumbnailUrl.trim().slice(0, 290000) } : {}),
    ...(mat.attachments && mat.attachments.length > 0
      ? {
          attachments: mat.attachments.slice(0, 10).map((att) => ({
            id: att.id,
            title: att.title.trim().slice(0, 140),
            fileUrl: att.fileUrl.trim().slice(0, 250000),
            ...(att.fileName ? { fileName: att.fileName.slice(0, 180) } : {}),
            ...(att.fileSizeBytes !== undefined ? { fileSizeBytes: att.fileSizeBytes } : {}),
            ...(att.mimeType ? { mimeType: att.mimeType.slice(0, 100) } : {}),
          })),
        }
      : {}),
    ...(mat.storagePath ? { storagePath: mat.storagePath.slice(0, 500) } : {}),
    ...(mat.fileName ? { fileName: mat.fileName.slice(0, 255) } : {}),
    ...(mat.fileSizeBytes !== undefined ? { fileSizeBytes: mat.fileSizeBytes } : {}),
    ...(mat.mimeType ? { mimeType: mat.mimeType.slice(0, 120) } : {}),
    ...(mat.durationMinutes !== undefined
      ? { durationMinutes: Math.max(0, Math.min(600, Math.round(mat.durationMinutes))) }
      : {}),
    ...(mat.seoKeywords ? { seoKeywords: mat.seoKeywords.trim().slice(0, 300) } : {}),
    ...(mat.description ? { description: mat.description.trim().slice(0, 600) } : {}),
    ...(mat.uploadedBy ? { uploadedBy: mat.uploadedBy.slice(0, 128) } : {}),
  };

  // Enforce strict metadata-only Firestore documents for PDFs (never store raw/base64 PDF binary in Firestore)
  if (payload.mediaType === 'pdf' || payload.mimeType?.toLowerCase().includes('pdf')) {
    assertFirestoreMetadataOnlyPdfPayload(payload);
  }

  return payload;
}

function withWriteTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

export async function saveMaterial(
  mat: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>,
  isEdit: boolean
) {
  assertAuthorizedAdminSession();
  const basePayload = buildMaterialFirestorePayload(mat);
  const docId = basePayload.id;
  const path = `materials/${docId}`;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    try {
      if (isEdit) {
        await withWriteTimeout(
          updateDoc(doc(db, 'materials', docId), {
            ...basePayload,
            updatedAt: serverTimestamp(),
          }),
          25000,
          `Updating ${basePayload.title}`
        );
      } else {
        await withWriteTimeout(
          setDoc(doc(db, 'materials', docId), {
            ...basePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
          25000,
          `Saving ${basePayload.title}`
        );
      }
      catalogMemoryCache.delete('materials');
      return;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      // Do not retry permission-denied errors
      if (msg.includes('permission') || msg.includes('insufficient')) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => window.setTimeout(r, 450));
      }
    }
  }
  handleFirestoreError(lastErr, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
}

/**
 * Turbo batched commit for multiple small/inline PDF material docs (<= 10 docs / <= 4.5MB per batch).
 * Cuts 500 Firestore writes down to ~50 fast parallel batch commits.
 */
export async function saveMaterialsBatch(
  materials: Array<Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>>
): Promise<void> {
  if (materials.length === 0) return;
  assertAuthorizedAdminSession();

  const batch = writeBatch(db);
  for (const mat of materials) {
    const basePayload = buildMaterialFirestorePayload(mat);
    batch.set(doc(db, 'materials', mat.id), {
      ...basePayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('Batch commit timed out')), 25000);
        batch
          .commit()
          .then(() => {
            window.clearTimeout(timer);
            resolve();
          })
          .catch((e) => {
            window.clearTimeout(timer);
            reject(e);
          });
      });
      catalogMemoryCache.delete('materials');
      return;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => window.setTimeout(r, 350));
      }
    }
  }
  handleFirestoreError(lastErr, OperationType.CREATE, 'materials/batch');
}

/**
 * Uploads the PDF binary directly to Firebase Cloud Storage and writes ONLY the
 * download URL + compact metadata (< 1 KB << 1 MB) to Firestore `materials/{id}`.
 */
export async function saveLargeMaterialWithPdfChunks(
  mat: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso' | 'fileUrl'>,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  assertAuthorizedAdminSession();
  const { downloadUrl, storagePath } = await uploadPdfToFirebaseStorage({
    file,
    subjectId: mat.subjectId,
    chapterId: mat.chapterId,
    materialId: mat.id,
    title: mat.title,
    onProgress,
  });

  await saveMaterial(
    {
      ...mat,
      fileUrl: downloadUrl,
      storagePath,
      fileName: mat.fileName || file.name,
      fileSizeBytes: file.size,
      mimeType: 'application/pdf',
    },
    false
  );
  onProgress?.(100);
  return downloadUrl;
}

export async function deleteMaterialDoc(material: StudyMaterialRecord) {
  assertAuthorizedAdminSession();
  await deleteServerMaterialIfPresent(material.id);
  try {
    await deleteDoc(doc(db, 'materials', material.id));
    catalogMemoryCache.delete('materials');
    await deleteStorageFileIfPresent(material.storagePath);
    if (isFirestorePdfUri(material.fileUrl)) {
      await deleteFirestorePdfChunks(material.id);
    }
  } catch (err) {
    if (!recordFirestoreQuotaIfExhausted(err, `delete:${material.id}`)) {
      handleFirestoreError(err, OperationType.DELETE, `materials/${material.id}`);
    }
  }
}

export async function purgeAllMaterialsFromFirebase(
  knownMaterials: StudyMaterialRecord[] = []
): Promise<{ deletedCount: number }> {
  assertAuthorizedAdminSession();
  let deletedCount = 0;

  for (const mat of knownMaterials) {
    await deleteServerMaterialIfPresent(mat.id);
    deletedCount += 1;
  }

  try {
    const { purgeAllRtdbMaterials } = await import('../utils/serverPdfUpload');
    await purgeAllRtdbMaterials();
  } catch {
    // ignore RTDB purge fallback errors
  }

  try {
    const snap = await getDocs(collection(db, 'materials'));
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as Partial<StudyMaterialRecord>;
      await deleteDoc(docSnap.ref);
      deletedCount += 1;
      if (data.storagePath) {
        await deleteStorageFileIfPresent(data.storagePath);
      }
      if (data.fileUrl && isFirestorePdfUri(data.fileUrl)) {
        await deleteFirestorePdfChunks(docSnap.id);
      }
    }
    catalogMemoryCache.delete('materials');
  } catch (err) {
    if (!recordFirestoreQuotaIfExhausted(err, 'purge:materials')) {
      console.warn('[Firestore] Partial material purge:', err);
    }
  }

  return { deletedCount };
}

export async function saveLecture(
  lec: Omit<VideoLectureRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>,
  isEdit: boolean
) {
  const path = `lectures/${lec.id}`;
  const payload = {
    id: lec.id,
    title: lec.title.trim().slice(0, 200),
    subjectId: lec.subjectId,
    chapterId: lec.chapterId,
    lectureNumber: Math.max(1, Math.round(lec.lectureNumber)),
    cohorts: lec.cohorts.slice(0, 30),
    videoUrl: lec.videoUrl.trim().slice(0, 740000),
    ...(lec.thumbnailUrl ? { thumbnailUrl: lec.thumbnailUrl.trim().slice(0, 290000) } : {}),
    ...(lec.description ? { description: lec.description.trim().slice(0, 600) } : {}),
    ...(lec.sectionName ? { sectionName: lec.sectionName.trim().slice(0, 80) } : {}),
    ...(lec.seoSlug ? { seoSlug: lec.seoSlug.trim().slice(0, 140) } : {}),
    ...(lec.storagePath ? { storagePath: lec.storagePath.slice(0, 500) } : {}),
    durationMinutes: Math.max(1, Math.round(lec.durationMinutes)),
    ...(lec.notesUrl ? { notesUrl: lec.notesUrl.trim().slice(0, 2000) } : {}),
  };
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'lectures', lec.id), { ...payload, updatedAt: serverTimestamp() });
    } else {
      await setDoc(doc(db, 'lectures', lec.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteLectureDoc(lec: VideoLectureRecord) {
  try {
    await deleteDoc(doc(db, 'lectures', lec.id));
    await deleteStorageFileIfPresent(lec.storagePath);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `lectures/${lec.id}`);
  }
}

export async function saveMockTestWithQuestions(
  test: Omit<MockTestRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>,
  questions: Omit<TestQuestionRecord, 'createdAt' | 'updatedAt'>[],
  isEdit: boolean,
  onQuestionSaved?: (savedCount: number, total: number) => void
): Promise<void> {
  assertAuthorizedAdminSession();
  const testRef = doc(db, 'mockTests', test.id);
  const totalQuestions = questions.length;
  const totalMarks = questions.reduce((sum, q) => sum + (q.positiveMarks ?? test.positiveMarks), 0);

  const resolvedSlug = generateCleanSlug(test.slug?.trim() || test.title, test.id);
  const resolvedSeoDesc = (
    test.seoDescription?.trim() ||
    `Attempt ${test.title.trim()} (${test.examCategory.trim()}) on Prepskm — ${totalQuestions} questions, ${test.durationMinutes} minutes, NTA CBT pattern with instant solutions.`
  ).slice(0, 320);

  const testPayload = {
    id: test.id,
    title: test.title.trim().slice(0, 200),
    slug: resolvedSlug,
    seoDescription: resolvedSeoDesc,
    isPublished: test.isPublished ?? test.status === 'published',
    destination: test.destination,
    cohortId: test.cohortId,
    ...(Array.isArray(test.cohortIds) && test.cohortIds.length > 0
      ? { cohortIds: test.cohortIds.slice(0, 30) }
      : {}),
    ...(test.sourceMaterialId ? { sourceMaterialId: test.sourceMaterialId.slice(0, 128) } : {}),
    ...(test.sourceSerialCode ? { sourceSerialCode: test.sourceSerialCode.slice(0, 40) } : {}),
    examCategory: test.examCategory.trim().slice(0, 80),
    ...(test.examType ? { examType: test.examType } : {}),
    ...(test.syllabus ? { syllabus: test.syllabus.slice(0, 30) } : {}),
    ...(test.instructions ? { instructions: test.instructions.slice(0, 25) } : {}),
    ...(test.subjectId ? { subjectId: test.subjectId } : {}),
    ...(test.chapterId ? { chapterId: test.chapterId } : {}),
    ...(test.subjectRanges ? { subjectRanges: test.subjectRanges.slice(0, 10) } : {}),
    totalQuestions,
    totalMarks,
    durationMinutes: Math.max(1, Math.round(test.durationMinutes)),
    positiveMarks: test.positiveMarks,
    negativeMarks: test.negativeMarks,
    negativeMarkingEnabled: test.negativeMarkingEnabled,
    showSolutionsAfterSubmit: test.showSolutionsAfterSubmit,
    status: test.status,
  };

  // Mirror parent test metadata to Firebase RTDB immediately so every mobile device sees it live
  const savedTestToRtdb = await saveMockTestMetadataToRtdb(testPayload);
  let firestoreAvailable = true;

  try {
    if (isEdit) {
      await withWriteTimeout(
        updateDoc(testRef, { ...testPayload, updatedAt: serverTimestamp() }),
        18000,
        `Updating test ${testPayload.title}`
      );
    } else {
      await withWriteTimeout(
        setDoc(testRef, {
          ...testPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        18000,
        `Creating test ${testPayload.title}`
      );
    }
  } catch (err) {
    if (savedTestToRtdb && recordFirestoreQuotaIfExhausted(err, `mockTests:${test.id}`)) {
      firestoreAvailable = false;
    } else if (!savedTestToRtdb) {
      handleFirestoreError(err, OperationType.WRITE, `mockTests/${test.id}`);
    } else {
      firestoreAvailable = false;
    }
  }

  try {
    const existingIds = new Set<string>();
    if (isEdit && firestoreAvailable) {
      try {
        const existingQSnap = await getDocs(
          query(collection(db, 'questions'), where('testId', '==', test.id))
        );
        const keepIds = new Set(questions.map((q) => q.id));
        for (const d of existingQSnap.docs) {
          if (!keepIds.has(d.id)) {
            await deleteDoc(d.ref);
          } else {
            existingIds.add(d.id);
          }
        }
      } catch {
        firestoreAvailable = false;
      }
    }

    // Save questions strictly ONE-BY-ONE sequentially to RTDB + Firestore so EVERY single uploaded
    // question immediately appears on every mobile device in real time!
    for (let idx = 0; idx < questions.length; idx += 1) {
      const q = questions[idx];
      const qRef = doc(db, 'questions', q.id);
      const qPayload = {
        id: q.id,
        testId: test.id,
        questionNumber: q.questionNumber,
        subjectName: q.subjectName.trim().slice(0, 80),
        ...(q.chapterName ? { chapterName: q.chapterName.trim().slice(0, 140) } : {}),
        questionType: q.questionType,
        ...(q.questionText ? { questionText: q.questionText.slice(0, 3000) } : {}),
        ...(q.questionImageUrl ? { questionImageUrl: q.questionImageUrl.slice(0, 290000) } : {}),
        ...(q.questionType !== 'integer' && q.optionTexts ? { optionTexts: q.optionTexts.slice(0, 4) } : {}),
        ...(q.questionType !== 'integer' && q.optionImageUrls ? { optionImageUrls: q.optionImageUrls.slice(0, 4) } : {}),
        ...(q.questionType !== 'integer' && q.correctOptionIndices ? { correctOptionIndices: q.correctOptionIndices.slice(0, 4) } : {}),
        ...(q.questionType === 'integer' && q.numericalAnswer ? { numericalAnswer: q.numericalAnswer.slice(0, 40) } : {}),
        ...(q.solutionText ? { solutionText: q.solutionText.slice(0, 3000) } : {}),
        ...(q.solutionImageUrl ? { solutionImageUrl: q.solutionImageUrl.slice(0, 290000) } : {}),
        ...(q.sourcePageNumber ? { sourcePageNumber: q.sourcePageNumber } : {}),
        positiveMarks: q.positiveMarks ?? test.positiveMarks,
        negativeMarks: q.negativeMarks ?? test.negativeMarks,
        testStatus: test.status,
      };

      const savedQToRtdb = await saveQuestionToRtdb(qPayload);
      let saved = savedQToRtdb;
      let lastQErr: unknown;

      if (firestoreAvailable) {
        for (let attempt = 0; attempt <= 1; attempt += 1) {
          try {
            if (existingIds.has(q.id)) {
              await withWriteTimeout(
                updateDoc(qRef, { ...qPayload, updatedAt: serverTimestamp() }),
                18000,
                `Updating Q${q.questionNumber}`
              );
            } else {
              await withWriteTimeout(
                setDoc(qRef, {
                  ...qPayload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                }),
                18000,
                `Saving Q${q.questionNumber}`
              );
            }
            saved = true;
            break;
          } catch (qErr) {
            lastQErr = qErr;
            if (recordFirestoreQuotaIfExhausted(qErr, `questions:${q.id}`)) {
              firestoreAvailable = false;
              break;
            }
            if (attempt === 0) {
              await new Promise((r) => window.setTimeout(r, 300));
            }
          }
        }
      }

      if (!saved) {
        throw lastQErr ?? new Error(`Failed to save Q${q.questionNumber} to Firebase.`);
      }
      onQuestionSaved?.(idx + 1, questions.length);
    }

    catalogMemoryCache.delete('mockTests');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `mockTests/${test.id}`);
  }
}

export async function deleteMockTestAndQuestions(testId: string): Promise<void> {
  const deletedQIds: string[] = [];
  try {
    const qSnap = await getDocs(query(collection(db, 'questions'), where('testId', '==', testId)));
    const batch = writeBatch(db);
    for (const d of qSnap.docs) {
      deletedQIds.push(d.id);
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'mockTests', testId));
    await batch.commit();
  } catch (err) {
    if (!recordFirestoreQuotaIfExhausted(err, `deleteTest:${testId}`)) {
      handleFirestoreError(err, OperationType.DELETE, `mockTests/${testId}`);
    }
  } finally {
    await deleteMockTestFromRtdb(testId, deletedQIds);
  }
}

export async function saveIqSettings(cfg: IQConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'platformSettings', 'iqScoring'), {
      id: 'iqScoring',
      tooFastThresholdSec: cfg.tooFastThresholdSec,
      optimalMinSec: cfg.optimalMinSec,
      optimalMaxSec: cfg.optimalMaxSec,
      tooSlowThresholdSec: cfg.tooSlowThresholdSec,
      rushingPenaltyWeight: cfg.rushingPenaltyWeight,
      slowPenaltyWeight: cfg.slowPenaltyWeight,
      optimalBonusWeight: cfg.optimalBonusWeight,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'platformSettings/iqScoring');
  }
}

export interface SiteAppearanceDefaults {
  defaultThemeId: string;
  defaultLayoutStyleId: string;
  updatedBy?: string;
}

export function subscribeAppearanceDefaults(
  onData: (defaults: SiteAppearanceDefaults | null) => void
): () => void {
  let latestFromRtdb: SiteAppearanceDefaults | null = null;
  let latestFromFs: SiteAppearanceDefaults | null = null;

  const emitBest = () => {
    if (latestFromRtdb) {
      onData(latestFromRtdb);
    } else if (latestFromFs) {
      onData(latestFromFs);
    } else {
      onData(null);
    }
  };

  let unsubRtdb = () => {};
  if (rtdb) {
    try {
      const appearanceRef = rtdbRef(rtdb, 'platformSettings/appearance');
      unsubRtdb = onValue(
        appearanceRef,
        (snap) => {
          const data = snap.val() as {
            defaultThemeId?: string;
            defaultLayoutStyleId?: string;
            updatedBy?: string;
          } | null;
          if (data?.defaultThemeId && data?.defaultLayoutStyleId) {
            latestFromRtdb = {
              defaultThemeId: data.defaultThemeId,
              defaultLayoutStyleId: data.defaultLayoutStyleId,
              updatedBy: data.updatedBy,
            };
          } else {
            latestFromRtdb = null;
          }
          emitBest();
        },
        () => {
          // RTDB unavailable or denied — fall back cleanly to Firestore
        }
      );
    } catch {
      // ignore RTDB setup errors
    }
  }

  const fsRef = doc(db, 'platformSettings', 'appearance');
  const unsubFs = onSnapshot(
    fsRef,
    (snap) => {
      if (!snap.exists()) {
        latestFromFs = null;
        emitBest();
        return;
      }
      const data = snap.data() as {
        defaultThemeId?: string;
        defaultLayoutStyleId?: string;
        updatedBy?: string;
      };
      if (data.defaultThemeId && data.defaultLayoutStyleId) {
        latestFromFs = {
          defaultThemeId: data.defaultThemeId,
          defaultLayoutStyleId: data.defaultLayoutStyleId,
          updatedBy: data.updatedBy,
        };
      } else {
        latestFromFs = null;
      }
      emitBest();
    },
    () => {
      // Firestore quota/offline — keep RTDB value intact
      if (!latestFromRtdb) onData(null);
    }
  );

  return () => {
    unsubRtdb();
    unsubFs();
  };
}

export async function saveAppearanceDefaults(cfg: SiteAppearanceDefaults): Promise<void> {
  assertAuthorizedAdminSession();
  const safeThemeId = cfg.defaultThemeId.trim().slice(0, 48);
  const safeLayoutId = cfg.defaultLayoutStyleId.trim().slice(0, 48);
  const safeUpdatedBy = cfg.updatedBy ? cfg.updatedBy.trim().slice(0, 128) : undefined;
  const payload = {
    id: 'appearance',
    defaultThemeId: safeThemeId,
    defaultLayoutStyleId: safeLayoutId,
    ...(safeUpdatedBy ? { updatedBy: safeUpdatedBy } : {}),
    updatedAtIso: new Date().toISOString(),
  };

  let rtdbSaved = false;
  if (rtdb) {
    try {
      await rtdbSet(rtdbRef(rtdb, 'platformSettings/appearance'), payload);
      rtdbSaved = true;
    } catch (err) {
      console.warn('[Prepskm] RTDB appearance defaults write failed:', err);
    }
  }

  try {
    await setDoc(doc(db, 'platformSettings', 'appearance'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (!rtdbSaved) {
      handleFirestoreError(err, OperationType.WRITE, 'platformSettings/appearance');
    }
  }
}

export async function syncJeeConciseNotesToFirestore(): Promise<void> {
  try {
    await saveSection(CONCISE_NOTES_SECTION, false);
    for (const ch of JEE_2027_PCM_CHAPTERS) {
      await saveChapter(ch, false);
    }
    for (const ch of JEE_CONCISE_CHAPTERS) {
      await saveChapter(ch, false);
    }
    for (const m of JEE_CONCISE_MATERIALS) {
      await saveMaterial(m, false);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'syncJeeConciseNotes');
  }
}

export async function seedStarterCurriculumToFirestore(): Promise<void> {
  try {
    for (const cg of STARTER_CLASS_GROUPS) {
      await saveClassGroup(cg, false);
    }
    for (const s of STARTER_SUBJECTS) {
      await saveSubject(s, false);
    }
    for (const sec of STARTER_SECTIONS) {
      await saveSection(sec, false);
    }
    for (const ch of STARTER_CHAPTERS) {
      await saveChapter(ch, false);
    }
    for (const m of STARTER_MATERIALS) {
      await saveMaterial(m, false);
    }
    for (const l of STARTER_LECTURES) {
      await saveLecture(l, false);
    }
    for (const t of STARTER_TESTS) {
      const qs = STARTER_QUESTIONS.filter((q) => q.testId === t.id);
      await saveMockTestWithQuestions(t, qs, false);
    }
    await syncJeeConciseNotesToFirestore();
    await saveIqSettings(DEFAULT_IQ_CONFIG);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedStarterCurriculum');
  }
}
