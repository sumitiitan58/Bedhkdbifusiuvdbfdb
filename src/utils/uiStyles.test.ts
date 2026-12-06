import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UI_STYLE_ID,
  UI_STYLES,
  filterUiStylesByCategory,
  getDefaultStyleForThemeMode,
  getUiStyleById,
  isValidUiStyleId,
  parseStoredUiStyleId,
} from './uiStyles';

test('UI_STYLES exposes exactly 10 unique student UI style presets with Dark Blue Grid as default', () => {
  assert.equal(UI_STYLES.length, 10);
  const uniqueIds = new Set(UI_STYLES.map((s) => s.id));
  assert.equal(uniqueIds.size, 10);

  const defaultPreset = getUiStyleById(DEFAULT_UI_STYLE_ID);
  assert.equal(defaultPreset.id, 'dark-blue-grid');
  assert.equal(defaultPreset.isDark, true);
  assert.equal(defaultPreset.baseMode, 'dark');
});

test('UI_STYLES provides balanced Dark and Light/Sepia presets', () => {
  const darkPresets = filterUiStylesByCategory('dark');
  const lightPresets = filterUiStylesByCategory('light');
  const allPresets = filterUiStylesByCategory('all');

  assert.equal(allPresets.length, 10);
  assert.equal(darkPresets.length, 6);
  assert.equal(lightPresets.length, 4);
  assert.ok(lightPresets.some((s) => s.baseMode === 'light'));
  assert.ok(lightPresets.some((s) => s.baseMode === 'sepia'));
});

test('parseStoredUiStyleId validates stored style and migrates legacy theme mode cleanly', () => {
  assert.equal(parseStoredUiStyleId('emerald-bio-lab', 'dark'), 'emerald-bio-lab');
  assert.equal(parseStoredUiStyleId('invalid-style', 'light'), 'clean-daylight');
  assert.equal(parseStoredUiStyleId(null, 'sepia'), 'warm-sepia-paper');
  assert.equal(parseStoredUiStyleId(null, 'dark'), 'dark-blue-grid');
  assert.equal(parseStoredUiStyleId(undefined, undefined), 'dark-blue-grid');
});

test('getDefaultStyleForThemeMode maps light, sepia, and dark to matching presets', () => {
  assert.equal(getDefaultStyleForThemeMode('dark'), 'dark-blue-grid');
  assert.equal(getDefaultStyleForThemeMode('light'), 'clean-daylight');
  assert.equal(getDefaultStyleForThemeMode('sepia'), 'warm-sepia-paper');
});

test('isValidUiStyleId guards against unknown ids', () => {
  assert.equal(isValidUiStyleId('nordic-slate-light'), true);
  assert.equal(isValidUiStyleId('cyber-mono-terminal'), true);
  assert.equal(isValidUiStyleId('unknown-theme'), false);
  assert.equal(isValidUiStyleId(''), false);
});
