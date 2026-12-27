import type { Rect } from '../types';
import type { SecretStageId } from './types';

export type RitualPhase =
  | 'unseen'
  | 'observing'
  | 'escalating'
  | 'summoning'
  | 'lucifer_active'
  | 'interrupted_hostile'
  | 'completed_defeated';

export type CultistRole = 'chanter' | 'walker' | 'invoker' | 'kneeler' | 'acolyte';

export interface CultistActor {
  id: string;
  role: CultistRole;
  /** Offset relative to ritual center X */
  offsetX: number;
  baseOffsetX: number;
  angle: number;
  facing: 1 | -1;
  /** Frame index inside nf_ritual_cultists.png (0=chant,1=walkA,2=walkB,3=raiseArms,4=kneel,5=dagger,6=panic,7=flee) */
  frame: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlash: number;
  attackCd: number;
  fleeVx: number;
  offsetY: number;
}

export type LuciferMoveId =
  | 'emerge'
  | 'idle'
  | 'walk'
  | 'overhead_slam'
  | 'pentagram_barrage'
  | 'abyssal_leap'
  | 'phase_roar'
  | 'stagger'
  | 'death';

export type LuciferSubPhase = 'windup' | 'active' | 'recovery';

export interface LuciferPentagramHazard {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  telegraphDuration: number;
  activeDuration: number;
  damagedPlayer: boolean;
}

export interface LuciferBossState {
  active: boolean;
  defeated: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  move: LuciferMoveId;
  subPhase: LuciferSubPhase;
  moveTimer: number;
  idleCooldown: number;
  /** Sprite sheet index inside nf_lucifer_boss.png (0..7) */
  spriteFrame: number;
  hitFlash: number;
  arenaMinX: number;
  arenaMaxX: number;
  groundY: number;
  didHitThisSwing: boolean;
  pentagrams: LuciferPentagramHazard[];
  nextPentagramId: number;
  phaseShiftDone2: boolean;
  phaseShiftDone3: boolean;
  deathTimer: number;
}

export interface RitualEventState {
  phase: RitualPhase;
  /** Seconds player has quietly observed the ritual (triggers summoning at 15s) */
  timerSec: number;
  summonTimerSec: number;
  /** 0..1 intensity scalar driving lighting, tremor, pentagram glow, chanting */
  intensity: number;
  /** Subtle clue banner triggered once on first approach */
  enteredOnce: boolean;
  centerX: number;
  groundY: number;
  zoneHalfWidth: number;
  cultists: CultistActor[];
  lucifer: LuciferBossState;
  cameraZoom: number;
  tremor: number;
  relicDropped: boolean;
  relicCollected: boolean;
  relicX: number;
  relicY: number;
  relicPopTimer: number;
  doorOpenRatio: number; // 0 closed -> 1 open animated stone door
  inUnderground: boolean;
}

export interface UndergroundZoneDef {
  stageId: SecretStageId;
  kind: 'catacomb_crypt' | 'buried_cellar' | 'ritual_sanctum';
  entranceX: number;
  entranceY: number;
  exitX: number;
  width: number;
  groundY: number;
  labelEn: string;
  labelAr: string;
  hasRitual?: boolean;
}

export const RITUAL_DURATION_SEC = 15.0;
export const SUMMON_CINEMATIC_SEC = 2.6;
export const LUCIFER_MAX_HP = 420;

export const ABYSSAL_HORN_RELIC = {
  id: 'abyssal_horn_relic',
  flagKey: 'hasAbyssalHorn',
  nameEn: 'Sigil of the Abyssal Horn',
  nameAr: 'ختم قرن الهاوية',
  perkEn: '+18% Soul Energy orb gain · Wider Pentagram · Staff soul cost 15 → 12',
  perkAr: '+18% طاقة روحية مكتسبة · نجمة أوسع · تكلفة عصا لوسيفر 12 بدل 15',
  loreEn:
    'Forged from the cracked horn of what waited beneath the cathedral. It hums softly whenever Karim refuses to look away from the truth.',
  loreAr:
    'صِيغ من القرن المتصدّع للكائن الذي كان ينتظر تحت الدير. يهمس بصوت خافت كلما رفض كريم أن يشيح بنظره عن الحقيقة.',
  soulEnergyMultiplier: 1.18,
  pentagramRadiusBonus: 1.38,
  staffSoulCost: 12,
} as const;

/**
 * Selective underground hidden areas — placed intentionally in only 3 Part II stages
 * (never artificially pasted into every level).
 */
export const UNDERGROUND_ZONES: Partial<Record<SecretStageId, UndergroundZoneDef>> = {
  nf_no_escape: {
    stageId: 'nf_no_escape',
    kind: 'catacomb_crypt',
    entranceX: 980,
    entranceY: 540,
    exitX: 160,
    width: 1460,
    groundY: 540,
    labelEn: 'Forgotten Cellblock Crypt',
    labelAr: 'سرداب الزنازين المنسي',
  },
  nf_created: {
    stageId: 'nf_created',
    kind: 'buried_cellar',
    entranceX: 1320,
    entranceY: 540,
    exitX: 160,
    width: 1520,
    groundY: 540,
    labelEn: 'Buried Furnace Vault',
    labelAr: 'قبو الفرن المدفون',
  },
  nf_no_forgiveness: {
    stageId: 'nf_no_forgiveness',
    kind: 'ritual_sanctum',
    entranceX: 520,
    entranceY: 540,
    exitX: 140,
    width: 1360,
    groundY: 540,
    labelEn: 'Sanctum Beneath the Altar',
    labelAr: 'المعبد تحت المذبح',
    hasRitual: true,
  },
};

export function createCultists(): CultistActor[] {
  return [
    {
      id: 'cultist_0',
      role: 'kneeler',
      offsetX: -148,
      baseOffsetX: -148,
      angle: Math.PI,
      facing: 1,
      frame: 4,
      hp: 42,
      maxHp: 42,
      alive: true,
      hitFlash: 0,
      attackCd: 1.4,
      fleeVx: -140,
      offsetY: 0,
    },
    {
      id: 'cultist_1',
      role: 'invoker',
      offsetX: -94,
      baseOffsetX: -94,
      angle: Math.PI * 0.72,
      facing: 1,
      frame: 3,
      hp: 48,
      maxHp: 48,
      alive: true,
      hitFlash: 0,
      attackCd: 1.6,
      fleeVx: -165,
      offsetY: 0,
    },
    {
      id: 'cultist_2',
      role: 'walker',
      offsetX: -40,
      baseOffsetX: 0,
      angle: 0.4,
      facing: 1,
      frame: 1,
      hp: 45,
      maxHp: 45,
      alive: true,
      hitFlash: 0,
      attackCd: 1.5,
      fleeVx: -120,
      offsetY: 0,
    },
    {
      id: 'cultist_3',
      role: 'walker',
      offsetX: 40,
      baseOffsetX: 0,
      angle: Math.PI + 0.4,
      facing: -1,
      frame: 2,
      hp: 45,
      maxHp: 45,
      alive: true,
      hitFlash: 0,
      attackCd: 1.5,
      fleeVx: 130,
      offsetY: 0,
    },
    {
      id: 'cultist_4',
      role: 'chanter',
      offsetX: 102,
      baseOffsetX: 102,
      angle: 0.25,
      facing: -1,
      frame: 0,
      hp: 48,
      maxHp: 48,
      alive: true,
      hitFlash: 0,
      attackCd: 1.7,
      fleeVx: 155,
      offsetY: 0,
    },
    {
      id: 'cultist_5',
      role: 'acolyte',
      offsetX: 156,
      baseOffsetX: 156,
      angle: 0,
      facing: -1,
      frame: 5,
      hp: 60,
      maxHp: 60,
      alive: true,
      hitFlash: 0,
      attackCd: 1.2,
      fleeVx: 175,
      offsetY: 0,
    },
  ];
}

export function createLuciferState(arenaMinX = 240, arenaMaxX = 1200, groundY = 540): LuciferBossState {
  const cx = (arenaMinX + arenaMaxX) * 0.5;
  return {
    active: false,
    defeated: false,
    x: cx,
    y: groundY,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: LUCIFER_MAX_HP,
    maxHp: LUCIFER_MAX_HP,
    phase: 1,
    move: 'emerge',
    subPhase: 'windup',
    moveTimer: 1.15,
    idleCooldown: 0.8,
    spriteFrame: 0,
    hitFlash: 0,
    arenaMinX,
    arenaMaxX,
    groundY,
    didHitThisSwing: false,
    pentagrams: [],
    nextPentagramId: 1,
    phaseShiftDone2: false,
    phaseShiftDone3: false,
    deathTimer: 0,
  };
}

export function createRitualEventState(
  centerX = 760,
  groundY = 540,
  alreadyDefeated = false,
  alreadyHasRelic = false
): RitualEventState {
  const lucifer = createLuciferState(260, 1220, groundY);
  if (alreadyDefeated) {
    lucifer.defeated = true;
    lucifer.hp = 0;
  }
  return {
    phase: alreadyDefeated ? 'completed_defeated' : 'unseen',
    timerSec: alreadyDefeated ? RITUAL_DURATION_SEC : 0,
    summonTimerSec: 0,
    intensity: 0,
    enteredOnce: alreadyDefeated,
    centerX,
    groundY,
    zoneHalfWidth: 340,
    cultists: alreadyDefeated ? [] : createCultists(),
    lucifer,
    cameraZoom: 1,
    tremor: 0,
    relicDropped: false,
    relicCollected: alreadyHasRelic,
    relicX: centerX,
    relicY: groundY - 46,
    relicPopTimer: 0,
    doorOpenRatio: 0,
    inUnderground: false,
  };
}

export interface RitualStepEvents {
  startedObserving: boolean;
  escalationTick: boolean;
  summoningStarted: boolean;
  luciferSpawned: boolean;
  interruptedNow: boolean;
  luciferRoared: boolean;
  pentagramDetonated: boolean;
  luciferDefeatedNow: boolean;
}

export function stepRitualEvent(
  state: RitualEventState,
  dt: number,
  input: {
    playerX: number;
    playerY: number;
    playerAttackedCultist: boolean;
    timeSec: number;
  }
): RitualStepEvents {
  const events: RitualStepEvents = {
    startedObserving: false,
    escalationTick: false,
    summoningStarted: false,
    luciferSpawned: false,
    interruptedNow: false,
    luciferRoared: false,
    pentagramDetonated: false,
    luciferDefeatedNow: false,
  };

  if (state.phase === 'completed_defeated') {
    state.intensity = Math.max(0, state.intensity - dt * 0.6);
    state.tremor = Math.max(0, state.tremor - dt * 1.4);
    state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, dt * 3);
    if (state.relicDropped && !state.relicCollected) {
      state.relicPopTimer += dt;
    }
    return events;
  }

  const inZone =
    state.inUnderground &&
    Math.abs(input.playerX - state.centerX) <= state.zoneHalfWidth;

  // Update cultist animations for calm/escalating/panic states
  const updateCultists = (mode: 'calm' | 'intense' | 'flee') => {
    for (let i = 0; i < state.cultists.length; i++) {
      const c = state.cultists[i];
      if (!c.alive) continue;
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 5);

      if (mode === 'flee') {
        if (c.role === 'acolyte') {
          // Acolyte stands ground with ritual dagger
          const dx = input.playerX - (state.centerX + c.offsetX);
          c.facing = dx >= 0 ? 1 : -1;
          if (Math.abs(dx) > 54) {
            c.offsetX += Math.sign(dx) * 82 * dt;
            c.frame = Math.floor(input.timeSec * 6 + i) % 2 === 0 ? 1 : 2;
          } else {
            c.frame = 5;
          }
          c.attackCd = Math.max(0, c.attackCd - dt);
        } else {
          // Panic briefly then flee outward
          c.offsetX += c.fleeVx * dt;
          c.facing = c.fleeVx >= 0 ? 1 : -1;
          c.frame = Math.abs(c.offsetX - c.baseOffsetX) < 38 ? 6 : 7;
          if (Math.abs(c.offsetX) > 640) {
            c.alive = false;
          }
        }
        continue;
      }

      const speed = mode === 'intense' ? 1.55 : 0.72;
      if (c.role === 'walker') {
        c.angle += dt * speed;
        c.offsetX = Math.cos(c.angle) * 112;
        c.offsetY = Math.sin(c.angle) * 6;
        c.facing = Math.sin(c.angle) > 0 ? -1 : 1;
        c.frame = Math.floor(input.timeSec * (mode === 'intense' ? 6.5 : 3.5) + i) % 2 === 0 ? 1 : 2;
      } else if (c.role === 'invoker') {
        c.frame = mode === 'intense' || Math.sin(input.timeSec * 2 + i) > -0.2 ? 3 : 0;
        c.facing = c.offsetX < 0 ? 1 : -1;
      } else if (c.role === 'kneeler') {
        c.frame = mode === 'intense' && state.timerSec > 10 ? 3 : 4;
        c.facing = c.offsetX < 0 ? 1 : -1;
      } else if (c.role === 'acolyte') {
        c.frame = mode === 'intense' ? 3 : Math.sin(input.timeSec * 1.4) > 0.35 ? 5 : 0;
        c.facing = c.offsetX < 0 ? 1 : -1;
      } else {
        c.frame = mode === 'intense' && Math.sin(input.timeSec * 4) > 0 ? 3 : 0;
        c.facing = c.offsetX < 0 ? 1 : -1;
      }
    }
  };

  if (input.playerAttackedCultist && (state.phase === 'observing' || state.phase === 'escalating')) {
    state.phase = 'interrupted_hostile';
    state.tremor = 0.28;
    events.interruptedNow = true;
    return events;
  }

  switch (state.phase) {
    case 'unseen': {
      updateCultists('calm');
      state.intensity = Math.max(0, state.intensity - dt * 0.5);
      state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, dt * 3);
      if (inZone) {
        state.phase = 'observing';
        state.enteredOnce = true;
        events.startedObserving = true;
      }
      break;
    }

    case 'observing':
    case 'escalating': {
      if (inZone) {
        const prevSec = Math.floor(state.timerSec);
        state.timerSec = Math.min(RITUAL_DURATION_SEC, state.timerSec + dt);
        if (Math.floor(state.timerSec) > prevSec) {
          events.escalationTick = true;
        }
        if (state.timerSec >= 7.5 && state.phase === 'observing') {
          state.phase = 'escalating';
        }
        state.intensity = Math.min(1, state.timerSec / RITUAL_DURATION_SEC);
        state.tremor = state.timerSec > 9 ? ((state.timerSec - 9) / 6) * 0.45 : 0.04 * state.intensity;
        state.cameraZoom += (1 + state.intensity * 0.075 - state.cameraZoom) * Math.min(1, dt * 1.4);
        updateCultists(state.timerSec >= 6.5 ? 'intense' : 'calm');

        if (state.timerSec >= RITUAL_DURATION_SEC) {
          state.phase = 'summoning';
          state.summonTimerSec = 0;
          state.tremor = 0.72;
          events.summoningStarted = true;
        }
      } else {
        // Logical persistence when leaving early: holds progress briefly and gently eases tremor/zoom
        state.tremor = Math.max(0, state.tremor - dt * 0.6);
        state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, dt * 2);
        updateCultists('calm');
      }
      break;
    }

    case 'interrupted_hostile': {
      state.intensity = Math.max(0.08, state.intensity - dt * 0.25);
      state.tremor = Math.max(0, state.tremor - dt * 0.65);
      state.cameraZoom += (1 - state.cameraZoom) * Math.min(1, dt * 2.5);
      updateCultists('flee');
      break;
    }

    case 'summoning': {
      state.summonTimerSec += dt;
      state.intensity = 1;
      state.tremor = 0.55 + Math.sin(state.summonTimerSec * 22) * 0.25;
      state.cameraZoom += (1.1 - state.cameraZoom) * Math.min(1, dt * 2.5);
      updateCultists('intense');
      if (state.summonTimerSec >= SUMMON_CINEMATIC_SEC) {
        state.phase = 'lucifer_active';
        state.lucifer.active = true;
        state.lucifer.x = state.centerX;
        state.lucifer.y = state.groundY;
        state.lucifer.move = 'emerge';
        state.lucifer.subPhase = 'windup';
        state.lucifer.moveTimer = 1.1;
        state.lucifer.spriteFrame = 0;
        events.luciferSpawned = true;
        events.luciferRoared = true;
        // Surviving cultists panic and scatter as Lucifer rises
        for (const c of state.cultists) {
          c.role = 'chanter';
        }
      }
      break;
    }

    case 'lucifer_active': {
      state.intensity = Math.max(0.55, state.intensity - dt * 0.12);
      state.cameraZoom += (1.0 - state.cameraZoom) * Math.min(1, dt * 2.0);
      state.tremor = Math.max(0, state.tremor - dt * 0.9);
      updateCultists('flee');
      const bossRes = stepLuciferBoss(state.lucifer, dt, input.playerX, input.playerY);
      if (bossRes.roared) {
        state.tremor = Math.max(state.tremor, 0.72);
        events.luciferRoared = true;
      }
      if (bossRes.pentagramDetonated) {
        state.tremor = Math.max(state.tremor, 0.42);
        events.pentagramDetonated = true;
      }
      if (bossRes.defeatedNow) {
        state.phase = 'completed_defeated';
        state.relicDropped = true;
        state.relicX = state.lucifer.x;
        state.relicY = state.groundY - 48;
        state.relicPopTimer = 0;
        state.tremor = 0.85;
        events.luciferDefeatedNow = true;
      }
      break;
    }
  }

  return events;
}

export function stepLuciferBoss(
  boss: LuciferBossState,
  dt: number,
  playerX: number,
  _playerY: number
): { roared: boolean; pentagramDetonated: boolean; defeatedNow: boolean } {
  let roared = false;
  let pentagramDetonated = false;
  let defeatedNow = false;

  if (!boss.active || boss.defeated) return { roared, pentagramDetonated, defeatedNow };
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 5.2);

  // Update active ground pentagram hazards
  for (let i = boss.pentagrams.length - 1; i >= 0; i--) {
    const p = boss.pentagrams[i];
    p.timer += dt;
    if (p.timer >= p.telegraphDuration && p.timer - dt < p.telegraphDuration) {
      pentagramDetonated = true;
    }
    if (p.timer >= p.telegraphDuration + p.activeDuration) {
      boss.pentagrams.splice(i, 1);
    }
  }

  if (boss.move === 'death') {
    boss.deathTimer += dt;
    boss.spriteFrame = 7;
    if (boss.deathTimer >= 1.55) {
      boss.defeated = true;
      boss.active = false;
      defeatedNow = true;
    }
    return { roared, pentagramDetonated, defeatedNow };
  }

  // Trigger death
  if (boss.hp <= 0) {
    boss.hp = 0;
    boss.move = 'death';
    boss.deathTimer = 0;
    boss.pentagrams = [];
    boss.vx = 0;
    boss.vy = 0;
    boss.spriteFrame = 7;
    return { roared, pentagramDetonated, defeatedNow };
  }

  // Phase shifts with dramatic roar
  const hpRatio = boss.hp / boss.maxHp;
  if (hpRatio <= 0.66 && !boss.phaseShiftDone2) {
    boss.phaseShiftDone2 = true;
    boss.phase = 2;
    boss.move = 'phase_roar';
    boss.subPhase = 'active';
    boss.moveTimer = 1.25;
    boss.spriteFrame = 2;
    boss.vx = 0;
    roared = true;
    return { roared, pentagramDetonated, defeatedNow };
  }
  if (hpRatio <= 0.33 && !boss.phaseShiftDone3) {
    boss.phaseShiftDone3 = true;
    boss.phase = 3;
    boss.move = 'phase_roar';
    boss.subPhase = 'active';
    boss.moveTimer = 1.35;
    boss.spriteFrame = 2;
    boss.vx = 0;
    roared = true;
    return { roared, pentagramDetonated, defeatedNow };
  }

  const dx = playerX - boss.x;
  const dist = Math.abs(dx);
  const tempo = boss.phase === 3 ? 1.28 : boss.phase === 2 ? 1.12 : 1.0;

  boss.moveTimer -= dt * tempo;

  switch (boss.move) {
    case 'emerge': {
      boss.spriteFrame = boss.moveTimer > 0.5 ? 0 : 2;
      if (boss.moveTimer <= 0) {
        boss.move = 'idle';
        boss.idleCooldown = 0.65;
        boss.spriteFrame = 1;
      }
      break;
    }

    case 'phase_roar': {
      boss.spriteFrame = 2;
      if (boss.moveTimer <= 0) {
        boss.move = 'pentagram_barrage';
        boss.subPhase = 'windup';
        boss.moveTimer = 0.7;
        boss.spriteFrame = 5;
        boss.didHitThisSwing = false;
      }
      break;
    }

    case 'stagger': {
      boss.vx *= 0.86;
      boss.spriteFrame = 7;
      if (boss.moveTimer <= 0) {
        boss.move = 'idle';
        boss.idleCooldown = 0.45;
        boss.spriteFrame = 1;
      }
      break;
    }

    case 'idle':
    case 'walk': {
      boss.facing = dx >= 0 ? 1 : -1;
      boss.idleCooldown -= dt * tempo;
      if (dist > 130) {
        boss.move = 'walk';
        const walkSpd = boss.phase === 3 ? 132 : boss.phase === 2 ? 112 : 92;
        boss.vx = boss.facing * walkSpd;
        boss.spriteFrame = Math.floor(performance.now() / 220) % 2 === 0 ? 3 : 1;
      } else {
        boss.move = 'idle';
        boss.vx = 0;
        boss.spriteFrame = 1;
      }

      if (boss.idleCooldown <= 0) {
        boss.didHitThisSwing = false;
        boss.vx = 0;
        if (dist < 165) {
          boss.move = 'overhead_slam';
          boss.subPhase = 'windup';
          boss.moveTimer = 0.64;
          boss.spriteFrame = 4;
        } else if (dist < 380 && boss.phase >= 2) {
          boss.move = 'abyssal_leap';
          boss.subPhase = 'windup';
          boss.moveTimer = 0.52;
          boss.spriteFrame = 4;
        } else {
          boss.move = 'pentagram_barrage';
          boss.subPhase = 'windup';
          boss.moveTimer = 0.68;
          boss.spriteFrame = 5;
        }
      }
      break;
    }

    case 'overhead_slam': {
      if (boss.subPhase === 'windup') {
        boss.facing = dx >= 0 ? 1 : -1;
        boss.spriteFrame = 4;
        if (boss.moveTimer <= 0) {
          boss.subPhase = 'active';
          boss.moveTimer = 0.24;
          boss.spriteFrame = 6;
          boss.vx = boss.facing * 95;
        }
      } else if (boss.subPhase === 'active') {
        boss.spriteFrame = 6;
        boss.vx *= 0.9;
        if (boss.moveTimer <= 0) {
          boss.subPhase = 'recovery';
          boss.moveTimer = 0.72;
          boss.vx = 0;
          boss.spriteFrame = 1;
        }
      } else {
        boss.spriteFrame = 1;
        if (boss.moveTimer <= 0) {
          boss.move = 'idle';
          boss.idleCooldown = boss.phase === 3 ? 0.5 : 0.78;
        }
      }
      break;
    }

    case 'pentagram_barrage': {
      if (boss.subPhase === 'windup') {
        boss.facing = dx >= 0 ? 1 : -1;
        boss.spriteFrame = 5;
        if (boss.moveTimer <= 0) {
          boss.subPhase = 'active';
          boss.moveTimer = 0.35;
          // Spawn 2..4 ground pentagram warning rings across player position & flanks
          const count = boss.phase === 3 ? 4 : boss.phase === 2 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const offset = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2) * 128;
            const px = Math.max(boss.arenaMinX + 40, Math.min(boss.arenaMaxX - 40, playerX + offset));
            boss.pentagrams.push({
              id: boss.nextPentagramId++,
              x: px,
              y: boss.groundY,
              radius: 56,
              timer: 0,
              telegraphDuration: 0.95 - (boss.phase - 1) * 0.08,
              activeDuration: 0.32,
              damagedPlayer: false,
            });
          }
        }
      } else if (boss.subPhase === 'active') {
        boss.spriteFrame = 5;
        if (boss.moveTimer <= 0) {
          boss.subPhase = 'recovery';
          boss.moveTimer = 0.85;
          boss.spriteFrame = 1;
        }
      } else {
        boss.spriteFrame = 1;
        if (boss.moveTimer <= 0) {
          boss.move = 'idle';
          boss.idleCooldown = boss.phase === 3 ? 0.58 : 0.88;
        }
      }
      break;
    }

    case 'abyssal_leap': {
      if (boss.subPhase === 'windup') {
        boss.facing = dx >= 0 ? 1 : -1;
        boss.spriteFrame = 4;
        if (boss.moveTimer <= 0) {
          boss.subPhase = 'active';
          boss.moveTimer = 0.58;
          boss.vy = -460;
          boss.vx = Math.max(-360, Math.min(360, dx * 1.9));
          boss.spriteFrame = 6;
        }
      } else if (boss.subPhase === 'active') {
        boss.spriteFrame = 6;
        boss.vy += 1200 * dt;
        boss.y += boss.vy * dt;
        if (boss.y >= boss.groundY) {
          boss.y = boss.groundY;
          boss.vy = 0;
          boss.vx = 0;
          boss.subPhase = 'recovery';
          boss.moveTimer = 0.78;
          pentagramDetonated = true;
        }
      } else {
        boss.spriteFrame = 7;
        if (boss.moveTimer <= 0) {
          boss.move = 'idle';
          boss.idleCooldown = boss.phase === 3 ? 0.48 : 0.74;
        }
      }
      break;
    }
  }

  boss.x = Math.max(boss.arenaMinX + 46, Math.min(boss.arenaMaxX - 46, boss.x + boss.vx * dt));
  return { roared, pentagramDetonated, defeatedNow };
}

/**
 * Returns the EXACT frame-locked active melee hitbox matching Lucifer's slam/leap frames,
 * or null whenever he is telegraphing or recovering.
 */
export function getLuciferAttackHitbox(boss: LuciferBossState): Rect | null {
  if (!boss.active || boss.defeated || boss.subPhase !== 'active') return null;
  if (boss.move === 'overhead_slam') {
    return {
      x: boss.facing === 1 ? boss.x - 10 : boss.x - 118,
      y: boss.y - 116,
      w: 128,
      h: 118,
    };
  }
  if (boss.move === 'abyssal_leap' && boss.y >= boss.groundY - 40) {
    return {
      x: boss.x - 74,
      y: boss.y - 98,
      w: 148,
      h: 100,
    };
  }
  return null;
}

export function getLuciferHurtbox(boss: LuciferBossState): Rect {
  return {
    x: boss.x - 42,
    y: boss.y - 144,
    w: 84,
    h: 144,
  };
}
