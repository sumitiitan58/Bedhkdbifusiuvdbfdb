import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUBBLE_FORMULA_BANK,
  createBubbleGameState,
  getBubbleRankForScore,
  stepBubblePhysics,
  tapFormulaBubble,
} from './bubbleFormulaLogic';
import { filterByCurriculumChapters } from './curriculumFilterLogic';
import {
  applyZoneBossDefeat,
  createInitialEmpireState,
  ROBOT_AVATARS,
  speedUpConstructionPlot,
  startHouseConstructionPlot,
  tickConstructionPlots,
  upgradeEmpireWeapon,
  ZONE_BOSSES,
} from './empireBuilderLogic';

test('Bubble Formula pops correct bubble, advances score/coins/rank, and drops wrong bubble to game over', () => {
  let state = createBubbleGameState([]);
  state = { ...state, status: 'playing' };

  const correct = state.bubbles.find((b) => b.isCorrect);
  assert.ok(correct, 'must have a correct bubble');
  state = tapFormulaBubble(state, correct.id, []);
  assert.equal(state.lastEvent, 'pop');
  assert.ok(state.score > 0);
  assert.ok(state.coinsEarned > 0);
  assert.equal(state.round, 2);

  // Wrong tap drops bubble sharply; repeated wrong taps or physics ticks hit bottom -> gameover
  const wrong = state.bubbles.find((b) => !b.isCorrect);
  assert.ok(wrong, 'must have a wrong distractor bubble');
  const yBefore = wrong.yPct;
  state = tapFormulaBubble(state, wrong.id, []);
  const dropped = state.bubbles.find((b) => b.id === wrong.id);
  assert.ok(dropped && dropped.dropping && dropped.yPct > yBefore);

  // Step physics until bottom is reached
  for (let i = 0; i < 80 && state.status === 'playing'; i++) {
    state = stepBubblePhysics(state, 0.05);
  }
  assert.equal(state.status, 'gameover');
  assert.equal(state.lastEvent, 'floor-hit');
  assert.equal(getBubbleRankForScore(0).title, 'Formula Cadet');
  assert.equal(getBubbleRankForScore(1250).title, 'Rank Grandmaster');
});

test('Curriculum chapter filter defaults to all chapters when empty and filters strictly when selected', () => {
  const all = filterByCurriculumChapters(BUBBLE_FORMULA_BANK, []);
  assert.equal(all.length, BUBBLE_FORMULA_BANK.length);

  const electroOnly = filterByCurriculumChapters(BUBBLE_FORMULA_BANK, ['phy-electrostatics']);
  assert.ok(electroOnly.length >= 2);
  assert.ok(electroOnly.every((item) => item.chapterId === 'phy-electrostatics'));
});

test('Empire construction plots countdown, quiz speed-up completes house, zone boss unlocks area, and weapon upgrades', () => {
  // All 5 custom robot cards have real uploaded portrait paths
  assert.equal(ROBOT_AVATARS.length, 5);
  assert.ok(ROBOT_AVATARS.every((a) => a.avatarImage.startsWith('/assets/aistudio/')));

  const init = createInitialEmpireState('cyber-buddy', 'PrepsKM');
  const started = startHouseConstructionPlot(init);
  assert.ok(started.plot);
  assert.equal(started.next.activeConstructions?.length, 1);
  assert.equal(started.next.activeConstructions?.[0].remainingSec, 45);

  const ticked = tickConstructionPlots(started.next, 10);
  assert.equal(ticked.completedCount, 0);
  assert.equal(ticked.next.activeConstructions?.[0].remainingSec, 35);

  // Quiz speed-up finishes construction immediately
  const sped = speedUpConstructionPlot(ticked.next, started.plot.id, 45);
  assert.equal(sped.completed, true);
  assert.equal(sped.next.housesBuilt, init.housesBuilt + 1);
  assert.equal(sped.next.areaSqFt, init.areaSqFt + 25);

  // Zone AI boss defeat unlocks zone & awards significant coins
  const boss = ZONE_BOSSES[0];
  const afterBoss = applyZoneBossDefeat(sped.next, boss);
  assert.equal(afterBoss.firstTimeUnlock, true);
  assert.ok(afterBoss.next.unlockedZones?.includes(boss.unlocksZone));
  assert.equal(afterBoss.next.coins, sped.next.coins + boss.rewardCoins);

  // Weapon upgrade Mk I -> Mk II
  const upgraded = upgradeEmpireWeapon(afterBoss.next);
  assert.equal(upgraded.upgradedTo?.tier, 2);
  assert.equal(upgraded.next.weaponTier, 2);
});
