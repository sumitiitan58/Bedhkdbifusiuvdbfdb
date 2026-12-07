import type { WeeklyDay, WeeklyScheduleItem } from '../types';

export const WEEK_DAYS: WeeklyDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const WEEK_DAY_LABELS: Record<WeeklyDay, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

const JS_DAY_TO_WEEKLY: WeeklyDay[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getTodayWeeklyDay(date: Date = new Date()): WeeklyDay {
  return JS_DAY_TO_WEEKLY[date.getDay()] ?? 'Mon';
}

export function getCurrentWeekRangeLabel(date: Date = new Date()): string {
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);

  const monMonth = SHORT_MONTHS[monday.getMonth()];
  const sunMonth = SHORT_MONTHS[sunday.getMonth()];

  if (monMonth === sunMonth) {
    return `${monMonth} ${monday.getDate()} – ${sunday.getDate()}`;
  }
  return `${monMonth} ${monday.getDate()} – ${sunMonth} ${sunday.getDate()}`;
}

export function formatScheduleDurationBadge(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe >= 60 && safe % 60 === 0) {
    const hrs = safe / 60;
    return `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
  }
  if (safe >= 60) {
    const hrs = Math.floor(safe / 60);
    const rem = safe % 60;
    return `${hrs}h ${rem}m`;
  }
  return `${safe} min`;
}

export function createDefaultWeeklySchedule(): WeeklyScheduleItem[] {
  return [
    {
      id: 'ws-mon-1',
      day: 'Mon',
      timeSlot: '08:30 AM',
      subject: 'Physics',
      topic: 'Electrostatics PYQs',
      durationMinutes: 90,
      completed: true,
      priority: 'High',
    },
    {
      id: 'ws-mon-2',
      day: 'Mon',
      timeSlot: '11:00 AM',
      subject: 'Chemistry',
      topic: 'Organic DPPs',
      durationMinutes: 60,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-mon-3',
      day: 'Mon',
      timeSlot: '04:00 PM',
      subject: 'NTA CBT',
      topic: 'Mock Test #08',
      durationMinutes: 180,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-mon-4',
      day: 'Mon',
      timeSlot: '08:00 PM',
      subject: 'Maths',
      topic: 'Calculus Whiteboard',
      durationMinutes: 75,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-tue-1',
      day: 'Tue',
      timeSlot: '08:30 AM',
      subject: 'Mathematics',
      topic: 'Definite Integration PYQs',
      durationMinutes: 90,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-tue-2',
      day: 'Tue',
      timeSlot: '11:30 AM',
      subject: 'Physics',
      topic: 'Current Electricity DPP',
      durationMinutes: 60,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-tue-3',
      day: 'Tue',
      timeSlot: '05:00 PM',
      subject: 'Chemistry',
      topic: 'Chemical Bonding NCERT Map',
      durationMinutes: 75,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-wed-1',
      day: 'Wed',
      timeSlot: '08:30 AM',
      subject: 'Chemistry',
      topic: 'Chemical Kinetics Numericals',
      durationMinutes: 90,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-wed-2',
      day: 'Wed',
      timeSlot: '02:00 PM',
      subject: 'Biology',
      topic: 'Genetics Active Recall Diagrams',
      durationMinutes: 90,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-wed-3',
      day: 'Wed',
      timeSlot: '07:30 PM',
      subject: 'Physics',
      topic: 'Formula Clash Speed Sprint',
      durationMinutes: 45,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-thu-1',
      day: 'Thu',
      timeSlot: '08:30 AM',
      subject: 'Physics',
      topic: 'Rotational Motion Torque PYQs',
      durationMinutes: 90,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-thu-2',
      day: 'Thu',
      timeSlot: '12:00 PM',
      subject: 'Mathematics',
      topic: 'Matrices & Determinants DPP',
      durationMinutes: 75,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-thu-3',
      day: 'Thu',
      timeSlot: '06:00 PM',
      subject: 'Chemistry',
      topic: 'GOC & Isomerism Whiteboard',
      durationMinutes: 60,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-fri-1',
      day: 'Fri',
      timeSlot: '08:30 AM',
      subject: 'Chemistry',
      topic: 'Named Reactions Revision',
      durationMinutes: 90,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-fri-2',
      day: 'Fri',
      timeSlot: '04:00 PM',
      subject: 'Physics',
      topic: 'Optics & Modern Physics Sheets',
      durationMinutes: 75,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-fri-3',
      day: 'Fri',
      timeSlot: '08:00 PM',
      subject: 'Maths',
      topic: 'Vectors & 3D Geometry PYQs',
      durationMinutes: 60,
      completed: false,
      priority: 'Normal',
    },
    {
      id: 'ws-sat-1',
      day: 'Sat',
      timeSlot: '09:00 AM',
      subject: 'NTA CBT',
      topic: 'Full-Length Timed Mock Test',
      durationMinutes: 180,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-sat-2',
      day: 'Sat',
      timeSlot: '04:00 PM',
      subject: 'Analysis',
      topic: 'Error Log & Pacing Audit',
      durationMinutes: 90,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-sun-1',
      day: 'Sun',
      timeSlot: '10:00 AM',
      subject: 'Revision',
      topic: 'Mistake Notebook Recovery Drill',
      durationMinutes: 120,
      completed: false,
      priority: 'High',
    },
    {
      id: 'ws-sun-2',
      day: 'Sun',
      timeSlot: '05:00 PM',
      subject: 'Apex Arena',
      topic: 'Weekly Formula Clash Tournament',
      durationMinutes: 60,
      completed: false,
      priority: 'Normal',
    },
  ];
}

export interface WeeklyScheduleStats {
  totalTasks: number;
  completedTasks: number;
  completionPercent: number;
  plannedMinutes: number;
  completedMinutes: number;
  plannedHours: number;
  completedHours: number;
  byDayCounts: Record<WeeklyDay, { total: number; completed: number }>;
}

export function computeWeeklyScheduleStats(items: WeeklyScheduleItem[]): WeeklyScheduleStats {
  const byDayCounts = WEEK_DAYS.reduce(
    (acc, day) => {
      acc[day] = { total: 0, completed: 0 };
      return acc;
    },
    {} as Record<WeeklyDay, { total: number; completed: number }>
  );

  let completedTasks = 0;
  let plannedMinutes = 0;
  let completedMinutes = 0;

  for (const item of items) {
    const mins = Math.max(0, Number(item.durationMinutes) || 0);
    plannedMinutes += mins;
    if (byDayCounts[item.day]) {
      byDayCounts[item.day].total += 1;
    }
    if (item.completed) {
      completedTasks += 1;
      completedMinutes += mins;
      if (byDayCounts[item.day]) {
        byDayCounts[item.day].completed += 1;
      }
    }
  }

  const totalTasks = items.length;
  const completionPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalTasks,
    completedTasks,
    completionPercent,
    plannedMinutes,
    completedMinutes,
    plannedHours: Number((plannedMinutes / 60).toFixed(1)),
    completedHours: Number((completedMinutes / 60).toFixed(1)),
    byDayCounts,
  };
}

export function createSeoSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}
