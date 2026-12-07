import { JEE_2027_PCM_SYLLABUS_ENTRIES } from '../../data/jee2027PcmSyllabus';
import type {
  ConfidenceLevel,
  CropMode,
  CroppedQuestionCard,
  DifficultyLevel,
  DocumentMetadata,
  ExportImageFormat,
  NormalizedRect,
  PageTextToken,
} from './types';
import {
  analyzePageLayoutGeometry,
  applyHeuristicMetadataRecovery,
  detectAdaptiveCardRects,
  type PageLayoutGeometry,
} from './adaptiveLayout';

export const DEFAULT_SPLIT_RATIO = 0.52;

/**
 * Parses a human page range input ("All", "", "1-10", "1,3,5-8") into a sorted,
 * deduplicated list of 1-based page indices clamped to [1..totalPages].
 */
export function parsePageRange(input: string, totalPages: number): number[] {
  const safeTotal = Math.max(0, Math.floor(totalPages));
  if (safeTotal === 0) return [];

  const trimmed = input.trim();
  if (!trimmed || /^all$/i.test(trimmed)) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  const pages = new Set<number>();
  const parts = trimmed.split(/[,;\s]+/).filter(Boolean);

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*[-–to]+\s*(\d+)$/i);
    if (rangeMatch) {
      let start = Math.max(1, parseInt(rangeMatch[1], 10));
      let end = Math.min(safeTotal, parseInt(rangeMatch[2], 10));
      if (start > end) [start, end] = [end, start];
      for (let p = start; p <= end; p++) {
        pages.add(p);
      }
      continue;
    }

    const single = parseInt(part, 10);
    if (Number.isFinite(single) && single >= 1 && single <= safeTotal) {
      pages.add(single);
    }
  }

  if (pages.size === 0) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1);
  }

  return Array.from(pages).sort((a, b) => a - b);
}

/**
 * Returns true if a text token belongs to a recurring PDF header, watermark, or footer.
 */
export function isHeaderOrFooterLine(text: string, normY: number): boolean {
  const clean = text.trim();
  if (!clean) return true;

  const footerPattern =
    /^(page\s+\d+(\s*(of|\/)\s*\d+)?|prepskm\.in|www\.prepskm\.in|https?:\/\/prepskm\.in|©\s*prepskm|all\s+rights\s+reserved|generated\s+by\s+prepskm)$/i;
  if (footerPattern.test(clean)) return true;

  if (normY < 0.045 && /page\s+\d+|prepskm\.in|master\s+question\s+bank/i.test(clean)) {
    return true;
  }
  if (normY > 0.945 && (/page\s+\d+|prepskm|www\.|^\d{1,3}$/i.test(clean) || clean.length <= 40)) {
    return true;
  }
  return false;
}

function normalizeForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchKnownChapterName(text: string): { chapter: string; subject: string } | null {
  const haystack = normalizeForMatch(text);
  if (!haystack) return null;

  let best: { chapter: string; subject: string; score: number } | null = null;
  for (const entry of JEE_2027_PCM_SYLLABUS_ENTRIES) {
    const cleanName = entry.chapterName.replace(/\([^)]*\)/g, '').trim();
    const normFull = normalizeForMatch(entry.chapterName);
    const normClean = normalizeForMatch(cleanName);
    if (normFull.length >= 4 && haystack.includes(normFull)) {
      const score = normFull.length + 20;
      if (!best || score > best.score) {
        best = { chapter: entry.chapterName, subject: entry.subjectName, score };
      }
    } else if (normClean.length >= 5 && haystack.includes(normClean)) {
      const score = normClean.length;
      if (!best || score > best.score) {
        best = { chapter: entry.chapterName, subject: entry.subjectName, score };
      }
    }
  }
  return best ? { chapter: best.chapter, subject: best.subject } : null;
}

function inferMetadataFromFilename(fileName?: string): Partial<DocumentMetadata> {
  if (!fileName) return {};
  const stem = fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const known = matchKnownChapterName(stem);

  let subject = known?.subject ?? '';
  if (!subject) {
    if (/\b(phy|physics)\b/i.test(stem)) subject = 'Physics';
    else if (/\b(chem|chemistry)\b/i.test(stem)) subject = 'Chemistry';
    else if (/\b(math|maths|mathematics)\b/i.test(stem)) subject = 'Mathematics';
    else if (/\b(bio|biology|botany|zoology)\b/i.test(stem)) subject = 'Biology';
  }

  let exam = '';
  if (/jee\s*adv/i.test(stem)) exam = 'JEE Advanced 2027';
  else if (/jee/i.test(stem)) exam = 'JEE Main 2027';
  else if (/neet/i.test(stem)) exam = 'NEET UG 2027';
  else if (/board|cbse|bseb/i.test(stem)) exam = 'Class 12 Boards 2027';

  let classLabel = '';
  if (/(?:class\s*11|\b11(?:th)?\b|\bxi\b)/i.test(stem)) classLabel = 'Class 11';
  else if (/(?:class\s*12|\b12(?:th)?\b|\bxii\b)/i.test(stem)) classLabel = 'Class 12';
  else if (/dropper/i.test(stem)) classLabel = 'Dropper';

  const cleanedChapter =
    known?.chapter ||
    stem
      .replace(/\b(prepskm|master|question|bank|questions|dpp|sheet|pyq|pyqs|solutions?|jee|main|advanced|neet|ug|2025|2026|2027|class\s*11|class\s*12|11th|12th|physics|chemistry|mathematics|maths|biology)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

  return {
    chapter: cleanedChapter,
    subject,
    exam,
    classLabel,
  };
}

/**
 * Extracts Chapter Name, Subject, Class, and Exam metadata from Page 1 text tokens
 * (typically in the top 30% header/banner), falling back cleanly to filename parsing.
 */
export function parseDocumentHeaderMetadata(
  page1Tokens: Array<{ text: string; normY: number; fontSize: number }>,
  fileName?: string
): DocumentMetadata {
  const topTokens = page1Tokens
    .filter((t) => t.normY <= 0.35 && t.text.trim().length > 0)
    .sort((a, b) => a.normY - b.normY);

  const headerJoined = topTokens.map((t) => t.text.trim()).join(' | ');
  const fileFallback = inferMetadataFromFilename(fileName);

  // Subject
  let subject = '';
  if (/\bphysics\b/i.test(headerJoined)) subject = 'Physics';
  else if (/\bchemistry\b/i.test(headerJoined)) subject = 'Chemistry';
  else if (/\b(mathematics|maths)\b/i.test(headerJoined)) subject = 'Mathematics';
  else if (/\b(biology|botany|zoology)\b/i.test(headerJoined)) subject = 'Biology';

  // Class
  let classLabel = '';
  if (/\b(class\s*11|11th|xi\b)/i.test(headerJoined)) classLabel = 'Class 11';
  else if (/\b(class\s*12|12th|xii\b)/i.test(headerJoined)) classLabel = 'Class 12';
  else if (/\bdropper\b/i.test(headerJoined)) classLabel = 'Dropper';

  // Exam
  let exam = '';
  const examExplicit = headerJoined.match(
    /\b(JEE\s+Main\s*(?:&|and|\+)?\s*Advanced\s*20\d{2}|JEE\s+Main\s*20\d{2}|JEE\s+Advanced\s*20\d{2}|NEET\s*(?:\(UG\)|UG)?\s*20\d{2}|JEE\s+Main|JEE\s+Advanced|NEET\s+UG|CBSE\s+Board|BSEB\s+20\d{2})\b/i
  );
  if (examExplicit) {
    exam = examExplicit[1].replace(/\s+/g, ' ').trim();
  }

  // Chapter
  let chapter = '';
  let headerFound = false;

  const explicitChapter = headerJoined.match(
    /(?:chapter|ch\.?|unit)\s*(?:\d+\s*)?[:\-–]\s*([^|\n]{3,90})/i
  );
  if (explicitChapter) {
    chapter = explicitChapter[1].trim();
    headerFound = true;
  }

  if (!chapter) {
    const known = matchKnownChapterName(headerJoined);
    if (known) {
      chapter = known.chapter;
      if (!subject) subject = known.subject;
      headerFound = true;
    }
  }

  // Largest display heading in top 25% of Page 1
  if (!chapter && topTokens.length > 0) {
    const titleCandidates = topTokens.filter(
      (t) =>
        t.normY <= 0.25 &&
        t.text.trim().length >= 4 &&
        !/^(Q\s*\d+|Q\.\s*\d+|Page\s+\d+|prepskm\.in|master\s+question\s+bank|answer\s*key|solutions?)$/i.test(
          t.text.trim()
        ) &&
        !/^(physics|chemistry|mathematics|biology|class\s*11|class\s*12|jee\s*main|neet\s*ug)$/i.test(
          t.text.trim()
        )
    );
    const largest = [...titleCandidates].sort((a, b) => b.fontSize - a.fontSize)[0];
    if (largest && largest.fontSize >= 13) {
      chapter = largest.text
        .replace(/^(?:chapter\s*\d*\s*[:\-–.]?\s*)/i, '')
        .replace(/\s*[|•·]\s*(?:jee|neet|class|physics|chemistry|maths|biology).*$/i, '')
        .trim();
      if (chapter.length >= 4) headerFound = true;
    }
  }

  return {
    chapter: chapter || fileFallback.chapter || 'Untitled Chapter',
    subject: subject || fileFallback.subject || 'Physics',
    exam: exam || fileFallback.exam || 'JEE Main 2027',
    classLabel: classLabel || fileFallback.classLabel || 'Class 11',
    headerFound,
  };
}

/**
 * Extracts Question ID, Topic, Difficulty, Answer Key, and Confidence from card text.
 */
export function parseCardMetadataFromText(
  rawText: string,
  fallbackIndex: number
): {
  id: string;
  topic: string;
  difficulty: DifficultyLevel;
  answer: string;
  confidence: ConfidenceLevel;
  flagged: boolean;
  flagReason?: string;
} {
  const clean = rawText.replace(/\s+/g, ' ').trim();
  const defaultId = `Q${String(fallbackIndex).padStart(3, '0')}`;

  // Question ID (Q001, Q.12, Q12, Question 12)
  let id = defaultId;
  const qIdMatch =
    clean.match(/\bQ\.?\s*0*(\d{1,4})\b/i) ??
    clean.match(/\bQuestion\s*#?\s*0*(\d{1,4})\b/i) ??
    clean.match(/^0*(\d{1,3})\s*[.)]/);
  if (qIdMatch) {
    const num = parseInt(qIdMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 9999) {
      id = `Q${String(num).padStart(3, '0')}`;
    }
  }

  // Difficulty
  let difficulty: DifficultyLevel = 'MEDIUM';
  let foundDifficulty = false;
  if (/\b(EASY|LEVEL\s*1|BASIC)\b/i.test(clean)) {
    difficulty = 'EASY';
    foundDifficulty = true;
  } else if (/\b(HARD|TOUGH|ADVANCED|LEVEL\s*3)\b/i.test(clean)) {
    difficulty = 'HARD';
    foundDifficulty = true;
  } else if (/\b(MEDIUM|MODERATE|LEVEL\s*2)\b/i.test(clean)) {
    difficulty = 'MEDIUM';
    foundDifficulty = true;
  }

  // Answer Key (Answer: (A), Ans: B, Correct Option: (C), Key: D, Answer: 42)
  let answer = '';
  const mcqAns =
    clean.match(
      /(?:Correct\s*Answer|Correct\s*Option|Answer|Ans\.?|Key)\s*[:\-–=]?\s*\(?\s*([A-D])\s*\)?(?=\s|$|[.,;•|])/i
    ) ?? clean.match(/\bOption\s*\(?\s*([A-D])\s*\)?\s+is\s+correct\b/i);
  if (mcqAns) {
    answer = mcqAns[1].toUpperCase();
  } else {
    const numAns = clean.match(
      /(?:Correct\s*Answer|Answer|Ans\.?|Key)\s*[:\-–=]?\s*(-?\d+(?:\.\d+)?)\b/i
    );
    if (numAns) {
      answer = numAns[1];
    }
  }

  // Topic / Subtopic
  let topic = 'General';
  const explicitTopic = clean.match(
    /(?:Topic|Subtopic|Concept|Core\s*Concept)\s*[:\-–]\s*([A-Za-z0-9 &/,()'-]{2,48}?)(?=\s*(?:\||•|·|EASY|MEDIUM|HARD|Answer|Ans|Q\d|$))/i
  );
  if (explicitTopic) {
    topic = explicitTopic[1].trim();
  } else {
    // Pattern: Q001 | Trigonometry | EASY  or  Q001 • Vectors • MEDIUM
    const pipeTopic = clean.match(
      /\bQ\.?\s*\d{1,4}\s*[|•·—–-]\s*([A-Za-z][A-Za-z0-9 &/'-]{2,42}?)\s*(?:[|•·—–-]|\b(?:EASY|MEDIUM|HARD|MODERATE)\b)/i
    );
    if (pipeTopic) {
      topic = pipeTopic[1].trim();
    }
  }

  const reasons: string[] = [];
  if (clean.length < 25) reasons.push('Low text density');
  if (!answer) reasons.push('Answer key not detected');
  if (!qIdMatch) reasons.push('Question ID inferred');

  let confidence: ConfidenceLevel = 'high';
  if (clean.length < 20 || (!answer && !qIdMatch)) {
    confidence = 'low';
  } else if (!answer || (!foundDifficulty && topic === 'General')) {
    confidence = 'medium';
  }

  return {
    id,
    topic: topic || 'General',
    difficulty,
    answer,
    confidence,
    flagged: confidence === 'low' || !answer,
    flagReason: reasons.length > 0 ? reasons.join(' · ') : undefined,
  };
}

/**
 * Pure vertical split-line detector on a card's column ink density profile.
 * Looks for either a crisp vertical border line OR a clean whitespace gutter
 * between 36% and 68% of the card width.
 */
export function detectVerticalSplitFromColumnDensity(
  colInkRatio: Float32Array,
  defaultRatio: number = DEFAULT_SPLIT_RATIO
): number {
  const width = colInkRatio.length;
  if (width < 40) return defaultRatio;

  const startCol = Math.floor(width * 0.36);
  const endCol = Math.floor(width * 0.68);

  // 1) Look for an explicit vertical divider rule (continuous ink >= 42% of card height)
  let bestRuleCol = -1;
  let bestRuleScore = 0;
  for (let x = startCol; x <= endCol; x++) {
    const density = colInkRatio[x];
    if (density >= 0.42 && density > bestRuleScore) {
      // Ensure it is a thin rule, not a wide filled graphic
      const leftNeighbor = colInkRatio[Math.max(0, x - 6)] ?? 0;
      const rightNeighbor = colInkRatio[Math.min(width - 1, x + 6)] ?? 0;
      if (leftNeighbor < 0.22 && rightNeighbor < 0.22) {
        bestRuleScore = density;
        bestRuleCol = x;
      }
    }
  }
  if (bestRuleCol !== -1) {
    return Number((bestRuleCol / width).toFixed(3));
  }

  // 2) Otherwise look for the widest pure whitespace gutter (density <= 0.025)
  let bestGutterCenter = -1;
  let bestGutterWidth = 0;
  let runStart = -1;

  for (let x = startCol; x <= endCol; x++) {
    if (colInkRatio[x] <= 0.025) {
      if (runStart === -1) runStart = x;
    } else if (runStart !== -1) {
      const runWidth = x - runStart;
      if (runWidth > bestGutterWidth) {
        bestGutterWidth = runWidth;
        bestGutterCenter = runStart + runWidth / 2;
      }
      runStart = -1;
    }
  }
  if (runStart !== -1) {
    const runWidth = endCol - runStart + 1;
    if (runWidth > bestGutterWidth) {
      bestGutterWidth = runWidth;
      bestGutterCenter = runStart + runWidth / 2;
    }
  }

  if (bestGutterWidth >= Math.max(8, width * 0.014) && bestGutterCenter > 0) {
    const ratio = bestGutterCenter / width;
    return Number(Math.max(0.35, Math.min(0.7, ratio)).toFixed(3));
  }

  return defaultRatio;
}

/**
 * Pure card bounding-box detector combining horizontal whitespace/border bands with
 * optional text anchors (`Q001`, `Q.1`, etc.). Ignores page header & footer margins.
 */
export function detectCardRectsFromRowDensity(
  rowInkRatio: Float32Array,
  getHorizontalBounds: (yStartPx: number, yEndPx: number) => { leftPx: number; rightPx: number },
  pageWidth: number,
  pageHeight: number,
  textAnchors: Array<{ normY: number; text: string }> = []
): NormalizedRect[] {
  if (pageWidth <= 0 || pageHeight <= 0 || rowInkRatio.length === 0) return [];

  // Exclude standard top header banner (~5%) and bottom footer (~5%)
  const topClip = Math.floor(pageHeight * 0.048);
  const bottomClip = Math.floor(pageHeight * 0.952);
  const minGapPx = Math.max(8, Math.floor(pageHeight * 0.011));
  const minCardHeightPx = Math.max(48, Math.floor(pageHeight * 0.08));
  const inkThreshold = 0.008;

  // Step A: Find horizontal ink bands separated by clean white gaps
  const bands: Array<{ y0: number; y1: number }> = [];
  let inBand = false;
  let bandStart = topClip;
  let gapCount = 0;

  for (let y = topClip; y <= bottomClip; y++) {
    const hasInk = (rowInkRatio[y] ?? 0) > inkThreshold;
    if (hasInk) {
      if (!inBand) {
        inBand = true;
        bandStart = y;
      }
      gapCount = 0;
    } else if (inBand) {
      gapCount++;
      if (gapCount >= minGapPx) {
        const bandEnd = y - gapCount;
        if (bandEnd - bandStart >= 18) {
          bands.push({ y0: bandStart, y1: bandEnd });
        }
        inBand = false;
        gapCount = 0;
      }
    }
  }
  if (inBand && bottomClip - bandStart >= 18) {
    bands.push({ y0: bandStart, y1: bottomClip });
  }

  // Merge small adjacent bands (e.g. a title line slightly above options) if they don't cross a question anchor
  const questionAnchorYs = textAnchors
    .filter((a) => /\bQ\.?\s*\d{1,4}\b|^\s*\d{1,3}\s*[.)]/i.test(a.text.trim()))
    .map((a) => Math.round(a.normY * pageHeight))
    .filter((y) => y >= topClip && y <= bottomClip)
    .sort((a, b) => a - b);

  // Deduplicate anchors that are within 4% of page height
  const dedupAnchors: number[] = [];
  for (const ay of questionAnchorYs) {
    if (dedupAnchors.length === 0 || ay - dedupAnchors[dedupAnchors.length - 1] > pageHeight * 0.05) {
      dedupAnchors.push(ay);
    }
  }

  // If pixel bands cleanly found 2–6 cards matching typical question bank cards, prefer them!
  const cardSizedBands = bands.filter((b) => b.y1 - b.y0 >= minCardHeightPx);

  let finalBands: Array<{ y0: number; y1: number }> = [];

  if (cardSizedBands.length >= 2 && (dedupAnchors.length === 0 || cardSizedBands.length >= dedupAnchors.length - 1)) {
    finalBands = cardSizedBands;
  } else if (dedupAnchors.length >= 2) {
    // Split page using exact question-ID vertical anchors when cards touch or have tight spacing
    for (let i = 0; i < dedupAnchors.length; i++) {
      const startY = Math.max(topClip, dedupAnchors[i] - Math.floor(pageHeight * 0.016));
      const endY =
        i + 1 < dedupAnchors.length
          ? Math.max(startY + minCardHeightPx, dedupAnchors[i + 1] - Math.floor(pageHeight * 0.014))
          : Math.min(bottomClip, bands.length > 0 ? bands[bands.length - 1].y1 + 6 : bottomClip);
      if (endY - startY >= minCardHeightPx) {
        finalBands.push({ y0: startY, y1: Math.min(bottomClip, endY) });
      }
    }
  } else if (cardSizedBands.length === 1) {
    finalBands = cardSizedBands;
  } else if (bands.length > 0) {
    const mergedY0 = bands[0].y0;
    const mergedY1 = bands[bands.length - 1].y1;
    if (mergedY1 - mergedY0 >= minCardHeightPx) {
      finalBands = [{ y0: mergedY0, y1: mergedY1 }];
    }
  }

  // Convert pixel bands to padded normalized rectangles
  const padX = Math.max(4, Math.floor(pageWidth * 0.008));
  const padY = Math.max(4, Math.floor(pageHeight * 0.006));

  return finalBands
    .map((band) => {
      const { leftPx, rightPx } = getHorizontalBounds(band.y0, band.y1);
      const x0 = Math.max(0, leftPx - padX);
      const x1 = Math.min(pageWidth, rightPx + padX);
      const y0 = Math.max(0, band.y0 - padY);
      const y1 = Math.min(pageHeight, band.y1 + padY);
      const w = x1 - x0;
      const h = y1 - y0;
      if (w < pageWidth * 0.25 || h < minCardHeightPx * 0.8) return null;
      return {
        x: Number((x0 / pageWidth).toFixed(4)),
        y: Number((y0 / pageHeight).toFixed(4)),
        width: Number((w / pageWidth).toFixed(4)),
        height: Number((h / pageHeight).toFixed(4)),
      };
    })
    .filter((r): r is NormalizedRect => r !== null);
}

/**
 * Computes exact normalized sub-rectangles for Question-Only, Solution-Only, and Full Card.
 */
export function computeCropSubRects(
  bbox: NormalizedRect,
  splitRatio: number = DEFAULT_SPLIT_RATIO
): {
  questionRect: NormalizedRect;
  solutionRect: NormalizedRect;
  fullRect: NormalizedRect;
} {
  const clampedSplit = Math.max(0.28, Math.min(0.75, splitRatio));
  const gutterPad = Math.min(0.004, bbox.width * 0.008);

  const questionRect: NormalizedRect = {
    x: bbox.x,
    y: bbox.y,
    width: Math.max(0.05, Number((bbox.width * clampedSplit - gutterPad).toFixed(4))),
    height: bbox.height,
  };

  const solX = bbox.x + bbox.width * clampedSplit + gutterPad;
  const solutionRect: NormalizedRect = {
    x: Number(Math.min(0.95, solX).toFixed(4)),
    y: bbox.y,
    width: Math.max(0.05, Number((bbox.x + bbox.width - solX).toFixed(4))),
    height: bbox.height,
  };

  return {
    questionRect,
    solutionRect,
    fullRect: { ...bbox },
  };
}

export interface PageCanvasAnalysisResult {
  cards: Omit<
    CroppedQuestionCard,
    'questionBlob' | 'questionUrl' | 'solutionBlob' | 'solutionUrl' | 'fullCardBlob' | 'fullCardUrl'
  >[];
  layout: PageLayoutGeometry;
  recoveredAnswerCount: number;
  recoveredIdCount: number;
  answerKeyTableEntries: number;
}

/**
 * Phase 3 Adaptive Canvas Analyzer:
 * 1) Runs dynamic page layout pre-processing (margins, header/footer rules, multi-column dividers).
 * 2) Extracts card rects per reading-order column without cross-column slicing.
 * 3) Runs heuristic metadata recovery (font-size shift QID strip, adjacent column, bottom Answer Key table).
 */
export function analyzeRenderedPageCanvasWithDiagnostics(
  canvas: HTMLCanvasElement,
  tokens: PageTextToken[],
  pageNumber: number,
  docMeta: DocumentMetadata,
  startQuestionIndex: number,
  defaultSplitRatio: number = DEFAULT_SPLIT_RATIO
): PageCanvasAnalysisResult {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const emptyLayout: PageLayoutGeometry = {
    aspectRatio: width && height ? Number((width / height).toFixed(3)) : 0.707,
    headerBoundaryY: 0.04,
    footerBoundaryY: 0.96,
    marginLeft: 0.03,
    marginRight: 0.97,
    columnCount: 1,
    columnDividers: [],
    columnRanges: [{ xStart: 0.03, xEnd: 0.97 }],
    medianFontSize: 11,
  };
  if (!ctx || width === 0 || height === 0) {
    return {
      cards: [],
      layout: emptyLayout,
      recoveredAnswerCount: 0,
      recoveredIdCount: 0,
      answerKeyTableEntries: 0,
    };
  }

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Luminance threshold: pixels darker than 236 (out of 255) count as non-white ink/border
  const isInkPixel = (idx: number) => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 30) return false;
    return r * 0.299 + g * 0.587 + b * 0.114 < 236;
  };

  // Sample horizontal rows & full-page vertical columns (stride 2 on >1400px for 3x DPI speed)
  const stepX = width > 1400 ? 2 : 1;
  const stepYFull = height > 1800 ? 2 : 1;
  const rowInkRatio = new Float32Array(height);
  const colInkRatio = new Float32Array(width);
  const sampledWidth = Math.ceil(width / stepX);
  const sampledHeight = Math.ceil(height / stepYFull);

  for (let y = 0; y < height; y++) {
    let inkCount = 0;
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += stepX) {
      if (isInkPixel(rowOffset + x * 4)) inkCount++;
    }
    rowInkRatio[y] = inkCount / sampledWidth;
  }

  for (let x = 0; x < width; x++) {
    let inkCount = 0;
    for (let y = 0; y < height; y += stepYFull) {
      if (isInkPixel((y * width + x) * 4)) inkCount++;
    }
    colInkRatio[x] = inkCount / sampledHeight;
  }

  const layout = analyzePageLayoutGeometry({
    rowInkRatio,
    colInkRatio,
    pageWidth: width,
    pageHeight: height,
    tokens,
  });

  const getRowInkProfileForXRange = (xStartPx: number, xEndPx: number): Float32Array => {
    if (xStartPx <= width * 0.06 && xEndPx >= width * 0.94) {
      return rowInkRatio;
    }
    const profile = new Float32Array(height);
    const regionW = Math.max(1, xEndPx - xStartPx + 1);
    const sampledRegW = Math.ceil(regionW / stepX);
    for (let y = 0; y < height; y++) {
      let ink = 0;
      const rowOffset = y * width * 4;
      for (let x = xStartPx; x <= xEndPx; x += stepX) {
        if (isInkPixel(rowOffset + x * 4)) ink++;
      }
      profile[y] = ink / sampledRegW;
    }
    return profile;
  };

  const getHorizontalBoundsForRegion = (
    y0: number,
    y1: number,
    colX0: number,
    colX1: number
  ) => {
    let leftPx = colX1;
    let rightPx = colX0;
    const stepY = Math.max(1, Math.floor((y1 - y0) / 160));
    for (let y = y0; y <= y1; y += stepY) {
      const rowOffset = y * width * 4;
      for (let x = colX0; x <= colX1; x += stepX) {
        if (isInkPixel(rowOffset + x * 4)) {
          if (x < leftPx) leftPx = x;
          if (x > rightPx) rightPx = x;
        }
      }
    }
    if (leftPx >= rightPx) {
      return { leftPx: colX0, rightPx: colX1 };
    }
    return { leftPx, rightPx };
  };

  const filteredTokens = tokens.filter((t) => !isHeaderOrFooterLine(t.text, t.normY));
  const cardRects = detectAdaptiveCardRects({
    getRowInkProfileForXRange,
    getHorizontalBoundsForRegion,
    pageWidth: width,
    pageHeight: height,
    tokens: filteredTokens,
    layout,
  });

  const initialCards = cardRects.map((bbox, idx) => {
    // Compute column ink profile inside this card to find vertical split line
    const x0 = Math.max(0, Math.floor(bbox.x * width));
    const x1 = Math.min(width - 1, Math.ceil((bbox.x + bbox.width) * width));
    const y0 = Math.max(0, Math.floor(bbox.y * height));
    const y1 = Math.min(height - 1, Math.ceil((bbox.y + bbox.height) * height));
    const cardW = Math.max(1, x1 - x0 + 1);
    const cardH = Math.max(1, y1 - y0 + 1);
    const stepY = cardH > 500 ? 2 : 1;
    const sampledH = Math.ceil(cardH / stepY);

    const cardColInkRatio = new Float32Array(cardW);
    for (let cx = 0; cx < cardW; cx++) {
      let ink = 0;
      const px = x0 + cx;
      for (let py = y0; py <= y1; py += stepY) {
        if (isInkPixel((py * width + px) * 4)) ink++;
      }
      cardColInkRatio[cx] = ink / sampledH;
    }

    const detectedSplit = detectVerticalSplitFromColumnDensity(cardColInkRatio, defaultSplitRatio);

    // Collect text tokens inside this card
    const insideTokens = filteredTokens
      .filter((t) => {
        const cx = t.normX + t.normWidth / 2;
        const cy = t.normY + t.normHeight / 2;
        return (
          cx >= bbox.x - 0.01 &&
          cx <= bbox.x + bbox.width + 0.01 &&
          cy >= bbox.y - 0.01 &&
          cy <= bbox.y + bbox.height + 0.01
        );
      })
      .sort((a, b) => (Math.abs(a.normY - b.normY) < 0.008 ? a.normX - b.normX : a.normY - b.normY));

    const rawText = insideTokens.map((t) => t.text).join(' ');
    const parsedMeta = parseCardMetadataFromText(rawText, startQuestionIndex + idx);

    return {
      uid: `card-p${pageNumber}-${idx + 1}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      id: parsedMeta.id,
      pageNumber,
      chapter: docMeta.chapter,
      subject: docMeta.subject,
      exam: docMeta.exam,
      topic: parsedMeta.topic,
      difficulty: parsedMeta.difficulty,
      answer: parsedMeta.answer,
      bbox,
      splitRatio: detectedSplit,
      detectionSource: 'vector' as const,
      confidence: parsedMeta.confidence,
      flagged: parsedMeta.flagged,
      flagReason: parsedMeta.flagReason,
      rawText,
    };
  });

  // Run Phase 3D Heuristic Bounding Box & Answer Key / QID Recovery against ALL page tokens (including bottom key table)
  const recovery = applyHeuristicMetadataRecovery(initialCards, tokens, layout);

  return {
    cards: recovery.cards,
    layout,
    recoveredAnswerCount: recovery.recoveredAnswerCount,
    recoveredIdCount: recovery.recoveredIdCount,
    answerKeyTableEntries: recovery.answerKeyTableEntries,
  };
}

/**
 * Browser-side canvas analyzer: scans pixel ink density of a rendered PDF page,
 * detects card bounding boxes and per-card vertical split lines, and extracts text metadata.
 */
export function analyzeRenderedPageCanvas(
  canvas: HTMLCanvasElement,
  tokens: PageTextToken[],
  pageNumber: number,
  docMeta: DocumentMetadata,
  startQuestionIndex: number,
  defaultSplitRatio: number = DEFAULT_SPLIT_RATIO
): Omit<
  CroppedQuestionCard,
  'questionBlob' | 'questionUrl' | 'solutionBlob' | 'solutionUrl' | 'fullCardBlob' | 'fullCardUrl'
>[] {
  return analyzeRenderedPageCanvasWithDiagnostics(
    canvas,
    tokens,
    pageNumber,
    docMeta,
    startQuestionIndex,
    defaultSplitRatio
  ).cards;
}

/**
 * Renders a normalized sub-region of a source canvas into an optimized WebP or PNG Blob,
 * immediately releasing temporary canvas backing memory for iPad/mobile Safari stability.
 */
export async function cropCanvasRectToBlob(
  sourceCanvas: HTMLCanvasElement,
  rect: NormalizedRect,
  format: ExportImageFormat = 'webp',
  quality: number = 0.9
): Promise<{ blob: Blob; url: string }> {
  const sx = Math.max(0, Math.floor(rect.x * sourceCanvas.width));
  const sy = Math.max(0, Math.floor(rect.y * sourceCanvas.height));
  const sw = Math.max(16, Math.min(sourceCanvas.width - sx, Math.ceil(rect.width * sourceCanvas.width)));
  const sh = Math.max(16, Math.min(sourceCanvas.height - sy, Math.ceil(rect.height * sourceCanvas.height)));

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = sw;
  cropCanvas.height = sh;

  const ctx = cropCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for cropping.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, sw, sh);
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  const mime = format === 'png' ? 'image/png' : 'image/webp';
  const blob = await new Promise<Blob>((resolve, reject) => {
    cropCanvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Canvas toBlob failed while cropping question card.'));
      },
      mime,
      format === 'png' ? undefined : quality
    );
  });

  // Immediately release backing buffer for iPad Safari memory discipline
  cropCanvas.width = 0;
  cropCanvas.height = 0;

  return {
    blob,
    url: URL.createObjectURL(blob),
  };
}

/**
 * Generates only the required cropped Blob variants for a card given the active CropMode.
 */
export async function cropCardVariantsFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  bbox: NormalizedRect,
  splitRatio: number,
  cropMode: CropMode,
  format: ExportImageFormat = 'webp'
): Promise<
  Pick<
    CroppedQuestionCard,
    'questionBlob' | 'questionUrl' | 'solutionBlob' | 'solutionUrl' | 'fullCardBlob' | 'fullCardUrl'
  >
> {
  const { questionRect, solutionRect, fullRect } = computeCropSubRects(bbox, splitRatio);
  const result: Pick<
    CroppedQuestionCard,
    'questionBlob' | 'questionUrl' | 'solutionBlob' | 'solutionUrl' | 'fullCardBlob' | 'fullCardUrl'
  > = {};

  if (cropMode === 'question-only' || cropMode === 'both') {
    const q = await cropCanvasRectToBlob(sourceCanvas, questionRect, format);
    result.questionBlob = q.blob;
    result.questionUrl = q.url;
  }
  if (cropMode === 'solution-only' || cropMode === 'both') {
    const s = await cropCanvasRectToBlob(sourceCanvas, solutionRect, format);
    result.solutionBlob = s.blob;
    result.solutionUrl = s.url;
  }
  if (cropMode === 'full-card') {
    const f = await cropCanvasRectToBlob(sourceCanvas, fullRect, format);
    result.fullCardBlob = f.blob;
    result.fullCardUrl = f.url;
  }

  return result;
}

export function revokeCardUrls(card: Partial<CroppedQuestionCard>): void {
  if (card.questionUrl?.startsWith('blob:')) URL.revokeObjectURL(card.questionUrl);
  if (card.solutionUrl?.startsWith('blob:')) URL.revokeObjectURL(card.solutionUrl);
  if (card.fullCardUrl?.startsWith('blob:')) URL.revokeObjectURL(card.fullCardUrl);
}

export function revokeAllCardUrls(cards: CroppedQuestionCard[]): void {
  for (const c of cards) {
    revokeCardUrls(c);
  }
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}
