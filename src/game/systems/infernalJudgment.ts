import { INFERNAL_SOUL_COST } from './soulEnergy';
export { INFERNAL_SOUL_COST };

/**
 * Lucifer's Staff — Legendary Special Ability: Pentagram Strike (Infernal Judgment)
 * Uses the shared Soul Meter (requires 100%, consumes 70%) + exactly 15 collected souls.
 * Sequence:
 *   0.00..0.38s — Hero raises Lucifer's Staff toward the sky; dark aura gathers.
 *   0.38..1.18s — Giant rotating occult pentagram with glowing runes expands beneath
 *                 the target enemy while crackling lightning arcs down from the staff.
 *   1.18..1.42s — Cataclysmic vertical dark-fire judgment pillar erupts on the target.
 *   1.42..1.90s — Shockwave embers, scorched rune ring fade, recovery.
 */

export const INFERNAL_DURATION = 1.92;
export const INFERNAL_IMPACT_TIME = 1.18;
export const INFERNAL_DAMAGE = 135;
export const INFERNAL_AOE_RADIUS = 132;

export interface InfernalJudgmentState {
  active: boolean;
  timer: number;
  duration: number;
  impactFired: boolean;
  castX: number;
  castY: number;
  targetX: number;
  targetY: number;
  targetEnemyId: string | null;
  targetBoss: boolean;
  facing: 1 | -1;
}

export interface TargetableEntity {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  dead?: boolean;
  hp: number;
}

export interface TargetableBoss {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  active: boolean;
  defeated?: boolean;
}

export function createEmptyInfernalState(): InfernalJudgmentState {
  return {
    active: false,
    timer: 0,
    duration: INFERNAL_DURATION,
    impactFired: false,
    castX: 0,
    castY: 0,
    targetX: 0,
    targetY: 0,
    targetEnemyId: null,
    targetBoss: false,
    facing: 1,
  };
}

/**
 * Selects the best target for Infernal Judgment:
 * prioritizes active boss within 560px, otherwise nearest living enemy
 * (favoring enemies in front of the player), otherwise falls back to a spot ahead.
 */
export function findInfernalTarget(
  enemies: TargetableEntity[],
  boss: TargetableBoss | null,
  playerX: number,
  playerY: number,
  facing: 1 | -1
): { x: number; y: number; enemyId: string | null; isBoss: boolean } {
  if (boss && boss.active && !boss.defeated && boss.hp > 0) {
    const bx = boss.x + boss.w * 0.5;
    if (Math.abs(bx - playerX) <= 620) {
      return { x: bx, y: boss.y + boss.h, enemyId: null, isBoss: true };
    }
  }

  let best: TargetableEntity | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (e.dead || e.hp <= 0) continue;
    const cx = e.x + e.w * 0.5;
    const dx = cx - playerX;
    const dist = Math.abs(dx);
    if (dist > 560) continue;
    // Slight preference for targets in the facing direction
    const aheadBonus = dx * facing >= -20 ? 0.72 : 1.15;
    const score = dist * aheadBonus;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }

  if (best) {
    return {
      x: best.x + best.w * 0.5,
      y: best.y + best.h,
      enemyId: best.id,
      isBoss: false,
    };
  }

  return {
    x: playerX + facing * 190,
    y: playerY,
    enemyId: null,
    isBoss: false,
  };
}

const RUNE_GLYPHS = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ'];

/**
 * Renders the full dark-fantasy RPG sequence of Infernal Judgment in world coordinates.
 * Should be drawn after entities so lightning and the judgment pillar blaze brilliantly.
 */
export function drawInfernalJudgment(
  ctx: CanvasRenderingContext2D,
  state: InfernalJudgmentState,
  time: number
): void {
  if (!state.active) return;

  const t = state.timer;
  const tx = state.targetX;
  const ty = state.targetY;
  const cx = state.castX;
  const cy = state.castY - 58; // Tip of raised Lucifer's Staff

  const chargeNorm = Math.min(1, t / INFERNAL_IMPACT_TIME);
  const postImpact = t >= INFERNAL_IMPACT_TIME ? (t - INFERNAL_IMPACT_TIME) / (state.duration - INFERNAL_IMPACT_TIME) : 0;
  const fadeOut = postImpact > 0 ? Math.max(0, 1 - postImpact * 1.15) : 1;

  ctx.save();

  // 1. Atmospheric crimson-violet eclipse veil behind the ritual
  const veilAlpha = (t < INFERNAL_IMPACT_TIME ? chargeNorm * 0.34 : 0.42 * fadeOut);
  const veilGrad = ctx.createRadialGradient(tx, ty - 110, 40, tx, ty - 110, 460);
  veilGrad.addColorStop(0, `rgba(195, 28, 48, ${veilAlpha * 0.85})`);
  veilGrad.addColorStop(0.45, `rgba(58, 12, 68, ${veilAlpha * 0.72})`);
  veilGrad.addColorStop(1, 'rgba(8, 2, 12, 0)');
  ctx.fillStyle = veilGrad;
  ctx.fillRect(tx - 520, ty - 580, 1040, 680);

  // 2. Energy orb gathering above Lucifer's raised staff crown
  if (t < INFERNAL_IMPACT_TIME + 0.14) {
    const orbR = 10 + chargeNorm * 22 + Math.sin(time * 28) * 3;
    const orbGrad = ctx.createRadialGradient(cx, cy - 12, 2, cx, cy - 12, orbR * 2.2);
    orbGrad.addColorStop(0, 'rgba(255, 240, 195, 0.96)');
    orbGrad.addColorStop(0.32, 'rgba(255, 64, 56, 0.82)');
    orbGrad.addColorStop(0.7, 'rgba(130, 18, 140, 0.42)');
    orbGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 12, orbR * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Large rotating occult pentagram projected beneath target (perspective-flattened ellipse)
  const pentAlpha = t < 0.16 ? (t / 0.16) * 0.9 : fadeOut;
  const pentRadius = (48 + Math.min(1, t / 0.55) * 68) * (1 + (postImpact > 0 ? Math.sin(postImpact * Math.PI) * 0.16 : 0));
  const spin = time * (2.2 + chargeNorm * 3.8);

  ctx.save();
  ctx.translate(tx, ty - 3);
  ctx.scale(1, 0.28); // Dramatic ground-plane perspective
  ctx.globalAlpha = pentAlpha;

  // Ground scorch glow
  const groundGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, pentRadius * 1.45);
  groundGlow.addColorStop(0, 'rgba(255, 72, 42, 0.65)');
  groundGlow.addColorStop(0.55, 'rgba(162, 16, 58, 0.36)');
  groundGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = groundGlow;
  ctx.beginPath();
  ctx.arc(0, 0, pentRadius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Outer concentric rune circles
  ctx.strokeStyle = '#ff5436';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, 0, pentRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f8c56b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, pentRadius * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating 5-pointed pentagram star
  ctx.save();
  ctx.rotate(spin);
  ctx.strokeStyle = '#ffd27f';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const idx = (i * 2) % 5;
    const ang = (idx * Math.PI * 2) / 5 - Math.PI / 2;
    const px = Math.cos(ang) * (pentRadius * 0.82);
    const py = Math.sin(ang) * (pentRadius * 0.82);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Glowing inner core crimson star echo
  ctx.strokeStyle = '#ff2a4d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Counter-rotating rune glyphs ring
  ctx.save();
  ctx.rotate(-spin * 0.45);
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffdfb0';
  for (let i = 0; i < RUNE_GLYPHS.length; i++) {
    const ang = (i * Math.PI * 2) / RUNE_GLYPHS.length;
    ctx.fillText(RUNE_GLYPHS[i], Math.cos(ang) * pentRadius * 0.92, Math.sin(ang) * pentRadius * 0.92);
  }
  ctx.restore();

  ctx.restore();

  // 4. Crackling crimson-violet lightning conduits from staff tip to target pentagram
  if (t >= 0.25 && t < INFERNAL_IMPACT_TIME + 0.08) {
    const arcCount = chargeNorm > 0.65 ? 3 : 2;
    for (let a = 0; a < arcCount; a++) {
      ctx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const bx = cx + (tx - cx) * f;
        const arcLift = Math.sin(f * Math.PI) * (58 + a * 26);
        const by = (cy - 12) + (ty - 20 - (cy - 12)) * f - arcLift;
        const jit = s === 0 || s === segs ? 0 : Math.sin(time * 42 + s * 7.3 + a * 11.1) * (10 + chargeNorm * 14);
        if (s === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx + jit * 0.6, by + jit);
      }
      ctx.strokeStyle = a === 0 ? 'rgba(255, 224, 158, 0.92)' : a === 1 ? 'rgba(255, 48, 72, 0.8)' : 'rgba(186, 62, 255, 0.72)';
      ctx.lineWidth = a === 0 ? 2.4 : 3.2;
      ctx.stroke();
    }
  }

  // 5. Rising dark-fire ember particles during charge
  if (t < INFERNAL_IMPACT_TIME + 0.35) {
    const count = 18;
    for (let i = 0; i < count; i++) {
      const seed = i * 19.37;
      const life = ((time * (1.6 + (i % 3) * 0.4) + seed) % 1);
      const px = tx + Math.sin(seed + time * 3.1) * (pentRadius * 0.78);
      const py = ty - life * (90 + chargeNorm * 190);
      const size = (1 - life) * (3.5 + (i % 3) * 1.4);
      ctx.fillStyle = i % 3 === 0 ? `rgba(255, 212, 120, ${fadeOut * (1 - life)})` : i % 2 === 0 ? `rgba(255, 44, 62, ${fadeOut * (1 - life)})` : `rgba(148, 28, 198, ${fadeOut * (1 - life)})`;
      ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size * 1.4);
    }
  }

  // 6. Cataclysmic vertical Infernal Judgment pillar on impact!
  if (t >= INFERNAL_IMPACT_TIME) {
    const impactAge = t - INFERNAL_IMPACT_TIME;
    const beamWidth = Math.max(4, (132 - impactAge * 135) * Math.min(1, impactAge * 18 + 0.35));
    const coreWidth = beamWidth * 0.44;
    const pillarTop = ty - 620;
    const beamAlpha = Math.max(0, 1 - postImpact * 1.18);

    // Outer dark-violet/crimson inferno column
    const colGrad = ctx.createLinearGradient(tx - beamWidth, 0, tx + beamWidth, 0);
    colGrad.addColorStop(0, 'rgba(92, 12, 118, 0)');
    colGrad.addColorStop(0.24, `rgba(168, 18, 52, ${beamAlpha * 0.85})`);
    colGrad.addColorStop(0.5, `rgba(255, 110, 42, ${beamAlpha * 0.96})`);
    colGrad.addColorStop(0.76, `rgba(168, 18, 52, ${beamAlpha * 0.85})`);
    colGrad.addColorStop(1, 'rgba(92, 12, 118, 0)');
    ctx.fillStyle = colGrad;
    ctx.fillRect(tx - beamWidth, pillarTop, beamWidth * 2, 632);

    // Blazing white-gold judgment core
    ctx.fillStyle = `rgba(255, 244, 210, ${beamAlpha * 0.94})`;
    ctx.fillRect(tx - coreWidth * 0.5, pillarTop, coreWidth, 626);

    // Vertical dark-fire ribbon fractures
    ctx.fillStyle = `rgba(28, 6, 36, ${beamAlpha * 0.58})`;
    for (let k = 0; k < 6; k++) {
      const fx = tx + Math.sin(time * 26 + k * 2.1) * (beamWidth * 0.55);
      const fy = pillarTop + ((k * 96 + time * 420) % 580);
      ctx.fillRect(fx - 3, fy, 6, 46);
    }

    // Expanding horizontal shockwave blast ring at floor level
    const waveR = 32 + postImpact * 225;
    ctx.strokeStyle = `rgba(255, 198, 112, ${beamAlpha * 0.85})`;
    ctx.lineWidth = Math.max(1, (1 - postImpact) * 8);
    ctx.beginPath();
    ctx.ellipse(tx, ty - 8, waveR, waveR * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(235, 34, 62, ${beamAlpha * 0.72})`;
    ctx.lineWidth = Math.max(1, (1 - postImpact) * 5);
    ctx.beginPath();
    ctx.ellipse(tx, ty - 14, waveR * 0.78, waveR * 0.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
