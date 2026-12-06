import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CANONICAL_ORIGIN,
  buildMaterialSeoSummary,
  buildMockTestSeoSummary,
  buildSitemapXml,
  generateCleanSlug,
  getHierarchicalMaterialPath,
  getHierarchicalMockTestPath,
  resolveSubjectSlug,
  stripChapterNumberPrefix,
  type SitemapUrlEntry,
} from '../src/utils/seoHelpers';
import {
  ABOUT_FAQS,
  buildChapterFaqs,
  buildChapterSeoDescription,
  buildChapterSeoTitle,
  buildFaqPageJsonLd,
  buildTestSeoDescription,
  buildTestSeoTitle,
} from '../src/data/seoContent';
import {
  JEE_CONCISE_CHAPTERS,
  JEE_CONCISE_MATERIALS,
} from '../src/data/jeeConciseNotesCatalog';
import {
  PCMB_FORMULA_CHAPTERS,
  PCMB_FORMULA_MATERIALS,
} from '../src/data/pcmbFormulaSheetsCatalog';
import {
  STARTER_CHAPTERS,
  STARTER_MATERIALS,
  STARTER_SUBJECTS,
  STARTER_TESTS,
} from '../src/services/starterCatalog';
import {
  flattenClassGroupsToCohorts,
  STARTER_CLASS_GROUPS,
} from '../src/services/platformRegistry';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const ALL_COHORTS = flattenClassGroupsToCohorts(STARTER_CLASS_GROUPS);
const ALL_MATERIALS = [
  ...PCMB_FORMULA_MATERIALS,
  ...JEE_CONCISE_MATERIALS,
  ...STARTER_MATERIALS,
];
const ALL_CHAPTERS = [
  ...PCMB_FORMULA_CHAPTERS,
  ...JEE_CONCISE_CHAPTERS,
  ...STARTER_CHAPTERS,
];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCohortLabel(cohortId?: string): string {
  if (!cohortId) return 'JEE & NEET';
  return ALL_COHORTS.find((c) => c.id === cohortId)?.label ?? cohortId;
}

function getSubjectName(subjectId?: string): string {
  if (!subjectId) return 'Science';
  const found = STARTER_SUBJECTS.find((s) => s.id === subjectId);
  if (found) return found.name;
  if (subjectId === 'subj-mathematics') return 'Mathematics';
  if (subjectId === 'subj-physics') return 'Physics';
  if (subjectId === 'subj-chemistry') return 'Chemistry';
  if (subjectId === 'subj-biology') return 'Biology';
  return subjectId.replace(/^subj-/i, '');
}

interface PrerenderPage {
  outputPath: string;
  canonicalPath: string;
  title: string;
  description: string;
  jsonLd?: Record<string, unknown>;
  bodyHtml: string;
}

function buildShellHtml(params: {
  heading: string;
  eyebrow: string;
  intro: string;
  extraSectionsHtml?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
}): string {
  const breadcrumbHtml =
    params.breadcrumbs && params.breadcrumbs.length > 0
      ? `<nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:14px;color:#475569;">${params.breadcrumbs
          .map((item) =>
            item.href
              ? `<a href="${escapeHtml(item.href)}" style="color:#2563EB;text-decoration:none;">${escapeHtml(item.label)}</a>`
              : `<span>${escapeHtml(item.label)}</span>`
          )
          .join(' &rsaquo; ')}</nav>`
      : '';

  return `<div style="font-family:'DM Sans',system-ui,sans-serif;max-width:1120px;margin:0 auto;padding:24px 16px;color:#0B1B3B;">
  <header style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding-bottom:16px;border-bottom:1px solid #E2E8F0;">
    <a href="/" style="display:inline-flex;align-items:center;gap:10px;text-decoration:none;color:#0B1B3B;font-weight:800;font-size:20px;">
      <img src="/logo-96.png" alt="Prepskm Logo" width="38" height="38" />
      <span>prep<span style="color:#F97316;">skm</span>.in</span>
    </a>
    <nav aria-label="Primary navigation" style="display:flex;flex-wrap:wrap;gap:14px;font-size:14px;font-weight:600;">
      <a href="/" style="color:#2563EB;text-decoration:none;">Dashboard</a>
      <a href="/cbt-mocks" style="color:#2563EB;text-decoration:none;">All Tests (CBT)</a>
      <a href="/materials" style="color:#2563EB;text-decoration:none;">Study Materials</a>
      <a href="/dpp" style="color:#2563EB;text-decoration:none;">Chapter DPPs</a>
      <a href="/analytics" style="color:#2563EB;text-decoration:none;">Test Analysis</a>
      <a href="/preps-ai" style="color:#2563EB;text-decoration:none;">Preps AI</a>
      <a href="/about" style="color:#2563EB;text-decoration:none;">About Prepskm</a>
    </nav>
  </header>
  <main style="padding:28px 0;">
    ${breadcrumbHtml}
    <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#F97316;margin:0 0 8px;">${escapeHtml(params.eyebrow)}</p>
    <h1 style="font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:30px;line-height:1.2;font-weight:800;margin:0 0 12px;color:#0B1B3B;">${escapeHtml(params.heading)}</h1>
    <p style="font-size:15px;line-height:1.65;color:#475569;max-width:780px;margin:0 0 20px;">${escapeHtml(params.intro)}</p>
    ${params.extraSectionsHtml ?? ''}
  </main>
  <footer style="padding-top:16px;border-top:1px solid #E2E8F0;font-size:13px;color:#64748B;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;">
    <span>© Prepskm (prepskm.in) — Built for Indian students by Sumit (@unfiltereddsumit)</span>
    <span>
      <a href="/materials" style="color:#2563EB;text-decoration:none;margin-right:12px;">Study Materials</a>
      <a href="/cbt-mocks" style="color:#2563EB;text-decoration:none;margin-right:12px;">CBT Mocks</a>
      <a href="/dpp" style="color:#2563EB;text-decoration:none;margin-right:12px;">Chapter DPPs</a>
      <a href="/about" style="color:#2563EB;text-decoration:none;">About Prepskm</a>
    </span>
  </footer>
</div>`;
}

function injectPageIntoTemplate(template: string, page: PrerenderPage): string {
  const safeTitle = escapeHtml(page.title);
  const safeDesc = escapeHtml(page.description);
  const canonicalUrl = `${CANONICAL_ORIGIN}${page.canonicalPath}`;

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/i,
      `<meta property="og:url" content="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );

  if (page.jsonLd) {
    const ldTag = `    <script id="prepskm-ssr-ld" type="application/ld+json">${JSON.stringify(page.jsonLd)}</script>\n  </head>`;
    html = html.replace(/<\/head>/i, ldTag);
  }

  html = html.replace(
    /<div id="root">[\s\S]*?<\/div>\s*(?=<script\b)/i,
    `<div id="root">${page.bodyHtml}</div>\n    `
  );

  return html;
}

function writePrerenderedFile(routePath: string, html: string): void {
  const clean = routePath.replace(/^\/+|\/+$/g, '');
  if (!clean) return;
  const targetDir = path.join(DIST_DIR, clean);
  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
}

function main() {
  const templatePath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(templatePath)) {
    throw new Error('dist/index.html not found. Run `vite build` before prerender-seo.ts.');
  }

  const baseTemplate = fs.readFileSync(templatePath, 'utf-8');
  const todayIso = new Date().toISOString().slice(0, 10);
  const toIsoDate = (val: unknown): string =>
    typeof val === 'string' && val.length >= 10 ? val.slice(0, 10) : todayIso;

  const pages: PrerenderPage[] = [];
  const sitemapEntries: SitemapUrlEntry[] = [
    { loc: `${CANONICAL_ORIGIN}/`, lastmod: todayIso, changefreq: 'daily', priority: '1.0' },
    { loc: `${CANONICAL_ORIGIN}/cbt-mocks`, lastmod: todayIso, changefreq: 'daily', priority: '0.95' },
    { loc: `${CANONICAL_ORIGIN}/materials`, lastmod: todayIso, changefreq: 'daily', priority: '0.95' },
    { loc: `${CANONICAL_ORIGIN}/dpp`, lastmod: todayIso, changefreq: 'daily', priority: '0.9' },
    { loc: `${CANONICAL_ORIGIN}/preps-ai`, lastmod: todayIso, changefreq: 'weekly', priority: '0.9' },
    { loc: `${CANONICAL_ORIGIN}/community`, lastmod: todayIso, changefreq: 'daily', priority: '0.85' },
    { loc: `${CANONICAL_ORIGIN}/leaderboard`, lastmod: todayIso, changefreq: 'daily', priority: '0.85' },
    { loc: `${CANONICAL_ORIGIN}/games`, lastmod: todayIso, changefreq: 'weekly', priority: '0.85' },
    { loc: `${CANONICAL_ORIGIN}/workspace`, lastmod: todayIso, changefreq: 'weekly', priority: '0.8' },
    { loc: `${CANONICAL_ORIGIN}/mistakes`, lastmod: todayIso, changefreq: 'weekly', priority: '0.8' },
    { loc: `${CANONICAL_ORIGIN}/bseb-2027`, lastmod: todayIso, changefreq: 'weekly', priority: '0.9' },
    { loc: `${CANONICAL_ORIGIN}/lectures`, lastmod: todayIso, changefreq: 'weekly', priority: '0.8' },
    { loc: `${CANONICAL_ORIGIN}/about`, lastmod: todayIso, changefreq: 'monthly', priority: '0.7' },
    { loc: `${CANONICAL_ORIGIN}/privacy`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
    { loc: `${CANONICAL_ORIGIN}/terms`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
    { loc: `${CANONICAL_ORIGIN}/contact`, lastmod: todayIso, changefreq: 'monthly', priority: '0.5' },
  ];

  // 1. All 13 Core Brand Routes + Exam/Legal Hubs (Exact V2 Blueprint <=60 char titles, H1s, self-canonical & BreadcrumbList JSON-LD)
  const makeCoreBreadcrumb = (label: string, canonicalPath: string) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Prepskm', item: `${CANONICAL_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: label, item: `${CANONICAL_ORIGIN}${canonicalPath}` },
    ],
  });

  const aboutFaqHtml = `<section style="margin-top:24px;"><h2 style="font-size:20px;font-weight:700;margin:0 0 12px;">Frequently Asked Questions</h2>${ABOUT_FAQS.map(
    (faq) =>
      `<article style="margin-bottom:14px;padding:14px;border:1px solid #E2E8F0;border-radius:12px;background:#fff;"><h3 style="font-size:15px;font-weight:700;margin:0 0 6px;">${escapeHtml(
        faq.q
      )}</h3><p style="font-size:14px;line-height:1.6;color:#475569;margin:0;">${escapeHtml(
        faq.a
      )}</p></article>`
  ).join('')}</section>`;

  pages.push(
    {
      outputPath: '/cbt-mocks',
      canonicalPath: '/cbt-mocks',
      title: 'Free NTA CBT Mock Tests for JEE & NEET | Prepskm',
      description:
        'Attempt free NTA-pattern JEE Main, JEE Advanced, NEET UG, CBSE & BSEB 50% OMR mock tests with +4/-1 marking and 5-factor Prep Score analysis.',
      jsonLd: makeCoreBreadcrumb('CBT Mock Tests', '/cbt-mocks'),
      bodyHtml: buildShellHtml({
        eyebrow: 'NTA Computer Based Test Engine',
        heading: 'Free NTA CBT Mock Tests for JEE & NEET',
        intro:
          'Practice full-syllabus and part-syllabus mock tests in an authentic exam simulator featuring +4/-1 marking, live timer, and instant solutions.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'CBT Mocks' }],
      }),
    },
    {
      outputPath: '/materials',
      canonicalPath: '/materials',
      title: 'Free JEE, NEET & Board Notes, PYQs & Formula Sheets | Prepskm',
      description:
        'Download free chapter-wise JEE, NEET, CBSE & Bihar Board (BSEB) concise notes, formula sheets, and PYQs — plus launch timed Chapter DPPs inline.',
      jsonLd: makeCoreBreadcrumb('Study Materials', '/materials'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Chapter-Wise Study Library & Inline DPPs',
        heading: 'JEE, NEET & Board Study Materials Library',
        intro:
          'Browse structured NCERT-aligned chapter notes, high-yield formula sheets, mind maps, and PYQs across Physics, Chemistry, Mathematics, and Biology.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Study Materials' }],
      }),
    },
    {
      outputPath: '/dpp',
      canonicalPath: '/dpp',
      title: 'Chapter-Wise DPPs for JEE & NEET Practice | Prepskm',
      description:
        'Solve timed JEE Main, JEE Advanced, NEET, CBSE & BSEB chapter-wise Daily Practice Problems (DPPs) with instant scoring and step-by-step solutions.',
      jsonLd: makeCoreBreadcrumb('Chapter DPPs', '/dpp'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Daily Practice Problems',
        heading: 'Chapter-Wise Daily Practice Problems (DPPs)',
        intro:
          'Build exam speed and accuracy with focused chapter-wise DPPs covering Single MCQ, Multi-Correct, and Integer numerical questions.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Chapter DPPs' }],
      }),
    },
    {
      outputPath: '/preps-ai',
      canonicalPath: '/preps-ai',
      title: 'Preps AI — Free 24/7 JEE & NEET Doubt Solver | Prepskm',
      description:
        'Snap any textbook or handwritten JEE, NEET, CBSE or BSEB question for instant KaTeX Hinglish step-by-step solutions and Mistake Notebook save.',
      jsonLd: makeCoreBreadcrumb('Preps AI', '/preps-ai'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Preps AI Vision & Study Mentor',
        heading: 'Preps AI: Free JEE & NEET Doubt Solver',
        intro:
          'Upload any question photo or ask a concept doubt in English or Hinglish to get step-by-step KaTeX derivations and 1-click Mistake Notebook saves.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Preps AI' }],
      }),
    },
    {
      outputPath: '/community',
      canonicalPath: '/community',
      title: 'Prepskm Student Community — JEE & NEET Study Groups',
      description:
        'Join moderated Public or Private JEE, NEET, CBSE & Bihar Board study groups, follow peers, share doubt images, and solve together with zero 1-on-1 DMs.',
      jsonLd: makeCoreBreadcrumb('Student Community', '/community'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Moderated Group-Only Community',
        heading: 'Prepskm Student Community & Study Groups',
        intro:
          'Connect with fellow JEE, NEET, CBSE, and BSEB aspirants in moderated study groups, share KaTeX notes, and keep each other accountable.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Community' }],
      }),
    },
    {
      outputPath: '/leaderboard',
      canonicalPath: '/leaderboard',
      title: 'All-India JEE & NEET XP & Mock Leaderboard | Prepskm',
      description:
        'Climb 6 fair-play XP Rank Tiers from Spark to AIR Legend across Weekly and All-Time JEE, NEET, CBSE & Bihar Board leaderboards.',
      jsonLd: makeCoreBreadcrumb('XP Leaderboard', '/leaderboard'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Server-Verified XP Economy',
        heading: 'Prepskm All-India XP & Study Leaderboard',
        intro:
          'Earn verified XP from CBT mocks, DPPs, mistake re-tests, Pomodoro sprints, and study games with daily IST caps for fair play.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Leaderboard' }],
      }),
    },
    {
      outputPath: '/games',
      canonicalPath: '/games',
      title: '3D Apex Arena — Free JEE & NEET Study Games | Prepskm',
      description:
        'Play Formula Rush, Periodic Table Blitz, Assertion-Reason Arena, and Mental Calc Sprint — 60fps mobile-first active recall games with daily XP.',
      jsonLd: makeCoreBreadcrumb('Study Games', '/games'),
      bodyHtml: buildShellHtml({
        eyebrow: '60fps Mobile-First Active Recall',
        heading: 'Prepskm 3D Apex Arena: Study-Linked Games',
        intro:
          'Sharpen formulas, NCERT periodic exceptions, assertion-reason logic, and mental calculations with zero-bloat 60fps recall drills.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Study Games' }],
      }),
    },
    {
      outputPath: '/workspace',
      canonicalPath: '/workspace',
      title: 'Study Workspace, Backlog Tracker & Focus Timer | Prepskm',
      description:
        'Organize weekly JEE, NEET & Board study targets, run distraction-free Pomodoro sprints, and backup/restore your study workspace.',
      jsonLd: makeCoreBreadcrumb('Study Workspace', '/workspace'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Personal Study Operating System',
        heading: 'Prepskm Study Workspace & Backlog Tracker',
        intro:
          'Track syllabus completion, daily revision targets, and Pomodoro study blocks with local-first offline persistence.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Workspace' }],
      }),
    },
    {
      outputPath: '/mistakes',
      canonicalPath: '/mistakes',
      title: 'AI Mistake Notebook for JEE & NEET Revision | Prepskm',
      description:
        'Tag Silly, Concept, Formula & Time mistakes, save OCR solved doubts, and master Day 1/3/7/21 spaced repetition auto-retests.',
      jsonLd: makeCoreBreadcrumb('Mistake Notebook', '/mistakes'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Day 1/3/7/21 Spaced Repetition',
        heading: 'Mistake Notebook & Error Recovery Hub',
        intro:
          'Turn wrong and skipped questions into tagged error patterns and 1-click re-test drills to boost your Mistake Recovery score.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Mistake Notebook' }],
      }),
    },
    {
      outputPath: '/bseb-2027',
      canonicalPath: '/bseb-2027',
      title: 'Bihar Board 2027 Hub | BSEB 50% OMR & 3-Tier Bridge',
      description:
        'Official Bihar Board (BSEB) 2027 exam simulator with 50% OMR Over-Attempt Guard (70→35 / 100→50), 2M/5M Subjective Grader & Top 15 Bridge.',
      jsonLd: makeCoreBreadcrumb('BSEB 2027 Hub', '/bseb-2027'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Bihar Board (BSEB) & CBSE 2027 Bridge',
        heading: 'BSEB 2027 50% OMR Simulator, Subjective Grader & Subject Hub',
        intro:
          'Practice the authentic 70→35 and 100→50 double-choice OMR pattern, grade 2M/5M board answers, and bridge Boards to JEE/NEET across Top 15 chapters.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'BSEB 2027' }],
      }),
    },
    {
      outputPath: '/lectures',
      canonicalPath: '/lectures',
      title: 'Prepskm Video Lectures | JEE, NEET & Board Revision',
      description:
        'Watch chapter-wise concept revision video lectures for Class 9–12 Boards, JEE Main, JEE Advanced, and NEET UG paired with concise notes.',
      jsonLd: makeCoreBreadcrumb('Video Lectures', '/lectures'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Concept Video Library',
        heading: 'Chapter-Wise Concept Video Lectures on Prepskm',
        intro:
          'Revise key derivations, mechanisms, and exam shortcuts with focused concept lectures paired with concise PDFs and inline DPPs.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Video Lectures' }],
      }),
    },
    {
      outputPath: '/about',
      canonicalPath: '/about',
      title: 'About Prepskm — Free Platform by @unfiltereddsumit',
      description:
        'Discover how Prepskm (prepskm.in) built by @unfiltereddsumit delivers 100% free, ad-free JEE, NEET, CBSE & Bihar Board (BSEB) exam prep.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          makeCoreBreadcrumb('About Prepskm', '/about'),
          buildFaqPageJsonLd(ABOUT_FAQS),
        ],
      },
      bodyHtml: buildShellHtml({
        eyebrow: 'Built for Indian Students by @unfiltereddsumit',
        heading: 'About Prepskm',
        intro:
          'Prepskm (prepskm.in) unites chapter notes, inline DPPs, NTA CBT & BSEB OMR mocks, 5-factor Prep Score, Mistake Notebook SRS, and Preps AI Vision.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'About Prepskm' }],
        extraSectionsHtml: aboutFaqHtml,
      }),
    },
    {
      outputPath: '/privacy',
      canonicalPath: '/privacy',
      title: 'Privacy Policy | Prepskm',
      description:
        'How Prepskm protects student data, DPDP Act Section 9 minor safeguards, minimal Google sign-in scopes, and zero-ad privacy policy.',
      jsonLd: makeCoreBreadcrumb('Privacy Policy', '/privacy'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Student Privacy & DPDP Act Compliance',
        heading: 'Prepskm Privacy Policy',
        intro:
          'Prepskm is 100% ad-free, never sells student data, uses minimal Google login scopes, and enforces DPDP Act minor safety safeguards.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Privacy Policy' }],
      }),
    },
    {
      outputPath: '/terms',
      canonicalPath: '/terms',
      title: 'Terms of Service | Prepskm',
      description:
        'Terms of use, independent educational disclaimer, moderated group-only community conduct, and XP leaderboard fair-play rules.',
      jsonLd: makeCoreBreadcrumb('Terms of Service', '/terms'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Terms & Independent Disclaimer',
        heading: 'Prepskm Terms of Service',
        intro:
          'Prepskm is an independent student platform built by @unfiltereddsumit and is not affiliated with NTA, CBSE, or BSEB.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Terms of Service' }],
      }),
    },
    {
      outputPath: '/contact',
      canonicalPath: '/contact',
      title: 'Contact & Support | Prepskm (@prepskm)',
      description:
        'Reach the Prepskm team and @unfiltereddsumit via Telegram @prepskm or support email for bug reports, chapter requests, or moderation.',
      jsonLd: makeCoreBreadcrumb('Contact', '/contact'),
      bodyHtml: buildShellHtml({
        eyebrow: 'Official Support Channels',
        heading: 'Contact Prepskm (@prepskm)',
        intro:
          'Join the official @prepskm Telegram channel or reach out for chapter requests, exam errata, or moderation support.',
        breadcrumbs: [{ label: 'Home', href: '/' }, { label: 'Contact' }],
      }),
    }
  );

  // 2. Curated Top 9 Flagship Chapter Study Materials (pruned from 345 empty stubs -> ~25 high-value sitemap URLs)
  const seenOutputPaths = new Set<string>(pages.map((p) => p.outputPath));
  const FLAGSHIP_MATERIALS = ALL_MATERIALS.filter(
    (m) => m.isPublished !== false && Boolean(m.fileUrl)
  ).slice(0, 9);

  for (const material of FLAGSHIP_MATERIALS) {

    const subjectName = getSubjectName(material.subjectId);
    const chapter = ALL_CHAPTERS.find((c) => c.id === material.chapterId);
    const cleanChapter = stripChapterNumberPrefix(chapter?.name ?? material.title);
    const primaryCohortId = material.cohorts[0] ?? 'class-11-jee';
    const primaryCohortLabel = getCohortLabel(primaryCohortId);
    const rawLabel = `${material.sectionName ?? ''} ${material.title}`.toLowerCase();
    const resourceLabel = rawLabel.includes('formula')
      ? 'Formula Sheet'
      : rawLabel.includes('pyq') || rawLabel.includes('previous year')
        ? 'PYQ Archive'
        : 'Chapter Notes';

    const canonicalPath = getHierarchicalMaterialPath(material, {
      subjectName,
      cohortId: primaryCohortId,
    });
    const title = buildChapterSeoTitle(cleanChapter, resourceLabel, subjectName);
    const description = buildChapterSeoDescription({
      cleanChapterName: cleanChapter,
      resourceLabel,
      primaryCohortLabel,
      subjectName,
      customDescription: material.seoDescription,
    });
    const summary = buildMaterialSeoSummary({
      title: material.title,
      subjectName,
      chapterName: cleanChapter,
      sectionName: resourceLabel,
      cohortLabels: material.cohorts.map(getCohortLabel),
      description: material.description,
    });
    const chapterFaqs = buildChapterFaqs({
      chapterName: cleanChapter,
      subjectName,
      cohortLabel: primaryCohortLabel,
      resourceLabel,
    });

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': ['LearningResource', 'DigitalDocument'],
          name: title,
          headline: material.title,
          description,
          educationalLevel: material.cohorts.map(getCohortLabel).join(', ') || primaryCohortLabel,
          learningResourceType: resourceLabel,
          encodingFormat: 'application/pdf',
          inLanguage: 'en-IN',
          about: { '@type': 'Thing', name: `${subjectName} - ${cleanChapter}` },
          url: `${CANONICAL_ORIGIN}${canonicalPath}`,
          contentUrl: material.fileUrl.startsWith('http')
            ? material.fileUrl
            : `${CANONICAL_ORIGIN}${material.fileUrl}`,
          provider: {
            '@type': 'EducationalOrganization',
            name: 'PREPSKM.IN',
            url: CANONICAL_ORIGIN,
          },
          isAccessibleForFree: true,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_ORIGIN}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Study Materials',
              item: `${CANONICAL_ORIGIN}/materials`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: primaryCohortLabel,
              item: `${CANONICAL_ORIGIN}/materials?track=${encodeURIComponent(primaryCohortId)}`,
            },
            {
              '@type': 'ListItem',
              position: 4,
              name: `${cleanChapter} ${resourceLabel}`,
              item: `${CANONICAL_ORIGIN}${canonicalPath}`,
            },
          ],
        },
        buildFaqPageJsonLd(chapterFaqs),
      ],
    };

    const extraSectionsHtml = `<section style="padding:18px;border:1px solid #E2E8F0;border-radius:14px;background:#ffffff;margin-bottom:18px;">
      <h2 style="font-size:19px;font-weight:700;margin:0 0 8px;">Topic Overview &amp; Revision Guide</h2>
      <p style="font-size:14px;line-height:1.65;color:#475569;margin:0 0 12px;">${escapeHtml(summary)}</p>
      <a href="${escapeHtml(material.fileUrl)}" style="display:inline-block;padding:10px 16px;border-radius:10px;background:#0B1B3B;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">Download ${escapeHtml(cleanChapter)} ${escapeHtml(resourceLabel)} PDF</a>
    </section>
    <section>
      <h2 style="font-size:19px;font-weight:700;margin:0 0 10px;">Chapter Study FAQs</h2>
      ${chapterFaqs
        .map(
          (faq) =>
            `<article style="margin-bottom:12px;padding:14px;border:1px solid #E2E8F0;border-radius:12px;background:#fff;"><h3 style="font-size:15px;font-weight:700;margin:0 0 6px;">${escapeHtml(
              faq.q
            )}</h3><p style="font-size:14px;line-height:1.6;color:#475569;margin:0;">${escapeHtml(
              faq.a
            )}</p></article>`
        )
        .join('')}
    </section>`;

    const bodyHtml = buildShellHtml({
      eyebrow: `${primaryCohortLabel} · ${subjectName} · ${resourceLabel}`,
      heading: `${cleanChapter} ${resourceLabel} PDF — ${primaryCohortLabel} ${subjectName}`,
      intro: description,
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: 'Study Materials', href: '/materials' },
        { label: primaryCohortLabel, href: `/materials?track=${encodeURIComponent(primaryCohortId)}` },
        { label: cleanChapter },
      ],
      extraSectionsHtml,
    });

    if (!seenOutputPaths.has(canonicalPath)) {
      seenOutputPaths.add(canonicalPath);
      pages.push({
        outputPath: canonicalPath,
        canonicalPath,
        title,
        description,
        jsonLd,
        bodyHtml,
      });
    }

    sitemapEntries.push({
      loc: `${CANONICAL_ORIGIN}${canonicalPath}`,
      lastmod: toIsoDate(material.updatedAt),
      changefreq: 'weekly',
      priority: '0.85',
    });

    // Also pre-render clean chapter slug alias (e.g. /materials/class-12-jee/physics/electrostatics)
    if (canonicalPath.startsWith('/materials/')) {
      const cleanChapterSlug = generateCleanSlug(cleanChapter, 'chapter');
      const subjectSlug = resolveSubjectSlug(material.subjectId, subjectName);
      const classSlug = generateCleanSlug(primaryCohortId, 'class');
      const cleanAliasPath = `/materials/${classSlug}/${subjectSlug}/${cleanChapterSlug}`;
      if (!seenOutputPaths.has(cleanAliasPath)) {
        seenOutputPaths.add(cleanAliasPath);
        pages.push({
          outputPath: cleanAliasPath,
          canonicalPath,
          title,
          description,
          jsonLd,
          bodyHtml,
        });
      }
    }
  }

  // 3. Curated Starter CBT Mocks (pruned to published rich tests, excluded from bloating sitemap beyond 25 flagship URLs)
  for (const test of STARTER_TESTS.slice(0, 3)) {
    if (test.isPublished === false || test.status !== 'published') continue;
    const isDpp = test.destination === 'dpp';
    const cohortLabel = getCohortLabel(test.cohortId);
    const canonicalPath = getHierarchicalMockTestPath(test);
    const title = buildTestSeoTitle(test.title, isDpp);
    const description = buildTestSeoDescription({
      title: test.title,
      isDpp,
      cohortLabel,
      totalQuestions: test.totalQuestions,
      durationMinutes: test.durationMinutes,
      customDescription: test.seoDescription,
    });
    const summary = buildMockTestSeoSummary({
      title: test.title,
      examCategory: test.examType ?? test.examCategory,
      cohortLabel,
      durationMinutes: test.durationMinutes,
      totalQuestions: test.totalQuestions,
      totalMarks: test.totalMarks,
      positiveMarks: test.positiveMarks,
      negativeMarks: test.negativeMarks,
      negativeMarkingEnabled: test.negativeMarkingEnabled,
    });

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Quiz',
          name: test.title,
          description,
          educationalLevel: cohortLabel,
          url: `${CANONICAL_ORIGIN}${canonicalPath}`,
          provider: {
            '@type': 'EducationalOrganization',
            name: 'PREPSKM.IN',
            url: CANONICAL_ORIGIN,
          },
          isAccessibleForFree: true,
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_ORIGIN}/` },
            {
              '@type': 'ListItem',
              position: 2,
              name: isDpp ? 'Chapter-Wise DPPs' : 'CBT Mock Tests',
              item: `${CANONICAL_ORIGIN}${isDpp ? '/dpp' : '/cbt-mocks'}`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: test.title,
              item: `${CANONICAL_ORIGIN}${canonicalPath}`,
            },
          ],
        },
      ],
    };

    if (!seenOutputPaths.has(canonicalPath)) {
      seenOutputPaths.add(canonicalPath);
      pages.push({
        outputPath: canonicalPath,
        canonicalPath,
        title,
        description,
        jsonLd,
        bodyHtml: buildShellHtml({
          eyebrow: `${cohortLabel} · ${isDpp ? 'Chapter DPP' : 'NTA CBT Mock Test'}`,
          heading: test.title,
          intro: summary,
          breadcrumbs: [
            { label: 'Home', href: '/' },
            { label: isDpp ? 'Chapter DPPs' : 'CBT Mocks', href: isDpp ? '/dpp' : '/cbt-mocks' },
            { label: test.title },
          ],
        }),
      });
    }

    sitemapEntries.push({
      loc: `${CANONICAL_ORIGIN}${canonicalPath}`,
      lastmod: toIsoDate(test.updatedAt ?? test.createdAtIso),
      changefreq: 'weekly',
      priority: isDpp ? '0.8' : '0.9',
    });
  }

  for (const page of pages) {
    const rendered = injectPageIntoTemplate(baseTemplate, page);
    writePrerenderedFile(page.outputPath, rendered);
  }

  const sitemapXml = buildSitemapXml(sitemapEntries);
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  if (fs.existsSync(PUBLIC_DIR)) {
    fs.writeFileSync(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');
  }

  console.log(
    `[prerender-seo] Generated ${pages.length} pre-rendered HTML routes and sitemap.xml (${sitemapEntries.length} URLs).`
  );
}

main();
