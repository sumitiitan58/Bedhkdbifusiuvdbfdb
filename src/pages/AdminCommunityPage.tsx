import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Eye,
  Lock,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { playClick } from '../utils/soundEffects';

interface AdminGroupSummary {
  id: string;
  name: string;
  description?: string;
  visibility: 'public' | 'private';
  inviteCode?: string;
  memberCount: number;
  createdByUsername?: string;
  createdByUid?: string;
  frozen?: boolean;
  groupImageUrl?: string;
}

interface AdminGroupMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderUsername: string;
  text: string;
  createdAtMs: number;
}

export default function AdminCommunityPage() {
  const { firebaseUser, hasAdminClaim, authReady } = useAuth();
  const [groups, setGroups] = useState<AdminGroupSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<AdminGroupSummary | null>(null);
  const [messages, setMessages] = useState<AdminGroupMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadAllGroups = async () => {
    setLoading(true);
    setStatusMsg(null);
    try {
      const snap = await getDocs(query(collection(db, 'communityRooms'), limit(150)));
      const rows: AdminGroupSummary[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? 'Untitled Group'),
            description: String(data.description ?? ''),
            visibility: (data.visibility === 'private' ? 'private' : 'public') as 'public' | 'private',
            inviteCode: data.inviteCode ? String(data.inviteCode) : undefined,
            memberCount: Number(data.memberCount ?? 0),
            createdByUsername: data.createdByUsername ? String(data.createdByUsername) : undefined,
            createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
            frozen: Boolean(data.frozen),
            groupImageUrl: data.groupImageUrl ? String(data.groupImageUrl) : undefined,
          };
        })
        .sort((a, b) => b.memberCount - a.memberCount);
      setGroups(rows);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to load groups.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && hasAdminClaim) {
      void loadAllGroups();
    }
  }, [authReady, hasAdminClaim]);

  const handleInspectGroup = async (group: AdminGroupSummary) => {
    playClick();
    setSelectedGroup(group);
    setLoadingMsgs(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'communityRooms', group.id, 'messages'),
          orderBy('createdAt', 'desc'),
          limit(60)
        )
      );
      const list: AdminGroupMessage[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as { toMillis?: () => number } | undefined;
        return {
          id: d.id,
          senderUid: String(data.authorUid ?? data.senderUid ?? ''),
          senderName: String(data.authorDisplayName ?? data.senderName ?? 'Student'),
          senderUsername: String(data.authorUsername ?? data.senderUsername ?? 'student'),
          text: String(data.text ?? ''),
          createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
        };
      });
      setMessages(list);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to inspect messages.');
    } finally {
      setLoadingMsgs(false);
    }
  };

  const handleDeleteMessage = async (groupId: string, msgId: string) => {
    playClick();
    try {
      await deleteDoc(doc(db, 'communityRooms', groupId, 'messages', msgId));
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setStatusMsg('Message deleted by Main Admin.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  const handleToggleFreeze = async (group: AdminGroupSummary) => {
    playClick();
    const nextFrozen = !group.frozen;
    try {
      await updateDoc(doc(db, 'communityRooms', group.id), {
        frozen: nextFrozen,
        updatedAt: serverTimestamp(),
      });
      setGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, frozen: nextFrozen } : g))
      );
      if (selectedGroup?.id === group.id) {
        setSelectedGroup({ ...group, frozen: nextFrozen });
      }
      setStatusMsg(nextFrozen ? `Group "${group.name}" frozen.` : `Group "${group.name}" unfrozen.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to update group freeze state.');
    }
  };

  const handleDeleteGroup = async (group: AdminGroupSummary) => {
    playClick();
    try {
      await deleteDoc(doc(db, 'communityRooms', group.id));
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
      if (selectedGroup?.id === group.id) {
        setSelectedGroup(null);
        setMessages([]);
      }
      setStatusMsg(`Group "${group.name}" permanently deleted.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to delete group.');
    }
  };

  const handleBanUser = async (targetUid: string, username: string) => {
    if (!targetUid) return;
    playClick();
    try {
      await setDoc(doc(db, 'bannedUsers', targetUid), {
        uid: targetUid,
        username,
        bannedByUid: firebaseUser?.uid ?? 'admin',
        reason: 'Community guidelines violation (Admin Master Panel)',
        bannedAt: serverTimestamp(),
      });
      setStatusMsg(`User @${username} (${targetUid}) added to bannedUsers list.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to ban user.');
    }
  };

  // Strictly gated behind Firebase Custom Claim claims.admin === true
  if (!authReady || !hasAdminClaim) {
    return (
      <PageLayout>
        <SeoHead
          title="Restricted Admin Panel | Prepskm"
          description="Restricted Prepskm Main Admin Community Moderation Dashboard."
          canonicalPath="/admin/community"
        />
        <ResponsiveContainer className="py-16">
          <div className="max-w-lg mx-auto rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
            <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
              Admin Custom Claim Required
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              This master moderation console is strictly locked behind Firebase Custom Claim <code className="font-mono">claims.admin === true</code>.
            </p>
            <Link
              to="/community"
              className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-bold"
            >
              Return to Study Groups
            </Link>
          </div>
        </ResponsiveContainer>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <SeoHead
        title="Prepskm Main Admin Community Master Dashboard | Prepskm"
        description="Master moderation panel for all Public & Private Prepskm study groups."
        canonicalPath="/admin/community"
      />
      <ResponsiveContainer className="py-6 sm:py-8 space-y-6">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#059669] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Firebase Custom Claim Verified · Master Moderation</span>
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#0F172A] dark:text-white">
              Community Master Admin Dashboard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Inspect all Public &amp; Private study groups, moderate live chat messages, freeze or delete groups, and ban abusive accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAllGroups()}
            className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Master List ({groups.length})</span>
          </button>
        </div>

        {statusMsg && (
          <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-sm font-semibold text-[#1D4ED8] dark:text-[#38BDF8]">
            {statusMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Master Group List */}
          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1D4ED8]" />
              <span>All Public &amp; Private Study Groups ({groups.length})</span>
            </h2>
            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
              {groups.map((g) => (
                <div
                  key={g.id}
                  className={`p-3.5 rounded-xl border space-y-2.5 ${
                    selectedGroup?.id === g.id
                      ? 'border-[#1D4ED8] bg-blue-50/50 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#111827]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-[#0F172A] dark:text-white truncate">
                          {g.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {g.visibility}
                        </span>
                        {g.frozen && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                            FROZEN
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {g.memberCount} members · Code: <span className="font-mono">{g.inviteCode || 'Public'}</span> · By @{g.createdByUsername || 'system'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleInspectGroup(g)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleFreeze(g)}
                      className="min-h-[36px] px-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1"
                    >
                      {g.frozen ? <Unlock className="w-3.5 h-3.5" /> : <Snowflake className="w-3.5 h-3.5" />}
                      <span>{g.frozen ? 'Unfreeze' : 'Freeze Group'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteGroup(g)}
                      className="min-h-[36px] px-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Group</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Inspector Pane */}
          <div className="lg:col-span-6 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="font-display text-base font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
              <span>
                {selectedGroup ? `Inspecting: ${selectedGroup.name}` : 'Select a group to inspect chat'}
              </span>
            </h2>

            {!selectedGroup ? (
              <div className="py-20 text-center text-sm text-slate-500">
                <Lock className="w-6 h-6 mx-auto mb-2 opacity-50" />
                Click <strong>Inspect Chat</strong> on any Public or Private group to moderate messages or ban users.
              </div>
            ) : loadingMsgs ? (
              <p className="py-12 text-center text-sm text-slate-500">Loading group chat messages…</p>
            ) : messages.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">No messages in this group yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0F172A] dark:text-white">
                        {m.senderName}{' '}
                        <span className="font-mono text-slate-500">@{m.senderUsername}</span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(m.createdAtMs).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 break-words">
                      {m.text || '[Image / Attachment]'}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeleteMessage(selectedGroup.id, m.id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete Message</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBanUser(m.senderUid, m.senderUsername)}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Ban className="w-3 h-3 text-rose-500" />
                        <span>Ban @{m.senderUsername}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </ResponsiveContainer>
    </PageLayout>
  );
}
