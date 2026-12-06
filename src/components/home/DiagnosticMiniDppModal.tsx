import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { recordRealStudyActivity } from '../../utils/earnedStreak';
import { playClick, playSuccess } from '../../utils/soundEffects';

export interface DiagnosticQuestion {
  id: string;
  subject: string;
  chapter: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

const DIAGNOSTIC_BANKS: Record<'jee' | 'neet' | 'bseb' | 'board', DiagnosticQuestion[]> = {
  jee: [
    {
      id: 'diag-jee-1',
      subject: 'Physics',
      chapter: 'Electrostatics',
      question:
        'A point charge +q is placed at the centre of a cube of side a. What is the electric flux passing through ONE face of the cube?',
      options: ['q / ε₀', 'q / 6ε₀', 'q / 12ε₀', 'q / 24ε₀'],
      correctIndex: 1,
      explanation: 'By Gauss Law, total flux = q/ε₀ across 6 identical faces, so 1 face gets q / 6ε₀.',
    },
    {
      id: 'diag-jee-2',
      subject: 'Physics',
      chapter: 'Modern Physics',
      question:
        'If the kinetic energy of a free electron doubles, its de Broglie wavelength changes by a factor of:',
      options: ['1 / √2', '√2', '1 / 2', '2'],
      correctIndex: 0,
      explanation: 'λ = h / √(2mK). Doubling K divides λ by √2.',
    },
    {
      id: 'diag-jee-3',
      subject: 'Chemistry',
      chapter: 'Chemical Bonding',
      question: 'Which of the following molecules has a linear geometry with zero dipole moment?',
      options: ['SO₂', 'H₂O', 'CO₂', 'NH₃'],
      correctIndex: 2,
      explanation: 'CO₂ is sp hybridized and symmetric (O=C=O), so bond dipoles cancel completely.',
    },
    {
      id: 'diag-jee-4',
      subject: 'Chemistry',
      chapter: 'GOC',
      question: 'Which carbocation is the MOST stable among the following?',
      options: ['CH₃⁺', 'CH₃CH₂⁺', '(CH₃)₂CH⁺', '(CH₃)₃C⁺'],
      correctIndex: 3,
      explanation: 'tert-Butyl carbocation (CH₃)₃C⁺ is stabilized by 9 α-H hyperconjugation structures.',
    },
    {
      id: 'diag-jee-5',
      subject: 'Mathematics',
      chapter: 'Matrices & Determinants',
      question: 'If A is a 3×3 matrix with det(A) = 4, then what is the value of det(2A)?',
      options: ['8', '16', '32', '64'],
      correctIndex: 2,
      explanation: 'For an n×n matrix, det(kA) = kⁿ det(A) = 2³ × 4 = 32.',
    },
    {
      id: 'diag-jee-6',
      subject: 'Mathematics',
      chapter: 'Vectors & 3D',
      question: 'If a·b = 0 for two non-zero vectors a and b, the angle between them is:',
      options: ['0°', '45°', '90°', '180°'],
      correctIndex: 2,
      explanation: 'a·b = |a||b|cos θ = 0 ⇒ cos θ = 0 ⇒ θ = 90° (orthogonal vectors).',
    },
  ],
  neet: [
    {
      id: 'diag-neet-1',
      subject: 'Biology',
      chapter: 'Genetics & Biotech',
      question: 'Which enzyme joins Okazaki fragments on the lagging strand during DNA replication?',
      options: ['DNA helicase', 'DNA ligase', 'RNA primase', 'Topoisomerase'],
      correctIndex: 1,
      explanation: 'DNA ligase forms phosphodiester bonds joining adjacent Okazaki fragments.',
    },
    {
      id: 'diag-neet-2',
      subject: 'Biology',
      chapter: 'Human Physiology',
      question: 'The pacemaker of the human heart located in the right upper corner of the right atrium is:',
      options: ['AV node', 'Bundle of His', 'SA node', 'Purkinje fibres'],
      correctIndex: 2,
      explanation: 'Sino-Atrial (SA) node generates the maximum action potentials (70–75/min).',
    },
    {
      id: 'diag-neet-3',
      subject: 'Chemistry',
      chapter: 'Coordination Compounds',
      question: 'What is the oxidation state of Ni in [Ni(CO)₄]?',
      options: ['0', '+2', '+4', '-2'],
      correctIndex: 0,
      explanation: 'CO is a neutral carbonyl ligand, so oxidation number of Ni is 0.',
    },
    {
      id: 'diag-neet-4',
      subject: 'Physics',
      chapter: 'Current Electricity',
      question: 'Two 6 Ω resistors connected in parallel have an equivalent resistance of:',
      options: ['12 Ω', '6 Ω', '3 Ω', '1.5 Ω'],
      correctIndex: 2,
      explanation: 'R_eq = (6 × 6) / (6 + 6) = 36 / 12 = 3 Ω.',
    },
    {
      id: 'diag-neet-5',
      subject: 'Physics',
      chapter: 'Ray Optics',
      question: 'The power of a convex lens of focal length 50 cm is:',
      options: ['+0.5 D', '+2.0 D', '-2.0 D', '+5.0 D'],
      correctIndex: 1,
      explanation: 'P = 100 / f(cm) = 100 / 50 = +2.0 D.',
    },
    {
      id: 'diag-neet-6',
      subject: 'Chemistry',
      chapter: 'Thermodynamics',
      question: 'For a spontaneous process at constant temperature and pressure, ΔG must be:',
      options: ['Greater than 0', 'Equal to 0', 'Less than 0', 'Infinite'],
      correctIndex: 2,
      explanation: 'Spontaneity at constant T, P requires Gibbs free energy change ΔG < 0.',
    },
  ],
  bseb: [
    {
      id: 'diag-bseb-1',
      subject: 'Physics (117)',
      chapter: 'Electrostatics',
      question: 'SI unit of Electric Dipole Moment (विद्युत द्विध्रुव आघूर्ण का SI मात्रक) is:',
      options: ['C·m', 'C / m', 'N / C', 'V·m'],
      correctIndex: 0,
      explanation: 'p = q × 2l ⇒ Coulomb-metre (C·m). Frequently asked in BSEB 117 Physics OMR!',
    },
    {
      id: 'diag-bseb-2',
      subject: 'Physics (117)',
      chapter: 'Semiconductors',
      question: 'Which logic gate outputs 1 ONLY when both inputs are 1?',
      options: ['OR Gate', 'AND Gate', 'NOT Gate', 'NOR Gate'],
      correctIndex: 1,
      explanation: 'AND gate follows Y = A · B, so Y = 1 only when A = 1 and B = 1.',
    },
    {
      id: 'diag-bseb-3',
      subject: 'Chemistry (118)',
      chapter: 'Aldehydes & Ketones',
      question: 'Which reagent distinguishes Aldehydes from Ketones via a silver mirror test?',
      options: ['Lucas reagent', 'Tollens reagent', 'Grignard reagent', 'Hinsberg reagent'],
      correctIndex: 1,
      explanation: 'Tollens reagent (ammoniacal AgNO₃) gives silver mirror with aldehydes, not ketones.',
    },
    {
      id: 'diag-bseb-4',
      subject: 'Maths (110)',
      chapter: 'Calculus',
      question: 'What is the derivative d/dx (sin 2x)?',
      options: ['cos 2x', '2 cos 2x', '-2 cos 2x', '2 sin 2x'],
      correctIndex: 1,
      explanation: 'By chain rule: d/dx(sin 2x) = cos(2x) · 2 = 2 cos 2x.',
    },
    {
      id: 'diag-bseb-5',
      subject: 'Biology (119)',
      chapter: 'Genetics',
      question: 'The phenotypic ratio of a Mendelian monohybrid cross in F₂ generation is:',
      options: ['1 : 2 : 1', '3 : 1', '9 : 3 : 3 : 1', '1 : 1'],
      correctIndex: 1,
      explanation: 'Monohybrid F₂ phenotypic ratio is 3 Tall : 1 Dwarf (3:1).',
    },
    {
      id: 'diag-bseb-6',
      subject: 'Science (112)',
      chapter: 'Electricity',
      question: 'Commercial unit of electrical energy 1 kWh equals:',
      options: ['3.6 × 10⁶ J', '3.6 × 10³ J', '1000 J', '60 J'],
      correctIndex: 0,
      explanation: '1 kWh = 1000 W × 3600 s = 3.6 × 10⁶ Joules.',
    },
  ],
  board: [
    {
      id: 'diag-board-1',
      subject: 'Physics',
      chapter: 'Current Electricity',
      question: 'Kirchhoff’s Junction Rule (First Law) is based on conservation of:',
      options: ['Energy', 'Charge', 'Momentum', 'Mass'],
      correctIndex: 1,
      explanation: 'Sum of currents entering a junction equals sum leaving it (charge conservation).',
    },
    {
      id: 'diag-board-2',
      subject: 'Physics',
      chapter: 'Ray Optics',
      question: 'Optical fibres transmit signals based on the phenomenon of:',
      options: ['Diffraction', 'Polarisation', 'Total Internal Reflection', 'Interference'],
      correctIndex: 2,
      explanation: 'Light undergoes repeated Total Internal Reflection (TIR) inside the high-index core.',
    },
    {
      id: 'diag-board-3',
      subject: 'Chemistry',
      chapter: 'Solutions',
      question: 'Which concentration term is independent of temperature?',
      options: ['Molarity', 'Normality', 'Molality', 'Volume %'],
      correctIndex: 2,
      explanation: 'Molality uses mass of solvent (kg), which does not expand or contract with temperature.',
    },
    {
      id: 'diag-board-4',
      subject: 'Maths',
      chapter: 'Probability',
      question: 'If P(A) = 0.6 and P(B|A) = 0.5, then P(A ∩ B) is:',
      options: ['0.30', '0.10', '1.10', '0.83'],
      correctIndex: 0,
      explanation: 'P(A ∩ B) = P(A) × P(B|A) = 0.6 × 0.5 = 0.30.',
    },
    {
      id: 'diag-board-5',
      subject: 'Chemistry',
      chapter: 'Electrochemistry',
      question: 'SI unit of molar conductivity (Λm) is:',
      options: ['S m² mol⁻¹', 'S m⁻¹', 'Ω m', 'S mol⁻¹'],
      correctIndex: 0,
      explanation: 'Λm = κ / c ⇒ (S m⁻¹) / (mol m⁻³) = S m² mol⁻¹.',
    },
    {
      id: 'diag-board-6',
      subject: 'Biology / Maths',
      chapter: 'Competency Core',
      question: 'In a fair die throw, the probability of getting a prime number is:',
      options: ['1/6', '1/3', '1/2', '2/3'],
      correctIndex: 2,
      explanation: 'Prime numbers on a die are {2, 3, 5} → 3/6 = 1/2.',
    },
  ],
};

function resolveBankKey(trackId: string): 'jee' | 'neet' | 'bseb' | 'board' {
  const lower = trackId.toLowerCase();
  if (lower.includes('bseb') || lower.includes('bihar')) return 'bseb';
  if (lower.includes('neet')) return 'neet';
  if (lower.includes('jee')) return 'jee';
  return 'board';
}

interface DiagnosticMiniDppModalProps {
  open: boolean;
  trackId: string;
  trackLabel: string;
  onClose: () => void;
  onComplete: (result: {
    correct: number;
    total: number;
    accuracyPercent: number;
    initialPrepScore: number;
  }) => void;
}

export function DiagnosticMiniDppModal({
  open,
  trackId,
  trackLabel,
  onClose,
  onComplete,
}: DiagnosticMiniDppModalProps) {
  const bankKey = resolveBankKey(trackId);
  const questions = useMemo(() => DIAGNOSTIC_BANKS[bankKey], [bankKey]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(300); // 5:00 timer
  const [startedAt] = useState(() => Date.now());
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open || submitted) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, submitted]);

  useEffect(() => {
    if (open) {
      setCurrentIdx(0);
      setAnswers({});
      setSecondsLeft(300);
      setSubmitted(false);
    }
  }, [open, bankKey]);

  if (!open) return null;

  const q = questions[currentIdx];
  const answeredCount = Object.keys(answers).length;
  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleSelectOption = (idx: number) => {
    playClick();
    setAnswers((prev) => ({ ...prev, [q.id]: idx }));
  };

  const handleSubmit = () => {
    playSuccess();
    const elapsedSec = Math.max(15, Math.round((Date.now() - startedAt) / 1000));
    const correct = questions.filter((item) => answers[item.id] === item.correctIndex).length;
    const total = questions.length;
    const accuracyPercent = Math.round((correct / total) * 100);
    const avgSecondsPerQ = Math.round(elapsedSec / total);
    // Calibrated initial Prep Score (unlocks Pacing + Weightage + Accuracy + Consistency Day 1)
    const initialPrepScore = Math.min(
      88,
      Math.max(24, Math.round(22 + accuracyPercent * 0.56 + (avgSecondsPerQ <= 55 ? 8 : 4)))
    );

    recordRealStudyActivity('diagnostic', {
      correct,
      total,
      accuracyPercent,
      avgSecondsPerQ,
      initialPrepScore,
      completedAtIso: new Date().toISOString(),
      trackId,
    });

    setSubmitted(true);
    onComplete({ correct, total, accuracyPercent, initialPrepScore });
  };

  const correctTotal = questions.filter((item) => answers[item.id] === item.correctIndex).length;
  const accPct = Math.round((correctTotal / questions.length) * 100);
  const scoreEst = Math.min(88, Math.max(24, Math.round(22 + accPct * 0.56 + 6)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="5-Minute Diagnostic Mini-DPP"
      className="fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-[#38BDF8]">
              5-Min Diagnostic Mini-DPP · {trackLabel}
            </p>
            <h2 className="font-display text-lg font-extrabold text-[#0F172A] dark:text-white">
              {submitted ? 'Prep Score & Day-1 Streak Unlocked!' : `Question ${currentIdx + 1} of ${questions.length}`}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {!submitted && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1D4ED8] dark:text-[#38BDF8] font-mono text-xs font-bold tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {mins}:{secs}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close diagnostic"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!submitted ? (
          <div className="p-4 sm:p-6 space-y-5">
            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-[#1D4ED8] transition-all duration-300"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-white">
                {q.subject}
              </span>
              <span>·</span>
              <span>{q.chapter}</span>
            </div>

            <p className="text-[16px] leading-relaxed font-semibold text-[#0F172A] dark:text-white">
              {q.question}
            </p>

            {/* Clean A / B / C / D Options */}
            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const letter = ['A', 'B', 'C', 'D'][idx];
                const selected = answers[q.id] === idx;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full min-h-[48px] text-left px-4 py-3 rounded-xl border text-[15px] font-medium flex items-center gap-3 transition-all ${
                      selected
                        ? 'border-[#1D4ED8] bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-[#38BDF8] font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-[#0F172A] dark:text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        selected
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {letter}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {/* Footer Controls */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs font-semibold text-slate-500">
                {answeredCount}/{questions.length} answered
              </span>
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="min-h-[44px] px-5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <span>Next</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="min-h-[44px] px-5 rounded-xl bg-[#059669] hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Unlock Prep Score</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-center">
                <Target className="w-5 h-5 text-[#1D4ED8] dark:text-[#38BDF8] mx-auto mb-1" />
                <p className="font-mono text-2xl font-extrabold text-[#0F172A] dark:text-white">
                  {scoreEst}/100
                </p>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Initial Prep Score
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center">
                <CheckCircle2 className="w-5 h-5 text-[#059669] mx-auto mb-1" />
                <p className="font-mono text-2xl font-extrabold text-[#0F172A] dark:text-white">
                  {correctTotal}/{questions.length}
                </p>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {accPct}% Accuracy
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-center">
                <Flame className="w-5 h-5 text-amber-600 mx-auto mb-1" />
                <p className="font-mono text-2xl font-extrabold text-[#0F172A] dark:text-white">
                  1d
                </p>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Earned Streak Lit!
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                Instant Solution Review
              </h3>
              {questions.map((item, idx) => {
                const picked = answers[item.id];
                const isRight = picked === item.correctIndex;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                        Q{idx + 1}. {item.question}
                      </p>
                      {isRight ? (
                        <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      <strong className="text-[#059669]">
                        Ans ({['A', 'B', 'C', 'D'][item.correctIndex]}): {item.options[item.correctIndex]}
                      </strong>{' '}
                      — {item.explanation}
                    </p>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-xl bg-[#1D4ED8] hover:bg-[#1E3A8A] text-white text-sm font-bold"
            >
              View My Unlocked Dashboard →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
