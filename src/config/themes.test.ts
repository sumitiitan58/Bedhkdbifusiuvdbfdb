import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_ID,
  THEMES,
  THEME_CATEGORIES,
  THEME_STORAGE_KEY,
  filterThemes,
  getDefaultThemeForMode,
  getRandomThemeId,
  getThemeById,
  isValidThemeId,
  parseStoredThemeId,
  type ThemeCategory,
} from './themes';

test('THEMES exposes 16 unique visual identities across all 4 categories with spatial-glass default', () => {
  assert.equal(THEMES.length, 16);
  assert.equal(THEME_STORAGE_KEY, 'prepskm_active_theme');
  assert.equal(DEFAULT_THEME_ID, 'spatial-glass');

  const ids = new Set(THEMES.map((t) => t.id));
  assert.equal(ids.size, 16);

  // Every theme must have a distinct primary accent palette color
  const primarySwatches = new Set(THEMES.map((t) => t.swatches[1].toUpperCase()));
  assert.equal(
    primarySwatches.size,
    16,
    'Every theme should have a distinct primary accent color'
  );

  const validCategories = new Set<ThemeCategory>([
    'Modern',
    'Bold & Editorial',
    'Tech & Gaming',
    'Calm & Aesthetic',
  ]);
  for (const theme of THEMES) {
    assert.ok(validCategories.has(theme.category), `Invalid category for ${theme.id}`);
    assert.equal(theme.swatches.length, 3, `Expected 3 preview swatches for ${theme.id}`);
    assert.ok(theme.tagline.length > 0, `Missing tagline for ${theme.id}`);
    assert.ok(theme.preview.displayFont.length > 0, `Missing displayFont for ${theme.id}`);
  }

  // Ensure every category has at least 3 themes
  for (const cat of THEME_CATEGORIES) {
    if (cat === 'All') continue;
    const matches = filterThemes(THEMES, cat, '');
    assert.ok(matches.length >= 3, `Expected >= 3 themes in ${cat}, got ${matches.length}`);
  }

  const defaultTheme = getThemeById(DEFAULT_THEME_ID);
  assert.equal(defaultTheme.id, 'spatial-glass');
  assert.equal(defaultTheme.isDark, true);
  assert.equal(defaultTheme.isDefault, true);
});

test('filterThemes supports category filter, search query, and combined filters', () => {
  assert.equal(filterThemes(THEMES, 'All', '').length, 16);

  const techThemes = filterThemes(THEMES, 'Tech & Gaming', '');
  assert.ok(techThemes.every((t) => t.category === 'Tech & Gaming'));
  assert.ok(techThemes.some((t) => t.id === 'esports-hud'));
  assert.ok(techThemes.some((t) => t.id === 'cyberpunk-hud'));
  assert.ok(techThemes.some((t) => t.id === 'developer-cli'));

  const brutalMatches = filterThemes(THEMES, 'All', 'brutal');
  assert.equal(brutalMatches.length, 1);
  assert.equal(brutalMatches[0].id, 'neo-brutalism');

  const serifMatches = filterThemes(THEMES, 'Calm & Aesthetic', 'playfair');
  assert.equal(serifMatches.length, 1);
  assert.equal(serifMatches[0].id, 'japanese-zen');

  const noMatches = filterThemes(THEMES, 'Modern', 'cyberpunk');
  assert.equal(noMatches.length, 0);
});

test('getRandomThemeId always selects a valid theme different from the current theme', () => {
  for (const theme of THEMES) {
    const nextMin = getRandomThemeId(theme.id, () => 0);
    const nextMid = getRandomThemeId(theme.id, () => 0.5);
    const nextMax = getRandomThemeId(theme.id, () => 0.9999);
    assert.notEqual(nextMin, theme.id);
    assert.notEqual(nextMid, theme.id);
    assert.notEqual(nextMax, theme.id);
    assert.equal(isValidThemeId(nextMin), true);
    assert.equal(isValidThemeId(nextMid), true);
    assert.equal(isValidThemeId(nextMax), true);
  }
});

test('parseStoredThemeId resolves active IDs, migrates legacy 10-style IDs, and falls back safely', () => {
  assert.equal(parseStoredThemeId('neo-brutalism'), 'neo-brutalism');
  assert.equal(parseStoredThemeId('comic-pop-art'), 'comic-pop-art');

  // Legacy 10-style migration
  assert.equal(parseStoredThemeId('dark-blue-grid'), 'prepskm-dark');
  assert.equal(parseStoredThemeId(null, 'clean-daylight'), 'minimalist-light');
  assert.equal(parseStoredThemeId(null, 'warm-sepia-paper'), 'academic-notebook');
  assert.equal(parseStoredThemeId(null, 'cyber-mono-terminal'), 'developer-cli');
  assert.equal(parseStoredThemeId(null, 'emerald-bio-lab'), 'luxury-emerald-gold');

  // Legacy mode fallback
  assert.equal(parseStoredThemeId(null, null, 'light'), 'neo-brutalism');
  assert.equal(parseStoredThemeId(null, null, 'sepia'), 'academic-notebook');
  assert.equal(parseStoredThemeId(null, null, 'dark'), 'spatial-glass');
  assert.equal(parseStoredThemeId('non-existent', null, null), 'spatial-glass');
});

test('getDefaultThemeForMode maps dark, light, and sepia modes accurately', () => {
  assert.equal(getDefaultThemeForMode('dark'), 'spatial-glass');
  assert.equal(getDefaultThemeForMode('light'), 'neo-brutalism');
  assert.equal(getDefaultThemeForMode('sepia'), 'academic-notebook');
});
