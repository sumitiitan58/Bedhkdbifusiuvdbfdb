import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  HelpCircle,
  LogOut,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';

export interface ControlHintItem {
  keys: string;
  action: string;
}

export interface ApexFullscreenShellProps {
  gameTitle: string;
  accentHex?: string;
  children: ReactNode;
  audioEnabled?: boolean;
  onToggleAudio?: () => void;
  controlsHelp?: ControlHintItem[];
  onPauseChange?: (paused: boolean) => void;
  onFlushSave?: () => void;
  onExit: () => void;
  externalPaused?: boolean;
  hideFloatingPauseButton?: boolean;
  /** Enforce universal auto-landscape orientation on mobile (Screen Orientation API + CSS fallback) */
  enforceLandscape?: boolean;
}

/**
 * Unified Full-Screen Game Shell (100vw x 100dvh, zero website chrome/scrollbars).
 * Rendered into document.body via createPortal so z-[60] always sits cleanly above site chrome
 * and root floating widgets (Hello Buddy at z-40), and below global modals (z-[9999]).
 * Supports universal auto-landscape orientation lock with automatic CSS 90-deg fallback on restricted portrait mobile webviews.
 */
export function ApexFullscreenShell({
  gameTitle,
  accentHex = '#22D3EE',
  children,
  audioEnabled = true,
  onToggleAudio,
  controlsHelp = [],
  onPauseChange,
  onFlushSave,
  onExit,
  externalPaused,
  hideFloatingPauseButton = false,
  enforceLandscape = true,
}: ApexFullscreenShellProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [internalPaused, setInternalPaused] = useState(false);
  const [showControlsHelp, setShowControlsHelp] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [allowPortraitOverride, setAllowPortraitOverride] = useState(false);

  const isPaused = externalPaused !== undefined ? externalPaused : internalPaused;

  const setPaused = useCallback(
    (next: boolean) => {
      setInternalPaused(next);
      onPauseChange?.(next);
    },
    [onPauseChange]
  );

  // Lock page scroll while full-screen game shell is active
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Universal Auto-Landscape: try native Screen Orientation API lock + detect restricted portrait mobile for CSS fallback
  useEffect(() => {
    if (!enforceLandscape) return;

    const orientationApi = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void })
      | undefined;

    if (orientationApi && typeof orientationApi.lock === 'function') {
      void orientationApi.lock('landscape').catch(() => {
        // Fallback handled automatically via CSS transform on portrait mobile
      });
    }

    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 768;
      setIsPortraitMobile(portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      if (orientationApi && typeof orientationApi.unlock === 'function') {
        try {
          orientationApi.unlock();
        } catch {
          // ignore
        }
      }
    };
  }, [enforceLandscape]);

  // Track Browser Fullscreen API state
  useEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Escape key toggles Pause Overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setPaused(!isPaused);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPaused, setPaused]);

  const handleToggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && shellRef.current?.requestFullscreen) {
        await shellRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore iframe or browser fullscreen restrictions
    }
  };

  const handleExitToArena = () => {
    try {
      onFlushSave?.();
    } catch {
      // ignore flush errors
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
    onExit();
  };

  const applyCssLandscape = enforceLandscape && isPortraitMobile && !allowPortraitOverride;

  const shellContent = (
    <div
      ref={shellRef}
      data-testid="apex-fullscreen-shell"
      data-landscape-fallback={applyCssLandscape ? 'rotated' : 'native'}
      style={
        applyCssLandscape
          ? {
              width: '100dvh',
              height: '100vw',
              transform: 'rotate(90deg)',
              transformOrigin: 'top left',
              left: '100vw',
              top: 0,
            }
          : undefined
      }
      className="fixed inset-0 w-screen h-[100dvh] overflow-hidden touch-none select-none z-[60] bg-[#050811] text-[#F8FAFC] flex flex-col"
    >
      {/* Subtle auto-landscape toggle chip only when CSS rotation fallback is active on portrait mobile */}
      {isPortraitMobile && enforceLandscape && (
        <button
          type="button"
          onClick={() => setAllowPortraitOverride((prev) => !prev)}
          className="fixed top-2 right-2 z-[55] px-2.5 py-1 rounded-lg bg-[#0F172A]/95 border border-[#22D3EE]/40 text-[10px] font-bold text-[#22D3EE] cursor-pointer"
        >
          {allowPortraitOverride ? 'Force Landscape' : 'Landscape Mode'}
        </button>
      )}
      {/* Game Layer Content (Canvas z-0, World z-10, HUD z-20, Modals z-30, Toasts z-40) */}
      <div className="relative flex-1 w-full h-full min-h-0 flex flex-col overflow-hidden">
        {children}
      </div>

      {/* Optional Minimal Top-Left/Corner Pause Trigger if caller doesn't mount its own */}
      {!hideFloatingPauseButton && !isPaused && (
        <button
          type="button"
          onClick={() => setPaused(true)}
          aria-label={`Pause ${gameTitle}`}
          title="Pause & Menu (Esc)"
          className="fixed top-2.5 right-2.5 z-[45] h-10 px-3 rounded-xl bg-[#0F172A]/90 border border-white/15 hover:border-[#22D3EE]/60 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          <Pause className="w-3.5 h-3.5" style={{ color: accentHex }} />
          <span className="hidden sm:inline">Menu (Esc)</span>
        </button>
      )}

      {/* Unified Pause & Exit Overlay (z-50 inside shell) */}
      {isPaused && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${gameTitle} Paused`}
          data-testid="apex-pause-overlay"
          className="fixed inset-0 z-[50] bg-[#050811]/90 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-white/15 shadow-2xl p-6 space-y-5">
            <div className="text-center space-y-1">
              <p
                className="font-mono text-[11px] font-bold uppercase tracking-[0.18em]"
                style={{ color: accentHex }}
              >
                Apex Arena · Paused
              </p>
              <h2 className="font-display text-2xl font-bold text-white">{gameTitle}</h2>
              <p className="text-xs text-[#94A3B8]">
                Your coins, XP, and arena progress are synced automatically on exit.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="apex-pause-resume"
                onClick={() => setPaused(false)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume Game
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                {onToggleAudio && (
                  <button
                    type="button"
                    onClick={onToggleAudio}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0B1120] border border-white/15 hover:border-[#22D3EE]/50 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {audioEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#22D3EE]" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                    Audio: {audioEnabled ? 'On' : 'Muted'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleToggleBrowserFullscreen()}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0B1120] border border-white/15 hover:border-[#22D3EE]/50 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isBrowserFullscreen ? (
                    <Minimize2 className="w-4 h-4 text-[#22D3EE]" />
                  ) : (
                    <Maximize2 className="w-4 h-4 text-[#22D3EE]" />
                  )}
                  {isBrowserFullscreen ? 'Exit Fullscreen' : 'Browser Fullscreen'}
                </button>
              </div>

              {controlsHelp.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowControlsHelp((s) => !s)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#0B1120] border border-white/15 hover:border-[#22D3EE]/50 text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4 text-[#22D3EE]" />
                  {showControlsHelp ? 'Hide Controls Help' : 'Controls Help'}
                </button>
              )}

              {showControlsHelp && controlsHelp.length > 0 && (
                <div className="rounded-xl bg-[#070B14] border border-white/10 p-3 space-y-1.5 max-h-40 overflow-y-auto">
                  {controlsHelp.map((item) => (
                    <div
                      key={item.keys}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <kbd className="px-2 py-0.5 rounded bg-[#0F172A] border border-white/15 font-mono text-[11px] font-bold text-[#22D3EE] shrink-0">
                        {item.keys}
                      </kbd>
                      <span className="text-slate-300 text-right">{item.action}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                data-testid="apex-pause-exit"
                onClick={handleExitToArena}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Return to Apex Arena
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') {
    return shellContent;
  }

  return createPortal(shellContent, document.body);
}
