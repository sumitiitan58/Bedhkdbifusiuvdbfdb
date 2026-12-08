import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Database,
  Download,
  Loader2,
  Lock,
  Scissors,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { PdfUploader } from '../components/pdf-cropper/PdfUploader';
import { CropPreviewGrid } from '../components/pdf-cropper/CropPreviewGrid';
import { CropAdjustModal } from '../components/pdf-cropper/CropAdjustModal';
import {
  analyzeRenderedPageCanvasWithDiagnostics,
  cropCardVariantsFromCanvas,
  DEFAULT_SPLIT_RATIO,
  parseDocumentHeaderMetadata,
  parsePageRange,
  revokeAllCardUrls,
  revokeCardUrls,
  yieldToMainThread,
} from '../components/pdf-cropper/pdfDetector';
import { classifyPageExtractionStrategy } from '../components/pdf-cropper/adaptiveLayout';
import { extractWithPrepsAiFallback } from '../components/pdf-cropper/aiExtractor';
import {
  buildQuestionsManifest,
  downloadQuestionsZipBundle,
  slugifyChapterForZip,
} from '../components/pdf-cropper/zipExporter';
import { publishBundleToPrepskmBank } from '../components/pdf-cropper/publishService';
import { JEE_2027_PCM_CHAPTERS } from '../data/jee2027PcmSyllabus';
import { makeSafeDocId } from '../services/firestoreService';
import { expandWithDropperMirror } from '../utils/cohortSync';
import { uploadPdfMaterialReliably } from '../utils/serverPdfUpload';
import type {
  BankDestination,
  CropMode,
  CroppedQuestionCard,
  DetectionMode,
  DocumentMetadata,
  ExportImageFormat,
  NormalizedRect,
  OnPublishToBankHandler,
  PageTextToken,
  ProcessingProgress,
  RenderScale,
} from '../components/pdf-cropper/types';
import { useAuth } from '../context/AuthContext';
import { usePlatformData } from '../context/PlatformDataContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const BATCH_SIZE = 5;

export interface PdfCropperPageProps {
  onPublishToBank?: OnPublishToBankHandler;
}

const INITIAL_META: DocumentMetadata = {
  chapter: '',
  subject: 'Physics',
  exam: 'JEE Main 2027',
  classLabel: 'Class 11',
  headerFound: false,
};

async function extractNormalizedTextTokens(
  page: pdfjsLib.PDFPageProxy,
  viewport: pdfjsLib.PageViewport
): Promise<PageTextToken[]> {
  const textContent = await page.getTextContent();
  const tokens: PageTextToken[] = [];

  for (const rawItem of textContent.items) {
    if (!('str' in rawItem)) continue;
    const text = rawItem.str.trim();
    if (!text) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, rawItem.transform);
    const fontSize = Math.hypot(tx[0], tx[1]) || Math.abs(rawItem.height) || 10;
    const xPx = tx[4];
    const yBaselinePx = tx[5];
    const widthPx = Math.max(4, (rawItem.width || 0) * viewport.scale);
    const heightPx = Math.max(6, fontSize);
    const yTopPx = Math.max(0, yBaselinePx - heightPx);

    tokens.push({
      text,
      normX: Math.max(0, Math.min(1, xPx / viewport.width)),
      normY: Math.max(0, Math.min(1, yTopPx / viewport.height)),
      normWidth: Math.max(0.005, Math.min(1, widthPx / viewport.width)),
      normHeight: Math.max(0.005, Math.min(1, heightPx / viewport.height)),
      fontSize: fontSize / viewport.scale,
    });
  }

  return tokens;
}

export default function PdfCropperPage({ onPublishToBank }: PdfCropperPageProps) {
  const { isAdmin, firebaseUser, signInWithGoogle } = useAuth();
  const { allCohorts } = usePlatformData();

  const [file, setFile] = useState<File | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPdfPages, setTotalPdfPages] = useState(0);

  const [renderScale, setRenderScale] = useState<RenderScale>(2);
  const [pageRange, setPageRange] = useState('All');
  const [detectionMode, setDetectionMode] = useState<DetectionMode>('auto');
  const [cropMode, setCropMode] = useState<CropMode>('both');
  const [imageFormat, setImageFormat] = useState<ExportImageFormat>('webp');
  const [globalSplitRatio, setGlobalSplitRatio] = useState<number>(DEFAULT_SPLIT_RATIO);

  const [docMeta, setDocMeta] = useState<DocumentMetadata>(INITIAL_META);
  const [cards, setCards] = useState<CroppedQuestionCard[]>([]);
  const [reCropTarget, setReCropTarget] = useState<CroppedQuestionCard | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isReCroppingAll, setIsReCroppingAll] = useState(false);
  const [isInferringMeta, setIsInferringMeta] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress>({
    phase: 'idle',
    currentPage: 0,
    totalPages: 0,
    detectedCount: 0,
    message: '',
  });

  // Export & Bank Publish state
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [zipProgress, setZipProgress] = useState(0);
  const [showManifestPreview, setShowManifestPreview] = useState(false);

  const [bankDestination, setBankDestination] = useState<BankDestination>('dpp');
  const [bankCohortId, setBankCohortId] = useState('class-11-jee');
  const [bankTitle, setBankTitle] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishProgressText, setPublishProgressText] = useState('');
  const [bannerFeedback, setBannerFeedback] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);

  const cancelRef = useRef(false);
  const cardsRef = useRef<CroppedQuestionCard[]>([]);
  cardsRef.current = cards;

  // Release object URLs & PDF proxy cleanly on unmount
  useEffect(() => {
    return () => {
      revokeAllCardUrls(cardsRef.current);
    };
  }, []);

  const handleSelectFile = useCallback(
    async (picked: File) => {
      cancelRef.current = true;
      revokeAllCardUrls(cardsRef.current);
      setCards([]);
      setFile(picked);
      setBannerFeedback(null);
      setProgress({
        phase: 'loading',
        currentPage: 0,
        totalPages: 0,
        detectedCount: 0,
        message: `Loading ${picked.name}...`,
      });

      try {
        if (pdfDoc) {
          await pdfDoc.cleanup().catch(() => {});
        }
        const buffer = await picked.arrayBuffer();
        const loaded = await pdfjsLib.getDocument({ data: buffer }).promise;
        setPdfDoc(loaded);
        setTotalPdfPages(loaded.numPages);

        // Quick Page 1 header peek so metadata fields populate immediately
        const page1 = await loaded.getPage(1);
        const vp = page1.getViewport({ scale: 1 });
        const tokens = await extractNormalizedTextTokens(page1, vp);
        const detectedMeta = parseDocumentHeaderMetadata(tokens, picked.name);
        setDocMeta(detectedMeta);
        setBankTitle(
          detectedMeta.chapter
            ? `${detectedMeta.chapter} — Question Bank`
            : picked.name.replace(/\.pdf$/i, '')
        );
        setProgress({
          phase: 'idle',
          currentPage: 0,
          totalPages: loaded.numPages,
          detectedCount: 0,
          message: `Loaded ${loaded.numPages} page${loaded.numPages === 1 ? '' : 's'} · Ready to extract.`,
        });
      } catch (err) {
        setPdfDoc(null);
        setTotalPdfPages(0);
        setProgress({
          phase: 'error',
          currentPage: 0,
          totalPages: 0,
          detectedCount: 0,
          message: err instanceof Error ? err.message : 'Could not open PDF file.',
        });
      }
    },
    [pdfDoc]
  );

  const handleStartExtraction = useCallback(async () => {
    if (!pdfDoc || !file || isProcessing) return;

    const targetPages = parsePageRange(pageRange, pdfDoc.numPages);
    if (targetPages.length === 0) return;

    cancelRef.current = false;
    setIsProcessing(true);
    setBannerFeedback(null);
    revokeAllCardUrls(cardsRef.current);
    setCards([]);

    const accumulated: CroppedQuestionCard[] = [];
    let activeMeta = { ...docMeta };
    let vectorPagesCount = 0;
    let aiFallbackUsedPages = 0;
    let multiColumnPagesCount = 0;
    let totalRecoveredFields = 0;
    let aiFallbackError: string | null = null;

    const offscreenCanvas = document.createElement('canvas');

    try {
      // Process in batches of 5 pages with requestAnimationFrame yields for iPad/Safari safety
      for (let batchStart = 0; batchStart < targetPages.length; batchStart += BATCH_SIZE) {
        if (cancelRef.current) break;

        const batch = targetPages.slice(batchStart, batchStart + BATCH_SIZE);

        for (let bIdx = 0; bIdx < batch.length; bIdx++) {
          if (cancelRef.current) break;
          const pageNum = batch[bIdx];
          const overallIndex = batchStart + bIdx + 1;

          setProgress({
            phase: 'rendering',
            currentPage: overallIndex,
            totalPages: targetPages.length,
            detectedCount: accumulated.length,
            message: `Rendering page ${pageNum} (${overallIndex} of ${targetPages.length}) at ${renderScale}x...`,
          });

          const page = await pdfDoc.getPage(pageNum);

          // Phase 3B: Inspect native PDF vector text stream BEFORE rasterizing so scanned pages
          // automatically escalate to 3x Ultra DPI while digital PDFs stay fast & 100% text-accurate!
          const probeViewport = page.getViewport({ scale: 1 });
          const tokens = await extractNormalizedTextTokens(page, probeViewport);
          const strategyDecision = classifyPageExtractionStrategy({
            tokens,
            detectionMode,
            requestedScale: renderScale,
          });
          const effectiveScale = strategyDecision.recommendedScale;

          setProgress({
            phase: 'rendering',
            currentPage: overallIndex,
            totalPages: targetPages.length,
            detectedCount: accumulated.length,
            message: `Rendering page ${pageNum} (${overallIndex} of ${targetPages.length}) at ${effectiveScale}x${
              strategyDecision.strategy === 'ultra-dpi-ocr' ? ' Ultra DPI (OCR)' : ' (Vector Stream)'
            }...`,
          });

          const viewport = page.getViewport({ scale: effectiveScale });
          offscreenCanvas.width = Math.floor(viewport.width);
          offscreenCanvas.height = Math.floor(viewport.height);
          const ctx = offscreenCanvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('2D canvas unavailable.');

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);

          await page.render({ canvasContext: ctx, viewport, canvas: offscreenCanvas }).promise;

          // Update document header metadata on Page 1 if available
          if (pageNum === 1 && tokens.length > 0) {
            const p1Meta = parseDocumentHeaderMetadata(tokens, file.name);
            activeMeta = {
              chapter: activeMeta.chapter || p1Meta.chapter,
              subject: activeMeta.subject || p1Meta.subject,
              exam: activeMeta.exam || p1Meta.exam,
              classLabel: activeMeta.classLabel || p1Meta.classLabel,
              headerFound: p1Meta.headerFound,
            };
            setDocMeta(activeMeta);
          }

          let pageCards: CroppedQuestionCard[] = [];
          const needsAiVision = strategyDecision.strategy === 'ultra-dpi-ocr';

          if (needsAiVision) {
            setProgress({
              phase: 'ai-fallback',
              currentPage: overallIndex,
              totalPages: targetPages.length,
              detectedCount: accumulated.length,
              message: `Running 3x Ultra DPI AI Vision OCR on page ${pageNum}...`,
            });
            try {
              const aiRes = await extractWithPrepsAiFallback({
                canvas: offscreenCanvas,
                pageNumber: pageNum,
                fallbackStartIndex: accumulated.length + 1,
              });
              aiFallbackUsedPages++;

              if (aiRes.chapterName && !activeMeta.headerFound) {
                activeMeta = {
                  ...activeMeta,
                  chapter: aiRes.chapterName,
                  subject: aiRes.subject || activeMeta.subject,
                  exam: aiRes.exam || activeMeta.exam,
                  headerFound: true,
                };
                setDocMeta(activeMeta);
              }

              for (let qIdx = 0; qIdx < aiRes.questions.length; qIdx++) {
                const q = aiRes.questions[qIdx];
                const fallbackY = Math.min(0.8, 0.06 + (qIdx / Math.max(1, aiRes.questions.length)) * 0.86);
                const fallbackH = Math.min(0.88 - fallbackY, 0.86 / Math.max(1, aiRes.questions.length));
                const bbox: NormalizedRect = q.bbox ?? {
                  x: 0.04,
                  y: Number(fallbackY.toFixed(4)),
                  width: 0.92,
                  height: Number(Math.max(0.12, fallbackH).toFixed(4)),
                };
                const blobs = await cropCardVariantsFromCanvas(
                  offscreenCanvas,
                  bbox,
                  globalSplitRatio,
                  cropMode,
                  imageFormat
                );
                pageCards.push({
                  uid: `card-ai-p${pageNum}-${qIdx + 1}-${Date.now()}`,
                  id: q.qId,
                  pageNumber: pageNum,
                  chapter: activeMeta.chapter || 'Untitled Chapter',
                  subject: activeMeta.subject || 'Physics',
                  exam: activeMeta.exam || 'JEE Main 2027',
                  topic: q.topic,
                  difficulty: q.difficulty,
                  answer: q.answer,
                  bbox,
                  splitRatio: globalSplitRatio,
                  detectionSource: 'ai-vision',
                  confidence: q.bbox && q.answer ? 'high' : 'medium',
                  flagged: !q.answer || !q.bbox,
                  flagReason: !q.answer ? 'Answer key missing' : !q.bbox ? 'AI bbox estimated' : undefined,
                  ...blobs,
                });
              }
            } catch (err) {
              aiFallbackError =
                err instanceof Error ? err.message : 'AI Vision unavailable; used local adaptive detector.';
            }
          }

          // Phase 3 Adaptive Layout + Vector/Pixel card border detection (primary in Auto/Vector, or graceful fallback)
          if (pageCards.length === 0) {
            vectorPagesCount += 1;
            const analysis = analyzeRenderedPageCanvasWithDiagnostics(
              offscreenCanvas,
              tokens,
              pageNum,
              activeMeta,
              accumulated.length + 1,
              globalSplitRatio
            );
            if (analysis.layout.columnCount > 1) {
              multiColumnPagesCount += 1;
            }
            totalRecoveredFields += analysis.recoveredAnswerCount + analysis.recoveredIdCount;

            for (const stub of analysis.cards) {
              const blobs = await cropCardVariantsFromCanvas(
                offscreenCanvas,
                stub.bbox,
                stub.splitRatio,
                cropMode,
                imageFormat
              );
              pageCards.push({
                ...stub,
                ...blobs,
              });
            }
          }

          // Clear full-resolution page buffer immediately after cropping all cards on this page
          offscreenCanvas.width = 0;
          offscreenCanvas.height = 0;

          if (pageCards.length > 0) {
            accumulated.push(...pageCards);
            setCards([...accumulated]);
          }

          await yieldToMainThread();
        }
      }

      // Auto-infer Chapter Name via Preps AI text fallback if Page 1 header was missing
      if (
        !cancelRef.current &&
        detectionMode === 'auto' &&
        !activeMeta.headerFound &&
        accumulated.length > 0
      ) {
        const sampleText = accumulated
          .slice(0, 8)
          .map((c) => `${c.id}: ${c.rawText ?? ''}`.trim())
          .join('\n')
          .trim();
        if (sampleText.length >= 40) {
          try {
            setProgress({
              phase: 'ai-fallback',
              currentPage: targetPages.length,
              totalPages: targetPages.length,
              detectedCount: accumulated.length,
              message: 'Inferring Chapter Name & Subject via Preps AI...',
            });
            const inferred = await extractWithPrepsAiFallback({
              sampleText,
              pageNumber: 1,
            });
            if (inferred.chapterName) {
              activeMeta = {
                ...activeMeta,
                chapter: inferred.chapterName,
                subject: inferred.subject || activeMeta.subject,
                exam: inferred.exam || activeMeta.exam,
                headerFound: true,
              };
              setDocMeta(activeMeta);
              setBankTitle(`${activeMeta.chapter} — Question Bank`);
              for (const c of accumulated) {
                c.chapter = activeMeta.chapter;
                c.subject = activeMeta.subject;
                c.exam = activeMeta.exam;
              }
              setCards([...accumulated]);
            }
          } catch {
            // Optional enrichment failed; user can edit Chapter Name inline in Global Bulk Edit
          }
        }
      }

      const summaryParts: string[] = [
        `Completed ${targetPages.length} page${targetPages.length === 1 ? '' : 's'}`,
        `Extracted ${accumulated.length} question cards`,
        `Vector: ${vectorPagesCount}p`,
      ];
      if (aiFallbackUsedPages > 0) summaryParts.push(`3x Ultra DPI OCR: ${aiFallbackUsedPages}p`);
      if (multiColumnPagesCount > 0) summaryParts.push(`Multi-column: ${multiColumnPagesCount}p`);
      if (totalRecoveredFields > 0) summaryParts.push(`Heuristic recovery: ${totalRecoveredFields} fields`);

      setProgress({
        phase: cancelRef.current ? 'idle' : 'done',
        currentPage: targetPages.length,
        totalPages: targetPages.length,
        detectedCount: accumulated.length,
        message: cancelRef.current
          ? `Stopped early with ${accumulated.length} cropped questions.`
          : summaryParts.join(' · '),
      });

      if (aiFallbackError) {
        setBannerFeedback({
          type: 'warn',
          text: `AI Vision note: ${aiFallbackError} Local pixel-border cropping succeeded.`,
        });
      }
    } catch (err) {
      setProgress({
        phase: 'error',
        currentPage: 0,
        totalPages: targetPages.length,
        detectedCount: accumulated.length,
        message: err instanceof Error ? err.message : 'PDF extraction failed.',
      });
    } finally {
      offscreenCanvas.width = 0;
      offscreenCanvas.height = 0;
      setIsProcessing(false);
    }
  }, [
    pdfDoc,
    file,
    isProcessing,
    pageRange,
    docMeta,
    renderScale,
    detectionMode,
    globalSplitRatio,
    cropMode,
    imageFormat,
  ]);

  const handleCancelExtraction = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const handleApplySplitAndModeToAll = useCallback(async () => {
    if (!pdfDoc || cards.length === 0 || isReCroppingAll) return;
    setIsReCroppingAll(true);
    setBannerFeedback(null);

    const byPage = new Map<number, CroppedQuestionCard[]>();
    for (const c of cards) {
      const list = byPage.get(c.pageNumber) ?? [];
      list.push(c);
      byPage.set(c.pageNumber, list);
    }

    const updatedByUid = new Map<string, CroppedQuestionCard>();
    const offscreen = document.createElement('canvas');

    try {
      const pageNums = Array.from(byPage.keys()).sort((a, b) => a - b);
      for (const pageNum of pageNums) {
        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: renderScale });
        offscreen.width = Math.floor(viewport.width);
        offscreen.height = Math.floor(viewport.height);
        const ctx = offscreen.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
        await page.render({ canvasContext: ctx, viewport, canvas: offscreen }).promise;

        const pageCards = byPage.get(pageNum) ?? [];
        for (const c of pageCards) {
          const blobs = await cropCardVariantsFromCanvas(
            offscreen,
            c.bbox,
            globalSplitRatio,
            cropMode,
            imageFormat
          );
          revokeCardUrls(c);
          updatedByUid.set(c.uid, {
            ...c,
            splitRatio: globalSplitRatio,
            questionBlob: blobs.questionBlob,
            questionUrl: blobs.questionUrl,
            solutionBlob: blobs.solutionBlob,
            solutionUrl: blobs.solutionUrl,
            fullCardBlob: blobs.fullCardBlob,
            fullCardUrl: blobs.fullCardUrl,
          });
        }

        offscreen.width = 0;
        offscreen.height = 0;
        await yieldToMainThread();
      }

      setCards((prev) => prev.map((c) => updatedByUid.get(c.uid) ?? c));
      setBannerFeedback({
        type: 'ok',
        text: `Re-cropped all ${cards.length} cards (${cropMode}, split ${Math.round(globalSplitRatio * 100)}%).`,
      });
    } catch (err) {
      setBannerFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed while re-cropping cards.',
      });
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
      setIsReCroppingAll(false);
    }
  }, [pdfDoc, cards, isReCroppingAll, renderScale, globalSplitRatio, cropMode, imageFormat]);

  const handleBulkUpdateMeta = useCallback(
    (patch: { chapter: string; subject: string; exam: string }) => {
      setDocMeta((prev) => ({ ...prev, ...patch, headerFound: true }));
      setBankTitle(`${patch.chapter} — Question Bank`);
      setCards((prev) =>
        prev.map((c) => ({
          ...c,
          chapter: patch.chapter,
          subject: patch.subject,
          exam: patch.exam,
        }))
      );
    },
    []
  );

  const handleInferMetadataWithAi = useCallback(async () => {
    if (cards.length === 0 || isInferringMeta) return;
    setIsInferringMeta(true);
    setBannerFeedback(null);
    try {
      const sampleText = cards
        .slice(0, 10)
        .map((c) => `${c.id} (${c.topic}): ${c.rawText ?? ''}`.trim())
        .join('\n');
      const inferred = await extractWithPrepsAiFallback({
        sampleText: sampleText || `Filename: ${file?.name ?? 'Question Bank'}`,
        pageNumber: 1,
      });
      const nextMeta = {
        chapter: inferred.chapterName || docMeta.chapter || 'Untitled Chapter',
        subject: inferred.subject || docMeta.subject || 'Physics',
        exam: inferred.exam || docMeta.exam || 'JEE Main 2027',
      };
      handleBulkUpdateMeta(nextMeta);
      setBannerFeedback({
        type: 'ok',
        text: `Preps AI inferred metadata: ${nextMeta.chapter} · ${nextMeta.subject} · ${nextMeta.exam}`,
      });
    } catch (err) {
      setBannerFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Could not infer metadata via Preps AI.',
      });
    } finally {
      setIsInferringMeta(false);
    }
  }, [cards, isInferringMeta, file, docMeta, handleBulkUpdateMeta]);

  const handleUpdateCard = useCallback((uid: string, patch: Partial<CroppedQuestionCard>) => {
    setCards((prev) => prev.map((c) => (c.uid === uid ? { ...c, ...patch } : c)));
  }, []);

  const handleDeleteCard = useCallback((uid: string) => {
    setCards((prev) => {
      const target = prev.find((c) => c.uid === uid);
      if (target) revokeCardUrls(target);
      return prev.filter((c) => c.uid !== uid);
    });
  }, []);

  const handleSaveManualReCrop = useCallback(
    async (params: {
      uid: string;
      bbox: NormalizedRect;
      splitRatio: number;
      pageCanvas: HTMLCanvasElement;
    }) => {
      const blobs = await cropCardVariantsFromCanvas(
        params.pageCanvas,
        params.bbox,
        params.splitRatio,
        cropMode,
        imageFormat
      );
      setCards((prev) =>
        prev.map((c) => {
          if (c.uid !== params.uid) return c;
          revokeCardUrls(c);
          return {
            ...c,
            bbox: params.bbox,
            splitRatio: params.splitRatio,
            detectionSource: 'manual',
            confidence: 'high',
            flagged: !c.answer,
            flagReason: !c.answer ? 'Answer key missing' : undefined,
            questionBlob: blobs.questionBlob,
            questionUrl: blobs.questionUrl,
            solutionBlob: blobs.solutionBlob,
            solutionUrl: blobs.solutionUrl,
            fullCardBlob: blobs.fullCardBlob,
            fullCardUrl: blobs.fullCardUrl,
          };
        })
      );
    },
    [cropMode, imageFormat]
  );

  const manifestPreview = useMemo(
    () => buildQuestionsManifest(docMeta, cards, cropMode, imageFormat),
    [docMeta, cards, cropMode, imageFormat]
  );

  const handleDownloadZip = useCallback(async () => {
    if (cards.length === 0 || isExportingZip) return;
    setIsExportingZip(true);
    setZipProgress(0);
    setBannerFeedback(null);
    try {
      const res = await downloadQuestionsZipBundle({
        meta: docMeta,
        cards,
        cropMode,
        format: imageFormat,
        onProgress: setZipProgress,
      });
      setBannerFeedback({
        type: 'ok',
        text: `Downloaded ${res.fileName} (${res.manifest.totalQuestions} questions + questions.json).`,
      });
    } catch (err) {
      setBannerFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ZIP export failed.',
      });
    } finally {
      setIsExportingZip(false);
    }
  }, [cards, isExportingZip, docMeta, cropMode, imageFormat]);

  const handlePublishToBank = useCallback(async () => {
    if (cards.length === 0 || isPublishing) return;
    if (!isAdmin && !onPublishToBank) {
      setBannerFeedback({
        type: 'warn',
        text: 'Admin sign-in is required to push directly to Prepskm Question Bank. You can still download the ZIP bundle locally.',
      });
      return;
    }

    setIsPublishing(true);
    setPublishProgressText('Preparing question bank bundle...');
    setBannerFeedback(null);

    const bundle = {
      manifest: manifestPreview,
      cropMode,
      imageFormat,
      cards,
      destination: bankDestination,
      cohortId: bankCohortId,
      title: bankTitle.trim() || `${docMeta.chapter || 'Chapter'} — Question Bank`,
    };

    try {
      const result = onPublishToBank
        ? await onPublishToBank(bundle)
        : await publishBundleToPrepskmBank(bundle, (done, total) => {
            setPublishProgressText(`Syncing cropped questions live (${done}/${total})...`);
          });

      let pdfSyncNote = '';
      if (result.ok && file && isAdmin) {
        try {
          setPublishProgressText('Saving source PDF to Chapter & My PDFs...');
          const subLower = (docMeta.subject || 'Physics').toLowerCase();
          const subjectId = subLower.includes('chem')
            ? 'subj-chemistry'
            : subLower.includes('math')
              ? 'subj-mathematics'
              : subLower.includes('bio')
                ? 'subj-biology'
                : 'subj-physics';
          const normChap = (docMeta.chapter || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
          const matchedChapter =
            JEE_2027_PCM_CHAPTERS.find(
              (c) =>
                c.subjectId === subjectId &&
                normChap &&
                (c.name.toLowerCase().includes(normChap) ||
                  normChap.includes(c.name.toLowerCase()))
            ) ?? JEE_2027_PCM_CHAPTERS.find((c) => c.subjectId === subjectId);

          const matId = makeSafeDocId(`crop-pdf-${bundle.title || file.name}`);
          await uploadPdfMaterialReliably({
            file,
            material: {
              id: matId,
              title: bundle.title.trim() || file.name.replace(/\.pdf$/i, ''),
              subjectId,
              chapterId: matchedChapter?.id ?? 'ch-phy-electrostatics',
              sectionName: bankDestination === 'dpp' ? 'DPPs' : 'Previous Year Questions (PYQs)',
              resourceType: bankDestination === 'dpp' ? 'DPPs' : 'Previous Year Questions (PYQs)',
              mediaType: 'pdf',
              cohorts: expandWithDropperMirror([bankCohortId]).cohorts,
              fileName: file.name,
              description: `Source PDF with ${cards.length} cropped questions`,
              uploadedBy: firebaseUser?.email || 'admin',
            },
          });
          pdfSyncNote = ' Source PDF also listed in Chapter & Admin → My PDFs!';
        } catch (pdfErr) {
          console.warn('[PdfCropper] Source PDF listing skipped:', pdfErr);
        }
      }

      setBannerFeedback({
        type: result.ok ? 'ok' : 'err',
        text: `${result.message}${pdfSyncNote}`,
      });
    } catch (err) {
      setBannerFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Publishing to Prepskm Question Bank failed.',
      });
    } finally {
      setIsPublishing(false);
      setPublishProgressText('');
    }
  }, [
    cards,
    isPublishing,
    isAdmin,
    onPublishToBank,
    manifestPreview,
    cropMode,
    imageFormat,
    bankDestination,
    bankCohortId,
    bankTitle,
    docMeta.chapter,
    docMeta.subject,
    file,
    firebaseUser?.email,
  ]);

  const zipFilenamePreview = `${slugifyChapterForZip(docMeta.chapter || 'Chapter')}_Questions_Bundle.zip`;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 selection:bg-indigo-500/30">
      <SeoHead
        title="AI PDF Question Cropper & Chapter Extractor | Prepskm Tools"
        description="High-DPI client-side PDF question cropper with hybrid vector/AI Vision detection, iPad touch re-cropping, ZIP export, and direct Prepskm Question Bank publishing."
        canonicalPath="/tools/pdf-cropper"
        noIndex
      />

      {/* Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0f1115]/95 backdrop-blur border-b border-zinc-800">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/admin"
              className="min-h-[40px] px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Admin
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <Scissors className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="text-sm sm:text-base font-semibold text-white truncate">
                AI PDF Question Cropper &amp; Chapter Extractor
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium px-2.5 py-1.5">
                <ShieldCheck className="w-4 h-4" />
                Admin Verified
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="min-h-[40px] px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                Admin Sign-In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Intro Strip */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Extract, Split &amp; Export Question Banks
            </h1>
            <p className="text-sm text-zinc-400 max-w-2xl">
              Process 1 to 150+ page JEE/NEET PDFs locally in memory-safe batches with automatic border detection, vertical Question/Solution splitting, Preps AI Vision fallback, and one-click ZIP or Question Bank export.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 font-mono tabular-nums">
            <span>Pages: <strong className="text-white">{totalPdfPages}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Cropped: <strong className="text-emerald-400">{cards.length}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Flagged: <strong className="text-amber-400">{cards.filter((c) => c.flagged).length}</strong></span>
          </div>
        </div>

        {/* Feedback Alert */}
        {bannerFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              bannerFeedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : bannerFeedback.type === 'warn'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerFeedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 shrink-0" />
              )}
              <span>{bannerFeedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerFeedback(null)}
              className="text-xs underline opacity-80 hover:opacity-100 whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Step 1 & 2: Upload + Detection */}
        <PdfUploader
          file={file}
          totalPdfPages={totalPdfPages}
          renderScale={renderScale}
          pageRange={pageRange}
          detectionMode={detectionMode}
          cropMode={cropMode}
          imageFormat={imageFormat}
          progress={progress}
          isProcessing={isProcessing}
          onSelectFile={handleSelectFile}
          onChangeRenderScale={setRenderScale}
          onChangePageRange={setPageRange}
          onChangeDetectionMode={setDetectionMode}
          onChangeCropMode={setCropMode}
          onChangeImageFormat={setImageFormat}
          onStartExtraction={handleStartExtraction}
          onCancelExtraction={handleCancelExtraction}
        />

        {/* Step 3: Crop Mode + Live Preview Grid */}
        <CropPreviewGrid
          cards={cards}
          docMeta={docMeta}
          cropMode={cropMode}
          globalSplitRatio={globalSplitRatio}
          isReCroppingAll={isReCroppingAll}
          isInferringMeta={isInferringMeta}
          onChangeCropMode={setCropMode}
          onChangeGlobalSplitRatio={setGlobalSplitRatio}
          onApplySplitAndModeToAll={handleApplySplitAndModeToAll}
          onBulkUpdateMeta={handleBulkUpdateMeta}
          onInferMetadataWithAi={handleInferMetadataWithAi}
          onUpdateCard={handleUpdateCard}
          onDeleteCard={handleDeleteCard}
          onOpenReCrop={setReCropTarget}
        />

        {/* Step 4: Export & Prepskm Question Bank Integration */}
        <section
          aria-label="Step 4: Export and Prepskm Integration"
          className="bg-[#18181b] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-zinc-400">
                Step 4 · ZIP Bundle Export &amp; Prepskm Question Bank Sync
              </p>
              <h2 className="text-lg font-semibold text-white mt-0.5">
                Export Cropped Dataset
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowManifestPreview((v) => !v)}
              className="min-h-[40px] px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Code2 className="w-4 h-4 text-indigo-400" />
              {showManifestPreview ? 'Hide questions.json' : 'Inspect questions.json'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Export 1: Download ZIP Bundle */}
            <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-white">
                  1. Download ZIP Bundle
                </h3>
                <p className="text-xs text-zinc-400">
                  Packages <code className="text-zinc-200 font-mono">/images/</code> ({imageFormat.toUpperCase()}) + root{' '}
                  <code className="text-zinc-200 font-mono">questions.json</code> manifest ready for CDN or offline backup.
                </p>
                <p className="text-xs font-mono text-zinc-500 truncate pt-1">
                  {zipFilenamePreview}
                </p>
              </div>

              <button
                type="button"
                disabled={cards.length === 0 || isExportingZip}
                onClick={handleDownloadZip}
                data-testid="download-zip-btn"
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {isExportingZip ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Packaging ZIP ({zipProgress}%)...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download ZIP Bundle ({cards.length} Qs)
                  </>
                )}
              </button>
            </div>

            {/* Export 2: Push to Prepskm Question Bank */}
            <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    2. Push to Prepskm Question Bank
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Saves cropped images &amp; metadata directly to Firestore <code className="font-mono text-zinc-200">/dpp</code> or <code className="font-mono text-zinc-200">/cbt-mocks</code>.
                  </p>
                </div>
                {!isAdmin && (
                  <span className="text-[11px] font-medium text-amber-400 whitespace-nowrap">
                    Admin Auth Required
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  aria-label="Target Prepskm Collection"
                  value={bankDestination}
                  onChange={(e) => setBankDestination(e.target.value as BankDestination)}
                  className="min-h-[42px] rounded-lg bg-[#18181b] border border-zinc-800 px-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="dpp">Chapter DPP (/dpp)</option>
                  <option value="cbt-mock">CBT Mock (/cbt-mocks)</option>
                </select>

                <select
                  aria-label="Target Cohort"
                  value={bankCohortId}
                  onChange={(e) => setBankCohortId(e.target.value)}
                  className="min-h-[42px] rounded-lg bg-[#18181b] border border-zinc-800 px-2.5 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  {allCohorts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  aria-label="Published Set Title"
                  value={bankTitle}
                  onChange={(e) => setBankTitle(e.target.value)}
                  placeholder="Set title..."
                  className="min-h-[42px] rounded-lg bg-[#18181b] border border-zinc-800 px-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-zinc-400">
                  {publishProgressText ||
                    (firebaseUser
                      ? `Signed in as ${firebaseUser.email}`
                      : 'Sign in with an authorized Admin Gmail to publish.')}
                </span>

                <button
                  type="button"
                  disabled={cards.length === 0 || isPublishing}
                  onClick={handlePublishToBank}
                  data-testid="publish-bank-btn"
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  {isPublishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Publishing...
                    </>
                  ) : (
                    <>
                      <Database className="w-4 h-4" />
                      Push to Question Bank
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {showManifestPreview && (
            <pre className="rounded-lg bg-[#09090b] border border-zinc-800 p-4 text-xs font-mono text-zinc-300 overflow-x-auto max-h-80">
              {JSON.stringify(manifestPreview, null, 2)}
            </pre>
          )}
        </section>
      </main>

      {/* Lightweight Re-crop Modal */}
      {reCropTarget && pdfDoc && (
        <CropAdjustModal
          card={reCropTarget}
          pdfDoc={pdfDoc}
          renderScale={renderScale}
          cropMode={cropMode}
          onClose={() => setReCropTarget(null)}
          onSaveCrop={handleSaveManualReCrop}
        />
      )}
    </div>
  );
}
