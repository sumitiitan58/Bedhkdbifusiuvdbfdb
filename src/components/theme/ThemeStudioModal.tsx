import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Palette, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { ThemeSelectorGrid } from './ThemeSelectorGrid';
import { playClick } from '../../utils/soundEffects';

export function ThemeStudioModal() {
  const { isThemeStudioOpen, closeThemeStudio, activeThemeConfig, canCustomizeAppearance } = useTheme();

  useEffect(() => {
    if (!isThemeStudioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeThemeStudio();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isThemeStudioOpen, closeThemeStudio]);

  if (!canCustomizeAppearance) return null;

  return (
    <AnimatePresence>
      {isThemeStudioOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="theme-studio-title"
          data-testid="theme-studio-modal"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={closeThemeStudio}
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
          />

          {/* Modal Surface */}
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-4xl max-h-[88vh] flex flex-col preps-surface-card overflow-hidden"
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-4 px-5 py-4 shrink-0"
              style={{ borderBottom: 'var(--border-width) solid var(--border-color)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-9 h-9 flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                    borderRadius: 'var(--radius-btn)',
                    border: 'var(--border-width) solid var(--border-color)',
                  }}
                >
                  <Palette className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="theme-studio-title"
                    className="font-display text-lg sm:text-xl font-bold preps-text-primary truncate"
                  >
                    Prepskm Theme Studio
                  </h2>
                  <p className="text-xs preps-text-secondary truncate">
                    16 full-site visual identities · Currently using{' '}
                    <strong className="preps-text-primary">{activeThemeConfig.name}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  closeThemeStudio();
                }}
                aria-label="Close Theme Studio"
                data-testid="close-theme-studio-btn"
                className="inline-flex items-center justify-center w-9 h-9 preps-btn-secondary shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5">
              <ThemeSelectorGrid compact />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
