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

test('UI_STYLES bridges all 16 theme presets with prepskm-dark as default', () => {
  assert.equal(UI_STYLES.length, 16);
  const uniqueIds = new Set(UI_STYLES.map((s) => s.id));
  assert.equal(uniqueIds.size, 16);

  const defaultPreset = getUiStyleById(DEFAULT_UI_STYLE_ID);
  assert.equal(defaultPreset.id, 'prepskm-dark');
  assert.equal(defaultPreset.isDark, true);
  assert.equal(defaultPreset.baseMode, 'dark');
});

test('UI_STYLES provides balanced Dark and Light/Sepia presets', () => {
  const darkPresets = filterUiStylesByCategory('dark');
  const lightPresets = filterUiStylesByCategory('light');
  const allPresets = filterUiStylesByCategory('all');

  assert.equal(allPresets.length, 16);
  assert.equal(darkPresets.length, 8);
  assert.equal(lightPresets.length, 8);
  assert.ok(lightPresets.some((s) => s.baseMode === 'light'));
  assert.ok(lightPresets.some((s) => s.baseMode === 'sepia'));
});

test('parseStoredUiStyleId validates stored style and migrates legacy style/mode cleanly', () => {
  assert.equal(parseStoredUiStyleId('neo-brutalism', 'dark'), 'neo-brutalism');
  assert.equal(parseStoredUiStyleId('emerald-bio-lab', 'dark'), 'luxury-emerald-gold');
  assert.equal(parseStoredUiStyleId('invalid-style', 'light'), 'minimalist-light');
  assert.equal(parseStoredUiStyleId(null, 'sepia'), 'academic-notebook');
  assert.equal(parseStoredUiStyleId(null, 'dark'), 'prepskm-dark');
  assert.equal(parseStoredUiStyleId(undefined, undefined), 'prepskm-dark');
});

test('getDefaultStyleForThemeMode maps light, sepia, and dark to matching presets', () => {
  assert.equal(getDefaultStyleForThemeMode('dark'), 'prepskm-dark');
  assert.equal(getDefaultStyleForThemeMode('light'), 'minimalist-light');
  assert.equal(getDefaultStyleForThemeMode('sepia'), 'academic-notebook');
});

test('isValidUiStyleId guards against unknown ids', () => {
  assert.equal(isValidUiStyleId('prepskm-dark'), true);
  assert.equal(isValidUiStyleId('developer-cli'), true);
  assert.equal(isValidUiStyleId('unknown-theme'), false);
  assert.equal(isValidUiStyleId(''), false);
});
