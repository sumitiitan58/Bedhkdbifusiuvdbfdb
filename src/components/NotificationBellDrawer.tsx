import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  Flame,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { usePlatformData } from '../context/PlatformDataContext';
import { extractMistakeEntries } from '../utils/testAnalysisEngine';
import { GLOBAL_EXAM_FORM_RADAR } from '../data/globalBlueprintData';
import { playClick } from '../utils/soundEffects';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  to: string;
  category: 'fsrs' | 'global-mock' | 'streak' | 'radar';
  timeLabel: string;
}

const READ_IDS_KEY = 'prepskm_notifications_read_v1';

export function NotificationBellDrawer() {
  const { attempts, questions, resolvedMistakeIds, activeStudyDates } = usePlatformData();
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(READ_IDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const notifications = useMemo<NotificationItem[]>(() => {
    const unresolvedCount = extractMistakeEntries(attempts, questions).filter(
      (m) => !resolvedMistakeIds.includes(m.questionId)
    ).length;

    const nextSunday = new Date();
    const daysUntilSun = (7 - nextSunday.getDay()) % 7 || 7;
    const nextExam = GLOBAL_EXAM_FORM_RADAR[0];

    const list: NotificationItem[] = [
      {
        id: 'notif-sunday-global-mock',
        title: 'Sunday Live Global Mock Window',
        body: `Next timezone-friendly Global CBT Mock opens in ${daysUntilSun} day${daysUntilSun === 1 ? '' : 's'} (JEE · NEET · Digital SAT · AP).`,
        to: '/social',
        category: 'global-mock',
        timeLabel: 'Weekly Live',
      },
      {
        id: 'notif-tukka-lab',
        title: 'Scientific Tukka & Option-Trap Lab Ready',
        body: 'Practice 20-second 50-50 elimination, Skip-Skill Ego-Traps, and Reverse-Feynman mastery drills.',
        to: '/tukka-lab',
        category: 'streak',
        timeLabel: 'New',
      },
    ];

    if (unresolvedCount > 0) {
      list.unshift({
        id: `notif-fsrs-${unresolvedCount}`,
        title: `${unresolvedCount} FSRS Mistake Card${unresolvedCount === 1 ? '' : 's'} Due`,
        body: 'Clear your auto-logged wrong & skipped items in a 15-min targeted recovery drill.',
        to: '/mistakes',
        category: 'fsrs',
        timeLabel: 'Action Due',
      });
    }

    if (activeStudyDates.length > 0) {
      list.push({
        id: `notif-streak-${activeStudyDates.length}`,
        title: `365-Day Consistency Heatmap Updated`,
        body: `You have ${activeStudyDates.length} logged study day${activeStudyDates.length === 1 ? '' : 's'}. View your streak heatmap & shareable @handle.`,
        to: '/profile',
        category: 'streak',
        timeLabel: 'Synced',
      });
    }

    if (nextExam) {
      list.push({
        id: `notif-radar-${nextExam.id}`,
        title: `Exam Radar: ${nextExam.exam}`,
        body: `${nextExam.milestone} — ${nextExam.region}. Check all global exam countdowns inside Workspace.`,
        to: '/workspace',
        category: 'radar',
        timeLabel: nextExam.status,
      });
    }

    return list;
  }, [activeStudyDates.length, attempts, questions, resolvedMistakeIds]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  const markAllRead = () => {
    playClick();
    const all = notifications.map((n) => n.id);
    setReadIds(all);
    try {
      window.localStorage.setItem(READ_IDS_KEY, JSON.stringify(all));
    } catch {
      // ignore
    }
  };

  const markOneRead = (id: string) => {
    if (readIds.includes(id)) return;
    const next = [...readIds, id];
    setReadIds(next);
    try {
      window.localStorage.setItem(READ_IDS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const renderIcon = (cat: NotificationItem['category']) => {
    switch (cat) {
      case 'fsrs':
        return <Target className="w-4 h-4 text-[#FF7A00] shrink-0" />;
      case 'global-mock':
        return <Trophy className="w-4 h-4 text-[#00D4FF] shrink-0" />;
      case 'radar':
        return <CalendarClock className="w-4 h-4 text-emerald-400 shrink-0" />;
      default:
        return <Flame className="w-4 h-4 text-amber-400 shrink-0" />;
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="navbar-notification-bell"
        aria-label="Open notifications"
        aria-expanded={open}
        onClick={() => {
          playClick();
          setOpen((o) => !o);
        }}
        className="relative inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-300/80 dark:border-slate-400/[0.16] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-[#94A3B8] hover:border-blue-500/50 dark:hover:border-[#00D4FF]/50 hover:text-slate-950 dark:hover:text-white transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF7A00] text-[#060A14] font-mono text-[10px] font-extrabold flex items-center justify-center tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications drawer"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#0B1120] border border-slate-200/90 dark:border-slate-700/80 shadow-2xl overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-[#00D4FF]" />
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Study Notifications</h3>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-blue-600 dark:text-[#00D4FF] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark read
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {notifications.map((item) => {
              const isUnread = !readIds.includes(item.id);
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  onClick={() => {
                    markOneRead(item.id);
                    setOpen(false);
                  }}
                  className={`block px-4 py-3 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors ${
                    isUnread ? 'bg-blue-50/70 dark:bg-[#2563EB]/8' : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5">{renderIcon(item.category)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.title}</p>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {item.timeLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.body}</p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
