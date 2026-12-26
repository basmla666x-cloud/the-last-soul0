import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { AREAS } from './levels';
import { NF_POST_ENDING_GATE } from './noForgiveness/story';
import { ALL_CHESTS, isThermalChest } from './systems/chests';
import {
  AREA_ELEVATORS,
  createElevatorRuntime,
  isPlayerStandingOnElevator,
  stepElevator,
} from './traversal';

const ROOT = process.cwd();
const MAX_DOUBLE_JUMP_HEIGHT = 175;

test('T22: all 4 new environmental, elevator, demonic eye, and glitch assets exist', () => {
  const assets = [
    'src/assets/images/storage_furnace_sheet_1798291716418.jpg',
    'src/assets/images/elevators_biome_sheet_1798291715567.jpg',
    'src/assets/images/demonic_eye_sheet_1798291716432.jpg',
    'src/assets/images/chapter2_glitch_bg_1798291718271.jpg',
  ];
  for (const rel of assets) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 50_000, `Asset ${rel} unexpectedly small`);
  }
});

test('T22: rare Thermal Energy Chests feed shared Soul Energy meter cleanly', () => {
  const thermals = ALL_CHESTS.filter(isThermalChest);
  assert.equal(thermals.length, 2);
  assert.deepEqual(
    thermals.map((c) => c.areaId),
    ['valley', 'fortress']
  );
  for (const ch of thermals) {
    assert.ok((ch.thermalEnergy ?? 0) > 0);
    assert.ok((ch.thermalOrbs ?? 0) >= 1);
  }
});

test('T22: elevatorOnly sanctums are mathematically unreachable via double jump from neighboring ledges', () => {
  const checkedAreas = ['city', 'valley', 'fortress'] as const;
  for (const areaId of checkedAreas) {
    const area = AREAS[areaId];
    const lifts = AREA_ELEVATORS[areaId] ?? [];
    assert.ok(lifts.length >= 1, `${areaId} must have at least one elevator`);
    const sanctums = area.platforms.filter((p) => p.elevatorOnly);
    assert.ok(sanctums.length >= 1, `${areaId} must have an elevatorOnly sanctum`);
    for (const s of sanctums) {
      // Every non-elevatorOnly lower platform within horizontal jump reach (280px) must be > MAX_DOUBLE_JUMP_HEIGHT below
      const tooClose = area.platforms.some((p) => {
        if (p === s || p.elevatorOnly) return false;
        const horizGap = Math.max(0, Math.max(p.x - (s.x + s.w), s.x - (p.x + p.w)));
        const verticalRise = p.y - s.y;
        return horizGap <= 260 && verticalRise > 0 && verticalRise <= MAX_DOUBLE_JUMP_HEIGHT;
      });
      assert.equal(
        tooClose,
        false,
        `${areaId} elevatorOnly sanctum at y=${s.y} is reachable by double jump`
      );
      // Confirm an elevator actually docks at the sanctum top height
      const docked = lifts.some((l) => Math.abs(l.endY - s.y) <= 2);
      assert.ok(docked, `${areaId} must have an elevator docking at sanctum y=${s.y}`);
    }
  }
});

test('T22: elevator state machine sequences idle -> closing -> traveling -> arriving -> opening -> idle and rotates pulley', () => {
  const def = AREA_ELEVATORS.city![0];
  const rt = createElevatorRuntime(def);
  assert.equal(rt.phase, 'idle');

  rt.targetT = 1;
  rt.moving = true;
  const firstStep = stepElevator(rt, 0.05);
  assert.equal(rt.phase, 'closing');
  assert.equal(firstStep.arrived, false);

  let sawTraveling = false;
  let sawArrived = false;
  let sawOpening = false;
  const player = { x: def.x + 20, y: def.y - 54, w: 32, h: 54 };

  for (let i = 0; i < 240; i++) {
    const onCab = isPlayerStandingOnElevator(rt, player);
    const step = stepElevator(rt, 0.02);
    if (rt.phase === 'traveling') sawTraveling = true;
    if (rt.phase === 'opening') sawOpening = true;
    if (step.arrived) sawArrived = true;
    assert.ok(onCab, `player must remain supported by elevator on step ${i}`);
    player.y = rt.y - player.h;
  }

  assert.ok(sawTraveling, 'elevator must pass through traveling phase');
  assert.ok(sawArrived, 'elevator must signal arrival');
  assert.ok(sawOpening, 'elevator must reopen doors on arrival');
  assert.equal(rt.phase, 'idle');
  assert.ok(Math.abs(rt.y - def.endY) < 0.01);
  assert.ok(Math.abs(rt.pulleyAngle) > 1, 'overhead pulley wheel must rotate during hoist travel');
});

test('T22: Demonic Eye finale and pure-black Chapter Two glitch intro are wired with zero blinding white flash', () => {
  const overlay = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessOverlay.tsx'), 'utf8');
  assert.ok(overlay.includes('DEMONIC_EYE_SHEET_URL'));
  assert.ok(overlay.includes('nf-demonic-tremble'));
  assert.ok(!overlay.includes('#f6f1e7'), 'white flash cut must be removed from PostEndingGateModal');

  const nfView = fs.readFileSync(path.join(ROOT, 'src/components/NoForgivenessView.tsx'), 'utf8');
  assert.ok(nfView.includes('CHAPTER2_GLITCH_BG_URL'));
  assert.ok(nfView.includes('nf-dark-glitch-intro'));
  assert.ok(nfView.includes('skipOpening'));

  const hud = fs.readFileSync(path.join(ROOT, 'src/components/GameHud.tsx'), 'utf8');
  assert.ok(hud.includes('chapter1-ending-black'));
  assert.ok(!hud.includes('#f8e8d2'), 'Chapter 1 white ending screen must be replaced with black presentation');

  assert.ok(NF_POST_ENDING_GATE.introFragmentsEn.length >= 4);
  assert.equal(
    NF_POST_ENDING_GATE.introFragmentsEn.length,
    NF_POST_ENDING_GATE.introFragmentsAr.length
  );
});
