import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Gamepad2,
  Pencil,
  Plus,
  Presentation,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { usePlatformData } from '../../context/PlatformDataContext';
import {
  WEEK_DAYS,
  formatScheduleDurationBadge,
  getCurrentWeekRangeLabel,
  getTodayWeeklyDay,
} from '../../utils/weeklySchedule';
import { playClick, playNav } from '../../utils/soundEffects';
import type { WeeklyDay, WeeklyScheduleItem } from '../../types';

const HERO_SHORTCUTS = [
  { id: 'pyqs', label: 'PYQs', to: '/materials', icon: BookOpen },
  { id: 'mock', label: 'Mock Test', to: '/cbt-mocks', icon: ClipboardCheck },
  { id: 'tukka', label: 'Tukka Lab', to: '/tukka-lab', icon: Zap },
  { id: 'arena', label: 'Apex Arena', to: '/arena', icon: Gamepad2 },
] as const;

const DURATION_OPTIONS = [
  { value: 30, label: '30m' },
  { value: 45, label: '45m' },
  { value: 60, label: '1 hr' },
  { value: 90, label: '1h 30m' },
  { value: 120, label: '2 hrs' },
];

/** Normalizes 24h ("18:30") or loose strings into consistent 12h ("06:30 PM"). */
function normalizeTo12hTime(raw: string): string {
  const trimmed = raw.trim();
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    let h = parseInt(match24[1], 10);
    const m = match24[2];
    if (h >= 0 && h <= 23) {
      const period = h >= 12 ? 'PM' : 'AM';
      h = h % 12 || 12;
      return `${String(h).padStart(2, '0')}:${m} ${period}`;
    }
  }
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (match12) {
    const h = Math.min(12, Math.max(1, parseInt(match12[1], 10)));
    return `${String(h).padStart(2, '0')}:${match12[2]} ${match12[3].toUpperCase()}`;
  }
  return trimmed || '06:30 PM';
}

export function HeroWeeklyScheduleCard() {
  const { progress, toggleWeeklyTask, addWeeklyTask, updateWeeklyTask, deleteWeeklyTask } =
    usePlatformData();
  const [selectedDay, setSelectedDay] = useState<WeeklyDay>(() => getTodayWeeklyDay());
  const [addingSlot, setAddingSlot] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTime, setNewTime] = useState('06:30 PM');
  const [newSubject, setNewSubject] = useState('Physics');
  const [newTopic, setNewTopic] = useState('');
  const [newDuration, setNewDuration] = useState<number>(60);

  const weekRangeLabel = useMemo(() => getCurrentWeekRangeLabel(), []);
  const allItems = progress.weeklySchedule ?? [];

  const dayItems = useMemo(
    () => allItems.filter((item) => item.day === selectedDay),
    [allItems, selectedDay]
  );

  // Determine the first uncompleted item in the selected day to tag as "Next"
  const firstPendingId = useMemo(
    () => dayItems.find((item) => !item.completed)?.id ?? null,
    [dayItems]
  );

  const openAddForm = () => {
    setEditingId(null);
    setNewTime('06:30 PM');
    setNewSubject('Physics');
    setNewTopic('');
    setNewDuration(60);
    setAddingSlot(true);
  };

  const openEditForm = (item: WeeklyScheduleItem) => {
    setEditingId(item.id);
    setNewTime(normalizeTo12hTime(item.timeSlot));
    setNewSubject(item.subject);
    setNewTopic(item.topic);
    setNewDuration(item.durationMinutes || 60);
    setAddingSlot(true);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    playClick();
    const formattedTime = normalizeTo12hTime(newTime);
    if (editingId) {
      updateWeeklyTask(editingId, {
        timeSlot: formattedTime,
        subject: newSubject.trim() || 'Study',
        topic: newTopic.trim().slice(0, 80),
        durationMinutes: newDuration,
      });
    } else {
      addWeeklyTask({
        day: selectedDay,
        timeSlot: formattedTime,
        subject: newSubject.trim() || 'Study',
        topic: newTopic.trim().slice(0, 80),
        durationMinutes: newDuration,
        completed: false,
        priority: 'Normal',
      });
    }
    setNewTopic('');
    setEditingId(null);
    setAddingSlot(false);
  };

  const renderStatusPill = (item: WeeklyScheduleItem) => {
    const isWhiteboard = /whiteboard|ai/i.test(`${item.subject} ${item.topic}`);

    if (item.completed) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold shrink-0"
          style={{
            borderRadius: 'var(--radius-badge)',
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--text-on-accent)',
            border: '1.5px solid var(--border-color)',
          }}
        >
          <Check className="w-3 h-3 stroke-[3]" />
          Done
        </span>
      );
    }

    if (item.id === firstPendingId) {
      return (
        <span
          className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold shrink-0"
          style={{
            borderRadius: 'var(--radius-badge)',
            backgroundColor: 'var(--accent-primary)',
            color: 'var(--text-on-accent)',
            border: '1.5px solid var(--border-color)',
          }}
        >
          Next
        </span>
      );
    }

    if (isWhiteboard) {
      return (
        <Link
          to="/preps-ai"
          onClick={(ev) => {
            ev.stopPropagation();
            playNav();
          }}
          title="Open Preps AI Whiteboard"
          aria-label={`Launch whiteboard for ${item.topic}`}
          className="inline-flex items-center justify-center w-7 h-7 shrink-0 transition-transform hover:scale-105"
          style={{
            borderRadius: 'var(--radius-badge)',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--text-accent)',
          }}
        >
          <Presentation className="w-3.5 h-3.5" />
        </Link>
      );
    }

    return (
      <span
        className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-bold tabular-nums shrink-0 preps-bot-tile-muted"
        style={{
          borderRadius: 'var(--radius-badge)',
          backgroundColor: 'var(--surface-subtle)',
          border: '1px solid var(--border-color)',
        }}
      >
        {formatScheduleDurationBadge(item.durationMinutes)}
      </span>
    );
  };

  return (
    <div
      data-testid="hero-weekly-schedule-card"
      className="relative preps-bot-card p-5 sm:p-6 overflow-hidden space-y-4"
    >
      {/* Card Header: Title + Dynamic Week Date Pill + Quick Add */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold preps-bot-text tracking-tight truncate">
            Weekly Schedule
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playClick();
              if (addingSlot) {
                setAddingSlot(false);
                setEditingId(null);
              } else {
                openAddForm();
              }
            }}
            aria-label={addingSlot ? 'Close schedule editor' : 'Add schedule slot'}
            title="Add study block"
            className="inline-flex items-center justify-center h-8 w-8 preps-bot-tile cursor-pointer"
          >
            {addingSlot ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          </button>
          <span
            data-testid="weekly-schedule-date-range"
            className="inline-flex items-center px-3 py-1.5 preps-bot-tile text-xs font-mono font-bold whitespace-nowrap"
          >
            {weekRangeLabel}
          </span>
        </div>
      </div>

      {/* 7-Day Selector Strip */}
      <div
        role="tablist"
        aria-label="Weekly schedule days"
        className="grid grid-cols-7 gap-1 p-1.5 preps-surface-subcard"
        style={{ borderRadius: 'var(--radius-btn)' }}
      >
        {WEEK_DAYS.map((day) => {
          const active = selectedDay === day;
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`schedule-day-${day.toLowerCase()}`}
              onClick={() => {
                playClick();
                setSelectedDay(day);
              }}
              className="py-1.5 px-1 text-xs font-bold transition-all cursor-pointer text-center"
              style={{
                borderRadius: 'var(--radius-badge)',
                backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                color: active ? 'var(--text-on-accent)' : 'var(--text-secondary)',
                boxShadow: active ? 'var(--shadow-btn)' : 'none',
              }}
            >
              {day}
            </button>
          );
        })}
      </div>

      {/* Inline Add / Edit Form with Duration Selector (UX-05) */}
      {addingSlot && (
        <form onSubmit={handleSaveSlot} className="p-3 preps-bot-tile space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              placeholder="06:30 PM"
              aria-label="Time slot"
              className="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono preps-surface-subcard focus:outline-none"
            />
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Physics"
              aria-label="Subject"
              className="sm:col-span-3 px-2.5 py-1.5 text-xs font-semibold preps-surface-subcard focus:outline-none"
            />
            <select
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              aria-label="Duration"
              className="sm:col-span-2 px-2 py-1.5 text-xs font-mono preps-surface-subcard focus:outline-none"
            >
              {DURATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder={`Add ${selectedDay} study target...`}
              aria-label="Study topic"
              className="col-span-2 sm:col-span-4 px-2.5 py-1.5 text-xs preps-surface-subcard focus:outline-none"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAddingSlot(false);
                setEditingId(null);
              }}
              className="px-2.5 py-1 text-xs font-semibold preps-bot-tile-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 text-xs font-bold preps-btn-primary cursor-pointer"
            >
              {editingId ? 'Save Changes' : `Add to ${selectedDay}`}
            </button>
          </div>
        </form>
      )}

      {/* Daily Study Slots List (Consistent 12h Time, 2-line wrap, Edit & Delete CRUD) */}
      <div className="space-y-2.5" data-testid="weekly-schedule-list">
        {dayItems.length === 0 ? (
          <div className="p-4 preps-bot-tile text-center space-y-2">
            <p className="text-xs preps-bot-tile-muted">
              No study blocks planned for {selectedDay} yet.
            </p>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold preps-btn-primary cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add {selectedDay} Slot
            </button>
          </div>
        ) : (
          dayItems.slice(0, 5).map((item) => (
            <div
              key={item.id}
              data-testid={`schedule-slot-${item.id}`}
              className="group flex items-center justify-between gap-2.5 px-3.5 py-2.5 preps-bot-tile"
            >
              <button
                type="button"
                onClick={() => {
                  playClick();
                  toggleWeeklyTask(item.id);
                }}
                className="flex-1 min-w-0 text-left flex items-start gap-2 text-xs sm:text-[13px] cursor-pointer"
              >
                <span className="font-mono font-bold tabular-nums shrink-0 opacity-85 pt-0.5">
                  {normalizeTo12hTime(item.timeSlot)}
                </span>
                <span aria-hidden="true" className="opacity-45 shrink-0 pt-0.5">
                  ·
                </span>
                <span
                  className={`line-clamp-2 font-semibold leading-snug ${
                    item.completed ? 'line-through opacity-75' : ''
                  }`}
                >
                  {item.subject} — {item.topic}
                </span>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {renderStatusPill(item)}
                <button
                  type="button"
                  aria-label={`Edit ${item.topic}`}
                  title="Edit slot"
                  onClick={(e) => {
                    e.stopPropagation();
                    playClick();
                    openEditForm(item);
                  }}
                  className="p-1 rounded-md opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.topic}`}
                  title="Delete slot"
                  onClick={(e) => {
                    e.stopPropagation();
                    playClick();
                    deleteWeeklyTask(item.id);
                  }}
                  className="p-1 rounded-md opacity-60 hover:opacity-100 hover:text-rose-400 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Quick Shortcuts Row */}
      <div
        data-testid="hero-quick-shortcuts"
        className="pt-3 space-y-2"
        style={{ borderTop: '1px solid var(--bot-card-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold preps-bot-muted">Quick Shortcuts</p>
          <Link
            to="/workspace"
            onClick={() => playNav()}
            className="text-[11px] font-bold hover:underline"
            style={{ color: 'var(--bot-xp-color, var(--text-accent))' }}
          >
            Full Planner →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {HERO_SHORTCUTS.map((sc) => {
            const Icon = sc.icon;
            return (
              <Link
                key={sc.id}
                to={sc.to}
                onClick={() => playNav()}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 preps-bot-tile text-xs font-bold whitespace-nowrap"
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                />
                <span>{sc.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
