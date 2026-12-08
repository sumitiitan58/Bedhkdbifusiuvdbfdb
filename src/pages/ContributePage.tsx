import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  GitPullRequest,
  Lock,
  LogIn,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import {
  UNIVERSAL_BLUEPRINT_QUESTIONS,
  type UniversalQuestionRecord,
} from '../data/globalBlueprintData';
import { useAuth } from '../context/AuthContext';
import { playClick, playSuccess } from '../utils/soundEffects';

const UGC_STORAGE_KEY = 'prepskm_ugc_submissions_v1';

const EXAM_TRACK_LABELS: Record<string, string> = {
  JEE_MAIN: 'JEE Main',
  NEET_UG: 'NEET UG',
  SAT_DIGITAL: 'Digital SAT',
  AP_PHYSICS_C: 'AP Physics C',
  IB_DIPLOMA: 'IB Diploma',
  MCAT_PREMED: 'MCAT Pre-Med',
};

const ALL_TRACK_KEYS = Object.keys(EXAM_TRACK_LABELS);

export default function ContributePage() {
  const { firebaseUser, isAdmin, openOnboardingModal } = useAuth();
  const [examTracks, setExamTracks] = useState<string[]>(['JEE_MAIN', 'AP_PHYSICS_C']);
  const [subject, setSubject] = useState<UniversalQuestionRecord['subject']>('Physics');
  const [chapter, setChapter] = useState('Electrostatics & Gauss Law');
  const [roundTag, setRoundTag] = useState<UniversalQuestionRecord['roundTag']>('round_1_sureshot');
  const [stemLatex, setStemLatex] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [trapB, setTrapB] = useState('');
  const [elimB, setElimB] = useState('');
  const [correctKey, setCorrectKey] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [shortcutTip, setShortcutTip] = useState('');
  const [feynmanPrompt, setFeynmanPrompt] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [showDeveloperJson, setShowDeveloperJson] = useState(false);

  const [queue, setQueue] = useState<UniversalQuestionRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(UGC_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as UniversalQuestionRecord[]) : [];
    } catch {
      return [];
    }
  });

  // Automated Quality & LaTeX Linter
  const lintIssues = useMemo(() => {
    const issues: string[] = [];
    if (stemLatex.trim().length < 20) issues.push('Question stem should be at least 20 characters.');
    const openBraces = (stemLatex.match(/\{/g) || []).length;
    const closeBraces = (stemLatex.match(/\}/g) || []).length;
    if (openBraces !== closeBraces) issues.push('Unbalanced LaTeX curly braces { } detected in stem.');

    const opts = [optA, optB, optC, optD].map((o) => o.trim());
    if (opts.some((o) => !o)) issues.push('All 4 options (A, B, C, D) must be populated.');
    if (new Set(opts.filter(Boolean).map((o) => o.toLowerCase())).size < opts.filter(Boolean).length) {
      issues.push('Duplicate option labels detected — all 4 options must be distinct.');
    }

    const dupStem = [...UNIVERSAL_BLUEPRINT_QUESTIONS, ...queue].some(
      (q) => q.stemLatex.trim().toLowerCase() === stemLatex.trim().toLowerCase() && stemLatex.trim().length > 10
    );
    if (dupStem) issues.push('Duplicate question stem already exists in the Universal Question Bank.');

    if (shortcutTip.trim().length < 12) issues.push('Add a 1-line shortcut or elimination tip for students.');
    return issues;
  }, [stemLatex, optA, optB, optC, optD, shortcutTip, queue]);

  const draftJson = useMemo<UniversalQuestionRecord>(
    () => ({
      id: `ugc-${subject.toLowerCase().slice(0, 4)}-${Date.now().toString(36)}`,
      examTracks,
      subject,
      chapter: chapter.trim() || 'General',
      roundTag,
      avgSolveSec: roundTag === 'round_1_sureshot' ? 45 : roundTag === 'round_2_medium' ? 95 : 150,
      pyqWeightageScore: 8.0,
      stemLatex: stemLatex.trim(),
      options: [
        { key: 'A', latex: optA.trim(), trapReason: correctKey === 'A' ? null : 'Distractor option', elimHint: correctKey === 'A' ? null : 'Check boundary limits' },
        { key: 'B', latex: optB.trim(), trapReason: correctKey === 'B' ? null : trapB.trim() || 'Sign/unit distractor', elimHint: correctKey === 'B' ? null : elimB.trim() || 'Fails dimensional check' },
        { key: 'C', latex: optC.trim(), trapReason: correctKey === 'C' ? null : 'Formula inversion trap', elimHint: correctKey === 'C' ? null : 'Magnitude out of bounds' },
        { key: 'D', latex: optD.trim(), trapReason: correctKey === 'D' ? null : 'Missing factor of 2', elimHint: correctKey === 'D' ? null : 'Check limiting case' },
      ],
      correctKey,
      shortcutTip: shortcutTip.trim(),
      feynmanPrompt: feynmanPrompt.trim() || `Explain the core principle behind ${chapter}.`,
    }),
    [chapter, correctKey, elimB, examTracks, feynmanPrompt, optA, optB, optC, optD, roundTag, shortcutTip, stemLatex, subject, trapB]
  );

  const handleToggleTrack = (track: string) => {
    playClick();
    setExamTracks((prev) =>
      prev.includes(track) ? (prev.length > 1 ? prev.filter((t) => t !== track) : prev) : [...prev, track]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      openOnboardingModal();
      return;
    }
    if (lintIssues.length > 0) return;
    playSuccess();
    const next = [draftJson, ...queue];
    setQueue(next);
    try {
      window.localStorage.setItem(UGC_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setStemLatex('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setTrapB('');
    setElimB('');
    setShortcutTip('');
    setFeynmanPrompt('');
    setSubmittedNotice('Quality checks passed! Your question is queued for review and approval.');
    window.setTimeout(() => setSubmittedNotice(null), 5000);
  };

  return (
    <PageLayout>
      <SeoHead
        title="Topper UGC Portal — Community Question Bank | Prepskm"
        description="Submit structured KaTeX questions with Option-Trap explanations and elimination hints across JEE, NEET, Digital SAT, AP, IB, and MCAT."
        canonicalPath="/contribute"
      />

      <ResponsiveContainer className="py-8 sm:py-10 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
            Community Question Engine · Verified Contributors
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
            Topper UGC Portal
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
            Verified toppers and educators contribute structured KaTeX questions once — powering JEE Main, NEET UG, Digital SAT, AP Physics C, IB Diploma, and MCAT Pre-Med.
          </p>
        </div>

        {/* Auth Gate for Unauthenticated Guests (BUG-04) */}
        {!firebaseUser && (
          <div
            data-testid="contribute-auth-gate"
            className="rounded-2xl bg-[#0B1120] border border-[#00D4FF]/35 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00D4FF]/15 text-[#00D4FF] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Sign in to contribute questions
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                  To protect question quality and credit your contributor badge, please sign in with Google before submitting to the approval queue.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playClick();
                openOnboardingModal();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#00D4FF] hover:bg-[#22D3EE] text-[#060A14] text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}

        {submittedNotice && (
          <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/50 text-xs sm:text-sm font-semibold text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{submittedNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white pb-2 border-b border-slate-800">
              <GitPullRequest className="w-4 h-4 text-[#00D4FF]" />
              <span>Submit Verified KaTeX Question</span>
            </div>

            {/* Target Global Tracks (Humanized Labels) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Applicable Exam Tracks</label>
              <div className="flex flex-wrap gap-2">
                {ALL_TRACK_KEYS.map((tr) => {
                  const on = examTracks.includes(tr);
                  return (
                    <button
                      key={tr}
                      type="button"
                      onClick={() => handleToggleTrack(tr)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        on
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-[#060A14] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500'
                      }`}
                    >
                      {EXAM_TRACK_LABELS[tr]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as UniversalQuestionRecord['subject'])}
                  className="w-full min-w-[200px] px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm font-semibold text-white"
                >
                  <option>Physics</option>
                  <option>Chemistry</option>
                  <option>Mathematics</option>
                  <option>Biology</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Difficulty Tier</label>
                <select
                  value={roundTag}
                  onChange={(e) => setRoundTag(e.target.value as UniversalQuestionRecord['roundTag'])}
                  className="w-full min-w-[200px] px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm font-semibold text-white"
                >
                  <option value="round_1_sureshot">Round 1 (&lt;45s Sureshot)</option>
                  <option value="round_2_medium">Round 2 (1–2m Medium)</option>
                  <option value="round_3_tough">Round 3 (Tough / 50-50)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Chapter</label>
              <input
                type="text"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Question Stem (Plain Text or LaTeX)
              </label>
              <textarea
                rows={3}
                value={stemLatex}
                onChange={(e) => setStemLatex(e.target.value)}
                placeholder="e.g., A parallel plate capacitor has plate area A and separation d..."
                className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: 'Option A', val: optA, set: setOptA },
                { label: 'Option B', val: optB, set: setOptB },
                { label: 'Option C', val: optC, set: setOptC },
                { label: 'Option D', val: optD, set: setOptD },
              ].map((item) => (
                <div key={item.label}>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">{item.label}</label>
                  <input
                    type="text"
                    value={item.val}
                    onChange={(e) => item.set(e.target.value)}
                    placeholder={`Enter ${item.label}`}
                    className="w-full px-3 py-2 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Correct Option</label>
                <select
                  value={correctKey}
                  onChange={(e) => setCorrectKey(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm font-bold text-emerald-300"
                >
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Common Trap Reason</label>
                <input
                  type="text"
                  value={trapB}
                  onChange={(e) => setTrapB(e.target.value)}
                  placeholder="e.g., Treated series as parallel"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">50-50 Elimination Hint</label>
                <input
                  type="text"
                  value={elimB}
                  onChange={(e) => setElimB(e.target.value)}
                  placeholder="e.g., Fails k → 1 limit check"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  15s Shortcut / Option-Hack Tip
                </label>
                <input
                  type="text"
                  value={shortcutTip}
                  onChange={(e) => setShortcutTip(e.target.value)}
                  placeholder="e.g., Check boundary k=1: reduces to ε₀A/d"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Concept Check Prompt
                </label>
                <input
                  type="text"
                  value={feynmanPrompt}
                  onChange={(e) => setFeynmanPrompt(e.target.value)}
                  placeholder="e.g., Why does a dielectric slab raise capacitance?"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#060A14] border border-slate-700 text-xs sm:text-sm text-white"
                />
              </div>
            </div>

            {firebaseUser ? (
              <button
                type="submit"
                disabled={lintIssues.length > 0}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] disabled:opacity-45 text-[#060A14] text-sm font-bold transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Submit to Automated Approval Queue</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  openOnboardingModal();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#00D4FF] hover:bg-[#22D3EE] text-[#060A14] text-sm font-bold transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google to Submit</span>
              </button>
            )}
          </form>

          {/* Live Automated Quality Checklist + Optional Collapsed Developer JSON */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-2">
                {lintIssues.length === 0 ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                )}
                <h2 className="font-display text-base font-bold text-white">
                  Submission Quality Checklist
                </h2>
              </div>

              {lintIssues.length === 0 ? (
                <p className="text-xs text-emerald-300 font-semibold">
                  All quality checks passed! Ready for approval.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-amber-200 list-disc pl-4">
                  {lintIssues.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>

            {/* Clean Student Preview Card */}
            <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
                  Live Question Card Preview
                </p>
                <span className="font-mono text-[11px] text-slate-400">{queue.length} queued</span>
              </div>
              <div className="p-4 rounded-xl bg-[#060A14] border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {examTracks.map((tr) => (
                    <span
                      key={tr}
                      className="px-2 py-0.5 rounded-md bg-[#2563EB]/20 text-[#93C5FD] text-[11px] font-semibold"
                    >
                      {EXAM_TRACK_LABELS[tr] ?? tr}
                    </span>
                  ))}
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px] font-semibold">
                    {subject}
                  </span>
                </div>
                <p className="text-sm font-semibold text-white leading-relaxed">
                  {stemLatex.trim() || 'Start typing your question stem to preview how students will see it...'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-300">
                  {(['A', 'B', 'C', 'D'] as const).map((k, idx) => {
                    const val = [optA, optB, optC, optD][idx];
                    return (
                      <div
                        key={k}
                        className={`px-2.5 py-1.5 rounded-lg border ${
                          correctKey === k
                            ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200'
                            : 'border-slate-800 bg-[#0B1120]'
                        }`}
                      >
                        <span className="font-mono font-bold mr-1">({k})</span>
                        {val || '—'}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Collapsed Developer JSON Preview (Hidden by Default — BUG-04) */}
            {(isAdmin || showDeveloperJson) ? (
              <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowDeveloperJson((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Code2 className="w-4 h-4" />
                    Advanced Schema Preview (JSON)
                  </span>
                  {showDeveloperJson ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showDeveloperJson && (
                  <pre className="p-3.5 rounded-xl bg-[#060A14] border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-60">
                    {JSON.stringify(draftJson, null, 2)}
                  </pre>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDeveloperJson(true)}
                className="w-full px-4 py-2.5 rounded-xl bg-[#0B1120] border border-slate-800 text-xs font-semibold text-slate-400 hover:text-white flex items-center justify-between cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5" />
                  Show Advanced Developer Schema
                </span>
                <ChevronDown className="w-4 h-4" />
              </button>
            )}

            {queue.length > 0 && (
              <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Recently Queued Submissions
                </p>
                <div className="space-y-2">
                  {queue.slice(0, 3).map((q) => (
                    <div
                      key={q.id}
                      className="p-3 rounded-xl bg-[#060A14] border border-slate-800 text-xs"
                    >
                      <p className="font-bold text-white truncate">{q.stemLatex}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {q.subject} · {q.chapter} ·{' '}
                        {q.examTracks.map((tr) => EXAM_TRACK_LABELS[tr] ?? tr).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </ResponsiveContainer>
    </PageLayout>
  );
}
