import React, { useEffect, useRef, useState } from 'react';
import { Backpack, Headphones, Lock, Pause, Play, Settings, Volume2, VolumeX, X } from 'lucide-react';
import { NoForgivenessEngine } from '../game/noForgiveness/engine';
import { NF_STAGES_LIST } from '../game/noForgiveness/stages';
import { NF_AUDIO_LOGS, NF_POST_ENDING_GATE, NF_SPEAKER_NAMES } from '../game/noForgiveness/story';
import type { NfSnapshot, SecretStageId } from '../game/noForgiveness/types';
import type { GameSettings, HudSnapshot, WeaponId } from '../game/types';
import { UI_STRINGS } from '../game/localization';
import { WEAPONS, WEAPON_ORDER } from '../game/weapons';
import { AudioTapePlayer } from './AudioTapePlayer';
import { BagModal } from './BagModal';
import { HudLayoutEditor } from './HudLayoutEditor';
import { MobileControls } from './MobileControls';
import { SettingsModal } from './Overlays';
import { UnifiedDialogueBox } from './UnifiedDialogueBox';
import { GothicCornerOrnaments } from './GothicFrame';
import { getInputGlyphs } from '../game/systems/inputGlyphs';
import {
  getEffectiveUiScale,
  getHudTransformOrigin,
  getUiScaleTransformStyle,
  type UiElementKey,
} from '../game/systems/uiScale';
import { getHudCustomPlacementStyle } from '../game/systems/hudLayout';
import {
  CHAPTER2_GLITCH_BG_URL,
  NF_RELIC_ABYSSAL_HORN_URL,
  getSpritePack,
  onSpritePackReady,
} from '../game/spriteImages';

const INITIAL_NF_SNAP: NfSnapshot = {
  phase: 'opening_black',
  stageId: 'nf_awakening',
  stageIndex: 1,
  stageTitle: 'THE AWAKENING',
  stageSubtitle: 'ABANDONED HOSPITAL',
  hp: 100,
  maxHp: 100,
  psychCaption: null,
  psychCaptionAlpha: 0,
  bannerText: null,
  bannerSub: null,
  bannerAlpha: 0,
  promptHint: null,
  boss: null,
  activeScene: null,
  activeAudioLog: null,
  collectedLogsCount: 0,
  collectedAudioLogIds: [],
  totalLogsCount: 8,
  flashQuote: null,
  openingLines: [],
  endingStep: 0,
  glitchIntensity: 0,
  toastText: null,
  unlockedStages: ['nf_awakening'],
  lang: 'en',
  muted: false,
  isElevatorMessage: null,
  puzzleHint: null,
  controllerConnected: false,
  inputDevice: 'keyboard',
  counterReady: false,
  parryActive: false,
  ghostHp: 100,
  soul: 0,
  maxSoul: 100,
  soulPct: 0,
  soulsCollected: 0,
  unlockedWeapons: ['ashen_blade', 'mirror_shard', 'bell_hammer', 'lantern_scythe', 'lucifer_staff'],
  activeWeaponId: 'ashen_blade',
  soulResonanceActive: false,
  soulResonanceRatio: 0,
  resonanceAvailable: false,
  infernalReady: false,
  infernalEnergyReady: false,
  infernalSoulsReady: false,
  infernalSoulCost: 15,
  infernalEnergyCostPct: 70,
  canMend: false,
  comboCount: 0,
  comboRank: null,
  stageMap: {
    areaWidth: 3200,
    playerX: 120,
    exitX: 3000,
    bossX: null,
    logs: [],
    chests: [],
    secrets: [],
  },
};

export const NoForgivenessView: React.FC<{
  settings: GameSettings;
  initialStageId?: SecretStageId;
  onSettingsChange?: (next: GameSettings) => void;
  onExitToTitle: () => void;
  onToggleMute: () => void;
}> = ({ settings, initialStageId, onSettingsChange, onExitToTitle, onToggleMute }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NoForgivenessEngine | null>(null);
  const [snap, setSnap] = useState<NfSnapshot>({ ...INITIAL_NF_SNAP, lang: settings.language });
  const [showStageSelect, setShowStageSelect] = useState(false);
  const [showTapeArchive, setShowTapeArchive] = useState(false);
  const [showBag, setShowBag] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHudEditor, setShowHudEditor] = useState(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : { w: 1280, h: 720 }
  );
  const [weaponUrls, setWeaponUrls] = useState<Partial<Record<WeaponId, string>>>(
    () => ({ ...getSpritePack().weaponIconUrls })
  );
  const [heroPortraitUrl, setHeroPortraitUrl] = useState<string | undefined>(
    () => getSpritePack().heroPortraitUrl
  );

  const isRtl = settings.language === 'ar';
  const ui = UI_STRINGS[settings.language];
  const sOf = (k: UiElementKey) => getEffectiveUiScale(k, settings.uiScale, viewport.w, viewport.h);
  const posOf = (k: UiElementKey, origin: string) =>
    getHudCustomPlacementStyle(k, settings.hudLayout, sOf(k), origin);
  const startTop = getHudTransformOrigin('start', 'top', isRtl);
  const endTop = getHudTransformOrigin('end', 'top', isRtl);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyI' && snap.phase === 'playing' && !showSettings && !showHudEditor && !showTapeArchive) {
        setShowBag((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap.phase, showSettings, showHudEditor, showTapeArchive]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return onSpritePackReady((pack) => {
      setWeaponUrls({ ...pack.weaponIconUrls });
      setHeroPortraitUrl(pack.heroPortraitUrl);
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new NoForgivenessEngine(canvas, settings, initialStageId, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once per chapter session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  const handleSettingsUpdate = (next: GameSettings) => {
    engineRef.current?.applySettings(next);
    onSettingsChange?.(next);
  };

  // Adapt HUD snapshot for MobileControls reuse (preserves user's custom touchLayout!)
  const mobileHudStub: HudSnapshot = {
    mode: snap.phase === 'playing' && !showSettings && !showHudEditor && !showBag && !showTapeArchive ? 'playing' : 'paused',
    areaId: 'woods',
    areaIndex: snap.stageIndex,
    hp: snap.hp,
    maxHp: snap.maxHp,
    ghostHp: snap.ghostHp,
    soul: snap.soul,
    maxSoul: snap.maxSoul,
    soulPct: snap.soulPct,
    objectiveKey: 'objectiveFindSoul',
    areaBannerText: null,
    areaBannerSub: null,
    areaBannerAlpha: 0,
    promptHint: snap.promptHint ? { text: snap.promptHint.label, key: snap.promptHint.key } : null,
    boss: null,
    dialogue: null,
    cutscene: null,
    memoryPopup: null,
    chestPopup: null,
    collectedMemories: [],
    defeatedBosses: [],
    playtimeSeconds: 0,
    progressPercent: 0,
    damageTaken: 0,
    enemiesDefeated: 0,
    introPhase: null,
    endingPhase: null,
    canContinue: false,
    deathReasonKey: 'deathSlain',
    toastText: null,
    soulPulseCooldown: 0,
    dashCooldown: 1,
    unlockedWeapons: snap.unlockedWeapons,
    activeWeaponId: snap.activeWeaponId,
    activePuzzleStatus: null,
    controllerConnected: snap.controllerConnected,
    isPlayStationController: snap.inputDevice === 'ps',
    soulsCollected: snap.soulsCollected,
    lanternBonusDamage: 0,
    canMend: snap.canMend,
    soulResonanceActive: snap.soulResonanceActive,
    soulResonanceRatio: snap.soulResonanceRatio,
    resonanceAvailable: snap.resonanceAvailable,
    infernalReady: snap.infernalReady,
    infernalEnergyReady: snap.infernalEnergyReady,
    infernalSoulsReady: snap.infernalSoulsReady,
    infernalSoulCost: snap.infernalSoulCost,
    infernalEnergyCostPct: snap.infernalEnergyCostPct,
    comboCount: snap.comboCount,
    comboRank: snap.comboRank,
    parryActive: snap.parryActive,
    openedChests: [],
    encounteredEnemies: [],
    defeatedEnemyCounts: {},
  };

  const activeLine = snap.activeScene ? snap.activeScene.lines[snap.activeScene.lineIndex] : null;
  const activeSpeakerId = snap.activeScene?.selectedReply?.speaker ?? activeLine?.speaker ?? 'narrator';
  const activeSpeakerMeta = NF_SPEAKER_NAMES[activeSpeakerId];
  const fullLineText = snap.activeScene?.selectedReply
    ? (isRtl ? snap.activeScene.selectedReply.ar : snap.activeScene.selectedReply.en)
    : activeLine
    ? (isRtl ? activeLine.ar : activeLine.en)
    : '';
  const visibleText = snap.activeScene ? fullLineText.slice(0, Math.floor(snap.activeScene.charIndex)) : '';

  const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
  const ghostPct = Math.max(0, Math.min(100, (snap.ghostHp / Math.max(1, snap.maxHp)) * 100));
  const displaySoulPct = snap.soulPct ?? Math.round((snap.soul / Math.max(1, snap.maxSoul)) * 100);
  const isStaff = snap.activeWeaponId === 'lucifer_staff';
  const isPlayStation = snap.inputDevice === 'ps';
  const resGlyph = snap.controllerConnected ? (isPlayStation ? 'R1+□' : 'R1+X') : 'R';
  const infGlyph = snap.controllerConnected ? (isPlayStation ? 'R1+△' : 'R1+Y') : 'G';
  const soulCost = snap.infernalSoulCost ?? 15;
  const energyCostPct = snap.infernalEnergyCostPct ?? 70;
  const energyReady = snap.infernalEnergyReady ?? displaySoulPct >= 100;
  const soulsReady = snap.infernalSoulsReady ?? snap.soulsCollected >= soulCost;
  const infReady = Boolean(snap.infernalReady);
  const isResReady = Boolean(snap.resonanceAvailable);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="nf-chapter-root"
      className="fixed inset-0 z-[80] bg-[#050507] overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="nf-canvas"
        className="block w-full h-full game-canvas-pixel"
      />

      {/* Pure-Black Dark Glitch Chapter Two Introduction */}
      {snap.phase === 'opening_black' && (() => {
        const lines = snap.openingLines.length > 0
          ? snap.openingLines
          : [isRtl ? NF_POST_ENDING_GATE.openingBlackAr : NF_POST_ENDING_GATE.openingBlackEn];
        const activeIdx = Math.max(0, lines.length - 1);
        const activeText = lines[activeIdx];
        const isFinal = activeIdx >= (isRtl ? NF_POST_ENDING_GATE.introFragmentsAr.length : NF_POST_ENDING_GATE.introFragmentsEn.length) - 1;
        return (
          <div
            data-testid="nf-dark-glitch-intro"
            onClick={() => engineRef.current?.skipOpening()}
            className="fixed inset-0 z-[95] bg-[#000000] flex flex-col items-center justify-center p-8 text-center overflow-hidden cursor-pointer select-none"
          >
            {/* Pitch-black abyssal cathedral silhouette with dried-blood fracture edges */}
            <img
              src={CHAPTER2_GLITCH_BG_URL}
              alt=""
              aria-hidden="true"
              className="nf-black-fracture pointer-events-none absolute inset-0 w-full h-full object-cover object-center game-canvas-pixel"
            />
            {/* Pure black core scrim ensuring 90%+ void presence */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.88)_0%,rgba(0,0,0,0.68)_52%,rgba(28,2,6,0.82)_100%)]"
            />
            {/* CRT scanlines & horizontal tear slices */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.42)_0px,rgba(0,0,0,0.42)_2px,transparent_2px,transparent_4px)]"
            />
            <div
              aria-hidden="true"
              className="nf-crt-slice pointer-events-none absolute left-0 right-0 top-[31%] h-2.5 bg-[#9e0f1c]/42 mix-blend-screen"
            />
            <div
              aria-hidden="true"
              className="nf-crt-slice pointer-events-none absolute left-0 right-0 top-[63%] h-3 bg-[#c21826]/30 mix-blend-screen"
              style={{ animationDelay: '650ms' }}
            />

            {/* Fragmented history echoes stacked darkly behind the active shard */}
            <div className="relative z-10 flex flex-col items-center gap-4 max-w-2xl">
              {lines.slice(0, activeIdx).map((prev, idx) => (
                <p
                  key={idx}
                  className="text-xs sm:text-sm tracking-[0.2em] text-[#7a3438]/55 font-mono uppercase line-through decoration-[#8a141c]/55"
                >
                  {prev}
                </p>
              ))}
              <p
                className={`font-display-auto tracking-[0.18em] leading-snug nf-blood-glitch ${
                  isFinal
                    ? 'text-3xl sm:text-6xl font-bold text-[#e61e2a] drop-shadow-[0_0_32px_rgba(220,18,30,0.92)]'
                    : 'text-xl sm:text-4xl font-semibold text-[#f0dede] drop-shadow-[0_0_20px_rgba(180,22,32,0.75)]'
                }`}
              >
                {activeText}
              </p>
            </div>

            {/* Minimal progress ticks */}
            <div className="relative z-10 flex items-center gap-2 mt-10">
              {(isRtl ? NF_POST_ENDING_GATE.introFragmentsAr : NF_POST_ENDING_GATE.introFragmentsEn).map((_, i) => (
                <span
                  key={i}
                  className={`h-0.5 transition-all duration-300 ${
                    i <= activeIdx ? 'w-6 bg-[#b81622]' : 'w-3 bg-[#361618]'
                  }`}
                />
              ))}
            </div>

            <span className="absolute bottom-6 inset-x-0 z-10 text-center text-[10px] tracking-[0.28em] text-[#8a6a6c]/65 uppercase">
              {isRtl ? 'اضغط للتخطي' : 'CLICK TO SKIP'}
            </span>
          </div>
        );
      })()}

      {/* Full Unified Part I HUD Parity with 11 Independent UI Scale Controls */}
      {(snap.phase === 'playing' || snap.phase === 'scene') && (
        <div className="pointer-events-none fixed inset-x-0 top-0 p-2.5 lg:p-5 flex items-start justify-between gap-3">
          {/* Start Cluster: Hero Bust Portrait + Vitality + Crimson Soul Energy + Souls + Weapons */}
          <div className="flex items-start gap-2.5 lg:gap-3 drop-shadow-[0_2px_4px_rgba(0,0,0,0.92)]">
            <div
              data-testid="nf-hud-portrait-wrap"
              style={posOf('portrait', startTop)}
              className="relative w-12 h-12 lg:w-16 lg:h-16 shrink-0 flex items-end justify-center overflow-visible"
            >
              {heroPortraitUrl ? (
                <img
                  src={heroPortraitUrl}
                  alt=""
                  className="w-12 h-12 lg:w-16 lg:h-16 object-contain game-canvas-pixel"
                  style={{
                    transform: isRtl ? 'scaleX(-1)' : undefined,
                    filter: snap.hp <= 25 ? 'drop-shadow(0 0 6px rgba(190,62,64,0.85))' : 'drop-shadow(0 2px 5px rgba(0,0,0,0.95))',
                  }}
                />
              ) : (
                <svg viewBox="0 0 24 24" className="w-9 h-9" aria-hidden="true">
                  <path
                    d="M9 3h6l-1 3h-4L9 3zm-2 4h10l1 9-3 4H9l-3-4 1-9z"
                    fill="#1b1e26"
                    stroke="#c9b99b"
                    strokeWidth="1.2"
                  />
                  <rect x="9.5" y="9.5" width="5" height="6.5" rx="1" fill="#ecd29e" />
                </svg>
              )}
            </div>

            <div className="flex flex-col gap-1 min-w-[138px] lg:min-w-[178px] pt-0.5">
              {/* HP Bar with trailing ghost damage */}
              <div style={posOf('healthBar', startTop)} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 leading-none">
                  <span className="text-[9px] lg:text-[10px] tracking-[0.14em] text-[#e0d8c8] font-medium">
                    {ui.hpLabel}
                  </span>
                  <span className="text-[11px] lg:text-xs font-mono tabular-nums text-[#f5efe2]">
                    {snap.hp}
                  </span>
                </div>
                <div className="relative h-2 lg:h-2.5 w-full bg-[#07090d]/70 border border-[#dfd4bd]/28 overflow-hidden">
                  <div
                    className="absolute inset-y-0 start-0 bg-[#e6c992]/50"
                    style={{ width: `${ghostPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 start-0 transition-all duration-100"
                    style={{
                      width: `${hpPct}%`,
                      backgroundColor: snap.hp < 30 ? '#b63f41' : '#dcd0b6',
                    }}
                  />
                </div>
              </div>

              {/* Crimson Soul Energy Bar (recharges from RED enemy-dropped orbs) */}
              <div style={posOf('soulEnergyBar', startTop)} className="flex flex-col gap-0.5">
                <div className="flex items-baseline justify-between gap-2 leading-none pt-0.5">
                  <span
                    className={`text-[9px] lg:text-[10px] tracking-[0.12em] font-medium flex items-center gap-1 ${
                      energyReady ? 'text-[#ffd0b8]' : 'text-[#ff8f99]'
                    }`}
                  >
                    <span
                      className="inline-block w-1.5 h-1.5 rotate-45 bg-[#ff2940] shadow-[0_0_5px_rgba(255,41,64,0.9)]"
                      aria-hidden="true"
                    />
                    {isRtl ? 'طاقة الروح' : 'SOUL ENERGY'}
                  </span>
                  <span
                    dir="ltr"
                    data-testid="hud-soul-energy-pct"
                    className={`text-[10px] lg:text-[11px] font-mono tabular-nums ${
                      energyReady ? 'text-[#ffe699] font-semibold' : 'text-[#ffc9ce]'
                    }`}
                  >
                    {displaySoulPct}%
                  </span>
                </div>
                <div
                  className={`relative h-1.5 w-full bg-[#120608]/85 border overflow-hidden ${
                    energyReady ? 'border-[#ff9f54]/90 shadow-[0_0_8px_rgba(255,70,84,0.55)]' : 'border-[#ff4252]/40'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 start-0 transition-all duration-100"
                    style={{
                      width: `${displaySoulPct}%`,
                      background: energyReady
                        ? 'linear-gradient(90deg, #e61c34 0%, #ff5a36 60%, #ffe08a 100%)'
                        : 'linear-gradient(90deg, #7c0d20 0%, #e6263c 78%, #ff6b78 100%)',
                    }}
                  />
                </div>
                {snap.soulResonanceActive && (
                  <div data-testid="hud-resonance-active" className="flex flex-col gap-0.5 pt-0.5">
                    <div className="flex items-center justify-between text-[8.5px] font-mono leading-none text-[#f4b0ff]">
                      <span>{isRtl ? 'رنين الروح مفعّل' : 'RESONANCE ACTIVE'}</span>
                      <span className="tabular-nums">
                        {Math.round((snap.soulResonanceRatio ?? 0) * 100)}%
                      </span>
                    </div>
                    <div className="relative h-1 w-full bg-[#140718]/85 border border-[#c77dff]/50 overflow-hidden">
                      <div
                        className="absolute inset-y-0 start-0 transition-all duration-100"
                        style={{
                          width: `${Math.max(0, Math.min(100, (snap.soulResonanceRatio ?? 0) * 100))}%`,
                          background: 'linear-gradient(90deg, #b5179e 0%, #e63946 65%, #ffbe5c 100%)',
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Collected Souls + Parry / Mend cues */}
              <div
                style={posOf('soulsCounter', startTop)}
                className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-mono tabular-nums pointer-events-auto leading-none"
              >
                <div className="flex items-center gap-1 text-[#b8dffb]" data-testid="hud-souls-count">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#c9eaff]" />
                  <span>{ui.soulsLabel} {snap.soulsCollected}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="hud-parry-cue"
                    className={`text-[9px] tracking-[0.08em] ${
                      snap.parryActive ? 'text-[#ffe699]' : 'text-[#c9d2df]/65'
                    }`}
                  >
                    [C] {isRtl ? 'صدّ' : 'PARRY'}
                  </span>
                  {snap.canMend && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.tryMend();
                      }}
                      className="text-[#f8da94] hover:underline cursor-pointer"
                    >
                      [F] {ui.mendAction}
                    </button>
                  )}
                </div>
              </div>

              {/* Real-Art Weapon Icons (click or 1–5) + Ability Readiness */}
              <div style={posOf('weaponsBar', startTop)} className="flex flex-col gap-0.5">
                <div
                  className="flex items-center gap-1.5 pt-1 pointer-events-auto"
                  aria-label={isRtl ? 'الأسلحة' : 'Weapons'}
                >
                  {WEAPON_ORDER.map((wid, idx) => {
                    if (!snap.unlockedWeapons.includes(wid)) return null;
                    const active = snap.activeWeaponId === wid;
                    const wDef = WEAPONS[wid];
                    const iconUrl = weaponUrls[wid];
                    return (
                      <button
                        key={wid}
                        type="button"
                        tabIndex={-1}
                        aria-pressed={active}
                        data-testid={`hud-weapon-${wid}`}
                        title={`${idx + 1}: ${isRtl ? wDef.nameAr : wDef.nameEn} — ${isRtl ? wDef.perkAr : wDef.perkEn}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          engineRef.current?.selectWeapon(wid);
                        }}
                        className={`w-8 h-8 flex items-center justify-center border transition-transform active:scale-90 cursor-pointer touch-manipulation ${
                          active
                            ? wid === 'lucifer_staff'
                              ? 'border-[#ff7b54] bg-[#781726]/38 scale-105'
                              : 'border-[#f4e8ca] bg-[#e6d5b2]/18 scale-105'
                            : 'border-[#d6cfc2]/28 bg-[#0b0e14]/35 hover:border-[#e8dfc8]/65 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {iconUrl ? (
                          <img
                            src={iconUrl}
                            alt={isRtl ? wDef.nameAr : wDef.nameEn}
                            className="w-6 h-6 object-contain pointer-events-none"
                          />
                        ) : (
                          <span className="text-[10px] font-mono text-[#eae2d2]">{idx + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {isStaff ? (
                  <div
                    data-testid="hud-infernal-meter"
                    onClick={() => engineRef.current?.tryInfernalStrike()}
                    className={`pointer-events-auto flex flex-col gap-0.5 pt-1 max-w-[186px] text-[9px] font-mono leading-tight ${
                      infReady ? 'cursor-pointer' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={
                          infReady ? 'text-[#ffd47a] tracking-[0.06em] font-semibold' : 'text-[#e0a2ac]'
                        }
                      >
                        [{infGlyph}] {isRtl ? 'النجمة الخماسية' : 'PENTAGRAM STRIKE'}
                      </span>
                      <span dir="ltr" className={infReady ? 'text-[#ffe699]' : 'text-[#a89ea2]'}>
                        {infReady ? (isRtl ? 'جاهز' : 'READY') : `-${energyCostPct}%`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[8.5px] tabular-nums">
                      <span className={energyReady ? 'text-[#ffcf88]' : 'text-[#ff7f8a]'}>
                        {isRtl ? 'طاقة' : 'ENERGY'} <span dir="ltr">{displaySoulPct}%/100%</span>
                      </span>
                      <span className={soulsReady ? 'text-[#c9eaff]' : 'text-[#8ea6bc]'}>
                        {isRtl ? 'أرواح' : 'SOULS'} <span dir="ltr">{snap.soulsCollected}/{soulCost}</span>
                      </span>
                    </div>
                    <div className="relative h-1 w-full bg-[#12070c]/85 border border-[#e63946]/45 overflow-hidden">
                      <div
                        className="absolute inset-y-0 start-0 transition-all duration-150"
                        style={{
                          width: `${Math.min(100, (snap.soulsCollected / Math.max(1, soulCost)) * 100)}%`,
                          background: infReady
                            ? 'linear-gradient(90deg, #ff3b3b 0%, #ff9933 65%, #ffe699 100%)'
                            : 'linear-gradient(90deg, #3574a8 0%, #6bc4ff 100%)',
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    data-testid="hud-resonance-cue"
                    onClick={() => engineRef.current?.trySoulResonance()}
                    className={`pointer-events-auto flex items-center justify-between gap-2 pt-0.5 max-w-[186px] text-[9px] font-mono leading-none ${
                      isResReady ? 'cursor-pointer' : ''
                    }`}
                  >
                    <span
                      className={
                        isResReady
                          ? 'text-[#ffe08a] tracking-[0.06em] font-semibold'
                          : 'text-[#d49aa4]/75'
                      }
                    >
                      [{resGlyph}] {isRtl ? 'رنين الروح' : 'RESONANCE'}
                    </span>
                    <span className={isResReady ? 'text-[#ffcf70]' : 'text-[#b8868f]'}>
                      {snap.soulResonanceActive
                        ? isRtl ? 'نشط' : 'ACTIVE'
                        : isResReady
                        ? isRtl ? 'جاهز' : 'READY'
                        : `${displaySoulPct}%`}
                    </span>
                  </div>
                )}
              </div>

              {snap.counterReady && (
                <div
                  data-testid="nf-counter-ready-badge"
                  style={getUiScaleTransformStyle(sOf('hudExtras'), startTop)}
                  className="self-start mt-0.5 px-2.5 py-0.5 border border-[#f5d47a]/75 bg-[#2a210c]/90 text-[10px] tracking-[0.2em] uppercase text-[#ffe49c]"
                >
                  {isRtl ? 'ضربة مرتدة جاهزة · ×2.2' : 'COUNTER READY · ×2.2'}
                </div>
              )}
            </div>
          </div>

          {/* Center Stage Map Bar & Stage Counter */}
          <div
            style={posOf('hudExtras', 'top center')}
            className="hidden sm:flex flex-col items-center gap-1.5 pt-1 text-center shrink-0"
          >
            {snap.stageMap && snap.phase === 'playing' && (
              <div
                data-testid="nf-stage-map-bar"
                dir="ltr"
                aria-label={isRtl ? 'شريط تقدّم المرحلة' : 'Stage progress map'}
                title={
                  isRtl
                    ? 'المعالم: ذهبي (صندوق) · أحمر (تسجيل صوتي) · بنفسجي (منطقة سرية) · قرمزي (زعيم) · باب (خروج)'
                    : 'Markers: Amber (Chest) · Crimson (Audio Log) · Violet (Secret) · Red Bar (Boss) · Brass (Exit)'
                }
                className="relative w-40 md:w-52 lg:w-64 h-2 bg-[#090b10]/72 border border-[#c9b99b]/32 shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#c25454]/22"
                  style={{
                    width: `${Math.max(0, Math.min(100, (snap.stageMap.playerX / Math.max(1, snap.stageMap.areaWidth)) * 100))}%`,
                  }}
                />
                {snap.stageMap.secrets.map((sec, idx) => {
                  const pct = Math.max(2, Math.min(98, (sec.x / Math.max(1, snap.stageMap.areaWidth)) * 100));
                  return (
                    <span
                      key={`sec-${idx}`}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-45 w-1.5 h-1.5 bg-[#c6baf5]/80"
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}
                {snap.stageMap.chests.map((c, idx) => {
                  const pct = Math.max(2, Math.min(98, (c.x / Math.max(1, snap.stageMap.areaWidth)) * 100));
                  return (
                    <span
                      key={`ch-${idx}`}
                      className="absolute -top-0.5 -translate-x-1/2 rounded-[1px]"
                      style={{
                        left: `${pct}%`,
                        width: c.opened ? 3 : 5,
                        height: c.opened ? 3 : 5,
                        backgroundColor: c.opened ? 'rgba(242, 201, 107, 0.28)' : '#f2c96b',
                        boxShadow: c.opened ? undefined : '0 0 5px rgba(242, 201, 107, 0.85)',
                      }}
                    />
                  );
                })}
                {snap.stageMap.logs.map((l, idx) => {
                  const pct = Math.max(2, Math.min(98, (l.x / Math.max(1, snap.stageMap.areaWidth)) * 100));
                  return (
                    <span
                      key={`log-${idx}`}
                      className="absolute -bottom-0.5 -translate-x-1/2 rounded-full"
                      style={{
                        left: `${pct}%`,
                        width: l.collected ? 3 : 5,
                        height: l.collected ? 3 : 5,
                        backgroundColor: l.collected ? 'rgba(196, 86, 86, 0.28)' : '#e65b5b',
                        boxShadow: l.collected ? undefined : '0 0 5px rgba(230, 91, 91, 0.85)',
                      }}
                    />
                  );
                })}
                {snap.stageMap.bossX !== null && (
                  <span
                    className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 bg-[#d95b55]"
                    style={{
                      left: `${Math.max(2, Math.min(98, (snap.stageMap.bossX / Math.max(1, snap.stageMap.areaWidth)) * 100))}%`,
                      boxShadow: '0 0 6px rgba(217, 91, 85, 0.9)',
                    }}
                  />
                )}
                <span
                  className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 bg-[#e0c27d] border border-[#2c2214]/80"
                  style={{
                    left: `${Math.max(2, Math.min(98, (snap.stageMap.exitX / Math.max(1, snap.stageMap.areaWidth)) * 100))}%`,
                  }}
                />
                <span
                  className="absolute top-1/2 w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-[#f7f3ea] border border-[#0b0e14]"
                  style={{
                    left: `${Math.max(1, Math.min(99, (snap.stageMap.playerX / Math.max(1, snap.stageMap.areaWidth)) * 100))}%`,
                    boxShadow: '0 0 5px rgba(247, 243, 234, 0.85)',
                  }}
                />
              </div>
            )}
            <div className="flex items-center gap-2 text-[10px] tracking-[0.18em] text-[#c8c2ba]/80 uppercase">
              <span>{snap.stageIndex} / 8 · {snap.stageTitle}</span>
            </div>
          </div>

          {/* End Utility Cluster: Bag (I) + Tape Archive + Settings + Mute + Pause */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              data-testid="nf-open-bag-btn"
              style={posOf('bagButton', endTop)}
              onClick={() => setShowBag(true)}
              aria-label={ui.bagLabel}
              title={`${ui.bagLabel} (I)`}
              className="w-8 h-8 lg:w-9 lg:h-9 flex items-center justify-center border border-[#d6cfc2]/28 bg-[#090b0f]/50 hover:border-[#e0c489] text-[#efe8da] transition-colors cursor-pointer touch-manipulation"
            >
              <Backpack className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="nf-open-tapes-btn"
              onClick={() => setShowTapeArchive(true)}
              aria-label={isRtl ? 'أرشيف التسجيلات' : 'Audio Log Archive'}
              title={isRtl ? 'أرشيف التسجيلات الصوتية' : 'Audio Log Archive'}
              className="h-8 lg:h-9 px-2.5 flex items-center gap-1.5 border border-[#d6cfc2]/28 bg-[#090b0f]/50 hover:border-[#b44c4c] hover:text-[#f0e6d8] text-[#dcd7cd] text-[10px] font-mono transition-colors cursor-pointer touch-manipulation"
            >
              <Headphones className="w-3.5 h-3.5 text-[#c25454]" />
              <span>{snap.collectedLogsCount}/{snap.totalLogsCount}</span>
            </button>
            <div
              style={posOf('utilityButtons', endTop)}
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                data-testid="nf-open-settings-btn"
                aria-label={isRtl ? 'الإعدادات' : 'Settings'}
                title={isRtl ? 'الإعدادات وتخصيص الواجهة' : 'Settings & UI Customization'}
                onClick={() => setShowSettings(true)}
                className="w-8 h-8 lg:w-9 lg:h-9 border border-[#d6cfc2]/24 bg-[#090b0f]/45 hover:border-[#a83e3e] text-[#dcd7cd] flex items-center justify-center cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={isRtl ? 'كتم الصوت' : 'Mute'}
                onClick={onToggleMute}
                className="w-8 h-8 lg:w-9 lg:h-9 border border-[#d6cfc2]/24 bg-[#090b0f]/45 hover:border-[#a83e3e] text-[#dcd7cd] flex items-center justify-center cursor-pointer"
              >
                {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label={isRtl ? 'إيقاف مؤقت' : 'Pause'}
                onClick={() => {
                  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
                }}
                className="w-8 h-8 lg:w-9 lg:h-9 border border-[#d6cfc2]/24 bg-[#090b0f]/45 hover:border-[#a83e3e] text-[#dcd7cd] flex items-center justify-center cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Diegetic Combat Combo Momentum & Rank Readout */}
      {snap.phase === 'playing' && (snap.comboCount ?? 0) >= 2 && (
        <div
          data-testid="nf-hud-combo-badge"
          style={getUiScaleTransformStyle(sOf('hudExtras'), startTop)}
          className="fixed top-28 lg:top-32 start-4 lg:start-6 pointer-events-none select-none flex flex-col items-start drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]"
        >
          <div className="flex items-baseline gap-1.5 leading-none">
            <span className="font-display-auto text-2xl lg:text-3xl font-semibold tabular-nums text-[#f5da98]">
              ×{snap.comboCount}
            </span>
            <span className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#e6d5b8]/80">
              {isRtl ? 'تتابع' : 'CHAIN'}
            </span>
          </div>
          {snap.comboRank && (
            <span
              className="mt-0.5 text-[10px] font-mono tracking-[0.2em] uppercase"
              style={{
                color:
                  snap.comboRank === 'transcendent'
                    ? '#fff0b8'
                    : snap.comboRank === 'unbroken'
                    ? '#f5b78c'
                    : snap.comboRank === 'fierce'
                    ? '#9bd8f5'
                    : '#c8d6e3',
              }}
            >
              {snap.comboRank === 'transcendent'
                ? isRtl ? 'متجاوز' : 'TRANSCENDENT'
                : snap.comboRank === 'unbroken'
                ? isRtl ? 'لا يُكسر' : 'UNBROKEN'
                : snap.comboRank === 'fierce'
                ? isRtl ? 'قوي' : 'FIERCE'
                : isRtl ? 'ثابت' : 'STEADY'}
            </span>
          )}
        </div>
      )}

      {/* Boss Bar (subtle crimson hairline aesthetic — also powers Lucifer secret boss!) */}
      {snap.boss && snap.phase === 'playing' && (
        <div
          data-testid="nf-boss-bar"
          className="pointer-events-none fixed bottom-8 inset-x-0 flex flex-col items-center px-6"
        >
          <div className="w-full max-w-lg">
            <div className="flex items-center justify-between text-xs tracking-[0.22em] text-[#e8dfd4] mb-1.5 uppercase">
              <span className={snap.boss.id === 'lucifer_abyss' ? 'text-[#f2c4bc] font-semibold' : ''}>
                {snap.boss.name}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#cf6262]">
                {snap.boss.hp} / {snap.boss.maxHp}
                {snap.boss.maxPhases > 1 ? ` · P${snap.boss.phase}/${snap.boss.maxPhases}` : ''}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#0f0b0d]/92 border border-[#a8383c]/70 shadow-[0_4px_16px_rgba(0,0,0,0.8)]">
              <div
                className="h-full bg-gradient-to-r from-[#781b20] via-[#b83236] to-[#dc5e4e] transition-all duration-150"
                style={{ width: `${Math.max(0, (snap.boss.hp / snap.boss.maxHp) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Subtle Underground Zone Title when inside a hidden catacomb or ritual sanctum */}
      {snap.inUnderground && snap.undergroundTitle && snap.phase === 'playing' && (
        <div
          data-testid="nf-underground-title"
          className="pointer-events-none fixed top-16 inset-x-0 flex justify-center px-4"
        >
          <span className="font-display-auto text-[11px] sm:text-xs tracking-[0.24em] text-[#d8b89a]/88 uppercase bg-[#0a0608]/68 px-4 py-1 border-x border-[#9a463e]/45">
            {snap.undergroundTitle}
          </span>
        </div>
      )}

      {/* Dramatic Relic Unlock Notification: Sigil of the Abyssal Horn */}
      {snap.relicBanner && (
        <div
          data-testid="nf-relic-unlock-banner"
          className="pointer-events-none fixed inset-x-0 top-24 z-[92] flex justify-center px-4 animate-subtle-in"
        >
          <div className="soul-frame relative max-w-md w-full px-5 py-4 border-[#e0a25c]/75 flex items-center gap-4 bg-[#14090b]/96">
            <GothicCornerOrnaments size="sm" />
            <img
              src={NF_RELIC_ABYSSAL_HORN_URL}
              alt=""
              className="w-14 h-14 object-contain game-canvas-pixel shrink-0 drop-shadow-[0_0_16px_rgba(224,142,68,0.55)]"
            />
            <div className="min-w-0">
              <div className="font-mono text-[10px] tracking-[0.22em] text-[#e6b872] uppercase mb-0.5">
                {isRtl ? 'تم اقتناء أثر نادر' : 'FORBIDDEN RELIC BOUND'}
              </div>
              <div className="font-display-auto text-base text-[#f8ead8] font-semibold">
                {snap.relicBanner.title}
              </div>
              <div className="text-[11px] text-[#e2c29c] mt-0.5">
                {snap.relicBanner.perk}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Final Judge Phase 3 narrative memory flash */}
      {snap.flashQuote && (
        <div
          style={getUiScaleTransformStyle(sOf('memoryPopup'), 'top center')}
          className="pointer-events-none fixed inset-x-0 top-24 flex justify-center px-6"
        >
          <p className="text-base sm:text-xl text-[#dcd2c4]/85 italic tracking-wide bg-[#080608]/70 px-5 py-2 border-y border-[#9a3a3a]/35">
            {snap.flashQuote}
          </p>
        </div>
      )}

      {/* Elevator error flash */}
      {snap.isElevatorMessage && (
        <div className="fixed inset-0 bg-[#050406]/88 flex items-center justify-center p-8 text-center">
          <p className="text-lg sm:text-2xl text-[#c85656] tracking-wide font-light">
            {snap.isElevatorMessage}
          </p>
        </div>
      )}

      {/* Stage banner & psychological transition flash */}
      {snap.bannerText && snap.phase === 'playing' && !snap.inUnderground && (
        <div
          className="pointer-events-none fixed inset-x-0 top-20 flex flex-col items-center text-center transition-opacity duration-500"
          style={{ opacity: snap.bannerAlpha }}
        >
          <span
            className="text-[10px] tracking-[0.34em] text-[#cf5d5d] uppercase mb-1"
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.9)' }}
          >
            {snap.bannerSub}
          </span>
          <h2
            className="text-2xl sm:text-3xl tracking-[0.14em] text-[#f2ece0] font-light"
            style={{ textShadow: '0 3px 16px rgba(0,0,0,0.95), 0 1px 3px rgba(0,0,0,0.95)' }}
          >
            {snap.bannerText}
          </h2>
          {snap.psychCaption && (
            <span
              className="text-[10px] tracking-[0.28em] text-[#d1cbc2] mt-2"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.98), 0 0 3px rgba(0,0,0,0.95)' }}
            >
              {snap.psychCaption}
            </span>
          )}
        </div>
      )}

      {/* Interact prompt */}
      {snap.promptHint && snap.phase === 'playing' && (
        <div className="pointer-events-none fixed bottom-24 inset-x-0 flex justify-center px-4">
          <div className="px-4 py-1.5 bg-[#0c0b0e]/88 border border-[#8c8480]/35 text-xs text-[#e0d8cc] flex items-center gap-2">
            <span className="font-mono text-[#c45656] border border-[#c45656]/50 px-1.5 py-0.5 text-[10px]">
              {snap.promptHint.key}
            </span>
            <span>{snap.promptHint.label}</span>
          </div>
        </div>
      )}

      {/* Toast feedback */}
      {snap.toastText && snap.phase === 'playing' && (
        <div
          style={posOf('toastBox', 'top center')}
          className="pointer-events-none fixed top-20 inset-x-0 flex justify-center px-4"
        >
          <div className="px-5 py-2 bg-[#0e0c10]/92 border border-[#9a3a3a]/45 text-xs sm:text-sm text-[#e4dcd0]">
            {snap.toastText}
          </div>
        </div>
      )}

      {/* Unified Ornate Gothic Dialogue Box (identical across Part I, Part II & Season 2) */}
      {(snap.phase === 'scene' || snap.phase === 'ending_room') && snap.activeScene && (
        <div
          data-testid="nf-dialogue-box"
          className="fixed inset-x-0 bottom-0 p-4 sm:p-8 flex justify-center bg-gradient-to-t from-[#040406] via-[#040406]/80 to-transparent pointer-events-none"
        >
          <UnifiedDialogueBox
            speaker={isRtl ? activeSpeakerMeta.ar : activeSpeakerMeta.en}
            speakerColor={activeSpeakerMeta.color}
            portraitSpeakerId={activeSpeakerId}
            text={visibleText}
            complete={snap.activeScene.complete}
            lang={settings.language}
            pageLabel={`${snap.activeScene.lineIndex + 1} / ${snap.activeScene.lines.length}`}
            scale={sOf('dialogueBox')}
            choices={
              snap.activeScene.awaitingChoice && activeLine?.choices && !snap.activeScene.selectedReply
                ? activeLine.choices.map((opt) => ({ id: opt.id, label: isRtl ? opt.ar : opt.en }))
                : undefined
            }
            onChoice={(id) => engineRef.current?.chooseDialogueOption(id)}
            onAdvance={() => engineRef.current?.advanceScene()}
            onSkip={snap.phase !== 'ending_room' ? () => engineRef.current?.skipScene() : undefined}
            testId="nf-unified-dialogue-box"
          />
        </div>
      )}

      {/* Realistic Magnetic Cassette Deck Audio Log Player */}
      {snap.phase === 'audiolog' && snap.activeAudioLog && (
        <AudioTapePlayer
          log={snap.activeAudioLog}
          lang={settings.language}
          muted={snap.muted}
          onClose={() => engineRef.current?.closeAudioLog()}
        />
      )}

      {/* Closing Fade to Black + THE END / NO FORGIVENESS */}
      {snap.phase === 'ending_black' && (
        <div className="fixed inset-0 bg-[#030304] flex items-center justify-center p-8 text-center">
          <p className="max-w-xl text-lg sm:text-2xl text-[#ded7cc] font-light leading-relaxed animate-subtle-in">
            {isRtl ? NF_POST_ENDING_GATE.closingQuoteAr : NF_POST_ENDING_GATE.closingQuoteEn}
          </p>
        </div>
      )}
      {snap.phase === 'ending_title' && (
        <div className="fixed inset-0 bg-[#020203] flex flex-col items-center justify-center p-8 text-center">
          <h1 className="text-3xl sm:text-5xl tracking-[0.28em] text-[#e6dfd4] font-light mb-3">
            {NF_POST_ENDING_GATE.closingEndEn}
          </h1>
          <p className="text-xs sm:text-sm tracking-[0.42em] text-[#a83a3a] mb-12">
            {NF_POST_ENDING_GATE.closingSubEn}
          </p>
          <button
            type="button"
            onClick={onExitToTitle}
            className="px-7 py-2.5 text-xs tracking-[0.22em] border border-[#dcd4c8]/35 text-[#dcd4c8] hover:bg-[#1a181e] cursor-pointer"
          >
            {isRtl ? 'القائمة الرئيسية' : 'MAIN MENU'}
          </button>
        </div>
      )}

      {/* Pause / Replay Stage Select Modal */}
      {snap.phase === 'paused' && !showSettings && (
        <div className="fixed inset-0 bg-[#050406]/82 flex items-center justify-center p-6">
          <div className="w-full max-w-md border border-[#726b6e]/40 bg-[#0c0b0e] p-6">
            <h2 className="text-sm tracking-[0.26em] text-[#dcd4c8] uppercase mb-5 text-center">
              {showStageSelect
                ? (isRtl ? 'اختيار المرحلة' : 'SELECT STAGE')
                : 'NO FORGIVENESS'}
            </h2>

            {showStageSelect ? (
              <div className="flex flex-col gap-2 max-h-72 overflow-y-auto mb-5">
                {NF_STAGES_LIST.map((st) => {
                  const unlocked = snap.unlockedStages.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => {
                        setShowStageSelect(false);
                        engineRef.current?.selectStage(st.id);
                      }}
                      className="px-4 py-2 text-xs text-start border border-[#3e3a40] bg-[#141218] hover:border-[#9a3a3a] text-[#e2dad0] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {st.index}. {isRtl ? st.titleAr : st.titleEn}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowStageSelect(false)}
                  className="mt-2 px-4 py-2 text-xs border border-[#5e585e] text-[#b4aca6] cursor-pointer"
                >
                  {isRtl ? 'رجوع' : 'BACK'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.resume()}
                  className="px-5 py-2.5 text-sm border border-[#dcd4c8] bg-[#dcd4c8] text-[#0c0b0e] cursor-pointer"
                >
                  {isRtl ? 'استئناف' : 'RESUME'}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.restartStage()}
                  className="px-5 py-2.5 text-sm border border-[#524c50] text-[#dcd4c8] hover:border-[#a83e3e] cursor-pointer"
                >
                  {isRtl ? 'إعادة المرحلة' : 'RESTART STAGE'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowStageSelect(true)}
                  className="px-5 py-2.5 text-sm border border-[#524c50] text-[#dcd4c8] hover:border-[#a83e3e] cursor-pointer"
                >
                  {isRtl ? 'المراحل المفتوحة' : 'STAGES'}
                </button>
                <button
                  type="button"
                  data-testid="nf-pause-settings-btn"
                  onClick={() => setShowSettings(true)}
                  className="px-5 py-2.5 text-sm border border-[#524c50] text-[#dcd4c8] hover:border-[#a83e3e] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#c9b99b]" />
                  <span>{isRtl ? 'الإعدادات وتخصيص الواجهة' : 'SETTINGS & UI SIZE'}</span>
                </button>
                <button
                  type="button"
                  data-testid="nf-pause-tapes-btn"
                  onClick={() => setShowTapeArchive(true)}
                  className="px-5 py-2.5 text-sm border border-[#524c50] text-[#dcd4c8] hover:border-[#a83e3e] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Headphones className="w-4 h-4 text-[#b44c4c]" />
                  <span>
                    {isRtl
                      ? `التسجيلات (${snap.collectedLogsCount}/${snap.totalLogsCount})`
                      : `RECORDINGS (${snap.collectedLogsCount}/${snap.totalLogsCount})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onExitToTitle}
                  className="px-5 py-2.5 text-sm border border-[#9a3a3a]/60 text-[#d8a2a2] hover:bg-[#241012] cursor-pointer"
                >
                  {isRtl ? 'القائمة الرئيسية' : 'MAIN MENU'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Settings & Interactive HUD Layout Editor inside Part II */}
      {showSettings && !showHudEditor && (
        <div className="fixed inset-0 z-[92]">
          <SettingsModal
            settings={settings}
            onChange={handleSettingsUpdate}
            onOpenHudEditor={() => setShowHudEditor(true)}
            onOpenTouchEditor={() => setShowHudEditor(true)}
            onClose={() => setShowSettings(false)}
            onReturnToMenu={onExitToTitle}
          />
        </div>
      )}
      {showHudEditor && (
        <HudLayoutEditor
          lang={settings.language}
          hudLayout={settings.hudLayout}
          touchLayout={settings.touchLayout}
          onChangeHudLayout={(nextHudLayout) =>
            handleSettingsUpdate({ ...settings, hudLayout: nextHudLayout })
          }
          onChangeTouchLayout={(nextLayout) =>
            handleSettingsUpdate({ ...settings, touchLayout: nextLayout })
          }
          onClose={() => setShowHudEditor(false)}
        />
      )}
      {showBag && (
        <div className="fixed inset-0 z-[91]">
          <BagModal
            hud={mobileHudStub}
            lang={settings.language}
            onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
            onMend={() => engineRef.current?.tryMend()}
            onClose={() => setShowBag(false)}
          />
        </div>
      )}

      {/* Game Over */}
      {snap.phase === 'gameover' && (
        <div className="fixed inset-0 bg-[#050406]/88 flex flex-col items-center justify-center p-6 text-center">
          <h2 className="text-3xl tracking-[0.22em] text-[#b44848] font-light mb-6">
            {isRtl ? 'سقطت الذاكرة' : 'MEMORY SHATTERED'}
          </h2>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onExitToTitle}
              className="px-6 py-2.5 text-sm border border-[#5a5458] text-[#c8c0b8] cursor-pointer"
            >
              {isRtl ? 'القائمة الرئيسية' : 'MAIN MENU'}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.restartStage()}
              className="px-6 py-2.5 text-sm border border-[#dcd4c8] bg-[#dcd4c8] text-[#0c0b0e] cursor-pointer"
            >
              {isRtl ? 'حاول مجددًا' : 'TRY AGAIN'}
            </button>
          </div>
        </div>
      )}

      {/* Tape Archive Drawer (listen & replay any discovered voice recording) */}
      {showTapeArchive && (
        <div
          data-testid="nf-tape-archive"
          className="fixed inset-0 z-[85] bg-[#040406]/86 flex items-center justify-center p-4 sm:p-6"
          onClick={() => setShowTapeArchive(false)}
        >
          <div
            className="w-full max-w-xl border border-[#8e3636]/50 bg-[#0b0a0d] p-5 sm:p-6 shadow-2xl max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#3a3338]/70">
              <div className="flex items-center gap-2.5">
                <Headphones className="w-4 h-4 text-[#c25454]" />
                <h2 className="text-sm sm:text-base tracking-[0.2em] text-[#ebe4d8] uppercase">
                  {isRtl ? 'أرشيف التسجيلات الصوتية' : 'AUDIO LOG ARCHIVE'}
                </h2>
              </div>
              <button
                type="button"
                aria-label={isRtl ? 'إغلاق' : 'Close'}
                onClick={() => setShowTapeArchive(false)}
                className="w-8 h-8 flex items-center justify-center border border-[#524c50] text-[#b4aca6] hover:text-[#f4eee4] hover:border-[#b44c4c] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 overflow-y-auto pr-1">
              {NF_AUDIO_LOGS.map((log) => {
                const unlocked = snap.collectedAudioLogIds.includes(log.id);
                const stageMeta = NF_STAGES_LIST.find((s) => s.id === log.stageId);
                const sp = NF_SPEAKER_NAMES[log.speaker];
                return (
                  <button
                    key={log.id}
                    type="button"
                    data-testid={`nf-archive-item-${log.id}`}
                    disabled={!unlocked}
                    onClick={() => {
                      setShowTapeArchive(false);
                      engineRef.current?.openAudioLogById(log.id);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 border text-start transition-colors ${
                      unlocked
                        ? 'border-[#5a4a4e] bg-[#141013] hover:border-[#b44c4c] hover:bg-[#1e1215] cursor-pointer'
                        : 'border-[#2c292e] bg-[#0d0c0f]/70 opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs sm:text-sm text-[#e6dfd2] truncate">
                        {unlocked ? (
                          <Play className="w-3.5 h-3.5 text-[#c25454] shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#706a6c] shrink-0" />
                        )}
                        <span className="truncate">
                          {isRtl ? log.titleAr : log.titleEn}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#98908c] mt-0.5 truncate">
                        {unlocked
                          ? isRtl
                            ? sp.ar
                            : sp.en
                          : stageMeta
                          ? isRtl
                            ? `مغلق · ${stageMeta.titleAr}`
                            : `Locked · ${stageMeta.titleEn}`
                          : isRtl
                          ? 'مغلق'
                          : 'Locked'}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[#8c8480] shrink-0">
                      {unlocked ? log.durationLabel : '--:--'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Keyboard / PlayStation / Xbox control bar */}
      {snap.phase === 'playing' && !snap.boss && (() => {
        const g = getInputGlyphs(snap.inputDevice);
        return (
          <div className="pointer-events-none fixed bottom-3 inset-x-0 text-center text-[11px] text-[#c8c0b4]/70 tracking-wide px-4 hidden sm:block">
            {isRtl
              ? `${g.move} حركة · ${g.jump} قفز · ${g.attack} هجوم · ${g.parry} صدّ · ${g.dash} اندفاع · [I] حقيبة · [1-5] أسلحة · [R] رنين · [G] نجمة خماسية · [F] شفاء · ${g.interact} تفاعل`
              : `${g.move} Move · ${g.jump} Jump · ${g.attack} Attack · ${g.parry} Parry · ${g.dash} Dash · [I] Bag · [1-5] Weapons · [R] Resonance · [G] Pentagram · [F] Mend · ${g.interact} Interact`}
          </div>
        );
      })()}

      {/* Seamless Mobile Controls reuse with user's custom touchLayout */}
      {snap.phase === 'playing' && !showSettings && !showHudEditor && !showBag && !showTapeArchive && (
        <MobileControls
          hud={mobileHudStub}
          lang={settings.language}
          setting={settings.showTouchControls ?? 'auto'}
          layout={settings.touchLayout}
          onMove={(dir) => {
            engineRef.current?.setVirtualMove('left', dir === -1);
            engineRef.current?.setVirtualMove('right', dir === 1);
          }}
          onAction={(action) => {
            if (action === 'mend') {
              engineRef.current?.tryMend();
              return;
            }
            if (action === 'resonance') {
              engineRef.current?.trySoulResonance();
              return;
            }
            if (action === 'infernal') {
              engineRef.current?.tryInfernalStrike();
              return;
            }
            engineRef.current?.triggerVirtualAction(action);
          }}
          onReleaseJump={() => engineRef.current?.releaseVirtualJump()}
        />
      )}
    </div>
  );
};
