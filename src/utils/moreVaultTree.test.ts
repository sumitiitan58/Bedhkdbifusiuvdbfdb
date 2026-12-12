import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GUESS_PAPER_FOLDER_ID,
  DEFAULT_MOCK_TESTS_FOLDER_ID,
  applyVaultAction,
  canMoveNode,
  ensureDefaultGuessPaperFolder,
  ensureNestedFolderPath,
  findNodeByQuery,
  getBreadcrumbTrail,
  getChildNodes,
  getFolderStats,
  getNodePathLabel,
  groupNodesByRow,
  searchVaultNodes,
  serializeVaultTreeForAi,
  type MoreVaultNode,
} from './moreVaultTree';

test('ensureDefaultGuessPaperFolder seeds Guess Paper and Mock Tests root folders when missing', () => {
  const seeded = ensureDefaultGuessPaperFolder([]);
  assert.equal(seeded.length, 2);
  assert.equal(seeded[0].id, DEFAULT_GUESS_PAPER_FOLDER_ID);
  assert.equal(seeded[0].name, 'Guess Paper');
  assert.equal(seeded[1].id, DEFAULT_MOCK_TESTS_FOLDER_ID);
  assert.equal(seeded[1].name, 'Mock Tests');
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

test('rows group folders and mock tests cleanly and deleting a row preserves items', () => {
  let nodes = ensureDefaultGuessPaperFolder([]);

  const rowRes = applyVaultAction(
    nodes,
    { type: 'create_row', name: 'JEE 2027 Test Series', parentPathOrId: 'Mock Tests' },
    { idSalt: 'r1' }
  );
  assert.equal(rowRes.ok, true);
  assert.ok(rowRes.createdNodeId);
  nodes = rowRes.nextNodes;

  const mockRes = applyVaultAction(
    nodes,
    {
      type: 'link_mock_test',
      title: 'Full Syllabus Mock 01',
      mockTestId: 'mock-01',
      mockSlug: 'full-syllabus-mock-01',
      mockQuestionCount: 75,
      mockDurationMinutes: 180,
      mockExamLabel: 'JEE Main 2027',
      parentPathOrId: 'Mock Tests',
      rowNameOrId: rowRes.createdNodeId,
    },
    { idSalt: 'mk1' }
  );
  assert.equal(mockRes.ok, true);
  nodes = mockRes.nextNodes;

  const grouped = groupNodesByRow(nodes, DEFAULT_MOCK_TESTS_FOLDER_ID);
  assert.equal(grouped.rows.length, 1);
  assert.equal(grouped.rows[0].row.name, 'JEE 2027 Test Series');
  assert.equal(grouped.rows[0].mocks.length, 1);
  assert.equal(grouped.ungroupedMocks.length, 0);

  // Deleting row preserves the Mock Test item as ungrouped
  const delRow = applyVaultAction(nodes, {
    type: 'delete_node',
    targetNameOrId: rowRes.createdNodeId!,
  });
  assert.equal(delRow.ok, true);
  const afterGrouped = groupNodesByRow(delRow.nextNodes, DEFAULT_MOCK_TESTS_FOLDER_ID);
  assert.equal(afterGrouped.rows.length, 0);
  assert.equal(afterGrouped.ungroupedMocks.length, 1);
});

test('ensureNestedFolderPath builds deep folder trees and reuses existing folders', () => {
  const base = ensureDefaultGuessPaperFolder([]);
  const first = ensureNestedFolderPath(base, DEFAULT_GUESS_PAPER_FOLDER_ID, ['Physics', 'Class 12', 'Optics'], {
    saltPrefix: 'z1',
  });
  assert.equal(first.createdFolders.length, 3);
  assert.ok(first.leafFolderId);

  const second = ensureNestedFolderPath(
    first.nextNodes,
    DEFAULT_GUESS_PAPER_FOLDER_ID,
    ['physics', 'Class 12', 'Modern Physics'],
    { saltPrefix: 'z2' }
  );
  // Physics and Class 12 reused; only Modern Physics created
  assert.equal(second.createdFolders.length, 1);
  assert.equal(second.createdFolders[0].name, 'Modern Physics');
});

