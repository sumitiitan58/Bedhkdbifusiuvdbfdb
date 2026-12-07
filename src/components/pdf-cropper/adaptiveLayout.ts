import type {
  ConfidenceLevel,
  CropMode,
  CroppedQuestionCard,
  DetectionMode,
  NormalizedRect,
  PageTextToken,
  RenderScale,
} from './types';

export interface PageLayoutGeometry {
  aspectRatio: number;
  headerBoundaryY: number;
  footerBoundaryY: number;
  marginLeft: number;
  marginRight: number;
  columnCount: number;
  /** Normalized X positions in [0..1] of vertical column dividers between independent question columns. */
  columnDividers: number[];
  /** Column X-ranges `[xStart, xEnd]` in reading order. */
  columnRanges: Array<{ xStart: number; xEnd: number }>;
  medianFontSize: number;
}

export interface PageExtractionStrategyDecision {
  strategy: 'vector-stream' | 'ultra-dpi-ocr';
  selectableCharCount: number;
  questionAnchorCount: number;
  recommendedScale: RenderScale;
  reason: string;
}

export interface HeuristicRecoveryResult<T> {
  cards: T[];
  recoveredAnswerCount: number;
  recoveredIdCount: number;
  answerKeyTableEntries: number;
}

export interface ManifestBlobValidationResult {
  valid: boolean;
  totalChecked: number;
  duplicateIds: string[];
  missingBlobIds: string[];
  errors: string[];
}

const QUESTION_ANCHOR_RE =
  /^(?:Q\.?\s*0*(\d{1,4})\b|Question\s*#?\s*0*(\d{1,4})\b|0*(\d{1,3})\s*[.)](?:\s|$))/i;

const SOLUTION_COLUMN_MARKER_RE =
  /\b(solution|sol\.?|explanation|hint|correct\s*answer|correct\s*option|answer\s*key|ans\.?\s*[:\-–=])\b/i;

function computeMedian(values: number[], fallback = 11): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function isHeaderFooterToken(text: string, normY: number): boolean {
  const clean = text.trim();
  if (!clean) return true;
  if (
    /^(page\s+\d+(\s*(of|\/)\s*\d+)?|prepskm\.in|www\.prepskm\.in|https?:\/\/prepskm\.in|©\s*prepskm|all\s+rights\s+reserved|generated\s+by\s+prepskm)$/i.test(
      clean
    )
  ) {
    return true;
  }
  if (normY < 0.08 && /page\s+\d+|prepskm|master\s+question\s+bank|mock\s+test|chapter\s*[:\-–]/i.test(clean)) {
    return true;
  }
  if (normY > 0.92 && (/page\s+\d+|prepskm|www\.|^\d{1,3}$/i.test(clean) || clean.length <= 28)) {
    return true;
  }
  return false;
}

/**
 * Phase 3A: Dynamic Page Layout Pre-Processing Pass.
 * Detects margins, header/footer boundaries, median body font size, and true multi-column
 * question dividers dynamically across any page dimension or aspect ratio (no fixed 4.8%/95.2% clips).
 */
export function analyzePageLayoutGeometry(params: {
  rowInkRatio: Float32Array;
  colInkRatio: Float32Array;
  pageWidth: number;
  pageHeight: number;
  tokens: PageTextToken[];
}): PageLayoutGeometry {
  const { rowInkRatio, colInkRatio, pageWidth, pageHeight, tokens } = params;
  const safeW = Math.max(1, pageWidth);
  const safeH = Math.max(1, pageHeight);
  const aspectRatio = Number((safeW / safeH).toFixed(3));
  const medianFontSize = Number(
    computeMedian(
      tokens.map((t) => t.fontSize).filter((f) => Number.isFinite(f) && f > 4 && f < 60),
      11
    ).toFixed(2)
  );

  // 1) Dynamic Left & Right Margins via column ink scanning (with token fallback)
  let marginLeftPx = 0;
  let marginRightPx = safeW - 1;
  const marginThreshold = 0.004;

  for (let x = 0; x < Math.floor(safeW * 0.22); x++) {
    if ((colInkRatio[x] ?? 0) > marginThreshold) {
      marginLeftPx = Math.max(0, x - Math.floor(safeW * 0.008));
      break;
    }
  }
  for (let x = safeW - 1; x >= Math.floor(safeW * 0.78); x--) {
    if ((colInkRatio[x] ?? 0) > marginThreshold) {
      marginRightPx = Math.min(safeW - 1, x + Math.floor(safeW * 0.008));
      break;
    }
  }

  let marginLeft = Number((marginLeftPx / safeW).toFixed(4));
  let marginRight = Number((marginRightPx / safeW).toFixed(4));
  if (marginRight - marginLeft < 0.45) {
    marginLeft = 0.025;
    marginRight = 0.975;
  }

  // 2) Dynamic Header & Footer Boundaries
  // Search top 14% for a horizontal rule (>55% ink width) or a clean whitespace gap separating header tokens from body
  let headerBoundaryY = 0.025;
  const topScanLimit = Math.floor(safeH * 0.14);
  const headerTokens = tokens.filter((t) => t.normY < 0.11 && isHeaderFooterToken(t.text, t.normY));
  if (headerTokens.length > 0) {
    const lowestHeaderBottom = Math.max(
      ...headerTokens.map((t) => t.normY + Math.max(0.012, t.normHeight))
    );
    headerBoundaryY = Math.min(0.14, Math.max(headerBoundaryY, lowestHeaderBottom + 0.008));
  }

  // Look for an explicit thin horizontal header divider rule in top 14%
  for (let y = Math.floor(safeH * 0.02); y <= topScanLimit; y++) {
    if ((rowInkRatio[y] ?? 0) >= 0.55) {
      const belowY = Math.min(safeH - 1, y + Math.max(4, Math.floor(safeH * 0.008)));
      if ((rowInkRatio[belowY] ?? 0) <= 0.015) {
        headerBoundaryY = Math.max(headerBoundaryY, (y + 3) / safeH);
      }
    }
  }

  // Search bottom 14% for footer tokens or thin footer rule
  let footerBoundaryY = 0.975;
  const bottomScanStart = Math.floor(safeH * 0.86);
  const footerTokens = tokens.filter((t) => t.normY > 0.88 && isHeaderFooterToken(t.text, t.normY));
  if (footerTokens.length > 0) {
    const highestFooterTop = Math.min(...footerTokens.map((t) => t.normY));
    footerBoundaryY = Math.max(0.86, Math.min(footerBoundaryY, highestFooterTop - 0.008));
  }

  for (let y = safeH - Math.floor(safeH * 0.02); y >= bottomScanStart; y--) {
    if ((rowInkRatio[y] ?? 0) >= 0.55) {
      const aboveY = Math.max(0, y - Math.max(4, Math.floor(safeH * 0.008)));
      if ((rowInkRatio[aboveY] ?? 0) <= 0.015) {
        footerBoundaryY = Math.min(footerBoundaryY, (y - 3) / safeH);
      }
    }
  }

  // Exclude Answer Key table at bottom from card region if present, while preserving tokens for heuristic recovery
  const answerKeyHeader = tokens.find(
    (t) => t.normY >= 0.72 && /\banswer\s*key\b/i.test(t.text.trim())
  );
  if (answerKeyHeader) {
    footerBoundaryY = Math.min(footerBoundaryY, Math.max(0.7, answerKeyHeader.normY - 0.01));
  }

  headerBoundaryY = Number(Math.max(0.015, Math.min(0.18, headerBoundaryY)).toFixed(4));
  footerBoundaryY = Number(Math.max(headerBoundaryY + 0.5, Math.min(0.985, footerBoundaryY)).toFixed(4));

  // 3) Dynamic Multi-Column Divider Detection
  // Distinguish true multi-column exam sheets (independent QIDs in left & right columns)
  // from single-column side-by-side Question|Solution cards!
  const bodyTokens = tokens.filter(
    (t) =>
      t.normY >= headerBoundaryY &&
      t.normY <= footerBoundaryY &&
      !isHeaderFooterToken(t.text, t.normY)
  );

  const columnDividers: number[] = [];
  const innerStartPx = Math.floor(safeW * Math.max(marginLeft + 0.18, 0.24));
  const innerEndPx = Math.floor(safeW * Math.min(marginRight - 0.18, 0.76));

  // Find prominent vertical gutters (ink <= 0.015) or continuous thin vertical rules across page height
  const candidateDividers: Array<{ xNorm: number; score: number }> = [];
  let runStart = -1;

  for (let x = innerStartPx; x <= innerEndPx; x++) {
    const d = colInkRatio[x] ?? 0;
    if (d <= 0.015) {
      if (runStart === -1) runStart = x;
    } else if (runStart !== -1) {
      const runWidth = x - runStart;
      if (runWidth >= Math.max(8, safeW * 0.012)) {
        const center = (runStart + runWidth / 2) / safeW;
        candidateDividers.push({ xNorm: center, score: runWidth / safeW });
      }
      runStart = -1;
    }
  }
  if (runStart !== -1) {
    const runWidth = innerEndPx - runStart + 1;
    if (runWidth >= Math.max(8, safeW * 0.012)) {
      const center = (runStart + runWidth / 2) / safeW;
      candidateDividers.push({ xNorm: center, score: runWidth / safeW });
    }
  }

  // Also check for thin vertical center divider rule (density >= 0.45 with clean sides)
  for (let x = innerStartPx; x <= innerEndPx; x++) {
    const d = colInkRatio[x] ?? 0;
    if (d >= 0.45) {
      const leftD = colInkRatio[Math.max(0, x - 6)] ?? 0;
      const rightD = colInkRatio[Math.min(safeW - 1, x + 6)] ?? 0;
      if (leftD < 0.12 && rightD < 0.12) {
        candidateDividers.push({ xNorm: x / safeW, score: 0.06 + d * 0.05 });
      }
    }
  }

  // Evaluate candidate center divider around [0.40..0.60] for 2-column layout
  const bestCenterCandidate = candidateDividers
    .filter((c) => c.xNorm >= 0.4 && c.xNorm <= 0.6)
    .sort((a, b) => b.score - a.score)[0];

  if (bestCenterCandidate) {
    const divX = bestCenterCandidate.xNorm;
    const leftTokens = bodyTokens.filter((t) => t.normX + t.normWidth / 2 < divX);
    const rightTokens = bodyTokens.filter((t) => t.normX + t.normWidth / 2 > divX);

    const leftQAnchors = leftTokens.filter((t) => QUESTION_ANCHOR_RE.test(t.text.trim())).length;
    const rightQAnchors = rightTokens.filter((t) => QUESTION_ANCHOR_RE.test(t.text.trim())).length;
    const rightSolutionMarkers = rightTokens.filter((t) =>
      SOLUTION_COLUMN_MARKER_RE.test(t.text.trim())
    ).length;

    // True 2-column question sheet ONLY if BOTH columns have independent Question anchors
    // and the right column is NOT primarily a Solution column for left-side questions!
    const isIndependentTwoColumnSheet =
      leftQAnchors >= 1 &&
      rightQAnchors >= 1 &&
      rightQAnchors >= rightSolutionMarkers;

    if (isIndependentTwoColumnSheet) {
      columnDividers.push(Number(divX.toFixed(4)));
    }
  }

  // Build normalized reading-order column ranges
  const columnRanges: Array<{ xStart: number; xEnd: number }> = [];
  if (columnDividers.length === 0) {
    columnRanges.push({ xStart: marginLeft, xEnd: marginRight });
  } else {
    const sortedDivs = [...columnDividers].sort((a, b) => a - b);
    let cursorX = marginLeft;
    for (const d of sortedDivs) {
      columnRanges.push({
        xStart: Number(cursorX.toFixed(4)),
        xEnd: Number(Math.max(cursorX + 0.1, d - 0.004).toFixed(4)),
      });
      cursorX = Math.min(marginRight - 0.1, d + 0.004);
    }
    columnRanges.push({
      xStart: Number(cursorX.toFixed(4)),
      xEnd: marginRight,
    });
  }

  return {
    aspectRatio,
    headerBoundaryY,
    footerBoundaryY,
    marginLeft,
    marginRight,
    columnCount: columnRanges.length,
    columnDividers,
    columnRanges,
    medianFontSize,
  };
}

/**
 * Phase 3B: Strict Vector/Text Stream Priority Gate.
 * Prioritizes native PDF vector text streams for 100% precision on digital PDFs,
 * and automatically escalates to 3x Ultra DPI rendering + AI Vision OCR ONLY for
 * scanned / non-selectable pages or when explicitly requested.
 */
export function classifyPageExtractionStrategy(params: {
  tokens: PageTextToken[];
  detectionMode: DetectionMode;
  requestedScale: RenderScale;
}): PageExtractionStrategyDecision {
  const contentTokens = params.tokens.filter(
    (t) => !isHeaderFooterToken(t.text, t.normY) && t.text.trim().length > 0
  );
  const selectableCharCount = contentTokens.reduce((sum, t) => sum + t.text.trim().length, 0);
  const questionAnchorCount = contentTokens.filter((t) =>
    QUESTION_ANCHOR_RE.test(t.text.trim())
  ).length;

  if (params.detectionMode === 'vector') {
    return {
      strategy: 'vector-stream',
      selectableCharCount,
      questionAnchorCount,
      recommendedScale: params.requestedScale,
      reason: 'Strict Vector/Text mode selected.',
    };
  }

  if (params.detectionMode === 'ai-vision') {
    return {
      strategy: 'ultra-dpi-ocr',
      selectableCharCount,
      questionAnchorCount,
      recommendedScale: 3,
      reason: 'AI Vision OCR mode forced at 3x Ultra DPI.',
    };
  }

  // Auto (Hybrid): Strictly prefer vector text stream whenever selectable text exists
  if (selectableCharCount >= 45 || questionAnchorCount >= 2) {
    return {
      strategy: 'vector-stream',
      selectableCharCount,
      questionAnchorCount,
      recommendedScale: params.requestedScale,
      reason: `Vector text stream active (${selectableCharCount} chars, ${questionAnchorCount} anchors).`,
    };
  }

  return {
    strategy: 'ultra-dpi-ocr',
    selectableCharCount,
    questionAnchorCount,
    recommendedScale: 3,
    reason: `Scanned/non-selectable page detected (${selectableCharCount} chars < 45) — escalated to 3x Ultra DPI + AI Vision OCR.`,
  };
}

/**
 * Phase 3C: Adaptive Multi-Column & Dynamic-Margin Card Rect Detector.
 * Uses dynamic header/footer/margin bounds and column ranges from `analyzePageLayoutGeometry`
 * so multi-column exam sheets never cut across column boundaries.
 */
export function detectAdaptiveCardRects(params: {
  getRowInkProfileForXRange: (xStartPx: number, xEndPx: number) => Float32Array;
  getHorizontalBoundsForRegion: (
    yStartPx: number,
    yEndPx: number,
    xStartPx: number,
    xEndPx: number
  ) => { leftPx: number; rightPx: number };
  pageWidth: number;
  pageHeight: number;
  tokens: PageTextToken[];
  layout: PageLayoutGeometry;
}): NormalizedRect[] {
  const {
    getRowInkProfileForXRange,
    getHorizontalBoundsForRegion,
    pageWidth,
    pageHeight,
    tokens,
    layout,
  } = params;

  if (pageWidth <= 0 || pageHeight <= 0) return [];

  const topClip = Math.floor(pageHeight * layout.headerBoundaryY);
  const bottomClip = Math.floor(pageHeight * layout.footerBoundaryY);
  const minGapPx = Math.max(7, Math.floor(pageHeight * 0.01));
  const minCardHeightPx = Math.max(42, Math.floor(pageHeight * 0.068));
  const inkThreshold = 0.008;

  const padX = Math.max(4, Math.floor(pageWidth * 0.007));
  const padY = Math.max(4, Math.floor(pageHeight * 0.005));

  const allRects: NormalizedRect[] = [];

  for (const col of layout.columnRanges) {
    const colX0 = Math.max(0, Math.floor(col.xStart * pageWidth));
    const colX1 = Math.min(pageWidth - 1, Math.ceil(col.xEnd * pageWidth));
    const colWidthPx = colX1 - colX0 + 1;
    if (colWidthPx < pageWidth * 0.18) continue;

    const colRowInk = getRowInkProfileForXRange(colX0, colX1);
    const colTokens = tokens.filter((t) => {
      const cx = t.normX + t.normWidth / 2;
      return (
        cx >= col.xStart - 0.005 &&
        cx <= col.xEnd + 0.005 &&
        t.normY >= layout.headerBoundaryY - 0.005 &&
        t.normY <= layout.footerBoundaryY + 0.005 &&
        !isHeaderFooterToken(t.text, t.normY)
      );
    });

    // Horizontal ink bands within this column
    const bands: Array<{ y0: number; y1: number }> = [];
    let inBand = false;
    let bandStart = topClip;
    let gapCount = 0;

    for (let y = topClip; y <= bottomClip; y++) {
      const hasInk = (colRowInk[y] ?? 0) > inkThreshold;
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
          if (bandEnd - bandStart >= 16) {
            bands.push({ y0: bandStart, y1: bandEnd });
          }
          inBand = false;
          gapCount = 0;
        }
      }
    }
    if (inBand && bottomClip - bandStart >= 16) {
      bands.push({ y0: bandStart, y1: bottomClip });
    }

    // Question anchors in this column (prioritizing left-aligned QIDs & font-size shifts)
    const questionAnchorYs = colTokens
      .filter((t) => {
        const clean = t.text.trim();
        if (!QUESTION_ANCHOR_RE.test(clean)) return false;
        const relX = (t.normX - col.xStart) / Math.max(0.05, col.xEnd - col.xStart);
        return relX <= 0.35;
      })
      .map((t) => Math.round(t.normY * pageHeight))
      .filter((y) => y >= topClip && y <= bottomClip)
      .sort((a, b) => a - b);

    const dedupAnchors: number[] = [];
    for (const ay of questionAnchorYs) {
      if (
        dedupAnchors.length === 0 ||
        ay - dedupAnchors[dedupAnchors.length - 1] > pageHeight * 0.045
      ) {
        dedupAnchors.push(ay);
      }
    }

    const cardSizedBands = bands.filter((b) => b.y1 - b.y0 >= minCardHeightPx);
    let finalBands: Array<{ y0: number; y1: number }> = [];

    if (
      cardSizedBands.length >= 2 &&
      (dedupAnchors.length === 0 || cardSizedBands.length >= dedupAnchors.length - 1)
    ) {
      finalBands = cardSizedBands;
    } else if (dedupAnchors.length >= 2) {
      for (let i = 0; i < dedupAnchors.length; i++) {
        const startY = Math.max(topClip, dedupAnchors[i] - Math.floor(pageHeight * 0.014));
        const endY =
          i + 1 < dedupAnchors.length
            ? Math.max(startY + minCardHeightPx, dedupAnchors[i + 1] - Math.floor(pageHeight * 0.012))
            : Math.min(bottomClip, bands.length > 0 ? bands[bands.length - 1].y1 + 6 : bottomClip);
        if (endY - startY >= minCardHeightPx * 0.85) {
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

    for (const band of finalBands) {
      const { leftPx, rightPx } = getHorizontalBoundsForRegion(band.y0, band.y1, colX0, colX1);
      const x0 = Math.max(colX0, leftPx - padX);
      const x1 = Math.min(colX1, rightPx + padX);
      const y0 = Math.max(0, band.y0 - padY);
      const y1 = Math.min(pageHeight, band.y1 + padY);
      const w = x1 - x0;
      const h = y1 - y0;
      const minW = layout.columnCount > 1 ? colWidthPx * 0.45 : pageWidth * 0.25;
      if (w < minW || h < minCardHeightPx * 0.75) continue;

      allRects.push({
        x: Number((x0 / pageWidth).toFixed(4)),
        y: Number((y0 / pageHeight).toFixed(4)),
        width: Number((w / pageWidth).toFixed(4)),
        height: Number((h / pageHeight).toFixed(4)),
      });
    }
  }

  return allRects;
}

/**
 * Extracts a localized Answer Key table from bottom-of-page tokens (e.g. "Answer Key: 1.(A) 2.(C) 3. 42"
 * or "Q001: B  Q002: D") so cards missing inline answers recover them automatically.
 */
export function extractPageAnswerKeyTable(
  tokens: PageTextToken[],
  layout: PageLayoutGeometry
): Map<number, string> {
  const answerMap = new Map<number, string>();
  const keyHeader = tokens.find(
    (t) => t.normY >= 0.65 && /\b(?:answer\s*key|answers?|key)\b/i.test(t.text.trim())
  );
  const startY = keyHeader ? Math.max(0.65, keyHeader.normY - 0.01) : layout.footerBoundaryY;

  const tableTokens = tokens
    .filter((t) => t.normY >= startY && t.normY <= 0.99)
    .sort((a, b) => (Math.abs(a.normY - b.normY) < 0.008 ? a.normX - b.normX : a.normY - b.normY));

  if (tableTokens.length === 0) return answerMap;

  const joined = tableTokens.map((t) => t.text.trim()).join(' ');

  // Match patterns like: Q001: (A), 1.(B), 12 - C, 4) 42.5, Q5 = D
  const pairRegex =
    /(?:^|[\s,;|•])(?:Q\.?\s*0*(\d{1,4})|0*(\d{1,3}))\s*(?:[.):\-–=]+)\s*\(?\s*([A-D]|-?\d+(?:\.\d+)?)\s*\)?(?=$|[\s,;|•])/gi;

  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(joined)) !== null) {
    const qNumRaw = match[1] ?? match[2];
    const ansRaw = match[3];
    const qNum = parseInt(qNumRaw, 10);
    if (Number.isFinite(qNum) && qNum > 0 && qNum <= 9999 && ansRaw) {
      answerMap.set(qNum, ansRaw.toUpperCase());
    }
  }

  return answerMap;
}

function parseQuestionNumberFromId(id: string): number | null {
  const m = id.match(/(\d{1,4})/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function extractAnswerFromSnippet(text: string): string {
  const mcq =
    text.match(
      /(?:Correct\s*Answer|Correct\s*Option|Answer|Ans\.?|Key)\s*[:\-–=]?\s*\(?\s*([A-D])\s*\)?(?=\s|$|[.,;•|])/i
    ) ?? text.match(/\bOption\s*\(?\s*([A-D])\s*\)?\s+is\s+correct\b/i);
  if (mcq) return mcq[1].toUpperCase();

  const num = text.match(/(?:Correct\s*Answer|Answer|Ans\.?|Key)\s*[:\-–=]?\s*(-?\d+(?:\.\d+)?)\b/i);
  return num ? num[1] : '';
}

/**
 * Phase 3D: Heuristic Bounding Box & Metadata Recovery.
 * When a card misses an Answer Key or has an inferred Question ID:
 *  1) Checks localized header strip just above/left of bbox (using font-size shift detection) for QIDs
 *     and gently expands bbox top if a QID header sat just outside the border.
 *  2) Checks adjacent right-side column in the same vertical band for an inline Answer Key.
 *  3) Looks up the question number in the bottom-of-page Answer Key table.
 */
export function applyHeuristicMetadataRecovery<
  T extends Pick<
    CroppedQuestionCard,
    'id' | 'answer' | 'bbox' | 'confidence' | 'flagged' | 'flagReason'
  >,
>(cards: T[], allPageTokens: PageTextToken[], layout: PageLayoutGeometry): HeuristicRecoveryResult<T> {
  const answerKeyTable = extractPageAnswerKeyTable(allPageTokens, layout);
  let recoveredAnswerCount = 0;
  let recoveredIdCount = 0;

  const updatedCards = cards.map((card) => {
    let nextId = card.id;
    let nextAnswer = card.answer;
    let nextBbox = { ...card.bbox };
    let nextConfidence: ConfidenceLevel = card.confidence;
    let nextFlagged = card.flagged;
    let nextFlagReason = card.flagReason;

    const idWasInferred = Boolean(card.flagReason && /question id inferred/i.test(card.flagReason));

    // 1) Recover Question ID from localized strip just above/left of bbox (font-size shift / header token)
    if (idWasInferred || !parseQuestionNumberFromId(nextId)) {
      const aboveTokens = allPageTokens
        .filter((t) => {
          const inVerticalStrip =
            t.normY >= Math.max(0, nextBbox.y - 0.045) &&
            t.normY <= nextBbox.y + 0.025;
          const inHorizontalStrip =
            t.normX >= Math.max(0, nextBbox.x - 0.05) &&
            t.normX <= nextBbox.x + Math.min(0.28, nextBbox.width * 0.45);
          return inVerticalStrip && inHorizontalStrip && QUESTION_ANCHOR_RE.test(t.text.trim());
        })
        .sort((a, b) => b.fontSize - a.fontSize);

      const bestHeader = aboveTokens[0];
      if (bestHeader) {
        const m = bestHeader.text.trim().match(QUESTION_ANCHOR_RE);
        const rawNum = m?.[1] ?? m?.[2] ?? m?.[3];
        if (rawNum) {
          const num = parseInt(rawNum, 10);
          if (Number.isFinite(num) && num > 0 && num <= 9999) {
            nextId = `Q${String(num).padStart(3, '0')}`;
            recoveredIdCount += 1;

            // Expand bbox slightly upward if header token sat just above the cropped border
            if (bestHeader.normY < nextBbox.y) {
              const newY = Math.max(0, Number((bestHeader.normY - 0.005).toFixed(4)));
              const deltaY = nextBbox.y - newY;
              nextBbox = {
                ...nextBbox,
                y: newY,
                height: Number(Math.min(1 - newY, nextBbox.height + deltaY).toFixed(4)),
              };
            }
          }
        }
      }
    }

    // 2) Recover missing Answer Key from adjacent right-side region in the same vertical band
    if (!nextAnswer) {
      const adjacentRightTokens = allPageTokens
        .filter((t) => {
          const inBand =
            t.normY >= nextBbox.y - 0.015 &&
            t.normY <= nextBbox.y + nextBbox.height + 0.015;
          const isRightAdjacent =
            t.normX >= nextBbox.x + nextBbox.width - 0.02 &&
            t.normX <= Math.min(1, nextBbox.x + nextBbox.width + 0.48);
          return inBand && isRightAdjacent;
        })
        .sort((a, b) => (Math.abs(a.normY - b.normY) < 0.008 ? a.normX - b.normX : a.normY - b.normY));

      if (adjacentRightTokens.length > 0) {
        const recovered = extractAnswerFromSnippet(adjacentRightTokens.map((t) => t.text).join(' '));
        if (recovered) {
          nextAnswer = recovered;
          recoveredAnswerCount += 1;
        }
      }
    }

    // 3) Recover missing Answer Key from bottom-of-page Answer Key table
    if (!nextAnswer && answerKeyTable.size > 0) {
      const qNum = parseQuestionNumberFromId(nextId);
      if (qNum !== null && answerKeyTable.has(qNum)) {
        nextAnswer = answerKeyTable.get(qNum)!;
        recoveredAnswerCount += 1;
      }
    }

    // Recompute confidence/flagging cleanly if heuristic recovery filled missing fields
    if (nextAnswer !== card.answer || nextId !== card.id) {
      const reasons = (nextFlagReason ? nextFlagReason.split(' · ') : []).filter((r) => {
        if (nextAnswer && /answer key not detected/i.test(r)) return false;
        if (nextId !== card.id && /question id inferred/i.test(r)) return false;
        return r.trim().length > 0;
      });
      nextFlagReason = reasons.length > 0 ? reasons.join(' · ') : undefined;
      if (nextAnswer && reasons.length === 0) {
        nextConfidence = 'high';
        nextFlagged = false;
      } else if (nextAnswer) {
        nextConfidence = nextConfidence === 'low' ? 'medium' : nextConfidence;
        nextFlagged = false;
      }
    }

    return {
      ...card,
      id: nextId,
      answer: nextAnswer,
      bbox: nextBbox,
      confidence: nextConfidence,
      flagged: nextFlagged,
      flagReason: nextFlagReason,
    };
  });

  return {
    cards: updatedCards,
    recoveredAnswerCount,
    recoveredIdCount,
    answerKeyTableEntries: answerKeyTable.size,
  };
}

/**
 * Phase 3E: Strict 1-to-1 Question ID -> Cropped Image Blob Manifest Validator.
 * Enforces unique Question IDs and non-empty cropped blobs before Firestore metadata sync or ZIP export.
 */
export function validateManifestBlobMapping(
  cards: Pick<
    CroppedQuestionCard,
    'id' | 'questionBlob' | 'solutionBlob' | 'fullCardBlob'
  >[],
  cropMode: CropMode
): ManifestBlobValidationResult {
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const missingBlobIds: string[] = [];
  const errors: string[] = [];

  if (cards.length === 0) {
    return {
      valid: false,
      totalChecked: 0,
      duplicateIds: [],
      missingBlobIds: [],
      errors: ['No cropped question cards available to validate.'],
    };
  }

  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const normalizedId = card.id.trim().toUpperCase();
    if (!normalizedId) {
      errors.push(`Card #${i + 1} is missing a Question ID.`);
      continue;
    }

    if (seenIds.has(normalizedId)) {
      duplicateIds.push(normalizedId);
      errors.push(`Duplicate Question ID detected: ${normalizedId} (strict 1-to-1 mapping violated).`);
    } else {
      seenIds.add(normalizedId);
    }

    const hasQuestion = Boolean(card.questionBlob && card.questionBlob.size > 0);
    const hasSolution = Boolean(card.solutionBlob && card.solutionBlob.size > 0);
    const hasFull = Boolean(card.fullCardBlob && card.fullCardBlob.size > 0);

    let blobOk = false;
    if (cropMode === 'question-only') {
      blobOk = hasQuestion || hasFull;
    } else if (cropMode === 'solution-only') {
      blobOk = hasSolution;
    } else if (cropMode === 'full-card') {
      blobOk = hasFull || hasQuestion;
    } else {
      // 'both'
      blobOk = (hasQuestion || hasFull) && hasSolution;
    }

    if (!blobOk) {
      missingBlobIds.push(normalizedId);
      errors.push(`Question ${normalizedId} is missing its cropped image blob for mode "${cropMode}".`);
    }
  }

  return {
    valid: errors.length === 0,
    totalChecked: cards.length,
    duplicateIds,
    missingBlobIds,
    errors,
  };
}
