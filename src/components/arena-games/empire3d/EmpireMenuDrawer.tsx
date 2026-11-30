import { useState } from 'react';
import {
  BookOpen,
  Car,
  Castle,
  Check,
  Coins,
  Compass,
  Eye,
  Flame,
  Hammer,
  Home,
  LogOut,
  Map as MapIcon,
  Music,
  Palette,
  Settings2,
  Shield,
  Sparkles,
  Swords,
  Tv,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  AVATAR_PAINT_PRESETS,
  getActionCoinCost,
  getWeaponTierSpec,
  ROBOT_AVATARS,
  WEAPON_TIERS,
  ZONE_BOSSES,
  type EmpireActionType,
  type EmpireSaveState,
  type RobotAvatarId,
  type ZoneBossSpec,
} from '../../../utils/empireBuilderLogic';
import {
  CURRICULUM_CHAPTERS,
  getPresetChapterIds,
  type CurriculumSettings,
} from '../../../utils/curriculumFilterLogic';

type DrawerTab = 'actions' | 'bosses' | 'customize' | 'curriculum';

interface EmpireMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  empire: EmpireSaveState;
  cameraMode: '3p' | '1p';
  drivingMode: 'foot' | 'gaadi' | 'ghoda';
  sfxEnabled: boolean;
  curriculum: CurriculumSettings;
  onToggleCamera: () => void;
  onToggleSfx: () => void;
  onOpenFullMap: () => void;
  onOpenStudyTv: () => void;
  onOpenPaldaWar: () => void;
  onOpenBubbleGame: () => void;
  onOpenMusic: () => void;
  onStartHouseConstruction: () => void;
  onTriggerSpeedUpQuiz: (plotId?: string) => void;
  onOpenQuizAction: (action: EmpireActionType, title: string) => void;
  onToggleVehicle: (kind: 'gaadi' | 'ghoda') => void;
  onChallengeBoss: (boss: ZoneBossSpec) => void;
  onSelectAvatar: (avatarId: RobotAvatarId) => void;
  onSelectPaint: (paintId: string) => void;
  onUpgradeWeapon: () => void;
  onUpdateCurriculum: (next: CurriculumSettings) => void;
  onExitWorld: () => void;
}

export function EmpireMenuDrawer({
  open,
  onClose,
  empire,
  cameraMode,
  drivingMode,
  sfxEnabled,
  curriculum,
  onToggleCamera,
  onToggleSfx,
  onOpenFullMap,
  onOpenStudyTv,
  onOpenPaldaWar,
  onOpenBubbleGame,
  onOpenMusic,
  onStartHouseConstruction,
  onTriggerSpeedUpQuiz,
  onOpenQuizAction,
  onToggleVehicle,
  onChallengeBoss,
  onSelectAvatar,
  onSelectPaint,
  onUpgradeWeapon,
  onUpdateCurriculum,
  onExitWorld,
}: EmpireMenuDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('actions');

  if (!open) return null;

  const weaponSpec = getWeaponTierSpec(empire.weaponTier ?? 1);
  const nextWeapon = WEAPON_TIERS.find((w) => w.tier === weaponSpec.tier + 1);
  const activePlots = empire.activeConstructions ?? [];
  const defeatedBosses = empire.defeatedBossIds ?? [];
  const unlockedZones = empire.unlockedZones ?? ['Starter Village'];

  const toggleChapter = (chapterId: string) => {
    const exists = curriculum.selectedChapterIds.includes(chapterId);
    const nextIds = exists
      ? curriculum.selectedChapterIds.filter((id) => id !== chapterId)
      : [...curriculum.selectedChapterIds, chapterId];
    onUpdateCurriculum({
      selectedChapterIds: nextIds,
      gradePreset: nextIds.length === 0 ? 'all' : curriculum.gradePreset,
    });
  };

  return (
    <div
      data-testid="empire-menu-drawer"
      className="fixed inset-0 z-[65] flex"
    >
      {/* Solid dark slide-over drawer (no backdrop-blur over WebGL!) */}
      <div className="w-[340px] max-w-[90vw] h-full bg-[#091122] border-r border-[#22D3EE]/30 shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Drawer Header + Vital Stats */}
        <div className="p-4 border-b border-white/10 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#22D3EE]">
                PrepsKM 3D Command
              </p>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                {empire.playerNameTag}&apos;s Empire
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close menu drawer"
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-xs tabular-nums">
            <div className="p-2 rounded-xl bg-[#0D182F] border border-white/10">
              <div className="text-[10px] text-slate-400">Area</div>
              <div className="font-bold text-amber-300">{empire.areaSqFt} ft²</div>
            </div>
            <div className="p-2 rounded-xl bg-[#0D182F] border border-white/10">
              <div className="text-[10px] text-slate-400">Coins</div>
              <div className="font-bold text-[#C6FF00]">{empire.coins}</div>
            </div>
            <div className="p-2 rounded-xl bg-[#0D182F] border border-white/10">
              <div className="text-[10px] text-slate-400">Zones</div>
              <div className="font-bold text-[#22D3EE]">{unlockedZones.length}/4</div>
            </div>
          </div>

          {/* Drawer Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#060C18] border border-white/10 text-[11px] font-bold">
            {(
              [
                { id: 'actions', label: 'World', icon: Home },
                { id: 'bosses', label: 'Bosses', icon: Flame },
                { id: 'customize', label: 'Gear', icon: Palette },
                { id: 'curriculum', label: 'Study', icon: Settings2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`drawer-tab-${item.id}`}
                  onClick={() => setTab(item.id)}
                  className={`py-2 rounded-lg inline-flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#22D3EE] text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'actions' && (
            <>
              {/* Active House Construction Countdown + Quiz Speed-Up */}
              {activePlots.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/45 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                    <span>Construction Active ({activePlots.length})</span>
                    <span className="font-mono tabular-nums">
                      {Math.ceil(activePlots[0].remainingSec)}s left
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300">
                    {activePlots[0].label} is building in the 3D world. Answer a quick MCQ to finish it instantly!
                  </p>
                  <button
                    type="button"
                    data-testid="drawer-speedup-quiz-btn"
                    onClick={() => {
                      onClose();
                      onTriggerSpeedUpQuiz(activePlots[0].id);
                    }}
                    className="w-full py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Quiz Speed-Up (Finish Now)
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="drawer-build-house-btn"
                  onClick={() => {
                    onStartHouseConstruction();
                    onClose();
                  }}
                  className="p-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-black flex flex-col items-start gap-1 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Build House</span>
                  <span className="text-[10px] font-mono opacity-90">
                    {getActionCoinCost('build-house', empire.avatarId)} Coins · 45s Plot
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="drawer-study-tv-btn"
                  onClick={() => {
                    onClose();
                    onOpenStudyTv();
                  }}
                  className="p-3 rounded-xl bg-[#0D1C36] border border-[#22D3EE]/45 hover:border-[#22D3EE] text-[#22D3EE] text-xs font-bold flex flex-col items-start gap-1 cursor-pointer"
                >
                  <Tv className="w-4 h-4" />
                  <span>Study TV</span>
                  <span className="text-[10px] text-slate-300 font-normal">Video Lessons</span>
                </button>

                <button
                  type="button"
                  data-testid="drawer-bubble-game-btn"
                  onClick={() => {
                    onClose();
                    onOpenBubbleGame();
                  }}
                  className="p-3 rounded-xl bg-[#0D1C36] border border-[#C6FF00]/40 hover:border-[#C6FF00] text-[#C6FF00] text-xs font-bold flex flex-col items-start gap-1 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Bubble Formula</span>
                  <span className="text-[10px] text-slate-300 font-normal">Mini-Game · Coins</span>
                </button>

                <button
                  type="button"
                  data-testid="drawer-palda-war-btn"
                  onClick={() => {
                    onClose();
                    onOpenPaldaWar();
                  }}
                  className="p-3 rounded-xl bg-rose-600/20 border border-rose-500/50 hover:bg-rose-600/30 text-rose-300 text-xs font-bold flex flex-col items-start gap-1 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Palda War</span>
                  <span className="text-[10px] text-rose-200/80 font-normal">Tug-of-War Quiz</span>
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQuizAction('earn-coins', 'Earn Empire Coins');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#C6FF00] text-slate-950 text-xs font-black flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Coins className="w-4 h-4" />
                    Earn Coins Quiz
                  </span>
                  <span className="font-mono">+40–160c</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenQuizAction('build-tower', 'Build Sniper Watchtower (+35 sq. ft.)');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0D182F] border border-white/10 hover:border-[#22D3EE]/40 text-xs font-semibold flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-sky-400" />
                    Build Watchtower ({empire.watchtowersBuilt}/4)
                  </span>
                  <span className="font-mono text-slate-400">
                    {getActionCoinCost('build-tower', empire.avatarId)}c
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleVehicle('gaadi');
                      onClose();
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      drivingMode === 'gaadi'
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-[#0D182F] border-white/10 text-slate-200'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" />
                    {drivingMode === 'gaadi' ? 'Exit Gaadi' : 'Gaadi'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleVehicle('ghoda');
                      onClose();
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      drivingMode === 'ghoda'
                        ? 'bg-amber-600 border-amber-400 text-white'
                        : 'bg-[#0D182F] border-white/10 text-slate-200'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    {drivingMode === 'ghoda' ? 'Exit Ghoda' : 'Ghoda'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuizAction('summon-senapati', 'Summon Senapati AI General');
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0D182F] border border-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-amber-300" />
                    {empire.hasSenapati ? 'Senapati ✓' : 'Senapati'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMusic();
                    }}
                    className="px-3 py-2 rounded-xl bg-[#0D182F] border border-white/10 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Music className="w-3.5 h-3.5 text-pink-400" />
                    Stage Music
                  </button>
                </div>
              </div>

              {/* View & Utility Controls */}
              <div className="pt-2 border-t border-white/10 grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#22D3EE]" />
                  {cameraMode.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullMap();
                  }}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5 text-emerald-400" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  {sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  SFX
                </button>
              </div>
            </>
          )}

          {tab === 'bosses' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Defeat zone AI bosses across the 3D frontier to unlock new regions and earn massive coin rewards.
              </p>
              {ZONE_BOSSES.map((boss) => {
                const cleared = defeatedBosses.includes(boss.id);
                return (
                  <div
                    key={boss.id}
                    className="p-3.5 rounded-xl bg-[#0D182F] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-display font-bold text-sm text-white">{boss.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {boss.zoneName} · {boss.subjectFocus} ({boss.difficulty})
                        </div>
                      </div>
                      <span
                        className="font-mono text-[11px] font-bold"
                        style={{ color: boss.accentHex }}
                      >
                        +{boss.rewardCoins}c
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-300">
                      Unlocks: {boss.unlocksZone} (+{boss.rewardAreaSqFt} ft²)
                    </div>
                    <button
                      type="button"
                      data-testid={`challenge-boss-${boss.id}`}
                      onClick={() => {
                        onClose();
                        onChallengeBoss(boss);
                      }}
                      className={`w-full py-2 rounded-xl text-xs font-black cursor-pointer ${
                        cleared
                          ? 'bg-emerald-600/25 border border-emerald-400/50 text-emerald-200'
                          : 'bg-[#F97316] hover:bg-[#EA580C] text-white'
                      }`}
                    >
                      {cleared ? 'Rematch Boss (+Bonus Coins)' : 'Challenge Zone Boss'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'customize' && (
            <div className="space-y-4">
              {/* Weapon Upgrade Card */}
              <div className="p-3.5 rounded-xl bg-[#0D182F] border border-[#22D3EE]/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#22D3EE]">
                      Equipped Weapon · Tier {weaponSpec.tier}/4
                    </div>
                    <div className="font-display font-bold text-sm text-white">{weaponSpec.name}</div>
                  </div>
                  <Shield className="w-5 h-5 text-[#22D3EE]" />
                </div>
                <div className="text-[11px] font-mono text-slate-300">
                  Damage {weaponSpec.damage} · Velocity {weaponSpec.boltSpeed}
                </div>
                {nextWeapon ? (
                  <button
                    type="button"
                    data-testid="upgrade-weapon-btn"
                    onClick={onUpgradeWeapon}
                    className="w-full py-2 rounded-xl bg-[#C6FF00] hover:bg-[#d8ff4d] text-slate-950 text-xs font-black cursor-pointer"
                  >
                    Upgrade to {nextWeapon.name} ({nextWeapon.upgradeCost} Coins)
                  </button>
                ) : (
                  <div className="text-xs font-bold text-emerald-400 text-center py-1">
                    Max Weapon Tier Unlocked
                  </div>
                )}
              </div>

              {/* Armor Paint Customization */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-200">Armor Color Finish</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {AVATAR_PAINT_PRESETS.map((preset) => {
                    const active = (empire.paintPresetId ?? 'default') === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPaint(preset.id)}
                        className={`p-2 rounded-xl border text-left text-xs flex items-center gap-2 cursor-pointer ${
                          active
                            ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-white font-bold'
                            : 'bg-[#0D182F] border-white/10 text-slate-300'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: preset.accentColor || '#22D3EE' }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Switch Custom Bot Skin */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-200">Robot Avatar Skin</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {ROBOT_AVATARS.map((av) => {
                    const active = empire.avatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => onSelectAvatar(av.id)}
                        className={`p-2 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer ${
                          active
                            ? 'bg-[#22D3EE]/15 border-[#22D3EE]'
                            : 'bg-[#0D182F] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <img
                          src={av.avatarImage}
                          alt={av.name}
                          draggable={false}
                          className="w-11 h-11 object-contain bg-transparent shrink-0 bot-motion-prepsbot"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-white truncate">{av.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{av.roleTitle}</div>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#22D3EE] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'curriculum' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#22D3EE]">
                <BookOpen className="w-4 h-4" />
                <span>Curriculum &amp; Chapter Filter</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Select specific chapters to tailor all Construction Speed-Up MCQs, AI Boss questions, and Bubble Formulas. Leave empty to default to all chapters.
              </p>

              {/* Quick Curriculum Presets */}
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Chapters' },
                    { id: 'class-11', label: 'Class 11' },
                    { id: 'class-12', label: 'Class 12' },
                    { id: 'jee-physics-chem', label: 'JEE Phy + Chem' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateCurriculum({
                        gradePreset: preset.id,
                        selectedChapterIds: getPresetChapterIds(preset.id),
                      })
                    }
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                      curriculum.gradePreset === preset.id
                        ? 'bg-[#22D3EE] border-[#22D3EE] text-slate-950'
                        : 'bg-[#0D182F] border-white/10 text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Chapter Checkboxes */}
              <div className="space-y-1.5">
                {CURRICULUM_CHAPTERS.map((ch) => {
                  const selected = curriculum.selectedChapterIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`chapter-opt-${ch.id}`}
                      onClick={() => toggleChapter(ch.id)}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                        selected
                          ? 'bg-[#22D3EE]/15 border-[#22D3EE] text-white'
                          : 'bg-[#0D182F] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{ch.label}</div>
                        <div className="text-[10px] text-slate-400">
                          {ch.subject} · {ch.gradeTrack}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border inline-flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#22D3EE] border-[#22D3EE] text-slate-950'
                            : 'border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Exit */}
        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={onExitWorld}
            className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Save &amp; Exit to Apex Arena
          </button>
        </div>
      </div>

      {/* Dismiss backdrop */}
      <button
        type="button"
        aria-label="Close drawer backdrop"
        onClick={onClose}
        className="flex-1 bg-black/55 cursor-pointer"
      />
    </div>
  );
}
