export type MoreVaultNodeKind = 'folder' | 'file' | 'mock' | 'row';

export interface MoreVaultNode {
  id: string;
  kind: MoreVaultNodeKind;
  name: string;
  parentId: string | null;
  rowId?: string | null;
  description?: string;
  fileUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  storagePath?: string;
  mockTestId?: string;
  mockSlug?: string;
  mockQuestionCount?: number;
  mockDurationMinutes?: number;
  mockExamLabel?: string;
  mockSubjectLabel?: string;
  order: number;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  isSystemSeed?: boolean;
}

export type AdminBuddyAction =
  | {
      type: 'create_folder';
      name: string;
      parentPathOrId?: string | null;
      rowNameOrId?: string | null;
      description?: string;
    }
  | {
      type: 'create_row';
      name: string;
      parentPathOrId?: string | null;
      description?: string;
    }
  | {
      type: 'rename_node';
      targetNameOrId: string;
      newName: string;
    }
  | {
      type: 'move_node';
      targetNameOrId: string;
      destinationFolderNameOrId: string | null;
      destinationRowNameOrId?: string | null;
    }
  | {
      type: 'delete_node';
      targetNameOrId: string;
    }
  | {
      type: 'update_description';
      targetNameOrId: string;
      description: string;
    }
  | {
      type: 'add_pdf_link';
      title: string;
      fileUrl: string;
      parentPathOrId?: string | null;
      rowNameOrId?: string | null;
      description?: string;
    }
  | {
      type: 'link_mock_test';
      title: string;
      mockTestId: string;
      mockSlug?: string;
      mockQuestionCount?: number;
      mockDurationMinutes?: number;
      mockExamLabel?: string;
      mockSubjectLabel?: string;
      parentPathOrId?: string | null;
      rowNameOrId?: string | null;
      description?: string;
    }
  | {
      type: 'list_tree';
      parentPathOrId?: string | null;
    }
  | {
      type: 'set_site_appearance';
      themeId?: string;
      layoutId?: string;
    }
  | { type: 'undo' }
  | { type: 'redo' };

export const DEFAULT_GUESS_PAPER_FOLDER_ID = 'folder-guess-paper';
export const DEFAULT_MOCK_TESTS_FOLDER_ID = 'folder-mock-tests';

export const DEFAULT_GUESS_PAPER_FOLDER: MoreVaultNode = {
  id: DEFAULT_GUESS_PAPER_FOLDER_ID,
  kind: 'folder',
  name: 'Guess Paper',
  parentId: null,
  description: 'High-yield Guess Papers, Expected Exam Sets & Revision PDFs',
  order: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  isSystemSeed: true,
};

export const DEFAULT_MOCK_TESTS_FOLDER: MoreVaultNode = {
  id: DEFAULT_MOCK_TESTS_FOLDER_ID,
  kind: 'folder',
  name: 'Mock Tests',
  parentId: null,
  description: 'Imported NTA CBT Mock Tests, Full-Length Series & Chapter Tests',
  order: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  isSystemSeed: true,
};

export function normalizeVaultLabel(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function slugifyVaultSegment(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'item';
}

export function createVaultNodeId(kind: MoreVaultNodeKind, name: string, salt?: string): string {
  const prefix =
    kind === 'folder' ? 'folder' : kind === 'row' ? 'row' : kind === 'mock' ? 'mock' : 'pdf';
  const slug = slugifyVaultSegment(name);
  const suffix =
    salt ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `${prefix}-${slug}-${suffix}`.slice(0, 120);
}

export function ensureDefaultVaultFolders(nodes: MoreVaultNode[]): MoreVaultNode[] {
  const deduped = new Map<string, MoreVaultNode>();
  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) continue;
    deduped.set(node.id, {
      ...node,
      parentId: node.parentId && node.parentId.trim() ? node.parentId : null,
      rowId: node.rowId && node.rowId.trim() ? node.rowId : null,
      order: typeof node.order === 'number' && Number.isFinite(node.order) ? node.order : 10,
    });
  }

  const values = Array.from(deduped.values());
  const hasGuessPaper =
    deduped.has(DEFAULT_GUESS_PAPER_FOLDER_ID) ||
    values.some(
      (n) =>
        n.kind === 'folder' &&
        n.parentId === null &&
        normalizeVaultLabel(n.name) === 'guess paper'
    );

  if (!hasGuessPaper) {
    deduped.set(DEFAULT_GUESS_PAPER_FOLDER_ID, { ...DEFAULT_GUESS_PAPER_FOLDER });
  }

  const hasMockTests =
    deduped.has(DEFAULT_MOCK_TESTS_FOLDER_ID) ||
    values.some(
      (n) =>
        n.kind === 'folder' &&
        n.parentId === null &&
        (normalizeVaultLabel(n.name) === 'mock tests' ||
          normalizeVaultLabel(n.name) === 'mock test')
    );

  if (!hasMockTests) {
    deduped.set(DEFAULT_MOCK_TESTS_FOLDER_ID, { ...DEFAULT_MOCK_TESTS_FOLDER });
  }

  return Array.from(deduped.values());
}

/** Backward-compatible alias */
export const ensureDefaultGuessPaperFolder = ensureDefaultVaultFolders;

const KIND_SORT_PRIORITY: Record<MoreVaultNodeKind, number> = {
  row: 0,
  folder: 1,
  mock: 2,
  file: 3,
};

export function getChildNodes(
  nodes: MoreVaultNode[],
  parentId: string | null
): MoreVaultNode[] {
  const targetParent = parentId && parentId.trim() ? parentId : null;
  return nodes
    .filter((n) => (n.parentId || null) === targetParent)
    .sort((a, b) => {
      if (a.kind !== b.kind) return KIND_SORT_PRIORITY[a.kind] - KIND_SORT_PRIORITY[b.kind];
      if (a.order !== b.order) return a.order - b.order;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
}

export function getRowsInFolder(
  nodes: MoreVaultNode[],
  parentId: string | null
): MoreVaultNode[] {
  return getChildNodes(nodes, parentId).filter((n) => n.kind === 'row');
}

export interface GroupedRowSection {
  row: MoreVaultNode;
  folders: MoreVaultNode[];
  mocks: MoreVaultNode[];
  files: MoreVaultNode[];
}

export interface FolderGroupedContent {
  rows: GroupedRowSection[];
  ungroupedFolders: MoreVaultNode[];
  ungroupedMocks: MoreVaultNode[];
  ungroupedFiles: MoreVaultNode[];
}

export function groupNodesByRow(
  nodes: MoreVaultNode[],
  parentId: string | null
): FolderGroupedContent {
  const children = getChildNodes(nodes, parentId);
  const rowNodes = children.filter((n) => n.kind === 'row');
  const rowIds = new Set(rowNodes.map((r) => r.id));

  const rowsMap = new Map<string, GroupedRowSection>();
  for (const row of rowNodes) {
    rowsMap.set(row.id, { row, folders: [], mocks: [], files: [] });
  }

  const ungroupedFolders: MoreVaultNode[] = [];
  const ungroupedMocks: MoreVaultNode[] = [];
  const ungroupedFiles: MoreVaultNode[] = [];

  for (const child of children) {
    if (child.kind === 'row') continue;
    const assignedRowId = child.rowId && rowIds.has(child.rowId) ? child.rowId : null;
    if (assignedRowId) {
      const bucket = rowsMap.get(assignedRowId)!;
      if (child.kind === 'folder') bucket.folders.push(child);
      else if (child.kind === 'mock') bucket.mocks.push(child);
      else bucket.files.push(child);
    } else {
      if (child.kind === 'folder') ungroupedFolders.push(child);
      else if (child.kind === 'mock') ungroupedMocks.push(child);
      else ungroupedFiles.push(child);
    }
  }

  return {
    rows: Array.from(rowsMap.values()),
    ungroupedFolders,
    ungroupedMocks,
    ungroupedFiles,
  };
}

export function getBreadcrumbTrail(
  nodes: MoreVaultNode[],
  folderId: string | null
): MoreVaultNode[] {
  if (!folderId) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const trail: MoreVaultNode[] = [];
  const visited = new Set<string>();
  let cursor: string | null = folderId;

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const node = byId.get(cursor);
    if (!node) break;
    trail.unshift(node);
    cursor = node.parentId || null;
  }
  return trail;
}

export function getNodePathLabel(
  nodes: MoreVaultNode[],
  nodeId: string | null
): string {
  if (!nodeId) return 'More';
  const trail = getBreadcrumbTrail(nodes, nodeId);
  if (trail.length === 0) return 'More';
  return ['More', ...trail.map((n) => n.name)].join(' / ');
}

export function collectDescendantIds(
  nodes: MoreVaultNode[],
  rootId: string
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node.id);
    childrenByParent.set(node.parentId, list);
  }

  const collected: string[] = [];
  const visited = new Set<string>();
  const queue: string[] = [rootId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    collected.push(current);
    const kids = childrenByParent.get(current) ?? [];
    for (const kid of kids) {
      if (!visited.has(kid)) queue.push(kid);
    }
  }
  return collected;
}

export function getFolderStats(
  nodes: MoreVaultNode[],
  folderId: string | null
): {
  directRows: number;
  directFolders: number;
  directFiles: number;
  directMocks: number;
  totalNestedFolders: number;
  totalNestedFiles: number;
  totalNestedMocks: number;
} {
  const direct = getChildNodes(nodes, folderId);
  const directRows = direct.filter((n) => n.kind === 'row').length;
  const directFolders = direct.filter((n) => n.kind === 'folder').length;
  const directFiles = direct.filter((n) => n.kind === 'file').length;
  const directMocks = direct.filter((n) => n.kind === 'mock').length;

  if (!folderId) {
    const totalNestedFolders = nodes.filter((n) => n.kind === 'folder').length;
    const totalNestedFiles = nodes.filter((n) => n.kind === 'file').length;
    const totalNestedMocks = nodes.filter((n) => n.kind === 'mock').length;
    return {
      directRows,
      directFolders,
      directFiles,
      directMocks,
      totalNestedFolders,
      totalNestedFiles,
      totalNestedMocks,
    };
  }

  const descendantIds = new Set(collectDescendantIds(nodes, folderId));
  descendantIds.delete(folderId);
  let totalNestedFolders = 0;
  let totalNestedFiles = 0;
  let totalNestedMocks = 0;
  for (const node of nodes) {
    if (!descendantIds.has(node.id)) continue;
    if (node.kind === 'folder') totalNestedFolders += 1;
    else if (node.kind === 'file') totalNestedFiles += 1;
    else if (node.kind === 'mock') totalNestedMocks += 1;
  }

  return {
    directRows,
    directFolders,
    directFiles,
    directMocks,
    totalNestedFolders,
    totalNestedFiles,
    totalNestedMocks,
  };
}

export function canMoveNode(
  nodes: MoreVaultNode[],
  nodeId: string,
  targetParentId: string | null
): boolean {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return false;
  const normalizedTarget = targetParentId && targetParentId.trim() ? targetParentId : null;
  if (normalizedTarget === null) return true;
  if (normalizedTarget === nodeId) return false;

  const targetNode = nodes.find((n) => n.id === normalizedTarget);
  if (!targetNode || targetNode.kind !== 'folder') return false;

  if (node.kind === 'folder') {
    const descendants = collectDescendantIds(nodes, nodeId);
    if (descendants.includes(normalizedTarget)) return false;
  }
  return true;
}

export function findNodeByQuery(
  nodes: MoreVaultNode[],
  rawQuery: string | null | undefined,
  preferredParentId: string | null = null,
  kindFilter?: MoreVaultNodeKind
): MoreVaultNode | null {
  if (!rawQuery || !rawQuery.trim()) return null;
  const trimmed = rawQuery.trim();
  const candidates = kindFilter ? nodes.filter((n) => n.kind === kindFilter) : nodes;

  const exactId = candidates.find((n) => n.id === trimmed);
  if (exactId) return exactId;

  if (trimmed.includes('/')) {
    const rawSegments = trimmed
      .split('/')
      .map((s) => normalizeVaultLabel(s))
      .filter(Boolean);
    const segments =
      rawSegments[0] === 'more' || rawSegments[0] === 'root'
        ? rawSegments.slice(1)
        : rawSegments;

    if (segments.length > 0) {
      let currentParent: string | null = null;
      let matchedNode: MoreVaultNode | null = null;
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const isLast = i === segments.length - 1;
        const levelPool = isLast ? candidates : nodes.filter((n) => n.kind === 'folder');
        const found = levelPool.find(
          (n) => (n.parentId || null) === currentParent && normalizeVaultLabel(n.name) === seg
        );
        if (!found) {
          matchedNode = null;
          break;
        }
        matchedNode = found;
        currentParent = found.id;
      }
      if (matchedNode) return matchedNode;
    }
  }

  const normalizedQuery = normalizeVaultLabel(trimmed);

  const inPreferred = candidates.find(
    (n) =>
      (n.parentId || null) === preferredParentId &&
      normalizeVaultLabel(n.name) === normalizedQuery
  );
  if (inPreferred) return inPreferred;

  const exactName = candidates.find((n) => normalizeVaultLabel(n.name) === normalizedQuery);
  if (exactName) return exactName;

  const partialPreferred = candidates.find(
    (n) =>
      (n.parentId || null) === preferredParentId &&
      normalizeVaultLabel(n.name).includes(normalizedQuery)
  );
  if (partialPreferred) return partialPreferred;

  const partialGlobal = candidates.find((n) =>
    normalizeVaultLabel(n.name).includes(normalizedQuery)
  );
  return partialGlobal ?? null;
}

export function searchVaultNodes(
  nodes: MoreVaultNode[],
  query: string
): MoreVaultNode[] {
  const q = normalizeVaultLabel(query);
  if (!q) return [];
  return nodes.filter((node) => {
    if (node.kind === 'row') return false;
    const pathLabel = normalizeVaultLabel(getNodePathLabel(nodes, node.id));
    const nameMatch = normalizeVaultLabel(node.name).includes(q);
    const descMatch = normalizeVaultLabel(node.description || '').includes(q);
    const fileMatch = normalizeVaultLabel(node.fileName || '').includes(q);
    const examMatch = normalizeVaultLabel(node.mockExamLabel || '').includes(q);
    return nameMatch || descMatch || fileMatch || examMatch || pathLabel.includes(q);
  });
}

export function serializeVaultTreeForAi(
  nodes: MoreVaultNode[],
  currentFolderId: string | null = null
): string {
  const lines: string[] = [];
  const walk = (parentId: string | null, depth: number) => {
    const kids = getChildNodes(nodes, parentId);
    for (const node of kids) {
      const indent = '  '.repeat(depth);
      const marker = node.id === currentFolderId ? ' [CURRENT]' : '';
      const tag =
        node.kind === 'folder'
          ? 'FOLDER'
          : node.kind === 'row'
            ? 'ROW'
            : node.kind === 'mock'
              ? 'MOCK_TEST'
              : 'PDF';
      const rowRef = node.rowId ? ` (in row: ${node.rowId})` : '';
      lines.push(`${indent}- [${tag}] "${node.name}" (id: ${node.id})${rowRef}${marker}`);
      if (node.kind === 'folder') {
        walk(node.id, depth + 1);
      }
    }
  };
  walk(null, 0);
  return lines.length > 0 ? lines.join('\n') : '- (empty vault)';
}

/**
 * Ensures an arbitrary nested folder chain (e.g. ['Physics', 'Class 11', 'Kinematics'])
 * exists under `baseParentId`, reusing matching folders case-insensitively and creating
 * any missing folders in exact parent -> child order.
 */
export function ensureNestedFolderPath(
  nodes: MoreVaultNode[],
  baseParentId: string | null,
  segments: string[],
  options: {
    topLevelRowId?: string | null;
    actorEmail?: string;
    nowIso?: string;
    saltPrefix?: string;
  } = {}
): {
  nextNodes: MoreVaultNode[];
  leafFolderId: string | null;
  createdFolders: MoreVaultNode[];
} {
  let working = [...nodes];
  let cursorParentId: string | null = baseParentId || null;
  const createdFolders: MoreVaultNode[] = [];
  const nowIso = options.nowIso ?? new Date().toISOString();
  const actor = options.actorEmail || 'admin';

  const cleanSegments = segments.map((s) => s.trim()).filter(Boolean);

  for (let i = 0; i < cleanSegments.length; i++) {
    const segmentName = cleanSegments[i].slice(0, 120);
    const existing = working.find(
      (n) =>
        n.kind === 'folder' &&
        (n.parentId || null) === cursorParentId &&
        normalizeVaultLabel(n.name) === normalizeVaultLabel(segmentName)
    );

    if (existing) {
      cursorParentId = existing.id;
      continue;
    }

    const siblings = getChildNodes(working, cursorParentId).filter((n) => n.kind === 'folder');
    const maxOrder = siblings.reduce((max, item) => Math.max(max, item.order), -1);
    const created: MoreVaultNode = {
      id: createVaultNodeId(
        'folder',
        segmentName,
        options.saltPrefix ? `${options.saltPrefix}-${i}` : undefined
      ),
      kind: 'folder',
      name: segmentName,
      parentId: cursorParentId,
      rowId: i === 0 ? options.topLevelRowId ?? null : null,
      description: '',
      order: maxOrder + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor,
    };

    working.push(created);
    createdFolders.push(created);
    cursorParentId = created.id;
  }

  return {
    nextNodes: working,
    leafFolderId: cursorParentId,
    createdFolders,
  };
}

export interface VaultActionResult {
  ok: boolean;
  nextNodes: MoreVaultNode[];
  detail: string;
  changedNodeIds: string[];
  deletedNodeIds: string[];
  createdNodeId?: string;
}

function isRootReference(value: string | null | undefined): boolean {
  if (!value) return true;
  const norm = normalizeVaultLabel(value);
  return norm === '' || norm === 'root' || norm === 'more' || norm === '/' || norm === 'home';
}

function resolveRowId(
  nodes: MoreVaultNode[],
  parentId: string | null,
  rowNameOrId: string | null | undefined
): string | null {
  if (!rowNameOrId || !rowNameOrId.trim()) return null;
  const rowsInParent = getRowsInFolder(nodes, parentId);
  const byId = rowsInParent.find((r) => r.id === rowNameOrId.trim());
  if (byId) return byId.id;
  const norm = normalizeVaultLabel(rowNameOrId);
  const byName = rowsInParent.find((r) => normalizeVaultLabel(r.name) === norm);
  if (byName) return byName.id;
  const partial = rowsInParent.find((r) => normalizeVaultLabel(r.name).includes(norm));
  return partial?.id ?? null;
}

export function applyVaultAction(
  nodes: MoreVaultNode[],
  action: AdminBuddyAction,
  options: {
    currentFolderId?: string | null;
    actorEmail?: string;
    nowIso?: string;
    idSalt?: string;
  } = {}
): VaultActionResult {
  const currentFolderId = options.currentFolderId ?? null;
  const nowIso = options.nowIso ?? new Date().toISOString();
  const actor = options.actorEmail || 'admin';

  if (action.type === 'create_row') {
    const rawName = action.name.trim();
    if (!rawName) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: 'Row name cannot be empty.',
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }

    let resolvedParentId: string | null = currentFolderId;
    if (action.parentPathOrId !== undefined) {
      if (isRootReference(action.parentPathOrId)) {
        resolvedParentId = null;
      } else {
        const foundParent = findNodeByQuery(nodes, action.parentPathOrId, currentFolderId, 'folder');
        if (!foundParent) {
          return {
            ok: false,
            nextNodes: nodes,
            detail: `Parent folder "${action.parentPathOrId}" was not found.`,
            changedNodeIds: [],
            deletedNodeIds: [],
          };
        }
        resolvedParentId = foundParent.id;
      }
    }

    const existingRow = getRowsInFolder(nodes, resolvedParentId).find(
      (r) => normalizeVaultLabel(r.name) === normalizeVaultLabel(rawName)
    );
    if (existingRow) {
      return {
        ok: true,
        nextNodes: nodes,
        detail: `Row "${existingRow.name}" already exists inside ${getNodePathLabel(nodes, resolvedParentId)}.`,
        changedNodeIds: [],
        deletedNodeIds: [],
        createdNodeId: existingRow.id,
      };
    }

    const rows = getRowsInFolder(nodes, resolvedParentId);
    const maxOrder = rows.reduce((max, item) => Math.max(max, item.order), -1);
    const newRow: MoreVaultNode = {
      id: createVaultNodeId('row', rawName, options.idSalt),
      kind: 'row',
      name: rawName.slice(0, 120),
      parentId: resolvedParentId,
      rowId: null,
      description: action.description?.trim().slice(0, 300) || '',
      order: maxOrder + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor,
    };

    const nextNodes = [...nodes, newRow];
    return {
      ok: true,
      nextNodes,
      detail: `Created row "${newRow.name}" inside ${getNodePathLabel(nextNodes, resolvedParentId)}.`,
      changedNodeIds: [newRow.id],
      deletedNodeIds: [],
      createdNodeId: newRow.id,
    };
  }

  if (action.type === 'create_folder') {
    const rawName = action.name.trim();
    if (!rawName) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: 'Folder name cannot be empty.',
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }

    let resolvedParentId: string | null = currentFolderId;
    if (action.parentPathOrId !== undefined) {
      if (isRootReference(action.parentPathOrId)) {
        resolvedParentId = null;
      } else {
        const foundParent = findNodeByQuery(nodes, action.parentPathOrId, currentFolderId, 'folder');
        if (!foundParent) {
          return {
            ok: false,
            nextNodes: nodes,
            detail: `Parent folder "${action.parentPathOrId}" was not found.`,
            changedNodeIds: [],
            deletedNodeIds: [],
          };
        }
        resolvedParentId = foundParent.id;
      }
    }

    const resolvedRow = resolveRowId(nodes, resolvedParentId, action.rowNameOrId);

    const existingDuplicate = nodes.find(
      (n) =>
        n.kind === 'folder' &&
        (n.parentId || null) === resolvedParentId &&
        normalizeVaultLabel(n.name) === normalizeVaultLabel(rawName)
    );
    if (existingDuplicate) {
      return {
        ok: true,
        nextNodes: nodes,
        detail: `Folder "${existingDuplicate.name}" already exists at ${getNodePathLabel(nodes, existingDuplicate.id)}.`,
        changedNodeIds: [],
        deletedNodeIds: [],
        createdNodeId: existingDuplicate.id,
      };
    }

    const siblings = getChildNodes(nodes, resolvedParentId).filter((n) => n.kind === 'folder');
    const maxOrder = siblings.reduce((max, item) => Math.max(max, item.order), -1);
    const newNode: MoreVaultNode = {
      id: createVaultNodeId('folder', rawName, options.idSalt),
      kind: 'folder',
      name: rawName.slice(0, 120),
      parentId: resolvedParentId,
      rowId: resolvedRow,
      description: action.description?.trim().slice(0, 300) || '',
      order: maxOrder + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor,
    };

    const nextNodes = [...nodes, newNode];
    return {
      ok: true,
      nextNodes,
      detail: `Created folder "${newNode.name}" inside ${getNodePathLabel(nextNodes, resolvedParentId)}.`,
      changedNodeIds: [newNode.id],
      deletedNodeIds: [],
      createdNodeId: newNode.id,
    };
  }

  if (action.type === 'rename_node') {
    const target = findNodeByQuery(nodes, action.targetNameOrId, currentFolderId);
    const nextName = action.newName.trim().slice(0, 120);
    if (!target) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: `Could not find "${action.targetNameOrId}" to rename.`,
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }
    if (!nextName) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: 'New name cannot be empty.',
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }
    const prevName = target.name;
    const nextNodes = nodes.map((n) =>
      n.id === target.id ? { ...n, name: nextName, updatedAt: nowIso } : n
    );
    return {
      ok: true,
      nextNodes,
      detail: `Renamed "${prevName}" to "${nextName}".`,
      changedNodeIds: [target.id],
      deletedNodeIds: [],
    };
  }

  if (action.type === 'update_description') {
    const target = findNodeByQuery(nodes, action.targetNameOrId, currentFolderId);
    if (!target) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: `Could not find "${action.targetNameOrId}" to update description.`,
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }
    const nextDesc = action.description.trim().slice(0, 300);
    const nextNodes = nodes.map((n) =>
      n.id === target.id ? { ...n, description: nextDesc, updatedAt: nowIso } : n
    );
    return {
      ok: true,
      nextNodes,
      detail: `Updated description for "${target.name}".`,
      changedNodeIds: [target.id],
      deletedNodeIds: [],
    };
  }

  if (action.type === 'move_node') {
    const target = findNodeByQuery(nodes, action.targetNameOrId, currentFolderId);
    if (!target) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: `Could not find "${action.targetNameOrId}" to move.`,
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }

    let destinationParentId: string | null = null;
    if (!isRootReference(action.destinationFolderNameOrId)) {
      const destFolder = findNodeByQuery(
        nodes,
        action.destinationFolderNameOrId,
        currentFolderId,
        'folder'
      );
      if (!destFolder) {
        return {
          ok: false,
          nextNodes: nodes,
          detail: `Destination folder "${action.destinationFolderNameOrId}" was not found.`,
          changedNodeIds: [],
          deletedNodeIds: [],
        };
      }
      destinationParentId = destFolder.id;
    }

    if (!canMoveNode(nodes, target.id, destinationParentId)) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: `Cannot move "${target.name}" into itself or its own subfolder.`,
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }

    const destinationRowId =
      target.kind === 'row'
        ? null
        : resolveRowId(nodes, destinationParentId, action.destinationRowNameOrId);

    const nextNodes = nodes.map((n) =>
      n.id === target.id
        ? {
            ...n,
            parentId: destinationParentId,
            rowId: destinationRowId,
            updatedAt: nowIso,
          }
        : n
    );
    return {
      ok: true,
      nextNodes,
      detail: `Moved "${target.name}" to ${getNodePathLabel(nextNodes, destinationParentId)}.`,
      changedNodeIds: [target.id],
      deletedNodeIds: [],
    };
  }

  if (action.type === 'delete_node') {
    const target = findNodeByQuery(nodes, action.targetNameOrId, currentFolderId);
    if (!target) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: `Could not find "${action.targetNameOrId}" to delete.`,
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }

    // Deleting a row removes the row header and ungroups its items cleanly without losing files/folders
    if (target.kind === 'row') {
      const nextNodes = nodes
        .filter((n) => n.id !== target.id)
        .map((n) => (n.rowId === target.id ? { ...n, rowId: null, updatedAt: nowIso } : n));
      return {
        ok: true,
        nextNodes,
        detail: `Removed row "${target.name}" (folders and files inside were preserved).`,
        changedNodeIds: nextNodes.filter((n) => n.updatedAt === nowIso).map((n) => n.id),
        deletedNodeIds: [target.id],
      };
    }

    const toRemoveIds =
      target.kind === 'folder' ? collectDescendantIds(nodes, target.id) : [target.id];
    const removeSet = new Set(toRemoveIds);
    const nextNodes = nodes.filter((n) => !removeSet.has(n.id));
    return {
      ok: true,
      nextNodes,
      detail:
        target.kind === 'folder'
          ? `Deleted folder "${target.name}" (${toRemoveIds.length} total item${toRemoveIds.length === 1 ? '' : 's'}).`
          : `Deleted ${target.kind === 'mock' ? 'Mock Test' : 'PDF'} "${target.name}".`,
      changedNodeIds: [],
      deletedNodeIds: toRemoveIds,
    };
  }

  if (action.type === 'add_pdf_link') {
    const title = action.title.trim().slice(0, 160);
    const url = action.fileUrl.trim();
    if (!title || !/^https?:\/\//i.test(url)) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: 'Adding a PDF link requires both a title and a valid http(s) URL.',
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }
    let resolvedParentId: string | null = currentFolderId;
    if (action.parentPathOrId !== undefined) {
      if (isRootReference(action.parentPathOrId)) {
        resolvedParentId = null;
      } else {
        const foundParent = findNodeByQuery(nodes, action.parentPathOrId, currentFolderId, 'folder');
        if (!foundParent) {
          return {
            ok: false,
            nextNodes: nodes,
            detail: `Parent folder "${action.parentPathOrId}" was not found.`,
            changedNodeIds: [],
            deletedNodeIds: [],
          };
        }
        resolvedParentId = foundParent.id;
      }
    }

    const resolvedRow = resolveRowId(nodes, resolvedParentId, action.rowNameOrId);
    const newFile: MoreVaultNode = {
      id: createVaultNodeId('file', title, options.idSalt),
      kind: 'file',
      name: title,
      parentId: resolvedParentId,
      rowId: resolvedRow,
      description: action.description?.trim().slice(0, 300) || '',
      fileUrl: url,
      fileName: `${slugifyVaultSegment(title)}.pdf`,
      mimeType: 'application/pdf',
      order: 100,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor,
    };
    const nextNodes = [...nodes, newFile];
    return {
      ok: true,
      nextNodes,
      detail: `Added PDF "${newFile.name}" inside ${getNodePathLabel(nextNodes, resolvedParentId)}.`,
      changedNodeIds: [newFile.id],
      deletedNodeIds: [],
      createdNodeId: newFile.id,
    };
  }

  if (action.type === 'link_mock_test') {
    const title = action.title.trim().slice(0, 160);
    if (!title || !action.mockTestId.trim()) {
      return {
        ok: false,
        nextNodes: nodes,
        detail: 'Mock test title and ID are required.',
        changedNodeIds: [],
        deletedNodeIds: [],
      };
    }
    let resolvedParentId: string | null = currentFolderId;
    if (action.parentPathOrId !== undefined) {
      if (isRootReference(action.parentPathOrId)) {
        resolvedParentId = null;
      } else {
        const foundParent = findNodeByQuery(nodes, action.parentPathOrId, currentFolderId, 'folder');
        if (!foundParent) {
          return {
            ok: false,
            nextNodes: nodes,
            detail: `Parent folder "${action.parentPathOrId}" was not found.`,
            changedNodeIds: [],
            deletedNodeIds: [],
          };
        }
        resolvedParentId = foundParent.id;
      }
    }

    const resolvedRow = resolveRowId(nodes, resolvedParentId, action.rowNameOrId);
    const newMock: MoreVaultNode = {
      id: createVaultNodeId('mock', title, options.idSalt),
      kind: 'mock',
      name: title,
      parentId: resolvedParentId,
      rowId: resolvedRow,
      description: action.description?.trim().slice(0, 300) || '',
      mockTestId: action.mockTestId.trim(),
      mockSlug: action.mockSlug?.trim() || action.mockTestId.trim(),
      mockQuestionCount: action.mockQuestionCount ?? 0,
      mockDurationMinutes: action.mockDurationMinutes ?? 60,
      mockExamLabel: action.mockExamLabel?.trim() || 'CBT Mock',
      mockSubjectLabel: action.mockSubjectLabel?.trim() || '',
      order: 50,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor,
    };
    const nextNodes = [...nodes, newMock];
    return {
      ok: true,
      nextNodes,
      detail: `Added Mock Test "${newMock.name}" inside ${getNodePathLabel(nextNodes, resolvedParentId)}.`,
      changedNodeIds: [newMock.id],
      deletedNodeIds: [],
      createdNodeId: newMock.id,
    };
  }

  if (action.type === 'list_tree') {
    let targetParentId: string | null = null;
    if (action.parentPathOrId && !isRootReference(action.parentPathOrId)) {
      const folder = findNodeByQuery(nodes, action.parentPathOrId, currentFolderId, 'folder');
      targetParentId = folder ? folder.id : currentFolderId;
    }
    const kids = getChildNodes(nodes, targetParentId);
    const label = getNodePathLabel(nodes, targetParentId);
    const summary =
      kids.length === 0
        ? `${label} is currently empty.`
        : `${label} contains: ${kids.map((k) => `${k.name} (${k.kind})`).join(', ')}.`;
    return {
      ok: true,
      nextNodes: nodes,
      detail: summary,
      changedNodeIds: [],
      deletedNodeIds: [],
    };
  }

  return {
    ok: false,
    nextNodes: nodes,
    detail: `Action "${action.type}" must be handled by the orchestration controller.`,
    changedNodeIds: [],
    deletedNodeIds: [],
  };
}
