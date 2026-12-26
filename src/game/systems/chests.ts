import { getSpritePack } from '../spriteImages';
import type { AreaId, Rect } from '../types';

export type ChestStyle = 'wood' | 'iron' | 'gilded' | 'thermal';

export interface ChestDef {
  id: string;
  areaId: AreaId;
  x: number;
  y: number; // ground/platform surface Y (chest sits squarely on top)
  style: ChestStyle;
  /** Cyan/blue soul inventory pickups (HP heal + lantern/staff resource). */
  souls: number;
  /** Optional crimson-red shared Soul Energy points (recharges Soul Meter directly!). */
  thermalEnergy?: number;
  /** Visual count of red thermal energy orbs burst on open. */
  thermalOrbs?: number;
}

/**
 * Curated, rarer Storage Containers across the campaign (4 total, down from 5):
 *   - 2 standard Soul Reliquaries (`woods`, `city`): grant cyan soul pickups.
 *   - 2 rare Thermal Energy Chests (`valley`, `fortress`): grant BOTH cyan souls
 *     AND crimson-red shared Soul Energy points that recharge the Soul Meter directly.
 *   - Persisted per save slot via `openedChests`.
 */
export const CHESTS_BY_AREA: Partial<Record<AreaId, ChestDef[]>> = {
  woods: [
    {
      id: 'chest_woods_1',
      areaId: 'woods',
      x: 1185,
      y: 410,
      style: 'wood',
      souls: 12,
    },
  ],
  city: [
    {
      id: 'chest_city_1',
      areaId: 'city',
      x: 1640,
      y: 392,
      style: 'iron',
      souls: 16,
    },
  ],
  valley: [
    {
      id: 'chest_valley_1',
      areaId: 'valley',
      x: 1990,
      y: 382,
      style: 'thermal',
      souls: 16,
      thermalEnergy: 40,
      thermalOrbs: 2,
    },
  ],
  fortress: [
    {
      id: 'chest_fortress_1',
      areaId: 'fortress',
      x: 1655,
      y: 392,
      style: 'thermal',
      souls: 20,
      thermalEnergy: 60,
      thermalOrbs: 3,
    },
  ],
};

export const ALL_CHESTS: ChestDef[] = Object.values(CHESTS_BY_AREA).flatMap((list) => list ?? []);

export function isThermalChest(ch: ChestDef): boolean {
  return ch.style === 'thermal' || (ch.thermalEnergy ?? 0) > 0;
}

export function findNearbyChest(
  chests: ChestDef[],
  openedChests: Set<string>,
  player: Rect
): ChestDef | null {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  for (const ch of chests) {
    if (openedChests.has(ch.id)) continue;
    if (Math.hypot(px - ch.x, py - (ch.y - 22)) < 72) {
      return ch;
    }
  }
  return null;
}

/**
 * Draws the upgraded pixel-art Soul Reliquary or rare Thermal Energy Chest
 * using our dedicated sprite sheet with smooth lid opening animation and aura.
 */
export function drawChest(
  ctx: CanvasRenderingContext2D,
  ch: ChestDef,
  time: number,
  openProgress: number,
  highlight: boolean
): void {
  const thermal = isThermalChest(ch);
  const pack = getSpritePack();
  const isOpen = openProgress >= 0.35;
  const frameIdx = thermal ? (isOpen ? 3 : 2) : isOpen ? 1 : 0;
  const sprite = pack.storageChests[frameIdx];

  ctx.save();

  // Soft ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(ch.x, ch.y - 1, 28, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const pulse = 0.5 + Math.sin(time * (thermal ? 5.2 : 3.8) + ch.x * 0.05) * 0.5;

  // Ambient aura so rare Thermal Chests clearly communicate their fiery energy reward
  if (openProgress < 0.05) {
    const auraR = highlight ? 66 + pulse * 12 : thermal ? 50 + pulse * 10 : 34 + pulse * 6;
    const g = ctx.createRadialGradient(ch.x, ch.y - 22, 4, ch.x, ch.y - 22, auraR);
    if (thermal) {
      g.addColorStop(0, `rgba(255, 86, 48, ${highlight ? 0.52 : 0.28})`);
      g.addColorStop(0.55, `rgba(220, 42, 56, ${highlight ? 0.24 : 0.1})`);
      g.addColorStop(1, 'rgba(220, 42, 56, 0)');
    } else {
      g.addColorStop(0, `rgba(176, 226, 255, ${highlight ? 0.45 : 0.16})`);
      g.addColorStop(1, 'rgba(176, 226, 255, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ch.x, ch.y - 22, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Opening radiance burst
  if (openProgress > 0.05) {
    const og = ctx.createRadialGradient(ch.x, ch.y - 28, 2, ch.x, ch.y - 34, 60 * openProgress);
    if (thermal) {
      og.addColorStop(0, `rgba(255, 196, 108, ${0.55 * openProgress})`);
      og.addColorStop(0.5, `rgba(255, 62, 58, ${0.32 * openProgress})`);
      og.addColorStop(1, 'rgba(255, 42, 42, 0)');
    } else {
      og.addColorStop(0, `rgba(196, 236, 255, ${0.46 * openProgress})`);
      og.addColorStop(1, 'rgba(148, 206, 255, 0)');
    }
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(ch.x, ch.y - 30, 60, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle squash/stretch bounce right as the lid pops open
  let scaleX = 1;
  let scaleY = 1;
  if (openProgress > 0 && openProgress < 1) {
    const pop = Math.sin(openProgress * Math.PI);
    scaleX = 1 + pop * 0.08;
    scaleY = 1 - pop * 0.06;
  }

  if (sprite && sprite.w > 8 && sprite.h > 8) {
    // Draw aligned to the bottom baseline of the sprite cell for crisp grounded contact
    const targetW = thermal ? 66 : 62;
    const scale = targetW / sprite.w;
    const dw = Math.round(sprite.w * scale * scaleX);
    const dh = Math.round(sprite.h * scale * scaleY);
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(ch.x), Math.round(ch.y + 4));
    ctx.drawImage(sprite.canvas, -Math.round(dw / 2), -dh, dw, dh);
    ctx.imageSmoothingEnabled = prevSmooth;
  } else {
    // Crisp fallback silhouette while sheet finishes decoding
    const w = 42;
    const h = 30;
    const x = Math.round(ch.x - w / 2);
    const y = Math.round(ch.y - h);
    ctx.fillStyle = thermal ? '#2a1618' : '#3a2b20';
    ctx.fillRect(x, y + 8, w, h - 8);
    ctx.fillStyle = thermal ? '#ff6a33' : '#9cc8e6';
    ctx.fillRect(x + 2, y + 10, w - 4, 3);
    ctx.fillStyle = thermal ? '#e6a84c' : '#7b8799';
    ctx.fillRect(ch.x - 4, y + 12, 8, 8);
  }

  ctx.restore();

  // Rising ambient motes on unopened Thermal Energy Chests
  if (thermal && openProgress < 0.08) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const cy = ((time * 22 + i * 17 + ch.x * 0.13) % 38);
      const cx = ch.x + Math.sin(time * 3 + i * 2.4) * 14;
      const alpha = Math.max(0, 1 - cy / 38) * 0.78;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 118, 56, ${alpha})` : `rgba(255, 212, 118, ${alpha})`;
      ctx.fillRect(Math.round(cx), Math.round(ch.y - 26 - cy), 2, 2);
    }
    ctx.restore();
  }
}
