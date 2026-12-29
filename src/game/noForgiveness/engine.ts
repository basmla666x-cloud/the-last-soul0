import { AudioSystem } from '../audio';
import {
  PLAYER_PHYSICS,
  clampDt,
  rectsOverlap,
  resolveAxisCollisions,
  type SolidSurface,
} from '../physics';
import {
  ensureNoForgivenessAssetsLoaded,
  getSpritePack,
  onSpritePackReady,
  type ExtractedFrame,
  type SpriteSheetPack,
} from '../spriteImages';
import { getSoulDropCount } from '../enemyData';
import { drawSoulOrb } from '../sprites';
import { SharedGamepadPoller } from '../systems/gamepad';
import { classifyGamepadId, getInputGlyphs, type InputDeviceKind } from '../systems/inputGlyphs';
import { getSoulEnergyDropCount, SOUL_ENERGY_PER_ORB } from '../systems/soulEnergy';
import type { GameSettings } from '../types';
import {
  loadNfSave,
  markNfStageUnlocked,
  saveNfSave,
} from './secretCode';
import {
  ABYSSAL_HORN_RELIC,
  UNDERGROUND_ZONES,
  createRitualEventState,
  getLuciferAttackHitbox,
  getLuciferHurtbox,
  stepRitualEvent,
  type RitualEventState,
} from './ritual';
import { NF_STAGES } from './stages';
import {
  NF_AUDIO_LOGS,
  NF_POST_ENDING_GATE,
  NF_SCENES,
  PSYCH_PROFILES,
} from './story';
import type {
  AudioLogDef,
  ChoiceTone,
  NfActiveScene,
  NfBossDef,
  NfCharacterId,
  NfEnemyKind,
  NfPhaseMode,
  NfSnapshot,
  NfStageDef,
  NoForgivenessSave,
  SecretStageId,
} from './types';

interface NfEnemyRuntime {
  id: string;
  kind: NfEnemyKind;
  x: number;
  y: number;
  baseY: number;
  w: number;
  h: number;
  vx: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  patrolMinX: number;
  patrolMaxX: number;
  hitFlash: number;
  staggerTimer: number;
  dead: boolean;
  deathTimer: number;
  vanishAlpha: number;
  attackTimer: number;
  windupTimer: number;
  lungeTimer: number;
  channelTimer: number;
  frozen: boolean;
}

interface NfPentagramHazard {
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  erupted: boolean;
  eruptTimer: number;
  fromPlayer: boolean;
  damage: number;
  hitSet: Set<string>;
}

interface NfSoulOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isRedEnergy: boolean;
  amount: number;
  life: number;
}

interface NfDestructibleRuntime {
  id: string;
  x: number;
  y: number;
  kind: 'reliquary' | 'urn' | 'crate';
  soulDrop: number;
  redEnergyDrop: number;
  broken: boolean;
}

interface NfChestRuntime {
  id: string;
  x: number;
  y: number;
  thermal: boolean;
  souls: number;
  redEnergy: number;
  opened: boolean;
  openAnim: number;
}

type NfWeaponId = 'ashen_blade' | 'mirror_shard' | 'bell_hammer' | 'lantern_scythe' | 'lucifer_staff';

const NF_WEAPONS_ORDER: NfWeaponId[] = [
  'ashen_blade',
  'mirror_shard',
  'bell_hammer',
  'lantern_scythe',
  'lucifer_staff',
];

const NF_INFERNAL_SOUL_COST = 15;
const NF_INFERNAL_ENERGY_COST_PCT = 70;
const NF_MEND_SOUL_COST = 5;

function nfEnemyClass(kind: NfEnemyKind): 'flesh' | 'armor' | 'spectral' | 'bone' | 'demonic' {
  switch (kind) {
    case 'prisoner':
    case 'furnace':
      return 'armor';
    case 'left_behind':
    case 'drowned':
    case 'remembered':
    case 'winged_horror':
      return 'spectral';
    case 'bone_crawler':
    case 'classmate':
      return 'bone';
    case 'lucifer_acolyte':
      return 'demonic';
    default:
      return 'flesh';
  }
}

interface NfBossRuntime {
  def: NfBossDef;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  hp: number;
  phase: number;
  facing: 1 | -1;
  active: boolean;
  dead: boolean;
  hitFlash: number;
  attackTimer: number;
  windupTimer: number;
  isAttacking: boolean;
  flashQuoteTimer: number;
}

interface NfProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  fromPlayer: boolean;
  life: number;
  color: string;
}

interface MirrorEchoPoint {
  x: number;
  y: number;
  facing: 1 | -1;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
}

interface BloodDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

interface BloodDecal {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

const VIRTUAL_W = 1280;
const VIRTUAL_H = 720;

const JUDGE_FLASH_QUOTES_EN = [
  '"I was tired."',
  '"You stopped listening."',
  '"10:15 — Missed Call."',
  '"Intention does not fix what broke."',
];

const JUDGE_FLASH_QUOTES_AR = [
  '"كنتُ مرهقًا."',
  '"لم تعد تصغي إليّ."',
  '"١٠:١٥ — مكالمة فائتة."',
  '"النيّة وحدها لا تُصلح ما انكسر."',
];

export class NoForgivenessEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private settings: GameSettings;
  private audio: AudioSystem;
  private sprites: SpriteSheetPack;
  private unsubSprites: () => void;
  private onSnapshot: (snap: NfSnapshot) => void;

  private save: NoForgivenessSave;
  private stage: NfStageDef;
  private phase: NfPhaseMode = 'opening_black';

  // Loop
  private rafId: number | null = null;
  private lastTs = 0;
  private time = 0;
  private hudTimer = 0;

  // Player state
  private px = 160;
  private py = 476;
  private pw = 24;
  private ph = 44;
  private pvx = 0;
  private pvy = 0;
  private onGround = false;
  private onWall: -1 | 0 | 1 = 0;
  private facing: 1 | -1 = 1;
  private hp = 100;
  private maxHp = 100;
  private ghostHp = 100;
  private soul = 30;
  private maxSoul = 100;
  private soulsCollected = 18;
  private activeWeaponId: NfWeaponId = 'ashen_blade';
  private soulResonanceTimer = 0;
  private readonly soulResonanceDuration = 8.0;
  private comboStep = 0;
  private comboChainResetTimer = 0;
  private comboCount = 0;
  private comboDecayTimer = 0;
  private jumpsUsed = 0;
  private invulnTimer = 0;
  private attackTimer = 0;
  private attackHitSet = new Set<string>();
  private ritualState: RitualEventState = createRitualEventState();
  private damageNumbers: Array<{ x: number; y: number; vy: number; text: string; color: string; life: number; maxLife: number; crit: boolean }> = [];
  private relicBannerTimer = 0;
  private surfaceReturnX = 520;
  private undergroundDoorAnim = 0;
  private pendingAttackCultistFlag = false;
  private dashTimer = 0;
  private dashCooldown = 0;
  private climbing = false;
  private stepTimer = 0;
  private lockInputTimer = 0;

  // Delayed mirror trail (Hospital Stage 1)
  private mirrorTrail: MirrorEchoPoint[] = [];

  // Camera
  private camX = 0;
  private camZoom = 1.0;
  private shakeTimer = 0;
  private shakeAmp = 0;

  // Entities & world flags
  private enemies: NfEnemyRuntime[] = [];
  private boss: NfBossRuntime | null = null;
  private projectiles: NfProjectile[] = [];
  private pentagrams: NfPentagramHazard[] = [];
  private orbs: NfSoulOrb[] = [];
  private destructibles: NfDestructibleRuntime[] = [];
  private chests: NfChestRuntime[] = [];
  private openGates = new Set<string>();
  private activatedInteract = new Set<string>();
  private crumbledPlatforms = new Set<number>();
  private schoolPuzzleProgress = 0;
  private vanishedFigures = new Set<string>();
  private pendingPostSceneId: string | null = null;
  private bossGateLocked = false;

  // Scene & narrative overlays
  private activeScene: NfActiveScene | null = null;
  private activeAudioLog: AudioLogDef | null = null;
  private openingTimer = 0;
  private openingBeepCount = 0;
  private psychCaption: string | null = null;
  private psychCaptionTimer = 0;
  private bannerTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private glitchIntensity = 0;
  private flashQuote: string | null = null;
  private flashQuoteTimer = 0;
  private elevatorTimer = 0;
  private elevatorMsg: string | null = null;
  private endingTimer = 0;
  private endingBreathTimer = 0;
  private endingStep = 0;
  private puzzleHint: string | null = null;
  private puzzleHintTimer = 0;

  // Atmospheric weather & brutal gore FX
  private rainDrops: RainDrop[] = [];
  private bloodDrops: BloodDrop[] = [];
  private bloodDecals: BloodDecal[] = [];
  private hitstopTimer = 0;
  private damageVignette = 0;

  // Input state
  private keys = new Set<string>();
  private virtualLeft = false;
  private virtualRight = false;
  private jumpQueued = false;
  private controllerConnected = false;
  private inputDevice: InputDeviceKind = 'keyboard';
  private gamepadPoller = new SharedGamepadPoller();
  private padMoveDir: -1 | 0 | 1 = 0;
  private padUpHeld = false;
  private padDownHeld = false;
  private parryTimer = 0;
  private parryCooldown = 0;
  private counterReadyTimer = 0;
  private parryRingTimer = 0;
  private slowMoTimer = 0;
  private counterText: { text: string; x: number; y: number; life: number; color: string } | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    settings: GameSettings,
    initialStageId: SecretStageId | undefined,
    onSnapshot: (snap: NfSnapshot) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas2D context unavailable');
    this.ctx = ctx;
    this.settings = settings;
    this.audio = new AudioSystem(settings);
    this.audio.unlock();
    this.sprites = getSpritePack();
    void ensureNoForgivenessAssetsLoaded();
    this.unsubSprites = onSpritePackReady((pack) => {
      this.sprites = pack;
    });
    this.onSnapshot = onSnapshot;
    this.save = loadNfSave();

    const targetStage = initialStageId && NF_STAGES[initialStageId]
      ? initialStageId
      : this.save.currentStageId || 'nf_awakening';
    this.stage = NF_STAGES[targetStage];

    for (let i = 0; i < 95; i++) {
      this.rainDrops.push({
        x: Math.random() * VIRTUAL_W,
        y: Math.random() * VIRTUAL_H,
        len: 14 + Math.random() * 22,
        speed: 480 + Math.random() * 340,
      });
    }

    this.bindEvents();
    void ensureNoForgivenessAssetsLoaded();
    this.loadStage(targetStage, targetStage === 'nf_awakening' && !this.save.seenScenes.includes('s1_mara_intro'));
    this.resizeCanvas();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  public applySettings(next: GameSettings): void {
    this.settings = next;
    this.audio.applySettings(next);
    this.emitSnapshot();
  }

  public toggleMute(): void {
    this.settings = { ...this.settings, muted: !this.settings.muted };
    this.audio.applySettings(this.settings);
    this.emitSnapshot();
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emitSnapshot();
    }
  }

  public skipOpening(): void {
    if (this.phase !== 'opening_black') return;
    this.phase = 'playing';
    this.audio.setTheme(this.stage.musicTheme);
    this.psychCaptionTimer = 3.2;
    this.bannerTimer = 3.8;
    this.emitSnapshot();
  }

  public restartStage(): void {
    this.loadStage(this.stage.id, false);
  }

  public selectStage(stageId: SecretStageId): void {
    if (!NF_STAGES[stageId]) return;
    this.loadStage(stageId, false);
  }

  public setVirtualMove(dir: 'left' | 'right', down: boolean): void {
    if (dir === 'left') this.virtualLeft = down;
    else this.virtualRight = down;
  }

  public triggerVirtualAction(action: 'jump' | 'dash' | 'attack' | 'heavy' | 'interact' | 'pulse'): void {
    this.audio.unlock();
    if (this.phase === 'scene') {
      this.advanceScene();
      return;
    }
    if (this.phase === 'audiolog') {
      this.closeAudioLog();
      return;
    }
    if (action === 'jump') this.jumpQueued = true;
    else if (action === 'attack') this.tryAttack();
    else if (action === 'heavy') this.tryParry();
    else if (action === 'dash') this.tryDash();
    else if (action === 'interact') this.tryInteract();
  }

  public releaseVirtualJump(): void {
    if (this.pvy < -180) this.pvy *= 0.52;
  }

  public advanceScene(): void {
    if (!this.activeScene) return;
    const sc = this.activeScene;
    const line = sc.lines[sc.lineIndex];
    if (!line) {
      this.finishScene();
      return;
    }
    // If waiting for player choice selection, ignore plain advance
    if (sc.awaitingChoice && !sc.selectedReply) return;

    const fullText = sc.selectedReply
      ? (this.settings.language === 'ar' ? sc.selectedReply.ar : sc.selectedReply.en)
      : (this.settings.language === 'ar' ? line.ar : line.en);

    if (!sc.complete) {
      sc.charIndex = fullText.length;
      sc.complete = true;
      this.emitSnapshot();
      return;
    }

    // Check if this line presents branching choices
    if (!sc.selectedReply && line.choices && line.choices.length > 0 && !sc.awaitingChoice) {
      sc.awaitingChoice = true;
      this.emitSnapshot();
      return;
    }

    // Advance to next line
    sc.selectedReply = null;
    sc.awaitingChoice = false;
    sc.lineIndex += 1;
    if (sc.lineIndex >= sc.lines.length) {
      this.finishScene();
      return;
    }
    sc.charIndex = 0;
    sc.complete = false;
    this.onEnterLine(sc.lines[sc.lineIndex]);
    this.emitSnapshot();
  }

  public chooseDialogueOption(choiceId: string): void {
    if (!this.activeScene) return;
    const sc = this.activeScene;
    const line = sc.lines[sc.lineIndex];
    if (!line?.choices) return;
    const opt = line.choices.find((c) => c.id === choiceId);
    if (!opt) return;

    this.audio.playMenuClick(true);
    this.save.choiceHistory[opt.id] = opt.tone as ChoiceTone;
    saveNfSave(this.save);
    sc.selectedReply = {
      speaker: opt.replySpeaker,
      en: opt.replyEn,
      ar: opt.replyAr,
    };
    sc.awaitingChoice = false;
    sc.charIndex = 0;
    sc.complete = false;
    this.emitSnapshot();
  }

  public skipScene(): void {
    if (!this.activeScene) return;
    this.finishScene();
  }

  public closeAudioLog(): void {
    if (this.phase === 'audiolog') {
      this.activeAudioLog = null;
      this.phase = 'playing';
      this.audio.duckMusic(false);
      this.audio.setTheme(this.stage.musicTheme);
      this.emitSnapshot();
    }
  }

  public openAudioLogById(logId: string): void {
    const found = NF_AUDIO_LOGS.find((l) => l.id === logId);
    if (!found) return;
    if (!this.save.collectedAudioLogs.includes(found.id)) return;
    this.activeAudioLog = found;
    this.phase = 'audiolog';
    this.audio.duckMusic(true, 0.25);
    this.audio.playGhostCue(true);
    this.emitSnapshot();
  }

  public selectWeapon(id: NfWeaponId): void {
    this.activeWeaponId = id;
    this.audio.playSwing(false, id);
    this.emitSnapshot();
  }

  public tryMend(): void {
    if (this.phase !== 'playing') return;
    if (this.soulsCollected < NF_MEND_SOUL_COST || this.hp >= this.maxHp) return;
    this.soulsCollected -= NF_MEND_SOUL_COST;
    this.hp = Math.min(this.maxHp, this.hp + 34);
    this.ghostHp = Math.max(this.ghostHp, this.hp);
    this.audio.playSoulOrbPickup(false);
    this.showToast(this.settings.language === 'ar' ? '+٣٤ صحة' : '+34 Vitality', 1.6);
    this.emitSnapshot();
  }

  public trySoulResonance(): void {
    if (this.phase !== 'playing' || this.lockInputTimer > 0) return;
    if (this.soul < this.maxSoul || this.soulResonanceTimer > 0) {
      this.showToast(
        this.settings.language === 'ar'
          ? 'تحتاج طاقة روح كاملة (١٠٠٪)'
          : 'Requires 100% Soul Energy',
        1.6
      );
      return;
    }
    this.soul = 0;
    this.soulResonanceTimer = this.soulResonanceDuration;
    this.parryRingTimer = 0.42;
    this.addShake(0.32, 9);
    this.audio.playInfernalCharge();
    this.showToast(
      this.settings.language === 'ar' ? 'رنين الروح!' : 'SOUL RESONANCE!',
      1.8
    );
    this.emitSnapshot();
  }

  public tryInfernalStrike(): void {
    if (this.phase !== 'playing' || this.lockInputTimer > 0) return;
    if (this.soul < this.maxSoul) {
      this.showToast(
        this.settings.language === 'ar'
          ? 'تحتاج ١٠٠٪ طاقة روح للنجمة الخماسية'
          : 'Pentagram Strike requires 100% Soul Energy',
        1.8
      );
      return;
    }
    const hasHorn = Boolean(this.save.worldFlags?.hasAbyssalHorn);
    const staffSoulCost = hasHorn ? ABYSSAL_HORN_RELIC.staffSoulCost : NF_INFERNAL_SOUL_COST;
    if (this.soulsCollected < staffSoulCost) {
      this.showToast(
        this.settings.language === 'ar'
          ? `تحتاج ${staffSoulCost} روحًا`
          : `Requires ${staffSoulCost} collected souls`,
        1.8
      );
      return;
    }
    this.activeWeaponId = 'lucifer_staff';
    this.soulsCollected -= staffSoulCost;
    this.soul = Math.max(0, this.soul - Math.round((this.maxSoul * NF_INFERNAL_ENERGY_COST_PCT) / 100));
    this.attackTimer = 0.42;
    this.invulnTimer = Math.max(this.invulnTimer, 0.35);
    const targetX = this.px + this.pw / 2 + this.facing * 125;
    this.pentagrams.push({
      x: Math.max(40, Math.min(this.stage.width - 40, targetX)),
      y: this.stage.groundY,
      radius: Math.round(138 * (hasHorn ? ABYSSAL_HORN_RELIC.pentagramRadiusBonus : 1)),
      timer: 0.45,
      maxTimer: 0.45,
      erupted: false,
      eruptTimer: 0.6,
      fromPlayer: true,
      damage: 88,
      hitSet: new Set(),
    });
    this.audio.playInfernalCharge();
    this.addShake(0.28, 7);
    this.showToast(
      this.settings.language === 'ar' ? 'ضربة النجمة الخماسية!' : 'PENTAGRAM STRIKE!',
      1.8
    );
    this.emitSnapshot();
  }

  public loadStage(stageId: SecretStageId, playOpeningBlack = false): void {
    const def = NF_STAGES[stageId];
    this.stage = def;
    this.save = markNfStageUnlocked(stageId, def.psychStage);

    this.px = def.spawnX;
    this.py = def.spawnY;
    this.pvx = 0;
    this.pvy = 0;
    this.onGround = false;
    this.facing = 1;
    this.hp = this.maxHp;
    this.ghostHp = this.maxHp;
    this.invulnTimer = 0.6;
    this.attackTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.lockInputTimer = 0;
    this.climbing = false;
    this.mirrorTrail = [];
    this.projectiles = [];
    this.pentagrams = [];
    this.orbs = [];
    this.damageNumbers = [];
    this.undergroundDoorAnim = 0;
    const ug = UNDERGROUND_ZONES[stageId];
    this.ritualState = createRitualEventState(
      ug?.hasRitual ? 740 : 760,
      ug?.groundY ?? def.groundY,
      Boolean(this.save.worldFlags?.luciferDefeated),
      Boolean(this.save.worldFlags?.hasAbyssalHorn)
    );
    // Support direct ?nf_ritual=1 verification entry straight inside the hidden sanctum
    if (
      stageId === 'nf_no_forgiveness' &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('nf_ritual') === '1'
    ) {
      this.surfaceReturnX = ug?.entranceX ?? 520;
      this.ritualState.inUnderground = true;
      this.ritualState.doorOpenRatio = 1;
      this.px = 520;
      this.py = (ug?.groundY ?? def.groundY) - this.ph;
    }
    this.destructibles = (def.destructibles ?? []).map((d) => ({ ...d, broken: false }));
    this.chests = (def.chests ?? []).map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      thermal: Boolean(c.thermal),
      souls: c.souls,
      redEnergy: c.redEnergy,
      opened: false,
      openAnim: 0,
    }));
    this.openGates.clear();
    this.activatedInteract.clear();
    this.crumbledPlatforms.clear();
    this.schoolPuzzleProgress = 0;
    this.vanishedFigures.clear();
    this.bossGateLocked = false;
    this.pendingPostSceneId = null;
    this.elevatorTimer = 0;
    this.elevatorMsg = null;
    this.activeAudioLog = null;
    this.activeScene = null;
    this.flashQuote = null;
    this.flashQuoteTimer = 0;
    this.puzzleHint = null;
    this.puzzleHintTimer = 0;
    this.bloodDrops = [];
    this.bloodDecals = [];
    this.hitstopTimer = 0;
    this.damageVignette = 0;

    // Spawn brutal Season 2 + demonic & warped enemies
    this.enemies = def.enemies.map((sp) => {
      const isHeavy = sp.kind === 'prisoner' || sp.kind === 'furnace';
      const isAcolyte = sp.kind === 'lucifer_acolyte';
      const isWinged = sp.kind === 'winged_horror';
      const isCrawler = sp.kind === 'bone_crawler';
      const hp = isHeavy ? 118 : isAcolyte ? 96 : isWinged ? 56 : isCrawler ? 54 : 66;
      return {
        id: sp.id,
        kind: sp.kind,
        x: sp.x,
        y: sp.y,
        baseY: sp.y,
        w: isHeavy ? 48 : isAcolyte ? 42 : isWinged ? 44 : isCrawler ? 42 : 40,
        h: isHeavy ? 68 : isAcolyte ? 74 : isWinged ? 50 : isCrawler ? 46 : sp.kind === 'classmate' ? 44 : 62,
        vx: isAcolyte ? 52 : isWinged ? 98 : isCrawler ? 118 : sp.kind === 'hollow_patient' ? 48 : sp.kind === 'classmate' ? 140 : 76,
        hp,
        maxHp: hp,
        facing: -1,
        patrolMinX: sp.patrolMinX,
        patrolMaxX: sp.patrolMaxX,
        hitFlash: 0,
        staggerTimer: 0,
        dead: false,
        deathTimer: 0,
        vanishAlpha: 1,
        attackTimer: 1.1 + Math.random() * 0.7,
        windupTimer: 0,
        lungeTimer: 0,
        channelTimer: 0,
        frozen: false,
      };
    });

    // Spawn boss if stage has one
    if (def.boss) {
      this.boss = {
        def: def.boss,
        x: def.boss.spawnX,
        y: def.boss.spawnY,
        w: def.boss.id === 'the_final_judge' ? 68 : 74,
        h: def.boss.id === 'the_final_judge' ? 132 : 112,
        vx: 0,
        hp: def.boss.maxHp,
        phase: 1,
        facing: -1,
        active: false,
        dead: false,
        hitFlash: 0,
        attackTimer: 1.6,
        windupTimer: 0,
        isAttacking: false,
        flashQuoteTimer: 0,
      };
    } else {
      this.boss = null;
    }

    // Center camera immediately on spawn
    const initWorldW = ug && this.ritualState.inUnderground ? ug.width : def.width;
    this.camX = Math.max(0, Math.min(initWorldW - VIRTUAL_W, this.px - VIRTUAL_W * 0.35));

    const psych = PSYCH_PROFILES[def.psychStage];
    const skipOpening = playOpeningBlack && !this.ritualState.inUnderground;
    this.psychCaption = this.settings.language === 'ar' ? psych.captionAr : psych.captionEn;
    this.psychCaptionTimer = skipOpening || this.ritualState.inUnderground ? 0 : 3.2;
    this.bannerTimer = skipOpening || this.ritualState.inUnderground ? 0 : 3.8;

    if (skipOpening) {
      this.phase = 'opening_black';
      this.openingTimer = 0;
      this.openingBeepCount = 0;
      this.audio.silenceAllAudio();
    } else {
      this.phase = 'playing';
      this.audio.setTheme(def.musicTheme);
      this.audio.setAmbient(
        def.weather === 'rain' || def.weather === 'redRain' ? 'rain' : def.weather === 'fog' ? 'wind' : 'none'
      );
    }
    this.emitSnapshot();
  }

  private startScene(sceneId: string): void {
    const def = NF_SCENES[sceneId];
    if (!def) return;
    this.pvx = 0;
    this.activeScene = {
      sceneId,
      titleEn: def.titleEn,
      titleAr: def.titleAr,
      lines: def.lines,
      lineIndex: 0,
      charIndex: 0,
      complete: false,
      awaitingChoice: false,
      selectedReply: null,
    };
    this.phase = def.isEndingConfession ? 'ending_room' : 'scene';
    this.audio.duckMusic(true, 0.34);
    this.onEnterLine(def.lines[0]);
    this.emitSnapshot();
  }

  private onEnterLine(line: NfActiveScene['lines'][number]): void {
    if (line.silence) {
      this.audio.setTheme('silence');
    } else if (this.phase === 'scene' && this.stage.musicTheme !== 'silence') {
      this.audio.setTheme(this.stage.musicTheme);
    }
    if (line.lossOfControl === 'wallHit') {
      this.glitchIntensity = 0.65;
      this.addShake(0.38, 11);
      this.audio.playBossHeavySlam(false);
    } else if (line.lossOfControl === 'shudder') {
      this.glitchIntensity = 0.45;
      this.addShake(0.24, 6);
      this.audio.playGlitchBurst(0.18);
    } else if (line.lossOfControl === 'refuseMove') {
      this.lockInputTimer = 0.9;
      this.glitchIntensity = 0.55;
      this.audio.playGlitchBurst(0.24);
    }
  }

  private finishScene(): void {
    if (!this.activeScene) return;
    const endedId = this.activeScene.sceneId;
    if (!this.save.seenScenes.includes(endedId)) {
      this.save.seenScenes.push(endedId);
      saveNfSave(this.save);
    }
    this.activeScene = null;

    if (endedId === 'nf_ending_confession') {
      this.phase = 'ending_black';
      this.endingTimer = 0;
      this.endingStep = 0;
      this.audio.duckMusic(false);
      this.audio.silenceAllAudio();
      this.emitSnapshot();
      return;
    }

    this.phase = 'playing';
    this.audio.duckMusic(false);
    if (this.stage.musicTheme !== 'silence') {
      this.audio.setTheme(this.stage.musicTheme);
    }
    if (endedId === 's3_keeper_pre' && this.boss && !this.boss.dead) {
      this.audio.setTheme('nf_boss_keeper');
    } else if (endedId === 's8_judge_pre' && this.boss && !this.boss.dead) {
      this.audio.setTheme('nf_boss_judge');
    }
    this.emitSnapshot();
  }

  private showToast(msg: string, dur = 2.6): void {
    this.toastText = msg;
    this.toastTimer = dur;
    this.emitSnapshot();
  }

  private addShake(dur: number, amp = 7): void {
    if (!this.settings.screenShake) return;
    this.shakeTimer = Math.max(this.shakeTimer, dur);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  private tryAttack(): void {
    if (this.phase !== 'playing' || this.attackTimer > 0 || this.lockInputTimer > 0) return;
    this.comboStep = this.comboChainResetTimer > 0 ? (this.comboStep + 1) % 3 : 0;
    this.comboChainResetTimer = 0.72;
    this.attackTimer = this.counterReadyTimer > 0 ? 0.22 : this.activeWeaponId === 'bell_hammer' ? 0.34 : 0.26;
    this.attackHitSet.clear();
    this.audio.playSwing(this.counterReadyTimer > 0 || this.comboStep === 2, this.activeWeaponId);
  }

  private tryParry(): void {
    if (this.phase !== 'playing' || this.parryCooldown > 0 || this.lockInputTimer > 0) return;
    this.parryTimer = 0.22;
    this.parryCooldown = 0.48;
    this.audio.playSwing(false, 'mirror_shard');
    this.emitSnapshot();
  }

  private tryDash(): void {
    if (this.phase !== 'playing' || this.dashCooldown > 0 || this.lockInputTimer > 0) return;
    this.dashTimer = 0.19;
    this.dashCooldown = 0.68;
    this.invulnTimer = Math.max(this.invulnTimer, 0.24);
    this.pvx = this.facing * 520;
    this.pvy = 0;
    this.audio.playDash();
  }

  private triggerCounterSuccess(kind: 'parry' | 'dodge'): void {
    this.counterReadyTimer = 2.6;
    this.attackTimer = 0;
    this.parryRingTimer = 0.42;
    this.slowMoTimer = 0.34;
    this.hitstopTimer = kind === 'parry' ? 0.105 : 0.095;
    this.hp = Math.min(this.maxHp, this.hp + 8);
    this.invulnTimer = Math.max(this.invulnTimer, 0.48);
    this.addShake(kind === 'parry' ? 0.28 : 0.22, kind === 'parry' ? 10 : 8);
    if (kind === 'parry') this.audio.playParryDeflect();
    else this.audio.playHit(true, 'bell_hammer');
    const isAr = this.settings.language === 'ar';
    this.counterText = {
      text: kind === 'parry' ? (isAr ? 'صدّ!' : 'PARRY!') : (isAr ? 'تفادٍ مثالي!' : 'PERFECT DODGE!'),
      x: this.px + this.pw / 2,
      y: this.py - 18,
      life: 0.9,
      color: kind === 'parry' ? '#f5d47a' : '#7ad6f5',
    };
    this.emitSnapshot();
  }

  private findNearbyInteract(): { type: 'interact' | 'log'; item: unknown } | null {
    const cx = this.px + this.pw / 2;
    const cy = this.py + this.ph / 2;
    const ug = UNDERGROUND_ZONES[this.stage.id];
    if (!this.ritualState.inUnderground) {
      for (const log of this.stage.audioLogs) {
        if (this.save.collectedAudioLogs.includes(log.id)) continue;
        if (Math.hypot(cx - log.x, cy - log.y) < 62) {
          return { type: 'log', item: log };
        }
      }
      for (const it of this.stage.interactables) {
        if (it.kind === 'door' && !it.isStageExit) continue;
        const ix = it.x + it.w / 2;
        const iy = it.y + it.h / 2;
        if (Math.hypot(cx - ix, cy - iy) < 68) {
          return { type: 'interact', item: it };
        }
      }
    }
    if (ug && !this.ritualState.inUnderground) {
      if (Math.hypot(cx - ug.entranceX, cy - (ug.entranceY - 40)) < 76) {
        return {
          type: 'interact',
          item: {
            id: '__underground_enter__',
            kind: 'door',
            x: ug.entranceX - 24,
            y: ug.entranceY - 82,
            w: 48,
            h: 82,
            labelEn: ug.labelEn,
            labelAr: ug.labelAr,
          },
        };
      }
    } else if (ug && this.ritualState.inUnderground && !this.ritualState.lucifer.active) {
      if (Math.hypot(cx - ug.exitX, cy - (ug.groundY - 40)) < 76) {
        return {
          type: 'interact',
          item: {
            id: '__underground_exit__',
            kind: 'door',
            x: ug.exitX - 24,
            y: ug.groundY - 82,
            w: 48,
            h: 82,
            labelEn: 'Ascend to Cathedral',
            labelAr: 'الصعود إلى الدير',
          },
        };
      }
    }
    return null;
  }

  private tryInteract(): void {
    if (this.phase !== 'playing') return;
    const near = this.findNearbyInteract();
    if (!near) return;

    if (near.type === 'log') {
      const log = near.item as AudioLogDef;
      if (!this.save.collectedAudioLogs.includes(log.id)) {
        this.save.collectedAudioLogs.push(log.id);
        saveNfSave(this.save);
      }
      this.activeAudioLog = log;
      this.phase = 'audiolog';
      this.audio.playGhostCue(true);
      this.emitSnapshot();
      return;
    }

    const it = near.item as NfStageDef['interactables'][number];
    if (it.id === '__underground_enter__') {
      const ug = UNDERGROUND_ZONES[this.stage.id];
      if (ug) {
        this.surfaceReturnX = this.px;
        this.ritualState.inUnderground = true;
        this.undergroundDoorAnim = 0;
        this.px = ug.exitX + 64;
        this.py = ug.groundY - this.ph;
        this.camX = Math.max(0, this.px - VIRTUAL_W * 0.3);
        this.audio.playStoneDoor();
        this.addShake(0.28, 6);
        this.showToast(this.settings.language === 'ar' ? ug.labelAr : ug.labelEn, 2.6);
        this.emitSnapshot();
      }
      return;
    }
    if (it.id === '__underground_exit__') {
      this.ritualState.inUnderground = false;
      this.px = this.surfaceReturnX;
      this.py = this.stage.groundY - this.ph;
      this.camX = Math.max(0, Math.min(this.stage.width - VIRTUAL_W, this.px - VIRTUAL_W * 0.35));
      this.audio.playStoneDoor();
      this.addShake(0.2, 4);
      this.emitSnapshot();
      return;
    }
    if (it.sceneId) {
      this.startScene(it.sceneId);
      return;
    }
    if (it.kind === 'mirror') {
      this.glitchIntensity = 0.55;
      this.audio.playGlitchBurst(0.2);
      this.showToast(
        this.settings.language === 'ar'
          ? (it.revisitTextAr ?? 'تحرك الانعكاس بعد نصف ثانية.')
          : (it.revisitTextEn ?? 'The reflection moved half a second too late.')
      );
      return;
    }
    if (it.kind === 'wallText') {
      this.showToast(
        this.settings.language === 'ar'
          ? (it.revisitTextAr ?? '')
          : (it.revisitTextEn ?? '')
      );
      return;
    }
    if (it.kind === 'clock') {
      this.audio.playMedicalBeep();
      this.showToast(this.settings.language === 'ar' ? 'توقفت الساعة عند ١٠:١٥.' : 'Stopped at 10:15.');
      return;
    }
    if (it.kind === 'generator' || it.kind === 'lever' || it.kind === 'pump') {
      if (!this.activatedInteract.has(it.id)) {
        this.activatedInteract.add(it.id);
        if (it.unlocksGateId) this.openGates.add(it.unlocksGateId);
        this.audio.playDoor();
        this.addShake(0.2, 5);
        this.showToast(
          this.settings.language === 'ar' ? 'فُتح الباب.' : 'Power restored — path unlocked.'
        );
      }
      return;
    }
    if (it.kind === 'chalkboard' && it.puzzleOrder) {
      if (this.activatedInteract.has(it.id)) return;
      if (it.puzzleOrder === this.schoolPuzzleProgress + 1) {
        this.activatedInteract.add(it.id);
        this.schoolPuzzleProgress += 1;
        this.audio.playCheckpoint();
        if (this.schoolPuzzleProgress >= 3 && it.unlocksGateId) {
          this.openGates.add(it.unlocksGateId);
          this.showToast(this.settings.language === 'ar' ? 'اكتمل ترتيب الذاكرة.' : 'Memory order restored.');
        } else {
          this.puzzleHint = `${this.schoolPuzzleProgress} / 3`;
          this.puzzleHintTimer = 2.4;
          this.emitSnapshot();
        }
      } else {
        this.schoolPuzzleProgress = 0;
        for (const key of Array.from(this.activatedInteract)) {
          if (key.startsWith('sch_chalk_')) this.activatedInteract.delete(key);
        }
        this.audio.playGlitchBurst(0.16);
        this.showToast(this.settings.language === 'ar' ? 'الترتيب خاطئ... ابدأ من الأول.' : 'Wrong order... start from I.');
      }
      return;
    }
    if (it.isStageExit) {
      if (this.boss && !this.boss.dead) {
        this.showToast(this.settings.language === 'ar' ? 'عليك المواجهة أولًا.' : 'Face what stands ahead first.');
        return;
      }
      if (it.kind === 'elevator') {
        this.elevatorTimer = 2.4;
        this.elevatorMsg =
          this.settings.language === 'ar'
            ? NF_POST_ENDING_GATE.elevatorErrAr
            : NF_POST_ENDING_GATE.elevatorErrEn;
        this.audio.playGlitchBurst(0.28);
        this.addShake(0.35, 6);
        this.emitSnapshot();
        return;
      }
      if (this.stage.nextStageId) {
        this.loadStage(this.stage.nextStageId, false);
      }
    }
  }

  private getSolids(): SolidSurface[] {
    const ug = UNDERGROUND_ZONES[this.stage.id];
    if (ug && this.ritualState.inUnderground) {
      return [{ x: 0, y: ug.groundY, w: ug.width, h: 180 }];
    }
    const out: SolidSurface[] = [];
    this.stage.platforms.forEach((p, idx) => {
      if (p.crumble && this.crumbledPlatforms.has(idx)) return;
      if (p.gateId && this.openGates.has(p.gateId)) return;
      if (p.bossGate && !this.bossGateLocked) return;

      let px = p.x;
      let py = p.y;
      if (p.moveAxis && p.moveRange && p.movePeriod) {
        const wave = Math.sin((this.time / p.movePeriod) * Math.PI * 2);
        if (p.moveAxis === 'y') py += wave * (p.moveRange * 0.5) - p.moveRange * 0.5;
        else px += wave * (p.moveRange * 0.5);
      }
      out.push({ x: px, y: py, w: p.w, h: p.h, oneWay: p.oneWay });
    });
    return out;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('gamepadconnected', this.handlePadConnect);
    window.addEventListener('gamepaddisconnected', this.handlePadDisconnect);
  }

  private handleResize = (): void => this.resizeCanvas();

  private handlePadConnect = (): void => {
    this.controllerConnected = true;
    this.emitSnapshot();
  };

  private handlePadDisconnect = (): void => {
    this.controllerConnected = false;
    this.emitSnapshot();
  };

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat && (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter')) return;
    this.audio.unlock();
    this.keys.add(e.code);

    if (this.phase === 'opening_black') {
      if (e.code === 'Space' || e.code === 'Enter') {
        this.openingTimer = 99;
      }
      return;
    }

    if (e.code === 'Escape') {
      if (this.phase === 'playing') {
        this.phase = 'paused';
        this.emitSnapshot();
      } else if (this.phase === 'paused') {
        this.phase = 'playing';
        this.emitSnapshot();
      } else if (this.phase === 'audiolog') {
        this.closeAudioLog();
      }
      return;
    }

    if (this.phase === 'scene' || this.phase === 'ending_room') {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
        this.advanceScene();
      }
      return;
    }

    if (this.phase === 'audiolog') {
      // Space is reserved for cassette Play/Pause inside AudioTapePlayer; Escape closes the deck
      return;
    }

    if (this.phase === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') this.restartStage();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.inputDevice !== 'keyboard') {
      this.inputDevice = 'keyboard';
    }
    if (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
      const onLadder = this.isOverLadder();
      if (!onLadder) this.jumpQueued = true;
    }
    if (e.code === 'KeyJ' || e.code === 'KeyZ') this.tryAttack();
    if (e.code === 'KeyK' || e.code === 'KeyC') this.tryParry();
    if (e.code === 'KeyF') this.tryMend();
    if (e.code === 'KeyR') this.trySoulResonance();
    if (e.code === 'KeyG') this.tryInfernalStrike();
    if (e.code === 'Digit1') this.selectWeapon('ashen_blade');
    if (e.code === 'Digit2') this.selectWeapon('mirror_shard');
    if (e.code === 'Digit3') this.selectWeapon('bell_hammer');
    if (e.code === 'Digit4') this.selectWeapon('lantern_scythe');
    if (e.code === 'Digit5') this.selectWeapon('lucifer_staff');
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL' || e.code === 'KeyX') {
      this.tryDash();
    }
    if (e.code === 'KeyE') this.tryInteract();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.pvy < -180) {
      this.pvy *= 0.52;
    }
  };

  private isOverLadder(): boolean {
    const cx = this.px + this.pw / 2;
    const by = this.py + this.ph;
    return this.stage.ladders.some(
      (lad) => Math.abs(cx - (lad.x + 14)) < 24 && by >= lad.y - 6 && this.py <= lad.y + lad.h
    );
  }

  private loop = (ts: number): void => {
    const dt = clampDt((ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private spawnBloodBurst(x: number, y: number, count: number, dir: number, addPuddle = true): void {
    const colors = ['#7a0910', '#a8121a', '#c92028', '#52060b'];
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.35) * 280;
      const vx = dir * (90 + Math.random() * 210) + spread * 0.45;
      const vy = -120 - Math.random() * 260;
      const life = 0.35 + Math.random() * 0.45;
      this.bloodDrops.push({
        x,
        y,
        vx,
        vy,
        size: 2.5 + Math.random() * 4.2,
        life,
        maxLife: life,
        color: colors[i % colors.length],
      });
    }
    if (addPuddle && this.bloodDecals.length < 64) {
      const groundY = this.stage.groundY;
      this.bloodDecals.push({
        x: x - 14 - Math.random() * 14,
        y: groundY - 1,
        w: 26 + Math.random() * 34,
        h: 4 + Math.random() * 4,
        alpha: 0.72 + Math.random() * 0.25,
      });
    }
  }

  private pollGamepad(): void {
    const gp = this.gamepadPoller.poll(this.settings.gamepadBindings);
    if (!gp.connected) {
      this.padMoveDir = 0;
      this.padUpHeld = false;
      this.padDownHeld = false;
      return;
    }
    const rawPads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (let i = 0; i < rawPads.length; i++) {
      const p = rawPads[i];
      if (p && p.connected) {
        this.inputDevice = classifyGamepadId(p.id || '');
        break;
      }
    }
    if (!this.controllerConnected) {
      this.controllerConnected = true;
      this.emitSnapshot();
    }
    this.padMoveDir = gp.moveDir;
    this.padUpHeld = gp.upHeld;
    this.padDownHeld = gp.downHeld;

    if (this.phase === 'opening_black') {
      if (gp.jumpPressed || gp.interactPressed || gp.pausePressed) this.openingTimer = 99;
      return;
    }
    if (this.phase === 'audiolog') {
      if (gp.interactPressed || gp.pausePressed) this.closeAudioLog();
      return;
    }
    if (this.phase === 'scene' || this.phase === 'ending_room') {
      if (gp.jumpPressed || gp.interactPressed) this.advanceScene();
      else if (gp.pausePressed && this.phase !== 'ending_room') this.skipScene();
      return;
    }
    if (this.phase === 'gameover') {
      if (gp.jumpPressed || gp.interactPressed) this.restartStage();
      return;
    }
    if (gp.pausePressed) {
      if (this.phase === 'playing') {
        this.phase = 'paused';
        this.emitSnapshot();
      } else if (this.phase === 'paused') {
        this.phase = 'playing';
        this.emitSnapshot();
      }
      return;
    }
    if (this.phase !== 'playing') return;
    if (gp.jumpPressed) this.jumpQueued = true;
    if (gp.attackPressed) this.tryAttack();
    if (gp.heavyPressed) this.tryParry();
    if (gp.dashPressed || gp.switchWeaponPressed) this.tryDash();
    if (gp.interactPressed) this.tryInteract();
  }

  private update(dt: number): void {
    const rawDt = dt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      dt = rawDt * 0.45;
    }
    if (this.parryTimer > 0) this.parryTimer = Math.max(0, this.parryTimer - rawDt);
    if (this.parryCooldown > 0) this.parryCooldown = Math.max(0, this.parryCooldown - rawDt);
    if (this.counterReadyTimer > 0) this.counterReadyTimer = Math.max(0, this.counterReadyTimer - rawDt);
    if (this.parryRingTimer > 0) this.parryRingTimer = Math.max(0, this.parryRingTimer - rawDt);
    if (this.soulResonanceTimer > 0) this.soulResonanceTimer = Math.max(0, this.soulResonanceTimer - rawDt);
    if (this.comboChainResetTimer > 0) this.comboChainResetTimer = Math.max(0, this.comboChainResetTimer - rawDt);
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= rawDt;
      if (this.comboDecayTimer <= 0) this.comboCount = 0;
    }
    if (this.ghostHp > this.hp) {
      this.ghostHp = Math.max(this.hp, this.ghostHp - rawDt * 28);
    } else {
      this.ghostHp = this.hp;
    }
    if (this.counterText) {
      this.counterText.life -= rawDt;
      this.counterText.y -= 28 * rawDt;
      if (this.counterText.life <= 0) this.counterText = null;
    }
    if (this.relicBannerTimer > 0) {
      this.relicBannerTimer = Math.max(0, this.relicBannerTimer - rawDt);
    }
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dn = this.damageNumbers[i];
      dn.life -= rawDt;
      dn.y += dn.vy * rawDt;
      dn.vy += 90 * rawDt;
      if (dn.life <= 0) this.damageNumbers.splice(i, 1);
    }
    this.time += dt;
    this.pollGamepad();

    // Update hidden underground Ritual of Lucifer event & Lucifer boss AI
    const activeUg = UNDERGROUND_ZONES[this.stage.id];
    if (activeUg && this.ritualState.inUnderground) {
      this.undergroundDoorAnim = Math.min(1, this.undergroundDoorAnim + rawDt * 1.4);
      this.ritualState.doorOpenRatio = this.undergroundDoorAnim;
      if (activeUg.hasRitual) {
        const rs = this.ritualState;
        const rEvents = stepRitualEvent(rs, rawDt, {
          playerX: this.px + this.pw / 2,
          playerY: this.py + this.ph / 2,
          playerAttackedCultist: this.pendingAttackCultistFlag,
          timeSec: this.time,
        });
        this.pendingAttackCultistFlag = false;
        if (rEvents.startedObserving) {
          this.audio.playRitualPulse(0.25);
        }
        if (rEvents.escalationTick) {
          this.audio.playRitualPulse(rs.intensity);
        }
        if (rEvents.summoningStarted) {
          this.audio.playLuciferRoar();
          this.addShake(0.8, 11);
          this.showToast(
            this.settings.language === 'ar'
              ? 'الأرض تنشقّ تحت المعبد...'
              : 'The stone splits beneath the sanctum...',
            2.4
          );
        }
        if (rEvents.luciferSpawned) {
          this.audio.playLuciferRoar();
          this.addShake(0.65, 13);
        }
        if (rEvents.luciferRoared) {
          this.audio.playLuciferRoar();
          this.addShake(0.5, 10);
        }
        if (rEvents.pentagramDetonated) {
          this.audio.playAcolytePentagramBlast();
          this.addShake(0.35, 8);
        }
        if (rEvents.interruptedNow) {
          this.audio.playGlitchBurst(0.25);
          this.showToast(
            this.settings.language === 'ar'
              ? 'قاطعتَ الطقس... تفرّ الأتباع في ذعر.'
              : 'You broke the ritual... the cultists scatter in panic.',
            2.8
          );
        }
        if (rEvents.luciferDefeatedNow) {
          this.save.worldFlags = { ...(this.save.worldFlags ?? {}), luciferDefeated: true };
          saveNfSave(this.save);
          this.audio.playRelicChime();
          this.addShake(0.55, 9);
        }
        // Check Lucifer active melee & pentagram hazards against player
        const boss = rs.lucifer;
        if (boss.active && !boss.defeated && boss.move !== 'death') {
          const pRect = { x: this.px, y: this.py, w: this.pw, h: this.ph };
          const atkBox = getLuciferAttackHitbox(boss);
          if (atkBox && !boss.didHitThisSwing && rectsOverlap(pRect, atkBox)) {
            boss.didHitThisSwing = true;
            this.damagePlayer(boss.phase === 3 ? 28 : 22);
          }
          for (const hz of boss.pentagrams) {
            if (
              !hz.damagedPlayer &&
              hz.timer >= hz.telegraphDuration &&
              hz.timer <= hz.telegraphDuration + hz.activeDuration &&
              Math.abs(this.px + this.pw / 2 - hz.x) <= hz.radius * 0.85 &&
              this.py + this.ph >= hz.y - 110
            ) {
              hz.damagedPlayer = true;
              this.damagePlayer(20);
            }
          }
        }
        // Collect dropped Abyssal Horn relic when player walks over it
        if (rs.relicDropped && !rs.relicCollected) {
          const dist = Math.hypot(this.px + this.pw / 2 - rs.relicX, this.py + this.ph / 2 - rs.relicY);
          if (dist < 62) {
            rs.relicCollected = true;
            this.save.worldFlags = { ...(this.save.worldFlags ?? {}), hasAbyssalHorn: true };
            saveNfSave(this.save);
            this.relicBannerTimer = 6.0;
            this.audio.playRelicChime();
            this.emitSnapshot();
          }
        }
      }
    }

    // Update crimson blood droplets even during hitstop for visceral punch
    for (let i = this.bloodDrops.length - 1; i >= 0; i--) {
      const d = this.bloodDrops[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.bloodDrops.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 880 * dt;
      if (d.y >= this.stage.groundY) {
        if (this.bloodDecals.length < 72 && Math.random() < 0.35) {
          this.bloodDecals.push({
            x: d.x - 4,
            y: this.stage.groundY - 1,
            w: 6 + Math.random() * 12,
            h: 3,
            alpha: 0.78,
          });
        }
        this.bloodDrops.splice(i, 1);
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      return;
    }

    if (this.glitchIntensity > 0) this.glitchIntensity = Math.max(0, this.glitchIntensity - dt * 1.4);
    if (this.damageVignette > 0) this.damageVignette = Math.max(0, this.damageVignette - dt * 1.8);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.psychCaptionTimer > 0) {
      this.psychCaptionTimer -= dt;
      if (this.psychCaptionTimer <= 0) this.psychCaption = null;
    }
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.puzzleHintTimer > 0) {
      this.puzzleHintTimer -= dt;
      if (this.puzzleHintTimer <= 0) this.puzzleHint = null;
    }
    if (this.flashQuoteTimer > 0) {
      this.flashQuoteTimer -= dt;
      if (this.flashQuoteTimer <= 0) this.flashQuote = null;
    }

    // Update rain particles
    for (const r of this.rainDrops) {
      r.y += r.speed * dt;
      r.x -= r.speed * 0.22 * dt;
      if (r.y > VIRTUAL_H + 30) {
        r.y = -20;
        r.x = Math.random() * (VIRTUAL_W + 220);
      }
    }

    // Opening pure-black dark glitch & hospital beep sequence
    if (this.phase === 'opening_black') {
      this.openingTimer += dt;
      if (this.openingTimer >= 0.9 && this.openingBeepCount === 0) {
        this.openingBeepCount = 1;
        this.audio.playMedicalBeep();
      } else if (this.openingTimer >= 2.6 && this.openingBeepCount === 1) {
        this.openingBeepCount = 2;
        this.audio.playGlitchBurst(0.18);
      } else if (this.openingTimer >= 4.4 && this.openingBeepCount === 2) {
        this.openingBeepCount = 3;
        this.audio.playMedicalBeep();
      } else if (this.openingTimer >= 6.1 && this.openingBeepCount === 3) {
        this.openingBeepCount = 4;
        this.audio.playGlitchBurst(0.24);
      } else if (this.openingTimer >= 7.8) {
        this.phase = 'playing';
        this.audio.setTheme(this.stage.musicTheme);
        this.psychCaptionTimer = 3.2;
        this.bannerTimer = 3.8;
        this.emitSnapshot();
      }
      this.hudTimer += dt;
      if (this.hudTimer >= 0.1) {
        this.hudTimer = 0;
        this.emitSnapshot();
      }
      return;
    }

    // Ending fade to black & ambiguous breathing
    if (this.phase === 'ending_black') {
      this.endingTimer += dt;
      if (this.endingTimer >= 4.2 && this.endingStep === 0) {
        this.endingStep = 1;
        this.emitSnapshot();
      } else if (this.endingTimer >= 8.4) {
        this.phase = 'ending_title';
        this.save.completed = true;
        saveNfSave(this.save);
        this.emitSnapshot();
      }
      return;
    }
    if (this.phase === 'ending_title') {
      this.endingBreathTimer += dt;
      if (this.endingBreathTimer >= 3.6) {
        this.endingBreathTimer = 0;
        this.audio.playBreathing();
      }
      return;
    }

    // Typewriter advance for active scenes
    if ((this.phase === 'scene' || this.phase === 'ending_room') && this.activeScene) {
      const sc = this.activeScene;
      const line = sc.lines[sc.lineIndex];
      const full = sc.selectedReply
        ? (this.settings.language === 'ar' ? sc.selectedReply.ar : sc.selectedReply.en)
        : (this.settings.language === 'ar' ? line.ar : line.en);
      if (!sc.complete) {
        const speed = this.settings.dialogueSpeed === 'fast' ? 68 : this.settings.dialogueSpeed === 'slow' ? 24 : 42;
        const prevChars = Math.floor(sc.charIndex);
        sc.charIndex += speed * dt;
        const nextChars = Math.floor(sc.charIndex);
        if (nextChars > prevChars && nextChars % 3 === 0) {
          this.audio.playDialogueBlip(sc.selectedReply?.speaker ?? line.speaker);
        }
        if (sc.charIndex >= full.length) {
          sc.charIndex = full.length;
          sc.complete = true;
        }
      }
      if (this.lockInputTimer > 0) this.lockInputTimer -= dt;
      this.hudTimer += dt;
      if (this.hudTimer >= 0.05) {
        this.hudTimer = 0;
        this.emitSnapshot();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // Elevator transition countdown
    if (this.elevatorTimer > 0) {
      this.elevatorTimer -= dt;
      if (this.elevatorTimer <= 0 && this.stage.nextStageId) {
        this.elevatorMsg = null;
        this.loadStage(this.stage.nextStageId, false);
      }
      return;
    }

    // Trigger opening scene once player steps close in Stage 1
    if (
      this.stage.openingSceneId &&
      !this.save.seenScenes.includes(this.stage.openingSceneId) &&
      this.px >= 460
    ) {
      this.startScene(this.stage.openingSceneId);
      return;
    }

    // Player movement with psychological profile modulation
    const psych = PSYCH_PROFILES[this.stage.psychStage];
    const waterSlow = this.stage.waterLevelY && this.py + this.ph > this.stage.waterLevelY ? 0.78 : 1.0;
    const speed = PLAYER_PHYSICS.moveSpeed * psych.speedMult * waterSlow;

    const moveLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.virtualLeft || this.padMoveDir === -1;
    const moveRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.virtualRight || this.padMoveDir === 1;
    const moveUp = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.padUpHeld;
    const moveDown = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.padDownHeld;

    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.lockInputTimer > 0) this.lockInputTimer -= dt;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
    } else if (this.lockInputTimer <= 0) {
      const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      if (dir !== 0) {
        this.pvx = dir * speed;
        this.facing = dir as 1 | -1;
        if (this.onGround) {
          this.stepTimer += dt;
          if (this.stepTimer >= 0.32) {
            this.stepTimer = 0;
            this.audio.playFootstep(false);
          }
        }
      } else {
        this.pvx *= Math.pow(0.001, dt);
        if (Math.abs(this.pvx) < 4) this.pvx = 0;
      }
    } else {
      this.pvx = 0;
    }

    // Conveyor belt push
    if (this.onGround) {
      for (const p of this.stage.platforms) {
        if (p.conveyorVx && this.py + this.ph >= p.y - 3 && this.py + this.ph <= p.y + 8) {
          if (this.px + this.pw > p.x && this.px < p.x + p.w) {
            this.px += p.conveyorVx * dt;
          }
        }
      }
    }

    // Ladder climbing
    if (this.isOverLadder() && (moveUp || moveDown)) {
      this.climbing = true;
      this.pvy = (moveDown ? 1 : -1) * 165;
    } else if (this.climbing && !this.isOverLadder()) {
      this.climbing = false;
    } else if (this.climbing) {
      this.pvy = 0;
    }

    // Jumping
    if (this.jumpQueued) {
      this.jumpQueued = false;
      if (this.onGround || this.jumpsUsed < 2) {
        this.climbing = false;
        this.pvy = this.onGround ? PLAYER_PHYSICS.jumpVelocity : PLAYER_PHYSICS.doubleJumpVelocity;
        this.audio.playJump(!this.onGround);
        this.jumpsUsed = this.onGround ? 1 : 2;
        this.onGround = false;
      }
    }

    // Gravity (buoyant in flooded city water)
    if (!this.climbing && this.dashTimer <= 0) {
      const gravMult = this.stage.waterLevelY && this.py + this.ph > this.stage.waterLevelY ? 0.56 : 1.0;
      this.pvy = Math.min(PLAYER_PHYSICS.maxFallSpeed, this.pvy + PLAYER_PHYSICS.gravity * gravMult * dt);
    }

    // Axis collision resolution
    const body = {
      x: this.px,
      y: this.py,
      w: this.pw,
      h: this.ph,
      vx: this.pvx,
      vy: this.pvy,
      onGround: this.onGround,
      onWall: this.onWall,
    };
    const ugWorld = UNDERGROUND_ZONES[this.stage.id];
    const activeWorldW = ugWorld && this.ritualState.inUnderground ? ugWorld.width : this.stage.width;
    resolveAxisCollisions(body, dt, this.getSolids(), activeWorldW, moveDown && this.onGround);
    this.px = body.x;
    this.py = body.y;
    this.pvx = body.vx;
    this.pvy = body.vy;
    this.onGround = body.onGround;
    this.onWall = body.onWall;
    if (this.onGround) this.jumpsUsed = 0;

    // Pit recovery
    if (this.py > this.stage.height + 80) {
      this.damagePlayer(20);
      if (ugWorld && this.ritualState.inUnderground) {
        this.px = ugWorld.exitX + 40;
        this.py = ugWorld.groundY - this.ph;
      } else {
        this.px = this.stage.spawnX;
        this.py = this.stage.spawnY;
      }
      this.pvx = 0;
      this.pvy = 0;
    }

    // Lock player inside active boss arena
    if (this.boss && this.boss.active && !this.boss.dead) {
      if (this.px < this.boss.def.arenaMinX) this.px = this.boss.def.arenaMinX;
      if (this.px + this.pw > this.boss.def.arenaMaxX) this.px = this.boss.def.arenaMaxX - this.pw;
    }

    // Record delayed mirror trail
    this.mirrorTrail.push({ x: this.px, y: this.py, facing: this.facing });
    if (this.mirrorTrail.length > 28) this.mirrorTrail.shift();

    // Background figures vanish when Kareem looks right at them
    for (const bf of this.stage.bgFigures) {
      if (!bf.vanishOnLook || this.vanishedFigures.has(bf.id)) continue;
      const dist = bf.x - this.px;
      if (Math.abs(dist) < 420 && Math.sign(dist) === this.facing) {
        this.vanishedFigures.add(bf.id);
      }
    }

    // Player attack hitbox (combo + weapon + Soul Resonance empowered waves!)
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      const reachExtra = this.activeWeaponId === 'lucifer_staff' || this.activeWeaponId === 'lantern_scythe' ? 22 : this.soulResonanceTimer > 0 ? 28 : 0;
      const hitRect = {
        x: this.facing === 1 ? this.px + this.pw - 4 : this.px - (56 + reachExtra),
        y: this.py - 12,
        w: 62 + reachExtra,
        h: this.ph + 20,
      };
      const isCounter = this.counterReadyTimer > 0;
      const baseDmg =
        this.activeWeaponId === 'bell_hammer' ? 40 :
        this.activeWeaponId === 'lucifer_staff' ? 34 :
        this.activeWeaponId === 'lantern_scythe' ? 30 : 28;
      const comboMult = this.comboStep === 2 ? 1.35 : 1.0;
      const resMult = this.soulResonanceTimer > 0 ? 1.65 : 1.0;
      const dmgMult = (isCounter ? 2.15 : 1) * comboMult * resMult;

      // Break destructible reliquaries/urns into orbs
      for (const des of this.destructibles) {
        if (des.broken) continue;
        if (rectsOverlap(hitRect, { x: des.x - 18, y: des.y - 42, w: 36, h: 42 })) {
          des.broken = true;
          this.audio.playPropShatter();
          this.spawnBloodBurst(des.x, des.y - 18, 10, this.facing, false);
          this.spawnOrbCluster(des.x, des.y - 24, des.soulDrop, des.redEnergyDrop);
        }
      }

      for (const e of this.enemies) {
        if (e.dead || this.attackHitSet.has(e.id)) continue;
        if (rectsOverlap(hitRect, e)) {
          this.attackHitSet.add(e.id);
          const dmg = Math.round(baseDmg * dmgMult);
          e.hp -= dmg;
          e.hitFlash = 0.2;
          e.staggerTimer = Math.max(e.staggerTimer, isCounter ? 0.42 : 0.2);
          e.x += this.facing * (isCounter ? 28 : this.soulResonanceTimer > 0 ? 22 : 14);
          this.comboCount += 1;
          this.comboDecayTimer = 3.2;
          if (isCounter) {
            this.counterReadyTimer = 0;
            this.counterText = {
              text: this.settings.language === 'ar' ? 'ضربة مرتدة!' : 'COUNTER!',
              x: e.x + e.w / 2,
              y: e.y - 12,
              life: 0.72,
              color: '#f5d47a',
            };
          }
          const eClass = nfEnemyClass(e.kind);
          this.hitstopTimer = e.hp <= 0 ? 0.09 : isCounter ? 0.075 : 0.048;
          this.spawnBloodBurst(e.x + e.w / 2, e.y + e.h * 0.42, e.hp <= 0 ? 32 : isCounter ? 24 : 14, this.facing, true);
          this.audio.playEnemyHitByClass(eClass, e.hp <= 0 || isCounter || this.comboStep === 2);
          this.addShake(e.hp <= 0 || isCounter ? 0.24 : 0.12, e.hp <= 0 || isCounter ? 10 : 6);
          if (e.hp <= 0) {
            e.dead = true;
            e.deathTimer = 0.72;
            this.audio.playEnemyDeath(eClass);
            const dropKind =
              e.kind === 'lucifer_acolyte' || e.kind === 'furnace' || e.kind === 'prisoner'
                ? 'sentinel'
                : e.kind === 'winged_horror' || e.kind === 'drowned'
                ? 'charger'
                : e.kind === 'bone_crawler' || e.kind === 'classmate'
                ? 'fleer'
                : 'watcher';
            const soulDrops = getSoulDropCount(dropKind);
            const energyDrops = getSoulEnergyDropCount(dropKind) * (SOUL_ENERGY_PER_ORB * 0.55);
            this.spawnOrbCluster(e.x + e.w / 2, e.y + e.h * 0.45, soulDrops, Math.round(energyDrops));
            this.glitchIntensity = Math.max(this.glitchIntensity, 0.2);
          }
        }
      }
      if (this.boss && this.boss.active && !this.boss.dead && !this.attackHitSet.has(this.boss.def.id)) {
        if (rectsOverlap(hitRect, this.boss)) {
          this.attackHitSet.add(this.boss.def.id);
          const dealt = Math.round(baseDmg * 0.88 * dmgMult);
          this.boss.hp -= dealt;
          this.spawnDamageNumber(this.boss.x + this.boss.w / 2, this.boss.y + 12, dealt, isCounter || this.comboStep === 2);
          this.boss.hitFlash = 0.16;
          this.comboCount += 1;
          this.comboDecayTimer = 3.2;
          if (isCounter) {
            this.counterReadyTimer = 0;
            this.counterText = {
              text: this.settings.language === 'ar' ? 'ضربة مرتدة!' : 'COUNTER!',
              x: this.boss.x + this.boss.w / 2,
              y: this.boss.y - 16,
              life: 0.75,
              color: '#f5d47a',
            };
          }
          this.hitstopTimer = isCounter ? 0.08 : 0.052;
          this.spawnBloodBurst(this.boss.x + this.boss.w / 2, this.boss.y + this.boss.h * 0.4, isCounter ? 24 : 16, this.facing, true);
          this.audio.playEnemyHitByClass('demonic', isCounter || this.comboStep === 2);
          this.addShake(isCounter ? 0.24 : 0.16, isCounter ? 10 : 7);
          if (this.boss.hp <= 0) this.onBossDefeated();
        }
      }
      // Player melee hits against Lucifer boss or ritual cultists inside underground sanctum
      if (this.ritualState.inUnderground && UNDERGROUND_ZONES[this.stage.id]?.hasRitual) {
        const rs = this.ritualState;
        if (rs.lucifer.active && !rs.lucifer.defeated && rs.lucifer.move !== 'death' && !this.attackHitSet.has('lucifer_abyss')) {
          const lbBox = getLuciferHurtbox(rs.lucifer);
          if (rectsOverlap(hitRect, lbBox)) {
            this.attackHitSet.add('lucifer_abyss');
            const dealt = Math.round(baseDmg * dmgMult);
            rs.lucifer.hp = Math.max(0, rs.lucifer.hp - dealt);
            rs.lucifer.hitFlash = 0.18;
            if (rs.lucifer.subPhase === 'recovery' && isCounter) {
              rs.lucifer.move = 'stagger';
              rs.lucifer.moveTimer = 0.6;
              rs.lucifer.spriteFrame = 7;
            }
            this.comboCount += 1;
            this.comboDecayTimer = 3.2;
            this.spawnDamageNumber(rs.lucifer.x, rs.lucifer.y - 118, dealt, isCounter || this.comboStep === 2);
            this.spawnBloodBurst(rs.lucifer.x, rs.lucifer.y - 76, 18, this.facing, true);
            this.hitstopTimer = isCounter ? 0.08 : 0.05;
            this.audio.playEnemyHitByClass('demonic', isCounter || this.comboStep === 2);
            this.addShake(0.18, 7);
          }
        } else if (rs.phase === 'observing' || rs.phase === 'escalating') {
          for (const c of rs.cultists) {
            if (!c.alive || this.attackHitSet.has(c.id)) continue;
            const cx = rs.centerX + c.offsetX;
            const cRect = { x: cx - 22, y: rs.groundY - 76, w: 44, h: 76 };
            if (rectsOverlap(hitRect, cRect)) {
              this.attackHitSet.add(c.id);
              const dealt = Math.round(baseDmg * dmgMult);
              c.hp -= dealt;
              c.hitFlash = 0.25;
              this.pendingAttackCultistFlag = true;
              this.spawnDamageNumber(cx, rs.groundY - 68, dealt, false);
              if (c.hp <= 0) c.alive = false;
            }
          }
        }
      }
    }

    // Open rare Soul / Thermal chests by walking close
    for (const ch of this.chests) {
      if (ch.opened) {
        ch.openAnim = Math.min(1, ch.openAnim + dt * 3.5);
        continue;
      }
      if (Math.hypot(this.px + this.pw / 2 - ch.x, this.py + this.ph - ch.y) < 48) {
        ch.opened = true;
        this.audio.playSoulOrbPickup(ch.thermal);
        this.spawnOrbCluster(ch.x, ch.y - 26, ch.souls, ch.redEnergy);
        this.showToast(
          this.settings.language === 'ar'
            ? (ch.thermal ? `صندوق حراري: +${ch.redEnergy} طاقة · +${ch.souls} أرواح` : `+${ch.souls} أرواح`)
            : (ch.thermal ? `Thermal Chest: +${ch.redEnergy} Energy · +${ch.souls} Souls` : `+${ch.souls} Souls`),
          2.2
        );
      }
    }

    // Update harsh hazards
    for (const h of this.stage.hazards) {
      const period = h.period ?? 2.6;
      const phase = ((this.time / period) + (h.phase ?? 0)) % 1;
      const active = h.kind === 'steam' ? phase < 0.4 : true;
      if (active && rectsOverlap({ x: this.px, y: this.py, w: this.pw, h: this.ph }, h)) {
        this.damagePlayer(Math.max(18, Math.round(h.damage * 1.35)));
      }
    }

    // Update orbs (magnetize gently to hero)
    this.updateOrbs(dt);

    // Update rotating ground Pentagram hazards (both player's and acolyte's!)
    this.updatePentagrams(dt);

    // Update enemies
    this.updateEnemies(dt);

    // Update boss
    this.updateBoss(dt);

    // Update projectiles
    this.updateProjectiles(dt);

    // Smooth camera with subtle psychological zoom bias
    const targetCamX = Math.max(
      0,
      Math.min(activeWorldW - VIRTUAL_W, this.px - VIRTUAL_W * 0.42 + this.facing * 55)
    );
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 6);
    const targetZoom = this.boss?.active ? 0.96 : psych.zoomBias;
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 2.2);

    // Periodic HUD snapshot
    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitSnapshot();
    }
  }

  private spawnOrbCluster(x: number, y: number, souls: number, redEnergy: number): void {
    const blueCount = Math.min(4, Math.max(0, Math.round(souls / 2)));
    for (let i = 0; i < blueCount; i++) {
      this.orbs.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 160,
        vy: -130 - Math.random() * 140,
        isRedEnergy: false,
        amount: Math.max(1, Math.round(souls / Math.max(1, blueCount))),
        life: 14,
      });
    }
    const redCount = redEnergy > 0 ? Math.min(4, Math.max(1, Math.round(redEnergy / 12))) : 0;
    for (let i = 0; i < redCount; i++) {
      this.orbs.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 180,
        vy: -150 - Math.random() * 150,
        isRedEnergy: true,
        amount: Math.max(4, Math.round(redEnergy / Math.max(1, redCount))),
        life: 14,
      });
    }
  }

  private updateOrbs(dt: number): void {
    const cx = this.px + this.pw / 2;
    const cy = this.py + this.ph * 0.5;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.life -= dt;
      if (o.life <= 0) {
        this.orbs.splice(i, 1);
        continue;
      }
      const dx = cx - o.x;
      const dy = cy - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 170) {
        const pull = (1 - dist / 170) * 520;
        o.vx += (dx / Math.max(1, dist)) * pull * dt * 3;
        o.vy += (dy / Math.max(1, dist)) * pull * dt * 3;
        o.vx *= 0.92;
        o.vy *= 0.92;
      } else {
        o.vy += 420 * dt;
        o.vx *= 0.96;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      if (o.y > this.stage.groundY - 8) {
        o.y = this.stage.groundY - 8;
        o.vy *= -0.35;
      }
      if (dist < 26) {
        if (o.isRedEnergy) {
          const mult = this.save.worldFlags?.hasAbyssalHorn ? ABYSSAL_HORN_RELIC.soulEnergyMultiplier : 1;
          const gained = Math.max(1, Math.round(o.amount * mult));
          this.soul = Math.min(this.maxSoul, this.soul + gained);
          this.damageNumbers.push({
            x: o.x,
            y: o.y - 8,
            vy: -42,
            text: `+${gained}`,
            color: '#ff6b78',
            life: 0.72,
            maxLife: 0.72,
            crit: false,
          });
        } else {
          this.soulsCollected += o.amount;
          this.damageNumbers.push({
            x: o.x,
            y: o.y - 8,
            vy: -42,
            text: `+${o.amount}`,
            color: '#b8e4ff',
            life: 0.72,
            maxLife: 0.72,
            crit: false,
          });
        }
        this.audio.playSoulOrbPickup(o.isRedEnergy);
        this.orbs.splice(i, 1);
      }
    }
  }

  private updatePentagrams(dt: number): void {
    for (let i = this.pentagrams.length - 1; i >= 0; i--) {
      const pg = this.pentagrams[i];
      if (!pg.erupted) {
        pg.timer -= dt;
        if (pg.timer <= 0) {
          pg.erupted = true;
          this.addShake(0.32, pg.fromPlayer ? 11 : 7);
          if (pg.fromPlayer) this.audio.playInfernalJudgment();
          else this.audio.playAcolytePentagramBlast();
        }
      } else {
        pg.eruptTimer -= dt;
        if (pg.fromPlayer) {
          for (const e of this.enemies) {
            if (e.dead || pg.hitSet.has(e.id)) continue;
            if (Math.abs(e.x + e.w / 2 - pg.x) <= pg.radius) {
              pg.hitSet.add(e.id);
              e.hp -= pg.damage;
              e.hitFlash = 0.25;
              e.staggerTimer = 0.48;
              this.spawnBloodBurst(e.x + e.w / 2, e.y + e.h * 0.4, 28, Math.sign(e.x - pg.x) || 1, true);
              if (e.hp <= 0) {
                e.dead = true;
                e.deathTimer = 0.72;
                this.audio.playEnemyDeath(nfEnemyClass(e.kind));
                this.spawnOrbCluster(e.x + e.w / 2, e.y + e.h * 0.4, 4, 26);
              }
            }
          }
          if (this.boss && this.boss.active && !this.boss.dead && !pg.hitSet.has(this.boss.def.id)) {
            if (Math.abs(this.boss.x + this.boss.w / 2 - pg.x) <= pg.radius) {
              pg.hitSet.add(this.boss.def.id);
              const dealt = Math.round(pg.damage * 0.9);
              this.boss.hp -= dealt;
              this.boss.hitFlash = 0.25;
              this.spawnDamageNumber(this.boss.x + this.boss.w / 2, this.boss.y + 8, dealt, true);
              if (this.boss.hp <= 0) this.onBossDefeated();
            }
          }
          if (
            this.ritualState.inUnderground &&
            this.ritualState.lucifer.active &&
            !this.ritualState.lucifer.defeated &&
            !pg.hitSet.has('lucifer_abyss') &&
            Math.abs(this.ritualState.lucifer.x - pg.x) <= pg.radius
          ) {
            pg.hitSet.add('lucifer_abyss');
            const dealt = Math.round(pg.damage * 0.95);
            this.ritualState.lucifer.hp = Math.max(0, this.ritualState.lucifer.hp - dealt);
            this.ritualState.lucifer.hitFlash = 0.25;
            this.spawnDamageNumber(this.ritualState.lucifer.x, this.ritualState.lucifer.y - 122, dealt, true);
          }
        } else if (!pg.hitSet.has('player')) {
          const pxCenter = this.px + this.pw / 2;
          const onFloorBand = this.py + this.ph >= pg.y - 120;
          if (onFloorBand && Math.abs(pxCenter - pg.x) <= pg.radius * 0.78) {
            pg.hitSet.add('player');
            this.damagePlayer(pg.damage);
          }
        }
        if (pg.eruptTimer <= 0) {
          this.pentagrams.splice(i, 1);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const pRect = { x: this.px, y: this.py, w: this.pw, h: this.ph };
    for (const e of this.enemies) {
      if (e.dead) {
        if (e.deathTimer > 0) e.deathTimer = Math.max(0, e.deathTimer - dt);
        continue;
      }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.staggerTimer > 0) {
        e.staggerTimer -= dt;
        continue;
      }
      if (e.attackTimer > 0) e.attackTimer -= dt;

      const dx = this.px - e.x;
      const dist = Math.abs(dx);
      const dir = (Math.sign(dx) || 1) as 1 | -1;

      if (e.kind === 'lucifer_acolyte') {
        // Demonic acolyte wielding Lucifer's Staff: hovers, keeps spacing, channels telegraphed Pentagram Strike!
        e.facing = dir;
        if (e.channelTimer > 0) {
          e.channelTimer -= dt;
          if (e.channelTimer <= 0) {
            e.attackTimer = 3.2;
          }
        } else if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            e.channelTimer = 0.65;
            this.pentagrams.push({
              x: Math.max(60, Math.min(this.stage.width - 60, this.px + this.pw / 2)),
              y: this.stage.groundY,
              radius: 86,
              timer: 0.92,
              maxTimer: 0.92,
              erupted: false,
              eruptTimer: 0.42,
              fromPlayer: false,
              damage: 20,
              hitSet: new Set(),
            });
            this.audio.playAcolytePentagramCharge();
          }
        } else if (dist < 490) {
          if (dist < 140) e.x -= dir * 70 * dt;
          else if (dist > 290) e.x += dir * 68 * dt;
          if (e.attackTimer <= 0) {
            e.windupTimer = 0.55;
            this.audio.playEnemyTelegraph('demonic');
          }
        } else {
          e.x += e.facing * 42 * dt;
          if (e.x < e.patrolMinX) e.facing = 1;
          if (e.x > e.patrolMaxX) e.facing = -1;
        }
        e.y = e.baseY + Math.sin(this.time * 2.8 + e.x * 0.02) * 8;
        continue;
      }

      if (e.kind === 'winged_horror') {
        // Aerial winged censer-horror: sine-wave patrol, dive windup, swooping slash!
        if (e.lungeTimer > 0) {
          e.lungeTimer -= dt;
          e.x += e.facing * 270 * dt;
          e.y += Math.sign(this.py - e.y) * 145 * dt;
        } else if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            e.lungeTimer = 0.44;
            e.attackTimer = 2.4;
            this.audio.playEnemyTelegraph('spectral');
          }
        } else if (dist < 460) {
          e.facing = dir;
          e.x += dir * 92 * dt;
          const hoverY = e.baseY + Math.sin(this.time * 3.8 + e.x * 0.015) * 26;
          e.y += (hoverY - e.y) * Math.min(1, dt * 4);
          if (dist < 220 && e.attackTimer <= 0) {
            e.windupTimer = 0.42;
          }
        } else {
          e.x += e.facing * 64 * dt;
          e.y = e.baseY + Math.sin(this.time * 3.0 + e.x * 0.015) * 22;
          if (e.x < e.patrolMinX) e.facing = 1;
          if (e.x > e.patrolMaxX) e.facing = -1;
        }
        if (rectsOverlap(pRect, e)) {
          this.damagePlayer(e.lungeTimer > 0 ? 18 : 13);
        }
        continue;
      }

      if (e.lungeTimer > 0) {
        e.lungeTimer -= dt;
        const lungeSpd = e.kind === 'classmate' || e.kind === 'bone_crawler' ? 360 : e.kind === 'prisoner' || e.kind === 'furnace' ? 230 : 300;
        e.x += e.facing * lungeSpd * dt;
      } else if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        if (e.windupTimer <= 0) {
          e.lungeTimer = 0.25;
          e.attackTimer = e.kind === 'classmate' || e.kind === 'bone_crawler' ? 1.45 : 1.95;
          this.audio.playSwing(true, 'ashen_blade');
        }
      } else if (e.kind === 'hollow_patient') {
        const playerLookingAt = Math.sign(e.x - this.px) === this.facing && dist < 520;
        e.frozen = playerLookingAt && dist > 165;
        if (!e.frozen && dist < 490) {
          e.facing = dir;
          if (dist < 145 && e.attackTimer <= 0) {
            e.windupTimer = 0.34;
            this.audio.playEnemyTelegraph('flesh');
          } else {
            e.x += dir * 132 * dt;
          }
        }
      } else if (e.kind === 'left_behind') {
        e.vanishAlpha = dist < 95 ? Math.max(0.32, e.vanishAlpha - dt * 1.8) : Math.min(1, e.vanishAlpha + dt * 1.8);
        if (dist < 320) {
          e.facing = dir;
          if (dist < 130 && e.attackTimer <= 0) {
            e.windupTimer = 0.32;
            this.audio.playEnemyTelegraph('spectral');
          } else {
            e.x += dir * 102 * dt;
          }
        } else {
          e.x += e.facing * 68 * dt;
          if (e.x < e.patrolMinX) e.facing = 1;
          if (e.x > e.patrolMaxX) e.facing = -1;
        }
      } else {
        const chaseSpeed = e.kind === 'classmate' || e.kind === 'bone_crawler' ? 168 : e.kind === 'prisoner' || e.kind === 'furnace' ? 98 : 112;
        if (dist < 360) {
          e.facing = dir;
          if (dist < (e.kind === 'classmate' || e.kind === 'bone_crawler' ? 168 : 128) && e.attackTimer <= 0) {
            e.windupTimer = e.kind === 'prisoner' || e.kind === 'furnace' ? 0.48 : 0.3;
            this.audio.playEnemyTelegraph(nfEnemyClass(e.kind));
          } else {
            e.x += dir * chaseSpeed * dt;
          }
        } else {
          e.x += e.facing * 66 * dt;
          if (e.x < e.patrolMinX) e.facing = 1;
          if (e.x > e.patrolMaxX) e.facing = -1;
        }
      }

      if (e.vanishAlpha > 0.4 && rectsOverlap(pRect, e)) {
        const dmg = e.lungeTimer > 0 ? 24 : e.kind === 'prisoner' || e.kind === 'furnace' ? 22 : 17;
        this.damagePlayer(dmg);
      }
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b || b.dead) return;
    if (b.hitFlash > 0) b.hitFlash -= dt;

    if (!b.active) {
      if (this.px >= b.def.triggerX) {
        b.active = true;
        this.bossGateLocked = true;
        this.audio.playBossRoar();
        this.addShake(0.35, 8);
        if (b.def.preSceneId && !this.save.seenScenes.includes(b.def.preSceneId)) {
          this.startScene(b.def.preSceneId);
        } else {
          this.audio.setTheme(b.def.id === 'the_final_judge' ? 'nf_boss_judge' : 'nf_boss_keeper');
        }
        this.emitSnapshot();
      }
      return;
    }

    const prevPhase = b.phase;
    const hpFrac = b.hp / b.def.maxHp;
    if (b.def.phases >= 3) {
      b.phase = hpFrac < 0.34 ? 3 : hpFrac < 0.68 ? 2 : 1;
    } else if (b.def.phases === 2) {
      b.phase = hpFrac < 0.5 ? 2 : 1;
    }
    if (b.phase > prevPhase) {
      this.audio.playBossPhaseShift();
      this.addShake(0.45, 11);
      this.glitchIntensity = Math.max(this.glitchIntensity, 0.45);
      // Boss phase transition triggers a telegraphed crimson pentagram around player!
      if (b.def.id === 'the_final_judge' || b.def.id === 'the_consequence') {
        this.pentagrams.push({
          x: Math.max(b.def.arenaMinX + 40, Math.min(b.def.arenaMaxX - 40, this.px + this.pw / 2)),
          y: this.stage.groundY,
          radius: 96,
          timer: 1.0,
          maxTimer: 1.0,
          erupted: false,
          eruptTimer: 0.48,
          fromPlayer: false,
          damage: 22,
          hitSet: new Set(),
        });
      }
    }

    if (b.def.id === 'the_final_judge' && b.phase === 3) {
      b.flashQuoteTimer -= dt;
      if (b.flashQuoteTimer <= 0) {
        b.flashQuoteTimer = 4.6;
        const pool = this.settings.language === 'ar' ? JUDGE_FLASH_QUOTES_AR : JUDGE_FLASH_QUOTES_EN;
        this.flashQuote = pool[Math.floor(Math.random() * pool.length)];
        this.flashQuoteTimer = 2.2;
        this.glitchIntensity = 0.35;
      }
    }

    const dx = this.px - b.x;
    b.facing = (dx >= 0 ? 1 : -1) as 1 | -1;

    b.attackTimer -= dt;
    if (b.attackTimer <= 0) {
      b.isAttacking = true;
      b.attackTimer = b.phase === 2 ? 1.55 : b.phase === 3 ? 2.1 : 1.9;
      // Fire ash/chain/ember memory shard volley
      const count = b.phase >= 2 ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const speed = 260 + b.phase * 45 + i * 35;
        this.projectiles.push({
          x: b.x + b.w / 2,
          y: b.y + b.h * 0.45 + (i - 1) * 20,
          vx: b.facing * speed,
          vy: b.phase === 3 ? (Math.random() - 0.5) * 40 : 0,
          r: 8,
          fromPlayer: false,
          life: 3.0,
          color: b.def.id === 'the_final_judge' ? '#d46a6a' : b.def.id === 'the_consequence' ? '#d88248' : '#b4c0cc',
        });
      }
      this.audio.playProjectile(false);
    } else if (b.attackTimer > 0.6) {
      b.isAttacking = false;
      const moveSpd = b.def.id === 'the_keeper' ? 58 : b.def.id === 'the_final_judge' ? 66 : 74;
      b.x += b.facing * moveSpd * (b.phase === 2 ? 1.25 : 1) * dt;
      b.x = Math.max(b.def.arenaMinX + 12, Math.min(b.def.arenaMaxX - b.w - 12, b.x));
    }

    if (rectsOverlap({ x: this.px, y: this.py, w: this.pw, h: this.ph }, b)) {
      this.damagePlayer(16);
    }
  }

  private onBossDefeated(): void {
    const b = this.boss;
    if (!b) return;
    b.dead = true;
    b.active = false;
    this.bossGateLocked = false;
    this.addShake(0.45, 11);
    this.audio.playBossRoar();
    this.glitchIntensity = 0.5;

    if (this.stage.isFinalStage) {
      // Transition cleanly into the empty-room closing confession!
      this.audio.setTheme('nf_ending');
      this.startScene('nf_ending_confession');
      return;
    }

    if (b.def.postSceneId) {
      this.pendingPostSceneId = b.def.postSceneId;
      this.startScene(this.pendingPostSceneId);
    } else {
      this.audio.setTheme(this.stage.musicTheme);
      this.showToast(this.settings.language === 'ar' ? 'انفتح الطريق.' : 'The way opened.');
    }
    this.emitSnapshot();
  }

  private updateProjectiles(dt: number): void {
    const pRect = { x: this.px, y: this.py, w: this.pw, h: this.ph };
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (!pr.fromPlayer) {
        if (rectsOverlap(pRect, { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 })) {
          this.damagePlayer(14);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== 'playing') return;
    if (this.parryTimer > 0) {
      this.parryTimer = 0;
      this.triggerCounterSuccess('parry');
      return;
    }
    if (this.dashTimer > 0 && this.counterReadyTimer <= 0) {
      this.triggerCounterSuccess('dodge');
      return;
    }
    if (this.invulnTimer > 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.72;
    this.hitstopTimer = 0.05;
    this.damageVignette = 0.95;
    this.spawnBloodBurst(this.px + this.pw / 2, this.py + this.ph * 0.45, 22, -this.facing, true);
    this.addShake(0.32, 10);
    this.audio.playPlayerHurt();
    this.glitchIntensity = 0.42;
    if (this.hp <= 0) {
      this.phase = 'gameover';
      this.audio.setTheme('silence');
    }
    this.emitSnapshot();
  }

  // ==========================================================================
  // 2.5D PARALLAX RENDERING
  // ==========================================================================
  private render(): void {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, cw, ch);

    if (this.phase === 'opening_black' || this.phase === 'ending_black' || this.phase === 'ending_title') {
      ctx.restore();
      return;
    }

    const scale = Math.min(cw / VIRTUAL_W, ch / VIRTUAL_H);
    const ox = (cw - VIRTUAL_W * scale) / 2;
    const oy = (ch - VIRTUAL_H * scale) / 2;
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Subtle narrative zoom + screen shake
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeAmp * 2 : 0;
    const ugZone = UNDERGROUND_ZONES[this.stage.id];
    const isUnderground = Boolean(ugZone && this.ritualState.inUnderground);
    const ritualTremor = isUnderground ? this.ritualState.tremor * 6 : 0;
    const effZoom = isUnderground ? this.camZoom * this.ritualState.cameraZoom : this.camZoom;
    ctx.save();
    ctx.translate(
      VIRTUAL_W / 2 + shakeX + (ritualTremor > 0 ? (Math.random() - 0.5) * ritualTremor : 0),
      VIRTUAL_H / 2 + shakeY + (ritualTremor > 0 ? (Math.random() - 0.5) * ritualTremor : 0)
    );
    ctx.scale(effZoom, effZoom);
    ctx.translate(-VIRTUAL_W / 2, -VIRTUAL_H / 2);

    this.drawBackdrop(ctx);

    ctx.save();
    ctx.translate(-this.camX, 0);

    if (isUnderground && ugZone) {
      this.drawUndergroundWorld(ctx, ugZone);
      this.drawPlayer(ctx);
      this.drawBloodDrops(ctx);
      this.drawPentagrams(ctx);
      this.drawDamageNumbers(ctx);
    } else {
      this.drawWorldArchitecture(ctx);
      this.drawDemonicProps(ctx, false);
      this.drawBackgroundFigures(ctx);
      this.drawDelayedMirror(ctx);
      this.drawUndergroundEntrance(ctx);
      this.drawInteractables(ctx);
      this.drawChestsAndDestructibles(ctx);
      this.drawAudioLogs(ctx);
      this.drawPlatforms(ctx);
      this.drawPentagrams(ctx);
      this.drawBloodDecals(ctx);
      this.drawLadders(ctx);
      this.drawHazards(ctx);
      this.drawOrbs(ctx);
      this.drawEnemies(ctx);
      this.drawBoss(ctx);
      this.drawPlayer(ctx);
      this.drawBloodDrops(ctx);
      this.drawProjectiles(ctx);
      this.drawDemonicProps(ctx, true);
      this.drawDamageNumbers(ctx);
    }

    // Flooded station water surface
    if (this.stage.waterLevelY) {
      ctx.fillStyle = 'rgba(26, 62, 92, 0.42)';
      ctx.fillRect(0, this.stage.waterLevelY, this.stage.width, this.stage.height - this.stage.waterLevelY);
      ctx.strokeStyle = 'rgba(130, 190, 230, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, this.stage.waterLevelY);
      ctx.lineTo(this.stage.width, this.stage.waterLevelY);
      ctx.stroke();
    }

    ctx.restore();

    // Weather particles (rain / red rain / embers) — outdoor surface only
    if (!isUnderground) {
      this.drawWeather(ctx);
    }

    // Psychological tint wash & vignette
    const psych = PSYCH_PROFILES[this.stage.psychStage];
    ctx.fillStyle = psych.tintRgba;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    const vg = ctx.createRadialGradient(
      VIRTUAL_W / 2,
      VIRTUAL_H * 0.48,
      VIRTUAL_W * 0.24,
      VIRTUAL_W / 2,
      VIRTUAL_H * 0.5,
      VIRTUAL_W * 0.68
    );
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(4,4,6,${psych.vignette})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Visceral crimson hit & low-HP heartbeat vignette
    const lowHpPulse = this.hp < 40 ? (0.28 + Math.sin(this.time * 6.5) * 0.14) * (1 - this.hp / 45) : 0;
    const redAmt = Math.min(0.85, Math.max(this.damageVignette * 0.62, lowHpPulse));
    if (redAmt > 0.02) {
      const rg = ctx.createRadialGradient(
        VIRTUAL_W / 2,
        VIRTUAL_H * 0.5,
        VIRTUAL_W * 0.18,
        VIRTUAL_W / 2,
        VIRTUAL_H * 0.5,
        VIRTUAL_W * 0.72
      );
      rg.addColorStop(0, 'rgba(130,8,14,0)');
      rg.addColorStop(1, `rgba(145,10,18,${redAmt})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
    }

    // Rare dramatic glitch horizontal slices (never constant spam!)
    if (this.glitchIntensity > 0.05) {
      for (let i = 0; i < 6; i++) {
        const y = Math.random() * VIRTUAL_H;
        const h = 4 + Math.random() * 14;
        ctx.fillStyle = i % 2 === 0 ? `rgba(165, 42, 46, ${this.glitchIntensity * 0.28})` : `rgba(220, 220, 220, ${this.glitchIntensity * 0.14})`;
        ctx.fillRect(0, y, VIRTUAL_W, h);
      }
    }

    ctx.restore();
    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const p = this.stage.palette;
    const grad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_H);
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(1, p.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Every single one of the 8 Part II stages now renders bespoke high-detail gothic pixel-art key art
    // with distinct horizontal parallax framing and atmospheric color grading!
    const v = this.stage.backdropVariant;
    let img: HTMLImageElement | undefined;
    let alpha = 0.78;
    let speed = 0.16;
    let tint = 'rgba(0,0,0,0)';
    let sxFrac = 0;

    const ug = UNDERGROUND_ZONES[this.stage.id];
    if (ug && this.ritualState.inUnderground) {
      const ugImg = ug.hasRitual ? this.sprites.nfRitualChamberBg : this.sprites.nfUndergroundCatacombBg;
      if (ugImg && ugImg.complete && ugImg.naturalWidth > 0) {
        const iw = ugImg.naturalWidth;
        const ih = ugImg.naturalHeight;
        const scale = Math.max(VIRTUAL_W / iw, VIRTUAL_H / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const px = -Math.max(0, (dw - VIRTUAL_W) * 0.5) - Math.min(80, this.camX * 0.08);
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.drawImage(ugImg, px, (VIRTUAL_H - dh) * 0.5, dw, dh);
        // Ritual atmospheric crimson wash intensifies smoothly across 0..15s
        if (ug.hasRitual && this.ritualState.intensity > 0.01) {
          ctx.fillStyle = `rgba(128, 12, 22, ${this.ritualState.intensity * 0.28})`;
          ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
        }
        ctx.restore();
      }
      return;
    }

    if (v === 'hospital') {
      img = this.sprites.nfBgHospital;
      alpha = 0.68;
      tint = 'rgba(14, 24, 34, 0.22)';
    } else if (v === 'neighborhood') {
      img = this.sprites.nfBgNeighborhoodDrowned;
      alpha = 0.8;
      sxFrac = 0;
      tint = 'rgba(14, 18, 30, 0.24)';
    } else if (v === 'drowned') {
      img = this.sprites.nfBgNeighborhoodDrowned;
      alpha = 0.82;
      sxFrac = 0.18;
      speed = 0.12;
      tint = 'rgba(6, 28, 46, 0.36)';
    } else if (v === 'prison') {
      img = this.sprites.nfBgPrisonSchool;
      alpha = 0.82;
      sxFrac = 0;
      tint = 'rgba(42, 14, 14, 0.30)';
    } else if (v === 'school') {
      img = this.sprites.nfBgPrisonSchool;
      alpha = 0.78;
      sxFrac = 0.14;
      tint = 'rgba(34, 26, 16, 0.34)';
    } else if (v === 'factory') {
      img = this.sprites.nfBgFactoryForest;
      alpha = 0.84;
      sxFrac = 0;
      tint = 'rgba(44, 18, 10, 0.24)';
    } else if (v === 'forest') {
      img = this.sprites.nfBgFactoryForest;
      alpha = 0.8;
      sxFrac = 0.22;
      tint = 'rgba(16, 14, 22, 0.36)';
    } else if (v === 'cathedral') {
      img = this.sprites.nfBgCathedral;
      alpha = 0.88;
      speed = 0.14;
      tint = 'rgba(38, 8, 12, 0.24)';
    }

    if (img) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const offset = -((this.camX * speed + sxFrac * VIRTUAL_W) % VIRTUAL_W);
      ctx.drawImage(img, offset, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.drawImage(img, offset + VIRTUAL_W, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.restore();
    }

    // Subtle drifting volumetric mist band along horizon for 2.5D separation
    const fogGrad = ctx.createLinearGradient(0, this.stage.groundY - 190, 0, this.stage.groundY + 20);
    fogGrad.addColorStop(0, 'rgba(0,0,0,0)');
    fogGrad.addColorStop(1, p.fog);
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, this.stage.groundY - 190, VIRTUAL_W, 210);
  }

  private drawDemonicProps(ctx: CanvasRenderingContext2D, fgOnly: boolean): void {
    const props = this.stage.props;
    if (!props || props.length === 0) return;
    const dProps = this.sprites.nfDemonicProps;
    const torches = this.sprites.torchFrames;
    const furnace = this.sprites.soulFurnace;

    for (const pr of props) {
      if (Boolean(pr.fg) !== fgOnly) continue;
      if (pr.x < this.camX - 240 || pr.x > this.camX + VIRTUAL_W + 240) continue;
      const sc = pr.scale ?? 1;

      if (pr.kind === 'swaying_chain') {
        const sway = Math.sin(this.time * 1.3 + pr.x * 0.02) * 14;
        ctx.save();
        ctx.strokeStyle = 'rgba(72, 74, 84, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pr.x, 0);
        ctx.quadraticCurveTo(pr.x + sway * 0.5, 160, pr.x + sway, 320);
        ctx.stroke();
        ctx.fillStyle = '#383842';
        for (let cy = 14; cy < 320; cy += 20) {
          const lx = pr.x + (sway * cy) / 320;
          ctx.fillRect(lx - 4, cy, 8, 12);
        }
        ctx.restore();
        continue;
      }

      if (pr.kind === 'torch' && torches.length > 0) {
        const fr = torches[Math.floor(this.time * 10 + pr.x * 0.05) % torches.length];
        const dh = 94 * sc;
        const dw = (fr.w / fr.h) * dh;
        ctx.save();
        const glow = ctx.createRadialGradient(pr.x, pr.y - dh * 0.8, 4, pr.x, pr.y - dh * 0.8, 110);
        glow.addColorStop(0, 'rgba(255, 148, 56, 0.28)');
        glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y - dh * 0.8, 110, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, pr.x - dw / 2, pr.y - dh, dw, dh);
        ctx.restore();
        continue;
      }

      if (pr.kind === 'soul_furnace' && furnace.length > 0) {
        const fr = furnace[Math.floor(this.time * 6 + pr.x * 0.03) % furnace.length];
        const dh = 132 * sc;
        const dw = (fr.w / fr.h) * dh;
        ctx.save();
        const glow = ctx.createRadialGradient(pr.x, pr.y - dh * 0.48, 10, pr.x, pr.y - dh * 0.48, 150);
        glow.addColorStop(0, 'rgba(255, 88, 46, 0.30)');
        glow.addColorStop(1, 'rgba(255, 48, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y - dh * 0.48, 150, 0, Math.PI * 2);
        ctx.fill();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, pr.x - dw / 2, pr.y - dh, dw, dh);
        ctx.restore();
        continue;
      }

      const idxMap: Record<string, number> = {
        saint_statue: 0,
        sacrificial_altar: 1,
        bone_arch: 2,
        gibbet_cage: 3,
        infernal_gate: 4,
        ritual_brazier: 5,
        reliquary_shrine: 6,
        crimson_banner: 7,
      };
      const idx = idxMap[pr.kind];
      const fr = idx !== undefined ? dProps[idx] : undefined;
      if (!fr) continue;

      const baseH =
        pr.kind === 'bone_arch' ? 196 :
        pr.kind === 'infernal_gate' ? 176 :
        pr.kind === 'crimson_banner' ? 156 :
        pr.kind === 'saint_statue' ? 148 :
        pr.kind === 'reliquary_shrine' ? 124 :
        pr.kind === 'gibbet_cage' ? 136 :
        pr.kind === 'ritual_brazier' ? 108 : 96;
      const dh = baseH * sc;
      const dw = (fr.w / fr.h) * dh;

      ctx.save();
      if (pr.kind === 'gibbet_cage') {
        const sway = Math.sin(this.time * 1.15 + pr.x * 0.01) * 0.055;
        const anchorY = pr.y - dh * 0.5;
        // Dark iron chain links from ceiling down to cage hanger
        ctx.fillStyle = '#181a1f';
        for (let ly = 0; ly < anchorY + 14; ly += 10) {
          const lx = pr.x + Math.sin(sway) * Math.max(0, ly - anchorY + 12) * 0.08;
          ctx.fillRect(lx - 2, ly, 4, 8);
          ctx.fillStyle = '#4a4f59';
          ctx.fillRect(lx - 1, ly + 1, 1, 5);
          ctx.fillStyle = '#181a1f';
        }
        ctx.translate(pr.x, anchorY);
        ctx.rotate(sway);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, -dw / 2, 0, dw, dh);
      } else if (pr.kind === 'crimson_banner') {
        const sway = Math.sin(this.time * 1.6 + pr.x * 0.03) * 0.025;
        // Ornate wall-mount iron chains anchoring the banner crossbar upward
        ctx.fillStyle = '#1e1b18';
        ctx.fillRect(pr.x - dw * 0.34, Math.max(0, pr.y - 120), 3, Math.min(126, pr.y + 12));
        ctx.fillRect(pr.x + dw * 0.34 - 3, Math.max(0, pr.y - 120), 3, Math.min(126, pr.y + 12));
        ctx.fillStyle = '#735a36';
        ctx.fillRect(pr.x - dw * 0.34 - 2, pr.y + 4, 7, 5);
        ctx.fillRect(pr.x + dw * 0.34 - 5, pr.y + 4, 7, 5);
        ctx.translate(pr.x, pr.y);
        ctx.rotate(sway);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, -dw / 2, 0, dw, dh);
      } else {
        if (pr.kind === 'ritual_brazier' || pr.kind === 'reliquary_shrine' || pr.kind === 'sacrificial_altar' || pr.kind === 'infernal_gate') {
          const glowCol =
            pr.kind === 'reliquary_shrine'
              ? 'rgba(255, 200, 120, 0.24)'
              : pr.kind === 'infernal_gate'
              ? 'rgba(220, 42, 62, 0.26)'
              : 'rgba(218, 38, 68, 0.28)';
          const gr = ctx.createRadialGradient(pr.x, pr.y - dh * 0.5, 8, pr.x, pr.y - dh * 0.5, 118);
          gr.addColorStop(0, glowCol);
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y - dh * 0.5, 118, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.translate(pr.x, pr.y);
        if (pr.flipX) ctx.scale(-1, 1);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, -dw / 2, -dh, dw, dh);
      }
      ctx.restore();
    }
  }

  private drawChestsAndDestructibles(ctx: CanvasRenderingContext2D): void {
    const chestFrames = this.sprites.storageChests;
    for (const ch of this.chests) {
      if (ch.x < this.camX - 120 || ch.x > this.camX + VIRTUAL_W + 120) continue;
      const idx = ch.thermal ? (ch.opened ? 3 : 2) : (ch.opened ? 1 : 0);
      const fr = chestFrames[idx];
      ctx.save();
      if (!ch.opened) {
        const pulse = 1 + Math.sin(this.time * 3.8 + ch.x) * 0.14;
        const g = ctx.createRadialGradient(ch.x, ch.y - 24, 4, ch.x, ch.y - 24, 58 * pulse);
        g.addColorStop(0, ch.thermal ? 'rgba(255, 58, 72, 0.38)' : 'rgba(130, 200, 255, 0.32)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ch.x, ch.y - 24, 58 * pulse, 0, Math.PI * 2);
        ctx.fill();
        // Rising sparkle mote matching Part I chests
        const moteY = ch.y - 16 - ((this.time * 24 + ch.x) % 34);
        ctx.fillStyle = ch.thermal ? 'rgba(255,140,120,0.85)' : 'rgba(184,230,255,0.85)';
        ctx.fillRect(ch.x + Math.sin(this.time * 4 + ch.x) * 12, moteY, 2.5, 2.5);
      }
      if (fr) {
        const dh = 56;
        const dw = (fr.w / fr.h) * dh;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, ch.x - dw / 2, ch.y - dh, dw, dh);
      } else {
        ctx.fillStyle = ch.thermal ? '#8a232d' : '#4a5568';
        ctx.fillRect(ch.x - 20, ch.y - 28, 40, 28);
      }
      ctx.restore();
    }

    const destFrames = this.sprites.nfDestructibles;
    for (const d of this.destructibles) {
      if (d.x < this.camX - 80 || d.x > this.camX + VIRTUAL_W + 80) continue;
      const baseIdx = d.kind === 'urn' ? 0 : d.kind === 'reliquary' ? 1 : 2;
      const fr = destFrames.length >= 8 ? destFrames[d.broken ? baseIdx + 4 : baseIdx] : undefined;
      if (d.broken && !fr) continue;
      ctx.save();
      if (!d.broken) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 19, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (fr && fr.w > 4) {
        const dh = d.broken ? 34 : 46;
        const dw = (fr.w / fr.h) * dh;
        ctx.globalAlpha = d.broken ? 0.85 : 1;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(fr.canvas, d.x - dw / 2, d.y - dh + (d.broken ? 3 : 0), dw, dh);
      } else {
        ctx.fillStyle = d.kind === 'urn' ? '#3d3945' : d.kind === 'reliquary' ? '#4d3733' : '#523d2d';
        ctx.fillRect(d.x - 14, d.y - 30, 28, 30);
      }
      ctx.restore();
    }
  }

  private drawOrbs(ctx: CanvasRenderingContext2D): void {
    for (const o of this.orbs) {
      drawSoulOrb(
        ctx,
        o.x,
        o.y,
        o.vx,
        o.vy,
        o.isRedEnergy ? 6.8 : 6.0,
        this.time,
        o.isRedEnergy ? 'energy' : 'health'
      );
    }
  }

  private drawPentagrams(ctx: CanvasRenderingContext2D): void {
    for (const pg of this.pentagrams) {
      const charge = pg.erupted ? 1 : 1 - pg.timer / Math.max(0.01, pg.maxTimer);
      ctx.save();
      ctx.translate(pg.x, pg.y - 6);
      const col = pg.fromPlayer ? '255, 166, 72' : '235, 36, 62';
      // Rotating gothic circle & 5-pointed star seal on the ground
      ctx.scale(1, 0.24);
      ctx.rotate(this.time * (pg.erupted ? 3.4 : 1.4));
      ctx.strokeStyle = `rgba(${col}, ${0.5 + charge * 0.5})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, pg.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k <= 5; k++) {
        const ang = (k * 4 * Math.PI) / 5 - Math.PI / 2;
        const sx = Math.cos(ang) * pg.radius * 0.92;
        const sy = Math.sin(ang) * pg.radius * 0.92;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();

      if (pg.erupted) {
        const alpha = Math.max(0, pg.eruptTimer / 0.55);
        const h = 420 * (0.4 + alpha * 0.6);
        const grad = ctx.createLinearGradient(pg.x, pg.y, pg.x, pg.y - h);
        grad.addColorStop(0, pg.fromPlayer ? `rgba(255, 224, 140, ${alpha * 0.92})` : `rgba(255, 68, 76, ${alpha * 0.88})`);
        grad.addColorStop(0.45, pg.fromPlayer ? `rgba(220, 48, 52, ${alpha * 0.68})` : `rgba(140, 12, 34, ${alpha * 0.65})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.fillStyle = grad;
        ctx.fillRect(pg.x - pg.radius * 0.72, pg.y - h, pg.radius * 1.44, h);
        ctx.restore();
      }
    }
  }

  private drawWorldArchitecture(ctx: CanvasRenderingContext2D): void {
    // Volumetric light shafts for 2.5D depth
    const light = this.stage.palette.light;
    ctx.fillStyle = light;
    for (let x = 260; x < this.stage.width; x += 680) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 120, 0);
      ctx.lineTo(x + 260, this.stage.groundY);
      ctx.lineTo(x + 60, this.stage.groundY);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawDelayedMirror(ctx: CanvasRenderingContext2D): void {
    if (this.stage.id !== 'nf_awakening') return;
    const mirror = this.stage.interactables.find((it) => it.kind === 'mirror');
    if (!mirror || this.mirrorTrail.length < 18) return;
    const echo = this.mirrorTrail[0];
    ctx.save();
    // Base pedestal shadow on floor
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(mirror.x + mirror.w / 2, mirror.y + mirror.h + 2, mirror.w * 0.72, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Glass interior clip
    ctx.beginPath();
    ctx.rect(mirror.x + 5, mirror.y + 5, mirror.w - 10, mirror.h - 10);
    ctx.clip();
    const glassGrad = ctx.createLinearGradient(mirror.x, mirror.y, mirror.x + mirror.w, mirror.y + mirror.h);
    glassGrad.addColorStop(0, 'rgba(110, 142, 168, 0.34)');
    glassGrad.addColorStop(0.5, 'rgba(28, 38, 48, 0.62)');
    glassGrad.addColorStop(1, 'rgba(65, 86, 108, 0.32)');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(mirror.x, mirror.y, mirror.w, mirror.h);
    // Delayed ghostly silhouette inside the mirror glass
    const heroFrame = this.sprites.hero[0];
    if (heroFrame) {
      ctx.globalAlpha = 0.62;
      ctx.drawImage(
        heroFrame.canvas,
        mirror.x + 6 + (echo.facing === 1 ? 2 : -2),
        mirror.y + 24,
        36,
        60
      );
      ctx.globalAlpha = 1;
    }
    // Diagonal mirror sheen streaks & hairline crack
    ctx.fillStyle = 'rgba(220, 235, 250, 0.14)';
    ctx.beginPath();
    ctx.moveTo(mirror.x + 2, mirror.y + 18);
    ctx.lineTo(mirror.x + 18, mirror.y + 2);
    ctx.lineTo(mirror.x + 30, mirror.y + 2);
    ctx.lineTo(mirror.x + 2, mirror.y + 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(215, 228, 240, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mirror.x + mirror.w - 8, mirror.y + 12);
    ctx.lineTo(mirror.x + mirror.w - 22, mirror.y + 30);
    ctx.lineTo(mirror.x + mirror.w - 14, mirror.y + 42);
    ctx.stroke();
    ctx.restore();
  }

  private drawBackgroundFigures(ctx: CanvasRenderingContext2D): void {
    for (const bf of this.stage.bgFigures) {
      if (this.vanishedFigures.has(bf.id)) continue;
      ctx.save();
      ctx.globalAlpha = bf.vanishOnLook ? 0.36 : 0.72;
      this.drawCharacterSprite(ctx, bf.character, bf.x, bf.y, -1, 'idle');
      ctx.restore();
    }
  }

  private drawCharacterSprite(
    ctx: CanvasRenderingContext2D,
    charId: NfCharacterId,
    x: number,
    bottomY: number,
    facing: 1 | -1,
    pose: string
  ): void {
    let frame: ExtractedFrame | undefined;
    if (charId === 'mara') {
      if (pose === 'turn') frame = this.sprites.nfCharacters[3];
      else if (pose === 'talk') frame = this.sprites.nfCharacters[1];
      else if (pose === 'cold') frame = this.sprites.nfCastAnim[0];
      else if (pose === 'tired') frame = this.sprites.nfCastAnim[1];
      else frame = this.sprites.nfCharacters[0];
    } else if (charId === 'witness') {
      frame = pose === 'lean' ? this.sprites.nfCharacters[5] : this.sprites.nfCharacters[4];
    } else if (charId === 'child') {
      frame = pose === 'point'
        ? this.sprites.nfCastAnim[2]
        : pose === 'reach'
        ? this.sprites.nfCharacters[7]
        : this.sprites.nfCharacters[6];
    } else if (charId === 'mother_echo') {
      frame = pose === 'reach'
        ? this.sprites.nfCastAnim[5]
        : pose === 'bow'
        ? this.sprites.nfCastAnim[6]
        : pose === 'glitch'
        ? this.sprites.nfCastAnim[7]
        : this.sprites.nfCastAnim[4];
    }

    const bob = Math.sin(this.time * 2.1 + x * 0.01) * 1.5;
    // Soft grounded contact shadow so characters never float
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x, bottomY + 1, charId === 'child' ? 16 : 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (frame && frame.w > 4) {
      const targetH = charId === 'child' ? 66 : charId === 'witness' ? 98 : 88;
      const targetW = (frame.w / frame.h) * targetH;
      ctx.save();
      ctx.translate(x, bottomY + bob);
      ctx.scale(facing, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame.canvas, -targetW / 2, -targetH, targetW, targetH);
      ctx.restore();
    } else {
      ctx.fillStyle = charId === 'witness' ? '#24201c' : '#4a4e54';
      ctx.fillRect(x - 14, bottomY - 76, 28, 76);
    }
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    this.stage.platforms.forEach((p, idx) => {
      if (p.crumble && this.crumbledPlatforms.has(idx)) return;
      if (p.gateId && this.openGates.has(p.gateId)) return;
      if (p.bossGate && !this.bossGateLocked) return;

      let px = p.x;
      let py = p.y;
      if (p.moveAxis && p.moveRange && p.movePeriod) {
        const wave = Math.sin((this.time / p.movePeriod) * Math.PI * 2);
        if (p.moveAxis === 'y') py += wave * (p.moveRange * 0.5) - p.moveRange * 0.5;
        else px += wave * (p.moveRange * 0.5);
      }

      if (p.gateId || p.bossGate) {
        ctx.fillStyle = '#1b1d22';
        ctx.fillRect(px, py, p.w, p.h);
        ctx.strokeStyle = this.stage.palette.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, p.w - 2, p.h - 2);
        return;
      }

      ctx.fillStyle = p.kind === 'conveyor' ? '#2b2421' : this.stage.palette.groundFill;
      ctx.fillRect(px, py, p.w, p.h);

      // Architectural tile / masonry detailing on thick ground slabs & upper walkways
      if (p.h >= 60) {
        const startCol = Math.max(px, Math.floor(this.camX / 64) * 64);
        const endCol = Math.min(px + p.w, this.camX + VIRTUAL_W + 64);
        const tilesImg = this.sprites.groundTilesGothic;
        if (tilesImg && tilesImg.complete && tilesImg.naturalWidth > 0 && p.kind !== 'conveyor') {
          const tileCol =
            this.stage.backdropVariant === 'cathedral' || this.stage.backdropVariant === 'factory'
              ? 2
              : this.stage.backdropVariant === 'prison'
              ? 1
              : this.stage.backdropVariant === 'forest'
              ? 3
              : 0;
          const cellW = tilesImg.naturalWidth / 4;
          const cellH = tilesImg.naturalHeight / 2;
          const padX = Math.max(2, cellW * 0.015);
          const srcX = tileCol * cellW + padX;
          const srcW = cellW - padX * 2;
          const srcTopY = cellH * 0.12;
          const srcTopH = cellH * 0.36;
          const srcSubY = cellH + Math.max(3, cellH * 0.03);
          const srcSubH = cellH - Math.max(6, cellH * 0.06);
          const drawTileW = 128;
          const surfaceH = Math.min(p.h, 52);

          ctx.save();
          ctx.beginPath();
          ctx.rect(px, py, p.w, p.h);
          ctx.clip();
          ctx.imageSmoothingEnabled = false;

          if (p.h > surfaceH - 6) {
            const subTileW = 192;
            const subTileH = 108;
            let row = 0;
            for (let sy = py + Math.max(12, surfaceH - 10); sy < py + p.h; sy += subTileH) {
              const sh = Math.min(subTileH, py + p.h - sy);
              const offX = (row * 73) % subTileW;
              const firstX = px - offX + Math.floor(Math.max(0, startCol - (px - offX)) / subTileW) * subTileW;
              for (let sx = firstX; sx < endCol; sx += subTileW) {
                ctx.drawImage(tilesImg, srcX, srcSubY, srcW, srcSubH * (sh / subTileH), sx, sy, subTileW + 1, sh + 1);
              }
              row++;
            }
          }

          const firstTopX = px + Math.floor(Math.max(0, startCol - px) / drawTileW) * drawTileW;
          for (let tx = firstTopX; tx < endCol; tx += drawTileW) {
            const remW = Math.min(drawTileW, px + p.w - tx);
            ctx.drawImage(tilesImg, srcX, srcTopY, srcW * (remW / drawTileW), srcTopH, tx, py, remW + 1, surfaceH + 1);
          }

          // Subtle stage-palette wash so each Part II realm retains its unique color grading
          ctx.globalAlpha = 0.34;
          ctx.fillStyle = this.stage.palette.groundFill;
          ctx.fillRect(startCol, py, Math.max(0, endCol - startCol), p.h);
          ctx.restore();
        } else {
          // Running-bond fallback masonry when tileset hasn't loaded yet
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
          ctx.lineWidth = 1;
          for (let ty = py + 18; ty < Math.min(py + p.h, VIRTUAL_H); ty += 34) {
            const rowShift = ((Math.floor((ty - py) / 34) % 2) * 32);
            ctx.beginPath();
            ctx.moveTo(startCol, ty);
            ctx.lineTo(endCol, ty);
            ctx.stroke();
            for (let tx = startCol - rowShift; tx < endCol; tx += 64) {
              if (tx >= px && tx <= px + p.w) {
                ctx.beginPath();
                ctx.moveTo(tx, ty);
                ctx.lineTo(tx, Math.min(ty + 34, py + p.h));
                ctx.stroke();
              }
            }
          }
        }
        // Upper beveled floor curb + wet sheen highlight
        ctx.fillStyle = this.stage.palette.groundTop;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(px, py, p.w, 6);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.fillRect(px, py, p.w, 2);
        // Dark baseboard molding strip
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(px, py + 6, p.w, 5);
        // Heavy structural sub-floor pilasters beneath the walkway
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        for (let ax = Math.max(px, Math.floor(this.camX / 220) * 220); ax < endCol; ax += 220) {
          ctx.fillRect(ax + 12, py + 24, 18, p.h - 24);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
          ctx.fillRect(ax + 12, py + 24, 2, p.h - 24);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        }
        // Ambient depth darkening toward the bottom edge
        const floorShade = ctx.createLinearGradient(0, py + 14, 0, Math.min(py + p.h, VIRTUAL_H + 10));
        floorShade.addColorStop(0, 'rgba(0, 0, 0, 0)');
        floorShade.addColorStop(1, 'rgba(3, 3, 5, 0.72)');
        ctx.fillStyle = floorShade;
        ctx.fillRect(startCol, py + 14, Math.max(0, endCol - startCol), p.h - 14);
      } else {
        // Elevated walkway girder & rivets
        ctx.fillStyle = p.kind === 'crumble' ? '#5e4238' : this.stage.palette.groundTop;
        ctx.fillRect(px, py, p.w, 6);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.fillRect(px, py + p.h - 4, p.w, 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        for (let rx = px + 14; rx < px + p.w - 10; rx += 42) {
          ctx.fillRect(rx, py + 9, 4, 4);
        }
      }

      if (p.conveyorVx) {
        const dir = Math.sign(p.conveyorVx);
        const shift = ((this.time * p.conveyorVx) % 24 + 24) % 24;
        ctx.fillStyle = '#d05b3b';
        for (let cx = px + shift; cx < px + p.w - 10; cx += 24) {
          ctx.fillRect(cx, py + 9, 8, 3);
        }
        void dir;
      }
    });
  }

  private drawLadders(ctx: CanvasRenderingContext2D): void {
    for (const lad of this.stage.ladders) {
      // Subtle cast shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillRect(lad.x + 3, lad.y, 4, lad.h);
      ctx.fillRect(lad.x + 27, lad.y, 4, lad.h);
      // Weathered steel rails
      ctx.fillStyle = '#6f6b64';
      ctx.fillRect(lad.x, lad.y, 4, lad.h);
      ctx.fillRect(lad.x + 24, lad.y, 4, lad.h);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(lad.x, lad.y, 1, lad.h);
      ctx.fillRect(lad.x + 24, lad.y, 1, lad.h);
      for (let ry = lad.y + 16; ry < lad.y + lad.h; ry += 22) {
        ctx.fillStyle = '#222124';
        ctx.fillRect(lad.x + 2, ry + 2, 24, 2);
        ctx.fillStyle = '#878178';
        ctx.fillRect(lad.x, ry, 28, 3);
      }
    }
  }

  private drawInteractables(ctx: CanvasRenderingContext2D): void {
    for (const it of this.stage.interactables) {
      if (it.kind === 'npc' && it.character) {
        this.drawCharacterSprite(ctx, it.character, it.x + it.w / 2, it.y + it.h, -1, 'idle');
      } else if (it.kind === 'mirror') {
        // Ornate freestanding gothic iron-framed mirror with frosted sheen
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.fillRect(it.x - 6, it.y + it.h - 2, it.w + 12, 6);
        // Stone & iron pedestal base
        ctx.fillStyle = '#1d1f26';
        ctx.fillRect(it.x - 6, it.y + it.h - 9, it.w + 12, 9);
        ctx.fillStyle = '#3a3e48';
        ctx.fillRect(it.x - 4, it.y + it.h - 11, it.w + 8, 3);
        // Pointed gothic frame crown
        ctx.fillStyle = '#252932';
        ctx.fillRect(it.x - 3, it.y - 5, it.w + 6, it.h + 2);
        ctx.fillStyle = '#5e6573';
        ctx.fillRect(it.x - 2, it.y - 10, it.w + 4, 6);
        ctx.fillStyle = '#8b92a1';
        ctx.fillRect(it.x + it.w / 2 - 4, it.y - 15, 8, 6);
        // Glass interior sheen
        const gGrad = ctx.createLinearGradient(it.x, it.y, it.x + it.w, it.y + it.h);
        gGrad.addColorStop(0, 'rgba(130, 152, 178, 0.28)');
        gGrad.addColorStop(0.5, 'rgba(28, 34, 46, 0.45)');
        gGrad.addColorStop(1, 'rgba(84, 96, 118, 0.22)');
        ctx.fillStyle = gGrad;
        ctx.fillRect(it.x + 2, it.y + 2, it.w - 4, it.h - 12);
        // Diagonal subtle glass highlight
        ctx.fillStyle = 'rgba(220, 232, 245, 0.14)';
        ctx.beginPath();
        ctx.moveTo(it.x + 6, it.y + 2);
        ctx.lineTo(it.x + 15, it.y + 2);
        ctx.lineTo(it.x + 2, it.y + 28);
        ctx.lineTo(it.x + 2, it.y + 16);
        ctx.closePath();
        ctx.fill();
        // Weathered iron bevel rim
        ctx.strokeStyle = '#6c7482';
        ctx.lineWidth = 2;
        ctx.strokeRect(it.x + 1, it.y + 1, it.w - 2, it.h - 10);
      } else if (it.kind === 'generator' || it.kind === 'pump') {
        const on = this.activatedInteract.has(it.id);
        ctx.fillStyle = on ? '#3a4a3f' : '#2a2d33';
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = on ? '#9ee09c' : '#a83636';
        ctx.fillRect(it.x + 10, it.y + 12, 10, 10);
      } else if (it.kind === 'lever') {
        const on = this.activatedInteract.has(it.id);
        ctx.fillStyle = '#3a3430';
        ctx.fillRect(it.x + 12, it.y + it.h - 14, 20, 14);
        ctx.strokeStyle = on ? '#d4b483' : '#9a403a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(it.x + 22, it.y + it.h - 12);
        ctx.lineTo(it.x + (on ? 38 : 6), it.y + 14);
        ctx.stroke();
      } else if (it.kind === 'chalkboard') {
        const done = this.activatedInteract.has(it.id);
        ctx.fillStyle = done ? '#28362e' : '#1b211d';
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = '#6c5a44';
        ctx.lineWidth = 4;
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = '#dcd7c9';
        ctx.font = 'bold 16px Cinzel, Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(it.puzzleOrder === 1 ? 'I' : it.puzzleOrder === 2 ? 'II' : 'III', it.x + it.w / 2, it.y + 42);
      } else if (it.kind === 'clock') {
        // Gothic wrought-iron suspended wall clock with brass ring & Roman ticks
        const cx = it.x + it.w / 2;
        const cy = it.y + it.h / 2;
        ctx.fillStyle = '#1b1d22';
        ctx.fillRect(cx - 2, 0, 4, it.y - 2);
        ctx.fillStyle = '#595f6b';
        ctx.fillRect(cx - 1, 0, 1, it.y - 2);
        ctx.fillStyle = '#484d57';
        ctx.fillRect(cx - 8, it.y - 7, 16, 7);
        ctx.fillStyle = '#8e7448';
        ctx.fillRect(cx - 5, it.y - 4, 10, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 3, it.w / 2 + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#181a1f';
        ctx.beginPath();
        ctx.arc(cx, cy, it.w / 2 + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#8e7448';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#201c1f';
        ctx.beginPath();
        ctx.arc(cx, cy, it.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(196, 72, 72, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Minute/hour ticks
        ctx.fillStyle = '#c8beaa';
        for (let t = 0; t < 12; t++) {
          const ang = (t / 12) * Math.PI * 2;
          ctx.fillRect(
            cx + Math.cos(ang) * (it.w / 2 - 4) - 1,
            cy + Math.sin(ang) * (it.w / 2 - 4) - 1,
            2,
            2
          );
        }
        ctx.fillStyle = '#e8dcc4';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('10:15', cx, cy + 3);
      } else if (it.kind === 'phone') {
        ctx.fillStyle = '#1b1d24';
        ctx.fillRect(it.x + 12, it.y + 20, 18, 68);
        ctx.fillStyle = Math.sin(this.time * 5) > 0 ? '#a83c3c' : '#4a2020';
        ctx.fillRect(it.x + 16, it.y + 26, 10, 10);
      } else if (it.kind === 'photo') {
        ctx.fillStyle = '#5c4e3e';
        ctx.fillRect(it.x, it.y, it.w, it.h - 24);
        ctx.fillStyle = '#22201c';
        ctx.fillRect(it.x + 4, it.y + 4, it.w - 8, it.h - 32);
        ctx.strokeStyle = '#a83a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(it.x + 10, it.y + 10);
        ctx.lineTo(it.x + it.w - 10, it.y + it.h - 38);
        ctx.stroke();
      } else if (it.kind === 'door' || it.kind === 'elevator') {
        ctx.fillStyle = '#17191f';
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = this.stage.palette.accent;
        ctx.lineWidth = 3;
        ctx.strokeRect(it.x, it.y, it.w, it.h);
        ctx.fillStyle = this.stage.palette.accent;
        ctx.globalAlpha = 0.2 + 0.14 * Math.sin(this.time * 3);
        ctx.fillRect(it.x + 4, it.y + 4, it.w - 8, it.h - 8);
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawAudioLogs(ctx: CanvasRenderingContext2D): void {
    for (const log of this.stage.audioLogs) {
      if (this.save.collectedAudioLogs.includes(log.id)) continue;
      const bob = Math.sin(this.time * 3.5 + log.x) * 4;
      const pulse = 1 + Math.sin(this.time * 4) * 0.18;
      ctx.strokeStyle = 'rgba(196, 72, 72, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(log.x, log.y + bob, 16 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(180, 62, 62, 0.24)';
      ctx.beginPath();
      ctx.arc(log.x, log.y + bob, 14, 0, Math.PI * 2);
      ctx.fill();
      // Cassette body
      ctx.fillStyle = '#e0d8c8';
      ctx.fillRect(log.x - 9, log.y - 6 + bob, 18, 12);
      ctx.fillStyle = '#332f32';
      ctx.fillRect(log.x - 7, log.y - 4 + bob, 14, 6);
      ctx.fillStyle = '#a83636';
      ctx.fillRect(log.x - 5, log.y - 2 + bob, 3, 3);
      ctx.fillRect(log.x + 2, log.y - 2 + bob, 3, 3);
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D): void {
    for (const h of this.stage.hazards) {
      const period = h.period ?? 2.8;
      const phase = ((this.time / period) + (h.phase ?? 0)) % 1;
      if (h.kind === 'steam') {
        if (phase < 0.36) {
          ctx.fillStyle = `rgba(215, 210, 200, ${0.42 * (1 - phase / 0.36)})`;
          ctx.fillRect(h.x, h.y, h.w, h.h);
        }
      } else if (h.kind === 'chain') {
        ctx.fillStyle = '#4e4844';
        ctx.fillRect(h.x + 8, h.y, 10, h.h);
      } else if (h.kind === 'glitch') {
        ctx.fillStyle = `rgba(170, 48, 48, ${0.28 + Math.random() * 0.28})`;
        ctx.fillRect(h.x, h.y, h.w, h.h);
      } else {
        ctx.fillStyle = '#6c6862';
        for (let sx = h.x; sx < h.x + h.w; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, h.y + h.h);
          ctx.lineTo(sx + 7, h.y);
          ctx.lineTo(sx + 14, h.y + h.h);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  private drawBloodDecals(ctx: CanvasRenderingContext2D): void {
    for (const d of this.bloodDecals) {
      ctx.fillStyle = `rgba(110, 8, 16, ${d.alpha})`;
      ctx.fillRect(d.x, d.y, d.w, d.h);
      ctx.fillStyle = `rgba(165, 22, 30, ${d.alpha * 0.55})`;
      ctx.fillRect(d.x + 2, d.y, d.w * 0.6, 2);
    }
  }

  private drawBloodDrops(ctx: CanvasRenderingContext2D): void {
    for (const d of this.bloodDrops) {
      ctx.globalAlpha = Math.max(0, d.life / d.maxLife);
      ctx.fillStyle = d.color;
      ctx.fillRect(d.x - d.size * 0.5, d.y - d.size * 0.5, d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    const legacyIndex: Partial<Record<NfEnemyKind, number>> = {
      hollow_patient: 0,
      left_behind: 1,
      prisoner: 2,
      classmate: 3,
      furnace: 4,
      drowned: 5,
      remembered: 6,
    };
    const stalkers = this.sprites.nfEnemiesStalkers;
    const heavy = this.sprites.nfEnemiesHeavy;
    const acolytes = this.sprites.nfLuciferAcolyte;
    const warped = this.sprites.nfWarpedCreatures;
    const extraAnim = this.sprites.nfEnemiesExtra;
    const classDrown = this.sprites.nfClassmateDrowned;

    for (const e of this.enemies) {
      if (e.dead && e.deathTimer <= 0) continue;

      let frame: ExtractedFrame | undefined;
      let baseDh = e.h + 24;
      let usedDedicatedDeath = false;
      const walkStep = Math.floor(this.time * 7) % 2;

      if (e.kind === 'lucifer_acolyte' && acolytes.length >= 8) {
        const idx = e.dead
          ? 7
          : e.staggerTimer > 0.14
          ? 6
          : e.hitFlash > 0
          ? 5
          : e.channelTimer > 0.25
          ? 3
          : e.channelTimer > 0
          ? 4
          : e.windupTimer > 0
          ? 2
          : walkStep;
        frame = acolytes[idx];
        baseDh = 108;
        usedDedicatedDeath = true;
      } else if (e.kind === 'winged_horror' && warped.length >= 4) {
        const idx = e.lungeTimer > 0 ? 3 : e.windupTimer > 0 ? 2 : Math.floor(this.time * 6) % 2;
        frame = warped[idx];
        baseDh = 96;
      } else if (e.kind === 'bone_crawler' && warped.length >= 8) {
        const idx = e.dead ? 7 : e.lungeTimer > 0 || e.windupTimer > 0 ? 6 : 4 + walkStep;
        frame = warped[idx];
        baseDh = 74;
        usedDedicatedDeath = true;
      } else if (e.kind === 'classmate' && classDrown.length >= 4) {
        // 0=idle, 1=dashGlide, 2=clawLunge, 3=dissolveDeath
        const idx = e.dead ? 3 : e.lungeTimer > 0 ? 2 : e.windupTimer > 0 ? 1 : Math.abs(e.vx) > 40 ? 1 : 0;
        frame = classDrown[idx];
        baseDh = 86;
        usedDedicatedDeath = true;
      } else if ((e.kind === 'drowned' || e.kind === 'remembered') && classDrown.length >= 8) {
        // 4=walkSway, 5=lungingGrab, 6=hurtRecoil, 7=sinkingDeath
        const idx = e.dead ? 7 : e.staggerTimer > 0 || e.hitFlash > 0 ? 6 : e.lungeTimer > 0 || e.windupTimer > 0 ? 5 : 4;
        frame = classDrown[idx];
        baseDh = 88;
        usedDedicatedDeath = true;
      } else if ((e.kind === 'hollow_patient' || e.kind === 'left_behind')) {
        if (extraAnim.length >= 8 && (e.dead || e.hitFlash > 0 || e.staggerTimer > 0.1 || (e.lungeTimer > 0 && e.hp < e.maxHp * 0.55))) {
          // 4=leapRend, 5=howlStagger, 6=hurtRecoil, 7=crumpledDeath
          const idx = e.dead ? 7 : e.staggerTimer > 0.12 ? 5 : e.hitFlash > 0 ? 6 : 4;
          frame = extraAnim[idx];
          baseDh = 92;
          usedDedicatedDeath = true;
        } else if (e.kind === 'hollow_patient' && stalkers.length >= 4) {
          const idx = e.lungeTimer > 0 ? 3 : e.windupTimer > 0 ? 2 : e.frozen ? 0 : walkStep;
          frame = stalkers[idx];
          baseDh = 92;
        } else if (stalkers.length >= 8) {
          const idx = e.lungeTimer > 0 ? 7 : e.windupTimer > 0 ? 6 : 4 + walkStep;
          frame = stalkers[idx];
          baseDh = 88;
        }
      } else if ((e.kind === 'prisoner' || e.kind === 'furnace')) {
        if (extraAnim.length >= 4 && (e.dead || e.hitFlash > 0 || e.staggerTimer > 0.08 || (e.windupTimer > 0 && e.hp < e.maxHp * 0.6) || (e.lungeTimer > 0 && e.hp < e.maxHp * 0.6))) {
          // 0=overheadWindup, 1=chainCleave, 2=hurtSparks, 3=kneelDeath
          const idx = e.dead ? 3 : e.hitFlash > 0 || e.staggerTimer > 0.08 ? 2 : e.lungeTimer > 0 ? 1 : 0;
          frame = extraAnim[idx];
          baseDh = 108;
          usedDedicatedDeath = true;
        } else if (heavy.length >= 4) {
          const idx = e.lungeTimer > 0 ? 3 : e.windupTimer > 0 ? 2 : walkStep;
          frame = heavy[idx];
          baseDh = 104;
        }
      } else if (heavy.length >= 8) {
        const idx = e.lungeTimer > 0 ? 7 : e.windupTimer > 0 ? 6 : 4 + walkStep;
        frame = heavy[idx];
        baseDh = 68;
      } else {
        const li = legacyIndex[e.kind];
        if (li !== undefined) frame = this.sprites.nfEnemies[li];
      }

      const alpha = e.dead ? Math.max(0, e.deathTimer / 0.72) : e.vanishAlpha;
      ctx.save();
      ctx.globalAlpha = alpha;
      // Ground contact shadow (lighter for hovering creatures)
      ctx.fillStyle = e.kind === 'winged_horror' ? 'rgba(0,0,0,0.24)' : 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(
        e.x + e.w / 2,
        e.kind === 'winged_horror' ? this.stage.groundY - 2 : e.y + e.h + 1,
        e.w * 0.62,
        5,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Demonic acolyte windup crimson aura
      if (!e.dead && e.kind === 'lucifer_acolyte' && (e.windupTimer > 0 || e.channelTimer > 0)) {
        const ag = ctx.createRadialGradient(e.x + e.w / 2, e.y + e.h * 0.35, 8, e.x + e.w / 2, e.y + e.h * 0.35, 68);
        ag.addColorStop(0, 'rgba(255, 42, 74, 0.42)');
        ag.addColorStop(1, 'rgba(255, 20, 40, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(e.x + e.w / 2, e.y + e.h * 0.35, 68, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(e.x + e.w / 2, e.y + e.h);
      ctx.scale(e.facing, 1);
      if (e.dead && !usedDedicatedDeath) {
        ctx.rotate((1 - alpha) * 1.15);
      }
      if (frame && frame.w > 4) {
        const useCanvas = !e.dead && e.hitFlash > 0 && frame.flashCanvas ? frame.flashCanvas : frame.canvas;
        const dw = (frame.w / frame.h) * baseDh;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(useCanvas, -dw / 2, -baseDh, dw, baseDh);
      } else {
        ctx.fillStyle = e.hitFlash > 0 ? '#f0ece0' : '#4a4a50';
        ctx.fillRect(-e.w / 2, -e.h, e.w, e.h);
      }
      ctx.restore();

      if (!e.dead && e.hp < e.maxHp) {
        const bw = 42;
        const bx = e.x + e.w / 2 - bw / 2;
        const by = e.y - 26;
        ctx.fillStyle = 'rgba(10, 6, 8, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
        ctx.fillStyle = e.kind === 'lucifer_acolyte' ? '#e62e5c' : '#c4242c';
        ctx.fillRect(bx, by, Math.max(0, bw * (e.hp / e.maxHp)), 4);
      }
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D): void {
    const b = this.boss;
    if (!b) return;
    const bossExtra = this.sprites.nfBossExtra;
    const bossIdx =
      b.def.id === 'the_abandoned' ? 0 :
      b.def.id === 'the_keeper' ? 1 :
      b.def.id === 'the_consequence' ? 2 : 3;

    // Pick cohesive multi-frame dark-fantasy boss sheet + special phase attack & kneeling defeat frames
    let frame: ExtractedFrame | undefined;
    if (b.dead) {
      if (bossExtra.length >= 8) frame = bossExtra[bossIdx * 2 + 1];
      if (!frame) return;
    } else if (b.isAttacking && b.phase >= 2 && b.attackTimer > 0.08 && b.attackTimer < 0.34 && bossExtra.length >= 8) {
      frame = bossExtra[bossIdx * 2];
    } else {
      const motionIdx = b.isAttacking ? (b.attackTimer > 0.25 ? 2 : 3) : Math.floor(this.time * 4.5) % 2;
      const wardens = this.sprites.nfBossesWardens;
      const sovereigns = this.sprites.nfBossesSovereigns;

      if (b.def.id === 'the_abandoned' && wardens.length >= 4) {
        frame = wardens[motionIdx];
      } else if (b.def.id === 'the_keeper' && wardens.length >= 8) {
        frame = wardens[4 + motionIdx];
      } else if (b.def.id === 'the_consequence' && sovereigns.length >= 4) {
        frame = sovereigns[motionIdx];
      } else if (b.def.id === 'the_final_judge' && sovereigns.length >= 8) {
        frame = sovereigns[4 + motionIdx];
      } else {
        let frameIdx = 6;
        if (b.def.id === 'the_abandoned') frameIdx = b.isAttacking ? 1 : 0;
        else if (b.def.id === 'the_keeper') frameIdx = b.isAttacking ? 3 : 2;
        else if (b.def.id === 'the_consequence') frameIdx = b.isAttacking ? 5 : 4;
        frame = this.sprites.nfBosses[frameIdx];
      }
    }

    ctx.save();
    // Menacing crimson shadow pool under boss
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.ellipse(b.x + b.w / 2, b.y + b.h + 2, 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Attack telegraph crimson aura
    if (!b.dead && b.isAttacking && b.attackTimer > 0.22) {
      const aura = ctx.createRadialGradient(
        b.x + b.w / 2,
        b.y + b.h * 0.45,
        12,
        b.x + b.w / 2,
        b.y + b.h * 0.45,
        b.phase >= 2 ? 142 : 118
      );
      aura.addColorStop(0, b.phase >= 2 ? 'rgba(255, 86, 52, 0.46)' : 'rgba(220, 42, 48, 0.36)');
      aura.addColorStop(1, 'rgba(220, 42, 48, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, b.y + b.h * 0.45, b.phase >= 2 ? 142 : 118, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(b.x + b.w / 2, b.y + b.h);
    ctx.scale(b.facing, 1);
    if (b.dead) ctx.globalAlpha = 0.85;
    if (frame && frame.w > 4) {
      const useCanvas = !b.dead && b.hitFlash > 0 && frame.flashCanvas ? frame.flashCanvas : frame.canvas;
      const dh = b.def.id === 'the_final_judge' ? 196 : 162;
      const dw = (frame.w / frame.h) * dh;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(useCanvas, -dw / 2, -dh, dw, dh);
    } else {
      ctx.fillStyle = '#3a2222';
      ctx.fillRect(-b.w / 2, -b.h, b.w, b.h);
    }
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) return;
    const psych = PSYCH_PROFILES[this.stage.psychStage];
    const moving = Math.abs(this.pvx) > 12 && this.onGround;
    const running = Math.abs(this.pvx) > 210 && this.onGround;
    const loco = this.sprites.heroV2Locomotion;
    const acts = this.sprites.heroV2Actions;
    const inter = this.sprites.heroV2Interact;
    const idleFluid = this.sprites.heroIdleFluid;
    const jumpFluid = this.sprites.heroJumpFluid;
    const combos = this.sprites.heroCombatCombos;
    const staff = this.sprites.luciferStaff;
    const resActive = this.soulResonanceTimer > 0;
    const isHurt = this.invulnTimer > 0.72;
    const isCrouching = this.onGround && !moving && (this.keys.has('KeyS') || this.keys.has('ArrowDown'));

    let frame: ExtractedFrame | undefined;
    if (this.climbing && inter.length >= 2) {
      frame = inter[Math.floor(this.time * 7) % 2];
    } else if (isHurt && inter[6]) {
      frame = inter[6];
    } else if (this.attackTimer > 0) {
      if (this.activeWeaponId === 'lucifer_staff' && staff.length >= 8) {
        frame = this.attackTimer > 0.28 ? staff[4] : this.attackTimer > 0.18 ? staff[5] : this.attackTimer > 0.1 ? staff[6] : staff[7];
      } else if (resActive && combos.length >= 8) {
        frame = this.attackTimer > 0.22 ? combos[0] : this.attackTimer > 0.08 ? combos[6] : combos[7];
      } else if (!this.onGround && this.pvy > 120 && combos[3]) {
        frame = combos[3]; // Air plunge!
      } else if (combos.length >= 8) {
        frame = this.attackTimer > 0.24 ? combos[0] : this.attackTimer < 0.07 ? combos[7] : combos[this.comboStep === 0 ? 1 : this.comboStep === 1 ? 0 : 2];
      } else {
        frame = acts[6] ?? this.sprites.hero[7];
      }
    } else if (this.parryTimer > 0 && combos.length >= 6) {
      frame = this.counterReadyTimer > 0 ? combos[5] : combos[4];
    } else if (this.dashTimer > 0 && acts[4]) {
      frame = acts[4];
    } else if (isCrouching && inter[2]) {
      frame = inter[2];
    } else if (!this.onGround) {
      if (jumpFluid.length >= 4) {
        frame = this.pvy < -220 ? jumpFluid[0] : this.pvy < -40 ? jumpFluid[1] : this.pvy < 120 ? jumpFluid[2] : jumpFluid[3];
      } else {
        frame = this.pvy < 0 ? (acts[2] ?? this.sprites.hero[4]) : (acts[3] ?? this.sprites.hero[5]);
      }
    } else if (moving) {
      if (loco.length >= 8 && running) {
        frame = loco[4 + (Math.floor(this.time * 12) % 4)];
      } else if (loco.length >= 4) {
        frame = loco[Math.floor(this.time * 9) % 4];
      } else {
        const walkFrames = this.sprites.heroWalk.length >= 2 ? this.sprites.heroWalk : [this.sprites.hero[1], this.sprites.hero[2]];
        frame = walkFrames[Math.floor(this.time * 10) % walkFrames.length];
      }
    } else if (this.activeWeaponId === 'lucifer_staff' && staff[1]) {
      frame = staff[1];
    } else if (idleFluid.length >= 4 && Math.floor(this.time * 1.4) % 4 !== 0) {
      frame = idleFluid[Math.floor(this.time * 3.5) % 4];
    } else {
      frame = Math.floor(this.time * 1.1) % 6 === 0 ? (acts[0] ?? acts[1]) : (acts[1] ?? acts[0] ?? this.sprites.hero[0]);
    }

    ctx.save();
    if (this.onGround) {
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.beginPath();
      ctx.ellipse(this.px + this.pw / 2, this.py + this.ph + 1, 18, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const lanternGlow = ctx.createRadialGradient(
      this.px + this.pw / 2 + this.facing * 8,
      this.py + this.ph - 24,
      4,
      this.px + this.pw / 2 + this.facing * 8,
      this.py + this.ph - 24,
      resActive ? 112 : 78
    );
    lanternGlow.addColorStop(0, resActive ? 'rgba(220, 48, 86, 0.36)' : 'rgba(215, 165, 95, 0.18)');
    lanternGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lanternGlow;
    ctx.beginPath();
    ctx.arc(this.px + this.pw / 2 + this.facing * 8, this.py + this.ph - 24, resActive ? 112 : 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(this.px + this.pw / 2, this.py + this.ph);
    ctx.scale(this.facing, 1);
    ctx.rotate(psych.postureLean);

    if (frame && frame.w > 4) {
      const dh = isCrouching ? 56 : 66;
      const dw = (frame.w / frame.h) * dh;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame.canvas, -dw / 2, -dh, dw, dh);
    } else {
      ctx.fillStyle = '#24262b';
      ctx.fillRect(-12, -44, 24, 44);
    }

    // Animated Part I slash VFX overlay + crisp arc fallback
    if (this.attackTimer > 0.05) {
      const slashFrames = this.sprites.slashVfx;
      const sFrame = slashFrames.length >= 4
        ? slashFrames[resActive ? 6 : Math.min(3, this.comboStep)]
        : undefined;
      if (sFrame && sFrame.w > 4) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, this.attackTimer * 4.5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sFrame.canvas, 6, -58, resActive ? 74 : 60, resActive ? 64 : 52);
        ctx.restore();
      }
      ctx.strokeStyle = resActive ? '#ff3a5c' : this.counterReadyTimer > 0 ? '#f7d87a' : this.activeWeaponId === 'lucifer_staff' ? '#ff7c4d' : '#dfd8ca';
      ctx.lineWidth = resActive || this.counterReadyTimer > 0 ? 6.5 : 4.2;
      ctx.beginPath();
      ctx.arc(22, -28, resActive ? 54 : this.counterReadyTimer > 0 ? 46 : 38, -1.0, 1.0);
      ctx.stroke();
    }

    // Parry stance shield crescent
    if (this.parryTimer > 0) {
      ctx.strokeStyle = 'rgba(245, 212, 122, 0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(16, -30, 30, -1.1, 1.1);
      ctx.stroke();
    }
    ctx.restore();

    // Expanding parry/perfect-dodge chromatic aberration shockwave ring & floating text
    if (this.parryRingTimer > 0) {
      const p = 1 - this.parryRingTimer / 0.42;
      const t = 1 - p;
      const rx = this.px + this.pw / 2;
      const ry = this.py + this.ph * 0.45;
      const r = 18 + p * 108;
      const split = t * 9;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineWidth = Math.max(1.5, 4.5 * t);
      ctx.strokeStyle = `rgba(255, 56, 86, ${0.8 * t})`;
      ctx.beginPath();
      ctx.arc(rx - split, ry, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(60, 224, 255, ${0.8 * t})`;
      ctx.beginPath();
      ctx.arc(rx + split, ry, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(245, 212, 122, ${0.95 * t})`;
      ctx.lineWidth = Math.max(1, 3.2 * t);
      ctx.beginPath();
      ctx.arc(rx, ry, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.counterText) {
      ctx.save();
      ctx.font = 'bold 18px "Cinzel", "Cairo", sans-serif';
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.max(0, Math.min(1, this.counterText.life * 2));
      ctx.fillStyle = '#080608';
      ctx.fillText(this.counterText.text, this.counterText.x + 1, this.counterText.y + 1);
      ctx.fillStyle = this.counterText.color;
      ctx.fillText(this.counterText.text, this.counterText.x, this.counterText.y);
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const pr of this.projectiles) {
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawWeather(ctx: CanvasRenderingContext2D): void {
    if (this.stage.weather === 'rain' || this.stage.weather === 'redRain') {
      ctx.strokeStyle =
        this.stage.weather === 'redRain'
          ? 'rgba(175, 48, 52, 0.34)'
          : 'rgba(165, 185, 210, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const r of this.rainDrops) {
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
      }
      ctx.stroke();
    } else if (this.stage.weather === 'embers') {
      ctx.fillStyle = 'rgba(225, 110, 60, 0.55)';
      for (let i = 0; i < 24; i++) {
        const ex = (i * 64 + this.time * 28) % VIRTUAL_W;
        const ey = (VIRTUAL_H - ((this.time * 42 + i * 51) % VIRTUAL_H));
        ctx.fillRect(ex, ey, 3, 3);
      }
    }
  }

  private emitSnapshot(): void {
    const lang = this.settings.language;
    const near = this.phase === 'playing' ? this.findNearbyInteract() : null;
    let promptHint: NfSnapshot['promptHint'] = null;
    const glyphs = getInputGlyphs(this.inputDevice);
    if (near) {
      if (near.type === 'log') {
        const log = near.item as AudioLogDef;
        promptHint = { label: lang === 'ar' ? log.titleAr : log.titleEn, key: glyphs.interact };
      } else {
        const it = near.item as NfStageDef['interactables'][number];
        promptHint = { label: lang === 'ar' ? it.labelAr : it.labelEn, key: glyphs.interact };
      }
    }

    const totalLogs = NF_AUDIO_LOGS.length;
    const collectedLogs = this.save.collectedAudioLogs.length;

    const openingLines = (() => {
      if (this.phase !== 'opening_black') return [];
      const frags = lang === 'ar' ? NF_POST_ENDING_GATE.introFragmentsAr : NF_POST_ENDING_GATE.introFragmentsEn;
      const idx = Math.min(frags.length - 1, Math.floor((this.openingTimer / 7.6) * frags.length));
      return frags.slice(0, idx + 1);
    })();

    this.onSnapshot({
      phase: this.phase,
      stageId: this.stage.id,
      stageIndex: this.stage.index,
      stageTitle: lang === 'ar' ? this.stage.titleAr : this.stage.titleEn,
      stageSubtitle: lang === 'ar' ? this.stage.subtitleAr : this.stage.subtitleEn,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      psychCaption: this.psychCaption,
      psychCaptionAlpha: this.psychCaptionTimer > 0 ? Math.min(1, this.psychCaptionTimer / 0.8) : 0,
      bannerText: this.bannerTimer > 0 ? (lang === 'ar' ? this.stage.titleAr : this.stage.titleEn) : null,
      bannerSub: this.bannerTimer > 0 ? (lang === 'ar' ? this.stage.subtitleAr : this.stage.subtitleEn) : null,
      bannerAlpha: this.bannerTimer > 0 ? Math.min(1, this.bannerTimer / 0.9) : 0,
      promptHint,
      boss:
        this.ritualState.inUnderground && this.ritualState.lucifer.active && !this.ritualState.lucifer.defeated
          ? {
              id: 'lucifer_abyss',
              name: lang === 'ar' ? 'لوسيفر · تيس الهاوية' : 'LUCIFER · GOAT OF THE ABYSS',
              hp: Math.max(0, Math.round(this.ritualState.lucifer.hp)),
              maxHp: this.ritualState.lucifer.maxHp,
              phase: this.ritualState.lucifer.phase,
              maxPhases: 3,
            }
          : this.boss && this.boss.active && !this.boss.dead
          ? {
              id: this.boss.def.id,
              name: lang === 'ar' ? this.boss.def.nameAr : this.boss.def.nameEn,
              hp: Math.max(0, Math.round(this.boss.hp)),
              maxHp: this.boss.def.maxHp,
              phase: this.boss.phase,
              maxPhases: this.boss.def.phases,
            }
          : null,
      activeScene: this.activeScene ? { ...this.activeScene } : null,
      activeAudioLog: this.activeAudioLog,
      collectedLogsCount: collectedLogs,
      collectedAudioLogIds: [...this.save.collectedAudioLogs],
      totalLogsCount: totalLogs,
      flashQuote: this.flashQuote,
      openingLines,
      endingStep: this.endingStep,
      glitchIntensity: this.glitchIntensity,
      toastText: this.toastText,
      unlockedStages: this.save.unlockedStages,
      lang,
      muted: this.settings.muted,
      isElevatorMessage: this.elevatorMsg,
      puzzleHint: this.puzzleHint,
      controllerConnected: this.controllerConnected,
      inputDevice: this.inputDevice,
      counterReady: this.counterReadyTimer > 0,
      parryActive: this.parryTimer > 0,
      ghostHp: Math.round(this.ghostHp),
      soul: Math.round(this.soul),
      maxSoul: this.maxSoul,
      soulPct: Math.round((this.soul / Math.max(1, this.maxSoul)) * 100),
      soulsCollected: this.soulsCollected,
      unlockedWeapons: [...NF_WEAPONS_ORDER],
      activeWeaponId: this.activeWeaponId,
      soulResonanceActive: this.soulResonanceTimer > 0,
      soulResonanceRatio: Math.max(0, Math.min(1, this.soulResonanceTimer / this.soulResonanceDuration)),
      resonanceAvailable: this.soul >= this.maxSoul && this.soulResonanceTimer <= 0,
      infernalEnergyReady: this.soul >= this.maxSoul,
      infernalSoulsReady: this.soulsCollected >= (this.save.worldFlags?.hasAbyssalHorn ? ABYSSAL_HORN_RELIC.staffSoulCost : NF_INFERNAL_SOUL_COST),
      infernalReady: this.soul >= this.maxSoul && this.soulsCollected >= (this.save.worldFlags?.hasAbyssalHorn ? ABYSSAL_HORN_RELIC.staffSoulCost : NF_INFERNAL_SOUL_COST),
      infernalSoulCost: this.save.worldFlags?.hasAbyssalHorn ? ABYSSAL_HORN_RELIC.staffSoulCost : NF_INFERNAL_SOUL_COST,
      infernalEnergyCostPct: NF_INFERNAL_ENERGY_COST_PCT,
      canMend: this.soulsCollected >= NF_MEND_SOUL_COST && this.hp < this.maxHp,
      comboCount: this.comboCount,
      comboRank:
        this.comboCount >= 10
          ? 'transcendent'
          : this.comboCount >= 6
          ? 'unbroken'
          : this.comboCount >= 4
          ? 'fierce'
          : this.comboCount >= 2
          ? 'steady'
          : null,
      stageMap: {
        areaWidth: this.stage.width,
        playerX: this.px,
        exitX: this.stage.exitX,
        bossX: this.boss && !this.boss.dead ? this.boss.x : null,
        logs: this.stage.audioLogs.map((l) => ({
          x: l.x,
          collected: this.save.collectedAudioLogs.includes(l.id),
        })),
        chests: this.chests.map((c) => ({ x: c.x, opened: c.opened })),
        secrets: (this.stage.secretRooms ?? []).map((sr) => ({ x: sr.x + sr.w / 2 })),
      },
      inUnderground: this.ritualState.inUnderground,
      undergroundTitle: this.ritualState.inUnderground && UNDERGROUND_ZONES[this.stage.id]
        ? (lang === 'ar' ? UNDERGROUND_ZONES[this.stage.id]!.labelAr : UNDERGROUND_ZONES[this.stage.id]!.labelEn)
        : null,
      ritualPhase: this.ritualState.inUnderground && UNDERGROUND_ZONES[this.stage.id]?.hasRitual ? this.ritualState.phase : null,
      hasAbyssalHorn: Boolean(this.save.worldFlags?.hasAbyssalHorn),
      relicBanner:
        this.relicBannerTimer > 0
          ? {
              title: lang === 'ar' ? ABYSSAL_HORN_RELIC.nameAr : ABYSSAL_HORN_RELIC.nameEn,
              perk: lang === 'ar' ? ABYSSAL_HORN_RELIC.perkAr : ABYSSAL_HORN_RELIC.perkEn,
              lore: lang === 'ar' ? ABYSSAL_HORN_RELIC.loreAr : ABYSSAL_HORN_RELIC.loreEn,
            }
          : null,
    });
  }

  private spawnDamageNumber(x: number, y: number, amount: number, crit: boolean): void {
    if (this.damageNumbers.length >= 24) this.damageNumbers.shift();
    this.damageNumbers.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vy: crit ? -96 : -68,
      text: crit ? `${amount}!` : `${amount}`,
      color: crit ? '#f7d57e' : '#f0e2d6',
      life: 0.78,
      maxLife: 0.78,
      crit,
    });
  }

  private drawDamageNumbers(ctx: CanvasRenderingContext2D): void {
    if (this.damageNumbers.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    for (const dn of this.damageNumbers) {
      const a = Math.max(0, Math.min(1, dn.life / dn.maxLife));
      ctx.globalAlpha = a;
      ctx.font = dn.crit ? 'bold 20px "Cinzel", Georgia, serif' : 'bold 15px monospace';
      ctx.fillStyle = '#080507';
      ctx.fillText(dn.text, dn.x + 1.5, dn.y + 1.5);
      ctx.fillStyle = dn.color;
      ctx.fillText(dn.text, dn.x, dn.y);
    }
    ctx.restore();
  }

  /** Subtle diegetic stone trapdoor/archway leading down to selective underground chambers (NO quest marker!) */
  private drawUndergroundEntrance(ctx: CanvasRenderingContext2D): void {
    const ug = UNDERGROUND_ZONES[this.stage.id];
    if (!ug) return;
    const x = ug.entranceX;
    const gy = ug.entranceY;
    ctx.save();
    // Carved gothic recessed arch
    ctx.fillStyle = '#070609';
    ctx.beginPath();
    ctx.moveTo(x - 28, gy);
    ctx.lineTo(x - 28, gy - 54);
    ctx.quadraticCurveTo(x, gy - 92, x + 28, gy - 54);
    ctx.lineTo(x + 28, gy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 92, 68, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle flicker of crimson candlelight spilling up from below
    const pulse = 0.22 + Math.sin(this.time * 4.2) * 0.08;
    const g = ctx.createRadialGradient(x, gy - 14, 4, x, gy - 26, 62);
    g.addColorStop(0, ug.hasRitual ? `rgba(196, 36, 44, ${pulse})` : `rgba(196, 134, 62, ${pulse * 0.85})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 64, gy - 90, 128, 92);

    // Cracked descending steps
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 0 ? '#1b171b' : '#110e12';
      ctx.fillRect(x - 20 + i * 4, gy - 6 - i * 8, 40 - i * 8, 5);
    }
    ctx.restore();
  }

  /** Renders underground catacomb / ritual sanctum, animated stone door, cultists, Lucifer boss & relic drop */
  private drawUndergroundWorld(
    ctx: CanvasRenderingContext2D,
    ug: NonNullable<(typeof UNDERGROUND_ZONES)[SecretStageId]>
  ): void {
    const gy = ug.groundY;
    // Flagstone underground floor
    const tileImg = this.sprites.groundTilesGothic;
    if (tileImg && tileImg.complete && tileImg.naturalWidth > 0) {
      const tw = 96;
      for (let tx = 0; tx < ug.width; tx += tw) {
        ctx.drawImage(tileImg, 0, 0, Math.min(256, tileImg.naturalWidth / 4), Math.min(256, tileImg.naturalHeight / 2), tx, gy, tw, 180);
      }
    } else {
      ctx.fillStyle = '#121015';
      ctx.fillRect(0, gy, ug.width, 180);
    }
    ctx.fillStyle = 'rgba(20, 12, 16, 0.52)';
    ctx.fillRect(0, gy, ug.width, 180);

    // Return gothic arched doorway with animated sliding stone slab
    const ex = ug.exitX;
    ctx.save();
    ctx.fillStyle = '#070509';
    ctx.beginPath();
    ctx.moveTo(ex - 28, gy);
    ctx.lineTo(ex - 28, gy - 54);
    ctx.quadraticCurveTo(ex, gy - 102, ex + 28, gy - 54);
    ctx.lineTo(ex + 28, gy);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    const slabH = Math.round(92 * (1 - this.ritualState.doorOpenRatio));
    if (slabH > 2) {
      const slabGrad = ctx.createLinearGradient(ex - 28, gy - 90, ex + 28, gy);
      slabGrad.addColorStop(0, '#3a343b');
      slabGrad.addColorStop(1, '#1e1a20');
      ctx.fillStyle = slabGrad;
      ctx.fillRect(ex - 28, gy - 94, 56, slabH);
    } else {
      // Soft amber light filtering down from the surface entrance
      const surfaceGlow = ctx.createLinearGradient(ex, gy - 88, ex, gy);
      surfaceGlow.addColorStop(0, 'rgba(218, 174, 108, 0.24)');
      surfaceGlow.addColorStop(1, 'rgba(218, 174, 108, 0.02)');
      ctx.fillStyle = surfaceGlow;
      ctx.fillRect(ex - 28, gy - 90, 56, 90);
    }
    ctx.restore();
    // Carved stone voussoir arch frame
    ctx.strokeStyle = 'rgba(138, 112, 86, 0.58)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ex - 29, gy);
    ctx.lineTo(ex - 29, gy - 54);
    ctx.quadraticCurveTo(ex, gy - 104, ex + 29, gy - 54);
    ctx.lineTo(ex + 29, gy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 182, 128, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ex - 25, gy);
    ctx.lineTo(ex - 25, gy - 53);
    ctx.quadraticCurveTo(ex, gy - 98, ex + 25, gy - 53);
    ctx.lineTo(ex + 25, gy);
    ctx.stroke();
    ctx.restore();

    if (!this.ritualState.lucifer.active && Math.abs(this.px + this.pw * 0.5 - ex) < 92) {
      const prompt = this.settings.language === 'ar' ? '[E] صعود' : '[E] ASCEND';
      ctx.save();
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8, 6, 10, 0.84)';
      ctx.fillRect(ex - 42, gy - 122, 84, 20);
      ctx.strokeStyle = 'rgba(202, 158, 102, 0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ex - 42, gy - 122, 84, 20);
      ctx.fillStyle = '#efe2c8';
      ctx.fillText(prompt, ex, gy - 108);
      ctx.restore();
    }

    if (!ug.hasRitual) {
      // Quiet atmospheric catacomb lore brazier & faint ash wisps
      const altarX = ug.width * 0.55;
      const glow = ctx.createRadialGradient(altarX, gy - 28, 6, altarX, gy - 28, 130);
      glow.addColorStop(0, 'rgba(220, 138, 64, 0.35)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(altarX - 130, gy - 150, 260, 160);
      return;
    }

    const rs = this.ritualState;
    const cx = rs.centerX;

    // 1. Engraved glowing ritual pentagram on the sanctum floor
    const pAlpha = rs.phase === 'completed_defeated' ? 0.14 : 0.24 + rs.intensity * 0.72;
    const pRadius = 148 + (rs.phase === 'summoning' ? Math.sin(this.time * 18) * 14 : 0);
    ctx.save();
    ctx.translate(cx, gy - 2);
    ctx.scale(1, 0.22);
    ctx.strokeStyle = `rgba(224, 52, 56, ${pAlpha})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, pRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const ang = ((i * 2) % 5) * ((Math.PI * 2) / 5) - Math.PI / 2 + this.time * (0.18 + rs.intensity * 0.9);
      const px = Math.cos(ang) * pRadius * 0.92;
      const py = Math.sin(ang) * pRadius * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Vertical summoning energy column during 15s culmination
    if (rs.phase === 'summoning' || rs.intensity > 0.6) {
      const beamAlpha = rs.phase === 'summoning' ? 0.48 : (rs.intensity - 0.6) * 0.65;
      const bg = ctx.createLinearGradient(cx - 120, 0, cx + 120, 0);
      bg.addColorStop(0, 'rgba(180, 18, 28, 0)');
      bg.addColorStop(0.5, `rgba(228, 46, 52, ${beamAlpha})`);
      bg.addColorStop(1, 'rgba(180, 18, 28, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(cx - 120, 0, 240, gy);
    }

    // 2. Cultists rendered from crisp nf_ritual_cultists.png
    const cultFrames = this.sprites.nfRitualCultists;
    for (const c of rs.cultists) {
      if (!c.alive) continue;
      const fx = cx + c.offsetX;
      const fy = gy + c.offsetY;
      const frame = cultFrames[c.frame] ?? cultFrames[0];
      if (frame && frame.w > 4) {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.scale(c.facing, 1);
        const h = 84;
        const w = (frame.w / frame.h) * h;
        ctx.drawImage(c.hitFlash > 0 && frame.flashCanvas ? frame.flashCanvas : frame.canvas, -w / 2, -h, w, h);
        ctx.restore();
      } else {
        ctx.fillStyle = c.hitFlash > 0 ? '#f0d8c8' : '#2a1c20';
        ctx.fillRect(fx - 16, fy - 72, 32, 72);
      }
    }

    // 3. Lucifer's active floor pentagram hazard telegraphs
    const boss = rs.lucifer;
    for (const hz of boss.pentagrams) {
      const detonated = hz.timer >= hz.telegraphDuration;
      ctx.save();
      const warnPct = Math.min(1, hz.timer / hz.telegraphDuration);
      ctx.fillStyle = detonated ? 'rgba(240, 56, 48, 0.52)' : `rgba(188, 28, 36, ${0.14 + warnPct * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(hz.x, hz.y, hz.radius, hz.radius * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = detonated ? '#ff9d7a' : '#e04248';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      if (detonated) {
        const col = ctx.createLinearGradient(hz.x - hz.radius * 0.7, 0, hz.x + hz.radius * 0.7, 0);
        col.addColorStop(0, 'rgba(200,24,28,0)');
        col.addColorStop(0.5, 'rgba(255,112,72,0.72)');
        col.addColorStop(1, 'rgba(200,24,28,0)');
        ctx.fillStyle = col;
        ctx.fillRect(hz.x - hz.radius * 0.7, hz.y - 260, hz.radius * 1.4, 260);
      }
      ctx.restore();
    }

    // 4. Lucifer, The Goat of the Abyss (8 custom frames!)
    if (boss.active && !boss.defeated) {
      const lucFrames = this.sprites.nfLuciferBoss;
      const frame = lucFrames[boss.spriteFrame] ?? lucFrames[1] ?? lucFrames[0];
      ctx.save();
      // Subtle dark abyssal aura beneath Lucifer
      const aura = ctx.createRadialGradient(boss.x, boss.y - 78, 12, boss.x, boss.y - 78, 128);
      aura.addColorStop(0, boss.phase === 3 ? 'rgba(220, 32, 38, 0.36)' : 'rgba(148, 18, 28, 0.26)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(boss.x - 130, boss.y - 210, 260, 220);

      if (boss.move === 'death') {
        ctx.globalAlpha = Math.max(0, 1 - boss.deathTimer / 1.55);
      }
      ctx.translate(boss.x, boss.y);
      ctx.scale(boss.facing, 1);
      if (frame && frame.w > 4) {
        const h = 186;
        const w = (frame.w / frame.h) * h;
        const src = boss.hitFlash > 0 && frame.flashCanvas ? frame.flashCanvas : frame.canvas;
        ctx.drawImage(src, -w / 2, -h, w, h);
      } else {
        ctx.fillStyle = boss.hitFlash > 0 ? '#f4e4d4' : '#3a1418';
        ctx.fillRect(-38, -158, 76, 158);
      }
      ctx.restore();
    }

    // 5. Unique reward drop: Sigil of the Abyssal Horn
    if (rs.relicDropped && !rs.relicCollected) {
      const bob = Math.sin(this.time * 3.8) * 6;
      const rx = rs.relicX;
      const ry = rs.relicY + bob;
      ctx.save();
      const rg = ctx.createRadialGradient(rx, ry, 4, rx, ry, 48);
      rg.addColorStop(0, 'rgba(232, 168, 86, 0.72)');
      rg.addColorStop(0.55, 'rgba(186, 38, 42, 0.32)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, 48, 0, Math.PI * 2);
      ctx.fill();
      const relicFrame = this.sprites.nfRelicAbyssalHorn;
      if (relicFrame && relicFrame.w > 4) {
        ctx.drawImage(relicFrame.canvas, rx - 26, ry - 26, 52, 52);
      } else {
        ctx.fillStyle = '#e6b872';
        ctx.beginPath();
        ctx.arc(rx, ry, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('gamepadconnected', this.handlePadConnect);
    window.removeEventListener('gamepaddisconnected', this.handlePadDisconnect);
    this.unsubSprites();
    this.audio.dispose();
  }
}
