import JSZip from 'jszip';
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
import { saveMockTestWithQuestions } from './firestoreService';
import {
  importValidatedQuestionBankBundle,
  inspectQuestionBankZipFile,
} from './questionBankService';
import {
  createVaultNodeId,
  ensureDefaultVaultFolders,
  ensureNestedFolderPath,
  getNodePathLabel,
  type MoreVaultNode,
  type MoreVaultNodeKind,
} from '../utils/moreVaultTree';
import {
  buildMockTestFromBankQuestions,
  parseMoreVaultZipPlan,
  type VaultZipImportPlan,
  type ZipMockBundleItem,
} from '../utils/moreVaultZipParser';
import {
  diffVaultNodeSnapshots,
  type AdminTaskStepLog,
} from '../utils/adminBuddyHistory';
import type { MockTestRecord } from '../types';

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
  if (typeof window === 'undefined') return ensureDefaultVaultFolders([]);
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return ensureDefaultVaultFolders([]);
    const parsed = JSON.parse(raw) as MoreVaultNode[];
    if (!Array.isArray(parsed)) return ensureDefaultVaultFolders([]);
    return ensureDefaultVaultFolders(parsed);
  } catch {
    return ensureDefaultVaultFolders([]);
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

function parseNodeKind(raw: unknown): MoreVaultNodeKind | null {
  if (raw === 'folder' || raw === 'file' || raw === 'mock' || raw === 'row') {
    return raw;
  }
  return null;
}

function normalizeNodeFromStore(
  raw: Record<string, unknown>,
  fallbackId: string
): MoreVaultNode | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : fallbackId;
  const kind = parseNodeKind(raw.kind);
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
    rowId: typeof raw.rowId === 'string' && raw.rowId.trim() ? raw.rowId.trim() : null,
    description: typeof raw.description === 'string' ? raw.description : '',
    ...(typeof raw.fileUrl === 'string' && raw.fileUrl ? { fileUrl: raw.fileUrl } : {}),
    ...(typeof raw.fileName === 'string' && raw.fileName ? { fileName: raw.fileName } : {}),
    ...(typeof raw.fileSizeBytes === 'number' ? { fileSizeBytes: raw.fileSizeBytes } : {}),
    ...(typeof raw.mimeType === 'string' && raw.mimeType ? { mimeType: raw.mimeType } : {}),
    ...(typeof raw.storagePath === 'string' && raw.storagePath ? { storagePath: raw.storagePath } : {}),
    ...(typeof raw.mockTestId === 'string' && raw.mockTestId ? { mockTestId: raw.mockTestId } : {}),
    ...(typeof raw.mockSlug === 'string' && raw.mockSlug ? { mockSlug: raw.mockSlug } : {}),
    ...(typeof raw.mockQuestionCount === 'number' ? { mockQuestionCount: raw.mockQuestionCount } : {}),
    ...(typeof raw.mockDurationMinutes === 'number'
      ? { mockDurationMinutes: raw.mockDurationMinutes }
      : {}),
    ...(typeof raw.mockExamLabel === 'string' && raw.mockExamLabel
      ? { mockExamLabel: raw.mockExamLabel }
      : {}),
    ...(typeof raw.mockSubjectLabel === 'string' && raw.mockSubjectLabel
      ? { mockSubjectLabel: raw.mockSubjectLabel }
      : {}),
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
    const ensured = ensureDefaultVaultFolders(base);
    saveCachedMoreVaultNodes(ensured);
    onData(ensured);
  };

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
    rowId: node.rowId ?? '',
    description: node.description || '',
    order: typeof node.order === 'number' ? node.order : 10,
    createdAtIso: node.createdAt || new Date().toISOString(),
    updatedAtIso: node.updatedAt || new Date().toISOString(),
    ...(node.fileUrl ? { fileUrl: node.fileUrl } : {}),
    ...(node.fileName ? { fileName: node.fileName } : {}),
    ...(typeof node.fileSizeBytes === 'number' ? { fileSizeBytes: node.fileSizeBytes } : {}),
    ...(node.mimeType ? { mimeType: node.mimeType } : {}),
    ...(node.storagePath ? { storagePath: node.storagePath } : {}),
    ...(node.mockTestId ? { mockTestId: node.mockTestId } : {}),
    ...(node.mockSlug ? { mockSlug: node.mockSlug } : {}),
    ...(typeof node.mockQuestionCount === 'number' ? { mockQuestionCount: node.mockQuestionCount } : {}),
    ...(typeof node.mockDurationMinutes === 'number'
      ? { mockDurationMinutes: node.mockDurationMinutes }
      : {}),
    ...(node.mockExamLabel ? { mockExamLabel: node.mockExamLabel } : {}),
    ...(node.mockSubjectLabel ? { mockSubjectLabel: node.mockSubjectLabel } : {}),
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
  rowId?: string | null;
  description?: string;
  uploadedBy?: string;
  onProgress?: (percent: number) => void;
}): Promise<MoreVaultNode> {
  const { file, parentId, rowId, description, uploadedBy, onProgress } = params;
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
    rowId: rowId || null,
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

export interface InspectedMoreZip {
  fileName: string;
  fileSizeBytes: number;
  zip: JSZip;
  plan: VaultZipImportPlan;
}

export async function inspectMoreVaultZipFile(
  file: File,
  options: { stripSingleRootWrapper?: boolean } = {}
): Promise<InspectedMoreZip> {
  if (!file.name.toLowerCase().endsWith('.zip')) {
    throw new Error(`"${file.name}" is not a .zip archive.`);
  }
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).map((entry) => ({
    path: entry.name,
    isDir: entry.dir,
  }));
  const plan = parseMoreVaultZipPlan(entries, {
    zipFileName: file.name,
    stripSingleRootWrapper: options.stripSingleRootWrapper ?? false,
  });
  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    zip,
    plan,
  };
}

async function publishMockTestBundleFromSubZip(params: {
  bundleFile: File;
  customTitle?: string;
  durationMinutes?: number;
  uploadedBy?: string;
  onStatus?: (label: string, percent: number) => void;
}): Promise<MockTestRecord> {
  const inspected = await inspectQuestionBankZipFile(params.bundleFile);
  if (!inspected.ok) {
    throw new Error(inspected.errors[0] || 'Invalid Mock Test ZIP bundle.');
  }

  const uploadRes = await importValidatedQuestionBankBundle({
    handle: inspected.handle,
    uploadedBy: params.uploadedBy || 'admin',
    onProgress: (p) => {
      params.onStatus?.(
        p.phase === 'uploading-images'
          ? `Uploading question images (${p.uploadedImages}/${p.totalImages})`
          : `Saving question bank (${p.writtenDocs}/${p.totalDocs})`,
        Math.min(82, Math.round(p.percent * 0.82))
      );
    },
  });

  params.onStatus?.('Publishing playable CBT Mock Test...', 88);
  const { test, testQuestions } = buildMockTestFromBankQuestions({
    bankMeta: uploadRes.bankMeta,
    questions: uploadRes.questions,
    customTitle: params.customTitle,
    durationMinutes: params.durationMinutes,
  });

  await saveMockTestWithQuestions(test, testQuestions, false, (savedCount, total) => {
    const pct = 88 + Math.round((savedCount / Math.max(1, total)) * 10);
    params.onStatus?.(`Publishing questions (${savedCount}/${total})`, pct);
  });

  params.onStatus?.('Mock Test ready!', 100);
  return test;
}

async function extractSubBundleAsZipFile(
  parentZip: JSZip,
  bundleItem: ZipMockBundleItem,
  strippedWrapperName: string | null
): Promise<File> {
  const subZip = new JSZip();
  const fullPrefix = strippedWrapperName
    ? `${strippedWrapperName}/${bundleItem.bundleRootPrefix}`
    : bundleItem.bundleRootPrefix;

  for (const [entryPath, entry] of Object.entries(parentZip.files)) {
    if (entry.dir) continue;
    if (fullPrefix && !entryPath.startsWith(fullPrefix)) continue;
    const rel = fullPrefix ? entryPath.slice(fullPrefix.length) : entryPath;
    if (!rel || rel.includes('__MACOSX/')) continue;
    const data = await entry.async('uint8array');
    subZip.file(rel, data);
  }

  const blob = await subZip.generateAsync({ type: 'blob' });
  return new File([blob], `${bundleItem.suggestedTitle}.zip`, { type: 'application/zip' });
}

export async function importSingleMockZipToMoreFolder(params: {
  file: File;
  parentId: string | null;
  rowId?: string | null;
  customTitle?: string;
  durationMinutes?: number;
  uploadedBy?: string;
  onProgress?: (label: string, percent: number) => void;
}): Promise<{ mockNode: MoreVaultNode; mockTest: MockTestRecord }> {
  const mockTest = await publishMockTestBundleFromSubZip({
    bundleFile: params.file,
    customTitle: params.customTitle,
    durationMinutes: params.durationMinutes,
    uploadedBy: params.uploadedBy,
    onStatus: params.onProgress,
  });

  const nowIso = new Date().toISOString();
  const mockNode: MoreVaultNode = {
    id: createVaultNodeId('mock', mockTest.title),
    kind: 'mock',
    name: mockTest.title,
    parentId: params.parentId || null,
    rowId: params.rowId || null,
    description: mockTest.seoDescription || `${mockTest.totalQuestions} Qs · ${mockTest.durationMinutes} min CBT Mock Test`,
    mockTestId: mockTest.id,
    mockSlug: mockTest.slug || mockTest.id,
    mockQuestionCount: mockTest.totalQuestions,
    mockDurationMinutes: mockTest.durationMinutes,
    mockExamLabel: mockTest.examCategory || mockTest.examType || 'CBT Mock',
    mockSubjectLabel: mockTest.syllabus?.[0]?.subject || '',
    order: 50,
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: params.uploadedBy || 'admin',
  };

  await saveMoreVaultNode(mockNode);
  return { mockNode, mockTest };
}

export interface NestedZipImportProgress {
  percent: number;
  statusLabel: string;
  completedItems: number;
  totalItems: number;
}

export interface NestedZipImportResult {
  nextNodes: MoreVaultNode[];
  createdFoldersCount: number;
  uploadedPdfsCount: number;
  importedMocksCount: number;
  skippedFilesCount: number;
  stepLogs: AdminTaskStepLog[];
}

/**
 * Unpacks a multi-folder `.zip` directly into `baseParentId` (and optional `targetRowId`)
 * preserving EVERY nested folder hierarchy exactly as structured inside the ZIP archive.
 * Supports nested PDFs, nested CBT Mock Test bundles (`questions.json` + `images/*`), or both!
 */
export async function importNestedZipArchiveToVault(params: {
  file: File;
  baseParentId: string | null;
  targetRowId?: string | null;
  stripSingleRootWrapper?: boolean;
  existingNodes: MoreVaultNode[];
  uploadedBy?: string;
  onProgress?: (progress: NestedZipImportProgress) => void;
  onIntermediateNodes?: (nodes: MoreVaultNode[]) => void;
}): Promise<NestedZipImportResult> {
  const inspected = await inspectMoreVaultZipFile(params.file, {
    stripSingleRootWrapper: params.stripSingleRootWrapper ?? false,
  });
  const { zip, plan } = inspected;

  const totalWorkUnits =
    plan.folderPaths.length + plan.pdfItems.length + plan.mockBundles.length;

  if (totalWorkUnits === 0) {
    throw new Error(
      `No folders, PDFs, or CBT Mock Test bundles were found inside "${params.file.name}".`
    );
  }

  let workingNodes = [...params.existingNodes];
  const stepLogs: AdminTaskStepLog[] = [];
  let completedUnits = 0;
  let createdFoldersCount = 0;
  let uploadedPdfsCount = 0;
  let importedMocksCount = 0;

  const report = (statusLabel: string) => {
    const percent = Math.max(
      4,
      Math.min(99, Math.round((completedUnits / Math.max(1, totalWorkUnits)) * 100))
    );
    params.onProgress?.({
      percent,
      statusLabel,
      completedItems: completedUnits,
      totalItems: totalWorkUnits,
    });
  };

  // Step 1: Recreate all nested folders in exact shallow -> deep order
  for (let i = 0; i < plan.folderPaths.length; i++) {
    const chain = plan.folderPaths[i];
    report(`Creating folder: ${chain.join(' / ')}`);
    const ensured = ensureNestedFolderPath(workingNodes, params.baseParentId, chain, {
      topLevelRowId: params.targetRowId ?? null,
      actorEmail: params.uploadedBy || 'admin',
    });
    workingNodes = ensured.nextNodes;
    for (const created of ensured.createdFolders) {
      await saveMoreVaultNode(created);
      createdFoldersCount += 1;
    }
    if (ensured.createdFolders.length > 0) {
      params.onIntermediateNodes?.(workingNodes);
      stepLogs.push({
        id: `zip-f-${Date.now().toString(36)}-${i}`,
        stepNumber: stepLogs.length + 1,
        title: `Created folder "${chain.join(' / ')}"`,
        actionType: 'create_folder',
        status: 'done',
        detail: `Preserved from ${params.file.name}`,
      });
    }
    completedUnits += 1;
  }

  // Step 2: Upload every PDF into its exact nested folder path
  for (let i = 0; i < plan.pdfItems.length; i++) {
    const item = plan.pdfItems[i];
    const folderEnsured = ensureNestedFolderPath(
      workingNodes,
      params.baseParentId,
      item.folderSegments,
      {
        topLevelRowId: params.targetRowId ?? null,
        actorEmail: params.uploadedBy || 'admin',
      }
    );
    workingNodes = folderEnsured.nextNodes;
    const destParentId = folderEnsured.leafFolderId;
    const itemRowId = item.folderSegments.length === 0 ? params.targetRowId ?? null : null;

    const entry = zip.file(item.zipEntryPath);
    if (!entry) {
      completedUnits += 1;
      continue;
    }

    report(
      `Uploading PDF (${i + 1}/${plan.pdfItems.length}): ${
        item.folderSegments.length > 0 ? `${item.folderSegments.join(' / ')} / ` : ''
      }${item.fileName}`
    );

    const blob = await entry.async('blob');
    const pdfFile = new File([blob], item.fileName, { type: 'application/pdf' });
    const uploadedNode = await uploadPdfToMoreFolder({
      file: pdfFile,
      title: item.cleanTitle,
      parentId: destParentId,
      rowId: itemRowId,
      uploadedBy: params.uploadedBy || 'admin',
    });

    workingNodes = [...workingNodes, uploadedNode];
    params.onIntermediateNodes?.(workingNodes);
    uploadedPdfsCount += 1;
    completedUnits += 1;

    stepLogs.push({
      id: `zip-pdf-${Date.now().toString(36)}-${i}`,
      stepNumber: stepLogs.length + 1,
      title: `Uploaded PDF "${uploadedNode.name}"`,
      actionType: 'upload_pdf',
      status: 'done',
      detail: `Saved to ${getNodePathLabel(workingNodes, destParentId)}`,
    });
  }

  // Step 3: Import every detected CBT Mock Test bundle into its exact nested folder
  for (let i = 0; i < plan.mockBundles.length; i++) {
    const bundleItem = plan.mockBundles[i];
    const folderEnsured = ensureNestedFolderPath(
      workingNodes,
      params.baseParentId,
      bundleItem.folderSegments,
      {
        topLevelRowId: params.targetRowId ?? null,
        actorEmail: params.uploadedBy || 'admin',
      }
    );
    workingNodes = folderEnsured.nextNodes;
    const destParentId = folderEnsured.leafFolderId;
    const itemRowId = bundleItem.folderSegments.length === 0 ? params.targetRowId ?? null : null;

    report(`Importing Mock Test (${i + 1}/${plan.mockBundles.length}): ${bundleItem.suggestedTitle}`);
    const subZipFile = await extractSubBundleAsZipFile(
      zip,
      bundleItem,
      plan.strippedWrapperName
    );

    const { mockNode } = await importSingleMockZipToMoreFolder({
      file: subZipFile,
      parentId: destParentId,
      rowId: itemRowId,
      customTitle: bundleItem.suggestedTitle,
      uploadedBy: params.uploadedBy || 'admin',
      onProgress: (label) => report(`${bundleItem.suggestedTitle}: ${label}`),
    });

    workingNodes = [...workingNodes, mockNode];
    params.onIntermediateNodes?.(workingNodes);
    importedMocksCount += 1;
    completedUnits += 1;

    stepLogs.push({
      id: `zip-mock-${Date.now().toString(36)}-${i}`,
      stepNumber: stepLogs.length + 1,
      title: `Imported CBT Mock "${mockNode.name}"`,
      actionType: 'link_mock_test',
      status: 'done',
      detail: `Saved to ${getNodePathLabel(workingNodes, destParentId)}`,
    });
  }

  params.onProgress?.({
    percent: 100,
    statusLabel: 'ZIP import completed!',
    completedItems: totalWorkUnits,
    totalItems: totalWorkUnits,
  });

  return {
    nextNodes: workingNodes,
    createdFoldersCount,
    uploadedPdfsCount,
    importedMocksCount,
    skippedFilesCount: plan.skippedFiles.length,
    stepLogs,
  };
}
