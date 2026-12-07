import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Dna,
  Flame,
  FlaskConical,
  Gamepad2,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sigma,
  Sparkles,
  Swords,
  Timer,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { HOME_SCHOLAR_ROBOT_IMAGE } from '../utils/empireBuilderLogic';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { playClick, playNav } from '../utils/soundEffects';
import {
  GEMINI_VOICES,
  getPreferredGeminiVoice,
  setPreferredGeminiVoice,
  speakText,
  stopSpeaking,
  subscribeGeminiVoice,
  type GeminiVoiceName,
} from '../utils/speakText';

interface OrbitalTask {
  id: string;
  label: string;
  meta: string;
  bubble: string;
  voiceLine: string;
  accentBorder: string;
  dotColor: string;
}

const ORBITAL_TASKS: OrbitalTask[] = [
  {
    id: 'pyqs',
    label: '15 PYQs · Physics',
    meta: 'Electrostatics + Rotational',
    bubble: '15 PYQs done! Solid speed.',
    voiceLine: '15 PYQs done! Solid speed bhai, rotational mechanics pakka ho raha hai.',
    accentBorder: 'hover:border-[#00D4FF]/55',
    dotColor: 'bg-[#00D4FF]',
  },
  {
    id: 'focus',
    label: 'Focus Block · 25:00',
    meta: 'Zero-distraction Pomodoro',
    bubble: 'Focus block khatam! Zero distractions.',
    voiceLine: 'Focus block khatam! Zero distractions, ekdum topper rhythm hai.',
    accentBorder: 'hover:border-[#FF7A00]/55',
    dotColor: 'bg-[#FF7A00]',
  },
  {
    id: 'mock',
    label: 'Mock Analysis · NTA',
    meta: 'Error + Time breakdown',
    bubble: 'Mock analysis ready — 3 silly traps fixed!',
    voiceLine: 'Mock analysis ready hai! Teen silly traps pakad liye, next score jump karega.',
    accentBorder: 'hover:border-[#2563EB]/60',
    dotColor: 'bg-[#38BDF8]',
  },
  {
    id: 'arena',
    label: 'Apex Arena Duel',
    meta: 'Formula Clash · +150 XP',
    bubble: 'Apex Arena duel jeeta!',
    voiceLine: 'Apex Arena duel jeeta! 150 XP aur streak dono safe hain.',
    accentBorder: 'hover:border-[#FF7A00]/55',
    dotColor: 'bg-[#FF7A00]',
  },
];

const CYCLING_BUBBLES = [
  'Aaj ka target? 25 PYQs! 🔥',
  '15 PYQs done! Solid speed.',
  'Focus block khatam! Zero distractions.',
  'Apex Arena duel jeeta!',
];

const MARQUEE_ITEMS = [
  '100% Free Forever',
  'Authentic NTA CBT Mocks',
  'Handwritten Formula Sheets',
  'Preps AI Whiteboard Tutor',
  'Apex Arena',
  '1,00,000+ Practice Questions',
  '3,771 Mapped Concepts',
  'Chapter-Wise DPPs',
];

interface SpaceItem {
  num: string;
  id: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  to: string;
  ctaLabel: string;
  glowClass: string;
  accentColor: string;
  icon: typeof BookOpen;
  tools: { name: string; detail: string }[];
}

const FIVE_SPACES: SpaceItem[] = [
  {
    num: '01',
    id: 'materials',
    title: 'Study Materials & Handwritten Notes',
    shortTitle: 'Study Materials',
    tagline: 'Handwritten clarity, zero PDF hunting',
    description:
      'Chapter-wise handwritten notes, one-page formula sheets, NCERT line-to-PYQ maps, and inline timed DPPs crafted for JEE, NEET, and Class 9–12.',
    to: '/materials',
    ctaLabel: 'Open Study Materials',
    glowClass: 'obsidian-glow-cyan',
    accentColor: '#00D4FF',
    icon: BookOpen,
    tools: [
      { name: 'Handwritten Formula Sheets', detail: 'High-yield visual recall per chapter' },
      { name: 'Chapter-Wise DPPs', detail: 'Timed 10–15 question daily practice sets' },
      { name: 'NCERT-to-PYQ Mapper', detail: 'Direct exam links to textbook lines' },
    ],
  },
  {
    num: '02',
    id: 'mocks',
    title: 'Authentic NTA CBT Mock Tests',
    shortTitle: 'CBT Mock Tests',
    tagline: 'Exact exam-hall interface & marking',
    description:
      'Practice full-length JEE Main, JEE Advanced, and NEET papers with the official 15-bubble palette states, +4/-1 marking, and per-question time audits.',
    to: '/cbt-mocks',
    ctaLabel: 'Launch NTA CBT Mocks',
    glowClass: 'obsidian-glow-orange',
    accentColor: '#FF7A00',
    icon: ClipboardCheck,
    tools: [
      { name: 'Full-Syllabus NTA CBT', detail: 'Exact palette, review flags & timer' },
      { name: 'Custom Chapter Builder', detail: 'Mix any chapters into a quick mock' },
      { name: 'Mistake Notebook Sync', detail: 'Wrong answers auto-saved for retest' },
    ],
  },
  {
    num: '03',
    id: 'tutor',
    title: 'Preps AI Whiteboard Tutor',
    shortTitle: 'Preps AI Tutor',
    tagline: 'Live voice explanations & step-by-step ink',
    description:
      'Ask any Physics derivation, Organic mechanism, or Calculus doubt in English or Hinglish. Watch live handwritten board steps while PrepsBot speaks naturally.',
    to: '/preps-ai',
    ctaLabel: 'Open Preps AI Tutor',
    glowClass: 'obsidian-glow-blue',
    accentColor: '#38BDF8',
    icon: Sparkles,
    tools: [
      { name: 'Live Chalkboard Solver', detail: 'Step-by-step LaTeX & vector sketches' },
      { name: 'Natural Hinglish Voice', detail: 'Friendly peer-mentor explanations' },
      { name: 'Snap-a-Doubt Upload', detail: 'Solve textbook or PYQ photos fast' },
    ],
  },
  {
    num: '04',
    id: 'arena',
    title: 'Apex Arena Study Duels',
    shortTitle: 'Apex Arena',
    tagline: '10-second reflex drills that lock formulas',
    description:
      'Turn boring revision into crisp 10-second Formula Clash duels, Concept Link Rush, and Kaun Banega Topper rounds that wire speed under pressure.',
    to: '/arena',
    ctaLabel: 'Enter Apex Arena',
    glowClass: 'obsidian-glow-orange',
    accentColor: '#FF7A00',
    icon: Gamepad2,
    tools: [
      { name: 'Formula Clash 10s', detail: 'Rapid-fire JEE/NEET equation duels' },
      { name: 'Kaun Banega Topper', detail: 'Escalating exam-grade ladder' },
      { name: 'Syllabus Dominion', detail: 'Conquer chapters tile by tile' },
    ],
  },
  {
    num: '05',
    id: 'workspace',
    title: 'Obsidian Focus Workspace',
    shortTitle: 'Focus Workspace',
    tagline: 'Pomodoro blocks, streaks & mastery',
    description:
      'One calm study desk combining your 25-minute deep sprint timer, 5-stage chapter mastery tracker, daily targets, and distraction-free study blocks.',
    to: '/workspace',
    ctaLabel: 'Open Focus Workspace',
    glowClass: 'obsidian-glow-cyan',
    accentColor: '#00D4FF',
    icon: Layers,
    tools: [
      { name: '25:00 Deep Sprint Timer', detail: 'Structured Pomodoro focus sessions' },
      { name: '5-Stage Mastery Bar', detail: 'Track NCERT → Notes → DPP → PYQ → Mock' },
      { name: 'Daily Trifecta XP', detail: 'Build unstoppable exam-day consistency' },
    ],
  },
];

interface PyqSample {
  id: string;
  tag: string;
  question: string;
  options: { key: string; text: string }[];
  correctKey: string;
  solution: string;
}

const PYQ_SAMPLES: PyqSample[] = [
  {
    id: 'gauss-law',
    tag: 'JEE Main Physics · Gauss Law',
    question:
      'A point charge +q is placed at the exact centre of a cube of side a. What is the electric flux passing through any ONE face of the cube?',
    options: [
      { key: 'A', text: 'q / ε₀' },
      { key: 'B', text: 'q / 6ε₀' },
      { key: 'C', text: 'q / 24ε₀' },
    ],
    correctKey: 'B',
    solution:
      'By Gauss’s Law, total flux through all 6 symmetric faces is q/ε₀. By symmetry, flux through one face = q / 6ε₀.',
  },
  {
    id: 'sn1-carbocation',
    tag: 'NEET Organic Chem · SN1',
    question:
      'Which alkyl halide reacts fastest via the SN1 mechanism in polar protic solvent (aqueous ethanol)?',
    options: [
      { key: 'A', text: '(CH₃)₃C–Br' },
      { key: 'B', text: 'CH₃CH₂–Br' },
      { key: 'C', text: 'CH₃–Br' },
    ],
    correctKey: 'A',
    solution:
      'SN1 rate depends on carbocation stability: 3° (CH₃)₃C⁺ is stabilized by 9 hyperconjugating α-H atoms, so it reacts fastest.',
  },
  {
    id: 'definite-integral',
    tag: 'JEE Main Maths · King’s Property',
    question:
      'Evaluate ∫₀^(π/2) [ sin x / (sin x + cos x) ] dx using King’s property:',
    options: [
      { key: 'A', text: 'π / 2' },
      { key: 'B', text: 'π / 4' },
      { key: 'C', text: '1' },
    ],
    correctKey: 'B',
    solution:
      'Replacing x with (π/2 − x) swaps sin x and cos x. Adding 2I = ∫₀^(π/2) 1 dx = π/2 ⇒ I = π/4.',
  },
];

interface FormulaDuelItem {
  id: string;
  prompt: string;
  subject: string;
  options: string[];
  answer: string;
}

const FORMULA_DUELS: FormulaDuelItem[] = [
  {
    id: 'escape-v',
    prompt: 'Escape velocity from Earth’s surface (radius R):',
    subject: 'Gravitation',
    options: ['√(gR)', '√(2gR)', '2√(gR)'],
    answer: '√(2gR)',
  },
  {
    id: 'de-broglie',
    prompt: 'de Broglie wavelength for momentum p:',
    subject: 'Modern Physics',
    options: ['h / p', 'h · p', 'p / h'],
    answer: 'h / p',
  },
  {
    id: 'nernst',
    prompt: 'Standard Nernst factor (2.303 RT / F) at 298 K:',
    subject: 'Electrochemistry',
    options: ['0.0295 V', '0.0591 V', '0.118 V'],
    answer: '0.0591 V',
  },
  {
    id: 'quadratic',
    prompt: 'Sum of roots (α + β) of ax² + bx + c = 0:',
    subject: 'Algebra',
    options: ['−b / a', 'c / a', 'b / a'],
    answer: '−b / a',
  },
];

type PaletteStatus = 'unanswered' | 'answered' | 'marked' | 'skipped';

const INITIAL_PALETTE: PaletteStatus[] = [
  'answered',
  'answered',
  'answered',
  'marked',
  'answered',
  'skipped',
  'answered',
  'unanswered',
  'marked',
  'answered',
  'unanswered',
  'unanswered',
  'answered',
  'skipped',
  'unanswered',
];

const PALETTE_CYCLE: Record<PaletteStatus, PaletteStatus> = {
  unanswered: 'answered',
  answered: 'marked',
  marked: 'skipped',
  skipped: 'unanswered',
};

type MasteryStageKey = 'ncert' | 'notes' | 'dpp' | 'pyqs' | 'mock';

const HOME_MASTERY_STORAGE_KEY = 'prepskm_home_mastery_electrostatics';

const MASTERY_STAGES: ReadonlyArray<{ key: MasteryStageKey; label: string }> = [
  { key: 'ncert', label: 'NCERT' },
  { key: 'notes', label: 'Notes' },
  { key: 'dpp', label: 'DPP' },
  { key: 'pyqs', label: 'PYQs' },
  { key: 'mock', label: 'Mock' },
];

const HERO_QUICK_SHORTCUTS = [
  { id: 'qs-pyqs', label: 'PYQs', to: '/learn?tab=pyqs', icon: BookOpen, accent: 'text-[#22D3EE]' },
  { id: 'qs-mock', label: 'Mock Test', to: '/cbt-mocks', icon: ClipboardCheck, accent: 'text-[#F97316]' },
  { id: 'qs-tukka', label: 'Tukka Lab', to: '/tukka-lab', icon: Zap, accent: 'text-[#C6FF00]' },
  { id: 'qs-arena', label: 'Apex Arena', to: '/arena', icon: Gamepad2, accent: 'text-[#FF9E3D]' },
];

const DAILY_TRIFECTA = [
  { id: 't1', label: 'Solve 15 Electrostatics PYQs', xp: 50 },
  { id: 't2', label: 'Revise Organic Named Reactions', xp: 50 },
  { id: 't3', label: 'Finish 1 Timed 25m Focus Block', xp: 50 },
];

const SUBJECT_TRACKS = [
  {
    id: 'physics',
    title: 'Physics',
    subtitle: 'Mechanics, Electrodynamics, Optics & Modern Physics',
    chapters: '28 Chapters · 340+ Formula Cards',
    color: '#00D4FF',
    glowClass: 'obsidian-glow-cyan',
    icon: Atom,
    to: '/materials?subject=Physics',
  },
  {
    id: 'chemistry',
    title: 'Chemistry',
    subtitle: 'Physical Numericals, Organic Mechanisms & NCERT Inorganic',
    chapters: '30 Chapters · Reaction Maps',
    color: '#FF7A00',
    glowClass: 'obsidian-glow-orange',
    icon: FlaskConical,
    to: '/materials?subject=Chemistry',
  },
  {
    id: 'maths',
    title: 'Mathematics',
    subtitle: 'Calculus, Coordinate Geometry, Algebra & Vectors 3D',
    chapters: '26 Chapters · Short-Cut Tricks',
    color: '#38BDF8',
    glowClass: 'obsidian-glow-blue',
    icon: Sigma,
    to: '/materials?subject=Mathematics',
  },
  {
    id: 'biology',
    title: 'Biology',
    subtitle: 'Line-by-Line NCERT Botany, Human Physiology & Genetics',
    chapters: '32 Chapters · NEET High-Yield',
    color: '#10B981',
    glowClass: 'obsidian-glow-emerald',
    icon: Dna,
    to: '/materials?subject=Biology',
  },
];

export function HomePage() {
  const { firebaseUser, openOnboardingModal } = useAuth();

  // Hero PrepBot Interactive Stage state
  const [completedTasks, setCompletedTasks] = useState<string[]>(['pyqs']);
  const [bubbleIndex, setBubbleIndex] = useState(0);
  const [customBubble, setCustomBubble] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<GeminiVoiceName>(() => getPreferredGeminiVoice());

  // Five Spaces switcher state
  const [activeSpaceId, setActiveSpaceId] = useState<string>(FIVE_SPACES[0].id);

  // Bento 1: PYQ Quick-Check state
  const [pyqIdx, setPyqIdx] = useState(0);
  const [selectedPyqKey, setSelectedPyqKey] = useState<string | null>(null);

  // Bento 2: 25m Deep Sprint Timer state
  const [sprintSeconds, setSprintSeconds] = useState(25 * 60);
  const [sprintRunning, setSprintRunning] = useState(false);

  // Bento 3: 10s Apex Arena Formula Duel state
  const [duelIdx, setDuelIdx] = useState(0);
  const [duelTimeLeft, setDuelTimeLeft] = useState(10);
  const [duelActive, setDuelActive] = useState(false);
  const [duelStreak, setDuelStreak] = useState(2);
  const [duelFeedback, setDuelFeedback] = useState<'idle' | 'correct' | 'wrong' | 'timeout'>('idle');

  // Bento 4: 15-Bubble NTA CBT Palette state
  const [palette, setPalette] = useState<PaletteStatus[]>(INITIAL_PALETTE);

  // Bento 5: 5-Stage Chapter Mastery state (persisted to localStorage)
  const [masteryDone, setMasteryDone] = useState<MasteryStageKey[]>(() => {
    try {
      const raw = window.localStorage.getItem(HOME_MASTERY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const validKeys = new Set<MasteryStageKey>(['ncert', 'notes', 'dpp', 'pyqs', 'mock']);
          return parsed.filter((k): k is MasteryStageKey => validKeys.has(k));
        }
      }
    } catch {
      // ignore storage errors
    }
    return ['ncert', 'notes', 'dpp'];
  });

  // Bento 6: Daily Trifecta state
  const [trifectaDone, setTrifectaDone] = useState<string[]>(['t1']);

  // Cycle Hinglish speech bubbles automatically when idle
  useEffect(() => {
    const interval = window.setInterval(() => {
      setCustomBubble(null);
      setBubbleIndex((prev) => (prev + 1) % CYCLING_BUBBLES.length);
    }, 4200);
    return () => window.clearInterval(interval);
  }, []);

  // Sync selected Gemini voice across pages & stop speech cleanly on unmount
  useEffect(() => {
    const unsub = subscribeGeminiVoice(setSelectedVoice);
    return () => {
      unsub();
      stopSpeaking();
    };
  }, []);

  // 25m Deep Sprint countdown
  useEffect(() => {
    if (!sprintRunning) return;
    const id = window.setInterval(() => {
      setSprintSeconds((prev) => {
        if (prev <= 1) {
          setSprintRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sprintRunning]);

  // 10s Formula Duel live countdown
  useEffect(() => {
    if (!duelActive || duelFeedback !== 'idle') return;
    const id = window.setInterval(() => {
      setDuelTimeLeft((prev) => {
        if (prev <= 1) {
          setDuelActive(false);
          setDuelFeedback('timeout');
          setDuelStreak(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [duelActive, duelFeedback]);

  const activeBubbleText = customBubble ?? CYCLING_BUBBLES[bubbleIndex];
  const activeSpace = FIVE_SPACES.find((s) => s.id === activeSpaceId) ?? FIVE_SPACES[0];
  const currentPyq = PYQ_SAMPLES[pyqIdx];
  const currentDuel = FORMULA_DUELS[duelIdx];

  const triggerBuddySpeech = (line: string, forceSpeak = false, overrideVoice?: GeminiVoiceName) => {
    if (!voiceEnabled && !forceSpeak) return;
    void speakText(line, {
      language: 'hinglish',
      voiceName: overrideVoice ?? selectedVoice,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const handleSelectGeminiVoice = (nextVoice: GeminiVoiceName) => {
    playClick();
    const saved = setPreferredGeminiVoice(nextVoice);
    setSelectedVoice(saved);
    if (voiceEnabled) {
      triggerBuddySpeech(`Hey! ${saved} voice ready hai. Chalo Pure Rank ke liye padhte hain!`, true, saved);
    }
  };

  const handleToggleVoice = () => {
    playClick();
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeaking();
        setIsSpeaking(false);
      }
      return next;
    });
  };

  const handleHearBuddy = () => {
    playClick();
    const spokenLine =
      customBubble ||
      'Namaste champion! Aaj ka target hai 25 PYQs aur ek focus block. Chalo Pure Rank ke liye shuru karte hain!';
    if (!voiceEnabled) setVoiceEnabled(true);
    triggerBuddySpeech(spokenLine, true);
  };

  const handleToggleOrbitalTask = (task: OrbitalTask) => {
    playClick();
    setCompletedTasks((prev) => {
      const alreadyDone = prev.includes(task.id);
      const next = alreadyDone ? prev.filter((id) => id !== task.id) : [...prev, task.id];
      if (!alreadyDone) {
        setCustomBubble(task.bubble);
        triggerBuddySpeech(task.voiceLine);
      }
      return next;
    });
  };

  const handlePyqChoice = (key: string) => {
    playClick();
    setSelectedPyqKey(key);
    const isCorrect = key === currentPyq.correctKey;
    if (isCorrect) {
      setCustomBubble('Sahi pakda! +4 marks locked 🔥');
      triggerBuddySpeech('Sahi pakda! Plus four marks locked, badhiya concept hai.');
    } else {
      setCustomBubble('Close! Solution dekho aur note karo.');
      triggerBuddySpeech('Koi baat nahi, niche solution dekho aur mistake notebook mein note kar lo.');
    }
  };

  const handleNextPyq = () => {
    playClick();
    setSelectedPyqKey(null);
    setPyqIdx((prev) => (prev + 1) % PYQ_SAMPLES.length);
  };

  const handleStartDuel = () => {
    playClick();
    setDuelTimeLeft(10);
    setDuelFeedback('idle');
    setDuelActive(true);
  };

  const handleAnswerDuel = (opt: string) => {
    playClick();
    if (!duelActive && duelFeedback === 'idle') {
      setDuelActive(true);
    }
    if (opt === currentDuel.answer) {
      setDuelFeedback('correct');
      setDuelStreak((s) => s + 1);
      setDuelActive(false);
      triggerBuddySpeech('Super fast! Formula streak badh gayi!');
    } else {
      setDuelFeedback('wrong');
      setDuelStreak(0);
      setDuelActive(false);
    }
  };

  const handleNextDuel = () => {
    playClick();
    setDuelIdx((prev) => (prev + 1) % FORMULA_DUELS.length);
    setDuelTimeLeft(10);
    setDuelFeedback('idle');
    setDuelActive(true);
  };

  const handleCyclePalette = (idx: number) => {
    playClick();
    setPalette((prev) => prev.map((st, i) => (i === idx ? PALETTE_CYCLE[st] : st)));
  };

  const toggleStage = (stageKey: MasteryStageKey) => {
    playClick();
    setMasteryDone((prev) => {
      const next = prev.includes(stageKey)
        ? prev.filter((id) => id !== stageKey)
        : [...prev, stageKey];
      try {
        window.localStorage.setItem(HOME_MASTERY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleToggleTrifecta = (taskId: string) => {
    playClick();
    setTrifectaDone((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  // Derived metrics
  const sprintMins = String(Math.floor(sprintSeconds / 60)).padStart(2, '0');
  const sprintSecs = String(sprintSeconds % 60).padStart(2, '0');
  const sprintProgress = 1 - sprintSeconds / (25 * 60);
  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - sprintProgress);

  const masteryPercent = Math.round((masteryDone.length / 5) * 100);
  const trifectaXp = trifectaDone.length * 50;
  const heroXpEarnedToday = completedTasks.length * 40 + trifectaXp;
  const answeredCount = palette.filter((s) => s === 'answered').length;
  const markedCount = palette.filter((s) => s === 'marked').length;

  return (
    <PageLayout>
      <SeoHead
        title="prepskm.in — One Desk for JEE & NEET. Zero Chaos. Pure Rank."
        description="Handwritten notes, chapter-wise DPPs, authentic NTA CBT mocks, Apex Arena duels, and a live Preps AI whiteboard tutor — 100% free forever."
        canonicalPath="/"
      />

      {/* =====================================================================
          HERO SECTION — Deep Obsidian + Airy Glows + 3D Chroma-Key Robot Stage
         ===================================================================== */}
      <section className="relative overflow-hidden pt-10 pb-14 lg:pt-14 lg:pb-20">
        {/* Subtle ambient radial glows (automatically muted on crisp editorial/brutalist themes) */}
        <div
          aria-hidden="true"
          className="preps-hero-glow pointer-events-none absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full blur-[130px] opacity-20"
          style={{ background: 'radial-gradient(circle, var(--accent-secondary) 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="preps-hero-glow pointer-events-none absolute top-12 right-0 w-[500px] h-[500px] rounded-full blur-[130px] opacity-20"
          style={{ background: 'radial-gradient(circle, var(--accent-secondary) 0%, transparent 72%)' }}
        />
        <div
          aria-hidden="true"
          className="preps-hero-glow pointer-events-none absolute -bottom-24 left-1/3 w-[440px] h-[440px] rounded-full blur-[130px] opacity-18"
          style={{ background: 'radial-gradient(circle, var(--accent-primary) 0%, transparent 72%)' }}
        />

        <ResponsiveContainer>
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-7 items-center">
            {/* LEFT COLUMN: Slogan, Subheadline, CTAs & Stats */}
            <div className="lg:col-span-6 min-w-0 space-y-5">
              {/* Hero Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 preps-badge text-xs sm:text-sm tracking-wide max-w-full">
                <span className="truncate font-semibold">JEE, NEET &amp; Class 9–12 · 100% Free Forever</span>
              </div>

              {/* Main Hero Slogan */}
              <h1 className="font-display text-4xl sm:text-[2.75rem] xl:text-[3.1rem] font-bold leading-[1.12] preps-text-primary">
                <span className="block">One desk for JEE &amp; NEET.</span>
                <span className="block preps-text-secondary">Zero chaos.</span>
                <span className="relative inline-block mt-1">
                  <span style={{ color: 'var(--accent-primary)' }}>
                    Pure Rank.
                  </span>
                  {/* Theme-Adaptive Brush Underline */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 260 18"
                    fill="none"
                    className="w-full h-4 -mt-1.5 overflow-visible"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M3 13C56 4.5 148 3 257 10.5"
                      stroke="var(--accent-primary)"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M16 15.5C94 11 174 9.5 244 14"
                      stroke="var(--accent-secondary)"
                      strokeOpacity="0.55"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              {/* Subheadline */}
              <p className="text-base sm:text-lg leading-relaxed preps-text-secondary max-w-xl">
                Handwritten notes, chapter-wise DPPs, authentic NTA CBT mocks, Apex Arena duels, and a live Preps AI
                whiteboard tutor — all 100% free inside one focused workspace.
              </p>

              {/* Primary & Secondary CTAs (Auth-Aware Primary Action) */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                {firebaseUser ? (
                  <Link
                    to="/workspace"
                    onClick={() => playNav()}
                    data-testid="hero-primary-cta"
                    className="inline-flex items-center gap-2 px-6 py-3.5 preps-btn-primary preps-cli-prompt text-lg font-bold whitespace-nowrap"
                  >
                    <span>Continue Studying</span>
                    <ArrowRight className="w-5 h-5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    data-testid="hero-primary-cta"
                    onClick={() => {
                      playClick();
                      openOnboardingModal();
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3.5 preps-btn-primary preps-cli-prompt text-lg font-bold whitespace-nowrap cursor-pointer"
                  >
                    <span>Start Free</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                )}

                <a
                  href="#five-spaces"
                  onClick={() => playNav()}
                  className="inline-flex items-center gap-2 px-6 py-3.5 preps-btn-secondary text-lg font-bold whitespace-nowrap"
                >
                  <span>See What&apos;s Inside</span>
                </a>
              </div>

              {/* Clean Metric Strip */}
              <div
                className="grid grid-cols-3 gap-4 pt-4 max-w-lg"
                style={{ borderTop: 'var(--border-width) solid var(--border-color)' }}
              >
                <div>
                  <p className="font-mono text-xl sm:text-2xl font-bold preps-text-primary tabular-nums">1,00,000+</p>
                  <p className="text-xs sm:text-sm preps-text-secondary">Practice Questions</p>
                </div>
                <div>
                  <p className="font-mono text-xl sm:text-2xl font-bold preps-text-accent tabular-nums">3,771</p>
                  <p className="text-xs sm:text-sm preps-text-secondary">Mapped Concepts</p>
                </div>
                <div>
                  <p className="font-mono text-xl sm:text-2xl font-bold preps-text-accent-primary tabular-nums">100%</p>
                  <p className="text-xs sm:text-sm preps-text-secondary">Free Forever</p>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Compact Study Hub Widget (PrepsBot Scholar Card — Fully Theme-Adaptive) */}
            <div className="lg:col-span-6 min-w-0">
              <div
                data-testid="prepsbot-scholar-card"
                className="relative preps-bot-card p-4 sm:p-5 overflow-hidden"
              >
                {/* Subtle radial interior aura */}
                <div
                  aria-hidden="true"
                  className="preps-hero-glow pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 35%, var(--accent-soft), transparent 72%)',
                  }}
                />

                {/* Top Control Strip: PrepSMBot Avatar Pill + Speech Bubble + Voice Controls */}
                <div className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 mb-2.5">
                  <div
                    className="flex items-center gap-2.5 px-3 py-1.5 preps-bot-bubble max-w-xs sm:max-w-sm shadow-sm"
                    data-testid="prepbot-speech-bubble"
                  >
                    <img
                      src={HOME_SCHOLAR_ROBOT_IMAGE}
                      alt="PrepsKM Scholar Robot Avatar"
                      draggable={false}
                      className="w-9 h-9 object-contain shrink-0 bg-transparent bot-motion-prepsbot"
                    />
                    <motion.p
                      key={activeBubbleText}
                      initial={{ opacity: 0.65, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                      className="text-sm font-medium leading-snug"
                    >
                      {activeBubbleText}
                    </motion.p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="sr-only" htmlFor="home-gemini-voice-select">
                      Select Voice
                    </label>
                    <select
                      id="home-gemini-voice-select"
                      aria-label="Tutor Voice"
                      value={selectedVoice}
                      onChange={(e) => handleSelectGeminiVoice(e.target.value as GeminiVoiceName)}
                      className="h-8 px-2.5 preps-bot-tile text-[11px] font-mono font-semibold focus:outline-none"
                    >
                      {GEMINI_VOICES.map((voice) => (
                        <option
                          key={voice.id}
                          value={voice.id}
                          style={{ backgroundColor: 'var(--surface-card)', color: 'var(--text-primary)' }}
                        >
                          Voice: {voice.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleHearBuddy}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 preps-btn-primary text-xs font-bold whitespace-nowrap"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isSpeaking ? 'Speaking...' : 'Hear Buddy'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleVoice}
                      aria-label={voiceEnabled ? 'Mute PrepBot voice' : 'Unmute PrepBot voice'}
                      title={voiceEnabled ? 'Voice On (click to mute)' : 'Voice Off (click to unmute)'}
                      className="inline-flex items-center justify-center w-8 h-8 preps-bot-tile"
                    >
                      {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Central Stage: 3D Chroma-Keyed Mascot + 4 Compact Interactive Daily Task Cards */}
                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 items-center gap-2.5 py-0.5">
                  {/* Left 2 Orbiting Cards */}
                  <div className="sm:col-span-4 space-y-2 order-2 sm:order-1">
                    {ORBITAL_TASKS.slice(0, 2).map((task) => {
                      const done = completedTasks.includes(task.id);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleToggleOrbitalTask(task)}
                          aria-pressed={done}
                          className="w-full text-left p-2.5 preps-bot-tile cursor-pointer"
                          style={{
                            borderColor: done ? 'var(--accent-primary)' : undefined,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${task.dotColor}`} />
                              <span>{task.label}</span>
                            </span>
                            <span
                              className="w-4 h-4 rounded flex items-center justify-center shrink-0 border"
                              style={{
                                backgroundColor: done ? 'var(--accent-primary)' : 'transparent',
                                borderColor: done ? 'var(--accent-primary)' : 'var(--border-color)',
                                color: done ? 'var(--text-on-accent)' : 'transparent',
                              }}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          </div>
                          <p className="text-[11px] preps-bot-tile-muted mt-0.5 pl-3.5">{task.meta}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Center Transparent Floating Education Scholar Robot (Zero Circle / Zero BG) */}
                  <div className="sm:col-span-4 flex flex-col items-center justify-center gap-2 order-1 sm:order-2">
                    <motion.button
                      type="button"
                      data-testid="home-scholar-robot"
                      onClick={handleHearBuddy}
                      aria-label="Tap PrepsKM Scholar Robot to hear study motivation"
                      whileHover={{ y: -6, scale: 1.07, rotate: 2 }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                      className="group relative w-44 h-44 sm:w-52 sm:h-52 bg-transparent border-0 p-0 flex items-center justify-center cursor-pointer focus:outline-none"
                    >
                      <span
                        aria-hidden="true"
                        className="preps-hero-glow pointer-events-none absolute inset-4 rounded-full blur-2xl opacity-45 group-hover:opacity-70 transition-opacity"
                        style={{
                          background:
                            'radial-gradient(circle, var(--accent-soft) 0%, transparent 80%)',
                        }}
                      />
                      <motion.img
                        src={HOME_SCHOLAR_ROBOT_IMAGE}
                        alt="PrepsKM Education Scholar Robot"
                        draggable={false}
                        animate={{
                          y: [0, -10, 0],
                          rotate: [-2.5, 2.5, -2.5],
                          scale: isSpeaking ? [1, 1.04, 1] : [1, 1.015, 1],
                        }}
                        transition={{
                          duration: isSpeaking ? 1.4 : 3.6,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="relative z-10 w-full h-full object-contain select-none drop-shadow-[0_14px_22px_rgba(0,0,0,0.28)]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-24 h-2.5 rounded-full bg-black/25 blur-md prepsbot-shadow"
                      />
                    </motion.button>
                    <button
                      type="button"
                      onClick={handleHearBuddy}
                      className="px-3.5 py-1.5 preps-bot-bubble text-[11px] font-mono font-bold whitespace-nowrap cursor-pointer"
                    >
                      PrepsBot Scholar · Tap to Talk
                    </button>
                  </div>

                  {/* Right 2 Orbiting Cards */}
                  <div className="sm:col-span-4 space-y-2 order-3">
                    {ORBITAL_TASKS.slice(2, 4).map((task) => {
                      const done = completedTasks.includes(task.id);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => handleToggleOrbitalTask(task)}
                          aria-pressed={done}
                          className="w-full text-left p-2.5 preps-bot-tile cursor-pointer"
                          style={{
                            borderColor: done ? 'var(--accent-primary)' : undefined,
                          }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-bold leading-tight">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${task.dotColor}`} />
                              <span>{task.label}</span>
                            </span>
                            <span
                              className="w-4 h-4 rounded flex items-center justify-center shrink-0 border"
                              style={{
                                backgroundColor: done ? 'var(--accent-primary)' : 'transparent',
                                borderColor: done ? 'var(--accent-primary)' : 'var(--border-color)',
                                color: done ? 'var(--text-on-accent)' : 'transparent',
                              }}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          </div>
                          <p className="text-[11px] preps-bot-tile-muted mt-0.5 pl-3.5">{task.meta}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Quick Shortcuts Row (PYQs, Mock Test, AI Chat, Apex Arena) */}
                <div
                  data-testid="hero-quick-shortcuts"
                  className="relative z-20 grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3"
                  style={{ borderTop: '1px solid var(--bot-card-border)' }}
                >
                  {HERO_QUICK_SHORTCUTS.map((sc) => {
                    const Icon = sc.icon;
                    return (
                      <Link
                        key={sc.id}
                        to={sc.to}
                        onClick={() => playNav()}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 preps-bot-tile text-xs font-bold whitespace-nowrap"
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                        <span>{sc.label}</span>
                      </Link>
                    );
                  })}
                </div>

                {/* Live Daily Study Progress Tracker (Tasks + XP Earned Today) */}
                <div
                  className="relative z-20 mt-3 pt-2.5"
                  style={{ borderTop: '1px solid var(--bot-card-border)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className="preps-bot-muted font-medium">Daily Study Progress</span>
                    <div className="flex items-center gap-2.5 font-mono font-bold tabular-nums">
                      <span data-testid="daily-progress-label" className="preps-bot-text">
                        {completedTasks.length} / {ORBITAL_TASKS.length} tasks
                      </span>
                      <span style={{ color: 'var(--bot-xp-color, var(--accent-primary))' }}>+{heroXpEarnedToday} XP today</span>
                    </div>
                  </div>
                  <div
                    className="h-2.5 rounded-full overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bot-tile-bg)',
                      border: '1px solid var(--bot-tile-border)',
                    }}
                  >
                    <motion.div
                      className="h-full rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                      initial={false}
                      animate={{ width: `${(completedTasks.length / ORBITAL_TASKS.length) * 100}%` }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ResponsiveContainer>
      </section>

      {/* =====================================================================
          INFINITE SMOOTH MARQUEE BAR
         ===================================================================== */}
      <div className="preps-marquee-bar py-3.5 overflow-hidden">
        <div className="preps-marquee-track">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center shrink-0">
              {MARQUEE_ITEMS.map((item) => (
                <div
                  key={`${dup}-${item}`}
                  className="inline-flex items-center gap-3 px-6 text-base sm:text-lg preps-text-primary whitespace-nowrap"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          INTERACTIVE "FIVE SPACES" SPLIT SECTION
         ===================================================================== */}
      <section id="five-spaces" className="py-16 lg:py-20">
        <ResponsiveContainer>
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-xs uppercase tracking-[0.18em] preps-text-accent mb-2">
              Inside Your Study Desk
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold preps-text-primary">
              Five focused spaces. <span className="hand-underscore">Zero tab fatigue.</span>
            </h2>
            <p className="text-lg preps-text-secondary mt-3">
              Every tool you switch between during JEE &amp; NEET prep now lives under one fast keyboard-friendly roof.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Selector List */}
            <div className="lg:col-span-5 flex flex-col gap-2.5" role="tablist" aria-label="Five study spaces">
              {FIVE_SPACES.map((space) => {
                const Icon = space.icon;
                const active = space.id === activeSpace.id;
                return (
                  <button
                    key={space.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      playClick();
                      setActiveSpaceId(space.id);
                    }}
                    className="w-full text-left px-4 py-3.5 preps-surface-card preps-surface-card-interactive flex items-center justify-between gap-3"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : undefined,
                      backgroundColor: active ? 'var(--surface-elevated)' : undefined,
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="w-10 h-10 flex items-center justify-center shrink-0 preps-surface-subcard"
                        style={{
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          borderColor: active ? 'var(--accent-primary)' : undefined,
                        }}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold preps-text-primary truncate">{space.shortTitle}</p>
                        <p className="text-sm preps-text-secondary truncate">{space.tagline}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold preps-text-secondary shrink-0">{space.num}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Active Space Showcase Panel */}
            <div className="lg:col-span-7">
              <motion.div
                key={activeSpace.id}
                initial={{ opacity: 0.6, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
                role="tabpanel"
                className={`h-full obsidian-card ${activeSpace.glowClass} p-6 sm:p-8 flex flex-col justify-between gap-6`}
              >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <span className="font-mono text-xs font-bold uppercase tracking-widest px-3 py-1 preps-badge">
                        Space {activeSpace.num}
                      </span>
                      <span className="text-sm preps-text-secondary">100% Free Access</span>
                    </div>

                    <h3 className="font-display text-2xl sm:text-3xl font-bold preps-text-primary">
                      {activeSpace.title}
                    </h3>
                    <p className="text-lg preps-text-secondary mt-2.5 leading-relaxed">{activeSpace.description}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
                      {activeSpace.tools.map((tool) => (
                        <div
                          key={tool.name}
                          className="preps-surface-subcard p-3.5"
                        >
                          <p className="font-display text-base font-bold preps-text-primary leading-snug">{tool.name}</p>
                          <p className="text-sm preps-text-secondary mt-1 leading-snug">{tool.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className="pt-4 flex items-center justify-between gap-4"
                    style={{ borderTop: 'var(--border-width) solid var(--border-color)' }}
                  >
                    <span className="text-sm preps-text-secondary">No credit card · No paywall</span>
                    <Link
                      to={activeSpace.to}
                      onClick={() => playNav()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 preps-btn-primary text-base font-bold whitespace-nowrap"
                    >
                      <span>{activeSpace.ctaLabel}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
              </motion.div>
            </div>
          </div>
        </ResponsiveContainer>
      </section>

      {/* =====================================================================
          6 INTERACTIVE BENTO GRID WIDGETS (Real JEE/NEET Interactive Previews)
         ===================================================================== */}
      <section
        id="interactive-lab"
        className="py-14 lg:py-20"
        style={{ borderTop: 'var(--border-width) solid var(--border-color)' }}
      >
        <ResponsiveContainer>
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-xs uppercase tracking-[0.18em] preps-text-accent-primary mb-2">
              Try It Live Right Here
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold preps-text-primary">
              Built to feel like your <span className="hand-underscore-blue">real study desk.</span>
            </h2>
            <p className="text-lg preps-text-secondary mt-2.5">
              Every card below is interactive — test a PYQ, spin up a 25-minute focus sprint, or beat the 10-second
              formula clock.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {/* WIDGET 1: PYQ QUICK-CHECK */}
            <article className="obsidian-card obsidian-glow-cyan p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono text-xs font-bold preps-text-accent uppercase tracking-wider">
                    PYQ Quick-Check
                  </span>
                  <span className="font-mono text-xs preps-text-secondary tabular-nums">
                    {pyqIdx + 1} / {PYQ_SAMPLES.length}
                  </span>
                </div>
                <p className="text-xs font-mono preps-text-accent-primary mb-1.5">{currentPyq.tag}</p>
                <h3 className="font-display text-xl font-bold preps-text-primary leading-snug">{currentPyq.question}</h3>

                <div className="space-y-2 mt-4">
                  {currentPyq.options.map((opt) => {
                    const isSelected = selectedPyqKey === opt.key;
                    const isRight = opt.key === currentPyq.correctKey;
                    let stateClasses = 'preps-surface-subcard hover:opacity-95';
                    if (selectedPyqKey) {
                      if (isRight) {
                        stateClasses = 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200';
                      } else if (isSelected) {
                        stateClasses = 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-200';
                      }
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handlePyqChoice(opt.key)}
                        className={`w-full text-left px-3.5 py-2.5 border transition-all flex items-center gap-3 text-base ${stateClasses}`}
                        style={{ borderRadius: 'var(--radius-btn)' }}
                      >
                        <span className="font-mono text-xs font-bold w-6 h-6 rounded-md bg-black/10 dark:bg-white/10 flex items-center justify-center shrink-0">
                          {opt.key}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedPyqKey && (
                  <div
                    data-testid="pyq-solution-box"
                    className="mt-3 p-3 preps-surface-subcard text-sm preps-text-primary"
                  >
                    <span className="font-bold preps-text-accent">
                      {selectedPyqKey === currentPyq.correctKey ? 'Correct (+4)! ' : 'Solution: '}
                    </span>
                    {currentPyq.solution}
                  </div>
                )}
              </div>

              <div
                className="flex items-center justify-between pt-3"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <button
                  type="button"
                  onClick={handleNextPyq}
                  className="text-sm font-bold preps-text-accent hover:underline inline-flex items-center gap-1"
                >
                  <span>Next PYQ</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <Link to="/dpp" onClick={() => playNav()} className="text-sm preps-text-secondary hover:preps-text-primary">
                  Full DPP Bank →
                </Link>
              </div>
            </article>

            {/* WIDGET 2: 25M DEEP SPRINT TIMER */}
            <article className="obsidian-card obsidian-glow-orange p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold preps-text-accent-primary uppercase tracking-wider inline-flex items-center gap-1.5">
                    <Timer className="w-3.5 h-3.5" />
                    25m Deep Sprint
                  </span>
                  <span className="text-xs font-mono preps-text-secondary">
                    {sprintRunning ? 'FOCUS LIVE' : 'READY'}
                  </span>
                </div>

                <div className="flex items-center gap-5 my-4">
                  <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                    <svg className="w-24 h-24 -rotate-90" viewBox="0 0 88 88">
                      <circle cx="44" cy="44" r={ringRadius} stroke="var(--border-color)" strokeWidth="6" fill="none" />
                      <circle
                        cx="44"
                        cy="44"
                        r={ringRadius}
                        stroke="var(--accent-primary)"
                        strokeWidth="6"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                        className="transition-all duration-300"
                      />
                    </svg>
                    <span
                      data-testid="sprint-timer-display"
                      className="absolute font-mono text-lg font-bold preps-text-primary tabular-nums"
                    >
                      {sprintMins}:{sprintSecs}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-display text-2xl font-bold preps-text-primary">Pomodoro Desk</h3>
                    <p className="text-sm preps-text-secondary leading-snug">
                      Lock in 25 minutes of uninterrupted PYQs or NCERT revision.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setSprintRunning((r) => !r);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 preps-btn-primary text-base font-bold"
                  >
                    {sprintRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{sprintRunning ? 'Pause Sprint' : 'Start Sprint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setSprintRunning(false);
                      setSprintSeconds(25 * 60);
                    }}
                    aria-label="Reset 25 minute sprint timer"
                    className="inline-flex items-center justify-center w-11 h-11 preps-btn-secondary"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                className="flex items-center justify-between pt-3 text-sm"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <span className="preps-text-secondary">Zero-phone mode</span>
                <Link to="/workspace" onClick={() => playNav()} className="font-bold preps-text-accent-primary hover:underline">
                  Open Full Workspace →
                </Link>
              </div>
            </article>

            {/* WIDGET 3: 10S APEX ARENA FORMULA DUEL */}
            <article className="obsidian-card obsidian-glow-blue p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs font-bold preps-text-accent uppercase tracking-wider inline-flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5" />
                    10s Formula Duel
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="duel-streak"
                      className="inline-flex items-center gap-1 font-mono text-xs font-bold preps-text-accent-primary tabular-nums"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      {duelStreak} streak
                    </span>
                    <span
                      data-testid="duel-timer"
                      className="font-mono text-xs font-bold px-2 py-0.5 preps-badge tabular-nums"
                    >
                      {duelTimeLeft}s
                    </span>
                  </div>
                </div>

                <p className="text-xs font-mono preps-text-secondary mb-1">{currentDuel.subject}</p>
                <h3 className="font-display text-xl font-bold preps-text-primary leading-snug">{currentDuel.prompt}</h3>

                <div className="grid grid-cols-3 gap-2 mt-4">
                  {currentDuel.options.map((opt) => {
                    const isAns = opt === currentDuel.answer;
                    let cls = 'preps-surface-subcard';
                    if (duelFeedback !== 'idle' && isAns) {
                      cls = 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleAnswerDuel(opt)}
                        className={`px-2.5 py-2.5 border font-mono text-sm font-bold transition-all ${cls}`}
                        style={{ borderRadius: 'var(--radius-btn)' }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 min-h-[28px]">
                  {duelFeedback === 'idle' ? (
                    <button
                      type="button"
                      onClick={handleStartDuel}
                      className="text-sm font-bold preps-text-accent hover:underline inline-flex items-center gap-1"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{duelActive ? 'Clock running — tap fast!' : 'Start 10s Clock'}</span>
                    </button>
                  ) : (
                    <>
                      <span
                        className={`text-sm font-bold ${
                          duelFeedback === 'correct' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {duelFeedback === 'correct'
                          ? 'Bullseye! Streak +1'
                          : duelFeedback === 'timeout'
                            ? `Time up! Ans: ${currentDuel.answer}`
                            : `Ans: ${currentDuel.answer}`}
                      </span>
                      <button
                        type="button"
                        onClick={handleNextDuel}
                        className="text-sm font-bold preps-text-accent-primary hover:underline"
                      >
                        Next Duel →
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div
                className="flex items-center justify-between pt-3 text-sm"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <span className="preps-text-secondary">Apex Arena Clash</span>
                <Link to="/arena" onClick={() => playNav()} className="font-bold preps-text-accent hover:underline">
                  Play Arena →
                </Link>
              </div>
            </article>

            {/* WIDGET 4: 15-BUBBLE NTA CBT PALETTE */}
            <article className="obsidian-card obsidian-glow-cyan p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-bold preps-text-accent uppercase tracking-wider">
                    NTA CBT Palette
                  </span>
                  <span data-testid="palette-counts" className="font-mono text-xs preps-text-secondary tabular-nums">
                    {answeredCount} Ans · {markedCount} Rev
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold preps-text-primary">15-Bubble Exam Grid</h3>
                <p className="text-sm preps-text-secondary mt-1">
                  Tap any bubble to cycle Unanswered → Answered → Marked → Skipped.
                </p>

                <div className="grid grid-cols-5 gap-2 mt-4">
                  {palette.map((status, idx) => {
                    const colorMap: Record<PaletteStatus, string> = {
                      unanswered: 'preps-surface-subcard preps-text-secondary',
                      answered: 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-200',
                      marked: 'bg-purple-500/20 border-purple-500 text-purple-700 dark:text-purple-200',
                      skipped: 'bg-orange-500/20 border-orange-500 text-orange-700 dark:text-orange-200',
                    };
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleCyclePalette(idx)}
                        aria-label={`Question ${idx + 1}: ${status}`}
                        className={`h-10 border font-mono text-xs font-bold transition-transform active:scale-95 ${colorMap[status]}`}
                        style={{ borderRadius: 'var(--radius-btn)' }}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs preps-text-secondary"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Ans
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-purple-500" /> Marked
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-orange-500" /> Skipped
                </span>
                <Link to="/cbt-mocks" onClick={() => playNav()} className="text-sm font-bold preps-text-accent hover:underline">
                  Full CBT →
                </Link>
              </div>
            </article>

            {/* WIDGET 5: 5-STAGE CHAPTER MASTERY TRACKER */}
            <article className="obsidian-card obsidian-glow-blue p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-bold preps-text-accent uppercase tracking-wider">
                    5-Stage Mastery
                  </span>
                  <span data-testid="mastery-percent" className="font-mono text-xs font-bold preps-text-accent tabular-nums">
                    {masteryPercent}% Mastered
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold preps-text-primary">Electrostatics Tracker</h3>
                <p className="text-sm preps-text-secondary mt-1">
                  Toggle each checkpoint to verify true chapter readiness.
                </p>

                <div className="h-2.5 rounded-full preps-surface-subcard overflow-hidden mt-4">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                    initial={false}
                    animate={{ width: `${masteryPercent}%` }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                  />
                </div>

                <div className="grid grid-cols-5 gap-1.5 mt-4 relative z-10">
                  {MASTERY_STAGES.map((stage) => {
                    const active = masteryDone.includes(stage.key);
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        data-testid={`mastery-stage-${stage.key}`}
                        aria-pressed={active}
                        onClick={() => toggleStage(stage.key)}
                        className="relative z-10 cursor-pointer py-2.5 px-1 preps-surface-subcard text-center transition-colors flex flex-col items-center gap-1 select-none"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : undefined,
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        <CheckCircle2 className="pointer-events-none w-4 h-4" />
                        <span className="pointer-events-none text-xs font-bold leading-none">
                          {stage.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="flex items-center justify-between pt-3 text-sm"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <span className="preps-text-secondary">Class 11–12 Full Syllabus</span>
                <Link to="/materials" onClick={() => playNav()} className="font-bold preps-text-accent hover:underline">
                  All Chapters →
                </Link>
              </div>
            </article>

            {/* WIDGET 6: DAILY TRIFECTA + LAUNCH PREPS AI TUTOR */}
            <article className="obsidian-card obsidian-glow-orange p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-xs font-bold preps-text-accent-primary uppercase tracking-wider">
                    Daily Trifecta
                  </span>
                  <span data-testid="trifecta-xp" className="font-mono text-xs font-bold preps-text-accent-primary tabular-nums">
                    +{trifectaXp} XP
                  </span>
                </div>
                <h3 className="font-display text-xl font-bold preps-text-primary">Today&apos;s Non-Negotiables</h3>

                <div className="space-y-2 mt-4">
                  {DAILY_TRIFECTA.map((goal) => {
                    const checked = trifectaDone.includes(goal.id);
                    return (
                      <button
                        key={goal.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => handleToggleTrifecta(goal.id)}
                        className="w-full text-left px-3.5 py-2.5 preps-surface-subcard transition-all flex items-center justify-between gap-3"
                        style={{
                          borderColor: checked ? 'var(--accent-primary)' : undefined,
                        }}
                      >
                        <span className="flex items-center gap-2.5 text-sm">
                          <span
                            className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: checked ? 'var(--accent-primary)' : 'transparent',
                              borderColor: checked ? 'var(--accent-primary)' : 'var(--border-color)',
                              color: checked ? 'var(--text-on-accent)' : 'transparent',
                            }}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                          <span className={checked ? 'line-through preps-text-secondary' : 'preps-text-primary'}>
                            {goal.label}
                          </span>
                        </span>
                        <span className="font-mono text-xs font-bold preps-text-accent-primary shrink-0">+{goal.xp}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="pt-3"
                style={{ borderTop: '1px solid var(--border-color)' }}
              >
                <Link
                  to="/preps-ai"
                  onClick={() => playNav()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 preps-btn-primary text-base font-bold"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Launch Preps AI Tutor</span>
                </Link>
              </div>
            </article>
          </div>
        </ResponsiveContainer>
      </section>

      {/* =====================================================================
          4 FREE SUBJECT TRACKS (Physics, Chemistry, Maths, Biology)
         ===================================================================== */}
      <section
        className="py-14 lg:py-20"
        style={{ borderTop: 'var(--border-width) solid var(--border-color)' }}
      >
        <ResponsiveContainer>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] preps-text-accent mb-2">
                4 Free Subject Tracks
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold preps-text-primary">
                Pick your subject. <span className="hand-underscore">Master every chapter.</span>
              </h2>
            </div>
            <Link
              to="/materials"
              onClick={() => playNav()}
              className="inline-flex items-center gap-1.5 font-display text-lg font-bold preps-text-accent-primary hover:underline whitespace-nowrap"
            >
              <span>Browse Full Syllabus</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {SUBJECT_TRACKS.map((track) => {
              const Icon = track.icon;
              return (
                <Link
                  key={track.id}
                  to={track.to}
                  onClick={() => playNav()}
                  className={`group obsidian-card preps-surface-card-interactive ${track.glowClass} p-6 flex flex-col justify-between gap-5 transition-transform duration-200 hover:-translate-y-1`}
                >
                  <div>
                    <div
                      className="w-12 h-12 flex items-center justify-center preps-surface-subcard mb-4"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="font-display text-2xl font-bold preps-text-primary">{track.title}</h3>
                    <p className="text-base preps-text-secondary mt-1.5 leading-snug">{track.subtitle}</p>
                  </div>

                  <div
                    className="pt-3.5 flex items-center justify-between gap-2"
                    style={{ borderTop: '1px solid var(--border-color)' }}
                  >
                    <span className="font-mono text-xs preps-text-secondary">{track.chapters}</span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform group-hover:translate-x-1 shrink-0 preps-text-accent-primary"
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </ResponsiveContainer>
      </section>
    </PageLayout>
  );
}

export default HomePage;
