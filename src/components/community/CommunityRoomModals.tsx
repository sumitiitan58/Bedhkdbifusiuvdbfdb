import { useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Hash,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plus,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import {
  COMMUNITY_CATEGORIES,
  createCommunityRoom,
  joinRoomByInviteCode,
  lookupUserByUsername,
  normalizeUsername,
  sendRoomInviteByUsername,
  type CommunityRoomCategory,
  type CommunityRoomRecord,
  type PublicProfileRecord,
  type RoomVisibility,
} from '../../services/communityService';
import { playClick, playSuccess } from '../../utils/soundEffects';

export function CreateRoomModal({
  open,
  onClose,
  profile,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  profile: PublicProfileRecord;
  onCreated: (room: CommunityRoomRecord) => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CommunityRoomCategory>('Study Group');
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [requireApproval, setRequireApproval] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Room name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const room = await createCommunityRoom({
        creator: profile,
        name,
        description,
        category,
        visibility,
        requireApproval: visibility === 'private' ? requireApproval : false,
      });
      playSuccess();
      setName('');
      setDescription('');
      onCreated(room);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Study Room"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0D1424] border border-cyan-500/25 shadow-2xl p-6 space-y-5 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#22D3EE] flex items-center gap-1.5">
              <Hash className="w-3.5 h-3.5" />
              New Live Room
            </p>
            <h2 className="font-display text-xl font-bold mt-0.5">Create a Study Room</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                {
                  id: 'public',
                  label: 'Public Room',
                  sub: 'Anyone can discover & join',
                  icon: Globe,
                },
                {
                  id: 'private',
                  label: 'Private Room',
                  sub: 'Invite code or @username only',
                  icon: Lock,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = visibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    playClick();
                    setVisibility(opt.id);
                  }}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    selected
                      ? 'bg-[#22D3EE]/12 border-[#22D3EE] text-white'
                      : 'bg-[#070B14] border-white/[0.1] text-[#94A3B8] hover:border-white/25'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-1.5 ${selected ? 'text-[#22D3EE]' : ''}`} />
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[10px] opacity-80 mt-0.5">{opt.sub}</p>
                </button>
              );
            })}
          </div>

          {visibility === 'private' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#070B14] border border-amber-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                className="mt-0.5 rounded border-white/20 accent-[#22D3EE]"
              />
              <span className="text-xs leading-snug text-[#CBD5E1]">
                <strong className="text-[#FF9E3D] block">Require Admin Approval Queue</strong>
                Students joining via your 6-character invite code wait in your approval queue until you approve them.
              </span>
            </label>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="new-room-name">
              Room Name
            </label>
            <input
              id="new-room-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="e.g. Rotational Motion Midnight Grind"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-sm text-white placeholder:text-[#64748B] focus:outline-none"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="new-room-category">
              Topic / Category
            </label>
            <select
              id="new-room-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityRoomCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs text-white focus:outline-none"
            >
              {COMMUNITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#CBD5E1]" htmlFor="new-room-desc">
              Description (optional)
            </label>
            <textarea
              id="new-room-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={240}
              placeholder="What will your group solve or discuss in this room?"
              className="w-full px-3.5 py-2 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs text-white placeholder:text-[#64748B] focus:outline-none"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={creating || name.trim().length < 2}
            className="w-full py-2.5 px-4 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#060A14] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-45 transition-colors"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {creating ? 'Creating Room...' : `Create ${visibility === 'private' ? 'Private' : 'Public'} Room`}
          </button>
        </form>
      </div>
    </div>
  );
}

export function InviteToRoomModal({
  open,
  onClose,
  room,
  profile,
}: {
  open: boolean;
  onClose: () => void;
  room: CommunityRoomRecord | null;
  profile: PublicProfileRecord;
}) {
  const [handleInput, setHandleInput] = useState('');
  const [previewUser, setPreviewUser] = useState<PublicProfileRecord | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);

  if (!open || !room) return null;

  const shareUrl = `${window.location.origin}/community?join=${encodeURIComponent(room.inviteCode)}`;

  const handleCopy = (kind: 'code' | 'link', text: string) => {
    void navigator.clipboard?.writeText(text);
    playSuccess();
    setCopiedKey(kind);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleLookup = async (val: string) => {
    setHandleInput(val);
    setStatusMsg(null);
    const clean = normalizeUsername(val);
    if (clean.length < 3) {
      setPreviewUser(null);
      return;
    }
    setLookingUp(true);
    try {
      const found = await lookupUserByUsername(clean);
      setPreviewUser(found);
    } catch {
      setPreviewUser(null);
    } finally {
      setLookingUp(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const clean = normalizeUsername(handleInput);
    if (clean.length < 3) {
      setStatusMsg({ type: 'err', text: 'Enter a valid student @username (min 3 characters).' });
      return;
    }
    setSending(true);
    try {
      const invited = await sendRoomInviteByUsername({
        room,
        fromProfile: profile,
        targetUsername: clean,
      });
      playSuccess();
      setStatusMsg({
        type: 'ok',
        text: `Invite sent to @${invited.username} (${invited.displayName})! They can accept instantly in their Community inbox.`,
      });
      setHandleInput('');
      setPreviewUser(null);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send invite.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Invite peers to room"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0D1424] border border-cyan-500/25 shadow-2xl p-6 space-y-5 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#22D3EE] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              Invite Friends
            </p>
            <h2 className="font-display text-lg font-bold mt-0.5 truncate">{room.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invite by unique @username */}
        <form onSubmit={handleSendInvite} className="space-y-3">
          <label className="text-xs font-semibold text-[#CBD5E1] block" htmlFor="invite-username-input">
            Invite Directly by Unique @username
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-[#22D3EE]">
                @
              </span>
              <input
                id="invite-username-input"
                type="text"
                value={handleInput}
                onChange={(e) => void handleLookup(e.target.value)}
                placeholder="friend_username"
                className="w-full pl-8 pr-8 py-2.5 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] text-xs font-mono text-white placeholder:text-[#64748B] focus:outline-none"
              />
              {lookingUp && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#22D3EE] absolute right-2.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <button
              type="submit"
              disabled={sending || handleInput.trim().length < 3}
              className="px-4 py-2.5 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Invite
            </button>
          </div>

          {previewUser && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold text-emerald-300">
                  {previewUser.displayName} <span className="font-mono text-[#22D3EE]">@{previewUser.username}</span>
                </p>
                <p className="text-[11px] text-[#94A3B8]">{previewUser.targetExam || 'PrepsKM Student'}</p>
              </div>
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            </div>
          )}

          {statusMsg && (
            <div
              className={`p-3 rounded-xl text-xs border ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/12 border-rose-500/30 text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}
        </form>

        {/* Shareable Room Code & Link */}
        <div className="pt-3 border-t border-white/[0.08] space-y-3">
          <p className="text-xs font-semibold text-[#CBD5E1]">Or Share Room Invite Code &amp; Link</p>

          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#070B14] border border-white/[0.1]">
            <div>
              <p className="text-[10px] font-mono uppercase text-[#64748B]">Room Invite Code</p>
              <p className="font-mono text-sm font-bold text-[#FF9E3D] tracking-wider">{room.inviteCode}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('code', room.inviteCode)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copiedKey === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'code' ? 'Copied' : 'Copy Code'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleCopy('link', shareUrl)}
            className="w-full py-2.5 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5 text-[#22D3EE]" />}
            {copiedKey === 'link' ? 'Invite Link Copied!' : 'Copy Direct Join Link'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function JoinByCodeModal({
  open,
  onClose,
  profile,
  onJoined,
}: {
  open: boolean;
  onClose: () => void;
  profile: PublicProfileRecord;
  onJoined: (roomId: string, meta?: { pendingApproval?: boolean; roomName?: string }) => void;
}) {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setJoining(true);
    try {
      const res = await joinRoomByInviteCode(code, profile);
      playSuccess();
      setCode('');
      onJoined(res.roomId, {
        pendingApproval: res.pendingApproval,
        roomName: res.roomName,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room with that code.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Join room with invite code"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#0D1424] border border-cyan-500/25 shadow-2xl p-6 space-y-4 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FF9E3D] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              Room Invite Code
            </p>
            <h2 className="font-display text-lg font-bold mt-0.5">Join a Private or Public Room</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleJoin} className="space-y-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
            placeholder="PREPS-7K4M2B"
            maxLength={20}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B14] border border-white/[0.12] focus:border-[#22D3EE] font-mono text-sm uppercase tracking-wider text-white placeholder:text-[#64748B] focus:outline-none"
            required
          />
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={joining || code.trim().length < 4}
            className="w-full py-2.5 rounded-xl bg-[#FF7A00] hover:bg-[#FB923C] text-white font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            {joining ? 'Joining Room...' : 'Join Room Now'}
          </button>
        </form>
      </div>
    </div>
  );
}
