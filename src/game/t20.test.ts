import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BOSS_DAMAGE_TABLE, ENEMY_PROFILES } from './enemyData';
import { AREAS } from './levels';
import {
  INFERNAL_AOE_RADIUS,
  INFERNAL_DAMAGE,
  INFERNAL_DURATION,
  INFERNAL_IMPACT_TIME,
  INFERNAL_SOUL_COST,
  findInfernalTarget,
} from './systems/infernalJudgment';
import { WEAPON_ORDER, WEAPONS } from './weapons';
import { BIOME_TILE_SPECS } from './worldTiles';

const ASSETS_DIR = path.resolve(process.cwd(), 'src/assets/images');

test('T20: all 6 newly generated pixel-art sprite sheets and ground tilesets exist and are non-trivial', () => {
  const expectedFiles = [
    'lucifer_staff_sheet_1798277696418.jpg',
    'hero_combat_combos_1798277696025.jpg',
    'ground_tiles_nature_1798277697727.jpg',
    'ground_tiles_gothic_1798277698235.jpg',
    'world_props_a_1798277700513.jpg',
    'world_props_b_1798277699596.jpg',
  ];
  for (const name of expectedFiles) {
    const p = path.join(ASSETS_DIR, name);
    assert.ok(fs.existsSync(p), `Missing generated asset: ${name}`);
    const stat = fs.statSync(p);
    assert.ok(stat.size > 30_000, `Asset ${name} unexpectedly small (${stat.size} bytes)`);
  }
});

test('T20: Lucifer Staff is registered, balanced, bilingual, and placed on solid ground in valley', () => {
  assert.ok(WEAPON_ORDER.includes('lucifer_staff'));
  const staff = WEAPONS.lucifer_staff;
  assert.ok(staff.nameEn.includes('Lucifer'));
  assert.ok(staff.nameAr.includes('لوسيفر'));
  assert.equal(staff.breaksShieldOnLight, true);
  assert.ok(staff.lightDamage >= 24 && staff.heavyDamage >= 50);

  const valleyPickups = AREAS.valley.weaponPickups ?? [];
  const pickup = valleyPickups.find((w) => w.weaponId === 'lucifer_staff');
  assert.ok(pickup, 'wp_lucifer_staff pickup missing in valley');
  const onSolidPlatform = AREAS.valley.platforms.some(
    (pl) =>
      !pl.oneWay &&
      pl.kind !== 'gate' &&
      pickup.x >= pl.x + 24 &&
      pickup.x <= pl.x + pl.w - 24 &&
      Math.abs(pickup.y - pl.y) <= 4
  );
  assert.ok(onSolidPlatform, `Lucifer's Staff pickup at (${pickup.x}, ${pickup.y}) is not on a solid valley platform`);
});

test('T20: Infernal Judgment targeter prioritizes active boss, then nearest living enemy in front', () => {
  assert.equal(INFERNAL_SOUL_COST, 10);
  assert.ok(INFERNAL_DAMAGE >= 120);
  assert.ok(INFERNAL_IMPACT_TIME > 0.8 && INFERNAL_IMPACT_TIME < INFERNAL_DURATION);
  assert.ok(INFERNAL_AOE_RADIUS >= 100);

  const bossTarget = findInfernalTarget(
    [{ id: 'e1', x: 300, y: 460, w: 28, h: 60, hp: 40 }],
    { x: 520, y: 390, w: 72, h: 130, hp: 300, active: true, defeated: false },
    260,
    520,
    1
  );
  assert.equal(bossTarget.isBoss, true);
  assert.equal(bossTarget.x, 556);

  const enemyTarget = findInfernalTarget(
    [
      { id: 'back', x: 140, y: 460, w: 24, h: 60, hp: 50 },
      { id: 'dead', x: 290, y: 460, w: 24, h: 60, hp: 0, dead: true },
      { id: 'front', x: 360, y: 460, w: 24, h: 60, hp: 50 },
    ],
    null,
    260,
    520,
    1
  );
  assert.equal(enemyTarget.isBoss, false);
  assert.equal(enemyTarget.enemyId, 'front');
});

test('T20: all realms map cleanly to bespoke nature or gothic seamless ground tilesets', () => {
  const areaIds = Object.keys(AREAS);
  for (const id of areaIds) {
    const spec = BIOME_TILE_SPECS[id as keyof typeof BIOME_TILE_SPECS];
    assert.ok(spec, `Missing BIOME_TILE_SPECS entry for ${id}`);
    assert.ok(spec.sheet === 'nature' || spec.sheet === 'gothic');
    assert.ok(spec.topCol >= 0 && spec.topCol <= 3);
    assert.ok(spec.subCol >= 0 && spec.subCol <= 3);
  }
});

test('T20: combat balance raises enemy and boss damage moderately without flattening difficulty curve', () => {
  assert.ok(ENEMY_PROFILES.watcher.baseDamage > 12);
  assert.ok(ENEMY_PROFILES.charger.baseDamage > 14);
  assert.ok(ENEMY_PROFILES.sentinel.baseDamage > 18);
  assert.ok(BOSS_DAMAGE_TABLE.denial.melee > 16);
  assert.ok(BOSS_DAMAGE_TABLE.despair.melee > BOSS_DAMAGE_TABLE.wrath.melee);
  assert.ok(BOSS_DAMAGE_TABLE.wrath.melee > BOSS_DAMAGE_TABLE.apathy.melee);
});

test('T20: engine, sprites, audio, and Season 2 wire chromatic parry, Soul Resonance, worldTiles, and props A/B', () => {
  const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
  const spritesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/sprites.ts'), 'utf8');
  const audioSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/audio.ts'), 'utf8');
  const nfSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/noForgiveness/engine.ts'), 'utf8');

  assert.ok(engineSrc.includes('chromaticAberrationTimer'));
  assert.ok(engineSrc.includes('soulResonanceActive'));
  assert.ok(engineSrc.includes('tryInfernalJudgment'));
  assert.ok(engineSrc.includes('drawBiomeGroundTile'));
  assert.ok(engineSrc.includes('drawInfernalJudgment'));
  assert.ok(engineSrc.includes('tryParry'));

  assert.ok(spritesSrc.includes('heroCombatCombos'));
  assert.ok(spritesSrc.includes('luciferStaff'));
  assert.ok(spritesSrc.includes('worldPropsA'));
  assert.ok(spritesSrc.includes('worldPropsB'));
  assert.ok(spritesSrc.includes("case 'lantern':"));

  assert.ok(audioSrc.includes('playParryDeflect'));
  assert.ok(audioSrc.includes('playSoulResonanceIgnite'));
  assert.ok(audioSrc.includes('playInfernalJudgment'));

  assert.ok(nfSrc.includes('playParryDeflect'));
  assert.ok(nfSrc.includes('rgba(255, 56, 86'));
});
