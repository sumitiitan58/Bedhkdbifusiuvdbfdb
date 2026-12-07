import { useRef, useState } from 'react';
import {
  Cpu,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  CropMode,
  DetectionMode,
  ExportImageFormat,
  ProcessingProgress,
  RenderScale,
} from './types';

export interface PdfUploaderProps {
  file: File | null;
  totalPdfPages: number;
  renderScale: RenderScale;
  pageRange: string;
  detectionMode: DetectionMode;
  cropMode: CropMode;
  imageFormat: ExportImageFormat;
  progress: ProcessingProgress;
  isProcessing: boolean;
  onSelectFile: (file: File) => void;
  onChangeRenderScale: (scale: RenderScale) => void;
  onChangePageRange: (range: string) => void;
  onChangeDetectionMode: (mode: DetectionMode) => void;
  onChangeCropMode: (mode: CropMode) => void;
  onChangeImageFormat: (format: ExportImageFormat) => void;
  onStartExtraction: () => void;
  onCancelExtraction: () => void;
}

const SCALE_OPTIONS: Array<{ value: RenderScale; label: string; hint: string }> = [
  { value: 1.5, label: '1.5x', hint: 'Fast · iPad' },
  { value: 2, label: '2x', hint: 'Default · Crisp' },
  { value: 3, label: '3x', hint: 'Ultra DPI' },
];

const DETECTION_OPTIONS: Array<{ value: DetectionMode; label: string; sub: string }> = [
  { value: 'auto', label: 'Auto (Hybrid)', sub: 'Vector/Text + AI Vision fallback' },
  { value: 'vector', label: 'Vector / Text', sub: 'Instant & local (zero API)' },
  { value: 'ai-vision', label: 'AI Vision', sub: 'Scanned/image PDFs via Preps AI' },
];

export function PdfUploader({
  file,
  totalPdfPages,
  renderScale,
  pageRange,
  detectionMode,
  cropMode,
  imageFormat,
  progress,
  isProcessing,
  onSelectFile,
  onChangeRenderScale,
  onChangePageRange,
  onChangeDetectionMode,
  onChangeCropMode,
  onChangeImageFormat,
  onStartExtraction,
  onCancelExtraction,
}: PdfUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith('.pdf') && picked.type !== 'application/pdf') {
      return;
    }
    onSelectFile(picked);
  };

  const progressPct =
    progress.totalPages > 0
      ? Math.min(100, Math.round((progress.currentPage / progress.totalPages) * 100))
      : 0;

  return (
    <section
      aria-label="Step 1 & 2: PDF Upload and Detection Configuration"
      className="bg-[#18181b] border border-zinc-800 rounded-xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Step 1 &amp; 2 · High-DPI Ingestion &amp; Hybrid Auto-Detection
          </p>
          <h2 className="text-lg font-semibold text-white mt-0.5">
            Upload Question Bank PDF
          </h2>
        </div>
        {file && (
          <div className="flex items-center gap-2 text-xs text-zinc-300 font-mono tabular-nums bg-zinc-900/90 border border-zinc-800 rounded-lg px-3 py-2">
            <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="truncate max-w-[220px] sm:max-w-[320px]">{file.name}</span>
            <span className="text-zinc-500">·</span>
            <span>{(file.size / (1024 * 1024)).toFixed(2)} MB</span>
            {totalPdfPages > 0 && (
              <>
                <span className="text-zinc-500">·</span>
                <span className="text-emerald-400">{totalPdfPages} pages</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Drag & Drop Target */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        data-testid="pdf-dropzone"
        className={`relative rounded-xl border-2 border-dashed transition-colors cursor-pointer px-5 py-7 flex flex-col sm:flex-row items-center justify-between gap-4 ${
          dragging
            ? 'border-indigo-400 bg-indigo-500/10'
            : file
              ? 'border-emerald-500/40 bg-zinc-950/70 hover:border-emerald-400/70'
              : 'border-zinc-700 bg-zinc-950/60 hover:border-zinc-500'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          data-testid="pdf-file-input"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="flex items-center gap-4 text-left">
          <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
            <FileUp className="w-6 h-6 text-indigo-400" />
          </div>
          <div>
            <p className="text-sm sm:text-base font-medium text-white">
              {file
                ? 'Drop a different PDF or tap to replace'
                : 'Drag & drop a question-bank PDF here, or tap to browse'}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              Supports 1 to 150+ pages in 5-page memory-safe batches · Vector/Text instant detection + Preps AI Vision fallback
            </p>
          </div>
        </div>
        <span className="min-h-[44px] px-4 py-2.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-100 inline-flex items-center gap-2 whitespace-nowrap shrink-0">
          <FileUp className="w-4 h-4 text-zinc-300" />
          {file ? 'Change PDF' : 'Select PDF'}
        </span>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Render DPI Scale */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
            Render Scale (DPI)
          </label>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-950 border border-zinc-800 rounded-lg">
            {SCALE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={isProcessing}
                onClick={() => onChangeRenderScale(opt.value)}
                className={`min-h-[40px] rounded-md px-2 py-1.5 text-center transition-colors ${
                  renderScale === opt.value
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                }`}
              >
                <div className="text-xs font-mono tabular-nums">{opt.label}</div>
                <div className="text-[10px] opacity-80 truncate">{opt.hint}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Page Range */}
        <div className="space-y-2">
          <label
            htmlFor="pdf-page-range"
            className="text-xs font-medium text-zinc-300 flex items-center justify-between"
          >
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-zinc-400" />
              Page Range
            </span>
            {totalPdfPages > 0 && (
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                1–{totalPdfPages}
              </span>
            )}
          </label>
          <input
            id="pdf-page-range"
            type="text"
            value={pageRange}
            disabled={isProcessing}
            onChange={(e) => onChangePageRange(e.target.value)}
            placeholder="All or 1-10 or 1,3,5-8"
            className="w-full min-h-[46px] rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-sm text-white placeholder:text-zinc-500 font-mono focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* Detection Mode */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-zinc-400" />
            Detection Engine
          </label>
          <select
            aria-label="Detection Engine"
            value={detectionMode}
            disabled={isProcessing}
            onChange={(e) => onChangeDetectionMode(e.target.value as DetectionMode)}
            className="w-full min-h-[46px] rounded-lg bg-zinc-950 border border-zinc-800 px-3 text-sm text-white focus:outline-none focus:border-indigo-500"
          >
            {DETECTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-zinc-950">
                {opt.label} — {opt.sub}
              </option>
            ))}
          </select>
        </div>

        {/* Initial Crop Mode & Format */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
            Output Mode &amp; Format
          </label>
          <div className="flex gap-1.5">
            <select
              aria-label="Initial Crop Mode"
              value={cropMode}
              disabled={isProcessing}
              onChange={(e) => onChangeCropMode(e.target.value as CropMode)}
              className="flex-1 min-h-[46px] rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="both" className="bg-zinc-950">Both Separately (Q + Sol)</option>
              <option value="question-only" className="bg-zinc-950">Question + Options Only</option>
              <option value="solution-only" className="bg-zinc-950">Solution Only</option>
              <option value="full-card" className="bg-zinc-950">Full Card</option>
            </select>
            <select
              aria-label="Export Image Format"
              value={imageFormat}
              disabled={isProcessing}
              onChange={(e) => onChangeImageFormat(e.target.value as ExportImageFormat)}
              className="w-24 min-h-[46px] rounded-lg bg-zinc-950 border border-zinc-800 px-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="webp" className="bg-zinc-950">.webp</option>
              <option value="png" className="bg-zinc-950">.png</option>
            </select>
          </div>
        </div>
      </div>

      {/* Action Row & Live Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-zinc-800/80">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-zinc-300 truncate" data-testid="extraction-status">
              {progress.message ||
                (file
                  ? 'Ready to render and extract question cards.'
                  : 'Select a PDF to unlock extraction.')}
            </span>
            {progress.totalPages > 0 && (
              <span className="font-mono tabular-nums text-zinc-400 shrink-0 ml-3">
                {progress.currentPage}/{progress.totalPages} pages · {progress.detectedCount} Qs ({progressPct}%)
              </span>
            )}
          </div>
          <div className="h-2 w-full rounded-full bg-zinc-900 overflow-hidden border border-zinc-800">
            <div
              className={`h-full transition-all duration-200 ${
                progress.phase === 'error'
                  ? 'bg-red-500'
                  : progress.phase === 'done'
                    ? 'bg-emerald-500'
                    : 'bg-indigo-500'
              }`}
              style={{ width: `${progress.phase === 'done' ? 100 : progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isProcessing ? (
            <button
              type="button"
              onClick={onCancelExtraction}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Square className="w-4 h-4 fill-current" />
              Stop Batch
            </button>
          ) : (
            <button
              type="button"
              disabled={!file}
              onClick={onStartExtraction}
              data-testid="start-extraction-btn"
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {progress.phase === 'loading' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              Extract &amp; Crop Questions
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
