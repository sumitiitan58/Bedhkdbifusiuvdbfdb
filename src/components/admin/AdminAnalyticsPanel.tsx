import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  Calculator,
  CheckCircle2,
  Flame,
  GraduationCap,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ReusableCard } from '../ReusableCard';
import {
  CHAPTER_WEIGHTAGE_CATALOG,
  predictExamPerformance,
  type ExamCategoryType,
  type ExamTrackType,
  type PaperDifficulty,
  type YieldTier,
} from '../../utils/examAnalyticsEngine';
import { playClick } from '../../utils/soundEffects';
import type { ChapterRecord, StudyMaterialRecord, TestAttemptRecord } from '../../types';

interface AdminAnalyticsPanelProps {
  chapters: ChapterRecord[];
  materials: StudyMaterialRecord[];
  attempts: TestAttemptRecord[];
}

const YIELD_META: Record<
  YieldTier,
  { label: string; badgeClass: string; barColor: string }
> = {
  'high-yield': {
    label: 'High-Yield (Must Do)',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    barColor: '#10B981',
  },
  moderate: {
    label: 'Moderate ROI',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
    barColor: '#38BDF8',
  },
  skippable: {
    label: 'Skippable / Low-Yield',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
    barColor: '#F43F5E',
  },
};

const TIER_BADGE: Record<'Dream' | 'Target' | 'Safe', string> = {
  Dream: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  Target: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  Safe: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
};

export function AdminAnalyticsPanel({
  chapters,
  materials,
  attempts,
}: AdminAnalyticsPanelProps) {
  const [subView, setSubView] = useState<'predictor' | 'weightage'>('predictor');

  // Marks-to-Percentile & Rank Predictor State
  const [exam, setExam] = useState<ExamTrackType>('JEE');
  const [marks, setMarks] = useState<number>(185);
  const [difficulty, setDifficulty] = useState<PaperDifficulty>('Moderate');
  const [category, setCategory] = useState<ExamCategoryType>('General');

  // Dynamic Chapter-Wise Weightage State
  const [weightageExam, setWeightageExam] = useState<ExamTrackType>('JEE');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [yieldFilter, setYieldFilter] = useState<'all' | YieldTier>('all');
  const [weightageQuery, setWeightageQuery] = useState('');

  const handleExamSwitch = (next: ExamTrackType) => {
    playClick();
    setExam(next);
    setMarks(next === 'JEE' ? 185 : 635);
  };

  const prediction = useMemo(
    () => predictExamPerformance({ exam, marks, difficulty, category }),
    [exam, marks, difficulty, category]
  );

  // Average score from recent mock attempts if available
  const latestAttemptBenchmark = useMemo(() => {
    const valid = attempts.filter((a) => a.maxScore > 0);
    if (valid.length === 0) return null;
    const avgRatio =
      valid.reduce((acc, a) => acc + Math.max(0, a.score) / a.maxScore, 0) / valid.length;
    return Math.round(avgRatio * (exam === 'JEE' ? 300 : 720));
  }, [attempts, exam]);

  // Weightage filtering + live PDF coverage count
  const availableSubjects = useMemo(() => {
    const subs = Array.from(
      new Set(
        CHAPTER_WEIGHTAGE_CATALOG.filter((c) => c.exam === weightageExam).map((c) => c.subject)
      )
    );
    return ['All', ...subs];
  }, [weightageExam]);

  const filteredWeightage = useMemo(() => {
    const q = weightageQuery.trim().toLowerCase();
    return CHAPTER_WEIGHTAGE_CATALOG.filter((entry) => {
      if (entry.exam !== weightageExam) return false;
      if (subjectFilter !== 'All' && entry.subject !== subjectFilter) return false;
      if (yieldFilter !== 'all' && entry.yieldTier !== yieldFilter) return false;
      if (q && !entry.chapterName.toLowerCase().includes(q) && !entry.strategyNote.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => b.expectedMarks - a.expectedMarks);
  }, [weightageExam, subjectFilter, yieldFilter, weightageQuery]);

  const weightageSummary = useMemo(() => {
    const examItems = CHAPTER_WEIGHTAGE_CATALOG.filter((c) => c.exam === weightageExam);
    const high = examItems.filter((c) => c.yieldTier === 'high-yield');
    const mod = examItems.filter((c) => c.yieldTier === 'moderate');
    const skip = examItems.filter((c) => c.yieldTier === 'skippable');
    return {
      highCount: high.length,
      highMarks: high.reduce((s, c) => s + c.expectedMarks, 0),
      modCount: mod.length,
      modMarks: mod.reduce((s, c) => s + c.expectedMarks, 0),
      skipCount: skip.length,
      skipMarks: skip.reduce((s, c) => s + c.expectedMarks, 0),
    };
  }, [weightageExam]);

  const getUploadedPdfCount = (chapterName: string): number => {
    const tokens = chapterName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4);
    if (tokens.length === 0) return 0;
    const matchedChapterIds = new Set(
      chapters
        .filter((ch) => {
          const lower = ch.name.toLowerCase();
          return tokens.some((tok) => lower.includes(tok));
        })
        .map((ch) => ch.id)
    );
    return materials.filter((m) => matchedChapterIds.has(m.chapterId)).length;
  };

  const chartData = useMemo(
    () =>
      filteredWeightage.slice(0, 10).map((item) => ({
        name: item.chapterName.length > 26 ? `${item.chapterName.slice(0, 24)}…` : item.chapterName,
        fullName: item.chapterName,
        marks: item.expectedMarks,
        questions: item.avgQuestions,
        yieldTier: item.yieldTier,
      })),
    [filteredWeightage]
  );

  return (
    <div className="space-y-6" data-testid="admin-analytics-panel">
      {/* Top Module Switcher */}
      <ReusableCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Admin Analytical Framework
          </p>
          <h2 className="font-display text-xl font-bold text-[#0B1B3B] dark:text-white mt-0.5">
            Percentile Modeling, Rank Predictor &amp; Chapter Weightage
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Simulate JEE Main &amp; NEET UG marks-to-percentile cutoffs, college admissions, and inspect High-Yield vs. Skippable syllabus topics.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            data-testid="analytics-tab-predictor"
            onClick={() => {
              playClick();
              setSubView('predictor');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subView === 'predictor'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-white'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Marks → Rank Predictor
          </button>
          <button
            type="button"
            data-testid="analytics-tab-weightage"
            onClick={() => {
              playClick();
              setSubView('weightage');
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              subView === 'weightage'
                ? 'bg-[#2563EB] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Chapter Weightage Matrix
          </button>
        </div>
      </ReusableCard>

      {subView === 'predictor' ? (
        <div className="space-y-6">
          {/* Controls + KPI Results */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <ReusableCard className="lg:col-span-5 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#0B1B3B] dark:text-white">
                  Modeling Parameters
                </h3>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200 dark:border-slate-800">
                  {(['JEE', 'NEET'] as ExamTrackType[]).map((track) => (
                    <button
                      key={track}
                      type="button"
                      onClick={() => handleExamSwitch(track)}
                      className={`px-3 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        exam === track
                          ? 'bg-[#2563EB] text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-white'
                      }`}
                    >
                      {track === 'JEE' ? 'JEE Main (/300)' : 'NEET UG (/720)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Marks Slider + Number Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="admin-marks-input" className="text-xs font-semibold text-slate-500 dark:text-slate-300">
                    Raw Mock / Expected Score
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="admin-marks-input"
                      type="number"
                      min={0}
                      max={prediction.maxMarks}
                      value={marks}
                      onChange={(e) =>
                        setMarks(Math.max(0, Math.min(prediction.maxMarks, Number(e.target.value) || 0)))
                      }
                      className="w-20 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold text-right"
                    />
                    <span className="text-xs font-mono text-slate-400">/ {prediction.maxMarks}</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={prediction.maxMarks}
                  value={marks}
                  onChange={(e) => setMarks(Number(e.target.value))}
                  className="w-full accent-[#2563EB] cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(exam === 'JEE'
                    ? [
                        { label: '95 %ile (120)', val: 120 },
                        { label: '99 %ile (180)', val: 180 },
                        { label: '99.5 %ile (205)', val: 205 },
                        { label: 'Top NIT CSE (240)', val: 240 },
                      ]
                    : [
                        { label: 'Qualify (165)', val: 165 },
                        { label: 'State Govt (615)', val: 615 },
                        { label: 'Top Govt (660)', val: 660 },
                        { label: 'AIIMS (695)', val: 695 },
                      ]
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        playClick();
                        setMarks(preset.val);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-[#2563EB] hover:text-sky-400 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {latestAttemptBenchmark !== null && (
                    <button
                      type="button"
                      onClick={() => setMarks(latestAttemptBenchmark)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                    >
                      Use Live Avg ({latestAttemptBenchmark})
                    </button>
                  )}
                </div>
              </div>

              {/* Shift Difficulty */}
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-300 mb-1.5">
                  Shift / Paper Difficulty Normalization
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['Easy', 'Moderate', 'Tough'] as PaperDifficulty[]).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => {
                        playClick();
                        setDifficulty(diff);
                      }}
                      className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        difficulty === diff
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category */}
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-300 mb-1.5">
                  Reservation Category
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(['General', 'EWS', 'OBC-NCL', 'SC', 'ST'] as ExamCategoryType[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        playClick();
                        setCategory(cat);
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                        category === cat
                          ? 'bg-[#F97316] border-[#F97316] text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#F97316]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
            </ReusableCard>

            {/* Right: Output KPIs + Marks-to-Percentile Curve */}
            <div className="lg:col-span-7 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <ReusableCard padding="sm" className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Predicted %ile
                  </p>
                  <p className="font-mono text-2xl font-bold text-sky-400 tabular-nums">
                    {prediction.percentile.toFixed(2)}%
                  </p>
                  <p className="text-[11px] text-slate-400">{difficulty} Shift</p>
                </ReusableCard>

                <ReusableCard padding="sm" className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Expected AIR
                  </p>
                  <p className="font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
                    #{prediction.airEstimate.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {prediction.airMin.toLocaleString('en-IN')} – {prediction.airMax.toLocaleString('en-IN')}
                  </p>
                </ReusableCard>

                <ReusableCard padding="sm" className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {category} Rank
                  </p>
                  <p className="font-mono text-xl sm:text-2xl font-bold text-amber-300 tabular-nums">
                    #{prediction.categoryRankEstimate.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-400">Estimated Band</p>
                </ReusableCard>

                <ReusableCard padding="sm" className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Verdict
                  </p>
                  <p
                    className={`text-sm font-bold flex items-center gap-1.5 pt-1 ${
                      prediction.qualified ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {prediction.qualified ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                    )}
                    {prediction.qualified ? 'Qualified' : 'Needs Boost'}
                  </p>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{prediction.qualifyingNote}</p>
                </ReusableCard>
              </div>

              {/* Marks-to-Percentile Calibration Chart */}
              <ReusableCard className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#0B1B3B] dark:text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-sky-400" />
                      {exam === 'JEE' ? 'JEE Main' : 'NEET UG'} Marks-to-Percentile Curve
                    </h3>
                    <p className="text-xs text-slate-400">
                      Live normalized position for {marks}/{prediction.maxMarks} ({difficulty} paper)
                    </p>
                  </div>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={prediction.curvePoints} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                      <defs>
                        <linearGradient id="pctFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                      <XAxis dataKey="marks" stroke="#94A3B8" fontSize={11} />
                      <YAxis domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1221',
                          border: '1px solid rgba(56,189,248,0.35)',
                          borderRadius: '12px',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="percentile"
                        stroke="#38BDF8"
                        strokeWidth={2.5}
                        fill="url(#pctFill)"
                      />
                      <ReferenceDot
                        x={prediction.effectiveMarks}
                        y={prediction.percentile}
                        r={6}
                        fill="#F97316"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </ReusableCard>
            </div>
          </div>

          {/* College Prediction Table */}
          <ReusableCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1B3B] dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#F97316]" />
                  Predicted {exam === 'JEE' ? 'Engineering Colleges (JoSAA / CSAB)' : 'Medical Colleges (MCC / State Quota)'}
                </h3>
                <p className="text-xs text-slate-400">
                  Calibrated for AIR ~{prediction.airEstimate.toLocaleString('en-IN')} ({category} category)
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <GraduationCap className="w-4 h-4" />
                {prediction.colleges.length} Shortlisted Options
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 pr-4">Institute / Group</th>
                    <th className="py-2.5 pr-4">Program / Branch</th>
                    <th className="py-2.5 pr-4">Closing Rank Band</th>
                    <th className="py-2.5 pr-4">Quota</th>
                    <th className="py-2.5 text-right">Admission Chance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {prediction.colleges.map((col) => (
                    <tr key={`${col.institute}-${col.program}`} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-semibold text-[#0B1B3B] dark:text-white">
                        {col.institute}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{col.program}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-sky-300">{col.typicalClosingRank}</td>
                      <td className="py-3 pr-4 text-slate-400">{col.quota}</td>
                      <td className="py-3 text-right">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${TIER_BADGE[col.tier]}`}
                        >
                          {col.tier}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ReusableCard>
        </div>
      ) : (
        /* ==============================================================
           TAB 2: DYNAMIC JEE & NEET CHAPTER WEIGHTAGE MATRIX
           ============================================================== */
        <div className="space-y-6">
          {/* 3 Yield KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <ReusableCard padding="sm" className="border-emerald-500/30 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 inline-flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  High-Yield (Must Do)
                </span>
                <span className="font-mono text-xs font-bold text-emerald-300">
                  {weightageSummary.highCount} Chapters
                </span>
              </div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                ~{weightageSummary.highMarks} Marks
              </p>
              <p className="text-xs text-slate-400">
                Prioritize notes, formula sheets &amp; DPPs here first for maximum percentile jump.
              </p>
            </ReusableCard>

            <ReusableCard padding="sm" className="border-sky-500/30 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-400 inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Moderate ROI
                </span>
                <span className="font-mono text-xs font-bold text-sky-300">
                  {weightageSummary.modCount} Chapters
                </span>
              </div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                ~{weightageSummary.modMarks} Marks
              </p>
              <p className="text-xs text-slate-400">
                Target after securing all High-Yield chapters to push past 98+ %ile / 640+.
              </p>
            </ReusableCard>

            <ReusableCard padding="sm" className="border-rose-500/30 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-400 inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  Skippable / Low-Yield
                </span>
                <span className="font-mono text-xs font-bold text-rose-300">
                  {weightageSummary.skipCount} Chapters
                </span>
              </div>
              <p className="font-mono text-2xl font-bold text-white tabular-nums">
                ~{weightageSummary.skipMarks} Marks
              </p>
              <p className="text-xs text-slate-400">
                High effort vs. low frequency — formula-only revision recommended under time crunch.
              </p>
            </ReusableCard>
          </div>

          {/* Filters */}
          <ReusableCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['JEE', 'NEET'] as ExamTrackType[]).map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      playClick();
                      setWeightageExam(ex);
                      setSubjectFilter('All');
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      weightageExam === ex
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-slate-700 text-slate-300 hover:border-sky-400'
                    }`}
                  >
                    {ex === 'JEE' ? 'JEE Main + Adv Weightage' : 'NEET UG Weightage'}
                  </button>
                ))}

                <div className="h-5 w-px bg-slate-700 mx-1 hidden sm:block" />

                {availableSubjects.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubjectFilter(sub)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      subjectFilter === sub
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                        : 'border-slate-700/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={weightageQuery}
                    onChange={(e) => setWeightageQuery(e.target.value)}
                    placeholder="Search chapter..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <select
                  value={yieldFilter}
                  onChange={(e) => setYieldFilter(e.target.value as 'all' | YieldTier)}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-200"
                >
                  <option value="all">All Yield Tiers</option>
                  <option value="high-yield">High-Yield (Must Do)</option>
                  <option value="moderate">Moderate ROI</option>
                  <option value="skippable">Skippable / Low-Yield</option>
                </select>
              </div>
            </div>

            {/* Weightage Bar Chart */}
            {chartData.length > 0 && (
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 24, left: 10, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" horizontal={false} />
                    <XAxis type="number" stroke="#94A3B8" fontSize={11} unit="m" />
                    <YAxis type="category" dataKey="name" width={165} stroke="#CBD5E1" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1221',
                        border: '1px solid rgba(56,189,248,0.35)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                    />
                    <Bar dataKey="marks" radius={[0, 6, 6, 0]}>
                      {chartData.map((entry) => (
                        <Cell key={entry.fullName} fill={YIELD_META[entry.yieldTier].barColor} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Dynamic Chapter-Wise Table */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 pr-4">Chapter &amp; Subject</th>
                    <th className="py-2.5 pr-3">Class</th>
                    <th className="py-2.5 pr-3">Avg Qs</th>
                    <th className="py-2.5 pr-3">Marks</th>
                    <th className="py-2.5 pr-3">Effort</th>
                    <th className="py-2.5 pr-3">Yield Classification</th>
                    <th className="py-2.5 pr-3">PDFs Live</th>
                    <th className="py-2.5">Strategic Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredWeightage.map((entry) => {
                    const meta = YIELD_META[entry.yieldTier];
                    const livePdfs = getUploadedPdfCount(entry.chapterName);
                    return (
                      <tr key={entry.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-[#0B1B3B] dark:text-white">
                            {entry.chapterName}
                          </p>
                          <p className="text-[11px] text-slate-400">{entry.subject}</p>
                        </td>
                        <td className="py-3 pr-3 text-slate-400 whitespace-nowrap">{entry.classLevel}</td>
                        <td className="py-3 pr-3 font-mono font-semibold text-sky-300 tabular-nums">
                          {entry.avgQuestions.toFixed(1)}
                        </td>
                        <td className="py-3 pr-3 font-mono font-bold text-white tabular-nums">
                          {entry.expectedMarks}
                        </td>
                        <td className="py-3 pr-3 text-slate-300">{entry.effort}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-mono text-xs tabular-nums">
                          <span className={livePdfs > 0 ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                            {livePdfs}
                          </span>
                        </td>
                        <td className="py-3 text-xs text-slate-400 max-w-xs">{entry.strategyNote}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ReusableCard>
        </div>
      )}
    </div>
  );
}
