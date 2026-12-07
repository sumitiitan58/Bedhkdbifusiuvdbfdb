import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  CANONICAL_ORIGIN,
  buildMaterialSeoSummary,
  buildMockTestSeoSummary,
  buildSitemapXml,
  generateCleanSlug,
  getHierarchicalMaterialPath,
  getHierarchicalMockTestPath,
  getMaterialSlug,
  getMockTestSlug,
  resolveSubjectSlug,
  stripChapterNumberPrefix,
  type SitemapUrlEntry,
} from './src/utils/seoHelpers';
import {
  ABOUT_FAQS,
  buildChapterFaqs,
  buildChapterSeoDescription,
  buildChapterSeoTitle,
  buildFaqPageJsonLd,
  buildTestSeoDescription,
  buildTestSeoTitle,
} from './src/data/seoContent';
import {
  AI_PROVIDER_REGISTRY,
  listConfiguredProviders,
  normalizeMessages,
  resolveCorsHeaders,
  runLiveTeacherLessonWithFallback,
  runPrepsAiWithFallback,
  runStructuredJsonWithFallback,
  runTutorStudioWithFallback,
  sanitizeClientContext,
  sanitizeErrorMessage,
} from './api/_lib/aiGateway';
import {
  JEE_CONCISE_CHAPTERS,
  JEE_CONCISE_MATERIALS,
} from './src/data/jeeConciseNotesCatalog';
import {
  PCMB_FORMULA_CHAPTERS,
  PCMB_FORMULA_MATERIALS,
} from './src/data/pcmbFormulaSheetsCatalog';
import {
  STARTER_CHAPTERS,
  STARTER_MATERIALS,
  STARTER_SUBJECTS,
  STARTER_TESTS,
} from './src/services/starterCatalog';
import { flattenClassGroupsToCohorts, STARTER_CLASS_GROUPS } from './src/services/platformRegistry';
import { createIngestionRouter } from './server/ingestion/ingestionRouter';
import { createMaterialsUploadRouter } from './server/materialsUploadRouter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ============================================================================
// AI COST SHIELD: SHA-256 SEMANTIC HASH CACHE (24h TTL, bounded 500 entries)
// ============================================================================
interface SemanticCacheEntry {
  payload: Record<string, unknown>;
  expiresAt: number;
}

const SEMANTIC_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const SEMANTIC_CACHE_MAX_ENTRIES = 500;
const semanticAiCache = new Map<string, SemanticCacheEntry>();

function buildSemanticHashKey(namespace: string, rawInput: string): string {
  const normalized = rawInput
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s+\-*/=^().,?]/gu, '')
    .trim();
  return crypto
    .createHash('sha256')
    .update(`${namespace}::${normalized}`)
    .digest('hex');
}

function getSemanticCache(key: string): Record<string, unknown> | null {
  const hit = semanticAiCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    semanticAiCache.delete(key);
    return null;
  }
  return hit.payload;
}

function setSemanticCache(key: string, payload: Record<string, unknown>): void {
  if (semanticAiCache.size >= SEMANTIC_CACHE_MAX_ENTRIES) {
    const oldestKey = semanticAiCache.keys().next().value;
    if (oldestKey) semanticAiCache.delete(oldestKey);
  }
  semanticAiCache.set(key, {
    payload,
    expiresAt: Date.now() + SEMANTIC_CACHE_TTL_MS,
  });
}

const GEMINI_MODEL = 'gemini-4-hydrogen';

const ALL_STATIC_COHORTS = flattenClassGroupsToCohorts(STARTER_CLASS_GROUPS);
const ALL_STATIC_MATERIALS = [
  ...PCMB_FORMULA_MATERIALS,
  ...JEE_CONCISE_MATERIALS,
  ...STARTER_MATERIALS,
];
const ALL_STATIC_CHAPTERS = [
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
  return ALL_STATIC_COHORTS.find((c) => c.id === cohortId)?.label ?? cohortId;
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

interface RouteSeoSnapshot {
  title: string;
  description: string;
  canonicalPath: string;
  keywords?: string;
  jsonLd?: Record<string, unknown>;
  bodyHtml?: string;
}

function resolveRouteSeo(reqPath: string): RouteSeoSnapshot | null {
  const cleanPath = reqPath.split('?')[0].replace(/\/+$/, '') || '/';

  const makeCoreBreadcrumb = (label: string, canonicalPath: string) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Prepskm', item: `${CANONICAL_ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: label, item: `${CANONICAL_ORIGIN}${canonicalPath}` },
    ],
  });

  if (cleanPath === '/') {
    return {
      title: 'Prepskm — Free JEE, NEET & Board CBT Mocks, Notes & DPPs',
      description:
        '100% Free, Ad-Free exam preparation for JEE Main, JEE Advanced, NEET UG, CBSE & Bihar Board (BSEB) — Chapter Notes, Inline DPPs, NTA CBT Mocks, Preps AI OCR & Study Games.',
      canonicalPath: '/',
    };
  }

  if (cleanPath === '/materials') {
    return {
      title: 'Free JEE, NEET & Board Notes, PYQs & Formula Sheets | Prepskm',
      description:
        'Download free chapter-wise JEE, NEET, CBSE & Bihar Board (BSEB) concise notes, formula sheets, and PYQs — plus launch timed Chapter DPPs inline on Prepskm.',
      canonicalPath: '/materials',
      jsonLd: makeCoreBreadcrumb('Study Materials', '/materials'),
    };
  }

  if (cleanPath === '/cbt-mocks' || cleanPath === '/tests') {
    return {
      title: 'Free NTA CBT Mock Tests for JEE & NEET | Prepskm',
      description:
        'Attempt free NTA-pattern JEE Main, JEE Advanced, NEET UG, CBSE & BSEB 50% OMR mock tests with +4/-1 marking, live timer, and 5-factor Prep Score analysis.',
      canonicalPath: '/cbt-mocks',
      jsonLd: makeCoreBreadcrumb('CBT Mock Tests', '/cbt-mocks'),
    };
  }

  if (cleanPath === '/dpp') {
    return {
      title: 'Chapter-Wise DPPs for JEE & NEET Practice | Prepskm',
      description:
        'Solve timed JEE Main, JEE Advanced, NEET, CBSE & BSEB chapter-wise Daily Practice Problems (DPPs) with instant scoring and step-by-step solutions.',
      canonicalPath: '/dpp',
      jsonLd: makeCoreBreadcrumb('Chapter DPPs', '/dpp'),
    };
  }

  if (cleanPath === '/bseb-2027') {
    return {
      title: 'Bihar Board 2027 Hub | BSEB 50% OMR & 3-Tier Bridge',
      description:
        'Official Bihar Board (BSEB) 2027 exam simulator with 50% OMR Over-Attempt Guard (70→35 / 100→50), 2M/5M Subjective Step-Marking Grader & Top 15 Bridge.',
      canonicalPath: '/bseb-2027',
      jsonLd: makeCoreBreadcrumb('BSEB 2027 Hub', '/bseb-2027'),
    };
  }

  if (cleanPath === '/analytics' || cleanPath === '/analysis') {
    return {
      title: 'Prepskm Analytics | 5-Factor Prep Score (0–100)',
      description:
        'Track your calibrated 5-factor Prep Score (0–100), Consistency, Mistake Recovery, predicted percentile, and backup/restore progress on Prepskm.',
      canonicalPath: '/analytics',
      jsonLd: makeCoreBreadcrumb('Analytics', '/analytics'),
    };
  }

  if (cleanPath === '/mistakes' || cleanPath === '/mistake-notebook') {
    return {
      title: 'AI Mistake Notebook for JEE & NEET Revision | Prepskm',
      description:
        'Tag Silly, Concept, Formula & Time mistakes, save OCR solved doubts, and master Day 1/3/7/21 spaced repetition auto-retests on Prepskm.',
      canonicalPath: '/mistakes',
      jsonLd: makeCoreBreadcrumb('Mistake Notebook', '/mistakes'),
    };
  }

  if (cleanPath === '/preps-ai') {
    return {
      title: 'Preps AI — Free 24/7 JEE & NEET Doubt Solver | Prepskm',
      description:
        'Snap any textbook or handwritten JEE, NEET, CBSE or BSEB question for instant KaTeX Hinglish step-by-step solutions, diagrams, and Mistake Notebook save.',
      canonicalPath: '/preps-ai',
      jsonLd: makeCoreBreadcrumb('Preps AI', '/preps-ai'),
    };
  }

  if (cleanPath === '/community') {
    return {
      title: 'Prepskm Student Community — JEE & NEET Study Groups',
      description:
        'Join moderated Public or Private JEE, NEET, CBSE & Bihar Board study groups, follow peers, share doubt images, and solve together with zero 1-on-1 DMs.',
      canonicalPath: '/community',
      jsonLd: makeCoreBreadcrumb('Student Community', '/community'),
    };
  }

  if (cleanPath === '/leaderboard') {
    return {
      title: 'All-India JEE & NEET XP & Mock Leaderboard | Prepskm',
      description:
        'Climb 6 fair-play XP Rank Tiers from Spark to AIR Legend across Weekly and All-Time JEE, NEET, CBSE & Bihar Board leaderboards.',
      canonicalPath: '/leaderboard',
      jsonLd: makeCoreBreadcrumb('XP Leaderboard', '/leaderboard'),
    };
  }

  if (cleanPath === '/games' || cleanPath === '/arena') {
    return {
      title: '3D Apex Arena — Free JEE & NEET Study Games | Prepskm',
      description:
        'Play Formula Rush, Periodic Table Blitz, Assertion-Reason Arena, and Mental Calc Sprint — 60fps mobile-first active recall games with daily XP.',
      canonicalPath: cleanPath === '/arena' ? '/arena' : '/games',
      jsonLd: makeCoreBreadcrumb('Study Games', '/games'),
    };
  }

  if (cleanPath === '/workspace') {
    return {
      title: 'Study Workspace, Backlog Tracker & Focus Timer | Prepskm',
      description:
        'Organize weekly JEE, NEET & Board study targets, run distraction-free Pomodoro sprints, and backup/restore your study workspace.',
      canonicalPath: '/workspace',
      jsonLd: makeCoreBreadcrumb('Study Workspace', '/workspace'),
    };
  }

  if (cleanPath === '/lectures') {
    return {
      title: 'Prepskm Video Lectures | JEE, NEET & Board Revision',
      description:
        'Watch chapter-wise concept revision video lectures for Class 9–12 Boards, JEE Main, JEE Advanced, and NEET UG paired with concise notes and DPPs.',
      canonicalPath: '/lectures',
      jsonLd: makeCoreBreadcrumb('Video Lectures', '/lectures'),
    };
  }

  if (cleanPath === '/privacy') {
    return {
      title: 'Privacy Policy | Prepskm',
      description:
        'How Prepskm protects student data, DPDP Act Section 9 minor safeguards, minimal Google sign-in scopes, and zero-ad privacy policy.',
      canonicalPath: '/privacy',
      jsonLd: makeCoreBreadcrumb('Privacy Policy', '/privacy'),
    };
  }

  if (cleanPath === '/terms') {
    return {
      title: 'Terms of Service | Prepskm',
      description:
        'Terms of use, independent educational disclaimer, moderated group-only community conduct, and XP leaderboard fair-play rules on Prepskm.',
      canonicalPath: '/terms',
      jsonLd: makeCoreBreadcrumb('Terms of Service', '/terms'),
    };
  }

  if (cleanPath === '/contact') {
    return {
      title: 'Contact & Support | Prepskm (@prepskm)',
      description:
        'Reach the Prepskm team and @unfiltereddsumit via Telegram @prepskm or support email for bug reports, chapter requests, or moderation.',
      canonicalPath: '/contact',
      jsonLd: makeCoreBreadcrumb('Contact', '/contact'),
    };
  }

  if (cleanPath === '/about') {
    const aboutFaqJsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        makeCoreBreadcrumb('About Prepskm', '/about'),
        buildFaqPageJsonLd(ABOUT_FAQS),
      ],
    };
    return {
      title: 'About Prepskm — Free Platform by @unfiltereddsumit',
      description:
        'Discover how Prepskm (prepskm.in) built by @unfiltereddsumit delivers 100% free, ad-free JEE, NEET, CBSE & Bihar Board (BSEB) exam prep.',
      canonicalPath: '/about',
      jsonLd: aboutFaqJsonLd,
    };
  }

  // Match /materials/:classSlug/:subjectSlug/:chapterSlug, /materials/:slug, /pyqs/:slug
  const hierarchicalMatMatch = cleanPath.match(/^\/materials\/([^/]+)\/([^/]+)\/([^/]+)$/);
  const flatMatMatch = cleanPath.match(/^\/(?:materials|pyqs)\/([^/]+)$/);
  const matSlug = (hierarchicalMatMatch?.[3] ?? flatMatMatch?.[1] ?? '').toLowerCase();

  if (matSlug) {
    let material = ALL_STATIC_MATERIALS.find(
      (m) =>
        getMaterialSlug(m) === matSlug ||
        m.id.toLowerCase() === matSlug ||
        (m.seoSlug && m.seoSlug.toLowerCase() === matSlug)
    );

    if (!material && hierarchicalMatMatch) {
      const requestedClass = hierarchicalMatMatch[1].toLowerCase();
      const requestedSubject = hierarchicalMatMatch[2].toLowerCase();
      material = ALL_STATIC_MATERIALS.find((m) => {
        const subjectSlug = resolveSubjectSlug(m.subjectId, getSubjectName(m.subjectId));
        if (subjectSlug !== requestedSubject) return false;
        const chapter = ALL_STATIC_CHAPTERS.find((c) => c.id === m.chapterId);
        const chapterCleanSlug = generateCleanSlug(
          stripChapterNumberPrefix(chapter?.name ?? m.title),
          'chapter'
        );
        if (chapterCleanSlug !== matSlug) return false;
        return m.cohorts.includes(requestedClass) || m.cohorts.length === 0;
      });
    }

    if (material) {
      const subjectName = getSubjectName(material.subjectId);
      const chapter = ALL_STATIC_CHAPTERS.find((c) => c.id === material.chapterId);
      const cleanChapter = stripChapterNumberPrefix(chapter?.name ?? material.title);
      const requestedClass = hierarchicalMatMatch?.[1];
      const primaryCohortId =
        requestedClass && material.cohorts.includes(requestedClass)
          ? requestedClass
          : material.cohorts[0] ?? 'class-11-jee';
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

      const bodyHtml = `
      <div style="font-family:'DM Sans',system-ui,sans-serif;max-width:960px;margin:0 auto;padding:24px 16px;color:#0B1B3B;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:12px;">
          <a href="/">Home</a> &rsaquo; <a href="/materials">Study Materials</a> &rsaquo; <a href="/materials?track=${encodeURIComponent(primaryCohortId)}">${escapeHtml(primaryCohortLabel)}</a> &rsaquo; <span>${escapeHtml(cleanChapter)}</span>
        </nav>
        <h1 style="font-size:28px;font-weight:800;margin:0 0 12px;">${escapeHtml(cleanChapter)} ${escapeHtml(resourceLabel)} PDF — ${escapeHtml(primaryCohortLabel)} ${escapeHtml(subjectName)}</h1>
        <p style="font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(summary)}</p>
        <h2 style="font-size:20px;font-weight:700;margin:20px 0 8px;">Topic Overview &amp; Revision Guide</h2>
        <p style="font-size:14px;color:#475569;">${escapeHtml(material.description || description)}</p>
        <p style="margin-top:16px;"><a href="${escapeHtml(material.fileUrl)}">Download ${escapeHtml(material.fileName || material.title)} PDF</a></p>
      </div>`;

      return {
        title,
        description,
        canonicalPath,
        keywords: material.seoKeywords,
        jsonLd,
        bodyHtml,
      };
    }
  }

  // Match /cbt-mocks/:examSlug/:testSlug, /cbt-mocks/:slug, /dpp/:classSlug/:chapterSlug
  const testMatch =
    cleanPath.match(/^\/cbt-mocks\/[^/]+\/([^/]+)$/) ||
    cleanPath.match(/^\/cbt-mocks\/([^/]+)$/) ||
    cleanPath.match(/^\/dpp\/[^/]+\/([^/]+)$/);
  const testSlug = (testMatch?.[1] ?? '').toLowerCase();

  if (testSlug) {
    const test = STARTER_TESTS.find(
      (t) =>
        t.status === 'published' &&
        (getMockTestSlug(t) === testSlug || t.id.toLowerCase() === testSlug)
    );
    if (test) {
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

      const bodyHtml = `
      <div style="font-family:'DM Sans',system-ui,sans-serif;max-width:960px;margin:0 auto;padding:24px 16px;color:#0B1B3B;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:12px;">
          <a href="/">Home</a> &rsaquo; <a href="${isDpp ? '/dpp' : '/cbt-mocks'}">${isDpp ? 'Chapter-Wise DPPs' : 'CBT Mock Tests'}</a> &rsaquo; <span>${escapeHtml(test.title)}</span>
        </nav>
        <h1 style="font-size:28px;font-weight:800;margin:0 0 12px;">${escapeHtml(test.title)}</h1>
        <p style="font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(summary)}</p>
      </div>`;

      return { title, description, canonicalPath, jsonLd, bodyHtml };
    }
  }

  return null;
}

function injectRouteSeoIntoHtml(html: string, seo: RouteSeoSnapshot): string {
  const safeTitle = escapeHtml(seo.title);
  const safeDesc = escapeHtml(seo.description);
  const canonicalUrl = `${CANONICAL_ORIGIN}${seo.canonicalPath}`;

  let out = html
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

  if (seo.jsonLd) {
    const ldScript = `<script id="prepskm-ssr-ld" type="application/ld+json">${JSON.stringify(seo.jsonLd)}</script>\n  </head>`;
    out = out.replace(/<\/head>/i, ldScript);
  }

  if (seo.bodyHtml) {
    out = out.replace(
      /<div id="root">[\s\S]*?<\/div>\s*<script type="module"/i,
      `<div id="root">${seo.bodyHtml}</div>\n    <script type="module"`
    );
  }

  return out;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to enable AI features.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = sanitizeErrorMessage(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'AI provider key was rejected. Please verify your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('402') || raw.toLowerCase().includes('prepayment credits are depleted')) {
    return {
      status: 402,
      message: 'Gemini API credits are depleted. Please update your billing or API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI API quota reached temporarily. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'AI request failed.',
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Permanent 301 Canonical Apex Redirect: www.prepskm.in/* -> https://prepskm.in/*
  app.use((req, res, next) => {
    const host = String(req.headers.host || '').toLowerCase();
    if (host === 'www.prepskm.in') {
      res.redirect(301, `https://prepskm.in${req.originalUrl}`);
      return;
    }
    next();
  });

  // Unified CORS middleware across ALL /api/* routes (prepskm.in, www.prepskm.in, *.vercel.app, localhost & AI Studio preview)
  app.use('/api', (req, res, next) => {
    const corsHeaders = resolveCorsHeaders(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      'GET, POST, PUT, DELETE, OPTIONS'
    );
    for (const [key, value] of Object.entries(corsHeaders)) {
      if (key.toLowerCase() === 'content-type') continue;
      res.setHeader(key, value);
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    const configuredProviders = listConfiguredProviders(process.env);
    res.json({
      ok: true,
      service: 'prepskm-api',
      aiConfigured: configuredProviders.length > 0,
      providersReady: configuredProviders.length,
      configuredProviders,
      supportedProviders: AI_PROVIDER_REGISTRY.length,
    });
  });

  // Curated 25-URL Flagship XML Sitemap (13 Core Routes + 3 Exam Hubs + Top 9 Flagship Chapters — zero thin stubs)
  app.get('/sitemap.xml', async (_req, res) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const toIsoDate = (val: unknown): string =>
      typeof val === 'string' && val.length >= 10 ? val.slice(0, 10) : todayIso;

    const entries: SitemapUrlEntry[] = [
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

    // Add top 9 rich flagship chapter PDFs (total ~25 curated high-value URLs, zero empty stubs)
    const flagshipMats = ALL_STATIC_MATERIALS.filter(
      (m) => m.isPublished !== false && Boolean(m.fileUrl)
    ).slice(0, 9);
    for (const mat of flagshipMats) {
      const routePath = getHierarchicalMaterialPath(mat, {
        subjectName: getSubjectName(mat.subjectId),
        cohortId: mat.cohorts[0],
      });
      entries.push({
        loc: `${CANONICAL_ORIGIN}${routePath}`,
        lastmod: toIsoDate(mat.updatedAt),
        changefreq: 'weekly',
        priority: '0.85',
      });
    }

    const xml = buildSitemapXml(entries);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(xml);
  });

  // 1. Dynamic AI IQ, Priority ("Kya Jaruri Hai / Kya Nahi") & Strategy Mentor (Auto Multi-Provider Failover)
  app.post('/api/gemini/mentor', async (req, res) => {
    try {
      const {
        studentName = 'Student',
        cohortLabel = 'Class 12 JEE',
        attemptsCount = 0,
        averageAccuracy = 0,
        averageIqScore = 0,
        latestIqScore = 0,
        paceSummary = { tooFast: 0, optimal: 0, tooSlow: 0, unattempted: 0 },
        subjectPerformance = [],
        weakChapters = [],
        weeklyCompletionPercent = 0,
        userQuestion = '',
      } = req.body ?? {};

      const prompt = [
        `Student: ${studentName} | Track: ${cohortLabel}`,
        `Tests Taken: ${attemptsCount} | Overall Accuracy: ${averageAccuracy}% | Latest IQ Score: ${latestIqScore}/150 (Avg IQ: ${averageIqScore}/150)`,
        `Pacing Totals -> Too Fast (rushing): ${paceSummary.tooFast ?? 0}, Optimal Pace: ${paceSummary.optimal ?? 0}, Too Slow: ${paceSummary.tooSlow ?? 0}, Skipped: ${paceSummary.unattempted ?? 0}`,
        `Weekly Schedule Completion: ${weeklyCompletionPercent}%`,
        `Subject Breakdown: ${JSON.stringify(subjectPerformance)}`,
        `Weakest Chapters: ${JSON.stringify(weakChapters)}`,
        userQuestion
          ? `Student's Direct Question: "${String(userQuestion).slice(0, 600)}"`
          : 'Student wants a clear high-ROI diagnosis of their Exam IQ, what is strictly essential ("Kya Jaruri Hai"), what to avoid/skip ("Kya Jaruri Nahi Hai"), and a crisp 7-day execution plan.',
        '',
        'Return ONLY valid JSON matching this exact structure (no markdown):',
        '{"headline":"string","iqDiagnosis":"string","mustDoPriorities":["string"],"avoidOrSkip":["string"],"sevenDayPlan":[{"day":"Day 1","focus":"string"}],"directAnswer":"string"}',
      ].join('\n');

      const result = await runStructuredJsonWithFallback({
        systemPrompt:
          'You are Preps AI, a friendly Indian JEE Main, JEE Advanced, NEET UG & CBSE Board bhaiya/mentor at PREPSKM.IN. ' +
          'Speak warmly, practically, and encouragingly in natural Hinglish. Strictly ground all advice in the student exact subjects, weak chapters, and question. Never use raw markdown symbols (#, **, *, _, backticks). Output ONLY valid JSON.',
        userPrompt: prompt,
        env: process.env,
        maxTokens: 1800,
        validator: (parsed) => typeof parsed.headline === 'string' && Array.isArray(parsed.mustDoPriorities),
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      res.json({ ok: true, mentor: result.data, provider: result.provider });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 2. Dynamic AI PDF / Image / Text Question Paper Extractor for Admin Builder
  app.post('/api/gemini/extract-pdf', async (req, res) => {
    try {
      const {
        fileBase64,
        mimeType = 'application/pdf',
        rawTextInput = '',
        defaultSubject = 'Physics',
        examType = 'JEE Main',
        maxQuestions = 20,
      } = req.body ?? {};

      if (!fileBase64 && !String(rawTextInput).trim()) {
        res.status(400).json({
          ok: false,
          error: 'Upload a PDF/image file or paste question text to extract questions.',
        });
        return;
      }

      const instruction = [
        `Extract up to ${Math.min(40, Math.max(1, Number(maxQuestions) || 20))} exam questions from the attached ${examType} document/text.`,
        `Default subject if not specified in the paper: ${defaultSubject}.`,
        'Rules:',
        '- Identify questionType accurately as "single-mcq", "multi-mcq", or "integer".',
        '- For single-mcq and multi-mcq, extract exactly 4 clean optionTexts (without leading "A.", "B." prefixes if possible) and set correctOptionIndices (0-based indices 0..3). If an answer key is not explicitly shown in the PDF, solve the question carefully and provide the verified correctOptionIndices or numericalAnswer.',
        '- For integer questions, set numericalAnswer as a clean number string (e.g. "5" or "24.5") and leave optionTexts empty.',
        '- Always include a concise, accurate solutionText explaining how to arrive at the answer.',
        '- Detect subjectName (Physics, Chemistry, Mathematics, or Biology), chapterName, and difficultyTier ("Easy", "Moderate", "Hard", or "Very Hard") for each question.',
      ].join('\n');

      // Text-only extraction runs through the full 5-provider automatic failover chain
      if (!fileBase64) {
        const textResult = await runStructuredJsonWithFallback({
          systemPrompt:
            'You are an expert Indian JEE/NEET exam digitizer. Extract clean, accurate questions, options, verified answer keys, difficultyTier, and concise step-by-step solutions in strict JSON.',
          userPrompt: `${instruction}\n\nSOURCE TEXT:\n${String(rawTextInput).slice(0, 30000)}\n\nReturn ONLY valid JSON: {"questions":[{"questionNumber":1,"subjectName":"string","chapterName":"string","difficultyTier":"Moderate","questionType":"single-mcq","questionText":"string","optionTexts":["A","B","C","D"],"correctOptionIndices":[0],"numericalAnswer":"","solutionText":"string"}]}`,
          env: process.env,
          maxTokens: 3200,
          validator: (parsed) => Array.isArray(parsed.questions),
        });

        if (!textResult.ok) {
          res.status(503).json({
            ok: false,
            error: textResult.error,
            attemptedProviders: textResult.attemptedProviders,
            providerErrors: textResult.providerErrors,
          });
          return;
        }
        res.json({
          ok: true,
          questions: Array.isArray(textResult.data.questions) ? textResult.data.questions : [],
          provider: textResult.provider,
        });
        return;
      }

      const ai = getGeminiClient();
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
        {
          inlineData: {
            mimeType: String(mimeType),
            data: String(fileBase64),
          },
        },
        {
          text: rawTextInput ? `${instruction}\n\nSOURCE TEXT:\n${String(rawTextInput).slice(0, 30000)}` : instruction,
        },
      ];

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts },
        config: {
          systemInstruction:
            'You are an expert Indian JEE/NEET exam digitizer. Extract clean, accurate questions, options, verified answer keys, difficultyTier, and concise step-by-step solutions in strict JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionNumber: { type: Type.INTEGER },
                    subjectName: { type: Type.STRING },
                    chapterName: { type: Type.STRING },
                    difficultyTier: { type: Type.STRING },
                    questionType: {
                      type: Type.STRING,
                      description: 'Must be single-mcq, multi-mcq, or integer',
                    },
                    questionText: { type: Type.STRING },
                    optionTexts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    correctOptionIndices: {
                      type: Type.ARRAY,
                      items: { type: Type.INTEGER },
                    },
                    numericalAnswer: { type: Type.STRING },
                    solutionText: { type: Type.STRING },
                  },
                  required: ['questionNumber', 'subjectName', 'questionType', 'questionText', 'solutionText'],
                },
              },
            },
            required: ['questions'],
          },
        },
      });

      const jsonText = (response.text ?? '{"questions":[]}').trim();
      const parsed = JSON.parse(jsonText) as { questions?: unknown[] };
      res.json({ ok: true, questions: Array.isArray(parsed.questions) ? parsed.questions : [], provider: 'gemini' });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 2b. In-Chat Educational Scientific Diagram Generator (Crisp Inline Vector SVG via Gemini)
  app.post('/api/gemini/diagram', async (req, res) => {
    try {
      const { prompt = '', subject = 'Science' } = req.body ?? {};
      const cleanPrompt = String(prompt ?? '').trim().slice(0, 500);
      if (!cleanPrompt) {
        res.status(400).json({ ok: false, error: 'A diagram topic prompt is required.' });
        return;
      }

      if (listConfiguredProviders(process.env).length === 0) {
        res.status(503).json({
          ok: false,
          error: 'No AI provider keys configured; use instant local scientific diagram renderer.',
        });
        return;
      }

      const diagramPrompt = [
        `Create a clean, textbook-grade educational scientific SVG diagram for Indian JEE/NEET students.`,
        `Topic: ${cleanPrompt}`,
        `Subject hint: ${subject}`,
        'Requirements:',
        '- Return a valid SVG with viewBox="0 0 640 360" and clean dark/high-contrast slate background (#0f172a) with bright legible labels (#f8fafc, #38bdf8, #34d399, #fbbf24, #f472b6).',
        '- Use crisp geometric shapes (rect, circle, path, line, polygon, text) with clear arrows, vector labels, chemical bonds, or anatomical labels.',
        '- NO <script>, NO event handlers, NO <foreignObject>, NO external image URLs.',
        '- Output ONLY valid JSON: {"title":"string","subject":"Physics|Chemistry|Mathematics|Biology","caption":"string","concepts":["concept 1","concept 2"],"svgMarkup":"<svg viewBox=\\"0 0 640 360\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>"}',
      ].join('\n');

      const result = await runStructuredJsonWithFallback({
        systemPrompt:
          'You are an expert scientific textbook illustrator for JEE/NEET Physics, Chemistry, Mathematics, and Biology. Generate accurate, clean, labeled SVG diagrams in strict JSON.',
        userPrompt: diagramPrompt,
        env: process.env,
        maxTokens: 2400,
        validator: (parsed) =>
          typeof parsed.svgMarkup === 'string' && parsed.svgMarkup.includes('<svg'),
      });

      if (result.ok) {
        res.json({
          ok: true,
          diagram: {
            title: String(result.data.title ?? cleanPrompt.slice(0, 60)),
            subject: String(result.data.subject ?? subject),
            caption: String(result.data.caption ?? 'Labeled concept diagram generated for exam revision.'),
            concepts: Array.isArray(result.data.concepts)
              ? result.data.concepts.map((c: unknown) => String(c)).slice(0, 5)
              : [String(subject)],
            svgMarkup: String(result.data.svgMarkup),
          },
          provider: result.provider,
        });
        return;
      }

      res.status(503).json({
        ok: false,
        error: result.error || 'Diagram generator temporarily unavailable.',
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 3. Dynamic AI Step-by-Step Solution & Shortcut Explainer (Auto Multi-Provider Failover + Strict Topic Lock)
  app.post('/api/gemini/explain-question', async (req, res) => {
    try {
      const {
        subjectName = '',
        chapterName = '',
        questionText = '',
        optionTexts = [],
        correctAnswer = '',
        studentAnswer = '',
        solutionText = '',
      } = req.body ?? {};

      const cleanQuestion = String(questionText ?? '').trim();
      if (!cleanQuestion) {
        res.status(400).json({ ok: false, error: 'questionText is required to generate an explanation.' });
        return;
      }

      const cleanSubject = String(subjectName ?? '').trim();
      const cleanChapter = String(chapterName ?? '').trim();

      const explainCacheKey = buildSemanticHashKey(
        'explain-question',
        `${cleanSubject}|${cleanChapter}|${cleanQuestion}|${correctAnswer}|${studentAnswer}`
      );
      const cachedExplain = getSemanticCache(explainCacheKey);
      if (cachedExplain) {
        res.json({ ...cachedExplain, cached: true });
        return;
      }

      const prompt = [
        cleanSubject || cleanChapter
          ? `STRICT SUBJECT & CHAPTER LOCK: Subject = ${cleanSubject || 'Match question'} | Chapter = ${cleanChapter || 'Match question'}`
          : '',
        `Question: ${cleanQuestion}`,
        Array.isArray(optionTexts) && optionTexts.length > 0
          ? `Options: ${optionTexts.map((o: string, i: number) => `${['A', 'B', 'C', 'D'][i] ?? i + 1}) ${o}`).join(' | ')}`
          : '',
        `Official Correct Answer: ${correctAnswer}`,
        `Student's Answer: ${studentAnswer || 'Skipped'}`,
        solutionText ? `Existing Solution Note: ${solutionText}` : '',
        '',
        'Return ONLY valid JSON (no markdown): {"coreConcept":"string","stepByStep":["step 1","step 2","step 3"],"examShortcut":"string"}',
      ]
        .filter(Boolean)
        .join('\n');

      const result = await runStructuredJsonWithFallback({
        systemPrompt:
          'You are Preps AI, a friendly Indian JEE/NEET bhaiya and mentor at PREPSKM.IN. ' +
          'Stay 100% locked to the exact Subject, Chapter, and Question provided. Explain in simple Hinglish (zero raw markdown like **, #, _, backticks) in 3 compact JSON fields: coreConcept, stepByStep array, and examShortcut. Output ONLY valid JSON.',
        userPrompt: prompt,
        env: process.env,
        maxTokens: 1400,
        validator: (parsed) => typeof parsed.coreConcept === 'string' && Array.isArray(parsed.stepByStep),
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      const responsePayload = { ok: true, explanation: result.data, provider: result.provider };
      setSemanticCache(explainCacheKey, responsePayload);
      res.json(responsePayload);
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 3b. Admin Bulk PDF AI Auto-Classifier (Maps up to 50 filenames per batch to Exam, Subject, Chapter & Resource Category)
  app.post('/api/admin/classify-pdfs', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        fileNames?: unknown;
        subjects?: Array<{ id: string; name: string }>;
        chapters?: Array<{ id: string; name: string; subjectId: string; cohorts?: string[] }>;
      };

      const fileNames = Array.isArray(body.fileNames)
        ? body.fileNames.map((n) => String(n ?? '').trim()).filter(Boolean).slice(0, 50)
        : [];
      const subjectsList = Array.isArray(body.subjects) ? body.subjects.slice(0, 20) : [];
      const chaptersList = Array.isArray(body.chapters) ? body.chapters.slice(0, 260) : [];

      if (fileNames.length === 0) {
        res.status(400).json({ ok: false, error: 'Provide at least one PDF filename to classify.' });
        return;
      }

      const geminiKey = process.env.GEMINI_API_KEY?.trim();
      if (!geminiKey) {
        res.status(503).json({
          ok: false,
          error: 'GEMINI_API_KEY is not configured on the server; using local filename classifier.',
        });
        return;
      }

      const compactSubjects = subjectsList.map((s) => `${s.id}:${s.name}`).join(', ');
      const compactChapters = chaptersList
        .map((c) => `${c.id}|${c.subjectId}|${c.name}`)
        .join('\n');

      const prompt = [
        'You are a precision Indian JEE/NEET/CBSE/BSEB curriculum PDF classifier for Prepskm Admin Panel.',
        'Classify EVERY filename strictly based on the embedded keywords in the filename. Do NOT invent or guess wildly — if a filename is ambiguous, set confidence="review" and explain why.',
        '',
        'Rules:',
        '1. examTarget must be one of: "JEE", "NEET", "JEE+NEET", "CBSE", "BSEB", "UNKNOWN".',
        '   - If filename contains JEE / IIT / Main / Adv (or Mathematics chapters), set "JEE".',
        '   - If filename contains NEET / AIIMS / Biology / Botany / Zoology (or common typos like jeeet/neet), detect carefully: "jeeet" or "neet" with bio -> "NEET", "jee" -> "JEE".',
        '   - If both JEE and NEET are explicitly present, set "JEE+NEET". If no exam tag and Physics/Chemistry, set "UNKNOWN" unless obvious.',
        '2. classLevel must be one of: "11", "12", "Dropper", "Auto".',
        '3. resourceType must be EXACTLY one of: "Formula Sheets", "Short Notes", "Mind Maps", "Chapter PYQs", "Chapter DPPs".',
        '   - "formula", "fs", "cheat sheet" -> "Formula Sheets"',
        '   - "notes", "concise", "short", "revision", "ncert" -> "Short Notes"',
        '   - "mind map", "mindmap", "flowchart" -> "Mind Maps"',
        '   - "pyq", "previous year" -> "Chapter PYQs"',
        '   - "dpp", "practice", "worksheet" -> "Chapter DPPs"',
        '4. subjectId MUST be one of the provided Subject IDs below.',
        '5. chapterId MUST be the exact matching or closest semantic Chapter ID from the provided Chapters catalog below (matching the same subjectId). If no chapter matches reasonably, pick the closest chapter in that subject and set confidence="review".',
        '6. cleanTitle should be a clean, student-friendly display title without file extension or random hashes.',
        '',
        `AVAILABLE SUBJECTS: ${compactSubjects}`,
        '',
        'AVAILABLE CHAPTERS (format: chapterId|subjectId|chapterName):',
        compactChapters,
        '',
        'PDF FILENAMES TO CLASSIFY:',
        ...fileNames.map((fn, idx) => `${idx + 1}. ${fn}`),
      ].join('\n');

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fileName: { type: Type.STRING },
                    cleanTitle: { type: Type.STRING },
                    examTarget: { type: Type.STRING },
                    classLevel: { type: Type.STRING },
                    subjectId: { type: Type.STRING },
                    chapterId: { type: Type.STRING },
                    resourceType: { type: Type.STRING },
                    confidence: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: [
                    'fileName',
                    'cleanTitle',
                    'examTarget',
                    'classLevel',
                    'subjectId',
                    'chapterId',
                    'resourceType',
                    'confidence',
                    'reason',
                  ],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        items?: Array<Record<string, unknown>>;
      };

      const validChapterIds = new Set(chaptersList.map((c) => c.id));
      const validSubjectIds = new Set(subjectsList.map((s) => s.id));
      const allowedCategories = new Set([
        'Formula Sheets',
        'Short Notes',
        'Mind Maps',
        'Chapter PYQs',
        'Chapter DPPs',
      ]);
      const allowedExams = new Set(['JEE', 'NEET', 'JEE+NEET', 'CBSE', 'BSEB', 'UNKNOWN']);
      const allowedClasses = new Set(['11', '12', 'Dropper', 'Auto']);
      const allowedConf = new Set(['high', 'medium', 'review']);

      const sanitized = (Array.isArray(parsed.items) ? parsed.items : []).map((row) => {
        const chapterId = String(row.chapterId ?? '');
        const subjectId = String(row.subjectId ?? '');
        const resType = String(row.resourceType ?? 'Short Notes');
        const examTarget = String(row.examTarget ?? 'UNKNOWN');
        const classLevel = String(row.classLevel ?? 'Auto');
        const rawConf = String(row.confidence ?? 'medium');

        const chapterValid = validChapterIds.has(chapterId);
        const subjectValid = validSubjectIds.has(subjectId);

        return {
          fileName: String(row.fileName ?? ''),
          cleanTitle: String(row.cleanTitle ?? '').slice(0, 180),
          examTarget: allowedExams.has(examTarget) ? examTarget : 'UNKNOWN',
          classLevel: allowedClasses.has(classLevel) ? classLevel : 'Auto',
          subjectId: subjectValid ? subjectId : subjectsList[0]?.id ?? 'subj-physics',
          chapterId: chapterValid ? chapterId : '',
          resourceType: allowedCategories.has(resType) ? resType : 'Short Notes',
          confidence:
            chapterValid && allowedConf.has(rawConf)
              ? rawConf
              : 'review',
          reason: String(row.reason ?? 'AI classified from filename').slice(0, 200),
        };
      });

      res.status(200).json({ ok: true, provider: GEMINI_MODEL, items: sanitized });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 4. Preps AI Multi-Provider Fallback + Vision OCR Endpoint (Gemini 2.5 Flash Vision -> Groq Vision qwen/qwen3.8-27b)
  const prepsAiIpBuckets = new Map<string, number[]>();
  const checkPrepsAiRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const recent = (prepsAiIpBuckets.get(ip) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 10) {
      prepsAiIpBuckets.set(ip, recent);
      return false;
    }
    recent.push(now);
    prepsAiIpBuckets.set(ip, recent);
    return true;
  };

  app.post(['/api/preps-ai', '/api/chat', '/api/gemini/chat'], async (req, res) => {
    try {
      const clientIp =
        String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.ip || 'local')
          .split(',')[0]
          .trim();
      if (!checkPrepsAiRateLimit(clientIp)) {
        res.status(429).json({
          ok: false,
          error: 'Rate limit reached (10 requests / minute). Wait a few seconds before asking again.',
        });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;

      // Optional Cloudflare Turnstile verification if secret key is configured
      const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
      const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken.trim() : '';
      if (turnstileSecret && turnstileToken) {
        const verifyResp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret: turnstileSecret,
            response: turnstileToken,
            remoteip: clientIp,
          }),
        }).catch(() => null);
        if (verifyResp?.ok) {
          const verifyJson = (await verifyResp.json()) as { success?: boolean };
          if (!verifyJson.success) {
            res.status(403).json({ ok: false, error: 'Security verification failed. Please retry.' });
            return;
          }
        }
      }

      // PDF Question Cropper & Chapter Extractor Vision/Metadata JSON Pipeline
      if (body.mode === 'pdf-crop-extract') {
        const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
        const mimeType = String(body.mimeType ?? 'image/webp').trim();
        const sampleText = typeof body.sampleText === 'string' ? body.sampleText.slice(0, 8000).trim() : '';
        const pageNumber = Number(body.pageNumber ?? 1) || 1;

        if (!imageBase64 && !sampleText) {
          res.status(400).json({
            ok: false,
            error: 'Provide a page image or sample text for PDF question extraction.',
          });
          return;
        }
        if (imageBase64.length > 950_000) {
          res.status(400).json({
            ok: false,
            error: 'Page image exceeds 700KB limit. Use compressed WebP/JPEG.',
          });
          return;
        }

        const normalizeCropExtraction = (raw: Record<string, unknown>) => {
          const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
          const questions = rawQuestions
            .map((item, idx) => {
              const q = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
              const rawBox = Array.isArray(q.bbox) ? q.bbox.map((n) => Number(n)) : [];
              const validBox =
                rawBox.length === 4 && rawBox.every((n) => Number.isFinite(n))
                  ? ([
                      Math.max(0, Math.min(1000, Math.round(rawBox[0]))),
                      Math.max(0, Math.min(1000, Math.round(rawBox[1]))),
                      Math.max(0, Math.min(1000, Math.round(rawBox[2]))),
                      Math.max(0, Math.min(1000, Math.round(rawBox[3]))),
                    ] as [number, number, number, number])
                  : undefined;
              const diffRaw = String(q.difficulty ?? 'MEDIUM').toUpperCase();
              const difficulty =
                diffRaw.includes('EASY') ? 'EASY' : diffRaw.includes('HARD') || diffRaw.includes('TOUGH') ? 'HARD' : 'MEDIUM';
              return {
                qId: String(q.qId || q.id || `Q${String(idx + 1).padStart(3, '0')}`).trim(),
                topic: String(q.topic || 'General').trim(),
                difficulty,
                answer: String(q.answer ?? '').replace(/[()]/g, '').trim().toUpperCase(),
                ...(validBox ? { bbox: validBox } : {}),
              };
            })
            .filter((q) => Boolean(q.qId));

          return {
            chapterName: String(raw.chapterName || raw.chapter || '').trim(),
            subject: String(raw.subject || '').trim(),
            exam: String(raw.exam || 'JEE Main 2027').trim(),
            questions,
          };
        };

        const extractPrompt = [
          `You are a precision Indian JEE/NEET question-bank PDF parser for Prepskm (page ${pageNumber}).`,
          imageBase64
            ? 'Inspect the full page image and detect EVERY rectangular question card (ignoring page header banners, watermarks, prepskm.in footers, and Page X of Y).'
            : 'Inspect the provided sample questions text from a JEE/NEET question bank and infer the exact Chapter Name, Subject, and Exam.',
          'Return ONLY strict JSON matching this exact schema:',
          '{"chapterName":"string","subject":"Physics|Chemistry|Mathematics|Biology","exam":"string","questions":[{"qId":"Q001","topic":"string","difficulty":"EASY|MEDIUM|HARD","answer":"A|B|C|D|integer","bbox":[ymin,xmin,ymax,xmax]}]}',
          'Coordinates in bbox must be integers in 0-1000 normalized page space [ymin, xmin, ymax, xmax].',
          sampleText ? `Extracted page/sample text:\n${sampleText}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const geminiKey = process.env.GEMINI_API_KEY?.trim();
        if (geminiKey) {
          try {
            const ai = getGeminiClient();
            const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
            if (imageBase64) {
              parts.push({ inlineData: { mimeType, data: imageBase64 } });
            }
            parts.push({ text: extractPrompt });

            const visionResp = await ai.models.generateContent({
              model: GEMINI_MODEL,
              contents: { parts },
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    chapterName: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    exam: { type: Type.STRING },
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          qId: { type: Type.STRING },
                          topic: { type: Type.STRING },
                          difficulty: { type: Type.STRING },
                          answer: { type: Type.STRING },
                          bbox: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                        },
                        required: ['qId', 'topic', 'difficulty', 'answer'],
                      },
                    },
                  },
                  required: ['chapterName', 'subject', 'exam', 'questions'],
                },
              },
            });
            const parsed = JSON.parse((visionResp.text ?? '{}').trim()) as Record<string, unknown>;
            res.status(200).json({
              ok: true,
              provider: GEMINI_MODEL,
              extraction: normalizeCropExtraction(parsed),
            });
            return;
          } catch {
            // Fall through to Groq Vision failover
          }
        }

        const groqKey = process.env.GROQ_API_KEY?.trim();
        if (groqKey) {
          try {
            const userContent = imageBase64
              ? [
                  { type: 'text', text: extractPrompt },
                  { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
                ]
              : extractPrompt;
            const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${groqKey}`,
              },
              body: JSON.stringify({
                model: 'qwen/qwen3.8-27b',
                reasoning_effort: 'low',
                reasoning_format: 'hidden',
                response_format: { type: 'json_object' },
                messages: [{ role: 'user', content: userContent }],
                max_tokens: 2048,
              }),
            });
            if (groqResp.ok) {
              const gJson = (await groqResp.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
              };
              const content = gJson.choices?.[0]?.message?.content ?? '{}';
              const parsed = JSON.parse(content) as Record<string, unknown>;
              res.status(200).json({
                ok: true,
                provider: 'groq-vision',
                extraction: normalizeCropExtraction(parsed),
              });
              return;
            }
          } catch {
            // Fall through to error
          }
        }

        res.status(503).json({
          ok: false,
          error:
            'AI Vision fallback requires GEMINI_API_KEY or GROQ_API_KEY on the server. Vector/Text detection still works locally.',
        });
        return;
      }

      // Vision Image-to-Solution OCR Pipeline
      if (body.mode === 'ocr-solve' || (typeof body.imageBase64 === 'string' && body.imageBase64.length > 100)) {
        const imageBase64 = String(body.imageBase64 ?? '').trim();
        const mimeType = String(body.mimeType ?? 'image/webp').trim();
        const examTrack = String(body.examTrack ?? 'JEE / NEET / Boards').slice(0, 80);
        const hint = String(body.message ?? 'Solve this question step by step in simple Hinglish with KaTeX math.').slice(0, 400);

        if (!imageBase64 || imageBase64.length > 650_000) {
          res.status(400).json({
            ok: false,
            error: 'Please upload a compressed photo under 400KB.',
          });
          return;
        }

        const normalizeOcrPayload = (raw: Record<string, unknown>) => {
          const extractedQuestion = String(raw.extractedQuestion || raw.questionText || 'Scanned Question');
          const examTipHinglish = String(
            raw.examTipHinglish || raw.examShortcut || 'Units aur sign convention double-check karein.'
          );
          const commonMistake = String(
            raw.commonMistake || raw.commonTrap || 'Formula substitution mein units miss mat karein.'
          );
          return {
            subject: String(raw.subject || 'Physics'),
            chapter: String(raw.chapter || 'Concept Practice'),
            topic: String(raw.topic || raw.chapter || 'Core Concept'),
            difficulty: String(raw.difficulty || 'Moderate'),
            extractedQuestion,
            questionText: extractedQuestion,
            diagramDescription: String(raw.diagramDescription || ''),
            givenData: Array.isArray(raw.givenData) ? raw.givenData.map(String) : [],
            formulasUsed: Array.isArray(raw.formulasUsed) ? raw.formulasUsed.map(String) : [],
            steps: Array.isArray(raw.steps) ? raw.steps.map(String) : [],
            finalAnswer: String(raw.finalAnswer || 'See final step above.'),
            examTipHinglish,
            examShortcut: examTipHinglish,
            commonMistake,
            commonTrap: commonMistake,
          };
        };

        const ocrInstruction = [
          `You are Preps AI Vision Tutor for Indian ${examTrack} students (JEE, NEET, CBSE & Bihar Board BSEB).`,
          `Read the printed or handwritten question and any diagram from the image carefully. Student note: "${hint}".`,
          'Use LaTeX math wrapped in $...$ where helpful and explain in crisp, friendly Hinglish.',
          'Return ONLY valid JSON with this exact schema:',
          '{"subject":"Physics|Chemistry|Mathematics|Biology","chapter":"string","topic":"string","difficulty":"Easy|Moderate|Hard","extractedQuestion":"string","diagramDescription":"string","givenData":["string"],"formulasUsed":["$...$"],"steps":["Step 1...","Step 2..."],"finalAnswer":"string","examTipHinglish":"string","commonMistake":"string"}',
        ].join('\n');

        // Primary: Gemini 2.5 Flash Vision with strict JSON responseSchema
        const geminiKey = process.env.GEMINI_API_KEY?.trim();
        if (geminiKey) {
          try {
            const ai = getGeminiClient();
            const visionResp = await ai.models.generateContent({
              model: GEMINI_MODEL,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: imageBase64 } },
                  { text: ocrInstruction },
                ],
              },
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    subject: { type: Type.STRING },
                    chapter: { type: Type.STRING },
                    topic: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    extractedQuestion: { type: Type.STRING },
                    diagramDescription: { type: Type.STRING },
                    givenData: { type: Type.ARRAY, items: { type: Type.STRING } },
                    formulasUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
                    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                    finalAnswer: { type: Type.STRING },
                    examTipHinglish: { type: Type.STRING },
                    commonMistake: { type: Type.STRING },
                  },
                  required: ['subject', 'chapter', 'extractedQuestion', 'steps', 'finalAnswer'],
                },
              },
            });
            const parsed = JSON.parse((visionResp.text ?? '{}').trim()) as Record<string, unknown>;
            if ((typeof parsed.extractedQuestion === 'string' || typeof parsed.questionText === 'string') && Array.isArray(parsed.steps)) {
              res.status(200).json({ ok: true, provider: GEMINI_MODEL, solution: normalizeOcrPayload(parsed) });
              return;
            }
          } catch {
            // Fall through to Groq Vision failover
          }
        }

        // Failover: Groq Vision (qwen/qwen3.8-27b)
        const groqKey = process.env.GROQ_API_KEY?.trim();
        if (groqKey) {
          try {
            const groqResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${groqKey}`,
              },
              body: JSON.stringify({
                model: 'qwen/qwen3.8-27b',
                reasoning_effort: 'low',
                reasoning_format: 'hidden',
                response_format: { type: 'json_object' },
                messages: [
                  {
                    role: 'user',
                    content: [
                      { type: 'text', text: ocrInstruction },
                      {
                        type: 'image_url',
                        image_url: { url: `data:${mimeType};base64,${imageBase64}` },
                      },
                    ],
                  },
                ],
                max_tokens: 1600,
              }),
            });
            if (groqResp.ok) {
              const gJson = (await groqResp.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
              };
              const content = gJson.choices?.[0]?.message?.content ?? '{}';
              const parsed = JSON.parse(content) as Record<string, unknown>;
              if ((typeof parsed.extractedQuestion === 'string' || typeof parsed.questionText === 'string') && Array.isArray(parsed.steps)) {
                res.status(200).json({ ok: true, provider: 'groq-vision', solution: normalizeOcrPayload(parsed) });
                return;
              }
            }
          } catch {
            // Fall through to helpful error
          }
        }

        res.status(503).json({
          ok: false,
          error:
            'Preps AI Vision requires GEMINI_API_KEY or GROQ_API_KEY configured on the server. Type the question in chat or add your key in Settings > Secrets.',
        });
        return;
      }

      const normalizedMessages = normalizeMessages(body);

      if (normalizedMessages.length === 0) {
        res.status(400).json({
          ok: false,
          error: 'Please ask a question or say something to Preps AI.',
        });
        return;
      }

      const context = sanitizeClientContext(body.context ?? body.studentContext ?? {});
      if (body.voiceMode) {
        context.voiceMode = true;
      }

      // Check SHA-256 Semantic Hash Cache for standalone/first-turn NCERT, JEE, NEET & Global exam doubts
      const isCacheableChat = normalizedMessages.length <= 2 && !context.voiceMode;
      const lastUserMsg = normalizedMessages[normalizedMessages.length - 1]?.content ?? '';
      const chatCacheKey = isCacheableChat
        ? buildSemanticHashKey(
            'preps-ai-chat',
            `${String(context.cohortLabel ?? context.examTrack ?? 'global')}|${lastUserMsg}`
          )
        : '';

      if (chatCacheKey) {
        const cachedChat = getSemanticCache(chatCacheKey);
        if (cachedChat) {
          res.status(200).json({ ...cachedChat, cached: true });
          return;
        }
      }

      const result = await runPrepsAiWithFallback({
        messages: normalizedMessages,
        context,
        env: process.env,
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      const chatResponsePayload = {
        ok: true,
        reply: result.reply,
        provider: result.provider,
        suggestedFollowUps: result.suggestedFollowUps ?? [],
      };
      if (chatCacheKey) {
        setSemanticCache(chatCacheKey, chatResponsePayload);
      }

      res.status(200).json(chatResponsePayload);
    } catch (err) {
      res.status(503).json({
        ok: false,
        error: sanitizeErrorMessage(err) || 'Preps AI encountered an unexpected server error.',
      });
    }
  });

  // 4b. Server-Verified XP Points Economy & Exam-Wise Leaderboard (IST Daily/Hourly Caps + Lazy ISO-Week Reset + Anti-Cheat)
  type XpSourceKey = 'cbt_mock' | 'dpp' | 'mistake_recovery' | 'focus_sprint' | 'study_game';
  const XP_SOURCE_CAPS: Record<XpSourceKey, number> = {
    cbt_mock: 750,
    dpp: 400,
    mistake_recovery: 250,
    focus_sprint: 200,
    study_game: 150,
  };
  const XP_SOURCE_ALIASES: Record<string, XpSourceKey> = {
    cbt_mock: 'cbt_mock',
    dpp: 'dpp',
    mistake_recovery: 'mistake_recovery',
    mistake_retest: 'mistake_recovery',
    focus_sprint: 'focus_sprint',
    pomodoro_sprint: 'focus_sprint',
    study_game: 'study_game',
  };
  const XP_GLOBAL_DAILY_CAP = 1500;
  const XP_GLOBAL_HOURLY_CAP = 450;

  interface XpLedgerEntry {
    uid: string;
    username: string;
    displayName: string;
    track: 'Overall' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE';
    weeklyXp: number;
    allTimeXp: number;
    streakDays: number;
    accuracyPercent: number;
    dailyDateIst: string;
    hourKeyIst: string;
    weekKeyIst: string;
    dailyGlobalUsed: number;
    hourlyGlobalUsed: number;
    dailySourceUsed: Record<XpSourceKey, number>;
    recentEventKeys: string[];
  }

  const xpLedger = new Map<string, XpLedgerEntry>();

  const getIstTimeKeys = (): { istDate: string; hourKey: string; weekKey: string } => {
    const istMs = Date.now() + 5.5 * 60 * 60 * 1000;
    const d = new Date(istMs);
    const istDate = d.toISOString().slice(0, 10);
    const hourKey = `${istDate}T${String(d.getUTCHours()).padStart(2, '0')}`;
    const tmp = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    const weekKey = `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    return { istDate, hourKey, weekKey };
  };

  const resolveXpTierName = (xp: number): 'Spark' | 'Scholar' | 'Contender' | 'Vanguard' | 'Topper' | 'AIR Legend' => {
    if (xp >= 35000) return 'AIR Legend';
    if (xp >= 17500) return 'Topper';
    if (xp >= 8500) return 'Vanguard';
    if (xp >= 3500) return 'Contender';
    if (xp >= 1000) return 'Scholar';
    return 'Spark';
  };

  const getNextIstMondayIso = (): string => {
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(Date.now() + istOffsetMs);
    const day = istNow.getUTCDay();
    const daysUntilMon = day === 1 ? 7 : (8 - day) % 7;
    const nextMonIst = Date.UTC(
      istNow.getUTCFullYear(),
      istNow.getUTCMonth(),
      istNow.getUTCDate() + daysUntilMon,
      0,
      0,
      0
    );
    return new Date(nextMonIst - istOffsetMs).toISOString();
  };

  let cachedServerFirebaseJwks: { keys: Array<JsonWebKey & { kid?: string }>; expiresAt: number } | null = null;
  const verifyExpressFirebaseJwt = async (
    authHeaderRaw: string | undefined
  ): Promise<{ provided: boolean; ok: boolean; uid: string | null; error?: string }> => {
    const authHeader = String(authHeaderRaw ?? '').trim();
    if (!authHeader) return { provided: false, ok: true, uid: null };
    if (!authHeader.startsWith('Bearer ')) {
      return { provided: true, ok: false, uid: null, error: 'Malformed Authorization header.' };
    }
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      return { provided: true, ok: false, uid: null, error: 'Invalid Firebase JWT structure.' };
    }
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        sub?: string;
        user_id?: string;
        aud?: string;
        iss?: string;
        exp?: number;
      };
      if (header.alg !== 'RS256' || !header.kid) {
        return { provided: true, ok: false, uid: null, error: 'Unsupported Firebase JWT header.' };
      }
      if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000) - 60) {
        return { provided: true, ok: false, uid: null, error: 'Firebase JWT expired.' };
      }
      const sub = String(payload.sub || payload.user_id || '').trim();
      if (!sub || sub.length > 128) {
        return { provided: true, ok: false, uid: null, error: 'Firebase JWT missing subject uid.' };
      }
      const expectedProject = process.env.FIREBASE_PROJECT_ID?.trim();
      if (expectedProject) {
        if (payload.aud !== expectedProject || payload.iss !== `https://securetoken.google.com/${expectedProject}`) {
          return { provided: true, ok: false, uid: null, error: 'Firebase JWT project mismatch.' };
        }
      } else if (payload.iss && !payload.iss.startsWith('https://securetoken.google.com/')) {
        return { provided: true, ok: false, uid: null, error: 'Untrusted Firebase JWT issuer.' };
      }

      if (!cachedServerFirebaseJwks || Date.now() >= cachedServerFirebaseJwks.expiresAt) {
        const resp = await fetch(
          'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
        ).catch(() => null);
        if (resp?.ok) {
          const data = (await resp.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
          if (Array.isArray(data.keys)) {
            cachedServerFirebaseJwks = { keys: data.keys, expiresAt: Date.now() + 30 * 60 * 1000 };
          }
        }
      }
      if (cachedServerFirebaseJwks) {
        const jwk = cachedServerFirebaseJwks.keys.find((k) => k.kid === header.kid);
        if (!jwk) {
          return { provided: true, ok: false, uid: null, error: 'Unknown Firebase signing key.' };
        }
        const keyObj = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
        const valid = crypto.verify(
          'RSA-SHA256',
          Buffer.from(`${parts[0]}.${parts[1]}`),
          keyObj,
          Buffer.from(parts[2], 'base64url')
        );
        if (!valid) {
          return { provided: true, ok: false, uid: null, error: 'Invalid Firebase JWT signature.' };
        }
      }
      return { provided: true, ok: true, uid: sub };
    } catch {
      return { provided: true, ok: false, uid: null, error: 'Invalid Firebase JWT.' };
    }
  };

  app.post('/api/xp/award', async (req, res) => {
    const jwtCheck = await verifyExpressFirebaseJwt(
      typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined
    );
    if (jwtCheck.provided && !jwtCheck.ok) {
      res.status(401).json({ ok: false, error: jwtCheck.error || 'Unauthorized Firebase JWT.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const uid = (jwtCheck.uid || String(body.uid ?? '')).trim().slice(0, 96);
    const username =
      String(body.username ?? 'aspirant')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 24) || 'aspirant';
    const displayName = String(body.displayName ?? 'Aspirant').trim().slice(0, 80) || 'Aspirant';
    const rawTrack = String(body.track ?? body.examTrack ?? 'Overall').trim().toUpperCase();
    const track: 'Overall' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE' =
      rawTrack === 'JEE' || rawTrack === 'NEET' || rawTrack === 'BSEB' || rawTrack === 'CBSE'
        ? rawTrack
        : 'Overall';
    const source = XP_SOURCE_ALIASES[String(body.source ?? '').trim()];
    const requestedXp = Math.max(0, Math.min(750, Math.round(Number(body.requestedXp) || 0)));
    const elapsedSeconds = Math.max(0, Number(body.elapsedSeconds) || 0);
    const accuracyPercent = Math.max(0, Math.min(100, Number(body.accuracyPercent ?? 100)));
    const streakDays = Math.max(0, Math.min(365, Number(body.streakDays ?? 1)));
    const eventKey = String(body.eventKey ?? body.eventId ?? '').trim().slice(0, 120);

    if (!uid || !source) {
      res.status(400).json({ ok: false, error: 'Invalid uid or XP source.' });
      return;
    }

    const { istDate, hourKey, weekKey } = getIstTimeKeys();
    let entry = xpLedger.get(uid);
    if (!entry) {
      entry = {
        uid,
        username,
        displayName,
        track,
        weeklyXp: 0,
        allTimeXp: 0,
        streakDays: Math.max(1, streakDays),
        accuracyPercent,
        dailyDateIst: istDate,
        hourKeyIst: hourKey,
        weekKeyIst: weekKey,
        dailyGlobalUsed: 0,
        hourlyGlobalUsed: 0,
        dailySourceUsed: {
          cbt_mock: 0,
          dpp: 0,
          mistake_recovery: 0,
          focus_sprint: 0,
          study_game: 0,
        },
        recentEventKeys: [],
      };
      xpLedger.set(uid, entry);
    }

    if (entry.dailyDateIst !== istDate) {
      entry.dailyDateIst = istDate;
      entry.dailyGlobalUsed = 0;
      entry.dailySourceUsed = {
        cbt_mock: 0,
        dpp: 0,
        mistake_recovery: 0,
        focus_sprint: 0,
        study_game: 0,
      };
    }
    if (entry.hourKeyIst !== hourKey) {
      entry.hourKeyIst = hourKey;
      entry.hourlyGlobalUsed = 0;
    }
    if (entry.weekKeyIst !== weekKey) {
      entry.weekKeyIst = weekKey;
      entry.weeklyXp = 0;
    }

    const sourceCap = XP_SOURCE_CAPS[source];
    const minSecondsBySource: Record<XpSourceKey, number> = {
      cbt_mock: 60,
      dpp: 15,
      mistake_recovery: 12,
      focus_sprint: 60,
      study_game: 15,
    };

    if (elapsedSeconds < minSecondsBySource[source]) {
      res.status(200).json({
        awardedXp: 0,
        warmupMode: false,
        dailySourceTotal: entry.dailySourceUsed[source],
        dailySourceCap: sourceCap,
        dailyGlobalTotal: entry.dailyGlobalUsed,
        dailyGlobalCap: XP_GLOBAL_DAILY_CAP,
        allTimeXp: entry.allTimeXp,
        weeklyXp: entry.weeklyXp,
        tierName: resolveXpTierName(entry.allTimeXp),
        reason: 'Completion too fast for XP verification.',
      });
      return;
    }

    if (source === 'study_game' && accuracyPercent < 60) {
      res.status(200).json({
        awardedXp: 0,
        warmupMode: false,
        dailySourceTotal: entry.dailySourceUsed[source],
        dailySourceCap: sourceCap,
        dailyGlobalTotal: entry.dailyGlobalUsed,
        dailyGlobalCap: XP_GLOBAL_DAILY_CAP,
        allTimeXp: entry.allTimeXp,
        weeklyXp: entry.weeklyXp,
        tierName: resolveXpTierName(entry.allTimeXp),
        reason: 'Reach at least 60% accuracy to earn Study Game XP.',
      });
      return;
    }

    if (eventKey && entry.recentEventKeys.includes(eventKey)) {
      res.status(200).json({
        awardedXp: 0,
        warmupMode: entry.dailySourceUsed[source] >= sourceCap,
        dailySourceTotal: entry.dailySourceUsed[source],
        dailySourceCap: sourceCap,
        dailyGlobalTotal: entry.dailyGlobalUsed,
        dailyGlobalCap: XP_GLOBAL_DAILY_CAP,
        allTimeXp: entry.allTimeXp,
        weeklyXp: entry.weeklyXp,
        tierName: resolveXpTierName(entry.allTimeXp),
        reason: 'Duplicate event ignored.',
      });
      return;
    }

    const multiplier =
      source === 'study_game'
        ? 1
        : streakDays >= 21
          ? 1.25
          : streakDays >= 7
            ? 1.15
            : streakDays >= 3
              ? 1.1
              : 1;
    const boosted = Math.round(requestedXp * multiplier);

    const globalRemaining = Math.max(0, XP_GLOBAL_DAILY_CAP - entry.dailyGlobalUsed);
    const hourlyRemaining = Math.max(0, XP_GLOBAL_HOURLY_CAP - entry.hourlyGlobalUsed);
    const sourceRemaining = Math.max(0, sourceCap - entry.dailySourceUsed[source]);
    const awardedXp = Math.max(0, Math.min(boosted, globalRemaining, hourlyRemaining, sourceRemaining));

    if (eventKey) {
      entry.recentEventKeys.push(eventKey);
      if (entry.recentEventKeys.length > 100) entry.recentEventKeys.shift();
    }

    entry.username = username;
    entry.displayName = displayName;
    entry.track = track;
    entry.streakDays = Math.max(entry.streakDays, streakDays);
    entry.accuracyPercent = accuracyPercent;
    entry.dailyGlobalUsed += awardedXp;
    entry.hourlyGlobalUsed += awardedXp;
    entry.dailySourceUsed[source] += awardedXp;
    entry.weeklyXp += awardedXp;
    entry.allTimeXp += awardedXp;

    const warmupMode = entry.dailySourceUsed[source] >= sourceCap;
    res.status(200).json({
      awardedXp,
      warmupMode,
      dailySourceTotal: entry.dailySourceUsed[source],
      dailySourceCap: sourceCap,
      dailyGlobalTotal: entry.dailyGlobalUsed,
      dailyGlobalCap: XP_GLOBAL_DAILY_CAP,
      allTimeXp: entry.allTimeXp,
      weeklyXp: entry.weeklyXp,
      tierName: resolveXpTierName(entry.allTimeXp),
      reason: warmupMode ? 'Daily cap reached — Warmup Mode active.' : undefined,
    });
  });

  app.get('/api/leaderboard', (req, res) => {
    const rawTrack = String(req.query.track ?? 'Overall').trim();
    const trackMap: Record<string, 'Overall' | 'JEE' | 'NEET' | 'BSEB' | 'CBSE'> = {
      overall: 'Overall',
      jee: 'JEE',
      neet: 'NEET',
      bseb: 'BSEB',
      cbse: 'CBSE',
    };
    const track = trackMap[rawTrack.toLowerCase()] ?? 'Overall';
    const period = String(req.query.period ?? 'weekly') === 'all_time' ? 'all_time' : 'weekly';
    const boardId = `${track.toLowerCase()}_${period}`;

    const rows = Array.from(xpLedger.values())
      .filter((r) => track === 'Overall' || r.track === track)
      .sort((a, b) => (period === 'all_time' ? b.allTimeXp - a.allTimeXp : b.weeklyXp - a.weeklyXp))
      .slice(0, 100)
      .map((r, i) => ({
        rank: i + 1,
        uid: r.uid,
        displayName: r.displayName,
        username: r.username,
        track: r.track,
        xp: period === 'all_time' ? r.allTimeXp : r.weeklyXp,
        tier: resolveXpTierName(r.allTimeXp),
        streakDays: r.streakDays,
        accuracyPercent: r.accuracyPercent,
      }));

    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    res.status(200).json({
      boardId,
      track,
      period,
      updatedAtIso: new Date().toISOString(),
      nextWeeklyResetIst: getNextIstMondayIso(),
      entries: rows,
    });
  });

  // 5. Instant AI Performance Report for a Specific CBT / DPP Test Attempt (Auto Multi-Provider Failover)
  app.post('/api/gemini/test-report', async (req, res) => {
    try {
      const {
        testTitle = 'Mock Test',
        cohortLabel = 'JEE Main',
        metrics = {},
        subjectScores = [],
        attemptBuckets = {},
        difficultyBreakdown = [],
      } = req.body ?? {};

      const prompt = [
        `Test: ${testTitle} (${cohortLabel})`,
        `Overall Metrics: ${JSON.stringify(metrics)}`,
        `Subject Breakdown: ${JSON.stringify(subjectScores)}`,
        `Attempt & Time Buckets: ${JSON.stringify(attemptBuckets)}`,
        `Difficulty Breakdown: ${JSON.stringify(difficultyBreakdown)}`,
        'Generate a sharp post-test executive report covering score verdict, biggest mark-leak source (negative marks / silly mistakes / overtime), top 3 immediate fixes before next mock, and a realistic target score jump.',
        'Return ONLY valid JSON: {"verdict":"string","markLeakAnalysis":"string","strengths":["string"],"immediateFixes":["string"],"nextMockTarget":"string"}',
      ].join('\n');

      const result = await runStructuredJsonWithFallback({
        systemPrompt:
          'You are a top JEE/NEET exam analyst at PREPSKM.IN. Produce a concise, numbers-first post-test AI Report strictly grounded in the provided subjects and metrics in valid JSON.',
        userPrompt: prompt,
        env: process.env,
        maxTokens: 1500,
        validator: (parsed) => typeof parsed.verdict === 'string' && Array.isArray(parsed.immediateFixes),
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      res.json({ ok: true, report: result.data, provider: result.provider });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 6. Expert AI Tutor & Mentor Studio (Automatic Multi-Provider Failover + Strict Subject/Chapter Lock)
  app.post('/api/ai/tutor-studio', async (req, res) => {
    const body = (req.body ?? {}) as { action?: string; payload?: Record<string, unknown> };
    const action = String(body.action ?? '').trim();
    if (
      !['analyze-sheet', 'learning-path', 'practice-questions', 'bubble-formulas'].includes(action)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid tutor studio action.' });
      return;
    }

    try {
      const result = await runTutorStudioWithFallback({
        action,
        payload: body.payload ?? {},
        env: process.env,
      });
      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }
      res.status(200).json({ ok: true, result: result.data, provider: result.provider });
    } catch (err) {
      const message = sanitizeErrorMessage(err);
      const isValidation = /required|unsupported/i.test(message);
      res.status(isValidation ? 400 : 502).json({
        ok: false,
        error: message || 'The AI Tutor could not complete this request right now. Please try again shortly.',
      });
    }
  });

  // 7. Prepskm Arena — Dynamic AI Custom Study Game Generator (Auto Multi-Provider Failover + Strict Subject/Chapter Lock)
  app.post('/api/ai/generate-game', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        exam?: string;
        subject?: string;
        chapter?: string;
        format?: string;
        difficulty?: string;
        questionCount?: number;
      };

      const exam = String(body.exam ?? 'JEE Main').trim().slice(0, 40);
      const subject = String(body.subject ?? '').trim().slice(0, 40);
      const chapter = String(body.chapter ?? '').trim().slice(0, 120);
      if (!subject || !chapter) {
        res.status(400).json({
          ok: false,
          error: 'Both subject and chapter are required to generate a custom AI game.',
        });
        return;
      }

      const format = String(body.format ?? 'Formula Blitz').trim().slice(0, 60);
      const difficulty = String(body.difficulty ?? 'Exam-Level').trim().slice(0, 40);
      const count = Math.min(8, Math.max(3, Number(body.questionCount) || 5));

      const prompt = [
        `Create a playable ${count}-question interactive study game for Indian ${exam} aspirants.`,
        `STRICT SUBJECT & CHAPTER LOCK: Subject = "${subject}" | Chapter = "${chapter}" | Format = "${format}" | Difficulty = "${difficulty}".`,
        'Requirements:',
        `- Every single question MUST strictly belong to "${chapter}" under ${subject} (${exam} syllabus). Do NOT drift to unrelated chapters.`,
        '- Provide exactly 4 distinct options per question and accurate 0-based correctIndex (0..3).',
        '- Set timeLimitSeconds between 20 and 60 depending on question complexity.',
        '- Include a concise 1-sentence hint and a crisp explanation with the exact formula or NCERT rule.',
        '- Output strictly valid JSON (no markdown):',
        `{"title":"${chapter} ${format}","exam":"${exam}","subject":"${subject}","chapter":"${chapter}","format":"${format}","difficulty":"${difficulty}","xpReward":${count * 30},"questions":[{"id":"q1","prompt":"string","options":["A","B","C","D"],"correctIndex":0,"timeLimitSeconds":25,"hint":"string","explanation":"string"}]}`,
      ].join('\n');

      const result = await runStructuredJsonWithFallback({
        systemPrompt:
          'You are the Prepskm Arena Game Designer for JEE Main, JEE Advanced, NEET UG, and Class 9-12 Boards. ' +
          `Stay 100% locked to Subject "${subject}" and Chapter "${chapter}". Output ONLY valid JSON with verified answers.`,
        userPrompt: prompt,
        env: process.env,
        maxTokens: 2800,
        validator: (parsed) => Array.isArray(parsed.questions) && parsed.questions.length > 0,
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        provider: result.provider,
        game: {
          ...result.data,
          exam,
          subject,
          chapter,
          format,
          difficulty,
        },
      });
    } catch (err) {
      const { status, message } = formatGeminiError(err);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // 8. Dynamic Live AI Teacher Whiteboard Lesson Endpoint (mirrors Vercel /api/ai/live-lesson)
  app.post('/api/ai/live-lesson', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const questionText = String(body.questionText ?? '').trim();
      if (!questionText) {
        res.status(400).json({
          ok: false,
          error: 'Please enter a question or concept to start the Live AI Tutor.',
        });
        return;
      }

      const result = await runLiveTeacherLessonWithFallback({
        questionText,
        subjectName: typeof body.subjectName === 'string' ? body.subjectName : undefined,
        chapterName: typeof body.chapterName === 'string' ? body.chapterName : undefined,
        solutionText: typeof body.solutionText === 'string' ? body.solutionText : undefined,
        officialAnswer: typeof body.officialAnswer === 'string' ? body.officialAnswer : undefined,
        studentAnswer: typeof body.studentAnswer === 'string' ? body.studentAnswer : undefined,
        env: process.env,
      });

      if (!result.ok) {
        res.status(503).json({
          ok: false,
          error: result.error,
          attemptedProviders: result.attemptedProviders,
          providerErrors: result.providerErrors,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        lesson: result.lesson,
        provider: result.provider,
      });
    } catch (err) {
      res.status(503).json({
        ok: false,
        error: sanitizeErrorMessage(err) || 'Live AI Tutor could not generate this lesson right now.',
      });
    }
  });

  // 9. Gemini Natural 18-Year-Old Friend TTS Voice Endpoint (mirrors Vercel /api/tts)
  const wrapPcmAsWavBase64 = (base64Data: string, mimeType: string) => {
    const normalized = mimeType.toLowerCase();
    if (
      normalized.startsWith('audio/wav') ||
      normalized.startsWith('audio/mpeg') ||
      normalized.startsWith('audio/mp3') ||
      normalized.startsWith('audio/ogg') ||
      normalized.startsWith('audio/webm')
    ) {
      return { audioBase64: base64Data, mimeType };
    }
    const rateMatch = /rate=(\d+)/i.exec(mimeType);
    const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
    const pcmBuffer = Buffer.from(base64Data, 'base64');
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;

    const wavHeader = Buffer.alloc(44);
    wavHeader.write('RIFF', 0);
    wavHeader.writeUInt32LE(36 + pcmBuffer.length, 4);
    wavHeader.write('WAVE', 8);
    wavHeader.write('fmt ', 12);
    wavHeader.writeUInt32LE(16, 16);
    wavHeader.writeUInt16LE(1, 20);
    wavHeader.writeUInt16LE(numChannels, 22);
    wavHeader.writeUInt32LE(sampleRate, 24);
    wavHeader.writeUInt32LE(byteRate, 28);
    wavHeader.writeUInt16LE(blockAlign, 32);
    wavHeader.writeUInt16LE(bitsPerSample, 34);
    wavHeader.write('data', 36);
    wavHeader.writeUInt32LE(pcmBuffer.length, 40);

    return {
      audioBase64: Buffer.concat([wavHeader, pcmBuffer]).toString('base64'),
      mimeType: 'audio/wav',
    };
  };

  const ALLOWED_GEMINI_VOICES = ['Puck', 'Kore', 'Charon', 'Fenrir', 'Zephyr'] as const;
  let geminiTtsCooldownUntil = 0;

  app.post('/api/tts', async (req, res) => {
    try {
      const body = (req.body ?? {}) as { text?: unknown; language?: unknown; voiceName?: unknown; voice?: unknown };
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      const language = body.language === 'english' ? 'english' : 'hinglish';
      const rawVoice = typeof body.voiceName === 'string' ? body.voiceName : typeof body.voice === 'string' ? body.voice : 'Puck';
      const voiceName =
        ALLOWED_GEMINI_VOICES.find((v) => v.toLowerCase() === rawVoice.trim().toLowerCase()) ?? 'Puck';

      if (!rawText) {
        res.status(400).json({ ok: false, error: 'text is required for Gemini TTS.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(200).json({
          ok: false,
          fallback: 'browser-tts',
          error: 'GEMINI_API_KEY is not configured in server environment.',
        });
        return;
      }

      const cleanSpokenText = rawText
        .replace(/\$\$([^$]+)\$\$/g, ' $1 ')
        .replace(/\$([^$]+)\$/g, ' $1 ')
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 over $2')
        .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
        .replace(/\\[a-zA-Z]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1400);

      const stylePrompt =
        language === 'hinglish'
          ? 'Realistic 17 to 18-year-old Indian male student friend and mentor speaking natural conversational Hinglish with genuine human warmth, relaxed rhythm, and zero robotic stiffness'
          : 'Realistic 17 to 18-year-old Indian male student friend and mentor speaking clear, natural conversational Indian English with genuine human warmth and zero robotic stiffness';

      if (Date.now() < geminiTtsCooldownUntil) {
        res.status(200).json({
          ok: false,
          fallback: 'browser-tts',
          error: 'Gemini TTS cooling down after quota cap; using instant browser voice.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanSpokenText,
                speechMetadata: { style: stylePrompt },
              } as unknown as { text: string },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const inlinePart = response.candidates?.[0]?.content?.parts?.find((part) =>
        Boolean((part as { inlineData?: { data?: string } }).inlineData?.data)
      ) as { inlineData?: { data?: string; mimeType?: string } } | undefined;

      const rawBase64 = inlinePart?.inlineData?.data;
      const rawMime = inlinePart?.inlineData?.mimeType || 'audio/wav';
      if (rawBase64) {
        const buf = Buffer.from(rawBase64, 'base64');
        const isAlreadyWav = buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF';
        const audio = isAlreadyWav
          ? { audioBase64: rawBase64, mimeType: 'audio/wav' }
          : wrapPcmAsWavBase64(rawBase64, rawMime);

        res.status(200).json({
          ok: true,
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
          model: 'gemini-3.8-flash-lite-tts',
          voice: voiceName,
        });
        return;
      }

      res.status(200).json({
        ok: false,
        fallback: 'browser-tts',
        error: 'Gemini TTS returned empty audio.',
      });
    } catch (err) {
      const msg = sanitizeErrorMessage(err);
      if (/429|spending\s+cap|quota|resource_exhausted/i.test(msg)) {
        geminiTtsCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      res.status(200).json({
        ok: false,
        fallback: 'browser-tts',
        error: msg || 'Gemini TTS temporarily unavailable.',
      });
    }
  });

  // Ultra-instant streaming "Hello Buddy" best-friend & command assistant endpoint
  app.post('/api/buddy/instant', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        message?: unknown;
        history?: Array<{ role?: string; text?: string }>;
        currentPath?: unknown;
        cohortId?: unknown;
      };
      const message = typeof body.message === 'string' ? body.message.trim().slice(0, 1500) : '';
      if (!message) {
        res.status(400).json({ ok: false, error: 'Message is required.' });
        return;
      }

      const currentPath = typeof body.currentPath === 'string' ? body.currentPath.slice(0, 120) : '/';
      const cohortId = typeof body.cohortId === 'string' ? body.cohortId.slice(0, 48) : 'class-12-jee';
      const history = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .filter((m) => m && typeof m.text === 'string' && m.text.trim())
            .map((m) => ({
              role: m.role === 'model' || m.role === 'bot' ? 'model' : 'user',
              parts: [{ text: String(m.text).slice(0, 400) }],
            }))
        : [];

      const systemInstruction = [
        'You are Buddy, the user’s real-life close best friend (dost) and JEE/NEET/Board study partner on prepskm.in.',
        'Style: Reply in super natural, warm, friendly Hinglish (like a real dost: "Haan bhai", "Arre yaar", "Chill kar", "Done scene hai").',
        'Length: Keep replies ultra-crisp and punchy — 1 to 2 short sentences max (under 35 words) so it feels instantaneous and sounds natural when spoken aloud. If solving a quick formula/math doubt, give the direct answer + 1-line trick.',
        'NEVER say "As an AI" or use markdown bullet walls or emojis overload.',
        `User context: currently on route "${currentPath}", exam track "${cohortId}".`,
        'COMMAND EXECUTION RULE: If the user is asking or hinting to control the website, start your reply with ONE exact command tag in brackets followed by a space and your friendly confirmation. Available tags:',
        '[CMD:/go home] [CMD:/go materials] [CMD:/go dpp] [CMD:/go mocks] [CMD:/go ai] [CMD:/go workspace] [CMD:/go mistakes] [CMD:/go arena] [CMD:/go analytics] [CMD:/go settings] [CMD:/go admin] [CMD:/go cropper]',
        '[CMD:/theme claymorphism-pastel] [CMD:/theme spatial-glass] [CMD:/theme neo-brutalism] [CMD:/theme esports-hud] [CMD:/theme cyberpunk-hud] [CMD:/theme random] [CMD:/dark] [CMD:/light] [CMD:/sepia] [CMD:/themes]',
        '[CMD:/screenshot] [CMD:/solve] [CMD:/download-shot] [CMD:/zen] [CMD:/search] [CMD:/top] [CMD:/bottom] [CMD:/scroll down] [CMD:/scroll up] [CMD:/back] [CMD:/forward] [CMD:/reload] [CMD:/sleep]',
        'Example: User says "yaar aankhon mein light lag rahi hai" -> "[CMD:/dark] Arre bilkul bhai, dark mode laga diya! Ab aaram se padh."',
        'If the user is just chatting or asking a study question, DO NOT emit any [CMD:...] tag — just reply like an awesome instant best friend.',
      ].join('\n');

      const ai = getGeminiClient();
      const contents = [...history, { role: 'user', parts: [{ text: message }] }];

      let headersStarted = false;
      const beginStreamHeaders = () => {
        if (headersStarted) return;
        headersStarted = true;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
      };

      const streamModel = async (model: string, level?: ThinkingLevel) => {
        const config: Record<string, unknown> = { systemInstruction };
        if (level) {
          config.thinkingConfig = { thinkingLevel: level };
        }
        const stream = await ai.models.generateContentStream({
          model,
          contents,
          config,
        });
        let emitted = false;
        for await (const chunk of stream) {
          const text = chunk.text;
          if (text) {
            beginStreamHeaders();
            emitted = true;
            res.write(text);
          }
        }
        return emitted;
      };

      let emitted = false;
      try {
        emitted = await streamModel('gemini-3.1-flash-lite', ThinkingLevel.MINIMAL);
      } catch {
        emitted = false;
      }

      if (!emitted) {
        emitted = await streamModel('gemini-4-hydrogen', ThinkingLevel.LOW);
      }

      if (!emitted && !headersStarted) {
        res.status(502).json({ ok: false, error: 'Buddy received an empty response. Try again!' });
        return;
      }
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ ok: false, error: formatted.message });
      } else {
        res.end();
      }
    }
  });

  // Phase 1 & 2: Pre-Signed Chunked Upload & Async Pub/Sub Ingestion Worker API
  app.use('/api/ingestion', createIngestionRouter());
  // Reliable direct PDF upload, streaming, and shared catalog API (zero base64 Firestore bloat)
  app.use('/api/materials', createMaterialsUploadRouter());

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const httpServer = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : undefined,
      },
      appType: 'custom',
    });

    if (disableHmr) {
      const noWsViteClientShim = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {
  constructor() { super(); }
}
`.trim();

      app.get('/@vite/client', (_req, res) => {
        res.status(200).set({ 'Content-Type': 'application/javascript; charset=utf-8' }).end(noWsViteClientShim);
      });
    }

    app.use(vite.middlewares);

    // Dev SPA fallback with dynamic per-route SEO meta & semantic HTML injection
    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        const seo = resolveRouteSeo(url);
        if (seo) {
          template = injectRouteSeoIntoHtml(template, seo);
        }
        const transformed = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(transformed);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    const distIndexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    app.get('*', (req, res) => {
      const cleanRoute = req.path.replace(/^\/+|\/+$/g, '');
      if (cleanRoute && !cleanRoute.includes('..')) {
        const prerenderedPath = path.resolve(distDir, cleanRoute, 'index.html');
        if (prerenderedPath.startsWith(distDir + path.sep) && fs.existsSync(prerenderedPath)) {
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).sendFile(prerenderedPath);
          return;
        }
      }
      const seo = resolveRouteSeo(req.originalUrl);
      const html = seo ? injectRouteSeoIntoHtml(distIndexHtml, seo) : distIndexHtml;
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(html);
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`PREPSKM.IN server listening on http://0.0.0.0:${port}`);
  });
}

void createApp();
