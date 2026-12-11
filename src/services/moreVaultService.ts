import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  onValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
} from 'firebase/database';
import { db, rtdb } from '../firebase/config';
import {
  MAX_SERVER_PDF_BYTES,
  uploadPdfToFirebaseStorage,
} from '../utils/serverPdfUpload';
import {
  createVaultNodeId,
  ensureDefaultGuessPaperFolder,
  type MoreVaultNode,
} from '../utils/moreVaultTree';
import { diffVaultNodeSnapshots } from '../utils/adminBuddyHistory';

const RTDB_MORE_NODES_PATH = 'moreNodes';
const FIRESTORE_MORE_NODES_COLLECTION = 'moreNodes';
const LOCAL_CACHE_KEY = 'prepskm_more_vault_nodes_v1';

function sanitizeRtdbKey(id: string): string {
  return id.replace(/[.#$/\[\]]/g, '_').slice(0, 128);
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /quota\s+limit\s+exceeded|quota\s+exceeded|resource[-_ ]exhausted/i.test(msg);
}

export function loadCachedMoreVaultNodes(): MoreVaultNode[] {
  if (typeof window === 'undefined') return ensureDefaultGuessPaperFolder([]);
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return ensureDefaultGuessPaperFolder([]);
    const parsed = JSON.parse(raw) as MoreVaultNode[];
    if (!Array.isArray(parsed)) return ensureDefaultGuessPaperFolder([]);
    return ensureDefaultGuessPaperFolder(parsed);
  } catch {
    return ensureDefaultGuessPaperFolder([]);
  }
}

export function saveCachedMoreVaultNodes(nodes: MoreVaultNode[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(nodes));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeNodeFromStore(raw: Record<string, unknown>, fallbackId: string): MoreVaultNode | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : fallbackId;
  const kind = raw.kind === 'file' ? 'file' : raw.kind === 'folder' ? 'folder' : null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!id || !kind || !name) return null;

  const createdAt =
    typeof raw.createdAt === 'string'
      ? raw.createdAt
      : typeof raw.createdAtIso === 'string'
        ? raw.createdAtIso
        : new Date().toISOString();
  const updatedAt =
    typeof raw.updatedAt === 'string'
      ? raw.updatedAt
      : typeof raw.updatedAtIso === 'string'
        ? raw.updatedAtIso
        : createdAt;

  return {
    id,
    kind,
    name,
    parentId: typeof raw.parentId === 'string' && raw.parentId.trim() ? raw.parentId.trim() : null,
    description: typeof raw.description === 'string' ? raw.description : '',
    ...(typeof raw.fileUrl === 'string' && raw.fileUrl ? { fileUrl: raw.fileUrl } : {}),
    ...(typeof raw.fileName === 'string' && raw.fileName ? { fileName: raw.fileName } : {}),
    ...(typeof raw.fileSizeBytes === 'number' ? { fileSizeBytes: raw.fileSizeBytes } : {}),
    ...(typeof raw.mimeType === 'string' && raw.mimeType ? { mimeType: raw.mimeType } : {}),
    ...(typeof raw.storagePath === 'string' && raw.storagePath ? { storagePath: raw.storagePath } : {}),
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 10,
    createdAt,
    updatedAt,
    ...(typeof raw.createdBy === 'string' && raw.createdBy ? { createdBy: raw.createdBy } : {}),
    ...(raw.isSystemSeed === true ? { isSystemSeed: true } : {}),
  };
}

export function subscribeMoreVaultNodes(
  onData: (nodes: MoreVaultNode[]) => void
): () => void {
  let rtdbNodes: MoreVaultNode[] = [];
  let firestoreNodes: MoreVaultNode[] = [];
  let hasRtdbSnapshot = false;
  let hasFirestoreSnapshot = false;

  const emitMerged = () => {
    const mergedMap = new Map<string, MoreVaultNode>();
    for (const n of firestoreNodes) mergedMap.set(n.id, n);
    // Prefer RTDB if newer or when Firestore quota is exhausted
    for (const n of rtdbNodes) {
      const existing = mergedMap.get(n.id);
      if (!existing || (n.updatedAt || '') >= (existing.updatedAt || '')) {
        mergedMap.set(n.id, n);
      }
    }
    const base =
      hasRtdbSnapshot || hasFirestoreSnapshot
        ? Array.from(mergedMap.values())
        : loadCachedMoreVaultNodes();
    const ensured = ensureDefaultGuessPaperFolder(base);
    saveCachedMoreVaultNodes(ensured);
    onData(ensured);
  };

  // Emit cached immediately so UI renders Guess Paper with zero delay
  onData(loadCachedMoreVaultNodes());

  const unsubs: Array<() => void> = [];

  if (rtdb) {
    const nodeRef = rtdbRef(rtdb, RTDB_MORE_NODES_PATH);
    const unsubRtdb = onValue(
      nodeRef,
      (snapshot) => {
        hasRtdbSnapshot = true;
        const val = snapshot.val() as Record<string, Record<string, unknown>> | null;
        if (!val || typeof val !== 'object') {
          rtdbNodes = [];
        } else {
          const parsed: MoreVaultNode[] = [];
          for (const [key, item] of Object.entries(val)) {
            if (!item || typeof item !== 'object') continue;
            const norm = normalizeNodeFromStore(item, key);
            if (norm) parsed.push(norm);
          }
          rtdbNodes = parsed;
        }
        emitMerged();
      },
      (err) => {
        console.warn('[MoreVault] RTDB subscription skipped:', err.message);
      }
    );
    unsubs.push(unsubRtdb);
  }

  try {
    const unsubFs = onSnapshot(
      collection(db, FIRESTORE_MORE_NODES_COLLECTION),
      (snap) => {
        hasFirestoreSnapshot = true;
        const parsed: MoreVaultNode[] = [];
        snap.forEach((docSnap) => {
          const norm = normalizeNodeFromStore(
            docSnap.data() as Record<string, unknown>,
            docSnap.id
          );
          if (norm) parsed.push(norm);
        });
        firestoreNodes = parsed;
        emitMerged();
      },
      (err) => {
        console.warn('[MoreVault] Firestore subscription fallback active:', err.message);
      }
    );
    unsubs.push(unsubFs);
  } catch {
    // fallback silently to RTDB + local cache
  }

  return () => {
    for (const unsub of unsubs) {
      try {
        unsub();
      } catch {
        // ignore cleanup error
      }
    }
  };
}

export async function saveMoreVaultNode(node: MoreVaultNode): Promise<{
  savedToRtdb: boolean;
  savedToFirestore: boolean;
}> {
  const cleanPayload: Record<string, unknown> = {
    id: node.id,
    kind: node.kind,
    name: node.name,
    parentId: node.parentId ?? '',
    description: node.description || '',
    order: typeof node.order === 'number' ? node.order : 10,
    createdAtIso: node.createdAt || new Date().toISOString(),
    updatedAtIso: node.updatedAt || new Date().toISOString(),
    ...(node.fileUrl ? { fileUrl: node.fileUrl } : {}),
    ...(node.fileName ? { fileName: node.fileName } : {}),
    ...(typeof node.fileSizeBytes === 'number' ? { fileSizeBytes: node.fileSizeBytes } : {}),
    ...(node.mimeType ? { mimeType: node.mimeType } : {}),
    ...(node.storagePath ? { storagePath: node.storagePath } : {}),
    ...(node.createdBy ? { createdBy: node.createdBy } : {}),
    ...(node.isSystemSeed ? { isSystemSeed: true } : {}),
  };

  let savedToRtdb = false;
  if (rtdb) {
    try {
      await rtdbSet(
        rtdbRef(rtdb, `${RTDB_MORE_NODES_PATH}/${sanitizeRtdbKey(node.id)}`),
        cleanPayload
      );
      savedToRtdb = true;
    } catch (err) {
      console.warn('[MoreVault] RTDB save failed:', err);
    }
  }

  let savedToFirestore = false;
  try {
    await setDoc(
      doc(db, FIRESTORE_MORE_NODES_COLLECTION, node.id),
      {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    savedToFirestore = true;
  } catch (err) {
    if (!isQuotaError(err) && !savedToRtdb) {
      console.warn('[MoreVault] Firestore save failed:', err);
    }
  }

  return { savedToRtdb, savedToFirestore };
}

export async function deleteMoreVaultNodes(nodeIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(nodeIds.filter((id) => Boolean(id && id.trim()))));
  if (uniqueIds.length === 0) return;

  await Promise.allSettled(
    uniqueIds.flatMap((id) => {
      const tasks: Array<Promise<unknown>> = [];
      if (rtdb) {
        tasks.push(rtdbRemove(rtdbRef(rtdb, `${RTDB_MORE_NODES_PATH}/${sanitizeRtdbKey(id)}`)));
      }
      tasks.push(deleteDoc(doc(db, FIRESTORE_MORE_NODES_COLLECTION, id)));
      return tasks;
    })
  );
}

export async function syncMoreVaultSnapshotDiff(
  prevNodes: MoreVaultNode[],
  nextNodes: MoreVaultNode[]
): Promise<void> {
  const { toUpsert, toDeleteIds } = diffVaultNodeSnapshots(prevNodes, nextNodes);
  await Promise.allSettled([
    ...toUpsert.map((node) => saveMoreVaultNode(node)),
    deleteMoreVaultNodes(toDeleteIds),
  ]);
}

export async function uploadPdfToMoreFolder(params: {
  file: File;
  title?: string;
  parentId: string | null;
  description?: string;
  uploadedBy?: string;
  onProgress?: (percent: number) => void;
}): Promise<MoreVaultNode> {
  const { file, parentId, description, uploadedBy, onProgress } = params;
  if (file.size === 0) {
    throw new Error('Selected PDF file is empty (0 bytes).');
  }
  if (file.size > MAX_SERVER_PDF_BYTES) {
    throw new Error(
      `PDF is ${(file.size / (1024 * 1024)).toFixed(1)} MB (maximum supported size is 50 MB).`
    );
  }

  const cleanTitle =
    params.title?.trim() ||
    file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() ||
    'Untitled PDF';

  const nodeId = createVaultNodeId('file', cleanTitle);
  onProgress?.(6);

  const { downloadUrl, storagePath } = await uploadPdfToFirebaseStorage({
    file,
    subjectId: 'more-vault',
    chapterId: parentId || 'root',
    materialId: nodeId,
    title: cleanTitle,
    onProgress,
  });

  onProgress?.(92);
  const nowIso = new Date().toISOString();
  const node: MoreVaultNode = {
    id: nodeId,
    kind: 'file',
    name: cleanTitle.slice(0, 160),
    parentId: parentId || null,
    description: description?.trim().slice(0, 300) || '',
    fileUrl: downloadUrl,
    fileName: file.name,
    fileSizeBytes: file.size,
    mimeType: 'application/pdf',
    storagePath,
    order: 100,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: uploadedBy || 'admin',
  };

  await saveMoreVaultNode(node);
  onProgress?.(100);
  return node;
}
