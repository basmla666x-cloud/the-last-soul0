import type { AreaDef, AreaId, PlatformDef } from './types';

export interface TilesetImageRef {
  nature: HTMLImageElement | null;
  gothic: HTMLImageElement | null;
}

interface BiomeTileSpec {
  sheet: 'nature' | 'gothic';
  topCol: number;
  subCol: number;
  /** Fraction of top of cell to skip so the painted ground lip sits flush with pl.y */
  topCropFrac: number;
  /** Fraction of height to sample for surface band */
  topHeightFrac: number;
  rimHighlight: string;
  rimShadow: string;
  /** Optional realm color-grade wash over subterranean strata so stone blends with atmosphere */
  subTint?: string;
  accentDot?: string;
}

/**
 * Maps each area to its bespoke 2x4 seamless pixel-art ground tileset
 * (nature sheet: woods, swamp, valley, rooftop;
 *  gothic sheet: city, station, fortress, void).
 */
export const BIOME_TILE_SPECS: Record<AreaId, BiomeTileSpec> = {
  prologue: {
    sheet: 'nature',
    topCol: 3,
    subCol: 3,
    topCropFrac: 0.14,
    topHeightFrac: 0.34,
    rimHighlight: 'rgba(218, 212, 198, 0.25)',
    rimShadow: 'rgba(10, 8, 12, 0.65)',
  },
  woods: {
    sheet: 'nature',
    topCol: 0,
    subCol: 0,
    topCropFrac: 0.13,
    topHeightFrac: 0.35,
    rimHighlight: 'rgba(155, 198, 128, 0.30)',
    rimShadow: 'rgba(8, 12, 10, 0.72)',
    accentDot: 'rgba(130, 178, 96, 0.55)',
  },
  swamp: {
    sheet: 'nature',
    topCol: 1,
    subCol: 1,
    topCropFrac: 0.13,
    topHeightFrac: 0.35,
    rimHighlight: 'rgba(118, 168, 134, 0.28)',
    rimShadow: 'rgba(7, 13, 12, 0.74)',
    accentDot: 'rgba(108, 190, 145, 0.5)',
  },
  valley: {
    sheet: 'nature',
    topCol: 2,
    subCol: 2,
    topCropFrac: 0.13,
    topHeightFrac: 0.34,
    rimHighlight: 'rgba(220, 210, 232, 0.32)',
    rimShadow: 'rgba(16, 12, 22, 0.72)',
    subTint: 'rgba(54, 42, 74, 0.56)',
    accentDot: 'rgba(212, 198, 228, 0.45)',
  },
  rooftop: {
    sheet: 'nature',
    topCol: 3,
    subCol: 3,
    topCropFrac: 0.13,
    topHeightFrac: 0.35,
    rimHighlight: 'rgba(248, 200, 152, 0.34)',
    rimShadow: 'rgba(18, 14, 22, 0.70)',
    accentDot: 'rgba(255, 198, 142, 0.45)',
  },
  city: {
    sheet: 'gothic',
    topCol: 0,
    subCol: 0,
    topCropFrac: 0.11,
    topHeightFrac: 0.37,
    rimHighlight: 'rgba(168, 190, 216, 0.34)',
    rimShadow: 'rgba(6, 9, 14, 0.76)',
    accentDot: 'rgba(145, 178, 220, 0.4)',
  },
  station: {
    sheet: 'gothic',
    topCol: 1,
    subCol: 1,
    topCropFrac: 0.11,
    topHeightFrac: 0.37,
    rimHighlight: 'rgba(226, 192, 122, 0.35)',
    rimShadow: 'rgba(8, 10, 14, 0.76)',
    accentDot: 'rgba(228, 186, 108, 0.5)',
  },
  fortress: {
    sheet: 'gothic',
    topCol: 2,
    subCol: 2,
    topCropFrac: 0.11,
    topHeightFrac: 0.37,
    rimHighlight: 'rgba(255, 140, 68, 0.42)',
    rimShadow: 'rgba(10, 5, 6, 0.80)',
    accentDot: 'rgba(255, 118, 42, 0.65)',
  },
  void: {
    sheet: 'gothic',
    topCol: 3,
    subCol: 3,
    topCropFrac: 0.12,
    topHeightFrac: 0.30,
    rimHighlight: 'rgba(202, 224, 255, 0.38)',
    rimShadow: 'rgba(5, 6, 12, 0.82)',
    subTint: 'rgba(18, 22, 42, 0.38)',
    accentDot: 'rgba(182, 212, 255, 0.55)',
  },
  ending: {
    sheet: 'nature',
    topCol: 3,
    subCol: 3,
    topCropFrac: 0.13,
    topHeightFrac: 0.35,
    rimHighlight: 'rgba(255, 226, 186, 0.36)',
    rimShadow: 'rgba(20, 15, 22, 0.65)',
  },
};

function hashTile(n: number): number {
  let x = (n * 374761393) | 0;
  x = ((x ^ (x >> 13)) * 1274126177) | 0;
  return (x ^ (x >> 16)) >>> 0;
}

/**
 * Draws a rich, seamless pixel-art ground/solid block for the active realm.
 * Samples the top surface row of the 2x4 tileset flush with `pl.y` and repeats
 * deep subterranean strata below with alternating flip variations to prevent tiling repetition.
 */
export function drawBiomeGroundTile(
  ctx: CanvasRenderingContext2D,
  pl: PlatformDef,
  area: AreaDef,
  tiles: TilesetImageRef,
  time: number,
  viewMinX?: number,
  viewMaxX?: number
): boolean {
  const spec = BIOME_TILE_SPECS[area.id] ?? BIOME_TILE_SPECS.woods;
  const img = spec.sheet === 'nature' ? tiles.nature : tiles.gothic;
  if (!img || !img.complete || img.naturalWidth <= 0) {
    return false;
  }

  const visLeft = viewMinX !== undefined ? Math.max(pl.x, viewMinX) : pl.x;
  const visRight = viewMaxX !== undefined ? Math.min(pl.x + pl.w, viewMaxX) : pl.x + pl.w;
  if (visRight <= visLeft) return true;

  const cellW = img.naturalWidth / 4;
  const cellH = img.naturalHeight / 2;
  const padX = Math.max(2, cellW * 0.015);
  const srcTopX = spec.topCol * cellW + padX;
  const srcTopW = cellW - padX * 2;
  const srcTopY = cellH * spec.topCropFrac;
  const srcTopH = cellH * spec.topHeightFrac;

  const srcSubX = spec.subCol * cellW + padX;
  const srcSubW = cellW - padX * 2;
  const srcSubY = cellH + Math.max(3, cellH * 0.03);
  const srcSubH = cellH - Math.max(6, cellH * 0.06);

  const drawTileW = 128;
  const surfaceH = Math.min(pl.h, 58);

  ctx.save();
  ctx.beginPath();
  ctx.rect(pl.x, pl.y, pl.w, pl.h);
  ctx.clip();

  // Disable smoothing for crisp pixel-art edges
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;

  // Deep base backing to eliminate any sub-pixel seam
  ctx.fillStyle = area.palette.groundFill;
  ctx.fillRect(visLeft, pl.y, visRight - visLeft, pl.h);

  // Subterranean strata tiled cleanly below the lip with prime-staggered offsets (no mirror butterfly seams)
  if (pl.h > surfaceH - 6) {
    const subTileW = 192;
    const subStartY = pl.y + Math.max(12, surfaceH - 10);
    const subTileH = 112;
    let row = 0;
    for (let y = subStartY; y < pl.y + pl.h; y += subTileH) {
      const h = Math.min(subTileH, pl.y + pl.h - y);
      const fracH = h / subTileH;
      const offsetX = (row * 73) % subTileW;
      const firstX = pl.x - offsetX + Math.floor(Math.max(0, visLeft - (pl.x - offsetX)) / subTileW) * subTileW;
      for (let x = firstX; x < visRight; x += subTileW) {
        ctx.drawImage(img, srcSubX, srcSubY, srcSubW, srcSubH * fracH, x, y, subTileW + 1, h + 1);
      }
      row++;
    }
    // Atmospheric color-grade wash over subterranean rock so strata harmonize with each realm
    if (spec.subTint) {
      ctx.fillStyle = spec.subTint;
      ctx.fillRect(visLeft, subStartY, visRight - visLeft, pl.y + pl.h - subStartY);
    }
  }

  // Top surface lip row — flush with pl.y for crisp grounding (culled to visible viewport!)
  const firstTopX = pl.x + Math.floor(Math.max(0, visLeft - pl.x) / drawTileW) * drawTileW;
  for (let x = firstTopX; x < visRight; x += drawTileW) {
    const remW = Math.min(drawTileW, pl.x + pl.w - x);
    const fracW = remW / drawTileW;
    ctx.drawImage(
      img,
      srcTopX,
      srcTopY,
      srcTopW * fracW,
      srcTopH,
      x,
      pl.y,
      remW + 1,
      surfaceH + 1
    );
  }

  ctx.imageSmoothingEnabled = prevSmooth;

  // Soft mortar/overhang shadow band blending the paved surface lip into the subterranean rock
  if (pl.h > surfaceH + 8) {
    const seamY = pl.y + surfaceH - 12;
    const seamGrad = ctx.createLinearGradient(0, seamY, 0, seamY + 26);
    seamGrad.addColorStop(0, 'rgba(0,0,0,0)');
    seamGrad.addColorStop(0.45, 'rgba(8,6,14,0.68)');
    seamGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(visLeft, seamY, visRight - visLeft, 26);
  }

  // Ambient depth shadow gradient descending into the pit
  if (pl.h > 44) {
    const grad = ctx.createLinearGradient(0, pl.y, 0, pl.y + pl.h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.28, 'rgba(0,0,0,0.14)');
    grad.addColorStop(0.72, 'rgba(0,0,0,0.52)');
    grad.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
  }

  // Subtle fortress magma pulse / void astral sheen / city puddle glints
  if (area.id === 'fortress') {
    const pulse = 0.14 + Math.sin(time * 2.4 + pl.x * 0.01) * 0.08;
    ctx.fillStyle = `rgba(255, 102, 28, ${pulse})`;
    for (let x = pl.x + 28; x < pl.x + pl.w - 28; x += 116) {
      ctx.fillRect(x, pl.y + surfaceH - 6, 36, 2);
      ctx.fillRect(x + 14, pl.y + surfaceH + 26, 22, 2);
    }
  } else if (area.id === 'void') {
    const pulse = 0.16 + Math.sin(time * 1.9 + pl.x * 0.015) * 0.08;
    ctx.fillStyle = `rgba(176, 208, 255, ${pulse})`;
    for (let x = pl.x + 22; x < pl.x + pl.w - 22; x += 98) {
      ctx.fillRect(x, pl.y + 3, 28, 2);
    }
  } else if (area.id === 'city') {
    ctx.fillStyle = 'rgba(172, 204, 240, 0.16)';
    for (let x = pl.x + 16; x < pl.x + pl.w - 40; x += 140) {
      ctx.fillRect(x, pl.y + 2, 42, 2);
    }
  }

  // Crisp top edge highlight & side framing bevels
  ctx.fillStyle = spec.rimHighlight;
  ctx.fillRect(pl.x, pl.y, pl.w, 2);
  ctx.fillStyle = spec.rimShadow;
  ctx.fillRect(pl.x, pl.y + 2, pl.w, 2);

  // Side end-caps for floating/island blocks so edges look handcrafted
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(pl.x, pl.y, 4, pl.h);
  ctx.fillRect(pl.x + pl.w - 4, pl.y, 4, pl.h);
  ctx.fillStyle = spec.rimHighlight;
  ctx.fillRect(pl.x + 4, pl.y, 1, Math.min(pl.h, surfaceH));
  ctx.fillRect(pl.x + pl.w - 5, pl.y, 1, Math.min(pl.h, surfaceH));

  // Small organic details along the lip (moss tufts, ash pebbles, rivets)
  if (spec.accentDot) {
    ctx.fillStyle = spec.accentDot;
    for (let x = pl.x + 18; x < pl.x + pl.w - 18; x += 48) {
      const h = hashTile(x * 7 + area.index * 19);
      if ((h % 3) !== 0) {
        const w = 4 + (h % 6);
        const drop = (h % 5);
        ctx.fillRect(x, pl.y + drop, w, 3);
      }
    }
  }

  ctx.restore();
  return true;
}

/**
 * Draws a thin one-way stone/wood/bridge ledge using the biome surface lip
 * framed by sculpted pixel-art corbel brackets and hanging moss/rivets.
 */
export function drawBiomeLedgeTile(
  ctx: CanvasRenderingContext2D,
  pl: PlatformDef,
  area: AreaDef,
  tiles: TilesetImageRef
): boolean {
  const spec = BIOME_TILE_SPECS[area.id] ?? BIOME_TILE_SPECS.woods;
  const img = spec.sheet === 'nature' ? tiles.nature : tiles.gothic;
  if (!img || !img.complete || img.naturalWidth <= 0) {
    return false;
  }

  const cellW = img.naturalWidth / 4;
  const cellH = img.naturalHeight / 2;
  const padX = Math.max(2, cellW * 0.015);
  const srcTopX = spec.topCol * cellW + padX;
  const srcTopW = cellW - padX * 2;
  const srcTopY = cellH * spec.topCropFrac;
  const srcTopH = cellH * Math.min(0.24, spec.topHeightFrac);

  const ledgeH = Math.max(pl.h, 18);
  const drawTileW = 104;

  ctx.save();
  // Drop shadow beneath ledge
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(pl.x + 4, pl.y + ledgeH, pl.w - 8, 5);

  ctx.beginPath();
  ctx.rect(pl.x, pl.y, pl.w, ledgeH);
  ctx.clip();

  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = area.palette.groundFill;
  ctx.fillRect(pl.x, pl.y, pl.w, ledgeH);

  for (let x = pl.x; x < pl.x + pl.w; x += drawTileW) {
    const remW = Math.min(drawTileW, pl.x + pl.w - x);
    const fracW = remW / drawTileW;
    ctx.drawImage(
      img,
      srcTopX,
      srcTopY,
      srcTopW * fracW,
      srcTopH,
      x,
      pl.y,
      remW + 1,
      ledgeH + 1
    );
  }
  ctx.imageSmoothingEnabled = prevSmooth;

  // Top highlight & bottom underside bevel
  ctx.fillStyle = spec.rimHighlight;
  ctx.fillRect(pl.x, pl.y, pl.w, 2);
  ctx.fillStyle = spec.rimShadow;
  ctx.fillRect(pl.x, pl.y + ledgeH - 3, pl.w, 3);
  // End-cap iron/stone bands
  ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fillRect(pl.x, pl.y, 4, ledgeH);
  ctx.fillRect(pl.x + pl.w - 4, pl.y, 4, ledgeH);
  ctx.fillStyle = spec.rimHighlight;
  ctx.fillRect(pl.x + 2, pl.y + 2, 2, ledgeH - 5);
  ctx.fillRect(pl.x + pl.w - 4, pl.y + 2, 2, ledgeH - 5);

  ctx.restore();

  // Corbel underside brackets for grounded architectural silhouette
  ctx.fillStyle = area.palette.groundFill;
  ctx.fillRect(pl.x + 10, pl.y + ledgeH, 10, 6);
  ctx.fillRect(pl.x + 12, pl.y + ledgeH + 6, 6, 4);
  ctx.fillRect(pl.x + pl.w - 20, pl.y + ledgeH, 10, 6);
  ctx.fillRect(pl.x + pl.w - 18, pl.y + ledgeH + 6, 6, 4);

  if (spec.accentDot && (area.id === 'woods' || area.id === 'swamp')) {
    ctx.fillStyle = spec.accentDot;
    for (let x = pl.x + 22; x < pl.x + pl.w - 22; x += 38) {
      const h = hashTile(x * 13);
      const len = 5 + (h % 9);
      ctx.fillRect(x, pl.y + ledgeH - 1, 3, len);
    }
  }
  return true;
}
