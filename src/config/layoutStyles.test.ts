import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYOUT_STYLE_ID,
  LAYOUT_STYLES,
  LAYOUT_STORAGE_KEY,
  getLayoutStyleById,
  isValidLayoutStyleId,
  parseStoredLayoutStyleId,
} from './layoutStyles';

test('LAYOUT_STYLES exposes 8 distinct shell layout styles with compact-minimal default', () => {
  assert.equal(LAYOUT_STYLES.length, 8);
  assert.equal(LAYOUT_STORAGE_KEY, 'prepskm_layout_style');
  assert.equal(DEFAULT_LAYOUT_STYLE_ID, 'compact-minimal');

  const ids = new Set(LAYOUT_STYLES.map((l) => l.id));
  assert.equal(ids.size, 8);

  const defaultLayout = getLayoutStyleById(DEFAULT_LAYOUT_STYLE_ID);
  assert.equal(defaultLayout.id, 'compact-minimal');
  assert.equal(defaultLayout.sidebarPosition, 'none');
  assert.equal(defaultLayout.showTopRibbon, true);
  assert.equal(defaultLayout.showBottomDock, false);
});

test('every layout style defines valid structural navigation chrome without losing navigation', () => {
  for (const layout of LAYOUT_STYLES) {
    assert.ok(layout.name.length > 0, `Missing name for ${layout.id}`);
    assert.ok(layout.shortName.length > 0, `Missing shortName for ${layout.id}`);
    assert.ok(layout.tagline.length > 0, `Missing tagline for ${layout.id}`);
    // Every layout must expose at least one primary desktop navigation surface
    const hasDesktopNav =
      layout.sidebarPosition !== 'none' || layout.showTopRibbon || layout.showBottomDock;
    assert.equal(hasDesktopNav, true, `Layout ${layout.id} lacks desktop navigation surface`);
  }
});

test('parseStoredLayoutStyleId and isValidLayoutStyleId guard against invalid values', () => {
  assert.equal(isValidLayoutStyleId('floating-dock'), true);
  assert.equal(isValidLayoutStyleId('right-rail'), true);
  assert.equal(isValidLayoutStyleId('dual-studio'), true);
  assert.equal(isValidLayoutStyleId('invalid-layout'), false);

  assert.equal(parseStoredLayoutStyleId('right-rail'), 'right-rail');
  assert.equal(parseStoredLayoutStyleId('top-bar-only'), 'top-bar-only');
  assert.equal(parseStoredLayoutStyleId('unknown-style'), 'compact-minimal');
  assert.equal(parseStoredLayoutStyleId(null), 'compact-minimal');
  assert.equal(parseStoredLayoutStyleId(undefined), 'compact-minimal');
});
