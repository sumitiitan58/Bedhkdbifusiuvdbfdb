import { useState } from 'react';
import { BookMarked, CheckSquare, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import {
  JEE_2027_PCM_COUNTS,
  JEE_2027_PCM_KEY_NOTES,
  type Jee2027ExamScope,
} from '../../data/jee2027PcmSyllabus';
import { playClick } from '../../utils/soundEffects';

export type ScopeFilterValue = 'all' | Jee2027ExamScope;

interface Jee2027SyllabusHeaderProps {
  completedCount: number;
  activeScopeFilter: ScopeFilterValue;
  onScopeFilterChange: (next: ScopeFilterValue) => void;
  showAdvFilter: boolean;
}

export function Jee2027SyllabusHeader({
  completedCount,
  activeScopeFilter,
  onScopeFilterChange,
  showAdvFilter,
}: Jee2027SyllabusHeaderProps) {
  const [notesOpen, setNotesOpen] = useState(true);
  const progressPct = Math.round((completedCount / JEE_2027_PCM_COUNTS.total) * 100);

  return (
    <ReusableCard
      data-testid="jee-2027-syllabus-banner"
      padding="sm"
      className="space-y-3.5 border-blue-500/25 dark:border-sky-400/25"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
              <BookMarked className="w-3.5 h-3.5" />
              JEE 2027 Complete PCM Master Syllabus
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              Total {JEE_2027_PCM_COUNTS.total} Chapters (Physics: {JEE_2027_PCM_COUNTS.physics} | Chemistry:{' '}
              {JEE_2027_PCM_COUNTS.chemistry} | Maths: {JEE_2027_PCM_COUNTS.mathematics})
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Clean chapter structure ready for your uploaded PDFs, formula sheets &amp; DPPs. Tick chapters as you finish them.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            data-testid="jee-syllabus-progress-pill"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"
          >
            <CheckSquare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {completedCount}/{JEE_2027_PCM_COUNTS.total} Done ({progressPct}%)
            </span>
          </div>

          <button
            type="button"
            data-testid="toggle-jee-key-notes"
            aria-expanded={notesOpen}
            onClick={() => {
              playClick();
              setNotesOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Key Notes ({JEE_2027_PCM_KEY_NOTES.length})</span>
            {notesOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {showAdvFilter && (
        <div
          role="group"
          aria-label="Filter chapters by exam scope"
          className="flex flex-wrap items-center gap-1.5 pt-1"
        >
          {(
            [
              { id: 'all', label: 'All Scopes' },
              { id: 'Main + Adv', label: 'Main + Adv' },
              { id: 'Adv Only', label: 'Adv Only' },
              { id: 'Foundation + Adv', label: 'Foundation + Adv' },
            ] as Array<{ id: ScopeFilterValue; label: string }>
          ).map((item) => {
            const active = activeScopeFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  playClick();
                  onScopeFilterChange(item.id);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-slate-100/80 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-blue-500/60'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {notesOpen && (
        <div
          data-testid="jee-2027-key-notes-list"
          className="pt-3 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {JEE_2027_PCM_KEY_NOTES.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-amber-500/25 bg-amber-50/70 dark:bg-amber-950/20 px-3.5 py-2.5 space-y-1"
            >
              <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                {item.topic}
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {item.note}
              </p>
            </div>
          ))}
        </div>
      )}
    </ReusableCard>
  );
}
