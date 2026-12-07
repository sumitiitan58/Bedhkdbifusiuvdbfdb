import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Check, Loader2, MoveHorizontal, RotateCcw, X } from 'lucide-react';
import type { CropMode, CroppedQuestionCard, NormalizedRect, RenderScale } from './types';

export interface CropAdjustModalProps {
  card: CroppedQuestionCard;
  pdfDoc: PDFDocumentProxy;
  renderScale: RenderScale;
  cropMode: CropMode;
  onClose: () => void;
  onSaveCrop: (params: {
    uid: string;
    bbox: NormalizedRect;
    splitRatio: number;
    pageCanvas: HTMLCanvasElement;
  }) => Promise<void>;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'split' | null;

export function CropAdjustModal({
  card,
  pdfDoc,
  renderScale,
  cropMode,
  onClose,
  onSaveCrop,
}: CropAdjustModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [bbox, setBbox] = useState<NormalizedRect>(card.bbox);
  const [splitRatio, setSplitRatio] = useState<number>(card.splitRatio);
  const [rendering, setRendering] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dragStateRef = useRef<{
    mode: DragMode;
    startClientX: number;
    startClientY: number;
    startBox: NormalizedRect;
    startSplit: number;
  } | null>(null);

  // Render the exact source PDF page on demand so 150-page PDFs use zero retained page bitmaps
  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    setError(null);

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(card.pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: renderScale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Unable to initialize canvas context.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        if (!cancelled) setRendering(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render source PDF page.');
          setRendering(false);
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [pdfDoc, card.pageNumber, renderScale]);

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startBox: { ...bbox },
      startSplit: splitRatio,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - drag.startClientX) / rect.width;
    const dy = (e.clientY - drag.startClientY) / rect.height;
    const s = drag.startBox;
    const minW = 0.08;
    const minH = 0.04;

    if (drag.mode === 'split') {
      const nextSplit = drag.startSplit + dx / Math.max(0.05, s.width);
      setSplitRatio(Number(Math.max(0.28, Math.min(0.75, nextSplit)).toFixed(3)));
      return;
    }

    if (drag.mode === 'move') {
      const nx = Math.max(0, Math.min(1 - s.width, s.x + dx));
      const ny = Math.max(0, Math.min(1 - s.height, s.y + dy));
      setBbox({ ...s, x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)) });
      return;
    }

    let x0 = s.x;
    let y0 = s.y;
    let x1 = s.x + s.width;
    let y1 = s.y + s.height;

    if (drag.mode === 'nw' || drag.mode === 'sw') {
      x0 = Math.max(0, Math.min(x1 - minW, s.x + dx));
    }
    if (drag.mode === 'ne' || drag.mode === 'se') {
      x1 = Math.min(1, Math.max(x0 + minW, s.x + s.width + dx));
    }
    if (drag.mode === 'nw' || drag.mode === 'ne') {
      y0 = Math.max(0, Math.min(y1 - minH, s.y + dy));
    }
    if (drag.mode === 'sw' || drag.mode === 'se') {
      y1 = Math.min(1, Math.max(y0 + minH, s.y + s.height + dy));
    }

    setBbox({
      x: Number(x0.toFixed(4)),
      y: Number(y0.toFixed(4)),
      width: Number((x1 - x0).toFixed(4)),
      height: Number((y1 - y0).toFixed(4)),
    });
  };

  const endDrag = () => {
    dragStateRef.current = null;
  };

  const handleSave = async () => {
    const canvas = canvasRef.current;
    if (!canvas || rendering || saving) return;
    setSaving(true);
    try {
      await onSaveCrop({
        uid: card.uid,
        bbox,
        splitRatio,
        pageCanvas: canvas,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply crop adjustment.');
    } finally {
      setSaving(false);
    }
  };

  const showSplitHandle = cropMode !== 'full-card';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Re-crop ${card.id} on page ${card.pageNumber}`}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
    >
      <div className="bg-[#18181b] border border-zinc-800 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Adjust Crop · <span className="font-mono text-indigo-300">{card.id}</span> (Page {card.pageNumber})
            </h3>
            <p className="text-xs text-zinc-400">
              Drag corners to resize bounding box{showSplitHandle ? ' or slide the amber divider to separate Question & Solution' : ''}. Touch &amp; Apple Pencil ready.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBbox(card.bbox);
                setSplitRatio(card.splitRatio);
              }}
              className="min-h-[40px] px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close re-crop modal"
              className="min-h-[40px] w-10 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Canvas Stage */}
        <div className="flex-1 overflow-auto bg-[#09090b] p-4 flex items-start justify-center">
          {error ? (
            <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">
              {error}
            </div>
          ) : (
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              className="relative inline-block select-none touch-none max-w-full"
            >
              <canvas
                ref={canvasRef}
                className="block max-w-full h-auto rounded border border-zinc-800 bg-white"
              />

              {rendering && (
                <div className="absolute inset-0 bg-zinc-950/80 flex flex-col items-center justify-center gap-2 text-zinc-200 text-sm">
                  <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                  <span>Rendering Page {card.pageNumber} at {renderScale}x...</span>
                </div>
              )}

              {!rendering && (
                <div
                  onPointerDown={(e) => startDrag('move', e)}
                  style={{
                    left: `${bbox.x * 100}%`,
                    top: `${bbox.y * 100}%`,
                    width: `${bbox.width * 100}%`,
                    height: `${bbox.height * 100}%`,
                  }}
                  className="absolute border-2 border-indigo-400 bg-indigo-500/10 cursor-move touch-none"
                >
                  {/* Vertical Split Line Handle */}
                  {showSplitHandle && (
                    <div
                      onPointerDown={(e) => startDrag('split', e)}
                      style={{ left: `${splitRatio * 100}%` }}
                      title="Drag to adjust Question / Solution split line"
                      className="absolute top-0 bottom-0 -translate-x-1/2 w-6 cursor-ew-resize flex items-center justify-center touch-none group"
                    >
                      <div className="w-0.5 h-full bg-amber-400 group-hover:bg-amber-300" />
                      <div className="absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-amber-500 text-zinc-950 shadow flex items-center justify-center">
                        <MoveHorizontal className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  )}

                  {/* 4 Touch-Friendly Corner Handles */}
                  {(
                    [
                      { key: 'nw', pos: '-top-3 -left-3 cursor-nwse-resize' },
                      { key: 'ne', pos: '-top-3 -right-3 cursor-nesw-resize' },
                      { key: 'sw', pos: '-bottom-3 -left-3 cursor-nesw-resize' },
                      { key: 'se', pos: '-bottom-3 -right-3 cursor-nwse-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.key}
                      onPointerDown={(e) => startDrag(h.key, e)}
                      className={`absolute ${h.pos} w-7 h-7 flex items-center justify-center touch-none`}
                    >
                      <div className="w-3.5 h-3.5 rounded-sm bg-white border-2 border-indigo-500 shadow" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-[#18181b]">
          <div className="text-xs font-mono tabular-nums text-zinc-400">
            Box: x={Math.round(bbox.x * 100)}% y={Math.round(bbox.y * 100)}% w={Math.round(bbox.width * 100)}% h={Math.round(bbox.height * 100)}%
            {showSplitHandle ? ` · Split: ${Math.round(splitRatio * 100)}%` : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-sm text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={rendering || saving}
              onClick={handleSave}
              data-testid="save-recrop-btn"
              className="min-h-[44px] px-5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Apply New Crop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
