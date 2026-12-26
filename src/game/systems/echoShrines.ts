import type { AreaId, EnemyKind, Rect } from '../types';

export interface EchoShrineDef {
  id: string;
  areaId: AreaId;
  x: number;
  y: number; // solid ground surface Y
  titleEn: string;
  titleAr: string;
  echoEn: string;
  echoAr: string;
  maxHpBonus: number;
  soulReward: number;
  /** Optional swift guardian wave spawned when the shrine awakens */
  trialEnemies?: Array<{ kind: EnemyKind; offsetX: number }>;
  runeColor: string;
}

/**
 * 7 Ancient Resonance Obelisks expanding exploration, combat excitement,
 * lore depth, and permanent progression across The Last Soul.
 * Every coordinate sits squarely on a verified wide non-oneWay solid platform
 * clear of boss arenas, puzzle gates, chests, and story props.
 */
export const ECHO_SHRINES_BY_AREA: Partial<Record<AreaId, EchoShrineDef[]>> = {
  woods: [
    {
      id: 'shrine_woods',
      areaId: 'woods',
      x: 2930,
      y: 520,
      titleEn: 'Oath of the Quiet Grove',
      titleAr: 'عهد الغابة الهادئة',
      echoEn: '“Even before the rain began, you used to promise you would slow down next week.”',
      echoAr: '«حتى قبل أن يبدأ المطر، كنت تعد دائمًا بأنك ستهدّئ وتيرة حياتك الأسبوع القادم.»',
      maxHpBonus: 8,
      soulReward: 12,
      trialEnemies: [
        { kind: 'fleer', offsetX: -170 },
        { kind: 'watcher', offsetX: 170 },
      ],
      runeColor: '#b9f0b0',
    },
  ],
  city: [
    {
      id: 'shrine_city',
      areaId: 'city',
      x: 3980,
      y: 520,
      titleEn: 'Obelisk of Overtime',
      titleAr: 'مسلّة الساعات الإضافية',
      echoEn: '“Three missed dinners. Two unread voice notes. One paycheck that never felt enough.”',
      echoAr: '«ثلاث وجبات عشاء فاتت. رسالتان صوتيتان لم تُسمعا. وأجرٌ لم يشعر يومًا بأنه يكفي.»',
      maxHpBonus: 8,
      soulReward: 16,
      trialEnemies: [
        { kind: 'charger', offsetX: -190 },
        { kind: 'spitter', offsetX: 190 },
      ],
      runeColor: '#f5ce7d',
    },
  ],
  station: [
    {
      id: 'shrine_station',
      areaId: 'station',
      x: 2035,
      y: 520,
      titleEn: 'Shrine of the Last Train',
      titleAr: 'مزار القطار الأخير',
      echoEn: '“A platform only feels empty when someone stood there checking the time for you.”',
      echoAr: '«لا يبدو الرصيف فارغًا حقًا إلا حين يقف أحدهم هناك ينظر إلى الساعة من أجلك.»',
      maxHpBonus: 8,
      soulReward: 14,
      runeColor: '#98dce8',
    },
  ],
  valley: [
    {
      id: 'shrine_valley',
      areaId: 'valley',
      x: 3020,
      y: 520,
      titleEn: 'Pillar of Unshared Photos',
      titleAr: 'عمود الصور المحذوفة',
      echoEn: '“You deleted the blurred ones where you smiled, thinking they did not look good enough.”',
      echoAr: '«حذفتَ الصور الضبابية التي ابتسمتَ فيها، ظنًا أنها لم تكن جيدة بما يكفي.»',
      maxHpBonus: 8,
      soulReward: 18,
      trialEnemies: [
        { kind: 'sentinel', offsetX: -175 },
        { kind: 'watcher', offsetX: 175 },
      ],
      runeColor: '#c8b6f5',
    },
  ],
  swamp: [
    {
      id: 'shrine_swamp',
      areaId: 'swamp',
      x: 4630,
      y: 520,
      titleEn: 'Altar of Closed Curtains',
      titleAr: 'مذبح الستائر المغلقة',
      echoEn: '“Your friends kept knocking softly—not to rush you, only so you knew the door was unlocked.”',
      echoAr: '«واصل أصدقاؤك طرق الباب بهدوء… لا ليستعجلوك، بل لتعرف أن الباب ما زال مفتوحًا.»',
      maxHpBonus: 8,
      soulReward: 20,
      trialEnemies: [
        { kind: 'watcher', offsetX: -185 },
        { kind: 'spitter', offsetX: 185 },
      ],
      runeColor: '#8ee0be',
    },
  ],
  fortress: [
    {
      id: 'shrine_fortress',
      areaId: 'fortress',
      x: 2710,
      y: 520,
      titleEn: 'Ember of Survival',
      titleAr: 'جمرة النجاة',
      echoEn: '“Guilt kept repeating the storm so tightly that you almost forgot you were loved inside it.”',
      echoAr: '«ظلّ الذنب يعيد عليك العاصفة بقسوة حتى كدتَ تنسى كم كنت محبوبًا داخلها.»',
      maxHpBonus: 8,
      soulReward: 22,
      trialEnemies: [
        { kind: 'charger', offsetX: -185 },
        { kind: 'sentinel', offsetX: 185 },
      ],
      runeColor: '#f89c5e',
    },
  ],
  void: [
    {
      id: 'shrine_void',
      areaId: 'void',
      x: 1760,
      y: 520,
      titleEn: 'Sanctum of the First Breath',
      titleAr: 'قدس النَفَس الأول',
      echoEn: '“Staying alive is not betrayal. It is the quietest promise you kept for them.”',
      echoAr: '«البقاء على قيد الحياة ليس خيانة. بل هو أصدق وعد حافظت عليه من أجلهما.»',
      maxHpBonus: 8,
      soulReward: 28,
      runeColor: '#e4f0ff',
    },
  ],
};

export const ALL_ECHO_SHRINES: EchoShrineDef[] = Object.values(ECHO_SHRINES_BY_AREA).flatMap(
  (list) => list ?? []
);

const ECHO_SHRINES_STORAGE_PREFIX = 'the_last_soul_echo_shrines_v1_slot_';

export function loadActivatedShrines(slot: number): Set<string> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return new Set();
    const raw = window.localStorage.getItem(`${ECHO_SHRINES_STORAGE_PREFIX}${slot}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveActivatedShrines(slot: number, set: Set<string>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${ECHO_SHRINES_STORAGE_PREFIX}${slot}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function computeShrineMaxHpBonus(activatedIds: Set<string>): number {
  let bonus = 0;
  for (const s of ALL_ECHO_SHRINES) {
    if (activatedIds.has(s.id)) bonus += s.maxHpBonus;
  }
  return bonus;
}

export function findNearbyEchoShrine(
  shrines: EchoShrineDef[],
  activated: Set<string>,
  player: Rect
): EchoShrineDef | null {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  for (const s of shrines) {
    if (activated.has(s.id)) continue;
    if (Math.hypot(px - s.x, py - (s.y - 36)) < 78) {
      return s;
    }
  }
  return null;
}

/**
 * Draws an atmospheric carved pixel-art Echo Resonance Obelisk with
 * animated glowing runes, orbiting spirit motes, and activation beam.
 */
export function drawEchoShrine(
  ctx: CanvasRenderingContext2D,
  s: EchoShrineDef,
  time: number,
  activated: boolean,
  highlight: boolean
): void {
  const x = Math.round(s.x);
  const y = Math.round(s.y);
  const pulse = 0.5 + 0.5 * Math.sin(time * (highlight ? 5.2 : 2.6) + s.x * 0.01);

  ctx.save();

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(x - 24, y - 3, 48, 6);

  // Soft vertical resonance beam for unawakened shrines (or gentle settled aura once awakened)
  if (!activated) {
    const beamH = 128 + pulse * 24;
    const beamG = ctx.createLinearGradient(x, y - 6, x, y - beamH);
    beamG.addColorStop(0, `${s.runeColor}44`);
    beamG.addColorStop(0.55, `${s.runeColor}18`);
    beamG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = beamG;
    ctx.fillRect(x - 16, y - beamH, 32, beamH);
  } else {
    const aura = ctx.createRadialGradient(x, y - 40, 4, x, y - 40, 42);
    aura.addColorStop(0, `${s.runeColor}30`);
    aura.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y - 40, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stepped mossy stone plinth
  ctx.fillStyle = '#252932';
  ctx.fillRect(x - 20, y - 8, 40, 8);
  ctx.fillStyle = '#313742';
  ctx.fillRect(x - 16, y - 14, 32, 6);
  ctx.fillStyle = '#191c24';
  ctx.fillRect(x - 20, y - 3, 40, 3);

  // Main obelisk body (tapered stone pillar)
  ctx.fillStyle = '#2b303a';
  ctx.fillRect(x - 10, y - 68, 20, 54);
  ctx.fillStyle = '#1e222a';
  ctx.fillRect(x + 2, y - 68, 8, 54);
  ctx.fillStyle = '#404856';
  ctx.fillRect(x - 10, y - 68, 3, 54);

  // Pyramidion apex cap
  ctx.beginPath();
  ctx.moveTo(x, y - 86);
  ctx.lineTo(x + 11, y - 68);
  ctx.lineTo(x - 11, y - 68);
  ctx.closePath();
  ctx.fillStyle = '#343b48';
  ctx.fill();
  ctx.strokeStyle = '#14171d';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Carved glowing runes down the center face
  const runeAlpha = activated ? 0.92 : highlight ? 0.72 + pulse * 0.28 : 0.4 + pulse * 0.36;
  ctx.globalAlpha = runeAlpha;
  ctx.fillStyle = s.runeColor;
  ctx.fillRect(x - 2, y - 58, 4, 4);
  ctx.fillRect(x - 4, y - 48, 8, 2);
  ctx.fillRect(x - 2, y - 42, 4, 10);
  ctx.fillRect(x - 5, y - 28, 10, 2);
  ctx.fillRect(x - 2, y - 22, 4, 4);
  // Central diamond crystal near top
  ctx.beginPath();
  ctx.moveTo(x, y - 78);
  ctx.lineTo(x + 4, y - 72);
  ctx.lineTo(x, y - 66);
  ctx.lineTo(x - 4, y - 72);
  ctx.closePath();
  ctx.fill();

  // Orbiting glowing motes
  const moteCount = activated ? 3 : 5;
  for (let i = 0; i < moteCount; i++) {
    const ang = time * (activated ? 1.1 : 1.9) + i * ((Math.PI * 2) / moteCount);
    const mx = x + Math.cos(ang) * (activated ? 18 : 22 + pulse * 3);
    const my = y - 44 + Math.sin(ang * 1.4) * 18;
    ctx.fillStyle = i % 2 === 0 ? s.runeColor : '#ffe9b8';
    ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 3, 3);
  }

  // Highlight ring when player stands nearby
  if (highlight && !activated) {
    ctx.globalAlpha = 0.55 + pulse * 0.35;
    ctx.strokeStyle = s.runeColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 26 + pulse * 4, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
