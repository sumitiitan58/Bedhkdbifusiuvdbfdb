import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAdminHistoryState,
  detectInstantLocalCommand,
  diffVaultNodeSnapshots,
  parseAdminBuddyPlanResponse,
  popRedoTransaction,
  popUndoTransaction,
  pushAdminTransaction,
  type AdminTaskTransaction,
} from './adminBuddyHistory';
import {
  DEFAULT_GUESS_PAPER_FOLDER_ID,
  applyVaultAction,
  ensureDefaultGuessPaperFolder,
} from './moreVaultTree';

test('Undo and Redo transaction stack preserves snapshots and diffs cleanly', () => {
  const initialNodes = ensureDefaultGuessPaperFolder([]);
  const stepResult = applyVaultAction(
    initialNodes,
    { type: 'create_folder', name: 'Maths 2027', parentPathOrId: 'Guess Paper' },
    { idSalt: 'm27', nowIso: '2026-05-01T11:00:00.000Z' }
  );
  assert.equal(stepResult.ok, true);

  let history = createAdminHistoryState();
  const tx: AdminTaskTransaction = {
    id: 'tx-1',
    command: 'Guess Paper mein Maths 2027 folder banao',
    summary: 'Created Maths 2027 inside Guess Paper',
    createdAt: '2026-05-01T11:00:00.000Z',
    source: 'ai-buddy',
    steps: [
      {
        id: 'st-1',
        stepNumber: 1,
        title: 'Create folder Maths 2027 inside Guess Paper',
        actionType: 'create_folder',
        status: 'done',
        detail: stepResult.detail,
      },
    ],
    beforeNodes: initialNodes,
    afterNodes: stepResult.nextNodes,
  };

  history = pushAdminTransaction(history, tx);
  assert.equal(history.undoStack.length, 1);
  assert.equal(history.redoStack.length, 0);

  // Undo restores initialNodes -> diff removes Maths 2027
  const undoRes = popUndoTransaction(history);
  assert.ok(undoRes.transaction);
  assert.equal(undoRes.transaction!.undone, true);
  assert.equal(undoRes.transaction!.steps[0].status, 'undone');
  assert.equal(undoRes.nextState.undoStack.length, 0);
  assert.equal(undoRes.nextState.redoStack.length, 1);

  const undoDiff = diffVaultNodeSnapshots(
    undoRes.transaction!.afterNodes,
    undoRes.transaction!.beforeNodes
  );
  assert.equal(undoDiff.toDeleteIds.length, 1);
  assert.equal(undoDiff.toUpsert.length, 0);

  // Redo re-applies afterNodes -> diff upserts Maths 2027
  const redoRes = popRedoTransaction(undoRes.nextState);
  assert.ok(redoRes.transaction);
  assert.equal(redoRes.transaction!.undone, false);
  assert.equal(redoRes.transaction!.steps[0].status, 'done');
  assert.equal(redoRes.nextState.undoStack.length, 1);
  assert.equal(redoRes.nextState.redoStack.length, 0);

  const redoDiff = diffVaultNodeSnapshots(
    redoRes.transaction!.beforeNodes,
    redoRes.transaction!.afterNodes
  );
  assert.equal(redoDiff.toUpsert.length, 1);
  assert.equal(redoDiff.toUpsert[0].parentId, DEFAULT_GUESS_PAPER_FOLDER_ID);
  assert.equal(redoDiff.toDeleteIds.length, 0);
});

test('detectInstantLocalCommand recognizes English and Hinglish undo/redo shortcuts', () => {
  assert.equal(detectInstantLocalCommand('undo'), 'undo');
  assert.equal(detectInstantLocalCommand('Wapas karo!'), 'undo');
  assert.equal(detectInstantLocalCommand('back karo'), 'undo');
  assert.equal(detectInstantLocalCommand('redo karo'), 'redo');
  assert.equal(detectInstantLocalCommand('Dobara karo'), 'redo');
  assert.equal(detectInstantLocalCommand('Create folder Physics'), null);
});

test('parseAdminBuddyPlanResponse parses fenced JSON and filters malformed actions', () => {
  const raw = `Here is your plan:
\`\`\`json
{
  "summary": "Guess Paper ke andar 2 folders bana raha hoon.",
  "steps": [
    {
      "title": "Guess Paper ke andar Physics folder banana",
      "action": { "type": "create_folder", "name": "Physics", "parentPathOrId": "Guess Paper" }
    },
    {
      "title": "Invalid step should be ignored",
      "action": { "type": "unknown_op" }
    },
    {
      "title": "Guess Paper ke andar Chemistry folder banana",
      "action": { "type": "create_folder", "name": "Chemistry", "parentPathOrId": "Guess Paper" }
    }
  ]
}
\`\`\``;

  const plan = parseAdminBuddyPlanResponse(raw);
  assert.ok(plan);
  assert.equal(plan!.steps.length, 2);
  assert.equal(plan!.steps[0].action.type, 'create_folder');
  assert.equal(plan!.steps[1].action.type, 'create_folder');
});
