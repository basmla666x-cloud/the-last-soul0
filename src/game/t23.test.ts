import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { NF_STAGES_LIST } from './noForgiveness/stages';
import { NF_SCENES } from './noForgiveness/story';
import { SPRITE_SHEET_URLS } from './spriteImages';
import {
  DEFAULT_UI_SCALE,
  UI_SCALE_MAX,
  UI_SCALE_META,
  UI_SCALE_MIN,
  clampUiScale,
  getEffectiveUiScale,
  getHudTransformOrigin,
  mergeUiScale,
} from './systems/uiScale';

const ROOT = process.cwd();

test('T23: uiScale exposes all 11 independent keys with clamping, mobile cap, and RTL origin', () => {
  const keys = Object.keys(DEFAULT_UI_SCALE);
  assert.equal(keys.length, 11, 'Expected 11 independent UI scale controls');
  assert.equal(UI_SCALE_META.length, 11);
  for (const meta of UI_SCALE_META) {
    assert.ok(meta.key in DEFAULT_UI_SCALE);
    assert.equal(DEFAULT_UI_SCALE[meta.key], 1);
  }

  assert.equal(clampUiScale(0.1), UI_SCALE_MIN);
  assert.equal(clampUiScale(9.9), UI_SCALE_MAX);
  assert.equal(clampUiScale(Number.NaN), 1);

  const merged = mergeUiScale({ portrait: 1.4, dialogueBox: 0.72 });
  assert.equal(merged.portrait, 1.4);
  assert.equal(merged.dialogueBox, 0.72);
  assert.equal(merged.healthBar, 1);

  // Desktop preserves full range, mobile caps safely so bars never clip off-screen
  assert.equal(getEffectiveUiScale('dialogueBox', { dialogueBox: 1.55 }, 1280, 720), 1.55);
  assert.ok(getEffectiveUiScale('dialogueBox', { dialogueBox: 1.55 }, 390, 844) <= 1.15);

  assert.equal(getHudTransformOrigin('start', 'top', false), 'left top');
  assert.equal(getHudTransformOrigin('start', 'top', true), 'right top');
  assert.equal(getHudTransformOrigin('end', 'top', false), 'right top');
  assert.equal(getHudTransformOrigin('end', 'top', true), 'left top');
});

test('T23: all 6 new Part II gothic-demonic pixel-art assets exist on disk and are registered', () => {
  const keys: Array<keyof typeof SPRITE_SHEET_URLS> = [
    'nfBgNeighborhoodDrowned',
    'nfBgPrisonSchool',
    'nfBgFactoryForest',
    'nfDemonicProps',
    'nfLuciferAcolyte',
    'nfWarpedCreatures',
  ];
  for (const k of keys) {
    const url = SPRITE_SHEET_URLS[k];
    assert.ok(url && url.startsWith('/src/assets/images/'), `Missing URL for ${k}`);
    const full = path.join(ROOT, url.slice(1));
    assert.ok(fs.existsSync(full), `Asset missing on disk: ${url}`);
    assert.ok(fs.statSync(full).size > 30_000, `Asset unexpectedly small: ${url}`);
  }
});

test('T23: all 8 Part II stages are enriched with demonic props, destructibles, chests, secrets, and new enemies', () => {
  assert.equal(NF_STAGES_LIST.length, 8);
  const newKinds = new Set<string>();
  for (const st of NF_STAGES_LIST) {
    assert.ok((st.props?.length ?? 0) >= 4, `${st.id} should have gothic-demonic props`);
    assert.ok((st.destructibles?.length ?? 0) >= 1, `${st.id} should have destructibles`);
    assert.ok((st.chests?.length ?? 0) >= 1, `${st.id} should have rare soul/thermal chests`);
    assert.ok((st.secretRooms?.length ?? 0) >= 1, `${st.id} should have secret rooms`);
    assert.ok(st.exitX > st.spawnX, `${st.id} exitX must be beyond spawnX`);
    for (const e of st.enemies) {
      newKinds.add(e.kind);
    }
  }
  assert.ok(newKinds.has('lucifer_acolyte'), 'lucifer_acolyte must appear in Part II');
  assert.ok(newKinds.has('winged_horror'), 'winged_horror must appear in Part II');
  assert.ok(newKinds.has('bone_crawler'), 'bone_crawler must appear in Part II');
});

test('T23: soundtrack keeps 12 nf_* themes and story keeps elevated dialogue + required phrases', () => {
  const soundtrack = fs.readFileSync(path.join(ROOT, 'src/game/soundtrack.ts'), 'utf8');
  const nfMatches = soundtrack.match(/'nf_[a-z_]+'/g) ?? [];
  assert.ok(new Set(nfMatches).size >= 12, 'Expected at least 12 nf_* soundtrack IDs');

  const audio = fs.readFileSync(path.join(ROOT, 'src/game/audio.ts'), 'utf8');
  assert.ok(audio.includes('sfxCompressor'), 'Expected DynamicsCompressorNode limiter');
  assert.ok(audio.includes('duckMusic'), 'Expected music ducking helper');
  assert.ok(audio.includes('playAcolytePentagramBlast'), 'Expected acolyte pentagram SFX');

  const mara = NF_SCENES.s1_mara_intro;
  assert.ok(mara && mara.lines.length >= 4);
  const ending = NF_SCENES.nf_ending_confession;
  assert.ok(ending && ending.lines.length >= 5);
});

test('T23: Part II NoForgivenessView and SettingsModal expose full HUD parity and all 11 UI scale sliders', () => {
  const nfView = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessView.tsx'), 'utf8');
  for (const marker of [
    'hud-soul-energy-pct',
    'hud-weapon-${wid}',
    'lucifer_staff',
    'nf-stage-map-bar',
    'nf-open-settings-btn',
    'SettingsModal',
    'onSettingsChange',
    'nf-tape-archive',
    'AudioTapePlayer',
    'openAudioLogById',
    'nf-dark-glitch-intro',
    'trySoulResonance',
    'tryInfernalStrike',
    'tryMend',
  ]) {
    assert.ok(nfView.includes(marker), `NoForgivenessView missing marker: ${marker}`);
  }

  const overlays = fs.readFileSync(path.join(ROOT, 'src/components/Overlays.tsx'), 'utf8');
  assert.ok(overlays.includes('ui-customization-section'));
  assert.ok(overlays.includes('ui-scale-preview'));
  assert.ok(overlays.includes('ui-scale-reset-btn'));
  assert.ok(overlays.includes('ui-scale-slider-'));
});
