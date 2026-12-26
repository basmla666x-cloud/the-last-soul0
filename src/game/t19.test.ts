import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CUTSCENES } from './cutscenes';
import { ENEMY_PROFILES } from './enemyData';
import { AREAS } from './levels';
import { SECRET_DIGITS, SECRET_PASSWORD } from './noForgiveness/secretCode';
import { ECHO_SHRINE_BG_URL, STATION_RAIN_BG_URL } from './spriteImages';
import { STORY_EVENTS_BY_AREA } from './storyEvents';
import { CHESTS_BY_AREA } from './systems/chests';
import { ALL_ECHO_SHRINES, computeShrineMaxHpBonus } from './systems/echoShrines';

const ROOT = process.cwd();
const EGYPTIAN_SLANG = ['لسه', 'عامل إيه', 'كويس', 'مش ', 'عشان', 'يلا', 'هعمل', 'بتاع', 'مفيش'];

test('T19: bespoke Echo Shrine & Station Rain pixel-art assets exist on disk', () => {
  for (const url of [ECHO_SHRINE_BG_URL, STATION_RAIN_BG_URL]) {
    assert.ok(url.startsWith('/src/assets/images/'), `Unexpected asset path: ${url}`);
    const fullPath = path.join(ROOT, url.slice(1));
    assert.ok(fs.existsSync(fullPath), `Missing image asset: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 20_000, `Asset unexpectedly small (${stat.size} bytes): ${url}`);
  }
});

test('T19: scene_call beat 0 uses STATION_RAIN_BG_URL without crash spoilers', () => {
  const callScene = CUTSCENES.scene_call;
  assert.ok(callScene, 'scene_call must exist');
  assert.equal(callScene.beats[0].backdropFlash, STATION_RAIN_BG_URL);
  const fullText = callScene.beats.map((b) => `${b.en} ${b.ar}`).join(' ');
  assert.ok(!/headlights|wipers|brake/i.test(fullText), 'scene_call must remain spoiler-free');
});

test('T19: all 7 Echo Shrines sit on verified non-oneWay solid platforms with safe clearance', () => {
  assert.equal(ALL_ECHO_SHRINES.length, 7);
  const maxBonus = computeShrineMaxHpBonus(new Set(ALL_ECHO_SHRINES.map((s) => s.id)));
  assert.equal(maxBonus, 56);

  for (const s of ALL_ECHO_SHRINES) {
    const area = AREAS[s.areaId];
    assert.ok(area, `Area missing for shrine ${s.id}`);
    assert.ok(s.x > 100 && s.x < area.width - 100, `Shrine ${s.id} out of X bounds`);

    const onSolid = area.platforms.some(
      (pl) => !pl.oneWay && s.x >= pl.x + 28 && s.x <= pl.x + pl.w - 28 && Math.abs(pl.y - s.y) <= 2
    );
    assert.ok(onSolid, `Shrine ${s.id} at (${s.x}, ${s.y}) is not on a solid non-oneWay platform`);

    for (const chest of CHESTS_BY_AREA[s.areaId] ?? []) {
      assert.ok(Math.abs(chest.x - s.x) >= 90, `Shrine ${s.id} too close to chest ${chest.id}`);
    }
    for (const node of area.puzzleNodes ?? []) {
      assert.ok(Math.abs(node.x - s.x) >= 120, `Shrine ${s.id} too close to puzzleNode ${node.id}`);
    }
    for (const sp of STORY_EVENTS_BY_AREA[s.areaId] ?? []) {
      assert.ok(Math.abs(sp.x - s.x) >= 100, `Shrine ${s.id} too close to storyProp ${sp.id}`);
    }
    for (const prop of area.props) {
      if (prop.kind === 'exitDoor' || prop.kind === 'whiteDoor') {
        assert.ok(Math.abs(prop.x - s.x) >= 110, `Shrine ${s.id} too close to door ${prop.kind}`);
      }
    }

    for (const te of s.trialEnemies ?? []) {
      assert.ok(Boolean(ENEMY_PROFILES[te.kind]), `Invalid enemy kind "${te.kind}" in shrine ${s.id}`);
    }

    const arJoined = `${s.titleAr} ${s.echoAr}`;
    for (const slang of EGYPTIAN_SLANG) {
      assert.ok(!arJoined.includes(slang), `Egyptian slang "${slang}" found in shrine ${s.id}`);
    }
  }
});

test('T19: combat juice, Echo Shrines, cipher ledger, and keypad hint bezel are wired', () => {
  const engineSrc = fs.readFileSync(path.join(ROOT, 'src/game/engine.ts'), 'utf8');
  const hudSrc = fs.readFileSync(path.join(ROOT, 'src/components/GameHud.tsx'), 'utf8');
  const bagSrc = fs.readFileSync(path.join(ROOT, 'src/components/BagModal.tsx'), 'utf8');
  const nfSrc = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessOverlay.tsx'), 'utf8');
  const audioSrc = fs.readFileSync(path.join(ROOT, 'src/game/audio.ts'), 'utf8');

  assert.equal(SECRET_PASSWORD, '10150724');
  assert.equal(SECRET_DIGITS.length, 8);

  for (const sym of [
    'playPerfectDodge',
    'playShrineActivate',
    'playCipherDiscover',
    'playGroundSlam',
    'playComboRankUp',
  ]) {
    assert.ok(audioSrc.includes(sym), `audio.ts missing ${sym}`);
    assert.ok(engineSrc.includes(sym), `engine.ts missing ${sym}`);
  }

  assert.ok(engineSrc.includes('afterimages'), 'engine.ts missing afterimages');
  assert.ok(engineSrc.includes('perfectDodgeCooldown'), 'engine.ts missing Perfect Dodge');
  assert.ok(engineSrc.includes('wasPlunge'), 'engine.ts missing Air-Plunge Ground Slam');
  assert.ok(engineSrc.includes('drawEchoShrine'), 'engine.ts missing drawEchoShrine');
  assert.ok(hudSrc.includes('stage-map-shrine'), 'GameHud missing shrine map marker');
  assert.ok(hudSrc.includes('stage-map-cipher'), 'GameHud missing cipher map marker');
  assert.ok(hudSrc.includes('hud-combo-rank'), 'GameHud missing combo rank badge');
  assert.ok(bagSrc.includes('bag-echo-shrines-card'), 'BagModal missing Echo Shrines card');
  assert.ok(bagSrc.includes('bag-cipher-ledger'), 'BagModal missing Cipher Ledger');
  assert.ok(nfSrc.includes('nf-discovered-bezel'), 'NoForgivenessOverlay missing discovered bezel');
});
