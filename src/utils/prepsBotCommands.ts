import { THEMES, type ThemeId } from '../config/themes';
import { LAYOUT_STYLES, type LayoutStyleId } from '../config/layoutStyles';
import type { StudentCohortId, ThemeMode } from '../types';

export interface PrepsBotCommandItem {
  id: string;
  label: string;
  command: string;
  description: string;
}

export interface PrepsBotCapabilityGroup {
  id: string;
  title: string;
  badge: string;
  items: PrepsBotCommandItem[];
}

export const PREPSBOT_CAPABILITY_GROUPS: PrepsBotCapabilityGroup[] = [
  {
    id: 'screenshots',
    title: 'Screenshots & Vision',
    badge: 'Capture',
    items: [
      {
        id: 'cap-shot',
        label: 'Capture Screen',
        command: '/screenshot',
        description: 'Snap a PNG screenshot of the current page',
      },
      {
        id: 'cap-solve',
        label: 'Solve Screen',
        command: '/solve',
        description: 'Look at the current screen and solve or explain it',
      },
      {
        id: 'cap-download',
        label: 'Download Shot',
        command: '/download-shot',
        description: 'Save the captured screenshot PNG to your device',
      },
    ],
  },
  {
    id: 'navigation',
    title: 'Jump Anywhere',
    badge: 'Navigate',
    items: [
      { id: 'nav-home', label: 'Home Desk', command: '/go home', description: 'Return to homepage & weekly schedule' },
      { id: 'nav-materials', label: 'Study Materials', command: '/go materials', description: 'Notes, formula sheets & chapter PDFs' },
      { id: 'nav-dpp', label: 'Chapter DPPs', command: '/go dpp', description: 'Timed daily practice problem sets' },
      { id: 'nav-mocks', label: 'CBT Mocks', command: '/go mocks', description: 'Full NTA JEE & NEET mock exams' },
      { id: 'nav-ai', label: 'Preps AI Tutor', command: '/go ai', description: 'Full-screen AI doubt & whiteboard tutor' },
      { id: 'nav-workspace', label: 'Workspace', command: '/go workspace', description: 'Backlog tracker & mastery planner' },
      { id: 'nav-mistakes', label: 'Mistake Book', command: '/go mistakes', description: 'Spaced repetition error notebook' },
      { id: 'nav-arena', label: 'Apex Arena', command: '/go arena', description: '10-second Formula Clash duels' },
      { id: 'nav-analytics', label: 'Analytics', command: '/go analytics', description: '5-factor Prep Score & accuracy trends' },
      { id: 'nav-settings', label: 'Settings', command: '/go settings', description: 'All A-to-Z theme, layout & app settings' },
      { id: 'nav-admin', label: 'Admin Panel', command: '/go admin', description: 'PDF uploader & content management' },
      { id: 'nav-cropper', label: 'PDF Cropper', command: '/go cropper', description: 'AI PDF question cropper tool' },
    ],
  },
  {
    id: 'themes',
    title: 'Themes & Layouts',
    badge: 'Design',
    items: [
      { id: 'th-clay', label: 'Clay 3D Pastel', command: '/theme claymorphism-pastel', description: 'Soft 3D pastel clay across all sections' },
      { id: 'th-glass', label: 'Spatial Glass', command: '/theme spatial-glass', description: 'Frosted obsidian glass default theme' },
      { id: 'th-brutal', label: 'Neo-Brutalism', command: '/theme neo-brutalism', description: 'High-contrast bold editorial ink theme' },
      { id: 'th-esports', label: 'Esports HUD', command: '/theme esports-hud', description: 'Tactical pro-gaming dark HUD theme' },
      { id: 'th-dark', label: 'Dark Mode', command: '/dark', description: 'Switch immediately to dark mode' },
      { id: 'th-light', label: 'Light Mode', command: '/light', description: 'Switch immediately to light mode' },
      { id: 'th-random', label: 'Surprise Theme', command: '/theme random', description: 'Switch to a random visual style from 16 themes' },
      { id: 'th-studio', label: 'Theme Studio', command: '/themes', description: 'Open the full 16-theme visual picker' },
      { id: 'ly-compact', label: 'Compact Minimal', command: '/layout compact-minimal', description: 'Zero-clutter compact top shell' },
      { id: 'ly-pill', label: 'Floating Pill Nav', command: '/layout floating-pill-nav', description: 'Puffy floating pill header bar' },
      { id: 'ly-sidebar', label: 'Classic Left Rail', command: '/layout classic-left', description: 'Classic left sidebar workspace layout' },
      { id: 'ly-dock', label: 'Floating Dock', command: '/layout floating-dock', description: 'Desktop floating bottom dock navigation' },
    ],
  },
  {
    id: 'study-tools',
    title: 'Page Control & Tools',
    badge: 'Tools',
    items: [
      { id: 'tl-zen', label: '25m Focus Timer', command: '/zen', description: 'Launch distraction-free Pomodoro Zen mode' },
      { id: 'tl-search', label: 'Quick Search', command: '/search', description: 'Open Cmd+K global command search' },
      { id: 'tl-down', label: 'Scroll Down', command: '/scroll down', description: 'Smoothly scroll down the current page' },
      { id: 'tl-up', label: 'Scroll Up', command: '/scroll up', description: 'Smoothly scroll up the current page' },
      { id: 'tl-top', label: 'Go to Top', command: '/top', description: 'Jump smoothly to top of page' },
      { id: 'tl-back', label: 'Go Back', command: '/back', description: 'Navigate to previous page' },
      { id: 'tl-voice', label: 'Toggle Voice', command: '/voice', description: 'Mute or unmute Buddy spoken replies' },
      { id: 'tl-lite', label: 'Toggle Lite Mode', command: '/lite', description: 'Reduce animations & data' },
      { id: 'tl-jee12', label: 'Track: 12th JEE', command: '/track class-12-jee', description: 'Switch curriculum to Class 12 JEE' },
      { id: 'tl-neet12', label: 'Track: 12th NEET', command: '/track class-12-neet', description: 'Switch curriculum to Class 12 NEET' },
      { id: 'tl-sleep', label: 'Sleep Buddy', command: '/sleep', description: 'Put Buddy on standby until "Hello Buddy"' },
    ],
  },
];

export type PrepsBotParsedAction =
  | { type: 'wake-greeting' }
  | { type: 'sleep' }
  | { type: 'quick-reply'; reply: string }
  | { type: 'screenshot'; autoSolve: boolean; prompt?: string }
  | { type: 'solve-last-screenshot'; prompt?: string }
  | { type: 'download-screenshot' }
  | { type: 'show-commands' }
  | { type: 'navigate'; path: string; label: string }
  | { type: 'history-back' }
  | { type: 'history-forward' }
  | { type: 'reload-page' }
  | { type: 'set-theme'; themeId: ThemeId; label: string }
  | { type: 'random-theme' }
  | { type: 'set-mode'; mode: ThemeMode }
  | { type: 'open-theme-studio' }
  | { type: 'set-layout'; layoutId: LayoutStyleId; label: string }
  | { type: 'toggle-zen' }
  | { type: 'open-search' }
  | { type: 'toggle-lite' }
  | { type: 'toggle-voice'; forced?: boolean }
  | { type: 'set-cohort'; cohortId: StudentCohortId; label: string }
  | { type: 'scroll-top' }
  | { type: 'scroll-bottom' }
  | { type: 'scroll-down' }
  | { type: 'scroll-up' }
  | { type: 'clear-chat' }
  | { type: 'ai-chat'; prompt: string };

const WAKE_WORD_REGEX =
  /(?:^|[\s,!.?।])(?:(?:hello|helo|halo|hey|hi|hii|ok|okay|oye|oi|sun|suno|yo|bhai|arey|arre|हेलो|हे|हाय|ओए|सुन|सुनो)\s+(?:buddy|badi|baddi|body|baddy|brody|बडी)|(?:hello|hey|hi)\s+(?:preps\s*bot|prepsbot|preps))[,:!\s।-]*(.*)$/i;

export interface BuddyWakeResult {
  woke: boolean;
  remainder: string;
}

/**
 * Detects "Hello Buddy" (and natural Hinglish/Hindi wake variations) from voice or text.
 */
export function detectBuddyWakeWord(rawTranscript: string): BuddyWakeResult {
  const clean = rawTranscript.trim();
  if (!clean) return { woke: false, remainder: '' };
  const match = clean.match(WAKE_WORD_REGEX);
  if (!match) return { woke: false, remainder: '' };
  return {
    woke: true,
    remainder: (match[1] ?? '').trim(),
  };
}

/**
 * Extracts an optional hidden `[CMD:...]` directive emitted by the instant Gemini Buddy
 * endpoint so natural indirect requests still execute exact UI actions.
 */
export function extractEmbeddedBuddyCommand(rawReply: string): {
  command: string | null;
  spokenText: string;
} {
  const match = rawReply.match(/\[CMD:([^\]]+)\]/i);
  if (!match) {
    return { command: null, spokenText: rawReply.trim() };
  }
  const command = match[1].trim();
  const spokenText = rawReply.replace(/\[CMD:[^\]]+\]/gi, '').trim();
  return { command: command || null, spokenText };
}

const ROUTE_ALIASES: Array<{ keywords: string[]; path: string; label: string }> = [
  { keywords: ['pdf cropper', 'pdf-cropper', 'cropper', 'crop'], path: '/tools/pdf-cropper', label: 'AI PDF Cropper' },
  { keywords: ['custom mock', 'custom test', 'builder'], path: '/cbt-mocks/builder', label: 'Custom Mock Builder' },
  { keywords: ['tukka lab', 'tukka-lab', 'tukka'], path: '/tukka-lab', label: 'Tukka Lab' },
  { keywords: ['preps ai', 'preps-ai', 'whiteboard', 'tutor', 'doubt', 'ai'], path: '/preps-ai', label: 'Preps AI Tutor' },
  { keywords: ['home', 'landing', 'start', 'main'], path: '/', label: 'Home Desk' },
  { keywords: ['workspace', 'planner', 'backlog', 'schedule'], path: '/workspace', label: 'Study Workspace' },
  { keywords: ['materials', 'material', 'notes', 'formula', 'pyqs', 'pyq', 'pdf'], path: '/materials', label: 'Study Materials' },
  { keywords: ['dpp', 'dpps', 'practice'], path: '/dpp', label: 'Chapter DPPs' },
  { keywords: ['mocks', 'mock', 'cbt', 'test', 'tests', 'exam'], path: '/cbt-mocks', label: 'CBT Mock Tests' },
  { keywords: ['mistakes', 'mistake', 'notebook', 'errors'], path: '/mistakes', label: 'Mistake Notebook' },
  { keywords: ['analytics', 'analysis', 'stats', 'score'], path: '/analytics', label: 'Analytics' },
  { keywords: ['arena', 'games', 'game', 'duel'], path: '/arena', label: 'Apex Arena' },
  { keywords: ['social', 'squad', 'squads', 'community', 'groups'], path: '/social', label: 'Social Squads' },
  { keywords: ['lectures', 'lecture', 'videos', 'video'], path: '/lectures', label: 'Video Lectures' },
  { keywords: ['settings', 'setting', 'profile', 'account'], path: '/profile?tab=settings', label: 'Profile & Settings' },
  { keywords: ['admin', 'upload', 'uploader', 'console'], path: '/admin', label: 'Admin Console' },
];

const COHORT_ALIASES: Array<{ keywords: string[]; cohortId: StudentCohortId; label: string }> = [
  { keywords: ['class-11-jee', '11 jee', '11th jee', 'jee 11'], cohortId: 'class-11-jee', label: 'Class 11 JEE' },
  { keywords: ['class-12-jee', '12 jee', '12th jee', 'jee 12', 'jee'], cohortId: 'class-12-jee', label: 'Class 12 JEE' },
  { keywords: ['jee-dropper', 'jee dropper', 'dropper jee', 'dropper'], cohortId: 'jee-dropper', label: 'JEE Dropper' },
  { keywords: ['class-11-neet', '11 neet', '11th neet', 'neet 11'], cohortId: 'class-11-neet', label: 'Class 11 NEET' },
  { keywords: ['class-12-neet', '12 neet', '12th neet', 'neet 12', 'neet'], cohortId: 'class-12-neet', label: 'Class 12 NEET' },
  { keywords: ['neet-dropper', 'neet dropper', 'dropper neet'], cohortId: 'neet-dropper', label: 'NEET Dropper' },
  { keywords: ['class-12-cbse', 'cbse', '12 cbse'], cohortId: 'class-12-cbse', label: 'Class 12 CBSE' },
  { keywords: ['class-12-bseb', 'bseb', 'bihar board'], cohortId: 'class-12-bseb', label: 'Class 12 BSEB' },
];

function matchTheme(query: string): { id: ThemeId; name: string } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const t of THEMES) {
    if (
      t.id === q ||
      t.name.toLowerCase() === q ||
      t.shortName.toLowerCase() === q ||
      t.id.includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.shortName.toLowerCase().includes(q)
    ) {
      return { id: t.id, name: t.name };
    }
  }
  if (q.includes('clay') || q.includes('pastel') || q.includes('3d')) {
    const clay = THEMES.find((t) => t.id === 'claymorphism-pastel');
    if (clay) return { id: clay.id, name: clay.name };
  }
  if (q.includes('glass') || q.includes('spatial')) {
    const glass = THEMES.find((t) => t.id === 'spatial-glass');
    if (glass) return { id: glass.id, name: glass.name };
  }
  if (q.includes('brutal')) {
    const brutal = THEMES.find((t) => t.id === 'neo-brutalism');
    if (brutal) return { id: brutal.id, name: brutal.name };
  }
  if (q.includes('esport')) {
    const esp = THEMES.find((t) => t.id === 'esports-hud');
    if (esp) return { id: esp.id, name: esp.name };
  }
  if (q.includes('cyber')) {
    const cyb = THEMES.find((t) => t.id === 'cyberpunk-hud');
    if (cyb) return { id: cyb.id, name: cyb.name };
  }
  if (q.includes('apple') || q.includes('clean') || q.includes('minimal')) {
    const found = THEMES.find((t) => t.id === 'minimalist-light');
    if (found) return { id: found.id, name: found.name };
  }
  if (q.includes('paper') || q.includes('sepia') || q.includes('book') || q.includes('notebook')) {
    const found = THEMES.find((t) => t.id === 'academic-notebook');
    if (found) return { id: found.id, name: found.name };
  }
  return null;
}

function matchLayout(query: string): { id: LayoutStyleId; name: string } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const layout of LAYOUT_STYLES) {
    if (
      layout.id === q ||
      layout.name.toLowerCase() === q ||
      layout.shortName.toLowerCase() === q ||
      layout.id.includes(q) ||
      layout.name.toLowerCase().includes(q)
    ) {
      return { id: layout.id, name: layout.name };
    }
  }
  if (q.includes('sidebar') || q.includes('left')) {
    const found = LAYOUT_STYLES.find((l) => l.id === 'classic-left');
    if (found) return { id: found.id, name: found.name };
  }
  if (q.includes('pill')) {
    const found = LAYOUT_STYLES.find((l) => l.id === 'floating-pill-nav');
    if (found) return { id: found.id, name: found.name };
  }
  if (q.includes('dock')) {
    const found = LAYOUT_STYLES.find((l) => l.id === 'floating-dock');
    if (found) return { id: found.id, name: found.name };
  }
  if (q.includes('compact') || q.includes('minimal')) {
    const found = LAYOUT_STYLES.find((l) => l.id === 'compact-minimal');
    if (found) return { id: found.id, name: found.name };
  }
  return null;
}

function matchRoute(query: string): { path: string; label: string } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const r of ROUTE_ALIASES) {
    if (r.keywords.some((kw) => q === kw || q.includes(kw))) {
      return { path: r.path, label: r.label };
    }
  }
  return null;
}

function matchCohort(query: string): { cohortId: StudentCohortId; label: string } | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  for (const c of COHORT_ALIASES) {
    if (c.keywords.some((kw) => q === kw || q.includes(kw))) {
      return { cohortId: c.cohortId, label: c.label };
    }
  }
  return null;
}

/**
 * Pure, deterministic 0ms command parser for Buddy (slash commands + natural Hinglish/Hindi/English).
 * Strips optional "Hello Buddy" prefix automatically, handles all app actions immediately,
 * gives instant friendly replies to casual greetings, and routes real questions/chat to Gemini instant stream.
 */
export function parsePrepsBotCommand(rawInput: string): PrepsBotParsedAction {
  const initialTrim = rawInput.trim();
  if (!initialTrim) {
    return { type: 'wake-greeting' };
  }

  // Strip "Hello Buddy" prefix if present
  const wake = detectBuddyWakeWord(initialTrim);
  const trimmed = wake.woke ? wake.remainder : initialTrim;
  if (wake.woke && !trimmed) {
    return { type: 'wake-greeting' };
  }

  const lower = trimmed.toLowerCase();

  // 0. Sleep / Dismiss Buddy
  if (
    lower === '/sleep' ||
    lower === '/bye' ||
    /^(?:bye|bye buddy|good\s*bye|so\s*ja|so\s*jao|sleep|band\s*ho\s*ja|band\s*kar|hat\s*ja|jao\s*ab|stop\s*listening|go\s*to\s*sleep)$/i.test(
      lower
    )
  ) {
    return { type: 'sleep' };
  }

  // 1. Help / Capabilities Directory ("see all possible things he can do")
  if (
    lower === '/help' ||
    lower === '/commands' ||
    lower === '/all' ||
    lower === 'help' ||
    lower === 'commands' ||
    /(?:what can you do|all commands|show commands|possible things|kya kya kar|kya kar sakte|kya kar sakta|capabilities|command list)/i.test(
      lower
    )
  ) {
    return { type: 'show-commands' };
  }

  // 2. Clear chat / caption
  if (lower === '/clear' || lower === 'clear chat' || lower === 'clear') {
    return { type: 'clear-chat' };
  }

  // 3. Screenshot & Vision commands
  if (lower === '/download-shot' || /(?:download|save)\s+(?:last\s+)?(?:screenshot|shot)/i.test(lower)) {
    return { type: 'download-screenshot' };
  }
  if (
    lower.startsWith('/solve') ||
    /(?:screen\s*(?:dekh|read|solve|explain)|ye\s*(?:question|sawal|page)\s*(?:solve|bata|samjha))/i.test(lower)
  ) {
    const rest = lower.startsWith('/solve') ? trimmed.slice(6).trim() : trimmed;
    return { type: 'solve-last-screenshot', prompt: rest || undefined };
  }
  if (
    lower.startsWith('/screenshot') ||
    lower.startsWith('/shot') ||
    lower.startsWith('/capture') ||
    /(?:take|capture|click|le\s*lo|lo|le|bana|grab|khich|kheench)\s*(?:a\s*)?(?:screen\s*shot|screenshot|screen)|(?:screen\s*shot|screenshot)\s*(?:le|lo|capture|take|solve|explain|khich)/i.test(
      lower
    ) ||
    lower === 'screenshot' ||
    lower === 'screen shot'
  ) {
    const autoSolve = /(?:solve|explain|analyze|read|batao|bata|samjha)/i.test(lower);
    const cleanedPrompt = trimmed
      .replace(/^\/(?:screenshot|shot|capture)\s*/i, '')
      .trim();
    return {
      type: 'screenshot',
      autoSolve,
      prompt: cleanedPrompt || undefined,
    };
  }

  // 4. Page Scroll & Browser History Control
  if (lower === '/top' || /(?:scroll\s*(?:to\s*)?top|upar\s*top|top\s*pe\s*ja|sabse\s*upar)/i.test(lower)) {
    return { type: 'scroll-top' };
  }
  if (lower === '/bottom' || /(?:scroll\s*(?:to\s*)?bottom|neeche\s*end|bottom\s*pe\s*ja|sabse\s*neeche)/i.test(lower)) {
    return { type: 'scroll-bottom' };
  }
  if (lower === '/scroll down' || /(?:scroll\s*down|neeche\s*scroll|niche\s*scroll|neeche\s*kar|niche\s*kar|thoda\s*neeche)/i.test(lower)) {
    return { type: 'scroll-down' };
  }
  if (lower === '/scroll up' || /(?:scroll\s*up|upar\s*scroll|upar\s*kar|thoda\s*upar)/i.test(lower)) {
    return { type: 'scroll-up' };
  }
  if (lower === '/back' || /^(?:go\s*back|back|piche\s*ja|peeche\s*ja|pichle\s*page|wapas\s*ja)$/i.test(lower)) {
    return { type: 'history-back' };
  }
  if (lower === '/forward' || /^(?:go\s*forward|forward|aage\s*ja)$/i.test(lower)) {
    return { type: 'history-forward' };
  }
  if (lower === '/reload' || /^(?:reload|refresh|page\s*refresh|reload\s*kar)$/i.test(lower)) {
    return { type: 'reload-page' };
  }

  // 5. Theme Studio & Theme Switching (English + Natural Hinglish)
  if (lower === '/themes' || /(?:open|show|khol|dikha)\s+theme\s+studio/i.test(lower)) {
    return { type: 'open-theme-studio' };
  }
  if (lower === '/theme random' || /(?:random|surprise|koi\s*bhi|badal\s*de)\s+theme/i.test(lower)) {
    return { type: 'random-theme' };
  }
  if (lower.startsWith('/theme ')) {
    const query = trimmed.slice(7).trim();
    const matched = matchTheme(query);
    if (matched) return { type: 'set-theme', themeId: matched.id, label: matched.name };
    return { type: 'open-theme-studio' };
  }
  if (
    /(?:switch|change|set|apply|lagao|laga|kar\s*de|karo|on\s*kar|chalu\s*kar|theme).*(?:theme|clay|pastel|brutal|glass|esport|cyber|apple|paper)|(?:clay|pastel|brutal|glass|esport|cyber)\s*(?:theme|laga|lagao|kar)/i.test(
      lower
    )
  ) {
    const matched = matchTheme(lower);
    if (matched) return { type: 'set-theme', themeId: matched.id, label: matched.name };
  }
  if (lower === '/dark' || /(?:dark\s*mode|dark\s*theme|andhera\s*mode|kala\s*mode)/i.test(lower)) {
    return { type: 'set-mode', mode: 'dark' };
  }
  if (lower === '/light' || /(?:light\s*mode|light\s*theme|white\s*mode|safed\s*mode)/i.test(lower)) {
    return { type: 'set-mode', mode: 'light' };
  }
  if (lower === '/sepia' || /(?:sepia\s*mode|paper\s*mode|reading\s*mode)/i.test(lower)) {
    return { type: 'set-mode', mode: 'sepia' };
  }

  // 6. Layout Switching (8 UI Shell Layouts)
  if (lower.startsWith('/layout ')) {
    const matched = matchLayout(trimmed.slice(8));
    if (matched) return { type: 'set-layout', layoutId: matched.id, label: matched.name };
  }
  if (/(?:switch|change|set|laga|kar)\s+(?:ui\s+)?layout|layout\s+(?:badal|change|set|laga)/i.test(lower)) {
    const matched = matchLayout(lower);
    if (matched) return { type: 'set-layout', layoutId: matched.id, label: matched.name };
  }

  // 7. Navigation commands (Prefix OR Suffix Hinglish verbs like "materials khol de")
  if (lower.startsWith('/go ') || lower.startsWith('/open ')) {
    const query = trimmed.replace(/^\/(?:go|open)\s+/i, '');
    const route = matchRoute(query);
    if (route) return { type: 'navigate', path: route.path, label: route.label };
  }
  if (/^(?:open|go to|navigate to|show|kholo|khol|le chalo|le chal)\s+(.+)$/i.test(lower)) {
    const target = lower.replace(/^(?:open|go to|navigate to|show|kholo|khol|le chalo|le chal)\s+/i, '');
    const route = matchRoute(target);
    if (route) return { type: 'navigate', path: route.path, label: route.label };
  }
  if (/\b(?:khol|kholo|khol\s*de|khol\s*do|dikha|dikhao|pe\s*ja|pe\s*le\s*chal|open\s*kar|laga\s*de)\b/i.test(lower)) {
    const route = matchRoute(lower);
    if (route) return { type: 'navigate', path: route.path, label: route.label };
  }

  // 8. Study Tools & App Controls
  if (lower === '/zen' || /(?:zen\s*mode|focus\s*timer|focus\s*mode|pomodoro|start\s*focus|padhai\s*timer)/i.test(lower)) {
    return { type: 'toggle-zen' };
  }
  if (lower === '/search' || /(?:open\s+search|command\s+palette|quick\s+search|search\s*khol)/i.test(lower)) {
    return { type: 'open-search' };
  }
  if (lower === '/lite' || /(?:toggle\s+lite|lite\s+mode)/i.test(lower)) {
    return { type: 'toggle-lite' };
  }
  if (lower === '/voice' || /(?:toggle\s+voice)/i.test(lower)) {
    return { type: 'toggle-voice' };
  }
  if (/(?:mute\s*voice|mute\s*ho\s*ja|chup\s*ho\s*ja|awaz\s*band|voice\s*off|silent\s*mode)/i.test(lower)) {
    return { type: 'toggle-voice', forced: false };
  }
  if (/(?:unmute|bol\s*ke\s*bata|voice\s*on|awaz\s*on|awaz\s*chalu)/i.test(lower)) {
    return { type: 'toggle-voice', forced: true };
  }
  if (lower.startsWith('/track ') || /(?:switch|change|set|kar)\s+(?:my\s+)?(?:track|cohort|class)\s+(?:to\s+)?/i.test(lower)) {
    const query = lower.replace(/^\/track\s+/i, '');
    const cohort = matchCohort(query);
    if (cohort) return { type: 'set-cohort', cohortId: cohort.cohortId, label: cohort.label };
  }

  // 9. Zero-Millisecond Friendly Dost Quick Replies (instant, zero network lag)
  if (/^(?:hi|hii|hello|hey|yo|bhai|dost|yaar|bro|sup|oye)$/i.test(lower)) {
    return { type: 'quick-reply', reply: 'Haan bhai bol! Kya scene hai, padhai karein ya koi command chalau?' };
  }
  if (/^(?:kaise\s*ho|kya\s*haal(?:\s*hai)?|how\s*are\s*you|all\s*good|sab\s*badhiya)\??$/i.test(lower)) {
    return { type: 'quick-reply', reply: 'Ekdum mast hoon yaar! Tu bata, aaj kaunsa chapter fodna hai?' };
  }
  if (/^(?:thanks|thank\s*you|thx|shukriya|dhanyawad|mast|awesome|nice|great|op|badhiya)(?:\s+buddy|\s+bhai|\s+yaar)?!?$/i.test(lower)) {
    return { type: 'quick-reply', reply: 'Arre dosti mein no thanks bhai! Kuch aur chahiye toh bas bol dena.' };
  }
  if (/^(?:good\s*morning|gm|subah\s*bakhair)(?:\s+buddy)?!?$/i.test(lower)) {
    return { type: 'quick-reply', reply: 'Good morning champion! Chalo aaj full focus se target complete karte hain.' };
  }
  if (/^(?:good\s*night|gn)(?:\s+buddy)?!?$/i.test(lower)) {
    return { type: 'quick-reply', reply: 'Good night dost! Acchi neend le, kal phir rank phodenge.' };
  }

  // 10. Default: Ultra-Instant Friend Chat + Smart Command AI Stream
  return { type: 'ai-chat', prompt: trimmed };
}
