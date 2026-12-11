import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  LogIn,
  LogOut,
  Save,
  Settings,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { ReusableCard } from '../components/ReusableCard';
import { ReusableButton } from '../components/ReusableButton';
import { ClassSubClassPicker } from '../components/ClassSubClassPicker';
import { SeoHead } from '../components/SeoHead';
import { FIREBASE_AUTH_SETTINGS_URL, useAuth } from '../context/AuthContext';
import { usePlatformData } from '../context/PlatformDataContext';
import { usePrepskm2 } from '../context/Prepskm2Context';
import { useTheme } from '../context/ThemeProvider';
import { useLanguage } from '../context/LanguageContext';
import { StreakHeatmap365 } from '../components/profile/StreakHeatmap365';
import { ProfileSettingsPanel } from '../components/profile/ProfileSettingsPanel';
import { instantUploadAsset } from '../utils/instantUpload';
import { computeWeeklyScheduleStats } from '../utils/weeklySchedule';
import { playClick, playSuccess } from '../utils/soundEffects';

type ProfileTab = 'profile' | 'settings';

export default function ProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    tabParam === 'settings' ? 'settings' : 'profile'
  );

  useEffect(() => {
    setActiveTab(tabParam === 'settings' ? 'settings' : 'profile');
  }, [tabParam]);

  const handleTabChange = (next: ProfileTab) => {
    playClick();
    setActiveTab(next);
    if (next === 'settings') {
      setSearchParams({ tab: 'settings' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const {
    firebaseUser,
    profile,
    cohortId,
    isAdmin,
    updateProfileDetails,
    signInWithGoogle,
    logout,
    authError,
    clearAuthError,
  } = useAuth();
  const { allCohorts, progress, attempts } = usePlatformData();
  const { progression } = usePrepskm2();
  const { activeThemeConfig } = useTheme();
  const { currentLanguageMeta } = useLanguage();

  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? firebaseUser?.displayName ?? 'PREPSKM Student'
  );
  const [bio, setBio] = useState(
    profile?.bio ?? 'Focused on consistent daily problem solving and high-accuracy mock analysis.'
  );
  const [pickedCohort, setPickedCohort] = useState(cohortId);
  const [avatarUrl, setAvatarUrl] = useState(profile?.photoURL ?? firebaseUser?.photoURL ?? '');

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const weeklyStats = useMemo(
    () => computeWeeklyScheduleStats(progress.weeklySchedule ?? []),
    [progress.weeklySchedule]
  );

  const avgAccuracy = useMemo(() => {
    if (attempts.length === 0) return 0;
    return Math.round(
      attempts.reduce((sum, a) => sum + a.accuracyPercent, 0) / attempts.length
    );
  }, [attempts]);

  const activeCohortLabel =
    allCohorts.find((c) => c.id === pickedCohort)?.label ?? pickedCohort;

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    setStatusMessage(null);
    try {
      const uploaded = await instantUploadAsset({
        file,
        folder: 'avatars',
        kind: 'avatar',
      });
      setAvatarUrl(uploaded.downloadUrl);
      await updateProfileDetails({ photoURL: uploaded.downloadUrl });
      playSuccess();
      setStatusMessage('Profile photo updated instantaneously!');
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Could not process image. Please try another photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      await updateProfileDetails({
        displayName: displayName.trim() || 'PREPSKM Student',
        bio: bio.trim(),
        cohortId: pickedCohort,
        photoURL: avatarUrl || undefined,
      });
      playSuccess();
      setStatusMessage('Profile saved cleanly.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageLayout>
      <SeoHead
        title="Student Profile & Settings — PREPSKM.IN"
        description="Manage your PREPSKM.IN student profile, 10 UI styles, light/dark themes, language preferences, target JEE/NEET track, and study streaks."
        canonicalPath="/profile"
        noIndex
      />

      <ResponsiveContainer className="py-8 sm:py-10 space-y-6">
        {/* Top Header + Segmented Profile / Settings Navigation */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.12em] preps-text-accent truncate">
              Personal Workspace · {activeThemeConfig.name} · {currentLanguageMeta.nativeLabel}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold preps-text-primary mt-0.5">
              {activeTab === 'settings' ? 'All Settings (A–Z)' : 'Student Profile'}
            </h1>
            <p className="mt-1 text-sm preps-text-secondary">
              {activeTab === 'settings'
                ? isAdmin
                  ? 'Manage exam track, site-wide default themes & navigation layouts, reading comfort, focus mode, audio, and language in one place.'
                  : 'Manage your exam track, reading comfort, focus mode, audio, and language in one place.'
                : 'Manage your student profile photo, active JEE/NEET/Board track, and 365-day study consistency.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Profile / Settings Tab Switcher */}
            <div
              role="tablist"
              aria-label="Profile sections"
              className="inline-flex items-center gap-1 p-1 preps-surface-subcard"
              style={{ borderRadius: 'var(--radius-btn)' }}
            >
              <button
                type="button"
                role="tab"
                data-testid="profile-tab-overview"
                aria-selected={activeTab === 'profile'}
                onClick={() => handleTabChange('profile')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'profile'
                    ? 'preps-btn-primary'
                    : 'preps-text-secondary hover:preps-text-primary'
                }`}
                style={{ borderRadius: 'calc(var(--radius-btn) - 2px)' }}
              >
                <UserCircle2 className="w-3.5 h-3.5" />
                <span>Profile</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="profile-tab-settings"
                aria-selected={activeTab === 'settings'}
                onClick={() => handleTabChange('settings')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'settings'
                    ? 'preps-btn-primary'
                    : 'preps-text-secondary hover:preps-text-primary'
                }`}
                style={{ borderRadius: 'calc(var(--radius-btn) - 2px)' }}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            </div>

            {firebaseUser ? (
              <ReusableButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  playClick();
                  void logout();
                }}
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </ReusableButton>
            ) : (
              <ReusableButton
                variant="primary"
                size="sm"
                onClick={() => {
                  playClick();
                  void signInWithGoogle(pickedCohort);
                }}
              >
                <LogIn className="w-4 h-4" />
                Sync with Google
              </ReusableButton>
            )}
          </div>
        </div>

        {authError && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {authError.includes('Authorized domains') && (
                <a
                  href={FIREBASE_AUTH_SETTINGS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#2563EB] dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  Open Auth Settings
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={clearAuthError}
                className="font-semibold underline text-slate-600 dark:text-slate-300"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {activeTab === 'settings' ? (
          <ProfileSettingsPanel />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Avatar Upload + Account Summary + Live Stats */}
              <div className="lg:col-span-4 space-y-5">
                <ReusableCard className="text-center space-y-4">
                  <div className="relative inline-block">
                    <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-white dark:border-slate-800 shadow-lg mx-auto bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserCircle2 className="w-16 h-16 text-slate-400" />
                      )}
                    </div>

                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      aria-label="Upload profile picture"
                      className="hidden"
                      onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      aria-label="Change profile photo"
                      className="absolute bottom-0 right-0 h-9 w-9 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white shadow-md inline-flex items-center justify-center border-2 border-white dark:border-slate-900 transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {displayName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {firebaseUser ? firebaseUser.email : 'Guest Mode · Local Profile'}
                    </p>
                    {isAdmin && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#F97316]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified Platform Admin
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white hover:border-[#2563EB] transition-colors"
                  >
                    {uploadingAvatar ? 'Optimizing photo...' : 'Upload New Profile Photo (Instant)'}
                  </button>

                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-2 gap-3 text-left">
                    <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Weekly Routine</p>
                      <p className="font-mono text-lg font-bold text-[#10B981] tabular-nums">
                        {weeklyStats.completionPercent}%
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">CBT Accuracy</p>
                      <p className="font-mono text-lg font-bold text-[#2563EB] dark:text-sky-400 tabular-nums">
                        {avgAccuracy}%
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Tests Taken</p>
                      <p className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                        {attempts.length}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100/80 dark:bg-slate-900/70">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Focus Time</p>
                      <p className="font-mono text-lg font-bold text-[#F97316] tabular-nums">
                        {progress.focusSessionsMinutes}m
                      </p>
                    </div>
                  </div>
                </ReusableCard>

                {/* Quick Jump Card to UI Styles & Language Settings */}
                <ReusableCard padding="sm" className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      UI Styles, Theme &amp; Language
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {activeThemeConfig.name} · {currentLanguageMeta.nativeLabel}
                    </p>
                  </div>
                  <ReusableButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleTabChange('settings')}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    Customize
                  </ReusableButton>
                </ReusableCard>
              </div>

              {/* Right Column: Editable Profile Details + Dynamic Class -> Sub-Class Picker */}
              <ReusableCard className="lg:col-span-8">
                <form onSubmit={handleSaveProfile} className="space-y-6">
                  <div>
                    <label
                      htmlFor="profile-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-bio"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                    >
                      Study Goal / Bio
                    </label>
                    <textarea
                      id="profile-bio"
                      rows={2}
                      maxLength={300}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
                    />
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Active Class &amp; Sub-Class Track
                      </p>
                      <span className="text-xs font-bold text-[#2563EB] dark:text-sky-400">
                        Selected: {activeCohortLabel}
                      </span>
                    </div>
                    <ClassSubClassPicker
                      selectedCohortId={pickedCohort}
                      onSelect={setPickedCohort}
                      compact
                    />
                  </div>

                  {statusMessage && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <ReusableButton type="submit" variant="primary" disabled={saving}>
                      <Save className="w-4 h-4" />
                      {saving ? 'Saving...' : 'Save Profile Changes'}
                    </ReusableButton>
                  </div>
                </form>
              </ReusableCard>
            </div>

            {/* 365-Day Consistency Heatmap, Streak Freezes & Safe @handle Card */}
            <div className="mt-6">
              <StreakHeatmap365
                activeStudyDates={[
                  progress.updatedAtIso,
                  ...Object.values(progress.lectureWatchState ?? {}).map((l) => l.updatedAtIso),
                ].filter(Boolean)}
                attemptDates={attempts.map((a) => a.submittedAtIso)}
                displayName={displayName}
                activeTrackLabel={activeCohortLabel}
                seasonXp={progression.seasonXp}
              />
            </div>
          </>
        )}
      </ResponsiveContainer>
    </PageLayout>
  );
}
