import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  AtSign,
  Bell,
  Camera,
  Check,
  Copy,
  Crown,
  Edit3,
  Globe,
  Hash,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Trash2,
  University,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { RichMathText } from '../components/math/KatexFormula';
import { UsernameClaimModal } from '../components/community/UsernameClaimModal';
import {
  CreateRoomModal,
  InviteToRoomModal,
  JoinByCodeModal,
} from '../components/community/CommunityRoomModals';
import {
  COUNSELLING_CUTOFFS,
  type CounsellingCategory,
} from '../data/prepskm2UpgradeData';
import {
  GROUP_MESSAGE_COOLDOWN_MS,
  MAX_GROUP_MESSAGE_CHARS,
  QUICK_REACTION_EMOJIS,
  compressCommunityChatImage,
  compressGroupAvatarWebp,
  deleteCommunityMessage,
  deleteCommunityRoom,
  editCommunityMessage,
  ensureStarterPublicRooms,
  isRecentlyOnline,
  joinCommunityRoom,
  joinRoomByInviteCode,
  leaveCommunityRoom,
  regenerateGroupInviteCode,
  removeGroupMember,
  respondToFollowRequest,
  respondToGroupJoinRequest,
  respondToRoomInvite,
  sendCommunityMessage,
  sendFollowRequest,
  sendRoomInviteByUsername,
  subscribeFollowingList,
  subscribeGroupJoinRequests,
  subscribeIncomingFollowRequests,
  subscribeIncomingInvites,
  subscribeOutgoingFollowRequests,
  subscribePublicDirectory,
  subscribePublicProfile,
  subscribePublicRooms,
  subscribeRoomById,
  subscribeRoomMembers,
  subscribeRoomMessages,
  subscribeUserJoinedRooms,
  toggleMessageReaction,
  togglePinCommunityMessage,
  updateGroupDetails,
  updatePublicProfileDetails,
  type CommunityMessageRecord,
  type CommunityRoomRecord,
  type FollowRecord,
  type FollowRequestRecord,
  type GroupJoinRequestRecord,
  type PublicProfileRecord,
  type RoomInviteRecord,
  type RoomMemberRecord,
  type UserJoinedRoomRecord,
} from '../services/communityService';
import { mountRtdbGroupChatConnection } from '../services/rtdbGroupChatService';
import { useAuth } from '../context/AuthContext';
import { useExam } from '../context/ExamContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { playClick, playSuccess } from '../utils/soundEffects';

type CommunityHubTab = 'chat' | 'peers' | 'counselling';

function formatMessageTime(ms: number): string {
  const diff = Date.now() - ms;
  if (diff < 45_000) return 'Just now';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST'
  );
}

export default function Community() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile, firebaseUser, cohortId, authReady, signInWithGoogle } = useAuth();
  const { trackConfig } = useExam();
  const { t } = useLanguage();
  const { setZenMode } = usePrepskm2();

  const uid = firebaseUser?.uid ?? null;

  // Main hub navigation
  const [activeHub, setActiveHub] = useState<CommunityHubTab>('chat');

  // Real-time Firestore state
  const [myPublicProfile, setMyPublicProfile] = useState<PublicProfileRecord | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [publicDirectory, setPublicDirectory] = useState<PublicProfileRecord[]>([]);
  const [publicRooms, setPublicRooms] = useState<CommunityRoomRecord[]>([]);
  const [joinedRooms, setJoinedRooms] = useState<UserJoinedRoomRecord[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<RoomInviteRecord[]>([]);
  const [incomingFollows, setIncomingFollows] = useState<FollowRequestRecord[]>([]);
  const [outgoingFollows, setOutgoingFollows] = useState<FollowRequestRecord[]>([]);
  const [followingList, setFollowingList] = useState<FollowRecord[]>([]);

  // Active room state
  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [activeRoom, setActiveRoom] = useState<CommunityRoomRecord | null>(null);
  const [roomMembers, setRoomMembers] = useState<RoomMemberRecord[]>([]);
  const [roomMessages, setRoomMessages] = useState<CommunityMessageRecord[]>([]);
  const [showPinnedBanner, setShowPinnedBanner] = useState(false);

  // Group Admin drawer state
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);
  const [uploadingGroupAvatar, setUploadingGroupAvatar] = useState(false);
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [joinRequests, setJoinRequests] = useState<GroupJoinRequestRecord[]>([]);

  // Modals & UI feedback
  const [usernameModalOpen, setUsernameModalOpen] = useState(false);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [joinCodeModalOpen, setJoinCodeModalOpen] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedMyHandle, setCopiedMyHandle] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [modalImage, setModalImage] = useState<{ src: string; caption: string } | null>(null);

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [compressingImg, setCompressingImg] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [cooldownEndsAt, setCooldownEndsAt] = useState(0);
  const [cooldownLeftMs, setCooldownLeftMs] = useState(0);
  const [replyingTo, setReplyingTo] = useState<CommunityMessageRecord | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [invitingPeerUid, setInvitingPeerUid] = useState<string | null>(null);
  const [followLoadingUid, setFollowLoadingUid] = useState<string | null>(null);
  const [roomSearch, setRoomSearch] = useState('');

  // Peer Directory filters
  const [peerQuery, setPeerQuery] = useState('');
  const [peerExamFilter, setPeerExamFilter] = useState<string>('All');

  // JoSAA & MCC Counselling state
  const [authority, setAuthority] = useState<'JoSAA' | 'MCC'>(() => trackConfig.counsellingAuthority);
  const [targetAir, setTargetAir] = useState<number>(authority === 'MCC' ? 4500 : 8500);
  const [category, setCategory] = useState<CounsellingCategory>('General');
  const [stateFilter, setStateFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'rank-asc' | 'rank-desc' | 'institute'>('rank-asc');

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const groupAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const seededOnceRef = useRef(false);

  const showToast = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  };

  // 1. Subscribe to public rooms & public peer directory (works for signed-in AND guests)
  useEffect(() => {
    const unsubRooms = subscribePublicRooms((rooms) => {
      setPublicRooms(rooms);
    });
    const unsubPeers = subscribePublicDirectory((peers) => {
      setPublicDirectory(peers);
    });
    return () => {
      unsubRooms();
      unsubPeers();
    };
  }, []);

  // 2. Subscribe to signed-in user's public profile, joined rooms, and pending invites
  useEffect(() => {
    if (!authReady) return;
    if (!uid) {
      setMyPublicProfile(null);
      setProfileLoaded(true);
      setJoinedRooms([]);
      setIncomingInvites([]);
      setIncomingFollows([]);
      setOutgoingFollows([]);
      setFollowingList([]);
      return;
    }

    setProfileLoaded(false);
    const unsubProf = subscribePublicProfile(uid, (prof) => {
      setMyPublicProfile(prof);
      setProfileLoaded(true);
    });
    const unsubJoined = subscribeUserJoinedRooms(uid, (rooms) => {
      setJoinedRooms(rooms.filter((r) => !r.roomId.startsWith('dm_')));
    });
    const unsubInvites = subscribeIncomingInvites(uid, (invites) => {
      setIncomingInvites(invites);
    });
    const unsubInFollows = subscribeIncomingFollowRequests(uid, (reqs) => {
      setIncomingFollows(reqs);
    });
    const unsubOutFollows = subscribeOutgoingFollowRequests(uid, (reqs) => {
      setOutgoingFollows(reqs);
    });
    const unsubFollowing = subscribeFollowingList(uid, (follows) => {
      setFollowingList(follows);
    });

    return () => {
      unsubProf();
      unsubJoined();
      unsubInvites();
      unsubInFollows();
      unsubOutFollows();
      unsubFollowing();
    };
  }, [uid, authReady]);

  // 3. Auto-prompt signed-in users without a unique @username
  useEffect(() => {
    if (authReady && uid && profileLoaded && !myPublicProfile) {
      setUsernameModalOpen(true);
    }
  }, [authReady, uid, profileLoaded, myPublicProfile]);

  // 4. Online presence heartbeat while on Community page
  useEffect(() => {
    if (!uid || !myPublicProfile) return;
    void updatePublicProfileDetails(uid, { isOnline: true }).catch(() => undefined);
    const timer = window.setInterval(() => {
      void updatePublicProfileDetails(uid, { isOnline: true }).catch(() => undefined);
    }, 45_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [uid, myPublicProfile?.username]);

  // 5. Seed starter public rooms once if Firestore has zero public rooms
  useEffect(() => {
    if (!myPublicProfile || seededOnceRef.current) return;
    if (publicRooms.length === 0) {
      seededOnceRef.current = true;
      void ensureStarterPublicRooms(myPublicProfile);
    }
  }, [myPublicProfile, publicRooms.length]);

  // 6. Auto-select first available room
  useEffect(() => {
    if (activeRoomId) return;
    if (joinedRooms.length > 0) {
      setActiveRoomId(joinedRooms[0].roomId);
    } else if (publicRooms.length > 0) {
      setActiveRoomId(publicRooms[0].id);
    }
  }, [activeRoomId, joinedRooms, publicRooms]);

  // 7. Handle shareable ?join=PREPS-XXXX invite link
  useEffect(() => {
    const joinCode = searchParams.get('join');
    if (!joinCode || !myPublicProfile) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('join');
      return next;
    });
    void joinRoomByInviteCode(joinCode, myPublicProfile)
      .then((res) => {
        playSuccess();
        if (res.pendingApproval) {
          showToast('ok', `Join request sent to "${res.roomName}"! Waiting for Group Admin approval.`);
        } else {
          setActiveRoomId(res.roomId);
          setActiveHub('chat');
          showToast('ok', `Joined room "${res.roomName}" via invite link!`);
        }
      })
      .catch((err) => {
        showToast('err', err instanceof Error ? err.message : 'Invite link invalid or expired.');
      });
  }, [searchParams, myPublicProfile, setSearchParams]);

  // 8. Subscribe to active room metadata, members, and live messages
  const isMemberOfActiveRoom = useMemo(() => {
    if (!uid || !activeRoomId) return false;
    return (
      roomMembers.some((m) => m.uid === uid) ||
      joinedRooms.some((jr) => jr.roomId === activeRoomId)
    );
  }, [uid, activeRoomId, roomMembers, joinedRooms]);

  useEffect(() => {
    if (!activeRoomId) {
      setActiveRoom(null);
      setRoomMembers([]);
      setRoomMessages([]);
      return;
    }
    const unsubRoom = subscribeRoomById(activeRoomId, (rm) => setActiveRoom(rm));
    const unsubMembers = subscribeRoomMembers(activeRoomId, (members) => setRoomMembers(members));
    return () => {
      unsubRoom();
      unsubMembers();
    };
  }, [activeRoomId]);

  useEffect(() => {
    if (!activeRoom) {
      setRoomMessages([]);
      return;
    }
    const unsubMsgs = subscribeRoomMessages(
      activeRoom.id,
      activeRoom.visibility,
      isMemberOfActiveRoom,
      (msgs) => setRoomMessages(msgs)
    );
    return () => unsubMsgs();
  }, [activeRoom?.id, activeRoom?.visibility, isMemberOfActiveRoom]);

  // 8b. RTDB live chat lifecycle: goOnline() only on chat mount, goOffline() immediately on unmount
  useEffect(() => {
    if (activeHub !== 'chat' || !activeRoomId) return;
    return mountRtdbGroupChatConnection();
  }, [activeHub, activeRoomId]);

  // 8c. Subscribe to private group approval queue for Group Admin
  useEffect(() => {
    if (!activeRoom || !uid || activeRoom.createdByUid !== uid) {
      setJoinRequests([]);
      return;
    }
    return subscribeGroupJoinRequests(activeRoom.id, (reqs) => setJoinRequests(reqs));
  }, [activeRoom?.id, activeRoom?.createdByUid, uid]);

  // 8d. 2-second group message anti-spam cooldown ticker
  useEffect(() => {
    if (!cooldownEndsAt) {
      setCooldownLeftMs(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, cooldownEndsAt - Date.now());
      setCooldownLeftMs(left);
      if (left === 0) setCooldownEndsAt(0);
    };
    tick();
    const id = window.setInterval(tick, 120);
    return () => window.clearInterval(id);
  }, [cooldownEndsAt]);

  // Smooth auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [roomMessages.length, activeRoomId]);

  // Computed lists
  const onlinePeersCount = useMemo(
    () => publicDirectory.filter((p) => isRecentlyOnline(p.lastSeenAtMs, p.isOnline)).length,
    [publicDirectory]
  );

  const joinedRoomIds = useMemo(() => new Set(joinedRooms.map((r) => r.roomId)), [joinedRooms]);

  const discoverPublicRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return publicRooms.filter((r) => {
      if (joinedRoomIds.has(r.id)) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [publicRooms, joinedRoomIds, roomSearch]);

  const filteredJoinedRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    if (!q) return joinedRooms;
    return joinedRooms.filter(
      (r) =>
        r.roomName.toLowerCase().includes(q) ||
        r.roomSlug.toLowerCase().includes(q) ||
        (r.category ?? '').toLowerCase().includes(q)
    );
  }, [joinedRooms, roomSearch]);

  const pinnedMessages = useMemo(
    () => roomMessages.filter((m) => m.isPinned),
    [roomMessages]
  );

  const filteredPeers = useMemo(() => {
    const q = peerQuery.trim().toLowerCase().replace(/^@/, '');
    return publicDirectory.filter((p) => {
      if (peerExamFilter !== 'All' && !(p.targetExam ?? '').toLowerCase().includes(peerExamFilter.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        (p.statusNote ?? '').toLowerCase().includes(q) ||
        (p.targetExam ?? '').toLowerCase().includes(q)
      );
    });
  }, [publicDirectory, peerQuery, peerExamFilter]);

  // Counselling computed rows (preserved 100%)
  const availableStates = useMemo(() => {
    const states = new Set<string>();
    COUNSELLING_CUTOFFS.filter((c) => c.authority === authority).forEach((c) => states.add(c.state));
    return ['All', ...Array.from(states).sort()];
  }, [authority]);

  const counsellingRows = useMemo(() => {
    const rows = COUNSELLING_CUTOFFS.filter((entry) => {
      if (entry.authority !== authority) return false;
      if (stateFilter !== 'All' && entry.state !== stateFilter) return false;
      return true;
    }).map((entry) => {
      const closingRank = entry.closingRanks[category];
      const chance: 'Safe' | 'Target' | 'Ambitious' =
        targetAir <= closingRank * 0.85
          ? 'Safe'
          : targetAir <= closingRank * 1.15
            ? 'Target'
            : 'Ambitious';
      return { ...entry, closingRank, chance };
    });

    return rows.sort((a, b) => {
      if (sortBy === 'rank-asc') return a.closingRank - b.closingRank;
      if (sortBy === 'rank-desc') return b.closingRank - a.closingRank;
      return a.institute.localeCompare(b.institute);
    });
  }, [authority, category, stateFilter, targetAir, sortBy]);

  // Handlers
  const requireSignedInProfile = (): PublicProfileRecord | null => {
    if (!uid) {
      void signInWithGoogle();
      return null;
    }
    if (!myPublicProfile) {
      setUsernameModalOpen(true);
      return null;
    }
    return myPublicProfile;
  };

  const handleJoinPublicRoom = async (room: CommunityRoomRecord) => {
    const prof = requireSignedInProfile();
    if (!prof) return;
    setJoiningRoomId(room.id);
    try {
      await joinCommunityRoom({ room, profile: prof });
      playSuccess();
      setActiveRoomId(room.id);
      setActiveHub('chat');
      showToast('ok', `Joined ${room.name}!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setJoiningRoomId(null);
    }
  };

  const handleLeaveActiveRoom = async () => {
    if (!uid || !activeRoom) return;
    try {
      await leaveCommunityRoom(activeRoom.id, uid);
      playClick();
      showToast('ok', `Left ${activeRoom.name}.`);
      const nextRoom = joinedRooms.find((r) => r.roomId !== activeRoom.id);
      setActiveRoomId(nextRoom?.roomId || publicRooms.find((r) => r.id !== activeRoom.id)?.id || '');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not leave room.');
    }
  };

  const handleDeleteActiveRoom = async () => {
    if (!uid || !activeRoom || activeRoom.createdByUid !== uid) return;
    try {
      await deleteCommunityRoom(activeRoom, uid);
      playClick();
      showToast('ok', `Deleted room "${activeRoom.name}".`);
      setActiveRoomId('');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete room.');
    }
  };

  const handleAttachImage = async (file: File | undefined) => {
    if (!file) return;
    setCompressingImg(true);
    try {
      const dataUrl = await compressCommunityChatImage(file);
      setDraftImage(dataUrl);
      playClick();
    } catch {
      showToast('err', 'Could not read image. Try PNG or JPG.');
    } finally {
      setCompressingImg(false);
    }
  };

  const handleSendMessage = async () => {
    const prof = requireSignedInProfile();
    if (!prof || !activeRoom) return;
    if (!draftText.trim() && !draftImage) return;
    if (Date.now() < cooldownEndsAt) {
      showToast('err', `Please wait ${Math.ceil(cooldownLeftMs / 1000)}s between messages.`);
      return;
    }

    const boundedText = draftText.slice(0, MAX_GROUP_MESSAGE_CHARS);

    setSendingMsg(true);
    try {
      if (!isMemberOfActiveRoom && activeRoom.visibility === 'public') {
        await joinCommunityRoom({ room: activeRoom, profile: prof });
      }
      await sendCommunityMessage({
        room: activeRoom,
        profile: prof,
        text: boundedText,
        imageDataUrl: draftImage,
        replyTo: replyingTo,
        examTag: prof.targetExam || (trackConfig.id === 'neet' ? 'NEET UG' : 'JEE'),
      });
      playSuccess();
      setDraftText('');
      setDraftImage(null);
      setReplyingTo(null);
      setCooldownEndsAt(Date.now() + GROUP_MESSAGE_COOLDOWN_MS);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleToggleReaction = async (msg: CommunityMessageRecord, emoji: string) => {
    const prof = requireSignedInProfile();
    if (!prof || !activeRoom) return;
    if (!isMemberOfActiveRoom) {
      showToast('err', 'Join this room first to react to messages.');
      return;
    }
    playClick();
    setReactionPickerMsgId(null);
    try {
      await toggleMessageReaction({
        roomId: activeRoom.id,
        message: msg,
        emoji,
        uid: prof.uid,
      });
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update reaction.');
    }
  };

  const handleSaveEdit = async (messageId: string) => {
    if (!activeRoom || !editingText.trim()) return;
    try {
      await editCommunityMessage(activeRoom.id, messageId, editingText);
      playSuccess();
      setEditingMsgId(null);
      setEditingText('');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not edit message.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeRoom) return;
    try {
      await deleteCommunityMessage(activeRoom.id, messageId);
      playClick();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const handleTogglePin = async (msg: CommunityMessageRecord) => {
    if (!activeRoom) return;
    try {
      await togglePinCommunityMessage(activeRoom.id, msg.id, Boolean(msg.isPinned));
      playClick();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Only room host can pin messages.');
    }
  };

  const handleRespondInvite = async (invite: RoomInviteRecord, accept: boolean) => {
    const prof = requireSignedInProfile();
    if (!prof) return;
    try {
      const joinedId = await respondToRoomInvite({ invite, profile: prof, accept });
      if (accept && joinedId) {
        playSuccess();
        setActiveRoomId(joinedId);
        setActiveHub('chat');
        showToast('ok', `Joined "${invite.roomName}"!`);
      } else {
        playClick();
        showToast('ok', `Declined invite to "${invite.roomName}".`);
      }
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not process invite.');
    }
  };

  const handleSendFollowRequest = async (peer: PublicProfileRecord) => {
    const prof = requireSignedInProfile();
    if (!prof || peer.uid === prof.uid) return;
    setFollowLoadingUid(peer.uid);
    try {
      await sendFollowRequest({ fromProfile: prof, targetPeer: peer });
      playSuccess();
      showToast('ok', `Follow request sent to @${peer.username}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send follow request.');
    } finally {
      setFollowLoadingUid(null);
    }
  };

  const handleRespondFollow = async (req: FollowRequestRecord, accept: boolean) => {
    const prof = requireSignedInProfile();
    if (!prof) return;
    try {
      await respondToFollowRequest({ request: req, myProfile: prof, accept });
      playSuccess();
      showToast('ok', accept ? `Accepted @${req.fromUsername}'s follow request!` : `Declined @${req.fromUsername}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not respond to follow request.');
    }
  };

  const handleUploadGroupAvatar = async (file: File | undefined) => {
    if (!file || !activeRoom || activeRoom.createdByUid !== uid) return;
    setUploadingGroupAvatar(true);
    try {
      const webpDataUrl = await compressGroupAvatarWebp(file);
      await updateGroupDetails(activeRoom.id, { groupImageUrl: webpDataUrl });
      playSuccess();
      showToast('ok', 'Group avatar updated (<60KB WebP)! Check your group header.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not upload group image.');
    } finally {
      setUploadingGroupAvatar(false);
    }
  };

  const handleSaveGroupSettings = async () => {
    if (!activeRoom || activeRoom.createdByUid !== uid) return;
    setSavingGroup(true);
    try {
      await updateGroupDetails(activeRoom.id, {
        name: editGroupName,
        description: editGroupDesc,
      });
      playSuccess();
      setGroupSettingsOpen(false);
      showToast('ok', 'Group details updated!');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not update group settings.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleKickMember = async (member: RoomMemberRecord) => {
    if (!activeRoom || activeRoom.createdByUid !== uid || member.uid === uid) return;
    try {
      await removeGroupMember(activeRoom.id, member.uid);
      playClick();
      showToast('ok', `Removed @${member.username} from ${activeRoom.name}.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  const handleRegenerateInviteCode = async () => {
    if (!activeRoom || activeRoom.createdByUid !== uid) return;
    setRegeneratingCode(true);
    try {
      const nextCode = await regenerateGroupInviteCode(activeRoom);
      playSuccess();
      showToast('ok', `Invite code rotated to ${nextCode}! Previous code is now invalid.`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not regenerate invite code.');
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleRespondJoinRequest = async (req: GroupJoinRequestRecord, approve: boolean) => {
    if (!activeRoom || !myPublicProfile || activeRoom.createdByUid !== uid) return;
    try {
      await respondToGroupJoinRequest({
        room: activeRoom,
        request: req,
        adminProfile: myPublicProfile,
        approve,
      });
      playSuccess();
      showToast(
        'ok',
        approve ? `Approved @${req.username} into ${activeRoom.name}!` : `Declined @${req.username}.`
      );
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not process join request.');
    }
  };

  const handleQuickInvitePeerToActiveRoom = async (peer: PublicProfileRecord) => {
    const prof = requireSignedInProfile();
    if (!prof || !activeRoom) return;
    setInvitingPeerUid(peer.uid);
    try {
      await sendRoomInviteByUsername({
        room: activeRoom,
        fromProfile: prof,
        targetUsername: peer.username,
      });
      playSuccess();
      showToast('ok', `Invited @${peer.username} to ${activeRoom.name}!`);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not send invite.');
    } finally {
      setInvitingPeerUid(null);
    }
  };

  return (
    <PageLayout>
      <SeoHead
        title="Prepskm Student Community — JEE & NEET Study Groups"
        description="Join moderated Public or Private JEE, NEET, CBSE & Bihar Board (BSEB) study groups, follow peers, and solve doubts together with zero 1-on-1 DMs."
        canonicalPath="/community"
      />

      <ResponsiveContainer className="py-5 sm:py-7 space-y-5">
        {/* Top Live Community Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#1D4ED8] dark:text-[#22D3EE]">
              PREPSKM STUDY GROUPS · MODERATED GROUP-ONLY COMMUNITY
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] mt-0.5">
              Prepskm Student Community &amp; Study Groups
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#059669]/10 border border-[#059669]/30 text-xs font-semibold text-[#059669] dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Group-Only · Zero 1-on-1 DMs
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlinePeersCount > 0 ? `${onlinePeersCount} Online` : 'Live Sync'} · {publicDirectory.length} Students
            </span>

            {myPublicProfile ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0F172A] border border-cyan-500/35 text-xs">
                <span className="font-mono font-bold text-[#22D3EE]">@{myPublicProfile.username}</span>
                <button
                  type="button"
                  title="Copy your unique @username"
                  onClick={() => {
                    void navigator.clipboard?.writeText(`@${myPublicProfile.username}`);
                    setCopiedMyHandle(true);
                    playSuccess();
                    window.setTimeout(() => setCopiedMyHandle(false), 1800);
                  }}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-[#94A3B8] hover:text-white"
                >
                  {copiedMyHandle ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  title="Edit handle & status"
                  onClick={() => {
                    playClick();
                    setUsernameModalOpen(true);
                  }}
                  className="p-1 rounded-md hover:bg-white/[0.08] text-[#94A3B8] hover:text-white"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : uid ? (
              <button
                type="button"
                onClick={() => setUsernameModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22D3EE] text-[#060A14] text-xs font-bold"
              >
                <AtSign className="w-3.5 h-3.5" />
                Claim Unique @username
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22D3EE] text-[#060A14] text-xs font-bold"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign in to Chat &amp; Claim @username
              </button>
            )}
          </div>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
              toast.kind === 'ok'
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss alert">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 3-Column Live Community Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_270px] gap-4 items-start">
          {/* LEFT SIDEBAR: Spaces + Create/Join Room + Joined & Public Rooms */}
          <aside className="space-y-3.5 lg:sticky lg:top-20">
            {/* Hub Switcher */}
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-2 space-y-1">
              {(
                [
                  { id: 'chat', label: 'Live Study Rooms', icon: MessageSquare },
                  { id: 'peers', label: `Peer Directory (${publicDirectory.length})`, icon: Users },
                  { id: 'counselling', label: t('community.tabCounselling'), icon: University },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeHub === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      playClick();
                      setActiveHub(tab.id);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                      active
                        ? 'bg-[#0284C7] dark:bg-[#22D3EE] text-white dark:text-[#060A14] font-bold'
                        : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F4F8FF] dark:hover:bg-white/[0.05] hover:text-[#0B1F3A] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Room Quick Actions: Create Room + Join by Code */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!requireSignedInProfile()) return;
                  playClick();
                  setCreateRoomOpen(true);
                }}
                className="px-3 py-2.5 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#060A14] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                New Room
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!requireSignedInProfile()) return;
                  playClick();
                  setJoinCodeModalOpen(true);
                }}
                className="px-3 py-2.5 rounded-xl bg-[#FFFFFF] dark:bg-[#0D1424] hover:border-[#FF7A00] border border-[#E2E8F0] dark:border-white/[0.12] text-[#0B1F3A] dark:text-[#F8FAFC] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FF7A00]" />
                Join Code
              </button>
            </div>

            {/* Room Filter + My Rooms + Public Rooms */}
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-3 space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="Search rooms..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.08] text-xs text-[#0B1F3A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                />
              </div>

              {/* Joined Rooms (Public + Private) */}
              {filteredJoinedRooms.length > 0 && (
                <div className="space-y-1">
                  <p className="px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                    My Rooms ({filteredJoinedRooms.length})
                  </p>
                  <div className="space-y-0.5 max-h-52 overflow-y-auto pr-0.5">
                    {filteredJoinedRooms.map((rm) => {
                      const active = activeHub === 'chat' && activeRoomId === rm.roomId;
                      return (
                        <button
                          key={rm.roomId}
                          type="button"
                          onClick={() => {
                            playClick();
                            setActiveHub('chat');
                            setActiveRoomId(rm.roomId);
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[#0284C7]/12 dark:bg-[#22D3EE]/15 text-[#0284C7] dark:text-[#22D3EE] border border-[#22D3EE]/30'
                              : 'text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F4F8FF] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {rm.visibility === 'private' ? (
                              <Lock className="w-3.5 h-3.5 text-[#FF9E3D] shrink-0" />
                            ) : (
                              <Hash className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                            )}
                            <span className="truncate">{rm.roomName}</span>
                          </span>
                          {rm.role === 'owner' && (
                            <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Discover Public Rooms */}
              <div className="space-y-1">
                <p className="px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Public Rooms ({discoverPublicRooms.length})
                </p>
                {discoverPublicRooms.length === 0 ? (
                  <p className="px-2 py-2 text-[11px] text-[#64748B]">
                    {publicRooms.length === 0
                      ? 'Create the first study room or sign in to load official rooms!'
                      : 'You joined all public rooms.'}
                  </p>
                ) : (
                  <div className="space-y-1 max-h-60 overflow-y-auto pr-0.5">
                    {discoverPublicRooms.map((rm) => {
                      const active = activeHub === 'chat' && activeRoomId === rm.id;
                      return (
                        <div
                          key={rm.id}
                          className={`px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[#0284C7]/12 dark:bg-[#22D3EE]/15 border border-[#22D3EE]/30'
                              : 'hover:bg-[#F4F8FF] dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setActiveHub('chat');
                              setActiveRoomId(rm.id);
                            }}
                            className="flex-1 min-w-0 text-left flex items-center gap-1.5 font-semibold text-[#0B1F3A] dark:text-[#E2E8F0]"
                          >
                            <Globe className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
                            <span className="truncate">{rm.name}</span>
                          </button>
                          <span className="font-mono text-[10px] text-[#64748B] shrink-0 tabular-nums">
                            {rm.memberCount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* CENTER STAGE: Active Hub */}
          <div className="min-w-0 space-y-4">
            {/* HUB 1: LIVE ROOM CHAT */}
            {activeHub === 'chat' && (
              <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] overflow-hidden flex flex-col min-h-[640px] max-h-[78vh]">
                {activeRoom ? (
                  <>
                    {/* Active Room Top Bar */}
                    <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090F1D] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {activeRoom.groupImageUrl ? (
                            <img
                              src={activeRoom.groupImageUrl}
                              alt={activeRoom.name}
                              className="w-10 h-10 rounded-xl object-cover border border-[#E2E8F0] dark:border-white/15"
                            />
                          ) : (
                            <span className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 dark:bg-[#22D3EE]/15 text-[#1D4ED8] dark:text-[#22D3EE] flex items-center justify-center font-bold text-sm">
                              {activeRoom.visibility === 'private' ? (
                                <Lock className="w-4 h-4" />
                              ) : (
                                <Hash className="w-4 h-4" />
                              )}
                            </span>
                          )}
                          {activeRoom.createdByUid === uid && (
                            <>
                              <input
                                ref={groupAvatarInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  void handleUploadGroupAvatar(e.target.files?.[0]);
                                  e.target.value = '';
                                }}
                              />
                              <button
                                type="button"
                                disabled={uploadingGroupAvatar}
                                onClick={() => groupAvatarInputRef.current?.click()}
                                title="Change group avatar (<60KB WebP)"
                                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#1D4ED8] text-white flex items-center justify-center shadow"
                              >
                                <Camera className="w-2.5 h-2.5" />
                              </button>
                            </>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 font-display text-base font-bold text-[#0F172A] dark:text-white truncate">
                              {activeRoom.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 border border-cyan-500/25 font-mono text-[10px] font-bold text-[#1D4ED8] dark:text-[#22D3EE]">
                              {activeRoom.category}
                            </span>
                            {activeRoom.visibility === 'private' && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/12 border border-amber-500/30 font-mono text-[10px] font-bold text-amber-700 dark:text-[#FF9E3D]">
                                Private Group
                              </span>
                            )}
                            {activeRoom.frozen && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-500/15 border border-rose-500/30 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                Frozen
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                            {activeRoom.description || `Hosted by @${activeRoom.createdByUsername}`} ·{' '}
                            <span className="font-mono">{roomMembers.length || activeRoom.memberCount} members</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {pinnedMessages.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowPinnedBanner((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors ${
                              showPinnedBanner
                                ? 'bg-amber-500/15 border-amber-500/40 text-amber-600 dark:text-amber-400'
                                : 'bg-white dark:bg-white/[0.04] border-[#E2E8F0] dark:border-white/[0.1] text-[#64748B] dark:text-[#94A3B8]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                            {pinnedMessages.length}
                          </button>
                        )}

                        {isMemberOfActiveRoom && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(activeRoom.inviteCode);
                                setCopiedRoomCode(true);
                                playSuccess();
                                window.setTimeout(() => setCopiedRoomCode(false), 1800);
                              }}
                              title="Copy Group Invite Code"
                              className="px-2.5 py-1.5 rounded-lg bg-[#F4F8FF] dark:bg-white/[0.05] hover:bg-[#E2E8F0] dark:hover:bg-white/[0.1] border border-[#E2E8F0] dark:border-white/[0.1] font-mono text-[11px] font-bold text-[#0F172A] dark:text-[#FF9E3D] inline-flex items-center gap-1.5"
                            >
                              {copiedRoomCode ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                              {activeRoom.inviteCode}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (!requireSignedInProfile()) return;
                                playClick();
                                setInviteModalOpen(true);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] dark:bg-[#22D3EE] text-white dark:text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              Invite
                            </button>

                            {activeRoom.createdByUid === uid ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditGroupName(activeRoom.name);
                                    setEditGroupDesc(activeRoom.description ?? '');
                                    setGroupSettingsOpen((v) => !v);
                                  }}
                                  title="Group Admin Settings"
                                  className="relative p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#1D4ED8] dark:hover:text-[#22D3EE] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                  {joinRequests.length > 0 && (
                                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FF7A00] text-white text-[9px] font-bold flex items-center justify-center">
                                      {joinRequests.length}
                                    </span>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteActiveRoom()}
                                  title="Delete group"
                                  className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-500 hover:bg-rose-500/10"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleLeaveActiveRoom()}
                                title="Leave group"
                                className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-500 hover:bg-rose-500/10"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Group Admin Edit Bar */}
                    {groupSettingsOpen && activeRoom.createdByUid === uid && (
                      <div className="px-4 py-3 bg-[#EFF6FF] dark:bg-[#0C1730] border-b border-[#BFDBFE] dark:border-cyan-500/25 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1E3A8A] dark:text-[#22D3EE] inline-flex items-center gap-1.5">
                            <Settings2 className="w-3.5 h-3.5" />
                            Group Admin Controls
                          </span>
                          <button
                            type="button"
                            onClick={() => setGroupSettingsOpen(false)}
                            className="text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                          >
                            Close
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={editGroupName}
                            onChange={(e) => setEditGroupName(e.target.value)}
                            placeholder="Group name"
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#070B14] border border-[#CBD5E1] dark:border-white/15 text-xs text-[#0F172A] dark:text-white"
                          />
                          <input
                            type="text"
                            value={editGroupDesc}
                            onChange={(e) => setEditGroupDesc(e.target.value)}
                            placeholder="Short description"
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#070B14] border border-[#CBD5E1] dark:border-white/15 text-xs text-[#0F172A] dark:text-white"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={savingGroup}
                            onClick={() => void handleSaveGroupSettings()}
                            className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-bold disabled:opacity-50"
                          >
                            {savingGroup ? 'Saving...' : 'Save Group Details'}
                          </button>
                          <button
                            type="button"
                            disabled={uploadingGroupAvatar}
                            onClick={() => groupAvatarInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-white/15 bg-white dark:bg-[#070B14] text-xs font-semibold text-[#0F172A] dark:text-white inline-flex items-center gap-1.5"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            {uploadingGroupAvatar ? 'Compressing...' : 'Upload Group Photo (<60KB WebP)'}
                          </button>
                          <button
                            type="button"
                            disabled={regeneratingCode}
                            onClick={() => void handleRegenerateInviteCode()}
                            className="px-3 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-xs font-bold text-amber-700 dark:text-[#FF9E3D] inline-flex items-center gap-1.5 disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${regeneratingCode ? 'animate-spin' : ''}`} />
                            {regeneratingCode ? 'Rotating...' : `Regenerate Code (${activeRoom.inviteCode})`}
                          </button>
                        </div>

                        {/* Private Group Approval Queue */}
                        {joinRequests.length > 0 && (
                          <div className="pt-2 border-t border-[#BFDBFE] dark:border-cyan-500/20 space-y-1.5">
                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-[#FF9E3D]">
                              Approval Queue ({joinRequests.length} Pending)
                            </p>
                            <div className="space-y-1.5 max-h-36 overflow-y-auto">
                              {joinRequests.map((req) => (
                                <div
                                  key={req.uid}
                                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/10 text-xs"
                                >
                                  <div className="min-w-0">
                                    <span className="font-bold text-[#0F172A] dark:text-white">{req.displayName}</span>{' '}
                                    <span className="font-mono text-[#1D4ED8] dark:text-[#22D3EE]">@{req.username}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => void handleRespondJoinRequest(req, true)}
                                      className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleRespondJoinRequest(req, false)}
                                      className="px-2.5 py-1 rounded-md bg-slate-200 dark:bg-white/10 text-[#475569] dark:text-[#CBD5E1] text-[11px] font-semibold"
                                    >
                                      Decline
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Pinned Messages Strip */}
                    {showPinnedBanner && pinnedMessages.length > 0 && (
                      <div className="px-4 py-2.5 bg-amber-500/8 border-b border-amber-500/25 space-y-1.5">
                        <p className="font-mono text-[10px] font-bold uppercase text-amber-400 flex items-center gap-1">
                          <Pin className="w-3 h-3" /> Pinned Notes &amp; Solutions
                        </p>
                        {pinnedMessages.map((pm) => (
                          <div key={pm.id} className="text-xs text-[#E2E8F0] flex items-center justify-between gap-2">
                            <span className="truncate">
                              <strong className="text-[#22D3EE] font-mono">@{pm.authorUsername}:</strong>{' '}
                              {pm.text || '📷 Shared image'}
                            </span>
                            {activeRoom.createdByUid === uid && (
                              <button
                                type="button"
                                onClick={() => void handleTogglePin(pm)}
                                className="text-[10px] text-amber-300 hover:underline shrink-0"
                              >
                                Unpin
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Real-Time Message Stream */}
                    <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
                      {roomMessages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center py-14 space-y-2.5">
                          <div className="w-12 h-12 rounded-2xl bg-[#22D3EE]/12 border border-[#22D3EE]/30 flex items-center justify-center text-[#22D3EE]">
                            <MessageSquare className="w-6 h-6" />
                          </div>
                          <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                            Welcome to {activeRoom.name}
                          </h3>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-sm">
                            Send the first message, share a doubt image, write <span className="font-mono text-[#22D3EE]">$LaTeX$</span> formulas, or invite your friends using code{' '}
                            <span className="font-mono font-bold text-[#FF9E3D]">{activeRoom.inviteCode}</span>!
                          </p>
                        </div>
                      ) : (
                        roomMessages.map((msg) => {
                          const isMine = msg.authorUid === uid;
                          const isHost = activeRoom.createdByUid === uid;
                          const reactionEntries = Object.entries(msg.reactions ?? {}).filter(
                            ([, users]) => Array.isArray(users) && users.length > 0
                          );
                          const isEditing = editingMsgId === msg.id;

                          return (
                            <div
                              key={msg.id}
                              className={`group relative rounded-2xl p-3.5 border transition-colors ${
                                msg.isPinned
                                  ? 'bg-amber-500/[0.06] border-amber-500/30'
                                  : isMine
                                    ? 'bg-[#0284C7]/[0.07] dark:bg-[#22D3EE]/[0.07] border-[#0284C7]/20 dark:border-[#22D3EE]/20'
                                    : 'bg-[#F8FAFC] dark:bg-[#090F1D] border-[#E2E8F0] dark:border-white/[0.06]'
                              }`}
                            >
                              {/* Reply Reference Quote */}
                              {msg.replyToId && (
                                <div className="mb-2 pl-2.5 border-l-2 border-[#22D3EE]/60 text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1.5">
                                  <Reply className="w-3 h-3 text-[#22D3EE] shrink-0" />
                                  <span className="font-mono font-bold text-[#22D3EE]">
                                    @{msg.replyToUsername}
                                  </span>
                                  <span className="truncate">{msg.replyToSnippet}</span>
                                </div>
                              )}

                              <div className="flex items-start gap-3">
                                {/* Avatar */}
                                {msg.authorPhotoURL ? (
                                  <img
                                    src={msg.authorPhotoURL}
                                    alt={msg.authorDisplayName}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-white/10"
                                  />
                                ) : (
                                  <span className="w-8 h-8 rounded-full bg-[#0284C7]/15 dark:bg-[#22D3EE]/18 text-[#0284C7] dark:text-[#22D3EE] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                                    {getInitials(msg.authorDisplayName)}
                                  </span>
                                )}

                                <div className="flex-1 min-w-0 space-y-1.5">
                                  {/* Author Meta Row */}
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="font-bold text-[#0B1F3A] dark:text-white">
                                        {msg.authorDisplayName}
                                      </span>
                                      <span className="font-mono text-[11px] font-semibold text-[#0284C7] dark:text-[#22D3EE]">
                                        @{msg.authorUsername}
                                      </span>
                                      {msg.authorUid === activeRoom.createdByUid && (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-[9px] font-mono font-bold text-amber-400">
                                          <Crown className="w-2.5 h-2.5" /> HOST
                                        </span>
                                      )}
                                      {msg.authorExamTag && (
                                        <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                                          · {msg.authorExamTag}
                                        </span>
                                      )}
                                      <span className="text-[10px] text-[#64748B]">
                                        · {formatMessageTime(msg.createdAtMs)}
                                      </span>
                                      {msg.edited && (
                                        <span className="text-[10px] italic text-[#64748B]">(edited)</span>
                                      )}
                                      {msg.isPinned && (
                                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-400">
                                          <Pin className="w-2.5 h-2.5" /> Pinned
                                        </span>
                                      )}
                                    </div>

                                    {/* Quick Message Actions */}
                                    {isMemberOfActiveRoom && (
                                      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                        <button
                                          type="button"
                                          title="React"
                                          onClick={() =>
                                            setReactionPickerMsgId((curr) => (curr === msg.id ? null : msg.id))
                                          }
                                          className="p-1 rounded-md text-[#64748B] hover:text-[#22D3EE] hover:bg-white/[0.06]"
                                        >
                                          <SmilePlus className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          title="Reply"
                                          onClick={() => {
                                            playClick();
                                            setReplyingTo(msg);
                                          }}
                                          className="p-1 rounded-md text-[#64748B] hover:text-[#22D3EE] hover:bg-white/[0.06]"
                                        >
                                          <Reply className="w-3.5 h-3.5" />
                                        </button>
                                        {isHost && (
                                          <button
                                            type="button"
                                            title={msg.isPinned ? 'Unpin' : 'Pin message'}
                                            onClick={() => void handleTogglePin(msg)}
                                            className="p-1 rounded-md text-[#64748B] hover:text-amber-400 hover:bg-white/[0.06]"
                                          >
                                            <Pin className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {isMine && (
                                          <button
                                            type="button"
                                            title="Edit message"
                                            onClick={() => {
                                              setEditingMsgId(msg.id);
                                              setEditingText(msg.text);
                                            }}
                                            className="p-1 rounded-md text-[#64748B] hover:text-white hover:bg-white/[0.06]"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {(isMine || isHost) && (
                                          <button
                                            type="button"
                                            title="Delete message"
                                            onClick={() => void handleDeleteMessage(msg.id)}
                                            className="p-1 rounded-md text-[#64748B] hover:text-rose-400 hover:bg-rose-500/10"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {/* Message Text or Inline Editor */}
                                  {isEditing ? (
                                    <div className="space-y-2 pt-1">
                                      <textarea
                                        rows={2}
                                        value={editingText}
                                        onChange={(e) => setEditingText(e.target.value)}
                                        className="w-full rounded-lg bg-[#070B14] border border-[#22D3EE] px-3 py-2 text-xs text-white focus:outline-none"
                                      />
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => void handleSaveEdit(msg.id)}
                                          className="px-3 py-1 rounded-lg bg-[#22D3EE] text-[#060A14] text-xs font-bold"
                                        >
                                          Save
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingMsgId(null);
                                            setEditingText('');
                                          }}
                                          className="px-3 py-1 rounded-lg text-xs text-[#94A3B8] hover:text-white"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    msg.text && (
                                      <div className="text-sm leading-relaxed text-[#0B1F3A] dark:text-[#F1F5F9] whitespace-pre-wrap break-words">
                                        <RichMathText text={msg.text} />
                                      </div>
                                    )
                                  )}

                                  {/* Shared Image Attachment */}
                                  {msg.imageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setModalImage({
                                          src: msg.imageUrl!,
                                          caption: `@${msg.authorUsername} in ${activeRoom.name}`,
                                        })
                                      }
                                      className="block rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-white/10 hover:opacity-90 transition-opacity mt-1.5"
                                    >
                                      <img
                                        src={msg.imageUrl}
                                        alt={`Shared by @${msg.authorUsername}`}
                                        className="max-h-64 max-w-full object-contain bg-[#070B14]"
                                      />
                                    </button>
                                  )}

                                  {/* Emoji Reaction Picker Popover */}
                                  {reactionPickerMsgId === msg.id && (
                                    <div className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-xl bg-[#070B14] border border-cyan-500/35 shadow-xl">
                                      {QUICK_REACTION_EMOJIS.map((emoji) => (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => void handleToggleReaction(msg, emoji)}
                                          className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-sm transition-transform hover:scale-115"
                                        >
                                          {emoji}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {/* Active Reactions Bar */}
                                  {reactionEntries.length > 0 && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                      {reactionEntries.map(([emoji, userIds]) => {
                                        const reacted = Boolean(uid && userIds.includes(uid));
                                        return (
                                          <button
                                            key={emoji}
                                            type="button"
                                            onClick={() => void handleToggleReaction(msg, emoji)}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-mono border transition-colors ${
                                              reacted
                                                ? 'bg-[#22D3EE]/18 border-[#22D3EE]/50 text-[#0284C7] dark:text-[#22D3EE] font-bold'
                                                : 'bg-[#FFFFFF] dark:bg-white/[0.04] border-[#E2E8F0] dark:border-white/[0.1] text-[#475569] dark:text-[#CBD5E1] hover:border-[#22D3EE]/40'
                                            }`}
                                          >
                                            <span>{emoji}</span>
                                            <span className="tabular-nums text-[11px]">{userIds.length}</span>
                                          </button>
                                        );
                                      })}
                                      {isMemberOfActiveRoom && (
                                        <button
                                          type="button"
                                          aria-label="Add reaction"
                                          onClick={() =>
                                            setReactionPickerMsgId((curr) => (curr === msg.id ? null : msg.id))
                                          }
                                          className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[#94A3B8] hover:text-white"
                                        >
                                          <SmilePlus className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Composer or Join Gate */}
                    <div className="p-3.5 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-[#F8FAFC] dark:bg-[#090F1D]">
                      {!uid ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                            Sign in with Google to claim your unique <span className="font-mono text-[#22D3EE]">@username</span>, send messages, share images, and react.
                          </p>
                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Sign in with Google
                          </button>
                        </div>
                      ) : !myPublicProfile ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                          <p className="text-xs text-[#94A3B8]">
                            Claim your unique <span className="font-mono text-[#22D3EE]">@username</span> first to chat and invite peers.
                          </p>
                          <button
                            type="button"
                            onClick={() => setUsernameModalOpen(true)}
                            className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <AtSign className="w-3.5 h-3.5" />
                            Claim @username
                          </button>
                        </div>
                      ) : !isMemberOfActiveRoom ? (
                        <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                          <p className="text-xs text-[#94A3B8]">
                            You&apos;re previewing <strong className="text-white">{activeRoom.name}</strong>. Join to send messages, share images, and react!
                          </p>
                          <button
                            type="button"
                            disabled={joiningRoomId === activeRoom.id}
                            onClick={() => void handleJoinPublicRoom(activeRoom)}
                            className="px-4 py-2 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            {joiningRoomId === activeRoom.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                            Join Room to Chat
                          </button>
                        </div>
                      ) : activeRoom.frozen ? (
                        <div className="px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                          This study group is currently frozen by a Prepskm moderator. Reading past notes is enabled; new messages are paused.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {/* Reply preview */}
                          {replyingTo && (
                            <div className="px-3 py-1.5 rounded-lg bg-[#22D3EE]/10 border border-[#22D3EE]/30 flex items-center justify-between gap-2 text-xs">
                              <span className="truncate text-[#CBD5E1]">
                                Replying to <strong className="font-mono text-[#22D3EE]">@{replyingTo.authorUsername}</strong>:{' '}
                                {replyingTo.text || '📷 Image'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setReplyingTo(null)}
                                className="text-[#94A3B8] hover:text-white"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* KaTeX Live Preview */}
                          {draftText.includes('$') && (
                            <div className="px-3 py-2 rounded-xl bg-[#EEF4FF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.1] text-xs">
                              <span className="font-mono text-[10px] font-bold uppercase text-[#22D3EE] block mb-0.5">
                                Live KaTeX Preview
                              </span>
                              <RichMathText text={draftText} />
                            </div>
                          )}

                          {/* Image Attachment Preview */}
                          {draftImage && (
                            <div className="relative inline-block">
                              <img
                                src={draftImage}
                                alt="Upload preview"
                                className="h-24 rounded-xl border border-cyan-500/30 object-cover"
                              />
                              <button
                                type="button"
                                aria-label="Remove attached image"
                                onClick={() => setDraftImage(null)}
                                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Main Input Row */}
                          <div className="flex items-end gap-2">
                            <input
                              ref={imageInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleAttachImage(e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              disabled={compressingImg}
                              onClick={() => imageInputRef.current?.click()}
                              title="Send an image or doubt photo"
                              className="h-10 w-10 rounded-xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.12] hover:border-[#22D3EE] flex items-center justify-center text-[#0284C7] dark:text-[#22D3EE] shrink-0"
                            >
                              {compressingImg ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <ImagePlus className="w-4 h-4" />
                              )}
                            </button>

                            <textarea
                              rows={1}
                              maxLength={MAX_GROUP_MESSAGE_CHARS}
                              value={draftText}
                              onChange={(e) => setDraftText(e.target.value.slice(0, MAX_GROUP_MESSAGE_CHARS))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleSendMessage();
                                }
                              }}
                              placeholder={`Message ${activeRoom.name} as @${myPublicProfile.username} (supports $LaTeX$ & images, max 500 chars)...`}
                              className="flex-1 min-h-[40px] max-h-28 resize-none rounded-xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.12] focus:border-[#22D3EE] px-3.5 py-2.5 text-sm text-[#0B1F3A] dark:text-white placeholder:text-[#64748B] focus:outline-none"
                            />

                            <button
                              type="button"
                              disabled={sendingMsg || cooldownLeftMs > 0 || (!draftText.trim() && !draftImage)}
                              onClick={() => void handleSendMessage()}
                              className="h-10 px-4 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#060A14] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0"
                            >
                              {sendingMsg ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4" />
                              )}
                              <span className="hidden sm:inline">
                                {cooldownLeftMs > 0 ? `${Math.ceil(cooldownLeftMs / 1000)}s` : 'Send'}
                              </span>
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-[#64748B] px-1">
                            <span>Group chat · 2s anti-spam cooldown active</span>
                            <span className={draftText.length >= 460 ? 'text-amber-500 font-bold' : ''}>
                              {draftText.length}/{MAX_GROUP_MESSAGE_CHARS}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
                    <Hash className="w-10 h-10 text-[#22D3EE]" />
                    <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white">
                      Select or Create a Live Study Room
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-sm">
                      Create a Public or Private room, invite friends by their unique <span className="font-mono text-[#22D3EE]">@username</span> or invite code, and solve doubts together in real time.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (!requireSignedInProfile()) return;
                        setCreateRoomOpen(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[#22D3EE] text-[#060A14] text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      Create First Room
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* HUB 2: LIVE PEER DIRECTORY (REAL FIRESTORE STUDENTS WITH UNIQUE @USERNAMES) */}
            {activeHub === 'peers' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="relative sm:col-span-2">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={peerQuery}
                      onChange={(e) => setPeerQuery(e.target.value)}
                      placeholder="Search real students by @username, name, or topic..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.1] text-[#0B1F3A] dark:text-white placeholder:text-[#64748B] focus:outline-none focus:border-[#22D3EE]"
                    />
                  </div>
                  <select
                    aria-label="Filter peers by exam"
                    value={peerExamFilter}
                    onChange={(e) => setPeerExamFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.1] text-[#0B1F3A] dark:text-white"
                  >
                    <option value="All">All Exams</option>
                    <option value="JEE">JEE Main &amp; Adv</option>
                    <option value="NEET">NEET UG</option>
                    <option value="Board">Class 12 Boards</option>
                    <option value="Foundation">Class 9-11 Foundation</option>
                    <option value="SAT">SAT / AP / Global</option>
                  </select>
                </div>

                {filteredPeers.length === 0 ? (
                  <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-10 text-center space-y-2">
                    <Users className="w-8 h-8 text-[#22D3EE] mx-auto" />
                    <p className="text-sm font-bold text-[#0B1F3A] dark:text-white">
                      No matching students found yet
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Claim your unique <span className="font-mono text-[#22D3EE]">@username</span> and share PrepsKM with friends so they appear live here!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredPeers.map((peer) => {
                      const online = isRecentlyOnline(peer.lastSeenAtMs, peer.isOnline);
                      const isSelf = peer.uid === uid;
                      return (
                        <div
                          key={peer.uid}
                          className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 flex flex-col justify-between gap-3.5"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="relative shrink-0">
                                  {peer.photoURL ? (
                                    <img
                                      src={peer.photoURL}
                                      alt={peer.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-10 h-10 rounded-full object-cover border border-white/10"
                                    />
                                  ) : (
                                    <span className="w-10 h-10 rounded-full bg-[#0284C7]/15 dark:bg-[#22D3EE]/20 text-[#0284C7] dark:text-[#22D3EE] font-mono text-sm font-bold flex items-center justify-center">
                                      {getInitials(peer.displayName)}
                                    </span>
                                  )}
                                  <span
                                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-[#0D1424] ${
                                      online ? 'bg-emerald-400' : 'bg-slate-500'
                                    }`}
                                  />
                                </div>
                                <div className="min-w-0">
                                  <h3 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white truncate">
                                    {peer.displayName} {isSelf && <span className="text-[10px] font-mono text-[#22D3EE]">(You)</span>}
                                  </h3>
                                  <p className="font-mono text-xs font-semibold text-[#0284C7] dark:text-[#22D3EE] truncate">
                                    @{peer.username}
                                  </p>
                                </div>
                              </div>
                              {peer.dailyFocusGoalHours && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 font-mono text-[10px] font-bold text-emerald-500 shrink-0">
                                  {peer.dailyFocusGoalHours}h/day
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] dark:bg-white/[0.06] text-[#0284C7] dark:text-[#CBD5E1]">
                                {peer.targetExam || 'JEE / NEET'}
                              </span>
                              <span className="text-[#64748B]">{online ? 'Online now' : 'Active recently'}</span>
                            </div>

                            {peer.statusNote && (
                              <p className="text-xs text-[#475569] dark:text-[#94A3B8] italic">
                                “{peer.statusNote}”
                              </p>
                            )}
                          </div>

                          {!isSelf && (() => {
                            const isFollowing = followingList.some((f) => f.targetUid === peer.uid);
                            const isPendingOut = outgoingFollows.some(
                              (r) => r.toUid === peer.uid && r.status === 'pending'
                            );
                            return (
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  disabled={isFollowing || isPendingOut || followLoadingUid === peer.uid}
                                  onClick={() => void handleSendFollowRequest(peer)}
                                  className={`py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                                    isFollowing
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                                      : isPendingOut
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                        : 'bg-[#1D4ED8] dark:bg-[#22D3EE] text-white dark:text-[#060A14]'
                                  }`}
                                >
                                  {followLoadingUid === peer.uid ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isFollowing ? (
                                    <UserCheck className="w-3.5 h-3.5" />
                                  ) : (
                                    <UserPlus className="w-3.5 h-3.5" />
                                  )}
                                  {isFollowing ? 'Following' : isPendingOut ? 'Requested' : 'Follow'}
                                </button>
                                <button
                                  type="button"
                                  disabled={!activeRoom || !isMemberOfActiveRoom || invitingPeerUid === peer.uid}
                                  onClick={() => void handleQuickInvitePeerToActiveRoom(peer)}
                                  title={activeRoom ? `Invite to ${activeRoom.name}` : 'Open a group first'}
                                  className="py-2 px-3 rounded-xl bg-[#F4F8FF] dark:bg-white/[0.06] hover:bg-[#E2E8F0] dark:hover:bg-white/[0.12] border border-[#E2E8F0] dark:border-white/[0.1] text-[#0F172A] dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                                >
                                  {invitingPeerUid === peer.uid ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Users className="w-3.5 h-3.5 text-[#FF7A00]" />
                                  )}
                                  Invite Group
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* HUB 3: JoSAA & MCC COUNSELLING EXPLORER (PRESERVED) */}
            {activeHub === 'counselling' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-[#F8FAFC]">
                        Rank-to-College Cut-off Explorer
                      </h2>
                      <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                        Compare closing AIRs across premier IITs, NITs, IIITs (JoSAA) and AIIMS / Govt MBBS (MCC).
                      </p>
                    </div>

                    <div className="inline-flex p-1 rounded-xl bg-[#EEF4FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.08]">
                      {(['JoSAA', 'MCC'] as const).map((auth) => (
                        <button
                          key={auth}
                          type="button"
                          onClick={() => {
                            playClick();
                            setAuthority(auth);
                            setStateFilter('All');
                            setTargetAir(auth === 'MCC' ? 4500 : 8500);
                          }}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                            authority === auth
                              ? 'bg-[#0284C7] dark:bg-[#22D3EE] text-white dark:text-[#060A14]'
                              : 'text-[#475569] dark:text-[#94A3B8]'
                          }`}
                        >
                          {auth === 'JoSAA' ? 'JoSAA (JEE)' : 'MCC (NEET)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <span>Your Target / Mock AIR</span>
                      <input
                        type="number"
                        min={1}
                        max={200000}
                        value={targetAir}
                        onChange={(e) => setTargetAir(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-2 rounded-xl font-mono text-sm font-bold bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.08] text-[#0B1F3A] dark:text-[#F8FAFC]"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <span>Category</span>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CounsellingCategory)}
                        className="w-full px-3 py-2 rounded-xl text-sm font-semibold bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.08] text-[#0B1F3A] dark:text-[#F8FAFC]"
                      >
                        {(['General', 'OBC-NCL', 'EWS', 'SC', 'ST'] as const).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <span>Home State / Region</span>
                      <select
                        value={stateFilter}
                        onChange={(e) => setStateFilter(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl text-sm font-semibold bg-[#F4F8FF] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/[0.08] text-[#0B1F3A] dark:text-[#F8FAFC]"
                      >
                        {availableStates.map((st) => (
                          <option key={st} value={st}>
                            {st === 'All' ? 'All States (AIQ + HS)' : st}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#F4F8FF] dark:bg-[#090F1D] border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#475569] dark:text-[#94A3B8] text-xs">
                          <th className="py-3 px-4 font-bold">
                            <button
                              type="button"
                              onClick={() => setSortBy('institute')}
                              className="inline-flex items-center gap-1 hover:text-[#0B1F3A] dark:hover:text-[#F8FAFC]"
                            >
                              Institute &amp; Program
                              <ArrowUpDown className="w-3.5 h-3.5" />
                            </button>
                          </th>
                          <th className="py-3 px-3 font-bold">Quota / State</th>
                          <th className="py-3 px-3 font-bold text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setSortBy((prev) => (prev === 'rank-asc' ? 'rank-desc' : 'rank-asc'))
                              }
                              className="inline-flex items-center gap-1 hover:text-[#0B1F3A] dark:hover:text-[#F8FAFC]"
                            >
                              {category} Closing AIR
                              <ArrowUpDown className="w-3.5 h-3.5" />
                            </button>
                          </th>
                          <th className="py-3 px-4 font-bold text-right">Outlook</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-white/[0.08]">
                        {counsellingRows.map((row) => (
                          <tr
                            key={row.id}
                            className="hover:bg-[#F4F8FF]/70 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-[#0B1F3A] dark:text-[#F8FAFC]">
                                {row.institute}
                              </p>
                              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                                {row.program} · {row.avgPackageOrSeats}
                              </p>
                            </td>
                            <td className="py-3.5 px-3 text-xs text-[#475569] dark:text-[#94A3B8]">
                              <p className="font-semibold text-[#0B1F3A] dark:text-[#F8FAFC]">
                                {row.quota}
                              </p>
                              <p>{row.state}</p>
                            </td>
                            <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums text-[#0B1F3A] dark:text-[#F8FAFC]">
                              AIR {row.closingRank.toLocaleString('en-IN')}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full font-mono text-[11px] font-bold ${
                                  row.chance === 'Safe'
                                    ? 'bg-[#22C55E]/15 text-[#15803D] dark:text-[#22C55E]'
                                    : row.chance === 'Target'
                                      ? 'bg-[#06B6D4]/15 text-[#0284C7] dark:text-[#22D3EE]'
                                      : 'bg-[#F97316]/15 text-[#EA580C] dark:text-[#F97316]'
                                }`}
                              >
                                {row.chance}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: Pending Invites Inbox + Live Room Members + Focus CTA */}
          <aside className="space-y-4 lg:sticky lg:top-20">
            {/* Pending Room Invites Inbox */}
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0B1F3A] dark:text-white flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[#FF9E3D]" />
                  Room Invites
                </h2>
                {incomingInvites.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#FF7A00] text-white font-mono text-[10px] font-bold">
                    {incomingInvites.length} NEW
                  </span>
                )}
              </div>

              {incomingInvites.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {myPublicProfile
                    ? `Share @${myPublicProfile.username} with friends so they can invite you to private study rooms.`
                    : 'Claim your unique @username to receive direct room invites.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {incomingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3 rounded-xl bg-[#F4F8FF] dark:bg-[#070B14] border border-[#FF7A00]/30 space-y-2"
                    >
                      <div className="text-xs">
                        <p className="font-bold text-[#0B1F3A] dark:text-white truncate">
                          {inv.roomName}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          Invited by <span className="font-mono text-[#22D3EE]">@{inv.fromUsername}</span>
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRespondInvite(inv, true)}
                          className="py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#060A14] text-xs font-bold"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondInvite(inv, false)}
                          className="py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#94A3B8] text-xs font-semibold"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Incoming Follow Requests */}
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#1D4ED8] dark:text-[#22D3EE]" />
                  Follow Requests
                </h2>
                {incomingFollows.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#1D4ED8] text-white font-mono text-[10px] font-bold">
                    {incomingFollows.length} NEW
                  </span>
                )}
              </div>
              {incomingFollows.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Following {followingList.length} peer{followingList.length === 1 ? '' : 's'}. Accept study buddies here and invite them to your groups.
                </p>
              ) : (
                <div className="space-y-2">
                  {incomingFollows.map((req) => (
                    <div
                      key={req.id}
                      className="p-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#070B14] border border-[#E2E8F0] dark:border-white/10 space-y-2"
                    >
                      <div className="text-xs">
                        <p className="font-bold text-[#0F172A] dark:text-white truncate">{req.fromDisplayName}</p>
                        <p className="font-mono text-[11px] text-[#1D4ED8] dark:text-[#22D3EE]">@{req.fromUsername}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRespondFollow(req, true)}
                          className="py-1.5 rounded-lg bg-[#059669] text-white text-xs font-bold"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRespondFollow(req, false)}
                          className="py-1.5 rounded-lg bg-[#F1F5F9] dark:bg-white/[0.08] text-[#475569] dark:text-[#94A3B8] text-xs font-semibold"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Room Members */}
            {activeRoom && (
              <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#1D4ED8] dark:text-[#22D3EE]" />
                    Group Members ({roomMembers.length})
                  </h2>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                  {roomMembers.length === 0 ? (
                    <p className="text-xs text-[#64748B]">Be the first member in this group.</p>
                  ) : (
                    roomMembers.map((mem) => {
                      const peerRec = publicDirectory.find((p) => p.uid === mem.uid);
                      const online = isRecentlyOnline(peerRec?.lastSeenAtMs, peerRec?.isOnline);
                      const canKick = activeRoom.createdByUid === uid && mem.uid !== uid;
                      return (
                        <div
                          key={mem.uid}
                          className="flex items-center justify-between gap-2 text-xs py-1"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                online ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[#0F172A] dark:text-white truncate flex items-center gap-1">
                                {mem.displayName}
                                {mem.role === 'owner' && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                              </p>
                              <p className="font-mono text-[10px] text-[#1D4ED8] dark:text-[#22D3EE] truncate">
                                @{mem.username}
                              </p>
                            </div>
                          </div>
                          {canKick && (
                            <button
                              type="button"
                              title={`Remove @${mem.username} from group`}
                              onClick={() => void handleKickMember(mem)}
                              className="p-1.5 rounded-lg text-[#64748B] hover:text-rose-500 hover:bg-rose-500/10"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Focus Mode CTA */}
            <div className="rounded-2xl bg-[#FFFFFF] dark:bg-[#0D1424] border border-[#E2E8F0] dark:border-white/[0.08] p-4 space-y-2.5">
              <p className="text-xs font-bold text-[#0B1F3A] dark:text-white">
                Deep Work Pomodoro Sprint
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Start a distraction-free study sprint and share your completed blocks in your room!
              </p>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setZenMode(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[#FF7A00] hover:bg-[#FB923C] text-white inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Launch Focus Mode
              </button>
            </div>
          </aside>
        </div>
      </ResponsiveContainer>

      {/* Modals */}
      {uid && (
        <UsernameClaimModal
          open={usernameModalOpen}
          onClose={() => setUsernameModalOpen(false)}
          canClose={Boolean(myPublicProfile)}
          uid={uid}
          initialDisplayName={profile?.displayName || firebaseUser?.displayName || 'Student'}
          email={firebaseUser?.email ?? undefined}
          photoURL={profile?.photoURL || firebaseUser?.photoURL || undefined}
          cohortId={cohortId}
          existingProfile={myPublicProfile}
          onSaved={(saved) => {
            setMyPublicProfile(saved);
            showToast('ok', `Your unique handle @${saved.username} is now live!`);
          }}
        />
      )}

      {myPublicProfile && (
        <>
          <CreateRoomModal
            open={createRoomOpen}
            onClose={() => setCreateRoomOpen(false)}
            profile={myPublicProfile}
            onCreated={(room) => {
              setActiveRoomId(room.id);
              setActiveHub('chat');
              showToast('ok', `Created "${room.name}" (Code: ${room.inviteCode})`);
            }}
          />

          <InviteToRoomModal
            open={inviteModalOpen}
            onClose={() => setInviteModalOpen(false)}
            room={activeRoom}
            profile={myPublicProfile}
          />

          <JoinByCodeModal
            open={joinCodeModalOpen}
            onClose={() => setJoinCodeModalOpen(false)}
            profile={myPublicProfile}
            onJoined={(roomId, meta) => {
              if (meta?.pendingApproval) {
                showToast(
                  'ok',
                  `Join request sent to "${meta.roomName || 'Private Group'}"! Waiting for Group Admin approval.`
                );
              } else {
                setActiveRoomId(roomId);
                setActiveHub('chat');
                showToast('ok', `Joined "${meta?.roomName || 'room'}" successfully!`);
              }
            }}
          />
        </>
      )}

      {/* Fullscreen Image Lightbox */}
      {modalImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setModalImage(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-[#0D1424] border border-white/15 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-mono font-bold text-[#F8FAFC]">{modalImage.caption}</p>
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setModalImage(null)}
                className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={modalImage.src}
              alt={modalImage.caption}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-[#070B14]"
            />
          </div>
        </div>
      )}
    </PageLayout>
  );
}
