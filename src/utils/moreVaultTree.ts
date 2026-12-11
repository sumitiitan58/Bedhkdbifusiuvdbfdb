export type MoreVaultNodeKind = 'folder' | 'file';

export interface MoreVaultNode {
  id: string;
  kind: MoreVaultNodeKind;
  name: string;
  parentId: string | null;
  description?: string;
  fileUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  storagePath?: string;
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
  const prefix = kind === 'folder' ? 'folder' : 'pdf';
  const slug = slugifyVaultSegment(name);
  const suffix =
    salt ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `${prefix}-${slug}-${suffix}`.slice(0, 120);
}

export function ensureDefaultGuessPaperFolder(nodes: MoreVaultNode[]): MoreVaultNode[] {
  const deduped = new Map<string, MoreVaultNode>();
  for (const node of nodes) {
    if (!node || typeof node.id !== 'string' || !node.id.trim()) continue;
    deduped.set(node.id, {
      ...node,
      parentId: node.parentId && node.parentId.trim() ? node.parentId : null,
      order: typeof node.order === 'number' && Number.isFinite(node.order) ? node.order : 10,
    });
  }

  const hasGuessPaper =
    deduped.has(DEFAULT_GUESS_PAPER_FOLDER_ID) ||
    Array.from(deduped.values()).some(
      (n) =>
        n.kind === 'folder' &&
        n.parentId === null &&
        normalizeVaultLabel(n.name) === 'guess paper'
    );

  if (!hasGuessPaper) {
    deduped.set(DEFAULT_GUESS_PAPER_FOLDER_ID, { ...DEFAULT_GUESS_PAPER_FOLDER });
  }

  return Array.from(deduped.values());
}

export function getChildNodes(
  nodes: MoreVaultNode[],
  parentId: string | null
): MoreVaultNode[] {
  const targetParent = parentId && parentId.trim() ? parentId : null;
  return nodes
    .filter((n) => (n.parentId || null) === targetParent)
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      if (a.order !== b.order) return a.order - b.order;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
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
  directFolders: number;
  directFiles: number;
  totalNestedFolders: number;
  totalNestedFiles: number;
} {
  const direct = getChildNodes(nodes, folderId);
  const directFolders = direct.filter((n) => n.kind === 'folder').length;
  const directFiles = direct.filter((n) => n.kind === 'file').length;

  if (!folderId) {
    const totalNestedFolders = nodes.filter((n) => n.kind === 'folder').length;
    const totalNestedFiles = nodes.filter((n) => n.kind === 'file').length;
    return { directFolders, directFiles, totalNestedFolders, totalNestedFiles };
  }

  const descendantIds = new Set(collectDescendantIds(nodes, folderId));
  descendantIds.delete(folderId);
  let totalNestedFolders = 0;
  let totalNestedFiles = 0;
  for (const node of nodes) {
    if (!descendantIds.has(node.id)) continue;
    if (node.kind === 'folder') totalNestedFolders += 1;
    else totalNestedFiles += 1;
  }

  return { directFolders, directFiles, totalNestedFolders, totalNestedFiles };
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

  // 1. Exact ID match
  const exactId = candidates.find((n) => n.id === trimmed);
  if (exactId) return exactId;

  // 2. Slash-delimited path match e.g. "More / Guess Paper / Physics" or "Guess Paper/Physics"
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

  // 3. Exact name inside preferred parent folder
  const inPreferred = candidates.find(
    (n) =>
      (n.parentId || null) === preferredParentId &&
      normalizeVaultLabel(n.name) === normalizedQuery
  );
  if (inPreferred) return inPreferred;

  // 4. Exact name anywhere
  const exactName = candidates.find((n) => normalizeVaultLabel(n.name) === normalizedQuery);
  if (exactName) return exactName;

  // 5. Partial match inside preferred parent, then globally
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
    const pathLabel = normalizeVaultLabel(getNodePathLabel(nodes, node.id));
    const nameMatch = normalizeVaultLabel(node.name).includes(q);
    const descMatch = normalizeVaultLabel(node.description || '').includes(q);
    const fileMatch = normalizeVaultLabel(node.fileName || '').includes(q);
    return nameMatch || descMatch || fileMatch || pathLabel.includes(q);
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
      const tag = node.kind === 'folder' ? 'FOLDER' : 'PDF';
      lines.push(`${indent}- [${tag}] "${node.name}" (id: ${node.id})${marker}`);
      if (node.kind === 'folder') {
        walk(node.id, depth + 1);
      }
    }
  };
  walk(null, 0);
  return lines.length > 0 ? lines.join('\n') : '- (empty vault)';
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

    const nextNodes = nodes.map((n) =>
      n.id === target.id ? { ...n, parentId: destinationParentId, updatedAt: nowIso } : n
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
          : `Deleted PDF "${target.name}".`,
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

    const newFile: MoreVaultNode = {
      id: createVaultNodeId('file', title, options.idSalt),
      kind: 'file',
      name: title,
      parentId: resolvedParentId,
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
