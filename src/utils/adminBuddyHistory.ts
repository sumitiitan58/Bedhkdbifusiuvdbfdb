import type { AdminBuddyAction, MoreVaultNode } from './moreVaultTree';

export type AdminStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'undone';

export interface AdminTaskStepLog {
  id: string;
  stepNumber: number;
  title: string;
  actionType: string;
  status: AdminStepStatus;
  detail?: string;
}

export interface AppearanceSnapshot {
  themeId: string;
  layoutId: string;
}

export interface AdminTaskTransaction {
  id: string;
  command: string;
  summary: string;
  createdAt: string;
  source: 'ai-buddy' | 'manual';
  steps: AdminTaskStepLog[];
  beforeNodes: MoreVaultNode[];
  afterNodes: MoreVaultNode[];
  beforeAppearance?: AppearanceSnapshot | null;
  afterAppearance?: AppearanceSnapshot | null;
  undone?: boolean;
}

export interface AdminHistoryState {
  undoStack: AdminTaskTransaction[];
  redoStack: AdminTaskTransaction[];
  activityLog: AdminTaskTransaction[];
}

export interface AdminBuddyPlanStep {
  title: string;
  action: AdminBuddyAction;
}

export interface AdminBuddyPlan {
  summary: string;
  steps: AdminBuddyPlanStep[];
  provider?: string;
}

const MAX_HISTORY_DEPTH = 40;

export function createAdminHistoryState(): AdminHistoryState {
  return {
    undoStack: [],
    redoStack: [],
    activityLog: [],
  };
}

export function cloneVaultNodes(nodes: MoreVaultNode[]): MoreVaultNode[] {
  return nodes.map((n) => ({ ...n }));
}

export function pushAdminTransaction(
  state: AdminHistoryState,
  transaction: AdminTaskTransaction
): AdminHistoryState {
  const normalizedTx: AdminTaskTransaction = {
    ...transaction,
    beforeNodes: cloneVaultNodes(transaction.beforeNodes),
    afterNodes: cloneVaultNodes(transaction.afterNodes),
    undone: false,
  };
  const nextUndo = [...state.undoStack, normalizedTx].slice(-MAX_HISTORY_DEPTH);
  const nextLog = [normalizedTx, ...state.activityLog].slice(0, MAX_HISTORY_DEPTH);
  return {
    undoStack: nextUndo,
    redoStack: [],
    activityLog: nextLog,
  };
}

export function popUndoTransaction(state: AdminHistoryState): {
  transaction: AdminTaskTransaction | null;
  nextState: AdminHistoryState;
} {
  if (state.undoStack.length === 0) {
    return { transaction: null, nextState: state };
  }
  const target = state.undoStack[state.undoStack.length - 1];
  const undoneTx: AdminTaskTransaction = {
    ...target,
    undone: true,
    steps: target.steps.map((s) =>
      s.status === 'done' ? { ...s, status: 'undone' } : s
    ),
  };

  return {
    transaction: undoneTx,
    nextState: {
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, undoneTx].slice(-MAX_HISTORY_DEPTH),
      activityLog: state.activityLog.map((item) =>
        item.id === undoneTx.id ? undoneTx : item
      ),
    },
  };
}

export function popRedoTransaction(state: AdminHistoryState): {
  transaction: AdminTaskTransaction | null;
  nextState: AdminHistoryState;
} {
  if (state.redoStack.length === 0) {
    return { transaction: null, nextState: state };
  }
  const target = state.redoStack[state.redoStack.length - 1];
  const redoneTx: AdminTaskTransaction = {
    ...target,
    undone: false,
    steps: target.steps.map((s) =>
      s.status === 'undone' ? { ...s, status: 'done' } : s
    ),
  };

  return {
    transaction: redoneTx,
    nextState: {
      undoStack: [...state.undoStack, redoneTx].slice(-MAX_HISTORY_DEPTH),
      redoStack: state.redoStack.slice(0, -1),
      activityLog: state.activityLog.map((item) =>
        item.id === redoneTx.id ? redoneTx : item
      ),
    },
  };
}

export function diffVaultNodeSnapshots(
  fromNodes: MoreVaultNode[],
  toNodes: MoreVaultNode[]
): {
  toUpsert: MoreVaultNode[];
  toDeleteIds: string[];
} {
  const fromMap = new Map(fromNodes.map((n) => [n.id, n]));
  const toMap = new Map(toNodes.map((n) => [n.id, n]));

  const toUpsert: MoreVaultNode[] = [];
  const toDeleteIds: string[] = [];

  for (const [id, nextNode] of toMap.entries()) {
    const prev = fromMap.get(id);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(nextNode)) {
      toUpsert.push(nextNode);
    }
  }

  for (const id of fromMap.keys()) {
    if (!toMap.has(id)) {
      toDeleteIds.push(id);
    }
  }

  return { toUpsert, toDeleteIds };
}

export function detectInstantLocalCommand(instruction: string): 'undo' | 'redo' | null {
  const normalized = instruction.trim().toLowerCase().replace(/[.!?]+$/g, '');
  if (
    /^(undo|undo last|undo karo|undo kar do|wapas karo|wapas kar do|back karo|pichla task hatao|revert|revert last)$/.test(
      normalized
    )
  ) {
    return 'undo';
  }
  if (
    /^(redo|redo last|redo karo|redo kar do|dobara karo|phir se karo|phir se lagao|forward karo)$/.test(
      normalized
    )
  ) {
    return 'redo';
  }
  return null;
}

function isValidActionObject(raw: unknown): raw is AdminBuddyAction {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type : '';
  switch (type) {
    case 'create_folder':
    case 'create_row':
      return typeof obj.name === 'string' && obj.name.trim().length > 0;
    case 'rename_node':
      return (
        typeof obj.targetNameOrId === 'string' &&
        obj.targetNameOrId.trim().length > 0 &&
        typeof obj.newName === 'string' &&
        obj.newName.trim().length > 0
      );
    case 'move_node':
      return (
        typeof obj.targetNameOrId === 'string' &&
        obj.targetNameOrId.trim().length > 0 &&
        (obj.destinationFolderNameOrId === null ||
          typeof obj.destinationFolderNameOrId === 'string')
      );
    case 'delete_node':
      return typeof obj.targetNameOrId === 'string' && obj.targetNameOrId.trim().length > 0;
    case 'update_description':
      return (
        typeof obj.targetNameOrId === 'string' &&
        obj.targetNameOrId.trim().length > 0 &&
        typeof obj.description === 'string'
      );
    case 'add_pdf_link':
      return (
        typeof obj.title === 'string' &&
        obj.title.trim().length > 0 &&
        typeof obj.fileUrl === 'string' &&
        /^https?:\/\//i.test(obj.fileUrl.trim())
      );
    case 'link_mock_test':
      return (
        typeof obj.title === 'string' &&
        obj.title.trim().length > 0 &&
        typeof obj.mockTestId === 'string' &&
        obj.mockTestId.trim().length > 0
      );
    case 'list_tree':
      return true;
    case 'set_site_appearance':
      return typeof obj.themeId === 'string' || typeof obj.layoutId === 'string';
    case 'undo':
    case 'redo':
      return true;
    default:
      return false;
  }
}

export function parseAdminBuddyPlanResponse(rawText: string): AdminBuddyPlan | null {
  if (!rawText || typeof rawText !== 'string') return null;
  let cleaned = rawText.trim();

  // Strip fenced ```json ... ``` blocks if present
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  // Extract outermost JSON object if extra text wraps it
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  try {
    const parsed = JSON.parse(cleaned) as {
      summary?: unknown;
      steps?: Array<{ title?: unknown; action?: unknown }>;
    };
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : 'Plan ready for execution.';
    const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
    const validSteps: AdminBuddyPlanStep[] = [];
    for (const item of rawSteps) {
      if (!item || typeof item !== 'object') continue;
      if (!isValidActionObject(item.action)) continue;
      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim().slice(0, 160)
          : `Execute ${item.action.type.replace(/_/g, ' ')}`;
      validSteps.push({
        title,
        action: item.action,
      });
    }
    return {
      summary,
      steps: validSteps,
    };
  } catch {
    return null;
  }
}
