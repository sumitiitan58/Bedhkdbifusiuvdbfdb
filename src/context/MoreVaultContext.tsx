import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { isAuthorizedAdminEmail } from '../utils/cohortSync';
import { THEMES, type ThemeId } from '../config/themes';
import { LAYOUT_STYLES, type LayoutStyleId } from '../config/layoutStyles';
import {
  applyVaultAction,
  ensureDefaultVaultFolders,
  getNodePathLabel,
  serializeVaultTreeForAi,
  type AdminBuddyAction,
  type MoreVaultNode,
} from '../utils/moreVaultTree';
import {
  cloneVaultNodes,
  createAdminHistoryState,
  detectInstantLocalCommand,
  popRedoTransaction,
  popUndoTransaction,
  pushAdminTransaction,
  type AdminHistoryState,
  type AdminTaskStepLog,
  type AdminTaskTransaction,
  type AppearanceSnapshot,
} from '../utils/adminBuddyHistory';
import {
  importNestedZipArchiveToVault,
  importSingleMockZipToMoreFolder,
  loadCachedMoreVaultNodes,
  saveCachedMoreVaultNodes,
  saveMoreVaultNode,
  subscribeMoreVaultNodes,
  syncMoreVaultSnapshotDiff,
  uploadPdfToMoreFolder,
  type NestedZipImportProgress,
} from '../services/moreVaultService';
import { requestAdminAiBuddyPlan } from '../services/geminiClient';
import type { MockTestRecord } from '../types';

export interface ActiveBuddyRun {
  id: string;
  command: string;
  summary: string;
  steps: AdminTaskStepLog[];
  running: boolean;
  error?: string;
  provider?: string;
}

interface MoreVaultContextValue {
  nodes: MoreVaultNode[];
  loading: boolean;
  isAuthorizedAdmin: boolean;
  historyState: AdminHistoryState;
  canUndo: boolean;
  canRedo: boolean;
  activeRun: ActiveBuddyRun | null;
  busy: boolean;
  createRow: (params: {
    name: string;
    parentId: string | null;
    description?: string;
  }) => Promise<{ ok: boolean; message: string; nodeId?: string }>;
  createFolder: (params: {
    name: string;
    parentId: string | null;
    rowId?: string | null;
    description?: string;
  }) => Promise<{ ok: boolean; message: string; nodeId?: string }>;
  uploadPdfsToFolder: (params: {
    files: File[];
    parentId: string | null;
    rowId?: string | null;
    customTitle?: string;
    description?: string;
    onProgress?: (percent: number, fileName: string) => void;
  }) => Promise<{ ok: boolean; message: string; uploadedCount: number }>;
  addPdfLinkToFolder: (params: {
    title: string;
    fileUrl: string;
    parentId: string | null;
    rowId?: string | null;
    description?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  linkExistingMockTestToFolder: (params: {
    mockTest: MockTestRecord;
    parentId: string | null;
    rowId?: string | null;
  }) => Promise<{ ok: boolean; message: string }>;
  importMockZipToFolder: (params: {
    file: File;
    parentId: string | null;
    rowId?: string | null;
    customTitle?: string;
    durationMinutes?: number;
    onProgress?: (label: string, percent: number) => void;
  }) => Promise<{ ok: boolean; message: string }>;
  importNestedZipToFolder: (params: {
    files: File[];
    parentId: string | null;
    rowId?: string | null;
    stripSingleRootWrapper?: boolean;
    onProgress?: (progress: NestedZipImportProgress & { fileName: string }) => void;
  }) => Promise<{ ok: boolean; message: string }>;
  renameNode: (nodeId: string, newName: string) => Promise<{ ok: boolean; message: string }>;
  moveNode: (
    nodeId: string,
    targetParentId: string | null,
    targetRowId?: string | null
  ) => Promise<{ ok: boolean; message: string }>;
  deleteNode: (nodeId: string) => Promise<{ ok: boolean; message: string }>;
  runAiBuddyCommand: (
    instruction: string,
    currentFolderId: string | null
  ) => Promise<{ ok: boolean; summary: string }>;
  undoLastTask: () => Promise<{ ok: boolean; message: string }>;
  redoLastTask: () => Promise<{ ok: boolean; message: string }>;
  clearActiveRun: () => void;
}

const MoreVaultContext = createContext<MoreVaultContextValue | null>(null);

const VALID_THEME_IDS = new Set<string>(THEMES.map((t) => t.id));
const VALID_LAYOUT_IDS = new Set<string>(LAYOUT_STYLES.map((l) => l.id));

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function MoreVaultProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, isAdmin } = useAuth();
  const {
    siteDefaultTheme,
    siteDefaultLayoutStyle,
    saveSiteAppearanceDefaults,
  } = useTheme();

  const isAuthorizedAdmin = Boolean(
    isAdmin && isAuthorizedAdminEmail(firebaseUser?.email)
  );

  const [nodes, setNodes] = useState<MoreVaultNode[]>(() =>
    loadCachedMoreVaultNodes()
  );
  const [loading, setLoading] = useState(true);
  const [historyState, setHistoryState] = useState<AdminHistoryState>(() =>
    createAdminHistoryState()
  );
  const [activeRun, setActiveRun] = useState<ActiveBuddyRun | null>(null);
  const [busy, setBusy] = useState(false);

  const nodesRef = useRef<MoreVaultNode[]>(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  const historyRef = useRef<AdminHistoryState>(historyState);
  useEffect(() => {
    historyRef.current = historyState;
  }, [historyState]);

  useEffect(() => {
    const unsub = subscribeMoreVaultNodes((liveNodes) => {
      const ensured = ensureDefaultVaultFolders(liveNodes);
      setNodes(ensured);
      nodesRef.current = ensured;
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const commitLocalNodes = useCallback((nextNodes: MoreVaultNode[]) => {
    const ensured = ensureDefaultVaultFolders(nextNodes);
    nodesRef.current = ensured;
    setNodes(ensured);
    saveCachedMoreVaultNodes(ensured);
    return ensured;
  }, []);

  const assertAdmin = useCallback(() => {
    if (!isAuthorizedAdmin) {
      throw new Error(
        'Only authorized Admin accounts can modify folders, rows, mock tests, ZIP imports, or run Admin AI Buddy.'
      );
    }
  }, [isAuthorizedAdmin]);

  const createRow = useCallback(
    async (params: { name: string; parentId: string | null; description?: string }) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        {
          type: 'create_row',
          name: params.name,
          parentPathOrId: params.parentId,
          description: params.description,
        },
        {
          currentFolderId: params.parentId,
          actorEmail: firebaseUser?.email || 'admin',
        }
      );

      if (!result.ok) {
        return { ok: false, message: result.detail };
      }

      const nextNodes = commitLocalNodes(result.nextNodes);
      await syncMoreVaultSnapshotDiff(beforeNodes, nextNodes);

      const tx: AdminTaskTransaction = {
        id: `tx-row-${Date.now().toString(36)}`,
        command: `Create row "${params.name.trim()}"`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-row-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: `Create row "${params.name.trim()}"`,
            actionType: 'create_row',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail, nodeId: result.createdNodeId };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const createFolder = useCallback(
    async (params: {
      name: string;
      parentId: string | null;
      rowId?: string | null;
      description?: string;
    }) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        {
          type: 'create_folder',
          name: params.name,
          parentPathOrId: params.parentId,
          rowNameOrId: params.rowId ?? null,
          description: params.description,
        },
        {
          currentFolderId: params.parentId,
          actorEmail: firebaseUser?.email || 'admin',
        }
      );

      if (!result.ok) {
        return { ok: false, message: result.detail };
      }

      const nextNodes = commitLocalNodes(result.nextNodes);
      await syncMoreVaultSnapshotDiff(beforeNodes, nextNodes);

      const tx: AdminTaskTransaction = {
        id: `tx-${Date.now().toString(36)}`,
        command: `Create folder "${params.name.trim()}"`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-${Date.now().toString(36)}-1`,
            stepNumber: 1,
            title: `Create folder "${params.name.trim()}"`,
            actionType: 'create_folder',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail, nodeId: result.createdNodeId };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const uploadPdfsToFolder = useCallback(
    async (params: {
      files: File[];
      parentId: string | null;
      rowId?: string | null;
      customTitle?: string;
      description?: string;
      onProgress?: (percent: number, fileName: string) => void;
    }) => {
      assertAdmin();
      if (!params.files || params.files.length === 0) {
        return { ok: false, message: 'Please select at least one PDF file.', uploadedCount: 0 };
      }

      const beforeNodes = cloneVaultNodes(nodesRef.current);
      let workingNodes = cloneVaultNodes(beforeNodes);
      const stepLogs: AdminTaskStepLog[] = [];
      let uploadedCount = 0;

      setBusy(true);
      try {
        for (let i = 0; i < params.files.length; i++) {
          const file = params.files[i];
          const title =
            params.files.length === 1 && params.customTitle?.trim()
              ? params.customTitle.trim()
              : undefined;

          const uploadedNode = await uploadPdfToMoreFolder({
            file,
            title,
            parentId: params.parentId,
            rowId: params.rowId ?? null,
            description: params.description,
            uploadedBy: firebaseUser?.email || 'admin',
            onProgress: (pct) => params.onProgress?.(pct, file.name),
          });

          workingNodes = [...workingNodes, uploadedNode];
          commitLocalNodes(workingNodes);
          uploadedCount += 1;

          stepLogs.push({
            id: `st-up-${Date.now().toString(36)}-${i}`,
            stepNumber: i + 1,
            title: `Uploaded PDF "${uploadedNode.name}"`,
            actionType: 'upload_pdf',
            status: 'done',
            detail: `Saved to ${getNodePathLabel(workingNodes, params.parentId)}`,
          });
        }

        const folderLabel = getNodePathLabel(workingNodes, params.parentId);
        const summary = `Uploaded ${uploadedCount} PDF${uploadedCount === 1 ? '' : 's'} into ${folderLabel}.`;
        const tx: AdminTaskTransaction = {
          id: `tx-up-${Date.now().toString(36)}`,
          command: `Upload ${uploadedCount} PDF${uploadedCount === 1 ? '' : 's'} to ${folderLabel}`,
          summary,
          createdAt: new Date().toISOString(),
          source: 'manual',
          steps: stepLogs,
          beforeNodes,
          afterNodes: cloneVaultNodes(workingNodes),
        };
        setHistoryState((prev) => pushAdminTransaction(prev, tx));
        return { ok: true, message: summary, uploadedCount };
      } finally {
        setBusy(false);
      }
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const addPdfLinkToFolder = useCallback(
    async (params: {
      title: string;
      fileUrl: string;
      parentId: string | null;
      rowId?: string | null;
      description?: string;
    }) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        {
          type: 'add_pdf_link',
          title: params.title,
          fileUrl: params.fileUrl,
          parentPathOrId: params.parentId,
          rowNameOrId: params.rowId ?? null,
          description: params.description,
        },
        {
          currentFolderId: params.parentId,
          actorEmail: firebaseUser?.email || 'admin',
        }
      );

      if (!result.ok) {
        return { ok: false, message: result.detail };
      }

      const nextNodes = commitLocalNodes(result.nextNodes);
      const createdNode = nextNodes.find((n) => n.id === result.createdNodeId);
      if (createdNode) {
        await saveMoreVaultNode(createdNode);
      }

      const tx: AdminTaskTransaction = {
        id: `tx-link-${Date.now().toString(36)}`,
        command: `Add PDF link "${params.title.trim()}"`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-link-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: `Add PDF link "${params.title.trim()}"`,
            actionType: 'add_pdf_link',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const linkExistingMockTestToFolder = useCallback(
    async (params: {
      mockTest: MockTestRecord;
      parentId: string | null;
      rowId?: string | null;
    }) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        {
          type: 'link_mock_test',
          title: params.mockTest.title,
          mockTestId: params.mockTest.id,
          mockSlug: params.mockTest.slug || params.mockTest.id,
          mockQuestionCount: params.mockTest.totalQuestions,
          mockDurationMinutes: params.mockTest.durationMinutes,
          mockExamLabel: params.mockTest.examCategory || params.mockTest.examType || 'CBT Mock',
          mockSubjectLabel: params.mockTest.syllabus?.[0]?.subject || '',
          parentPathOrId: params.parentId,
          rowNameOrId: params.rowId ?? null,
          description:
            params.mockTest.seoDescription ||
            `${params.mockTest.totalQuestions} Questions · ${params.mockTest.durationMinutes} min NTA CBT Mock`,
        },
        {
          currentFolderId: params.parentId,
          actorEmail: firebaseUser?.email || 'admin',
        }
      );

      if (!result.ok) {
        return { ok: false, message: result.detail };
      }

      const nextNodes = commitLocalNodes(result.nextNodes);
      const createdNode = nextNodes.find((n) => n.id === result.createdNodeId);
      if (createdNode) {
        await saveMoreVaultNode(createdNode);
      }

      const tx: AdminTaskTransaction = {
        id: `tx-mk-${Date.now().toString(36)}`,
        command: `Add Mock Test "${params.mockTest.title}"`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-mk-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: result.detail,
            actionType: 'link_mock_test',
            status: 'done',
            detail: `Linked live CBT Mock (${params.mockTest.totalQuestions} Qs)`,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const importMockZipToFolder = useCallback(
    async (params: {
      file: File;
      parentId: string | null;
      rowId?: string | null;
      customTitle?: string;
      durationMinutes?: number;
      onProgress?: (label: string, percent: number) => void;
    }) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      setBusy(true);
      try {
        const { mockNode, mockTest } = await importSingleMockZipToMoreFolder({
          file: params.file,
          parentId: params.parentId,
          rowId: params.rowId ?? null,
          customTitle: params.customTitle,
          durationMinutes: params.durationMinutes,
          uploadedBy: firebaseUser?.email || 'admin',
          onProgress: params.onProgress,
        });

        const nextNodes = commitLocalNodes([...beforeNodes, mockNode]);
        const folderLabel = getNodePathLabel(nextNodes, params.parentId);
        const summary = `Imported CBT Mock Test "${mockTest.title}" (${mockTest.totalQuestions} Qs) into ${folderLabel}.`;

        const tx: AdminTaskTransaction = {
          id: `tx-mkzip-${Date.now().toString(36)}`,
          command: `Import Mock Test ZIP "${mockTest.title}"`,
          summary,
          createdAt: new Date().toISOString(),
          source: 'manual',
          steps: [
            {
              id: `st-mkzip-${Date.now().toString(36)}`,
              stepNumber: 1,
              title: `Imported "${mockTest.title}" into ${folderLabel}`,
              actionType: 'link_mock_test',
              status: 'done',
              detail: `${mockTest.totalQuestions} questions published to NTA CBT player.`,
            },
          ],
          beforeNodes,
          afterNodes: nextNodes,
        };
        setHistoryState((prev) => pushAdminTransaction(prev, tx));
        return { ok: true, message: summary };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Mock Test ZIP import failed.',
        };
      } finally {
        setBusy(false);
      }
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const importNestedZipToFolder = useCallback(
    async (params: {
      files: File[];
      parentId: string | null;
      rowId?: string | null;
      stripSingleRootWrapper?: boolean;
      onProgress?: (progress: NestedZipImportProgress & { fileName: string }) => void;
    }) => {
      assertAdmin();
      if (!params.files || params.files.length === 0) {
        return { ok: false, message: 'Please choose at least one .zip file.' };
      }

      const beforeNodes = cloneVaultNodes(nodesRef.current);
      let workingNodes = cloneVaultNodes(beforeNodes);
      const allSteps: AdminTaskStepLog[] = [];
      let totalFolders = 0;
      let totalPdfs = 0;
      let totalMocks = 0;

      setBusy(true);
      try {
        for (const file of params.files) {
          const res = await importNestedZipArchiveToVault({
            file,
            baseParentId: params.parentId,
            targetRowId: params.rowId ?? null,
            stripSingleRootWrapper: params.stripSingleRootWrapper ?? false,
            existingNodes: workingNodes,
            uploadedBy: firebaseUser?.email || 'admin',
            onProgress: (p) => params.onProgress?.({ ...p, fileName: file.name }),
            onIntermediateNodes: (intermediate) => {
              commitLocalNodes(intermediate);
            },
          });

          workingNodes = commitLocalNodes(res.nextNodes);
          totalFolders += res.createdFoldersCount;
          totalPdfs += res.uploadedPdfsCount;
          totalMocks += res.importedMocksCount;
          for (const st of res.stepLogs) {
            allSteps.push({ ...st, stepNumber: allSteps.length + 1 });
          }
        }

        const folderLabel = getNodePathLabel(workingNodes, params.parentId);
        const parts: string[] = [];
        if (totalFolders > 0) parts.push(`${totalFolders} folder${totalFolders === 1 ? '' : 's'}`);
        if (totalPdfs > 0) parts.push(`${totalPdfs} PDF${totalPdfs === 1 ? '' : 's'}`);
        if (totalMocks > 0) parts.push(`${totalMocks} Mock Test${totalMocks === 1 ? '' : 's'}`);
        const summary = `Imported ${parts.join(', ') || 'archive'} inside ${folderLabel} with exact folder structure preserved.`;

        const tx: AdminTaskTransaction = {
          id: `tx-zip-${Date.now().toString(36)}`,
          command: `Import ZIP (${params.files.map((f) => f.name).join(', ')}) into ${folderLabel}`,
          summary,
          createdAt: new Date().toISOString(),
          source: 'manual',
          steps: allSteps.slice(0, 40),
          beforeNodes,
          afterNodes: workingNodes,
        };
        setHistoryState((prev) => pushAdminTransaction(prev, tx));
        return { ok: true, message: summary };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Nested ZIP import failed.',
        };
      } finally {
        setBusy(false);
      }
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const renameNode = useCallback(
    async (nodeId: string, newName: string) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        { type: 'rename_node', targetNameOrId: nodeId, newName },
        { actorEmail: firebaseUser?.email || 'admin' }
      );
      if (!result.ok) return { ok: false, message: result.detail };

      const nextNodes = commitLocalNodes(result.nextNodes);
      await syncMoreVaultSnapshotDiff(beforeNodes, nextNodes);

      const tx: AdminTaskTransaction = {
        id: `tx-ren-${Date.now().toString(36)}`,
        command: `Rename item to "${newName.trim()}"`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-ren-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: result.detail,
            actionType: 'rename_node',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const moveNode = useCallback(
    async (nodeId: string, targetParentId: string | null, targetRowId?: string | null) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        {
          type: 'move_node',
          targetNameOrId: nodeId,
          destinationFolderNameOrId: targetParentId,
          destinationRowNameOrId: targetRowId ?? null,
        },
        { actorEmail: firebaseUser?.email || 'admin' }
      );
      if (!result.ok) return { ok: false, message: result.detail };

      const nextNodes = commitLocalNodes(result.nextNodes);
      await syncMoreVaultSnapshotDiff(beforeNodes, nextNodes);

      const tx: AdminTaskTransaction = {
        id: `tx-mov-${Date.now().toString(36)}`,
        command: `Move item`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-mov-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: result.detail,
            actionType: 'move_node',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const deleteNode = useCallback(
    async (nodeId: string) => {
      assertAdmin();
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const result = applyVaultAction(
        beforeNodes,
        { type: 'delete_node', targetNameOrId: nodeId },
        { actorEmail: firebaseUser?.email || 'admin' }
      );
      if (!result.ok) return { ok: false, message: result.detail };

      const nextNodes = commitLocalNodes(result.nextNodes);
      await syncMoreVaultSnapshotDiff(beforeNodes, nextNodes);

      const tx: AdminTaskTransaction = {
        id: `tx-del-${Date.now().toString(36)}`,
        command: `Delete item`,
        summary: result.detail,
        createdAt: new Date().toISOString(),
        source: 'manual',
        steps: [
          {
            id: `st-del-${Date.now().toString(36)}`,
            stepNumber: 1,
            title: result.detail,
            actionType: 'delete_node',
            status: 'done',
            detail: result.detail,
          },
        ],
        beforeNodes,
        afterNodes: nextNodes,
      };
      setHistoryState((prev) => pushAdminTransaction(prev, tx));
      return { ok: true, message: result.detail };
    },
    [assertAdmin, commitLocalNodes, firebaseUser?.email]
  );

  const undoLastTask = useCallback(async () => {
    assertAdmin();
    const { transaction, nextState } = popUndoTransaction(historyRef.current);
    if (!transaction) {
      return { ok: false, message: 'Nothing to undo yet.' };
    }

    const runId = `undo-${Date.now().toString(36)}`;
    const steps: AdminTaskStepLog[] = [
      {
        id: `${runId}-1`,
        stepNumber: 1,
        title: `Reverting task: "${transaction.command}"`,
        actionType: 'undo',
        status: 'running',
      },
      {
        id: `${runId}-2`,
        stepNumber: 2,
        title: 'Syncing restored state to Firebase',
        actionType: 'sync',
        status: 'pending',
      },
    ];

    setActiveRun({
      id: runId,
      command: `Undo: ${transaction.command}`,
      summary: `Reverting "${transaction.summary}"...`,
      steps,
      running: true,
    });
    setBusy(true);

    try {
      const currentSnapshot = cloneVaultNodes(nodesRef.current);
      const restoredNodes = commitLocalNodes(transaction.beforeNodes);

      steps[0] = {
        ...steps[0],
        status: 'done',
        detail: `Restored vault state prior to "${transaction.command}".`,
      };
      steps[1] = { ...steps[1], status: 'running' };
      setActiveRun({
        id: runId,
        command: `Undo: ${transaction.command}`,
        summary: `Reverting "${transaction.summary}"...`,
        steps: [...steps],
        running: true,
      });

      await syncMoreVaultSnapshotDiff(currentSnapshot, restoredNodes);

      if (transaction.beforeAppearance) {
        await saveSiteAppearanceDefaults(
          transaction.beforeAppearance.themeId as ThemeId,
          transaction.beforeAppearance.layoutId as LayoutStyleId,
          firebaseUser?.email ?? undefined
        );
      }

      setHistoryState(nextState);
      steps[1] = {
        ...steps[1],
        status: 'done',
        detail: 'Firebase Realtime DB & Firestore synchronized.',
      };
      const doneMessage = `Undone: "${transaction.command}". You can click Redo anytime to re-apply it.`;
      setActiveRun({
        id: runId,
        command: `Undo: ${transaction.command}`,
        summary: doneMessage,
        steps: [...steps],
        running: false,
      });
      return { ok: true, message: doneMessage };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Undo failed.';
      steps[1] = { ...steps[1], status: 'failed', detail: msg };
      setActiveRun({
        id: runId,
        command: `Undo: ${transaction.command}`,
        summary: msg,
        steps: [...steps],
        running: false,
        error: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setBusy(false);
    }
  }, [assertAdmin, commitLocalNodes, firebaseUser?.email, saveSiteAppearanceDefaults]);

  const redoLastTask = useCallback(async () => {
    assertAdmin();
    const { transaction, nextState } = popRedoTransaction(historyRef.current);
    if (!transaction) {
      return { ok: false, message: 'Nothing to redo.' };
    }

    const runId = `redo-${Date.now().toString(36)}`;
    const steps: AdminTaskStepLog[] = [
      {
        id: `${runId}-1`,
        stepNumber: 1,
        title: `Re-applying task: "${transaction.command}"`,
        actionType: 'redo',
        status: 'running',
      },
      {
        id: `${runId}-2`,
        stepNumber: 2,
        title: 'Syncing re-applied changes to Firebase',
        actionType: 'sync',
        status: 'pending',
      },
    ];

    setActiveRun({
      id: runId,
      command: `Redo: ${transaction.command}`,
      summary: `Re-applying "${transaction.summary}"...`,
      steps,
      running: true,
    });
    setBusy(true);

    try {
      const currentSnapshot = cloneVaultNodes(nodesRef.current);
      const reappliedNodes = commitLocalNodes(transaction.afterNodes);

      steps[0] = {
        ...steps[0],
        status: 'done',
        detail: `Restored outcome of "${transaction.command}".`,
      };
      steps[1] = { ...steps[1], status: 'running' };
      setActiveRun({
        id: runId,
        command: `Redo: ${transaction.command}`,
        summary: `Re-applying "${transaction.summary}"...`,
        steps: [...steps],
        running: true,
      });

      await syncMoreVaultSnapshotDiff(currentSnapshot, reappliedNodes);

      if (transaction.afterAppearance) {
        await saveSiteAppearanceDefaults(
          transaction.afterAppearance.themeId as ThemeId,
          transaction.afterAppearance.layoutId as LayoutStyleId,
          firebaseUser?.email ?? undefined
        );
      }

      setHistoryState(nextState);
      steps[1] = {
        ...steps[1],
        status: 'done',
        detail: 'Firebase Realtime DB & Firestore synchronized.',
      };
      const doneMessage = `Redone: "${transaction.command}".`;
      setActiveRun({
        id: runId,
        command: `Redo: ${transaction.command}`,
        summary: doneMessage,
        steps: [...steps],
        running: false,
      });
      return { ok: true, message: doneMessage };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Redo failed.';
      steps[1] = { ...steps[1], status: 'failed', detail: msg };
      setActiveRun({
        id: runId,
        command: `Redo: ${transaction.command}`,
        summary: msg,
        steps: [...steps],
        running: false,
        error: msg,
      });
      return { ok: false, message: msg };
    } finally {
      setBusy(false);
    }
  }, [assertAdmin, commitLocalNodes, firebaseUser?.email, saveSiteAppearanceDefaults]);

  const runAiBuddyCommand = useCallback(
    async (rawInstruction: string, currentFolderId: string | null) => {
      assertAdmin();
      const instruction = rawInstruction.trim();
      if (!instruction) {
        return { ok: false, summary: 'Please enter a command for Admin AI Buddy.' };
      }

      const instant = detectInstantLocalCommand(instruction);
      if (instant === 'undo') {
        const res = await undoLastTask();
        return { ok: res.ok, summary: res.message };
      }
      if (instant === 'redo') {
        const res = await redoLastTask();
        return { ok: res.ok, summary: res.message };
      }

      const runId = `buddy-${Date.now().toString(36)}`;
      const beforeNodes = cloneVaultNodes(nodesRef.current);
      const beforeAppearance: AppearanceSnapshot = {
        themeId: siteDefaultTheme,
        layoutId: siteDefaultLayoutStyle,
      };
      let afterAppearance: AppearanceSnapshot | null = null;

      const liveSteps: AdminTaskStepLog[] = [
        {
          id: `${runId}-plan`,
          stepNumber: 1,
          title: 'Reading command & scanning More Vault folder tree',
          actionType: 'plan',
          status: 'running',
        },
      ];

      setBusy(true);
      setActiveRun({
        id: runId,
        command: instruction,
        summary: 'Admin AI Buddy is planning your steps...',
        steps: [...liveSteps],
        running: true,
      });

      try {
        const plan = await requestAdminAiBuddyPlan({
          instruction,
          currentFolderPath: getNodePathLabel(beforeNodes, currentFolderId),
          treeSummary: serializeVaultTreeForAi(beforeNodes, currentFolderId),
          recentHistory: historyRef.current.activityLog.slice(0, 5).map((item) => ({
            command: item.command,
            summary: item.summary,
          })),
        });

        liveSteps[0] = {
          ...liveSteps[0],
          status: 'done',
          detail:
            plan.steps.length > 0
              ? `Planned ${plan.steps.length} step${plan.steps.length === 1 ? '' : 's'} via Preps AI.`
              : 'Checked vault tree — no folder mutation required.',
        };

        if (plan.steps.length === 1 && plan.steps[0].action.type === 'undo') {
          setBusy(false);
          const undoRes = await undoLastTask();
          return { ok: undoRes.ok, summary: undoRes.message };
        }
        if (plan.steps.length === 1 && plan.steps[0].action.type === 'redo') {
          setBusy(false);
          const redoRes = await redoLastTask();
          return { ok: redoRes.ok, summary: redoRes.message };
        }

        const plannedSteps: AdminTaskStepLog[] = plan.steps.map((s, idx) => ({
          id: `${runId}-s-${idx + 1}`,
          stepNumber: idx + 2,
          title: s.title,
          actionType: String(s.action.type || 'action'),
          status: 'pending',
        }));

        const allSteps = [...liveSteps, ...plannedSteps];
        setActiveRun({
          id: runId,
          command: instruction,
          summary: plan.summary,
          steps: [...allSteps],
          running: true,
          provider: plan.provider,
        });

        let workingNodes = cloneVaultNodes(beforeNodes);
        let mutatedTree = false;

        for (let i = 0; i < plan.steps.length; i++) {
          const stepIndex = i + 1;
          const action = plan.steps[i].action as unknown as AdminBuddyAction;

          allSteps[stepIndex] = { ...allSteps[stepIndex], status: 'running' };
          setActiveRun({
            id: runId,
            command: instruction,
            summary: plan.summary,
            steps: [...allSteps],
            running: true,
            provider: plan.provider,
          });

          await sleep(150);

          if (action.type === 'set_site_appearance') {
            const nextTheme =
              action.themeId && VALID_THEME_IDS.has(action.themeId)
                ? (action.themeId as ThemeId)
                : siteDefaultTheme;
            const nextLayout =
              action.layoutId && VALID_LAYOUT_IDS.has(action.layoutId)
                ? (action.layoutId as LayoutStyleId)
                : siteDefaultLayoutStyle;
            await saveSiteAppearanceDefaults(
              nextTheme,
              nextLayout,
              firebaseUser?.email ?? undefined
            );
            afterAppearance = { themeId: nextTheme, layoutId: nextLayout };
            allSteps[stepIndex] = {
              ...allSteps[stepIndex],
              status: 'done',
              detail: `Published global appearance: theme "${nextTheme}" & layout "${nextLayout}".`,
            };
          } else {
            const res = applyVaultAction(workingNodes, action, {
              currentFolderId,
              actorEmail: firebaseUser?.email || 'admin',
            });
            if (res.ok) {
              workingNodes = res.nextNodes;
              if (res.changedNodeIds.length > 0 || res.deletedNodeIds.length > 0) {
                mutatedTree = true;
                commitLocalNodes(workingNodes);
              }
              allSteps[stepIndex] = {
                ...allSteps[stepIndex],
                status: 'done',
                detail: res.detail,
              };
            } else {
              allSteps[stepIndex] = {
                ...allSteps[stepIndex],
                status: 'failed',
                detail: res.detail,
              };
            }
          }

          setActiveRun({
            id: runId,
            command: instruction,
            summary: plan.summary,
            steps: [...allSteps],
            running: true,
            provider: plan.provider,
          });
        }

        if (mutatedTree) {
          const syncStep: AdminTaskStepLog = {
            id: `${runId}-sync`,
            stepNumber: allSteps.length + 1,
            title: 'Syncing folder, row & file changes to Firebase',
            actionType: 'sync',
            status: 'running',
          };
          allSteps.push(syncStep);
          setActiveRun({
            id: runId,
            command: instruction,
            summary: plan.summary,
            steps: [...allSteps],
            running: true,
            provider: plan.provider,
          });

          const finalNodes = commitLocalNodes(workingNodes);
          await syncMoreVaultSnapshotDiff(beforeNodes, finalNodes);
          allSteps[allSteps.length - 1] = {
            ...syncStep,
            status: 'done',
            detail: 'Saved live to Firebase Realtime Database & Firestore.',
          };

          const tx: AdminTaskTransaction = {
            id: `tx-ai-${Date.now().toString(36)}`,
            command: instruction,
            summary: plan.summary,
            createdAt: new Date().toISOString(),
            source: 'ai-buddy',
            steps: [...allSteps],
            beforeNodes,
            afterNodes: finalNodes,
            beforeAppearance: afterAppearance ? beforeAppearance : null,
            afterAppearance,
          };
          setHistoryState((prev) => pushAdminTransaction(prev, tx));
        } else if (afterAppearance) {
          const tx: AdminTaskTransaction = {
            id: `tx-ai-${Date.now().toString(36)}`,
            command: instruction,
            summary: plan.summary,
            createdAt: new Date().toISOString(),
            source: 'ai-buddy',
            steps: [...allSteps],
            beforeNodes,
            afterNodes: beforeNodes,
            beforeAppearance,
            afterAppearance,
          };
          setHistoryState((prev) => pushAdminTransaction(prev, tx));
        }

        setActiveRun({
          id: runId,
          command: instruction,
          summary: plan.summary,
          steps: [...allSteps],
          running: false,
          provider: plan.provider,
        });

        return { ok: true, summary: plan.summary };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Admin AI Buddy encountered an error.';
        liveSteps[0] = { ...liveSteps[0], status: 'failed', detail: msg };
        setActiveRun({
          id: runId,
          command: instruction,
          summary: msg,
          steps: [...liveSteps],
          running: false,
          error: msg,
        });
        return { ok: false, summary: msg };
      } finally {
        setBusy(false);
      }
    },
    [
      assertAdmin,
      commitLocalNodes,
      firebaseUser?.email,
      redoLastTask,
      saveSiteAppearanceDefaults,
      siteDefaultLayoutStyle,
      siteDefaultTheme,
      undoLastTask,
    ]
  );

  const clearActiveRun = useCallback(() => {
    setActiveRun(null);
  }, []);

  const value = useMemo<MoreVaultContextValue>(
    () => ({
      nodes,
      loading,
      isAuthorizedAdmin,
      historyState,
      canUndo: historyState.undoStack.length > 0,
      canRedo: historyState.redoStack.length > 0,
      activeRun,
      busy,
      createRow,
      createFolder,
      uploadPdfsToFolder,
      addPdfLinkToFolder,
      linkExistingMockTestToFolder,
      importMockZipToFolder,
      importNestedZipToFolder,
      renameNode,
      moveNode,
      deleteNode,
      runAiBuddyCommand,
      undoLastTask,
      redoLastTask,
      clearActiveRun,
    }),
    [
      nodes,
      loading,
      isAuthorizedAdmin,
      historyState,
      activeRun,
      busy,
      createRow,
      createFolder,
      uploadPdfsToFolder,
      addPdfLinkToFolder,
      linkExistingMockTestToFolder,
      importMockZipToFolder,
      importNestedZipToFolder,
      renameNode,
      moveNode,
      deleteNode,
      runAiBuddyCommand,
      undoLastTask,
      redoLastTask,
      clearActiveRun,
    ]
  );

  return (
    <MoreVaultContext.Provider value={value}>
      {children}
    </MoreVaultContext.Provider>
  );
}

export function useMoreVault(): MoreVaultContextValue {
  const ctx = useContext(MoreVaultContext);
  if (!ctx) {
    throw new Error('useMoreVault must be used within MoreVaultProvider');
  }
  return ctx;
}
