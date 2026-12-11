import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GUESS_PAPER_FOLDER_ID,
  applyVaultAction,
  canMoveNode,
  ensureDefaultGuessPaperFolder,
  findNodeByQuery,
  getBreadcrumbTrail,
  getChildNodes,
  getFolderStats,
  getNodePathLabel,
  searchVaultNodes,
  serializeVaultTreeForAi,
  type MoreVaultNode,
} from './moreVaultTree';

test('ensureDefaultGuessPaperFolder seeds Guess Paper root folder when missing', () => {
  const seeded = ensureDefaultGuessPaperFolder([]);
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].id, DEFAULT_GUESS_PAPER_FOLDER_ID);
  assert.equal(seeded[0].name, 'Guess Paper');
  assert.equal(seeded[0].parentId, null);
  assert.equal(seeded[0].kind, 'folder');
});

test('nested folder creation, breadcrumbs, and PDF link addition inside Guess Paper', () => {
  let nodes = ensureDefaultGuessPaperFolder([]);

  const step1 = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Physics 2027', parentPathOrId: 'Guess Paper' },
    { idSalt: 'p1', nowIso: '2026-05-01T10:00:00.000Z' }
  );
  assert.equal(step1.ok, true);
  assert.ok(step1.createdNodeId);
  nodes = step1.nextNodes;

  const step2 = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Class 12', parentPathOrId: 'Guess Paper / Physics 2027' },
    { idSalt: 'c12', nowIso: '2026-05-01T10:01:00.000Z' }
  );
  assert.equal(step2.ok, true);
  assert.ok(step2.createdNodeId);
  nodes = step2.nextNodes;

  const step3 = applyVaultAction(
    nodes,
    {
      type: 'add_pdf_link',
      title: 'Electrostatics Expected Paper',
      fileUrl: 'https://example.com/electrostatics.pdf',
      parentPathOrId: step2.createdNodeId,
    },
    { idSalt: 'pdf1', nowIso: '2026-05-01T10:02:00.000Z' }
  );
  assert.equal(step3.ok, true);
  nodes = step3.nextNodes;

  const trail = getBreadcrumbTrail(nodes, step2.createdNodeId!);
  assert.deepEqual(
    trail.map((n) => n.name),
    ['Guess Paper', 'Physics 2027', 'Class 12']
  );
  assert.equal(getNodePathLabel(nodes, step2.createdNodeId!), 'More / Guess Paper / Physics 2027 / Class 12');

  const guessPaperStats = getFolderStats(nodes, DEFAULT_GUESS_PAPER_FOLDER_ID);
  assert.equal(guessPaperStats.directFolders, 1);
  assert.equal(guessPaperStats.totalNestedFolders, 2);
  assert.equal(guessPaperStats.totalNestedFiles, 1);

  const searchHits = searchVaultNodes(nodes, 'electrostatics');
  assert.equal(searchHits.length, 1);
  assert.equal(searchHits[0].kind, 'file');
});

test('canMoveNode prevents cycles and move_node relocates validly', () => {
  let nodes = ensureDefaultGuessPaperFolder([]);
  const f1 = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Chemistry', parentPathOrId: 'Guess Paper' },
    { idSalt: 'chem' }
  );
  nodes = f1.nextNodes;
  const f2 = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Organic', parentPathOrId: f1.createdNodeId },
    { idSalt: 'org' }
  );
  nodes = f2.nextNodes;

  // Cannot move Guess Paper into its own descendant Organic
  assert.equal(canMoveNode(nodes, DEFAULT_GUESS_PAPER_FOLDER_ID, f2.createdNodeId!), false);
  const badMove = applyVaultAction(nodes, {
    type: 'move_node',
    targetNameOrId: DEFAULT_GUESS_PAPER_FOLDER_ID,
    destinationFolderNameOrId: f2.createdNodeId!,
  });
  assert.equal(badMove.ok, false);

  // Can move Organic directly to root (More)
  const goodMove = applyVaultAction(nodes, {
    type: 'move_node',
    targetNameOrId: 'Organic',
    destinationFolderNameOrId: null,
  });
  assert.equal(goodMove.ok, true);
  const movedNode = findNodeByQuery(goodMove.nextNodes, 'Organic');
  assert.equal(movedNode?.parentId, null);
});

test('delete_node cascades nested subfolders and files cleanly', () => {
  let nodes: MoreVaultNode[] = ensureDefaultGuessPaperFolder([]);
  const sub = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Temp Archive', parentPathOrId: 'Guess Paper' },
    { idSalt: 'tmp' }
  );
  nodes = sub.nextNodes;
  const nested = applyVaultAction(
    nodes,
    { type: 'create_folder', name: 'Drafts', parentPathOrId: sub.createdNodeId },
    { idSalt: 'drf' }
  );
  nodes = nested.nextNodes;

  const del = applyVaultAction(nodes, { type: 'delete_node', targetNameOrId: 'Temp Archive' });
  assert.equal(del.ok, true);
  assert.equal(del.deletedNodeIds.length, 2);
  assert.equal(getChildNodes(del.nextNodes, DEFAULT_GUESS_PAPER_FOLDER_ID).length, 0);

  const treeText = serializeVaultTreeForAi(del.nextNodes, DEFAULT_GUESS_PAPER_FOLDER_ID);
  assert.match(treeText, /Guess Paper.*\[CURRENT\]/);
});
