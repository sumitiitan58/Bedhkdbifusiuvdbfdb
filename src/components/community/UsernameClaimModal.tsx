import { useEffect, useState } from 'react';
import { AtSign, CheckCircle2, Loader2, Sparkles, X, AlertCircle } from 'lucide-react';
import {
  checkUsernameAvailability,
  claimOrUpdateUsername,
  normalizeUsername,
  suggestUsernames,
  type PublicProfileRecord,
} from '../../services/communityService';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface UsernameClaimModalProps {
  open: boolean;
  onClose?: () => void;
  canClose: boolean;
  uid: string;
  initialDisplayName: string;
  email?: string;
  photoURL?: string;
  cohortId: string;
  existingProfile: PublicProfileRecord | null;
  onSaved: (profile: PublicProfileRecord) => void;
}

export function UsernameClaimModal({
  open,
  onClose,
  canClose,
  uid,
  initialDisplayName,
  email,
  photoURL,
  cohortId,
  existingProfile,
  onSaved,
}: UsernameClaimModalProps) {
  const [usernameInput, setUsernameInput] = useState(
    existingProfile?.username || normalizeUsername(initialDisplayName || email?.split('@')[0] || '')
  );
  const [displayName, setDisplayName] = useState(existingProfile?.displayName || initialDisplayName || 'Student');
  const [targetExam, setTargetExam] = useState(
    existingProfile?.targetExam || (cohortId.includes('neet') ? 'NEET UG' : 'JEE Main & Adv')
  );
  const [statusNote, setStatusNote] = useState(
    existingProfile?.statusNote || 'Solving PYQs & daily mocks'
  );
  const [dailyFocusGoalHours, setDailyFocusGoalHours] = useState(
    existingProfile?.dailyFocusGoalHours ?? 8
  );
  const [suggestions] = useState<string[]>(() => suggestUsernames(initialDisplayName, email));

  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    checked: string;
    valid: boolean;
    available: boolean;
    reason?: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (existingProfile) {
      setUsernameInput(existingProfile.username);
      setDisplayName(existingProfile.displayName);
      setTargetExam(existingProfile.targetExam || (cohortId.includes('neet') ? 'NEET UG' : 'JEE Main & Adv'));
      setStatusNote(existingProfile.statusNote || 'Solving PYQs & daily mocks');
      setDailyFocusGoalHours(existingProfile.dailyFocusGoalHours ?? 8);
    }
  }, [open, existingProfile, cohortId]);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeUsername(usernameInput);
    if (!normalized) {
      setAvailability(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setChecking(true);
      try {
        const res = await checkUsernameAvailability(normalized, uid);
        setAvailability({
          checked: res.normalized,
          valid: res.valid,
          available: res.available,
          reason: res.reason,
        });
      } catch {
        setAvailability(null);
      } finally {
        setChecking(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [usernameInput, uid, open]);

  if (!open) return null;

  const normalized = normalizeUsername(usernameInput);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!normalized || normalized.length < 3) {
      setError('Please enter a username with at least 3 characters (a-z, 0-9, underscore).');
      return;
    }
    setSaving(true);
    try {
      const saved = await claimOrUpdateUsername({
        uid,
        username: normalized,
        displayName: displayName.trim() || normalized,
        photoURL,
        cohortId,
        targetExam,
        statusNote,
        dailyFocusGoalHours,
      });
      playSuccess();
      onSaved(saved);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save username. Try another handle.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Claim unique community username"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => {
        if (canClose && onClose) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0D1424] border border-cyan-500/25 shadow-2xl p-6 space-y-5 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#22D3EE] flex items-center gap-1.5">
              <AtSign className="w-3.5 h-3.5" />
              Unique Student Identity
            </p>
            <h2 className="font-display text-xl font-bold mt-1">
              {existingProfile ? 'Edit Community Profile' : 'Claim Your Unique @username'}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              Every student on PrepsKM has one unique handle so friends can invite you to private study rooms and tag you in doubts.
            </p>
          </div>
          {canClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="community-username-input">
              Unique Username
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#22D3EE]">
                @
              </span>
              <input
                id="community-username-input"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={24}
                placeholder="aarav_jee27"
                className="w-full pl-8 pr-9 py-2.5 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-sm font-mono text-white placeholder:text-[#64748B] focus:outline-none"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2">
                {checking ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#22D3EE]" />
                ) : availability && availability.checked === normalized ? (
                  availability.available ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                  )
                ) : null}
              </span>
            </div>

            {availability && availability.checked === normalized && (
              <p
                className={`text-[11px] font-medium ${
                  availability.available ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {availability.available
                  ? `@${normalized} is available!`
                  : availability.reason || `@${normalized} is unavailable.`}
              </p>
            )}

            {!existingProfile && suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] font-mono uppercase text-[#64748B]">Suggestions:</span>
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      playClick();
                      setUsernameInput(s);
                    }}
                    className="px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-cyan-500/15 border border-white/[0.08] text-[11px] font-mono text-[#CBD5E1] hover:text-[#22D3EE] transition-colors"
                  >
                    @{s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="community-display-name">
                Display Name
              </label>
              <input
                id="community-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                className="w-full px-3 py-2 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs text-white focus:outline-none"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="community-target-exam">
                Target Exam
              </label>
              <select
                id="community-target-exam"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs text-white focus:outline-none"
              >
                <option value="JEE Main & Adv">JEE Main &amp; Adv</option>
                <option value="NEET UG">NEET UG</option>
                <option value="Class 12 Boards">Class 12 Boards</option>
                <option value="Class 11 Foundation">Class 11 Foundation</option>
                <option value="Class 9-10 Foundation">Class 9-10 Foundation</option>
                <option value="SAT / AP / Global">SAT / AP / Global</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="community-status-note">
              Current Study Status
            </label>
            <input
              id="community-status-note"
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              maxLength={140}
              placeholder="e.g. Practicing Electrostatics & Organic Mechanisms"
              className="w-full px-3 py-2 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs text-white placeholder:text-[#64748B] focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold text-[#CBD5E1]" htmlFor="community-focus-hours">
                Daily Study Goal
              </label>
              <span className="font-mono font-bold text-[#22D3EE]">{dailyFocusGoalHours} hrs / day</span>
            </div>
            <input
              id="community-focus-hours"
              type="range"
              min={2}
              max={16}
              value={dailyFocusGoalHours}
              onChange={(e) => setDailyFocusGoalHours(Number(e.target.value))}
              className="w-full accent-[#22D3EE]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || checking || (availability !== null && !availability.available)}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] hover:opacity-95 text-[#060A14] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-45 transition-opacity"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {saving ? 'Locking Username...' : existingProfile ? 'Save Profile Changes' : `Claim @${normalized || 'username'}`}
          </button>
        </form>
      </div>
    </div>
  );
}
