import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ABYSSAL_HORN_RELIC,
  LUCIFER_MAX_HP,
  RITUAL_DURATION_SEC,
  SUMMON_CINEMATIC_SEC,
  UNDERGROUND_ZONES,
  createLuciferState,
  createRitualEventState,
  getLuciferAttackHitbox,
  getLuciferHurtbox,
  stepLuciferBoss,
  stepRitualEvent,
} from './noForgiveness/ritual';

const ROOT = process.cwd();

test('t24: selective underground zones exist in only 3 Part II stages with a single ritual sanctum', () => {
  const keys = Object.keys(UNDERGROUND_ZONES);
  assert.equal(keys.length, 3, 'Underground passages must be selective (3 stages only)');
  assert.deepEqual(keys.sort(), ['nf_created', 'nf_no_escape', 'nf_no_forgiveness']);

  const ritualZones = keys.filter((k) => UNDERGROUND_ZONES[k as keyof typeof UNDERGROUND_ZONES]?.hasRitual);
  assert.deepEqual(ritualZones, ['nf_no_forgiveness'], 'Only the altar sanctum hosts the secret ritual');
});

test('t24: ABYSSAL_HORN_RELIC defines balanced rewards', () => {
  assert.equal(ABYSSAL_HORN_RELIC.soulEnergyMultiplier, 1.18);
  assert.equal(ABYSSAL_HORN_RELIC.pentagramRadiusBonus, 1.38);
  assert.equal(ABYSSAL_HORN_RELIC.staffSoulCost, 12);
  assert.ok(ABYSSAL_HORN_RELIC.nameAr.length > 0 && ABYSSAL_HORN_RELIC.nameEn.length > 0);
});

test('t24: ritual state machine progresses 15s -> summoning -> lucifer_active -> completed_defeated', () => {
  const state = createRitualEventState(740, 540, false, false);
  state.inUnderground = true;
  assert.equal(state.phase, 'unseen');

  // Entering the sanctum starts observing
  const e0 = stepRitualEvent(state, 0.1, {
    playerX: 740,
    playerY: 480,
    playerAttackedCultist: false,
    timeSec: 0.1,
  });
  assert.equal(e0.startedObserving, true);
  assert.equal(state.phase, 'observing');

  // Leaving holds progress instead of wiping it
  for (let i = 0; i < 40; i++) {
    stepRitualEvent(state, 0.1, {
      playerX: 740,
      playerY: 480,
      playerAttackedCultist: false,
      timeSec: 0.2 + i * 0.1,
    });
  }
  const savedTimer = state.timerSec;
  assert.ok(savedTimer >= 3.9 && savedTimer <= 4.1, `Expected ~4s, got ${savedTimer}`);

  stepRitualEvent(state, 0.5, {
    playerX: 120,
    playerY: 480,
    playerAttackedCultist: false,
    timeSec: 5,
  });
  assert.equal(state.timerSec, savedTimer, 'Leaving early must preserve ritual progress');

  // Advance past 7.5s -> escalating
  for (let i = 0; i < 40; i++) {
    stepRitualEvent(state, 0.1, {
      playerX: 740,
      playerY: 480,
      playerAttackedCultist: false,
      timeSec: 5 + i * 0.1,
    });
  }
  assert.equal(state.phase, 'escalating');

  // Advance to 15s -> summoning
  let summoned = false;
  for (let i = 0; i < 90; i++) {
    const ev = stepRitualEvent(state, 0.1, {
      playerX: 740,
      playerY: 480,
      playerAttackedCultist: false,
      timeSec: 9 + i * 0.1,
    });
    if (ev.summoningStarted) summoned = true;
    if (state.phase === 'summoning') break;
  }
  assert.equal(summoned, true);
  assert.equal(state.phase, 'summoning');
  assert.equal(state.timerSec, RITUAL_DURATION_SEC);

  // Summoning cinematic spawns Lucifer
  let spawned = false;
  for (let i = 0; i < Math.ceil(SUMMON_CINEMATIC_SEC / 0.1) + 5; i++) {
    const ev = stepRitualEvent(state, 0.1, {
      playerX: 600,
      playerY: 480,
      playerAttackedCultist: false,
      timeSec: 20 + i * 0.1,
    });
    if (ev.luciferSpawned) spawned = true;
    if (state.phase === 'lucifer_active') break;
  }
  assert.equal(spawned, true);
  assert.equal(state.phase, 'lucifer_active');
  assert.equal(state.lucifer.active, true);

  // Defeat Lucifer -> relic drops & completed_defeated
  state.lucifer.hp = 0;
  let defeated = false;
  for (let i = 0; i < 25; i++) {
    const ev = stepRitualEvent(state, 0.1, {
      playerX: 600,
      playerY: 480,
      playerAttackedCultist: false,
      timeSec: 25 + i * 0.1,
    });
    if (ev.luciferDefeatedNow) defeated = true;
  }
  assert.equal(defeated, true);
  assert.equal(state.phase, 'completed_defeated');
  assert.equal(state.relicDropped, true);

  // Already defeated save never re-triggers
  const doneState = createRitualEventState(740, 540, true, true);
  doneState.inUnderground = true;
  const evAfter = stepRitualEvent(doneState, 1, {
    playerX: 740,
    playerY: 480,
    playerAttackedCultist: false,
    timeSec: 1,
  });
  assert.equal(evAfter.startedObserving, false);
  assert.equal(doneState.phase, 'completed_defeated');
  assert.equal(doneState.cultists.length, 0);
});

test('t24: attacking a cultist interrupts ritual into hostile panic/flee state', () => {
  const state = createRitualEventState(740, 540, false, false);
  state.inUnderground = true;
  stepRitualEvent(state, 0.1, {
    playerX: 740,
    playerY: 480,
    playerAttackedCultist: false,
    timeSec: 0.1,
  });
  assert.equal(state.phase, 'observing');
  const interruptEv = stepRitualEvent(state, 0.1, {
    playerX: 740,
    playerY: 480,
    playerAttackedCultist: true,
    timeSec: 0.2,
  });
  assert.equal(interruptEv.interruptedNow, true);
  assert.equal(state.phase, 'interrupted_hostile');
});

test('t24: Lucifer 3-phase boss enforces frame-locked hitboxes and phase shift roars', () => {
  const boss = createLuciferState(260, 1220, 540);
  boss.active = true;
  boss.move = 'overhead_slam';
  boss.subPhase = 'windup';
  boss.moveTimer = 0.2;

  assert.equal(getLuciferAttackHitbox(boss), null, 'No hitbox during windup telegraph');
  const hurt = getLuciferHurtbox(boss);
  assert.ok(hurt.w > 0 && hurt.h > 0);

  stepLuciferBoss(boss, 0.25, boss.x - 60, 500);
  assert.equal(boss.subPhase, 'active');
  const activeHit = getLuciferAttackHitbox(boss);
  assert.ok(activeHit && activeHit.w >= 100, 'Active slam frame must expose hitbox');

  stepLuciferBoss(boss, 0.3, boss.x - 60, 500);
  assert.equal(boss.subPhase, 'recovery');
  assert.equal(getLuciferAttackHitbox(boss), null, 'No hitbox during recovery window');

  // Phase 2 roar <= 66%
  boss.hp = Math.floor(LUCIFER_MAX_HP * 0.65);
  const p2 = stepLuciferBoss(boss, 0.05, boss.x - 60, 500);
  assert.equal(p2.roared, true);
  assert.equal(boss.phase, 2);

  // Phase 3 roar <= 33%
  boss.hp = Math.floor(LUCIFER_MAX_HP * 0.32);
  const p3 = stepLuciferBoss(boss, 0.05, boss.x - 60, 500);
  assert.equal(p3.roared, true);
  assert.equal(boss.phase, 3);
});

test('t24: Part I -> Part II transition fixes & rebuilt overlay contracts stay intact', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('initialStep={gateInitialStep}'), 'App passes gateInitialStep to avoid duplicate eye scene');
  assert.ok(appSrc.includes('setSuspended'), 'App suspends GameEngine instead of unmounting/remounting on gate switch');
  assert.ok(appSrc.includes("params.get('nf_ritual') === '1'"), 'App supports ?nf_ritual=1 shortcut');

  const engSrc = fs.readFileSync(path.join(ROOT, 'src/game/engine.ts'), 'utf8');
  assert.ok(!engSrc.includes("fillStyle = '#f4f6f8'"), 'No harsh white flash behind Part I ending quote');
  assert.ok(engSrc.includes("this.endingStage === 'white' ? '#121014' : '#040306'"), 'Part I ending quote canvas uses obsidian dark fill');

  const ovSrc = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessOverlay.tsx'), 'utf8');
  assert.ok(ovSrc.includes('NF_TRANSITION_PASSAGE_BG_URL'), 'Passage choice screen uses split-world transition art');
  assert.ok(ovSrc.includes("initialStep = 'eye_glitch'"), 'Standalone ?nf_gate=1 keeps eye_glitch default');
});

test('t24: gothic UI sliders, brightness, relic card, 6-state audio deck, and underground HUD markers exist', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  assert.ok(css.includes('--slider-pct'), 'Custom slider fill track uses --slider-pct');
  assert.ok(css.includes('.soul-btn-primary'), 'Primary gothic button style exists');
  assert.ok(css.includes('.nf-fissure-pulse'), 'Dimensional fissure animation exists');

  const overlays = fs.readFileSync(path.join(ROOT, 'src/components/Overlays.tsx'), 'utf8');
  assert.ok(overlays.includes('settings-brightness-slider'), 'Brightness slider testid present');

  const bag = fs.readFileSync(path.join(ROOT, 'src/components/BagModal.tsx'), 'utf8');
  assert.ok(bag.includes('bag-abyssal-relic-card'), 'Relic card present in BagModal');

  const deck = fs.readFileSync(path.join(ROOT, 'src/components/AudioTapePlayer.tsx'), 'utf8');
  assert.ok(deck.includes('nf-audio-deck-state'), '6-state deck indicator present');
  assert.ok(deck.includes('nf-audiolog-record-btn'), 'Optional MediaRecorder voice note button present');

  const nfView = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessView.tsx'), 'utf8');
  assert.ok(nfView.includes('nf-boss-bar'));
  assert.ok(nfView.includes('nf-underground-title'));
  assert.ok(nfView.includes('nf-relic-unlock-banner'));
});

test('t24: all 6 optimized Part II expansion assets exist on disk', () => {
  const required = [
    'src/assets/images/nf_transition_passage_bg_1798362179771.jpg',
    'src/assets/images/nf_underground_catacomb_bg_1798362181046.jpg',
    'src/assets/images/nf_ritual_chamber_bg_1798362182061.jpg',
    'src/assets/images/nf_lucifer_boss.png',
    'src/assets/images/nf_ritual_cultists.png',
    'src/assets/images/nf_relic_abyssal_horn.png',
  ];
  for (const rel of required) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 4000, `Asset unexpectedly small: ${rel}`);
  }
});
