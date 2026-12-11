import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  Command,
  Focus,
  Gamepad2,
  GitPullRequest,
  MessageSquare,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { MASTERY_CHAPTERS_48, VERIFIED_MENTORS } from '../data/prepskm2Data';
import { playClick, playNav } from '../utils/soundEffects';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Learn & PYQs' | 'Arena Games' | 'Chapters (48)' | 'Mentors' | 'Quick Actions';
  title: string;
  subtitle: string;
  keywords: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette() {
  const navigate = useNavigate();
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    toggleZenMode,
  } = usePrepskm2();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      const id = window.requestAnimationFrame(() => inputRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    }
  }, [commandPaletteOpen]);

  const allItems = useMemo<PaletteAction[]>(() => {
    const go = (path: string) => {
      playNav();
      setCommandPaletteOpen(false);
      navigate(path);
    };

    const navItems: PaletteAction[] = [
      {
        id: 'nav-home',
        group: 'Navigation',
        title: 'Home — Prepskm 2.0 Study OS',
        subtitle: 'Hero, Daily Trifecta, Tabbed Study Deck & 5-Space Quick Launch',
        keywords: 'dashboard home formula percentile rank trifecta',
        icon: Command,
        run: () => go('/'),
      },
      {
        id: 'nav-learn',
        group: 'Navigation',
        title: 'Learn & PYQs Hub',
        subtitle: 'Concept-Mapped PYQs, 2027 High-Yield Predictor & NCERT-to-PYQ Mapper',
        keywords: 'learn pyq concept predictor 2027 ncert hindi bilingual',
        icon: BookOpen,
        run: () => go('/learn'),
      },
      {
        id: 'nav-more',
        group: 'Navigation',
        title: 'More — Guess Papers & Nested Folders',
        subtitle: 'Open Guess Paper folder, nested study folders & curated exam PDFs',
        keywords: 'more guess paper nested folder pdf vault files',
        icon: BookOpenCheck,
        run: () => go('/more'),
      },
      {
        id: 'nav-cbt',
        group: 'Navigation',
        title: 'NTA CBT Mock Test Engine',
        subtitle: 'Custom 10Q/25Q/45Q generator, authentic +4/-1 mode & Tilt diagnostics',
        keywords: 'cbt mock test nta jee neet tilt detector time sink sm2',
        icon: ClipboardCheck,
        run: () => go('/cbt-mocks'),
      },
      {
        id: 'nav-tukka-lab',
        group: 'Navigation',
        title: 'Scientific Tukka Lab & Street-Smart Exam Suite',
        subtitle: '50-50 Elimination, Solve Without Solving, Ego-Trap Skip & Desi Mnemonic Vault',
        keywords: 'tukka elimination shortcut dimensional analysis skip skill mnemonic jee neet',
        icon: Target,
        run: () => go('/tukka-lab'),
      },
      {
        id: 'nav-social',
        group: 'Navigation',
        title: 'Study Squads, Co-Op Streaks & 1v1 Duels',
        subtitle: 'Zero-moderation @handle QR friends, Silent Study Rooms & Sunday Live Global Mocks',
        keywords: 'social friends squad duel 1v1 streak nudge qr handle global mock',
        icon: Users,
        run: () => go('/social'),
      },
      {
        id: 'nav-contribute',
        group: 'Navigation',
        title: 'Topper UGC Portal — Contribute Notes & Shortcuts',
        subtitle: 'GitHub-for-Exams KaTeX linter, formula sheets & peer-verified trick pins',
        keywords: 'contribute ugc topper notes katex shortcut github open source free',
        icon: GitPullRequest,
        run: () => go('/contribute'),
      },
      {
        id: 'nav-community',
        group: 'Navigation',
        title: 'Live Peer Community & JoSAA/MCC Counselling',
        subtitle: 'Exam rooms (#jee-2027, #neet-2027), Study Peers & Rank-to-College Cut-offs',
        keywords: 'community peers doubts josaa mcc counselling iit nit aiims cutoffs',
        icon: MessageSquare,
        run: () => go('/community'),
      },
      {
        id: 'nav-workspace',
        group: 'Navigation',
        title: 'Study Workspace — Focus, Mastery & 72h Survival Boosters',
        subtitle: '10s Formula Duels, Pomodoro Sound Mixer, 5-Stage Mastery, Anki/Notion Export & Predictor',
        keywords: 'workspace focus pomodoro timer mastery tracker percentile predictor survival anki notion',
        icon: TrendingUp,
        run: () => go('/workspace'),
      },
      {
        id: 'nav-arena',
        group: 'Navigation',
        title: 'Apex Arena — 4 Flagship Study Games',
        subtitle: '3D Study Empire Builder, Chemistry Lab Escape, Formula Runner & Concept Tower Defense',
        keywords: 'arena games empire builder chemistry escape formula runner tower defense',
        icon: Gamepad2,
        run: () => go('/arena'),
      },
    ];

    const learnItems: PaletteAction[] = [
      {
        id: 'learn-predictor',
        group: 'Learn & PYQs',
        title: '2027 High-Yield Chapter Predictor',
        subtitle: 'Recharts weightage chart & Priority 1/2/3 roadmap for JEE & NEET 2027',
        keywords: '2027 predictor high yield weightage priority tier chart',
        icon: TrendingUp,
        run: () => go('/learn?tab=predictor'),
      },
      {
        id: 'learn-ncert',
        group: 'Learn & PYQs',
        title: 'NCERT-to-PYQ Split-Pane Mapper',
        subtitle: 'Click highlighted Class 11/12 NCERT lines to solve exact linked PYQs',
        keywords: 'ncert to pyq mapper biology chemistry physics highlight lines',
        icon: BookOpenCheck,
        run: () => go('/learn?tab=ncert'),
      },
    ];

    const quickItems: PaletteAction[] = [
      {
        id: 'act-zen',
        group: 'Quick Actions',
        title: 'Enter Zen Focus Mode',
        subtitle: 'Hide sidebars & distractions — keep only Focus Timer + Scratchpad',
        keywords: 'zen study mode distraction free focus pomodoro scratchpad',
        icon: Focus,
        run: () => {
          playClick();
          setCommandPaletteOpen(false);
          toggleZenMode();
        },
      },
      {
        id: 'act-copilot',
        group: 'Quick Actions',
        title: 'Wake Hello Buddy Voice Assistant',
        subtitle: 'Hands-free voice control, doubts, navigation & live coaching',
        keywords: 'prepsbot buddy voice copilot gemini doubt hint',
        icon: Sparkles,
        run: () => {
          playClick();
          setCommandPaletteOpen(false);
          window.dispatchEvent(new CustomEvent('buddy:wake', { detail: { source: 'command-palette' } }));
        },
      },
    ];

    const mentorItems: PaletteAction[] = VERIFIED_MENTORS.map((m) => ({
      id: `mentor-${m.id}`,
      group: 'Mentors',
      title: `${m.name} — ${m.collegeBadge}`,
      subtitle: `${m.airLabel} · ${m.headline}`,
      keywords: `${m.name} ${m.collegeBadge} ${m.examFocus} ${m.specialties.join(' ')}`,
      icon: Users,
      run: () => go(`/mentors?mentor=${encodeURIComponent(m.id)}`),
    }));

    const chapterItems: PaletteAction[] = MASTERY_CHAPTERS_48.map((ch) => ({
      id: `ch-${ch.id}`,
      group: 'Chapters (48)',
      title: ch.name,
      subtitle: `${ch.subject} · ${ch.classLevel} · ${ch.weightageMarks} Marks Weightage`,
      keywords: `${ch.name} ${ch.subject} ${ch.classLevel} ${ch.exams.join(' ')}`,
      icon: BookOpen,
      run: () => go(`/learn?tab=pyqs&chapter=${encodeURIComponent(ch.name)}`),
    }));

    return [...quickItems, ...navItems, ...learnItems, ...mentorItems, ...chapterItems];
  }, [navigate, setCommandPaletteOpen, toggleZenMode]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    const terms = q.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle} ${item.keywords} ${item.group}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .slice(0, 18);
  }, [allItems, deferredQuery]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [deferredQuery]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {commandPaletteOpen && (
        <>
          <div
            key="command-palette-backdrop"
            aria-hidden="true"
            className="fixed inset-0 z-[9998] bg-[#050811]/88 backdrop-blur-md"
            onClick={() => setCommandPaletteOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Global command palette"
            className="fixed inset-0 z-[9999] flex items-start justify-center pt-[12vh] px-4 pointer-events-none"
            onClick={(e) => {
              if (e.target === e.currentTarget) setCommandPaletteOpen(false);
            }}
          >
            <motion.div
              key="command-palette-card"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
              className="pointer-events-auto bg-[#0F172A] border border-[#22D3EE]/25 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] w-full max-w-xl overflow-hidden"
            >
              <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
                <Search className="w-4 h-4 text-[#22D3EE] shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSelectedIndex((idx) => Math.min(Math.max(0, filtered.length - 1), idx + 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelectedIndex((idx) => Math.max(0, idx - 1));
                    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                      e.preventDefault();
                      filtered[selectedIndex].run();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setCommandPaletteOpen(false);
                    }
                  }}
                  placeholder="Search chapters, PYQs, 2027 Predictor, CBT mocks, mentors, counselling..."
                  className="flex-1 bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#94A3B8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(false)}
                  aria-label="Close command palette"
                  className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#162033]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#94A3B8]">
                    No chapters, PYQs, or tools match &ldquo;{query}&rdquo;.
                  </div>
                ) : (
                  filtered.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === selectedIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={item.run}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                          active
                            ? 'bg-[#22D3EE] text-[#070B14]'
                            : 'text-[#F8FAFC] hover:bg-[#162033]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-[#070B14]' : 'text-[#22D3EE]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{item.title}</p>
                            <p
                              className={`text-xs truncate ${
                                active ? 'text-[#070B14]/80' : 'text-[#94A3B8]'
                              }`}
                            >
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-mono shrink-0 ${
                            active ? 'text-[#070B14]/80' : 'text-[#94A3B8]'
                          }`}
                        >
                          {item.group}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2.5 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-[#94A3B8] font-mono">
                <span>↑↓ Navigate · Enter Open · Esc Close</span>
                <span>Prepskm Search</span>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
