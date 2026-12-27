import type { AreaId, Language, Rect } from '../types';
import type { MusicThemeId } from '../soundtrack';

export type SecretStageId =
  | 'nf_awakening'
  | 'nf_left_behind'
  | 'nf_no_escape'
  | 'nf_child'
  | 'nf_created'
  | 'nf_drowned'
  | 'nf_everyone'
  | 'nf_no_forgiveness';

export type PsychStageId =
  | 'denial'
  | 'resentment'
  | 'anger'
  | 'fracture'
  | 'confrontation'
  | 'grief'
  | 'exhaustion'
  | 'confession';

export type NfCharacterId =
  | 'kareem'
  | 'mara'
  | 'witness'
  | 'child'
  | 'keeper'
  | 'mother_echo'
  | 'final_judge'
  | 'abandoned'
  | 'consequence'
  | 'last_memory'
  | 'unknown'
  | 'narrator';

export type NfEnemyKind =
  | 'hollow_patient'
  | 'left_behind'
  | 'prisoner'
  | 'classmate'
  | 'furnace'
  | 'drowned'
  | 'remembered'
  | 'lucifer_acolyte'
  | 'winged_horror'
  | 'bone_crawler';

export type NfBossId =
  | 'the_abandoned'
  | 'the_keeper'
  | 'the_consequence'
  | 'echo_denial'
  | 'echo_wrath'
  | 'echo_despair'
  | 'the_final_judge'
  | 'lucifer_abyss';

export interface SecretDigitDef {
  id: string;
  orderIndex: number; // 1..8 fixed inferable sequence
  orderNumeral: string; // I..VIII
  digit: string; // single digit '0'..'9'
  areaId: AreaId;
  x: number;
  y: number;
  clueKind: 'clock' | 'engraving' | 'monitor' | 'letter' | 'secretWall' | 'pillar' | 'highLedge' | 'flicker';
  flicker?: boolean;
  hintEn: string;
  hintAr: string;
}

export type ChoiceTone = 'defensive' | 'angry' | 'honest' | 'vulnerable' | 'cold';

export interface DialogueChoiceOption {
  id: string;
  tone: ChoiceTone;
  en: string;
  ar: string;
  replySpeaker: NfCharacterId;
  replyEn: string;
  replyAr: string;
}

export interface NfDialogueLine {
  speaker: NfCharacterId;
  en: string;
  ar: string;
  /** Optional pose hint for live actor rendering */
  pose?: 'idle' | 'talk' | 'cold' | 'tired' | 'reach' | 'bow' | 'glitch' | 'turn' | 'point';
  /** Intentional silence beat (pauses music briefly & dims border) */
  silence?: boolean;
  /** Brief loss-of-control trigger (wall-strike / camera zoom / shudder) */
  lossOfControl?: 'wallHit' | 'shudder' | 'refuseMove';
  /** Optional branching choice presented right after this line */
  choices?: DialogueChoiceOption[];
}

export interface NfSceneDef {
  id: string;
  titleEn: string;
  titleAr: string;
  lines: NfDialogueLine[];
  /** Optional ending cue */
  isEndingConfession?: boolean;
  isOpeningHospital?: boolean;
}

export interface AudioLogDef {
  id: string;
  stageId: SecretStageId;
  x: number;
  y: number;
  titleEn: string;
  titleAr: string;
  speaker: NfCharacterId;
  durationLabel: string;
  transcriptEn: string;
  transcriptAr: string;
  cutShort?: boolean;
}

export interface PsychProfile {
  id: PsychStageId;
  order: number;
  /** Visual tint wash applied very subtly */
  tintRgba: string;
  /** Hero walk speed multiplier (subtly slower in exhaustion/grief, sharper in anger) */
  speedMult: number;
  /** Subtle posture lean radians (0 upright, positive hunched) */
  postureLean: number;
  /** Subtle camera zoom bias */
  zoomBias: number;
  /** Subtle glitch pulse chance (low, dramatic only) */
  glitchRate: number;
  /** Vignette strength 0.35..0.72 */
  vignette: number;
  /** Transition caption flashed softly when entering the stage */
  captionEn: string;
  captionAr: string;
}

export interface NfPlatformDef extends Rect {
  kind: 'concrete' | 'tile' | 'steel' | 'wood' | 'stone' | 'catwalk' | 'floating' | 'stairs' | 'crumble' | 'conveyor';
  oneWay?: boolean;
  /** Horizontal conveyor belt push px/s */
  conveyorVx?: number;
  /** Collapses shortly after landing */
  crumble?: boolean;
  /** Moving elevator / lift vertical or horizontal range */
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  movePeriod?: number;
  /** Sealed electronic/prison gate tied to puzzle id */
  gateId?: string;
  /** Closed during boss fight */
  bossGate?: boolean;
}

export interface NfLadderDef {
  id: string;
  x: number;
  y: number;
  h: number;
}

export interface NfInteractDef {
  id: string;
  kind:
    | 'mirror'
    | 'generator'
    | 'lever'
    | 'elevator'
    | 'photo'
    | 'chalkboard'
    | 'pump'
    | 'phone'
    | 'clock'
    | 'door'
    | 'npc'
    | 'wallText';
  x: number;
  y: number;
  w: number;
  h: number;
  labelEn: string;
  labelAr: string;
  /** Gate unlocked when activated */
  unlocksGateId?: string;
  /** Scene triggered on interaction */
  sceneId?: string;
  /** Character rendered for npc interactables */
  character?: NfCharacterId;
  /** Optional wall text shown on revisit ("World That Remembers") */
  revisitTextEn?: string;
  revisitTextAr?: string;
  /** Sequence number for school chalkboard memory-order puzzle */
  puzzleGroup?: string;
  puzzleOrder?: number;
  /** Optional destination Y for elevators or portal finish */
  isStageExit?: boolean;
}

export interface NfHazardDef extends Rect {
  kind: 'steam' | 'chain' | 'water' | 'spikes' | 'glitch';
  period?: number;
  phase?: number;
  damage: number;
}

export interface NfEnemySpawn {
  id: string;
  kind: NfEnemyKind;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
}

export interface NfBossDef {
  id: NfBossId;
  nameEn: string;
  nameAr: string;
  spawnX: number;
  spawnY: number;
  arenaMinX: number;
  arenaMaxX: number;
  triggerX: number;
  maxHp: number;
  phases: number;
  preSceneId?: string;
  postSceneId?: string;
}

export interface NfBackgroundFigureDef {
  id: string;
  character: NfCharacterId;
  x: number;
  y: number;
  vanishOnLook: boolean;
  /** Only appears if player reached or revisited a stage flag */
  onlyOnRevisit?: boolean;
}

export type NfDemonicPropKind =
  | 'saint_statue'
  | 'sacrificial_altar'
  | 'bone_arch'
  | 'gibbet_cage'
  | 'infernal_gate'
  | 'ritual_brazier'
  | 'reliquary_shrine'
  | 'crimson_banner'
  | 'torch'
  | 'soul_furnace'
  | 'swaying_chain';

export interface NfPropDef {
  id: string;
  kind: NfDemonicPropKind;
  x: number;
  y: number;
  scale?: number;
  flipX?: boolean;
  fg?: boolean;
}

export interface NfDestructibleDef {
  id: string;
  x: number;
  y: number;
  kind: 'reliquary' | 'urn' | 'crate';
  soulDrop: number;
  redEnergyDrop: number;
}

export interface NfChestDef {
  id: string;
  x: number;
  y: number;
  thermal?: boolean;
  souls: number;
  redEnergy: number;
}

export interface NfSecretRoomHint {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NfStageDef {
  id: SecretStageId;
  index: number; // 1..8
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  psychStage: PsychStageId;
  musicTheme: MusicThemeId;
  weather: 'none' | 'drips' | 'rain' | 'embers' | 'fog' | 'underwater' | 'redRain';
  backdropVariant: 'hospital' | 'neighborhood' | 'prison' | 'school' | 'factory' | 'drowned' | 'forest' | 'cathedral';
  width: number;
  height: number;
  groundY: number;
  spawnX: number;
  spawnY: number;
  exitX: number;
  nextStageId?: SecretStageId;
  isFinalStage?: boolean;
  openingSceneId?: string;
  waterLevelY?: number;
  palette: {
    skyTop: string;
    skyBottom: string;
    fog: string;
    groundFill: string;
    groundTop: string;
    accent: string;
    light: string;
  };
  platforms: NfPlatformDef[];
  ladders: NfLadderDef[];
  interactables: NfInteractDef[];
  hazards: NfHazardDef[];
  enemies: NfEnemySpawn[];
  audioLogs: AudioLogDef[];
  boss?: NfBossDef;
  bgFigures: NfBackgroundFigureDef[];
  props?: NfPropDef[];
  destructibles?: NfDestructibleDef[];
  chests?: NfChestDef[];
  secretRooms?: NfSecretRoomHint[];
}

export interface NoForgivenessSave {
  version: number;
  discoveredDigits: string[]; // array of SecretDigitDef.id
  unlocked: boolean;
  completed: boolean;
  currentStageId: SecretStageId;
  unlockedStages: SecretStageId[];
  visitedStages: SecretStageId[];
  collectedAudioLogs: string[];
  seenScenes: string[];
  worldFlags: Record<string, boolean>;
  choiceHistory: Record<string, ChoiceTone>;
  psychStage: PsychStageId;
  updatedAt: string;
}

export type NfPhaseMode =
  | 'opening_black'
  | 'playing'
  | 'scene'
  | 'paused'
  | 'audiolog'
  | 'gameover'
  | 'ending_room'
  | 'ending_black'
  | 'ending_title';

export interface NfActiveScene {
  sceneId: string;
  titleEn: string;
  titleAr: string;
  lines: NfDialogueLine[];
  lineIndex: number;
  charIndex: number;
  complete: boolean;
  awaitingChoice: boolean;
  selectedReply?: {
    speaker: NfCharacterId;
    en: string;
    ar: string;
  } | null;
}

export interface NfSnapshot {
  phase: NfPhaseMode;
  stageId: SecretStageId;
  stageIndex: number;
  stageTitle: string;
  stageSubtitle: string;
  hp: number;
  maxHp: number;
  psychCaption: string | null;
  psychCaptionAlpha: number;
  bannerText: string | null;
  bannerSub: string | null;
  bannerAlpha: number;
  promptHint: { label: string; key: string } | null;
  boss: {
    id: NfBossId;
    name: string;
    hp: number;
    maxHp: number;
    phase: number;
    maxPhases: number;
  } | null;
  activeScene: NfActiveScene | null;
  activeAudioLog: AudioLogDef | null;
  collectedLogsCount: number;
  collectedAudioLogIds: string[];
  totalLogsCount: number;
  flashQuote: string | null;
  openingLines: string[];
  endingStep: number;
  glitchIntensity: number;
  toastText: string | null;
  unlockedStages: SecretStageId[];
  lang: Language;
  muted: boolean;
  isElevatorMessage: string | null;
  puzzleHint: string | null;
  controllerConnected: boolean;
  inputDevice: 'keyboard' | 'ps' | 'xbox';
  counterReady: boolean;
  parryActive: boolean;
  // Unified Part I HUD parity fields
  ghostHp: number;
  soul: number;
  maxSoul: number;
  soulPct: number;
  soulsCollected: number;
  unlockedWeapons: Array<'ashen_blade' | 'mirror_shard' | 'bell_hammer' | 'lantern_scythe' | 'lucifer_staff'>;
  activeWeaponId: 'ashen_blade' | 'mirror_shard' | 'bell_hammer' | 'lantern_scythe' | 'lucifer_staff';
  soulResonanceActive: boolean;
  soulResonanceRatio: number;
  resonanceAvailable: boolean;
  infernalReady: boolean;
  infernalEnergyReady: boolean;
  infernalSoulsReady: boolean;
  infernalSoulCost: number;
  infernalEnergyCostPct: number;
  canMend: boolean;
  comboCount: number;
  comboRank: 'steady' | 'fierce' | 'unbroken' | 'transcendent' | null;
  stageMap: {
    areaWidth: number;
    playerX: number;
    exitX: number;
    bossX: number | null;
    logs: Array<{ x: number; collected: boolean }>;
    chests: Array<{ x: number; opened: boolean }>;
    secrets: Array<{ x: number }>;
  };
  inUnderground?: boolean;
  undergroundTitle?: string | null;
  ritualPhase?: string | null;
  hasAbyssalHorn?: boolean;
  relicBanner?: {
    title: string;
    perk: string;
    lore: string;
  } | null;
}
