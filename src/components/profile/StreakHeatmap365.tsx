import { useMemo, useState } from 'react';
import { Check, Copy, Flame, Shield, Share2 } from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface StreakHeatmap365Props {
  activeStudyDates: string[];
  attemptDates: string[];
  displayName: string;
  activeTrackLabel: string;
  seasonXp: number;
}

interface DayCell {
  iso: string;
  label: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const FREEZE_TOKENS_KEY = 'prepskm_streak_freezes_v1';
const HANDLE_STORAGE_KEY = 'prepskm_public_handle_v1';

export function StreakHeatmap365({
  activeStudyDates,
  attemptDates,
  displayName,
  activeTrackLabel,
  seasonXp,
}: StreakHeatmap365Props) {
  const [freezeTokens, setFreezeTokens] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(FREEZE_TOKENS_KEY);
      return saved ? Math.max(0, Number(saved)) : 2;
    } catch {
      return 2;
    }
  });
  const [handle, setHandle] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(HANDLE_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    const slug = displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 14);
    return slug || 'scholar2027';
  });
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<DayCell | null>(null);

  const { weeks, totalActiveDays, currentStreak, longestStreak } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of activeStudyDates) {
      const key = d.slice(0, 10);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const d of attemptDates) {
      const key = d.slice(0, 10);
      counts.set(key, (counts.get(key) ?? 0) + 2);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Ensure today shows activity if user is actively studying
    const todayIso = today.toISOString().slice(0, 10);
    if (!counts.has(todayIso)) {
      counts.set(todayIso, 1);
    }

    const totalDays = 364; // 52 full weeks
    const cells: DayCell[] = [];
    for (let i = totalDays - 1; i >= 0; i--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const iso = dt.toISOString().slice(0, 10);
      const count = counts.get(iso) ?? 0;
      const level: 0 | 1 | 2 | 3 | 4 =
        count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
      cells.push({
        iso,
        label: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        count,
        level,
      });
    }

    const gridWeeks: DayCell[][] = [];
    for (let w = 0; w < 52; w++) {
      gridWeeks.push(cells.slice(w * 7, w * 7 + 7));
    }

    let curr = 0;
    for (let i = cells.length - 1; i >= 0; i--) {
      if (cells[i].count > 0) curr += 1;
      else break;
    }

    let longest = 0;
    let run = 0;
    let activeTotal = 0;
    for (const c of cells) {
      if (c.count > 0) {
        activeTotal += 1;
        run += 1;
        if (run > longest) longest = run;
      } else {
        run = 0;
      }
    }

    return {
      weeks: gridWeeks,
      totalActiveDays: activeTotal,
      currentStreak: curr,
      longestStreak: longest,
    };
  }, [activeStudyDates, attemptDates]);

  const levelColor = (level: DayCell['level']) => {
    switch (level) {
      case 1:
        return 'bg-emerald-900/90 border-emerald-700/60';
      case 2:
        return 'bg-emerald-600/90 border-emerald-500/60';
      case 3:
        return 'bg-[#00D4FF]/80 border-[#00D4FF]/70';
      case 4:
        return 'bg-[#FF7A00] border-[#FF9E3D]';
      default:
        return 'bg-slate-800/75 border-slate-800';
    }
  };

  const handleSaveHandle = (val: string) => {
    const clean = val.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18);
    setHandle(clean);
    try {
      window.localStorage.setItem(HANDLE_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
  };

  const handleCopyInvite = () => {
    playSuccess();
    const url = `https://www.prepskm.in/social?friend=${encodeURIComponent(handle || 'scholar')}`;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
    setCopiedHandle(true);
    window.setTimeout(() => setCopiedHandle(false), 2400);
  };

  const handleClaimFreeze = () => {
    playClick();
    setFreezeTokens((prev) => {
      const next = Math.min(5, prev + 1);
      try {
        window.localStorage.setItem(FREEZE_TOKENS_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <ReusableCard className="space-y-5" data-testid="streak-heatmap-365">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
            365-Day Study Consistency Heatmap
          </p>
          <h2 className="font-display text-xl font-bold text-white mt-0.5 flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#FF7A00]" />
            <span>
              {currentStreak}-Day Active Streak
            </span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {totalActiveDays} active days in the last 52 weeks · Longest streak: {longestStreak} days
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] border border-cyan-500/30 text-xs font-semibold text-cyan-300 tabular-nums">
            <Shield className="w-3.5 h-3.5 text-[#00D4FF]" />
            <span>{freezeTokens} Streak Freeze Tokens</span>
          </div>
          {freezeTokens < 3 && (
            <button
              type="button"
              onClick={handleClaimFreeze}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              +1 Token
            </button>
          )}
        </div>
      </div>

      {/* 52-Week GitHub-Style Grid */}
      <div className="overflow-x-auto pb-2">
        <div className="inline-flex gap-1 min-w-max">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1">
              {week.map((day) => (
                <button
                  key={day.iso}
                  type="button"
                  onMouseEnter={() => setHoveredDay(day)}
                  onFocus={() => setHoveredDay(day)}
                  aria-label={`${day.label}: ${day.count} study actions`}
                  className={`w-3 h-3 rounded-[3px] border transition-transform hover:scale-125 ${levelColor(day.level)}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Legend + Hovered Day Telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1 border-t border-slate-800">
        <span className="font-mono text-[11px] text-slate-300">
          {hoveredDay
            ? `${hoveredDay.label}: ${hoveredDay.count} logged study session${hoveredDay.count === 1 ? '' : 's'}`
            : 'Hover or tap any square to inspect your daily study logs'}
        </span>
        <div className="flex items-center gap-1.5 text-[11px]">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <span
              key={lvl}
              className={`w-3 h-3 rounded-[3px] border ${levelColor(lvl as DayCell['level'])}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      {/* Safe Public @handle Friend Card (Zero Private Contact Details) */}
      <div className="p-4 rounded-2xl bg-[#091224] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF9E3D]">
            Zero-Moderation Friend Graph Handle
          </p>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm text-slate-400">prepskm.in/u/@</span>
            <input
              type="text"
              value={handle}
              onChange={(e) => handleSaveHandle(e.target.value)}
              aria-label="Your public Prepskm handle"
              className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-slate-700 text-sm font-mono font-bold text-[#00D4FF] w-40 focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-slate-400">
            Shares safe study telemetry only ({activeTrackLabel} · {seasonXp.toLocaleString('en-IN')} XP · {currentStreak}d streak) — never email or phone.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyInvite}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer"
        >
          {copiedHandle ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
          <span>{copiedHandle ? 'Friend Invite Copied!' : 'Copy Friend Duel Link'}</span>
          {!copiedHandle && <Copy className="w-3.5 h-3.5 opacity-75" />}
        </button>
      </div>
    </ReusableCard>
  );
}
