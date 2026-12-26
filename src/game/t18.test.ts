import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CUTSCENES } from './cutscenes';
import { UI_STRINGS } from './localization';
import {
  INTRO_DESK_BG_URL,
  MISSED_CALL_BG_URL,
  ROOFTOP_DAWN_KEYART_URL,
} from './spriteImages';

const toDiskPath = (url: string) => path.resolve(process.cwd(), url.replace(/^\//, ''));

test('T18: bespoke intro, missed-call, and rooftop dawn key-art assets exist on disk', () => {
  for (const url of [INTRO_DESK_BG_URL, MISSED_CALL_BG_URL, ROOFTOP_DAWN_KEYART_URL]) {
    const file = toDiskPath(url);
    assert.equal(fs.existsSync(file), true, `Missing asset on disk: ${file}`);
    assert.ok(fs.statSync(file).size > 20_000, `Asset looks unexpectedly tiny: ${file}`);
  }
});

test('T18: scene_call uses missed-call backdrop without crash spoilers, scene_rooftop uses rooftop dawn key art', () => {
  const call = CUTSCENES.scene_call;
  assert.ok(call, 'scene_call must exist');
  assert.ok(
    call.beats.some((b) => b.backdropFlash === MISSED_CALL_BG_URL),
    'scene_call should feature MISSED_CALL_BG_URL backdrop'
  );
  for (const b of call.beats) {
    assert.ok(!/headlights|wipers/i.test(b.en), 'scene_call must not spoil crash imagery');
  }

  const rooftop = CUTSCENES.scene_rooftop;
  assert.ok(rooftop, 'scene_rooftop must exist');
  assert.ok(
    rooftop.beats.every((b) => b.backdropFlash === ROOFTOP_DAWN_KEYART_URL),
    'scene_rooftop beats should share ROOFTOP_DAWN_KEYART_URL backdrop'
  );
});

test('T18: new signposting and intro localization keys exist in EN and clean MSA Arabic', () => {
  const keys = [
    'objectiveStoryProp',
    'objectiveTruthAnchor',
    'objectiveSealGate',
    'introSkipHint',
    'introBeat2',
  ] as const;
  const bannedDialect = ['لسه', 'عامل إيه', 'النهارده', 'كويس', 'يلا', 'عشان', 'مش '];

  for (const k of keys) {
    assert.ok(UI_STRINGS.en[k].length > 5, `EN key ${k} must be non-empty`);
    assert.ok(UI_STRINGS.ar[k].length > 5, `AR key ${k} must be non-empty`);
    for (const term of bannedDialect) {
      assert.equal(
        UI_STRINGS.ar[k].includes(term),
        false,
        `AR key ${k} contains dialect token "${term}"`
      );
    }
  }
});

test('T18: engine and HUD wire attack buffering, shockwaves, intro skip, and stage-map story props', () => {
  const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
  const hudSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameHud.tsx'), 'utf8');
  const audioSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/audio.ts'), 'utf8');

  assert.ok(engineSrc.includes('attackBufferTimer'), 'engine should buffer combat attacks');
  assert.ok(engineSrc.includes('spawnShockwave('), 'engine should render impact shockwaves');
  assert.ok(engineSrc.includes('spawnDirectionalSparks('), 'engine should emit directional sparks');
  assert.ok(engineSrc.includes('public skipIntro()'), 'engine should expose skipIntro()');
  assert.ok(engineSrc.includes('storyProps: this.storyProps'), 'stageMap should expose storyProps');
  assert.ok(engineSrc.includes("objectiveTruthAnchor"), 'objective system should surface Truth Anchor');

  assert.ok(hudSrc.includes('INTRO_DESK_BG_URL'), 'GameHud intro should render INTRO_DESK_BG_URL');
  assert.ok(hudSrc.includes('intro-skip-btn'), 'GameHud intro should expose skip button');
  assert.ok(hudSrc.includes('hud-combo-badge'), 'GameHud should display combat combo badge');
  assert.ok(hudSrc.includes('hud.stageMap.storyProps'), 'stage-map-bar should plot storyProps');

  assert.ok(audioSrc.includes('playIntroClockTick('), 'AudioEngine should provide intro clock tick');
});
