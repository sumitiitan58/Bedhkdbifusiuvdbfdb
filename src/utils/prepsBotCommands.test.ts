import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PREPSBOT_CAPABILITY_GROUPS,
  detectBuddyWakeWord,
  extractEmbeddedBuddyCommand,
  parsePrepsBotCommand,
} from './prepsBotCommands.ts';

describe('PrepsBot Hello Buddy wake-word & command parser', () => {
  it('detects "Hello Buddy" wake phrases and strips them cleanly for instant execution', () => {
    assert.deepEqual(detectBuddyWakeWord('Hello Buddy'), {
      woke: true,
      remainder: '',
    });
    assert.deepEqual(detectBuddyWakeWord('Hello Buddy dark mode laga de'), {
      woke: true,
      remainder: 'dark mode laga de',
    });
    assert.deepEqual(detectBuddyWakeWord('Oye buddy, materials khol de'), {
      woke: true,
      remainder: 'materials khol de',
    });
    assert.deepEqual(detectBuddyWakeWord('normal physics question'), {
      woke: false,
      remainder: '',
    });

    assert.deepEqual(parsePrepsBotCommand('Hello Buddy'), { type: 'wake-greeting' });
    assert.deepEqual(parsePrepsBotCommand('Hello Buddy dark mode laga de'), {
      type: 'set-mode',
      mode: 'dark',
    });
    assert.deepEqual(parsePrepsBotCommand('Hello Buddy materials khol de'), {
      type: 'navigate',
      path: '/materials',
      label: 'Study Materials',
    });
  });

  it('parses screenshot, scroll, back, sleep, and Hinglish commands', () => {
    assert.deepEqual(parsePrepsBotCommand('/screenshot'), {
      type: 'screenshot',
      autoSolve: false,
      prompt: undefined,
    });
    assert.deepEqual(parsePrepsBotCommand('screen dekh ke solve kar'), {
      type: 'solve-last-screenshot',
      prompt: 'screen dekh ke solve kar',
    });
    assert.deepEqual(parsePrepsBotCommand('neeche scroll kar'), { type: 'scroll-down' });
    assert.deepEqual(parsePrepsBotCommand('upar scroll kar'), { type: 'scroll-up' });
    assert.deepEqual(parsePrepsBotCommand('piche ja'), { type: 'history-back' });
    assert.deepEqual(parsePrepsBotCommand('bye buddy'), { type: 'sleep' });
  });

  it('parses theme switching including Claymorphism Soft 3D Pastel & layouts', () => {
    assert.deepEqual(parsePrepsBotCommand('/theme claymorphism-pastel'), {
      type: 'set-theme',
      themeId: 'claymorphism-pastel',
      label: 'Claymorphism Soft 3D Pastel',
    });
    assert.deepEqual(parsePrepsBotCommand('clay theme laga de'), {
      type: 'set-theme',
      themeId: 'claymorphism-pastel',
      label: 'Claymorphism Soft 3D Pastel',
    });
    assert.deepEqual(parsePrepsBotCommand('/layout classic-left'), {
      type: 'set-layout',
      layoutId: 'classic-left',
      label: 'Classic Left Rail',
    });
  });

  it('extracts embedded [CMD:...] directives from Gemini instant friend replies', () => {
    const parsed = extractEmbeddedBuddyCommand(
      '[CMD:/dark] Arre bilkul bhai, dark mode laga diya! Ab aaram se padh.'
    );
    assert.equal(parsed.command, '/dark');
    assert.equal(parsed.spokenText, 'Arre bilkul bhai, dark mode laga diya! Ab aaram se padh.');

    const plain = extractEmbeddedBuddyCommand('Ekdum mast hoon yaar, bata kya padhna hai?');
    assert.equal(plain.command, null);
    assert.equal(plain.spokenText, 'Ekdum mast hoon yaar, bata kya padhna hai?');
  });

  it('gives 0ms friendly replies for casual pings and falls back to AI chat for real questions', () => {
    const ping = parsePrepsBotCommand('kaise ho');
    assert.equal(ping.type, 'quick-reply');

    assert.deepEqual(parsePrepsBotCommand('Explain Gauss law in 2 lines'), {
      type: 'ai-chat',
      prompt: 'Explain Gauss law in 2 lines',
    });

    const totalCommands = PREPSBOT_CAPABILITY_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
    assert.ok(totalCommands >= 25, `Expected at least 25 capability actions, got ${totalCommands}`);
  });
});
