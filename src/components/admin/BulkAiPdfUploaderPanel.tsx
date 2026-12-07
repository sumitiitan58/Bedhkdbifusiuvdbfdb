import { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileArchive,
  FileText,
  FileUp,
  GitMerge,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
  Zap,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import { useAuth } from '../../context/AuthContext';
import {
  makeSafeDocId,
  saveLargeMaterialWithPdfChunks,
  saveMaterial,
  saveMaterialsBatch,
  uploadPlatformFile,
} from '../../services/firestoreService';
import { requestBulkPdfClassification } from '../../services/geminiClient';
import {
  classifyPdfLocally,
  resolveCohortsForBulkTarget,
  type BulkClassLevel,
  type BulkExamTarget,
  type BulkResourceCategory,
  type ClassifiedPdfPlan,
} from '../../utils/bulkPdfClassifier';
import { isAuthorizedAdminEmail } from '../../utils/cohortSync';
import { generateCleanSlug, stripChapterNumberPrefix } from '../../utils/seoHelpers';
import { playClick, playSuccess } from '../../utils/soundEffects';
import type { ChapterRecord, SubjectRecord } from '../../types';

interface BulkAiPdfUploaderPanelProps {
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
}

type QueueFilter = 'all' | 'jee' | 'neet' | 'review' | 'published' | 'error';

const RESOURCE_CATEGORIES: BulkResourceCategory[] = [
  'Formula Sheets',
  'Short Notes',
  'Mind Maps',
  'Chapter PYQs',
  'Chapter DPPs',
];

const EXAM_TARGETS: BulkExamTarget[] = ['JEE', 'NEET', 'JEE+NEET', 'CBSE', 'BSEB', 'UNKNOWN'];
const CLASS_LEVELS: BulkClassLevel[] = ['Auto', '11', '12', 'Dropper'];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BulkAiPdfUploaderPanel({
  subjects,
  chapters,
}: BulkAiPdfUploaderPanelProps) {
  const { firebaseUser, isAdmin } = useAuth();
  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  const [plans, setPlans] = useState<ClassifiedPdfPlan[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [autoUploadImmediate, setAutoUploadImmediate] = useState(true);
  const [extractingBundle, setExtractingBundle] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [aiStatusNote, setAiStatusNote] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<{
    done: number;
    total: number;
    startedAt: number;
  }>({
    done: 0,
    total: 0,
    startedAt: 0,
  });
  const [visibleRowLimit, setVisibleRowLimit] = useState(60);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bulkExamOverride, setBulkExamOverride] = useState<BulkExamTarget | ''>('');
  const [bulkCategoryOverride, setBulkCategoryOverride] = useState<BulkResourceCategory | ''>('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const chapterMap = useMemo(() => {
    const map = new Map<string, ChapterRecord>();
    for (const ch of chapters) map.set(ch.id, ch);
    return map;
  }, [chapters]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectRecord>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const chaptersBySubject = useMemo(() => {
    const map = new Map<string, ChapterRecord[]>();
    for (const ch of chapters) {
      if (ch.id.includes('-master')) continue;
      const list = map.get(ch.subjectId) ?? [];
      list.push(ch);
      map.set(ch.subjectId, list);
    }
    return map;
  }, [chapters]);

  const stats = useMemo(() => {
    let ready = 0;
    let review = 0;
    let published = 0;
    let failed = 0;
    let selectedPublishable = 0;

    for (const p of plans) {
      if (p.status === 'published') published += 1;
      else if (p.status === 'error') failed += 1;
      else if (p.confidence === 'review') review += 1;
      else ready += 1;

      if (p.selected && (p.status === 'ready' || p.status === 'error')) {
        selectedPublishable += 1;
      }
    }

    return {
      total: plans.length,
      ready,
      review,
      published,
      failed,
      selectedPublishable,
    };
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      if (filter === 'jee' && p.examTarget !== 'JEE' && p.examTarget !== 'JEE+NEET') return false;
      if (filter === 'neet' && p.examTarget !== 'NEET' && p.examTarget !== 'JEE+NEET') return false;
      if (filter === 'review' && !(p.confidence === 'review' && p.status !== 'published')) return false;
      if (filter === 'published' && p.status !== 'published') return false;
      if (filter === 'error' && p.status !== 'error') return false;

      if (q) {
        const chName = chapterMap.get(p.chapterId)?.name?.toLowerCase() ?? '';
        const subjName = subjectMap.get(p.subjectId)?.name?.toLowerCase() ?? '';
        const haystack = `${p.fileName} ${p.cleanTitle} ${p.examTarget} ${p.resourceType} ${chName} ${subjName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [plans, filter, searchQuery, chapterMap, subjectMap]);

  const runGeminiClassification = async (targetPlans: ClassifiedPdfPlan[]) => {
    if (targetPlans.length === 0) return;
    setAiRunning(true);
    setAiStatusNote(`Gemini AI analyzing ${targetPlans.length} PDF filename${targetPlans.length > 1 ? 's' : ''}...`);

    try {
      const compactSubjects = subjects.map((s) => ({ id: s.id, name: s.name }));
      const compactChapters = chapters
        .filter((c) => !c.id.includes('-master'))
        .map((c) => ({
          id: c.id,
          name: stripChapterNumberPrefix(c.name),
          subjectId: c.subjectId,
          cohorts: c.cohorts,
        }));

      const result = await requestBulkPdfClassification({
        fileNames: targetPlans.map((p) => p.fileName),
        subjects: compactSubjects,
        chapters: compactChapters,
      });

      if (!result.items || result.items.length === 0) {
        setAiStatusNote('Instant filename classifier applied (AI returned no refinements).');
        return;
      }

      const aiByFile = new Map(result.items.map((item) => [item.fileName, item]));
      const targetIds = new Set(targetPlans.map((p) => p.id));
      let aiRefinedCount = 0;

      setPlans((prev) =>
        prev.map((plan) => {
          if (!targetIds.has(plan.id) || plan.status === 'published') return plan;
          const ai = aiByFile.get(plan.fileName);
          if (!ai) return plan;

          const validSubject = subjectMap.has(ai.subjectId) ? ai.subjectId : plan.subjectId;
          const aiChapter = chapterMap.get(ai.chapterId);
          const validChapterId =
            aiChapter && aiChapter.subjectId === validSubject ? aiChapter.id : plan.chapterId;
          const resolvedChapter = chapterMap.get(validChapterId);

          const examTarget: BulkExamTarget = EXAM_TARGETS.includes(ai.examTarget)
            ? ai.examTarget
            : plan.examTarget;
          const classLevel: BulkClassLevel = CLASS_LEVELS.includes(ai.classLevel)
            ? ai.classLevel
            : plan.classLevel;
          const resourceType: BulkResourceCategory = RESOURCE_CATEGORIES.includes(ai.resourceType)
            ? ai.resourceType
            : plan.resourceType;

          const { cohorts, mirroredLabels } = resolveCohortsForBulkTarget({
            examTarget,
            classLevel,
            chapter: resolvedChapter,
          });

          const finalConfidence =
            !validChapterId || examTarget === 'UNKNOWN' ? 'review' : ai.confidence;

          aiRefinedCount += 1;
          return {
            ...plan,
            cleanTitle: ai.cleanTitle?.trim() || plan.cleanTitle,
            examTarget,
            classLevel,
            subjectId: validSubject,
            chapterId: validChapterId,
            resourceType,
            cohorts,
            mirroredLabels,
            confidence: finalConfidence,
            reason: ai.reason || plan.reason,
            classifiedBy: 'ai',
            selected: finalConfidence !== 'review',
          };
        })
      );

      setAiStatusNote(
        `Gemini AI classified ${aiRefinedCount} PDF${aiRefinedCount > 1 ? 's' : ''} · Ambiguous files flagged for review.`
      );
    } catch {
      setAiStatusNote('Smart filename classifier applied automatically (Gemini AI offline — you can edit any row inline).');
    } finally {
      setAiRunning(false);
    }
  };

  const readSmallFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(reader.error ?? new Error('Could not read PDF'));
      reader.readAsDataURL(file);
    });

  const publishBatch = async (queue: ClassifiedPdfPlan[], autoTriggered = false) => {
    if (!authorized) {
      setBanner({
        type: 'err',
        text: 'Unauthorized account. Only authorized Admin Gmail accounts can publish PDFs.',
      });
      return;
    }

    if (queue.length === 0) {
      if (!autoTriggered) {
        setBanner({
          type: 'info',
          text: 'Select at least one ready PDF row to publish.',
        });
      }
      return;
    }

    const invalid = queue.find((p) => !p.subjectId || !p.chapterId || !p.cleanTitle.trim());
    if (invalid) {
      setBanner({
        type: 'err',
        text: `"${invalid.fileName}" is missing a chapter or title. Please assign a chapter before publishing.`,
      });
      return;
    }

    const startedAt = Date.now();
    setPublishing(true);
    setPublishProgress({ done: 0, total: queue.length, startedAt });

    let succeeded = 0;
    let failed = 0;
    let doneCount = 0;

    // Buffer row status updates and flush to React every 150ms so 500 PDFs NEVER freeze the UI!
    const pendingStatusUpdates = new Map<
      string,
      { status: ClassifiedPdfPlan['status']; selected?: boolean; errorMessage?: string }
    >();
    const flushTimer = window.setInterval(() => {
      if (pendingStatusUpdates.size > 0) {
        const snapshot = new Map(pendingStatusUpdates);
        pendingStatusUpdates.clear();
        setPlans((prev) =>
          prev.map((p) => {
            const patch = snapshot.get(p.id);
            if (!patch) return p;
            return {
              ...p,
              status: patch.status,
              ...(patch.selected !== undefined ? { selected: patch.selected } : {}),
              errorMessage: patch.errorMessage,
            };
          })
        );
      }
      setPublishProgress({ done: doneCount, total: queue.length, startedAt });
    }, 150);

    const markRow = (
      id: string,
      status: ClassifiedPdfPlan['status'],
      opts?: { selected?: boolean; errorMessage?: string }
    ) => {
      pendingStatusUpdates.set(id, {
        status,
        selected: opts?.selected,
        errorMessage: opts?.errorMessage,
      });
    };

    const buildBaseMeta = (plan: ClassifiedPdfPlan, materialId: string) => {
      const chapterObj = chapterMap.get(plan.chapterId);
      const subjectObj = subjectMap.get(plan.subjectId);
      const cleanChapName = chapterObj ? stripChapterNumberPrefix(chapterObj.name) : 'Chapter';
      const cleanTitle = plan.cleanTitle.trim().slice(0, 195);
      const cleanSlug = generateCleanSlug(cleanTitle, 'material');
      const seoDescription = `Download ${cleanTitle} (${plan.resourceType}) for ${cleanChapName} (${subjectObj?.name ?? 'Exam Prep'}) on Prepskm.`.slice(
        0,
        300
      );

      return {
        id: materialId,
        title: cleanTitle,
        slug: cleanSlug,
        seoSlug: cleanSlug,
        seoDescription,
        isPublished: true,
        subjectId: plan.subjectId,
        chapterId: plan.chapterId,
        sectionName: plan.resourceType,
        resourceType: plan.resourceType,
        mediaType: 'pdf' as const,
        cohorts: plan.cohorts,
        fileName: plan.fileName,
        fileSizeBytes: plan.file.size,
        mimeType: plan.file.type || 'application/pdf',
        uploadedBy: firebaseUser?.uid,
      };
    };

    const MAX_INLINE_BYTES = 460 * 1024;
    const smallPlans = queue.filter((p) => p.file.size <= MAX_INLINE_BYTES);
    const largePlans = queue.filter((p) => p.file.size > MAX_INLINE_BYTES);

    // ------------------------------------------------------------------
    // LANE A: TURBO BATCHED COMMITS FOR SMALL PDFs (<= 460 KB)
    // Encodes 24 files in parallel, packs <= 10 docs / <= 4.2 MB per writeBatch,
    // commits 8 batches concurrently (~80 PDFs in flight -> 500 PDFs in ~15-30s!)
    // ------------------------------------------------------------------
    const runSmallLane = async () => {
      if (smallPlans.length === 0) return;

      type PreparedSmall = {
        plan: ClassifiedPdfPlan;
        payload: ReturnType<typeof buildBaseMeta> & { fileUrl: string };
        estimatedBytes: number;
      };

      // Pack plans into batches of up to 10 docs & <= 3.1 MB raw (~4.2 MB base64)
      const packs: ClassifiedPdfPlan[][] = [];
      let currentPack: ClassifiedPdfPlan[] = [];
      let currentBytes = 0;

      for (const plan of smallPlans) {
        if (
          currentPack.length >= 10 ||
          (currentPack.length > 0 && currentBytes + plan.file.size > 3.1 * 1024 * 1024)
        ) {
          packs.push(currentPack);
          currentPack = [];
          currentBytes = 0;
        }
        currentPack.push(plan);
        currentBytes += plan.file.size;
      }
      if (currentPack.length > 0) packs.push(currentPack);

      let packCursor = 0;
      const PACK_WORKERS = Math.min(8, packs.length);

      const processPack = async (pack: ClassifiedPdfPlan[]) => {
        for (const p of pack) markRow(p.id, 'uploading');

        const prepared: PreparedSmall[] = [];
        await Promise.all(
          pack.map(async (plan) => {
            try {
              const dataUrl = await readSmallFileAsDataUrl(plan.file);
              const materialId = makeSafeDocId('mat');
              prepared.push({
                plan,
                payload: { ...buildBaseMeta(plan, materialId), fileUrl: dataUrl },
                estimatedBytes: dataUrl.length,
              });
            } catch (err) {
              failed += 1;
              doneCount += 1;
              markRow(plan.id, 'error', {
                errorMessage: err instanceof Error ? err.message : 'Read failed',
              });
            }
          })
        );

        if (prepared.length === 0) return;

        try {
          await saveMaterialsBatch(prepared.map((item) => item.payload));
          for (const item of prepared) {
            succeeded += 1;
            doneCount += 1;
            markRow(item.plan.id, 'published', { selected: false });
          }
        } catch {
          // If a batch fails, fall back per-doc so 1 bad row never breaks the rest of the pack
          await Promise.all(
            prepared.map(async (item) => {
              try {
                await saveMaterial(item.payload, false);
                succeeded += 1;
                markRow(item.plan.id, 'published', { selected: false });
              } catch (singleErr) {
                failed += 1;
                markRow(item.plan.id, 'error', {
                  errorMessage: singleErr instanceof Error ? singleErr.message : 'Upload failed',
                });
              } finally {
                doneCount += 1;
              }
            })
          );
        }
      };

      await Promise.all(
        Array.from({ length: PACK_WORKERS }, async () => {
          while (packCursor < packs.length) {
            const pack = packs[packCursor];
            packCursor += 1;
            if (pack) await processPack(pack);
          }
        })
      );
    };

    // ------------------------------------------------------------------
    // LANE B: PARALLEL ATOMIC CHUNK + METADATA COMMITS FOR LARGE PDFs (> 460 KB)
    // 12 files concurrently, zero Firebase Storage stall, chunks + doc committed together
    // ------------------------------------------------------------------
    const runLargeLane = async () => {
      if (largePlans.length === 0) return;

      let largeCursor = 0;
      const LARGE_WORKERS = Math.min(12, largePlans.length);

      const processLargeOne = async (plan: ClassifiedPdfPlan) => {
        markRow(plan.id, 'uploading');
        try {
          const materialId = makeSafeDocId('mat');
          const meta = buildBaseMeta(plan, materialId);
          await saveLargeMaterialWithPdfChunks(meta, plan.file);
          succeeded += 1;
          markRow(plan.id, 'published', { selected: false });
        } catch (err) {
          // Fallback once via uploadPlatformFile + saveMaterial in case of unexpected edge case
          try {
            const materialId = makeSafeDocId('mat');
            const uploaded = await uploadPlatformFile({
              folder: 'materials',
              file: plan.file,
              kind: 'document',
              materialId,
            });
            await saveMaterial(
              {
                ...buildBaseMeta(plan, materialId),
                fileUrl: uploaded.downloadUrl,
                storagePath: uploaded.storagePath || undefined,
              },
              false
            );
            succeeded += 1;
            markRow(plan.id, 'published', { selected: false });
          } catch (fallbackErr) {
            failed += 1;
            const msg =
              fallbackErr instanceof Error
                ? fallbackErr.message
                : err instanceof Error
                  ? err.message
                  : 'Upload failed';
            markRow(plan.id, 'error', { errorMessage: msg });
          }
        } finally {
          doneCount += 1;
        }
      };

      await Promise.all(
        Array.from({ length: LARGE_WORKERS }, async () => {
          while (largeCursor < largePlans.length) {
            const item = largePlans[largeCursor];
            largeCursor += 1;
            if (item) await processLargeOne(item);
          }
        })
      );
    };

    try {
      await Promise.all([runSmallLane(), runLargeLane()]);
    } finally {
      window.clearInterval(flushTimer);
      // Final flush of all remaining row statuses
      if (pendingStatusUpdates.size > 0) {
        const snapshot = new Map(pendingStatusUpdates);
        pendingStatusUpdates.clear();
        setPlans((prev) =>
          prev.map((p) => {
            const patch = snapshot.get(p.id);
            if (!patch) return p;
            return {
              ...p,
              status: patch.status,
              ...(patch.selected !== undefined ? { selected: patch.selected } : {}),
              errorMessage: patch.errorMessage,
            };
          })
        );
      }
      setPublishProgress({ done: queue.length, total: queue.length, startedAt });
      setPublishing(false);
    }

    const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000).toFixed(1);
    if (succeeded > 0) {
      playSuccess();
    }

    if (failed === 0) {
      setBanner({
        type: 'ok',
        text: `100% Complete in ${elapsedSec}s! All ${succeeded} PDF${succeeded > 1 ? 's' : ''} saved live in Firebase Firestore and visible to every student immediately.`,
      });
    } else {
      setBanner({
        type: 'err',
        text: `Uploaded ${succeeded} PDFs in ${elapsedSec}s (${failed} failed). Failed rows stay selected so you can retry.`,
      });
    }
  };

  const handleFilesAdded = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList);
    const extractedPdfs: File[] = [];
    const zipFiles = rawFiles.filter(
      (f) =>
        f.name.toLowerCase().endsWith('.zip') ||
        f.type === 'application/zip' ||
        f.type === 'application/x-zip-compressed'
    );

    for (const f of rawFiles) {
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
        extractedPdfs.push(f);
      }
    }

    if (zipFiles.length > 0) {
      setExtractingBundle(true);
      setBanner({
        type: 'info',
        text: `Unpacking ${zipFiles.length} ZIP bundle${zipFiles.length > 1 ? 's' : ''} in parallel...`,
      });
      try {
        for (const zFile of zipFiles) {
          const zip = await JSZip.loadAsync(zFile);
          const entries = Object.values(zip.files).filter(
            (entry) =>
              !entry.dir &&
              !entry.name.startsWith('__MACOSX/') &&
              entry.name.toLowerCase().endsWith('.pdf')
          );
          // Parallel ZIP entry extraction (16 entries concurrently)
          let idx = 0;
          const results: File[] = new Array(entries.length);
          const ZIP_WORKERS = Math.min(16, Math.max(1, entries.length));
          await Promise.all(
            Array.from({ length: ZIP_WORKERS }, async () => {
              while (idx < entries.length) {
                const cur = idx;
                idx += 1;
                const entry = entries[cur];
                if (!entry) continue;
                const blob = await entry.async('blob');
                const baseName = entry.name.split('/').pop() || entry.name;
                results[cur] = new File([blob], baseName, { type: 'application/pdf' });
              }
            })
          );
          for (const f of results) {
            if (f) extractedPdfs.push(f);
          }
        }
      } catch (err) {
        setBanner({
          type: 'err',
          text: `Could not read ZIP bundle: ${err instanceof Error ? err.message : 'Invalid archive'}`,
        });
      } finally {
        setExtractingBundle(false);
      }
    }

    if (extractedPdfs.length === 0) {
      setBanner({
        type: 'err',
        text: 'Drop PDF files (.pdf) or a ZIP bundle (.zip) containing PDFs.',
      });
      return;
    }

    const existingKeys = new Set(plans.map((p) => `${p.fileName}::${p.file.size}`));
    const freshFiles = extractedPdfs.filter((f) => !existingKeys.has(`${f.name}::${f.size}`));

    if (freshFiles.length === 0) {
      setBanner({ type: 'info', text: 'Those PDF files are already in your upload queue.' });
      return;
    }

    const fallbackSubjectId = subjects[0]?.id ?? 'subj-physics';
    const fallbackChapterId = chapters.find((c) => c.subjectId === fallbackSubjectId)?.id ?? chapters[0]?.id ?? '';

    const newlyClassified = freshFiles.map((file) => {
      const plan = classifyPdfLocally({ file, subjects, chapters });
      // Ensure every PDF always has a valid destination subject + chapter for zero-stall turbo upload
      if (autoUploadImmediate && (!plan.subjectId || !plan.chapterId) && fallbackChapterId) {
        return {
          ...plan,
          subjectId: plan.subjectId || fallbackSubjectId,
          chapterId: plan.chapterId || fallbackChapterId,
          selected: true,
        };
      }
      return plan;
    });

    setVisibleRowLimit(60);
    setPlans((prev) => [...newlyClassified, ...prev]);

    const readyNow = newlyClassified.filter(
      (p) => Boolean(p.subjectId) && Boolean(p.chapterId) && Boolean(p.cleanTitle.trim())
    );

    if (autoUploadImmediate && readyNow.length > 0) {
      setBanner({
        type: 'info',
        text: `Turbo Upload Started: Uploading ${readyNow.length} PDF${readyNow.length > 1 ? 's' : ''} in parallel directly to Firebase Firestore...`,
      });
      void publishBatch(readyNow, true);
    } else {
      setBanner({
        type: 'ok',
        text: `Added ${newlyClassified.length} PDF${newlyClassified.length > 1 ? 's' : ''} to queue. Auto-sorting JEE/NEET tracks, chapters & categories...`,
      });
      void runGeminiClassification(newlyClassified);
    }
  };

  const updatePlanRow = (
    id: string,
    patch: Partial<
      Pick<
        ClassifiedPdfPlan,
        'cleanTitle' | 'examTarget' | 'classLevel' | 'subjectId' | 'chapterId' | 'resourceType' | 'selected'
      >
    >
  ) => {
    setPlans((prev) =>
      prev.map((plan) => {
        if (plan.id !== id) return plan;
        const nextSubjectId = patch.subjectId ?? plan.subjectId;
        let nextChapterId = patch.chapterId ?? plan.chapterId;

        if (patch.subjectId && patch.subjectId !== plan.subjectId) {
          const subjectChapters = chaptersBySubject.get(nextSubjectId) ?? [];
          nextChapterId = subjectChapters[0]?.id ?? '';
        }

        const nextExam = patch.examTarget ?? plan.examTarget;
        const nextClass = patch.classLevel ?? plan.classLevel;
        const nextResource = patch.resourceType ?? plan.resourceType;
        const resolvedChapter = chapterMap.get(nextChapterId);

        const { cohorts, mirroredLabels } = resolveCohortsForBulkTarget({
          examTarget: nextExam,
          classLevel: nextClass,
          chapter: resolvedChapter,
        });

        // If admin manually resolved exam + chapter, promote out of 'review'
        const touchedMapping =
          patch.examTarget !== undefined ||
          patch.subjectId !== undefined ||
          patch.chapterId !== undefined ||
          patch.resourceType !== undefined ||
          patch.classLevel !== undefined;

        const nextConfidence =
          touchedMapping && nextExam !== 'UNKNOWN' && nextChapterId
            ? 'high'
            : plan.confidence;

        return {
          ...plan,
          cleanTitle: patch.cleanTitle ?? plan.cleanTitle,
          examTarget: nextExam,
          classLevel: nextClass,
          subjectId: nextSubjectId,
          chapterId: nextChapterId,
          resourceType: nextResource,
          cohorts,
          mirroredLabels,
          confidence: nextConfidence,
          selected:
            patch.selected !== undefined
              ? patch.selected
              : touchedMapping && nextConfidence === 'high'
                ? true
                : plan.selected,
        };
      })
    );
  };

  const handleApplyBulkOverride = () => {
    if (!bulkExamOverride && !bulkCategoryOverride) return;
    playClick();
    let updatedCount = 0;

    setPlans((prev) =>
      prev.map((plan) => {
        if (!plan.selected || plan.status === 'published') return plan;
        const nextExam = bulkExamOverride || plan.examTarget;
        const nextCategory = bulkCategoryOverride || plan.resourceType;
        const resolvedChapter = chapterMap.get(plan.chapterId);
        const { cohorts, mirroredLabels } = resolveCohortsForBulkTarget({
          examTarget: nextExam,
          classLevel: plan.classLevel,
          chapter: resolvedChapter,
        });
        updatedCount += 1;
        return {
          ...plan,
          examTarget: nextExam,
          resourceType: nextCategory,
          cohorts,
          mirroredLabels,
          confidence: nextExam !== 'UNKNOWN' && plan.chapterId ? 'high' : plan.confidence,
        };
      })
    );

    if (updatedCount > 0) {
      setBanner({
        type: 'ok',
        text: `Applied bulk settings to ${updatedCount} selected PDF${updatedCount > 1 ? 's' : ''}.`,
      });
    }
    setBulkExamOverride('');
    setBulkCategoryOverride('');
  };

  const handleSelectAllReady = (select: boolean) => {
    playClick();
    setPlans((prev) =>
      prev.map((p) => {
        if (p.status === 'published') return p;
        if (select) {
          return { ...p, selected: p.confidence !== 'review' || p.status === 'error' };
        }
        return { ...p, selected: false };
      })
    );
  };

  const handleSelectAllPending = () => {
    playClick();
    setPlans((prev) =>
      prev.map((p) => (p.status === 'published' ? p : { ...p, selected: true }))
    );
  };

  const handleRemoveRow = (id: string) => {
    setPlans((prev) => prev.filter((p) => p.id !== id));
  };

  const handleClearQueue = () => {
    if (publishing) return;
    setPlans([]);
    setBanner(null);
    setAiStatusNote(null);
    setPublishProgress({ done: 0, total: 0, startedAt: 0 });
  };

  const handlePublishSelected = async () => {
    const queue = plans.filter(
      (p) => p.selected && (p.status === 'ready' || p.status === 'error')
    );
    await publishBatch(queue, false);
  };

  if (!authorized) {
    return (
      <ReusableCard className="border-rose-500/30 bg-rose-950/20 text-rose-200 text-sm">
        Unauthorized account. Only authorized Admin Gmail accounts can access the Bulk AI PDF Uploader.
      </ReusableCard>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Dropzone */}
      <ReusableCard className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
              <Sparkles className="w-3.5 h-3.5" />
              AI Auto-Router · 100+ PDF Bulk Uploader
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Bulk AI PDF Uploader &amp; Auto-Classifier
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl">
              Drop 100+ PDFs at once. AI reads each filename to route{' '}
              <span className="text-sky-300 font-semibold">JEE / NEET / Board</span> tracks, match
              the exact <span className="text-sky-300 font-semibold">Chapter</span>, detect{' '}
              <span className="text-sky-300 font-semibold">
                Formula Sheets, Short Notes, Mind Maps, PYQs, or DPPs
              </span>
              , and auto-mirror to Dropper batches.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300 self-start">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="truncate max-w-[210px]">{firebaseUser?.email}</span>
          </div>
        </div>

        {/* Instant Database Auto-Publish Control Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-emerald-200">
            <Database className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong className="font-bold text-white">Global Cloud Database Sync:</strong> Every
              PDF (inline &amp; chunked up to 15 MB) is saved directly in Firestore so every student
              on every device sees it instantly.
            </span>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 font-bold text-white">
            <input
              type="checkbox"
              checked={autoUploadImmediate}
              onChange={(e) => {
                playClick();
                setAutoUploadImmediate(e.target.checked);
              }}
              className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
            />
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span>Instant Auto-Upload on Drop</span>
          </label>
        </div>

        {/* Multi-PDF & ZIP Bundle Dropzone */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf,.zip,application/zip,application/x-zip-compressed"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void handleFilesAdded(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void handleFilesAdded(e.dataTransfer.files);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-2xl border-2 border-dashed px-6 py-8 text-center transition cursor-pointer ${
            dragActive
              ? 'border-sky-400 bg-sky-500/15'
              : 'border-slate-700/90 hover:border-sky-400/70 bg-[#090F1D]'
          }`}
        >
          {extractingBundle ? (
            <Loader2 className="w-10 h-10 text-sky-400 mx-auto mb-2.5 animate-spin" />
          ) : (
            <div className="flex items-center justify-center gap-3 mb-2.5">
              <UploadCloud className="w-10 h-10 text-sky-400" />
              <FileArchive className="w-8 h-8 text-emerald-400" />
            </div>
          )}
          <p className="text-sm sm:text-base font-bold text-white">
            {extractingBundle
              ? 'Unpacking PDF bundle...'
              : 'Drop 100+ PDFs or a .ZIP PDF Bundle here — Auto-uploads straight to Database'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Example filenames:{' '}
            <span className="text-slate-300">
              JEE_Electrostatics_Formula_Sheet.pdf
            </span>
            ,{' '}
            <span className="text-slate-300">
              NEET_Biomolecules_Short_Notes.pdf
            </span>
            , or{' '}
            <span className="text-emerald-300 font-semibold">
              JEE_Physics_Bundle.zip
            </span>
          </p>
        </div>

        {/* AI status or feedback banners */}
        {(aiRunning || aiStatusNote) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-950/25 px-3.5 py-2.5 text-xs">
            <div className="inline-flex items-center gap-2 text-sky-200">
              {aiRunning ? (
                <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
              ) : (
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
              )}
              <span>{aiStatusNote}</span>
            </div>
            {plans.some((p) => p.status !== 'published') && !aiRunning && (
              <button
                type="button"
                onClick={() =>
                  void runGeminiClassification(plans.filter((p) => p.status !== 'published'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Re-run Gemini AI
              </button>
            )}
          </div>
        )}

        {banner && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
              banner.type === 'ok'
                ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200'
                : banner.type === 'err'
                  ? 'border-rose-500/35 bg-rose-950/35 text-rose-200'
                  : 'border-sky-500/35 bg-sky-950/35 text-sky-200'
            }`}
          >
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : banner.type === 'err' ? (
              <XCircle className="w-4 h-4 shrink-0 text-rose-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-sky-400" />
            )}
            <span>{banner.text}</span>
          </div>
        )}
      </ReusableCard>

      {/* Queue Controls & Editable Review Table */}
      {plans.length > 0 && (
        <ReusableCard className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-[#090F1D] px-3 py-2.5">
              <p className="text-[11px] text-slate-400">Total PDFs</p>
              <p className="font-display text-lg font-bold text-white">{stats.total}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 px-3 py-2.5">
              <p className="text-[11px] text-emerald-300">Auto-Matched Ready</p>
              <p className="font-display text-lg font-bold text-emerald-200">{stats.ready}</p>
            </div>
            <div className="rounded-xl border border-amber-500/25 bg-amber-950/20 px-3 py-2.5">
              <p className="text-[11px] text-amber-300">Needs Review</p>
              <p className="font-display text-lg font-bold text-amber-200">{stats.review}</p>
            </div>
            <div className="rounded-xl border border-sky-500/25 bg-sky-950/20 px-3 py-2.5">
              <p className="text-[11px] text-sky-300">Published</p>
              <p className="font-display text-lg font-bold text-sky-200">{stats.published}</p>
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-950/20 px-3 py-2.5">
              <p className="text-[11px] text-rose-300">Failed</p>
              <p className="font-display text-lg font-bold text-rose-200">{stats.failed}</p>
            </div>
          </div>

          {/* Publish Progress Bar with Live Speed & ETA */}
          {publishing && (() => {
            const pct =
              publishProgress.total > 0
                ? Math.round((publishProgress.done / publishProgress.total) * 100)
                : 0;
            const elapsedSec = Math.max(0.5, (Date.now() - publishProgress.startedAt) / 1000);
            const rate = publishProgress.done / elapsedSec;
            const remaining = Math.max(0, publishProgress.total - publishProgress.done);
            const etaSec = rate > 0.1 ? Math.ceil(remaining / rate) : null;
            return (
              <div
                data-testid="bulk-upload-progress"
                className="rounded-xl border border-sky-500/35 bg-sky-950/35 p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-sky-100">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                    Turbo uploading directly to Firebase ({publishProgress.done} /{' '}
                    {publishProgress.total})
                    {rate >= 0.5 && (
                      <span className="font-mono text-emerald-300">
                        · {rate.toFixed(1)} PDFs/s
                      </span>
                    )}
                    {etaSec !== null && etaSec > 0 && (
                      <span className="font-mono text-sky-300">· ~{etaSec}s left</span>
                    )}
                  </span>
                  <span className="font-mono font-bold text-sm text-emerald-300">{pct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#2563EB] via-sky-400 to-emerald-400 transition-all duration-150"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Filters + Search + Bulk Overrides */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${stats.total})` },
                  { id: 'jee', label: 'JEE' },
                  { id: 'neet', label: 'NEET' },
                  { id: 'review', label: `Needs Review (${stats.review})` },
                  { id: 'published', label: `Published (${stats.published})` },
                  ...(stats.failed > 0 ? [{ id: 'error', label: `Failed (${stats.failed})` }] : []),
                ] as Array<{ id: QueueFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[#090F1D] border-slate-700/80 text-slate-300 hover:border-sky-400/50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter filename or chapter..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-700 bg-[#090F1D] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {/* Bulk Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800 bg-[#090F1D] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelectAllReady(true)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-xs font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                Select Ready
              </button>
              <button
                type="button"
                onClick={handleSelectAllPending}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-xs font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => handleSelectAllReady(false)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
              >
                Unselect
              </button>

              <span className="hidden sm:inline-block h-4 w-px bg-slate-800 mx-1" />

              {/* Quick Bulk Override for selected rows */}
              <select
                value={bulkExamOverride}
                onChange={(e) => setBulkExamOverride(e.target.value as BulkExamTarget | '')}
                aria-label="Bulk set exam track"
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-xs text-slate-200 focus:outline-none focus:border-sky-400"
              >
                <option value="">Set Track for Selected...</option>
                <option value="JEE">JEE (+ Dropper)</option>
                <option value="NEET">NEET (+ Dropper)</option>
                <option value="JEE+NEET">JEE + NEET (+ Droppers)</option>
                <option value="CBSE">CBSE</option>
                <option value="BSEB">BSEB</option>
              </select>

              <select
                value={bulkCategoryOverride}
                onChange={(e) =>
                  setBulkCategoryOverride(e.target.value as BulkResourceCategory | '')
                }
                aria-label="Bulk set resource category"
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-xs text-slate-200 focus:outline-none focus:border-sky-400"
              >
                <option value="">Set Category for Selected...</option>
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {(bulkExamOverride || bulkCategoryOverride) && (
                <button
                  type="button"
                  onClick={handleApplyBulkOverride}
                  className="px-2.5 py-1.5 rounded-lg bg-[#F97316] hover:bg-orange-500 text-xs font-bold text-white cursor-pointer"
                >
                  Apply
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={publishing}
                onClick={handleClearQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs font-semibold text-slate-300 hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
              <ReusableButton
                type="button"
                variant="primary"
                size="sm"
                disabled={publishing || stats.selectedPublishable === 0}
                onClick={() => void handlePublishSelected()}
              >
                {publishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Publishing ({publishProgress.done}/{publishProgress.total})
                  </>
                ) : (
                  <>
                    <FileUp className="w-4 h-4" />
                    Publish {stats.selectedPublishable} Selected PDF
                    {stats.selectedPublishable === 1 ? '' : 's'}
                  </>
                )}
              </ReusableButton>
            </div>
          </div>

          {/* Editable Mapping Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="bg-[#090F1D] border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3 w-10">Sel</th>
                  <th className="py-2.5 px-3 min-w-[230px]">PDF File &amp; Clean Title</th>
                  <th className="py-2.5 px-2.5 w-32">Exam &amp; Class</th>
                  <th className="py-2.5 px-2.5 w-40">Category</th>
                  <th className="py-2.5 px-2.5 min-w-[210px]">Subject &amp; Chapter</th>
                  <th className="py-2.5 px-2.5 w-36">Auto-Sync &amp; Status</th>
                  <th className="py-2.5 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredPlans.slice(0, visibleRowLimit).map((plan) => {
                  const availableChapters = chaptersBySubject.get(plan.subjectId) ?? [];
                  const locked = plan.status === 'published' || plan.status === 'uploading';

                  return (
                    <tr
                      key={plan.id}
                      className={`transition ${
                        plan.status === 'published'
                          ? 'bg-emerald-950/15'
                          : plan.status === 'error'
                            ? 'bg-rose-950/20'
                            : plan.confidence === 'review'
                              ? 'bg-amber-950/15'
                              : 'bg-[#0B1221] hover:bg-[#111A2E]/60'
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-3 align-top">
                        <input
                          type="checkbox"
                          checked={plan.selected}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, { selected: e.target.checked })
                          }
                          aria-label={`Select ${plan.fileName}`}
                          className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-[#2563EB] cursor-pointer disabled:opacity-40"
                        />
                      </td>

                      {/* Filename + Editable Title + Confidence */}
                      <td className="py-3 px-3 align-top space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span className="truncate max-w-[230px]" title={plan.fileName}>
                            {plan.fileName}
                          </span>
                          <span className="text-slate-500 shrink-0">
                            ({formatFileSize(plan.file.size)})
                          </span>
                        </div>
                        <input
                          type="text"
                          value={plan.cleanTitle}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, { cleanTitle: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-700/80 bg-[#090F1D] text-xs font-semibold text-white focus:outline-none focus:border-sky-400 disabled:opacity-60"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {plan.confidence === 'high' ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-semibold">
                              {plan.classifiedBy === 'ai' ? 'AI Verified' : 'High Match'}
                            </span>
                          ) : plan.confidence === 'medium' ? (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-semibold">
                              {plan.classifiedBy === 'ai' ? 'AI Matched' : 'Medium Match'}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-semibold">
                              Needs Review
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 truncate max-w-[220px]" title={plan.reason}>
                            {plan.reason}
                          </span>
                        </div>
                      </td>

                      {/* Exam Track + Class Level */}
                      <td className="py-3 px-2.5 align-top space-y-1.5">
                        <select
                          value={plan.examTarget}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, {
                              examTarget: e.target.value as BulkExamTarget,
                            })
                          }
                          aria-label="Exam track"
                          className={`w-full px-2 py-1.5 rounded-lg border text-xs font-semibold bg-[#090F1D] focus:outline-none focus:border-sky-400 disabled:opacity-60 ${
                            plan.examTarget === 'UNKNOWN'
                              ? 'border-amber-500/60 text-amber-300'
                              : 'border-slate-700/80 text-white'
                          }`}
                        >
                          <option value="JEE">JEE</option>
                          <option value="NEET">NEET</option>
                          <option value="JEE+NEET">JEE + NEET</option>
                          <option value="CBSE">CBSE</option>
                          <option value="BSEB">BSEB</option>
                          <option value="UNKNOWN">Select Track...</option>
                        </select>
                        <select
                          value={plan.classLevel}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, {
                              classLevel: e.target.value as BulkClassLevel,
                            })
                          }
                          aria-label="Class level"
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-700/80 bg-[#090F1D] text-xs text-slate-300 focus:outline-none focus:border-sky-400 disabled:opacity-60"
                        >
                          <option value="Auto">Class: Auto</option>
                          <option value="11">Class 11</option>
                          <option value="12">Class 12</option>
                          <option value="Dropper">Dropper</option>
                        </select>
                      </td>

                      {/* Resource Category */}
                      <td className="py-3 px-2.5 align-top">
                        <select
                          value={plan.resourceType}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, {
                              resourceType: e.target.value as BulkResourceCategory,
                            })
                          }
                          aria-label="Resource type"
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-700/80 bg-[#090F1D] text-xs font-medium text-sky-200 focus:outline-none focus:border-sky-400 disabled:opacity-60"
                        >
                          {RESOURCE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Subject & Chapter */}
                      <td className="py-3 px-2.5 align-top space-y-1.5">
                        <select
                          value={plan.subjectId}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, { subjectId: e.target.value })
                          }
                          aria-label="Subject"
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-700/80 bg-[#090F1D] text-xs text-slate-200 focus:outline-none focus:border-sky-400 disabled:opacity-60"
                        >
                          {subjects.map((subj) => (
                            <option key={subj.id} value={subj.id}>
                              {subj.name}
                            </option>
                          ))}
                        </select>

                        <select
                          value={plan.chapterId}
                          disabled={locked}
                          onChange={(e) =>
                            updatePlanRow(plan.id, { chapterId: e.target.value })
                          }
                          aria-label="Chapter"
                          className={`w-full px-2 py-1.5 rounded-lg border text-xs bg-[#090F1D] focus:outline-none focus:border-sky-400 disabled:opacity-60 ${
                            !plan.chapterId
                              ? 'border-amber-500/60 text-amber-300'
                              : 'border-slate-700/80 text-white'
                          }`}
                        >
                          {!plan.chapterId && <option value="">Select Chapter...</option>}
                          {availableChapters.map((ch) => (
                            <option key={ch.id} value={ch.id}>
                              {stripChapterNumberPrefix(ch.name)}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Auto-Sync Mirror + Upload Status */}
                      <td className="py-3 px-2.5 align-top space-y-1.5">
                        {plan.mirroredLabels.length > 0 && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/25 text-[10px] font-semibold text-sky-300">
                            <GitMerge className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[125px]">
                              + {plan.mirroredLabels.join(', ')}
                            </span>
                          </div>
                        )}
                        <div>
                          {plan.status === 'published' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold text-[11px]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Published
                            </span>
                          ) : plan.status === 'uploading' ? (
                            <span className="inline-flex items-center gap-1 text-sky-300 font-semibold text-[11px]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Uploading...
                            </span>
                          ) : plan.status === 'error' ? (
                            <span
                              className="inline-flex items-center gap-1 text-rose-400 font-semibold text-[11px]"
                              title={plan.errorMessage}
                            >
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[120px]">
                                {plan.errorMessage || 'Failed'}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {plan.cohorts.length} track{plan.cohorts.length === 1 ? '' : 's'} ready
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Delete Row */}
                      <td className="py-3 px-2 align-top text-right">
                        <button
                          type="button"
                          disabled={plan.status === 'uploading'}
                          onClick={() => handleRemoveRow(plan.id)}
                          aria-label={`Remove ${plan.fileName}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800/80 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredPlans.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                      No PDFs match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredPlans.length > visibleRowLimit && (
            <div className="flex items-center justify-between gap-3 pt-2 text-xs text-slate-400">
              <span>
                Showing {visibleRowLimit} of {filteredPlans.length} queued PDFs (all{' '}
                {filteredPlans.length} upload automatically)
              </span>
              <button
                type="button"
                onClick={() => setVisibleRowLimit((n) => n + 60)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-[#111A2E] text-slate-200 font-semibold hover:border-sky-400 cursor-pointer"
              >
                Show 60 More Rows
              </button>
            </div>
          )}
        </ReusableCard>
      )}
    </div>
  );
}
