import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Globe,
  Pause,
  Play,
  Share2,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { UNIVERSAL_BLUEPRINT_QUESTIONS } from '../data/globalBlueprintData';
import { useAuth } from '../context/AuthContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { playClick, playSuccess } from '../utils/soundEffects';

interface CoOpFriend {
  id: string;
  handle: string;
  track: string;
  streakDays: number;
  status: string;
  focusMinsToday: number;
}

const DEMO_COOP_FRIENDS: CoOpFriend[] = [
  { id: 'f1', handle: '@aarav_jee27', track: 'JEE Main', streakDays: 19, status: 'Solving Rotational Mechanics', focusMinsToday: 115 },
  { id: 'f2', handle: '@meera_neet', track: 'NEET UG', streakDays: 24, status: 'In 50m Pomodoro Focus', focusMinsToday: 140 },
  { id: 'f3', handle: '@kabir_adv', track: 'JEE Advanced', streakDays: 12, status: 'Calculus PYQ Sprint', focusMinsToday: 75 },
  { id: 'f4', handle: '@sana_12th', track: 'Class 12 Board', streakDays: 16, status: 'Revising Gauss Law Notes', focusMinsToday: 90 },
];

const PRESET_NUDGES = [
  '10-min drill left — don’t break our Co-Op streak!',
  'Join my 25m Silent Study Squad block!',
  'Beat my 5-question Formula Duel score!',
  'Awesome accuracy jump today — keep going!',
];

const LEAGUE_BOARDS = {
  city: [
    { rank: 1, name: '@rohan_kota', region: 'Kota · JEE', hours: 38.5, accuracy: 91 },
    { rank: 2, name: '@ananya_del', region: 'Delhi · NEET', hours: 36.2, accuracy: 93 },
    { rank: 3, name: '@dev_blr', region: 'Bengaluru · JEE', hours: 34.0, accuracy: 89 },
  ],
  global: [
    { rank: 1, name: '@aditya_pat', region: 'Patna · JEE Adv', hours: 41.0, accuracy: 94 },
    { rank: 2, name: '@priya_hyd', region: 'Hyderabad · NEET UG', hours: 37.5, accuracy: 92 },
    { rank: 3, name: '@aryan_pune', region: 'Pune · JEE Main', hours: 35.4, accuracy: 90 },
  ],
};

export default function SocialSquadsPage() {
  const { profile, firebaseUser } = useAuth();
  const { progression } = usePrepskm2();
  const [activeTab, setActiveTab] = useState<'duel' | 'squads' | 'streaks' | 'sunday'>('squads');

  // 1v1 Async Formula Duel
  const [duelStarted, setDuelStarted] = useState(false);
  const [duelIdx, setDuelIdx] = useState(0);
  const [duelScore, setDuelScore] = useState(0);
  const [duelStartTs, setDuelStartTs] = useState<number>(0);
  const [duelDoneSec, setDuelDoneSec] = useState<number | null>(null);
  const [copiedDuelLink, setCopiedDuelLink] = useState(false);
  const [rivalIdx, setRivalIdx] = useState(0);

  const DUEL_RIVALS = [
    { handle: '@rohan_kota', score: 4, elapsedSec: 68, tag: 'Kota · JEE' },
    { handle: '@ananya_del', score: 4, elapsedSec: 72, tag: 'Delhi · NEET' },
    { handle: '@dev_blr', score: 3, elapsedSec: 79, tag: 'Bengaluru · JEE' },
    { handle: '@mei_sg', score: 5, elapsedSec: 64, tag: 'Singapore · IB HL' },
  ];
  const opponentBenchmark = DUEL_RIVALS[rivalIdx % DUEL_RIVALS.length];

  const duelQuestions = useMemo(() => {
    const pool = UNIVERSAL_BLUEPRINT_QUESTIONS;
    if (pool.length <= 1) return pool;
    const offset = (1 + rivalIdx * 2) % pool.length;
    return [...pool.slice(offset), ...pool.slice(0, offset)].slice(0, 5);
  }, [rivalIdx]);

  const handleAnswerDuel = (key: string) => {
    const q = duelQuestions[duelIdx];
    const isCorrect = key === q.correctKey;
    if (isCorrect) {
      playSuccess();
      setDuelScore((s) => s + 1);
    } else {
      playClick();
    }

    if (duelIdx + 1 >= duelQuestions.length) {
      const sec = Math.max(5, Math.round((Date.now() - duelStartTs) / 1000));
      setDuelDoneSec(sec);
    } else {
      setDuelIdx((i) => i + 1);
    }
  };

  // Multiplayer Silent Study Squad (6-digit invite room + synced Pomodoro)
  const [roomCode, setRoomCode] = useState('PKM-482');
  const [squadSubject, setSquadSubject] = useState('Physics · Electrostatics');
  const [squadRunning, setSquadRunning] = useState(false);
  const [squadSeconds, setSquadSeconds] = useState(25 * 60);
  const [copiedRoom, setCopiedRoom] = useState(false);

  useEffect(() => {
    if (!squadRunning) return;
    if (squadSeconds <= 0) {
      setSquadRunning(false);
      playSuccess();
      return;
    }
    const id = window.setTimeout(() => setSquadSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [squadRunning, squadSeconds]);

  // Co-Op Friend Nudges (Zero Free-Text Moderation!)
  const [nudgeToast, setNudgeToast] = useState<string | null>(null);
  const [leagueScope, setLeagueScope] = useState<'city' | 'global'>('global');

  const nextSundayInfo = useMemo(() => {
    const now = new Date();
    const diffDays = (7 - now.getDay()) % 7 || 7;
    const sun = new Date(now);
    sun.setDate(now.getDate() + diffDays);
    return {
      daysLeft: diffDays,
      dateLabel: sun.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }),
    };
  }, []);

  const userName = profile?.displayName || firebaseUser?.displayName || 'You';
  const mins = String(Math.floor(squadSeconds / 60)).padStart(2, '0');
  const secs = String(squadSeconds % 60).padStart(2, '0');

  return (
    <PageLayout>
      <SeoHead
        title="Zero-Moderation Study Squads, 1v1 Duels & Sunday Global Mocks | Prepskm"
        description="Connect via safe @handles, challenge friends to 1v1 Formula Duels, join 6-digit Silent Study Squads, send 1-tap Co-Op Streak nudges, and compete in Sunday Live Global Mocks."
        canonicalPath="/social"
      />

      <ResponsiveContainer className="py-8 sm:py-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
              Zero-Moderation Friendly Social Ecosystem
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              Study Squads, 1v1 Duels &amp; Global Leagues
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
              Duolingo-level accountability with zero toxic free-text chatrooms — race friends in identical KaTeX duels, study silently in 6-digit Pomodoro rooms, and trigger 1-tap streak nudges.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs font-semibold text-emerald-300 shrink-0">
            <ShieldCheck className="w-4 h-4" />
            <span>Safe Telemetry Only · Zero Free-Text DMs</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-800">
          {(
            [
              { id: 'squads', label: 'Silent Study Squads', icon: Users },
              { id: 'duel', label: '1v1 Formula Duels', icon: Swords },
              { id: 'streaks', label: 'Co-Op Streaks & Nudges', icon: Flame },
              { id: 'sunday', label: 'Sunday Global Mocks & Leagues', icon: Globe },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClick();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#0B1120] border-slate-800 text-slate-300 hover:border-cyan-500/40 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ============================================================
            TAB 1: 1v1 FORMULA & MINI-MOCK ASYNC DUELS
           ============================================================ */}
        {activeTab === 'duel' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            {!duelStarted ? (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
                    Async 5-Question KaTeX Sprint (Live or 24h Challenge)
                  </p>
                  <h2 className="font-display text-2xl font-bold text-white">
                    Race {opponentBenchmark.handle} on Identical High-Yield Questions
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Both players receive the exact same 5 JEE/NEET/SAT STEM questions. Beat {opponentBenchmark.score}/5 in under {opponentBenchmark.elapsedSec}s to claim the Winner Card and share your duel invite link!
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playSuccess();
                      setDuelStarted(true);
                      setDuelIdx(0);
                      setDuelScore(0);
                      setDuelDoneSec(null);
                      setDuelStartTs(Date.now());
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-[#060A14] text-sm font-bold cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    Start 1v1 Sprint Now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setRivalIdx((prev) => (prev + 1) % DUEL_RIVALS.length);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Switch Rival ({opponentBenchmark.tag})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      if (navigator.clipboard) {
                        void navigator.clipboard.writeText('https://www.prepskm.in/social?duel=sprint-01');
                      }
                      setCopiedDuelLink(true);
                      window.setTimeout(() => setCopiedDuelLink(false), 2400);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedDuelLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4 text-[#00D4FF]" />}
                    {copiedDuelLink ? 'Duel Link Copied!' : 'Copy Invite Link'}
                  </button>
                </div>
              </div>
            ) : duelDoneSec !== null ? (
              <div className="space-y-5">
                <div className="p-5 rounded-2xl bg-gradient-to-br from-[#12203D] to-[#060A14] border border-cyan-500/40 text-center space-y-3">
                  <Trophy className="w-10 h-10 text-[#FF7A00] mx-auto" />
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    {duelScore > opponentBenchmark.score ||
                    (duelScore === opponentBenchmark.score && duelDoneSec <= opponentBenchmark.elapsedSec)
                      ? 'Victory! You Won the 1v1 Formula Duel!'
                      : 'Close Duel! Ready for a Rematch?'}
                  </h2>
                  <div className="grid grid-cols-2 gap-4 max-w-md mx-auto pt-2 font-mono tabular-nums">
                    <div className="p-3.5 rounded-xl bg-[#0B1120] border border-cyan-500/40">
                      <p className="text-xs text-slate-400">{userName}</p>
                      <p className="text-2xl font-extrabold text-[#00D4FF] mt-1">{duelScore} / 5</p>
                      <p className="text-xs text-slate-300">{duelDoneSec}s total</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#0B1120] border border-slate-700">
                      <p className="text-xs text-slate-400">{opponentBenchmark.handle}</p>
                      <p className="text-2xl font-extrabold text-white mt-1">
                        {opponentBenchmark.score} / 5
                      </p>
                      <p className="text-xs text-slate-300">{opponentBenchmark.elapsedSec}s total</p>
                    </div>
                  </div>
                </div>
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setDuelStarted(false);
                      setDuelDoneSec(null);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Play Rematch
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#00D4FF] font-bold">
                    Question {duelIdx + 1} / {duelQuestions.length} · {duelQuestions[duelIdx].subject}
                  </span>
                  <span className="text-emerald-300 font-bold tabular-nums">
                    Score: {duelScore}
                  </span>
                </div>
                <p className="p-4 rounded-xl bg-[#060A14] border border-slate-800 text-sm sm:text-base text-white leading-relaxed">
                  {duelQuestions[duelIdx].stemLatex}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {duelQuestions[duelIdx].options.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleAnswerDuel(opt.key)}
                      className="text-left p-4 rounded-xl bg-[#060A14] border border-slate-800 hover:border-[#00D4FF]/60 text-white transition-all cursor-pointer"
                    >
                      <span className="font-mono text-xs font-bold text-[#00D4FF]">Option {opt.key}</span>
                      <p className="mt-1 font-mono text-sm font-semibold">{opt.latex}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: MULTIPLAYER SILENT STUDY SQUADS (6-DIGIT ROOM)
           ============================================================ */}
        {activeTab === 'squads' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
                    Synced Pomodoro · No Cameras · No Voice Chaos
                  </p>
                  <h2 className="font-display text-xl font-bold text-white mt-0.5">
                    Silent Study Squad Room: <span className="font-mono text-[#FF9E3D]">{roomCode}</span>
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      const rand = `PKM-${Math.floor(100 + Math.random() * 900)}`;
                      setRoomCode(rand);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    New Room Code
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSuccess();
                      if (navigator.clipboard) {
                        void navigator.clipboard.writeText(`https://www.prepskm.in/social?squad=${roomCode}`);
                      }
                      setCopiedRoom(true);
                      window.setTimeout(() => setCopiedRoom(false), 2200);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedRoom ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedRoom ? 'Copied' : 'Invite'}
                  </button>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-[#060A14] border border-slate-800 text-center space-y-4">
                <p className="font-mono text-5xl sm:text-6xl font-extrabold text-white tabular-nums tracking-tight">
                  {mins}:{secs}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {[25, 50].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        playClick();
                        setSquadRunning(false);
                        setSquadSeconds(m * 60);
                      }}
                      className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono font-bold text-slate-200 cursor-pointer"
                    >
                      {m}m Focus
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setSquadRunning((r) => !r);
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-[#060A14] text-xs font-bold cursor-pointer"
                  >
                    {squadRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {squadRunning ? 'Pause Squad Timer' : 'Start Synced Timer'}
                  </button>
                </div>
                <div className="pt-2">
                  <label className="text-[11px] text-slate-400 mr-2">Your Live Subject Badge:</label>
                  <select
                    value={squadSubject}
                    onChange={(e) => setSquadSubject(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#0B1120] border border-slate-700 text-xs font-semibold text-[#00D4FF]"
                  >
                    <option>Physics · Electrostatics</option>
                    <option>Chemistry · Chemical Bonding</option>
                    <option>Mathematics · Definite Integration</option>
                    <option>Biology · Genetics &amp; NCERT</option>
                    <option>JEE Main · Full PCM Sprint</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-white">
                Active Desk Presence ({DEMO_COOP_FRIENDS.length + 1} studying silently)
              </h3>
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-blue-950/35 border border-cyan-500/40 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-white">{userName} (You)</p>
                    <p className="text-[#00D4FF]">{squadSubject}</p>
                  </div>
                  <span className="font-mono text-emerald-300 font-bold">
                    {squadRunning ? 'Focusing' : 'Ready'}
                  </span>
                </div>
                {DEMO_COOP_FRIENDS.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-xl bg-[#060A14]/85 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-mono font-bold text-white">{f.handle}</p>
                      <p className="text-slate-400">{f.status}</p>
                    </div>
                    <span className="font-mono text-[#FF9E3D] font-bold tabular-nums">
                      {f.focusMinsToday}m
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: CO-OP FRIEND STREAKS & 1-TAP PRESET NUDGES
           ============================================================ */}
        {activeTab === 'streaks' && (
          <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Co-Op Friend Streaks &amp; 1-Tap Accountability Nudges
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Zero free-text DMs — pick a preset accountability nudge to protect shared streaks safely.
              </p>
            </div>

            {nudgeToast && (
              <div className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/50 text-xs font-semibold text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{nudgeToast}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {DEMO_COOP_FRIENDS.map((friend, idx) => (
                <div
                  key={friend.id}
                  className="p-4 rounded-xl bg-[#060A14]/90 border border-slate-800 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-white">{friend.handle}</p>
                      <p className="text-xs text-slate-400">
                        {friend.track} · {friend.status}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FF7A00]/15 border border-[#FF7A00]/40 font-mono text-xs font-bold text-[#FF9E3D] tabular-nums">
                      <Flame className="w-3.5 h-3.5" />
                      {friend.streakDays}d Co-Op
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playSuccess();
                      const msg = PRESET_NUDGES[idx % PRESET_NUDGES.length];
                      setNudgeToast(`Sent preset nudge to ${friend.handle}: "${msg}"`);
                      window.setTimeout(() => setNudgeToast(null), 4000);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-[#2563EB] text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    <BellRing className="w-3.5 h-3.5 text-[#00D4FF]" />
                    <span>Send 1-Tap Nudge: &ldquo;{PRESET_NUDGES[idx % PRESET_NUDGES.length]}&rdquo;</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: SUNDAY LIVE GLOBAL MOCKS & CITY/GLOBAL LEAGUES
           ============================================================ */}
        {activeTab === 'sunday' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-2xl bg-gradient-to-br from-[#0F1E3A] to-[#0B1120] border border-cyan-500/35 p-6 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#FF7A00]">
                Automated Global Live Test Windows
              </p>
              <h2 className="font-display text-2xl font-extrabold text-white">
                Sunday Live Global Mock — Opens in {nextSundayInfo.daysLeft}d
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Two timezone-friendly windows every Sunday ({nextSundayInfo.dateLabel}): <strong>09:00 IST (Asia/EU)</strong> and <strong>10:00 EST (Americas)</strong>. Instant global percentile &amp; watermarked Shareable Rank Cards included.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  to="/cbt-mocks"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] text-[#060A14] text-xs font-bold"
                >
                  Practice Warm-Up CBT Mock →
                </Link>
                <span className="inline-flex items-center px-3 py-2 rounded-xl bg-[#060A14]/70 border border-slate-700 font-mono text-xs text-[#00D4FF] tabular-nums">
                  Your Season XP: {progression.seasonXp.toLocaleString('en-IN')} XP
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-white">
                  Weekly Focus &amp; Accuracy Leagues
                </h3>
                <div className="inline-flex rounded-lg bg-[#060A14] border border-slate-800 p-0.5 text-xs">
                  {(['global', 'city'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        playClick();
                        setLeagueScope(s);
                      }}
                      className={`px-3 py-1 rounded-md font-bold cursor-pointer ${
                        leagueScope === s ? 'bg-[#2563EB] text-white' : 'text-slate-400'
                      }`}
                    >
                      {s === 'global' ? 'Global League' : 'India City League'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 font-mono text-xs tabular-nums">
                {LEAGUE_BOARDS[leagueScope].map((row) => (
                  <div
                    key={row.name}
                    className="p-3.5 rounded-xl bg-[#060A14]/85 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#FF7A00]/20 text-[#FF9E3D] font-bold flex items-center justify-center">
                        #{row.rank}
                      </span>
                      <div>
                        <p className="font-bold text-white">{row.name}</p>
                        <p className="text-[11px] font-sans text-slate-400">{row.region}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#00D4FF]">{row.hours} hrs/wk</p>
                      <p className="text-[11px] text-emerald-400">{row.accuracy}% accuracy</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </ResponsiveContainer>
    </PageLayout>
  );
}
