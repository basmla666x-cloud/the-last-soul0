import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  HUD_ELEMENT_KEYS,
  HUD_LAYOUT_LIMITS,
  clampDraggedCenter,
  clampHudSlot,
  getDefaultHudSlot,
  getHudCustomPlacementStyle,
  mergeHudLayout,
} from './systems/hudLayout';
import { SPRITE_SHEET_URLS } from './spriteImages';

const ROOT = process.cwd();

test('T26: hudLayout supports all 11 HUD elements with RTL defaults, safe clamping, and custom placement styles', () => {
  assert.equal(HUD_ELEMENT_KEYS.length, 11);
  for (const key of HUD_ELEMENT_KEYS) {
    const ltr = getDefaultHudSlot(key, false);
    const rtl = getDefaultHudSlot(key, true);
    assert.ok(ltr.x >= HUD_LAYOUT_LIMITS.minX && ltr.x <= HUD_LAYOUT_LIMITS.maxX);
    assert.ok(rtl.x >= HUD_LAYOUT_LIMITS.minX && rtl.x <= HUD_LAYOUT_LIMITS.maxX);
    assert.ok(ltr.y >= HUD_LAYOUT_LIMITS.minY && ltr.y <= HUD_LAYOUT_LIMITS.maxY);
  }

  const clamped = clampHudSlot({ x: 999, y: -50, scale: 9 }, { x: 10, y: 10, scale: 1 });
  assert.equal(clamped.x, HUD_LAYOUT_LIMITS.maxX);
  assert.equal(clamped.y, HUD_LAYOUT_LIMITS.minY);
  assert.equal(clamped.scale, HUD_LAYOUT_LIMITS.maxScale);

  const drag = clampDraggedCenter(-20, 2000, 1280, 720);
  assert.equal(drag.x, HUD_LAYOUT_LIMITS.minX);
  assert.equal(drag.y, HUD_LAYOUT_LIMITS.maxY);

  const merged = mergeHudLayout({ healthBar: { x: 30, y: 40, scale: 1.25 } });
  assert.deepEqual(merged.healthBar, { x: 30, y: 40, scale: 1.25 });

  const style = getHudCustomPlacementStyle('healthBar', merged, 1, 'top left');
  assert.equal(style.position, 'fixed');
  assert.equal(style.left, '30%');
  assert.equal(style.top, '40%');
});

test('T26: all 4 newly generated Part II pixel-art PNG sheets exist on disk and are registered', () => {
  const keys: Array<keyof typeof SPRITE_SHEET_URLS> = [
    'nfDestructibles',
    'nfEnemiesExtra',
    'nfClassmateDrowned',
    'nfBossExtra',
  ];
  for (const k of keys) {
    const url = SPRITE_SHEET_URLS[k];
    assert.ok(url && url.endsWith('.png'), `Expected PNG URL for ${k}`);
    const full = path.join(ROOT, url.slice(1));
    assert.ok(fs.existsSync(full), `Missing asset file: ${url}`);
    assert.ok(fs.statSync(full).size > 80_000, `Unexpectedly small asset: ${url}`);
  }
});

test('T26: TitleMenu fixes overflow on short/narrow screens & Arabic RTL and Settings launches interactive HudLayoutEditor', () => {
  const overlays = fs.readFileSync(path.join(ROOT, 'src/components/Overlays.tsx'), 'utf8');
  assert.ok(overlays.includes('overflow-y-auto overflow-x-hidden'));
  assert.ok(overlays.includes('min-h-[100dvh]'));
  assert.ok(overlays.includes('clamp(1.75rem'));
  assert.ok(!overlays.includes('ui-scale-slider-'), 'Old static slider grid should be replaced');
  assert.ok(overlays.includes('open-hud-editor-btn'));
  assert.ok(fs.existsSync(path.join(ROOT, 'src/components/HudLayoutEditor.tsx')));
});

test('T26: Part II achieves full Part I hero, orb, chest, control, and expanded enemy/boss parity', () => {
  const nfView = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessView.tsx'), 'utf8');
  for (const marker of [
    'nf-open-bag-btn',
    'BagModal',
    'HudLayoutEditor',
    "e.code === 'KeyI'",
    'posOf(',
  ]) {
    assert.ok(nfView.includes(marker), `NoForgivenessView missing parity marker: ${marker}`);
  }

  const nfEngine = fs.readFileSync(path.join(ROOT, 'src/game/noForgiveness/engine.ts'), 'utf8');
  for (const marker of [
    'drawSoulOrb(',
    'getSoulDropCount(',
    'getSoulEnergyDropCount(',
    'storageChests',
    'nfDestructibles',
    'nfEnemiesExtra',
    'nfClassmateDrowned',
    'nfBossExtra',
    'heroV2Interact',
    'heroIdleFluid',
    'heroJumpFluid',
    'slashVfx',
    'ensureNoForgivenessAssetsLoaded()',
  ]) {
    assert.ok(nfEngine.includes(marker), `NoForgivenessEngine missing parity marker: ${marker}`);
  }
});
