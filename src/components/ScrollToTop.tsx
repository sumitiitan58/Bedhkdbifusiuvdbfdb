import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Resets window and inner scrollable layout containers to the top
 * on every route or query-param navigation, while preserving #hash anchor jumps.
 */
export function ScrollToTop() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    if (hash) return;

    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;

      const scrollContainer =
        document.getElementById('app-scroll-container') ??
        document.querySelector<HTMLElement>('main[data-scroll-root="true"]') ??
        document.querySelector<HTMLElement>('main');

      if (scrollContainer && scrollContainer.scrollTop > 0) {
        scrollContainer.scrollTop = 0;
      }
    };

    resetScroll();
    const rafId = window.requestAnimationFrame(resetScroll);
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, search, hash]);

  return null;
}
