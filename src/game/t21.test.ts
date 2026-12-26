import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { SharedGamepadPoller } from './systems/gamepad';
import {
  INFERNAL_ENERGY_COST_FRAC,
  INFERNAL_SOUL_COST,
  SOUL_ENERGY_PER_ORB,
  SOUL_RESONANCE_COOLDOWN,
  SOUL_RESONANCE_DURATION,
  clampSoul,
  clampSoulsCollected,
  gainSoulEnergy,
  getSoulAbilityHudState,
  getSoulEnergyDropCount,
  getSoulPercent,
  isSoulMeterFull,
  spendSoulEnergy,
  tryActivateInfernalJudgment,
  tryActivateSoulResonance,
  type SoulEnergyState,
} from './systems/soulEnergy';

function makeState(overrides: Partial<SoulEnergyState> = {}): SoulEnergyState {
  return {
    soul: 0,
    maxSoul: 100,
    soulsCollected: 0,
    activeWeaponId: 'ashen_blade',
    dead: false,
    soulResonanceActive: false,
    soulResonanceCooldown: 0,
    infernalCastActive: false,
    ...overrides,
  };
}

test('T21: Soul Energy math clamps safely, rejects NaN/negatives, and converts to integer percentage', () => {
  assert.equal(clampSoul(-25, 100), 0);
  assert.equal(clampSoul(140, 100), 100);
  assert.equal(clampSoul(Number.NaN, 100), 0);
  assert.equal(clampSoulsCollected(-4), 0);
  assert.equal(clampSoulsCollected(12.9), 12);
  assert.equal(clampSoulsCollected(Number.POSITIVE_INFINITY), 0);

  assert.equal(getSoulPercent(0, 100), 0);
  assert.equal(getSoulPercent(30, 100), 30);
  assert.equal(getSoulPercent(100, 100), 100);
  assert.equal(getSoulPercent(150, 100), 100);
  assert.equal(getSoulPercent(-10, 100), 0);
  assert.equal(isSoulMeterFull(99.5, 100), false);
  assert.equal(isSoulMeterFull(100, 100), true);

  assert.equal(gainSoulEnergy(85, 100, SOUL_ENERGY_PER_ORB), 100);
  assert.equal(gainSoulEnergy(10, 100, -15), 10);
  assert.equal(spendSoulEnergy(30, 100, 70), 0);
  assert.equal(spendSoulEnergy(50, 100, -10), 50);

  assert.equal(getSoulEnergyDropCount('watcher'), 2);
  assert.equal(getSoulEnergyDropCount('charger'), 3);
  assert.equal(getSoulEnergyDropCount('sentinel'), 4);
  assert.equal(getSoulEnergyDropCount('boss'), 6);
  assert.ok(SOUL_RESONANCE_DURATION > 0 && SOUL_RESONANCE_COOLDOWN > 0);
  assert.equal(INFERNAL_SOUL_COST, 15);
  assert.equal(INFERNAL_ENERGY_COST_FRAC, 0.7);
});

test('T21: Soul Resonance requires 100% energy, non-staff weapon, consumes 100%, and never touches collected souls', () => {
  // Insufficient energy
  const low = tryActivateSoulResonance(makeState({ soul: 80, soulsCollected: 12 }));
  assert.equal(low.activated, false);
  assert.equal(low.reason, 'insufficient_energy');
  assert.equal(low.nextSoul, 80);
  assert.equal(low.nextSoulsCollected, 12);

  // Blocked while Lucifer's Staff is equipped
  const staffBlocked = tryActivateSoulResonance(
    makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(staffBlocked.activated, false);
  assert.equal(staffBlocked.reason, 'wrong_weapon');
  assert.equal(staffBlocked.nextSoul, 100);
  assert.equal(staffBlocked.nextSoulsCollected, 20);

  // Blocked on double activation / cooldown / dead / infernal cast
  assert.equal(tryActivateSoulResonance(makeState({ soul: 100, soulResonanceActive: true })).reason, 'already_active');
  assert.equal(tryActivateSoulResonance(makeState({ soul: 100, infernalCastActive: true })).reason, 'cast_active');
  assert.equal(tryActivateSoulResonance(makeState({ soul: 100, soulResonanceCooldown: 0.2 })).reason, 'on_cooldown');
  assert.equal(tryActivateSoulResonance(makeState({ soul: 100, dead: true })).reason, 'dead');

  // Successful manual activation consumes 100% energy and leaves soulsCollected untouched
  const ok = tryActivateSoulResonance(makeState({ soul: 100, soulsCollected: 18, activeWeaponId: 'ashen_blade' }));
  assert.equal(ok.activated, true);
  assert.equal(ok.reason, 'ok');
  assert.equal(ok.nextSoul, 0);
  assert.equal(ok.energyConsumed, 100);
  assert.equal(ok.nextSoulsCollected, 18);
  assert.equal(ok.soulsConsumed, 0);
});

test('T21: Pentagram Strike requires Lucifer Staff + 100% energy + 15 souls, consumes 70% energy & 15 souls', () => {
  // Wrong weapon
  const wrongW = tryActivateInfernalJudgment(
    makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'bell_hammer' })
  );
  assert.equal(wrongW.activated, false);
  assert.equal(wrongW.reason, 'wrong_weapon');

  // Missing both, energy only, souls only
  const both = tryActivateInfernalJudgment(
    makeState({ soul: 60, soulsCollected: 14, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(both.activated, false);
  assert.equal(both.reason, 'insufficient_both');

  const noEnergy = tryActivateInfernalJudgment(
    makeState({ soul: 99, soulsCollected: 15, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(noEnergy.activated, false);
  assert.equal(noEnergy.reason, 'insufficient_energy');

  const noSouls = tryActivateInfernalJudgment(
    makeState({ soul: 100, soulsCollected: 14, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(noSouls.activated, false);
  assert.equal(noSouls.reason, 'insufficient_souls');

  // Prevent double activation while casting or when dead
  assert.equal(
    tryActivateInfernalJudgment(
      makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'lucifer_staff', infernalCastActive: true })
    ).reason,
    'already_active'
  );
  assert.equal(
    tryActivateInfernalJudgment(
      makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'lucifer_staff', dead: true })
    ).reason,
    'dead'
  );

  // Success consumes 70% of maxSoul (leaving 30%) and exactly 15 souls
  const ok = tryActivateInfernalJudgment(
    makeState({ soul: 100, soulsCollected: 16, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(ok.activated, true);
  assert.equal(ok.reason, 'ok');
  assert.equal(ok.nextSoul, 30);
  assert.equal(ok.energyConsumed, 70);
  assert.equal(ok.nextSoulsCollected, 1);
  assert.equal(ok.soulsConsumed, 15);

  // Second immediate call fails because only 30% energy & 1 soul remain
  const retry = tryActivateInfernalJudgment(
    makeState({
      soul: ok.nextSoul,
      soulsCollected: ok.nextSoulsCollected,
      activeWeaponId: 'lucifer_staff',
    })
  );
  assert.equal(retry.activated, false);
  assert.equal(retry.reason, 'insufficient_both');
});

test('T21: HUD state strictly gates Resonance vs Pentagram Strike by equipped weapon', () => {
  const nonStaffHud = getSoulAbilityHudState(
    makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'ashen_blade' })
  );
  assert.equal(nonStaffHud.soulPct, 100);
  assert.equal(nonStaffHud.isStaffEquipped, false);
  assert.equal(nonStaffHud.resonanceAvailable, true);
  assert.equal(nonStaffHud.resonanceLockedByWeapon, false);
  assert.equal(nonStaffHud.infernalAvailable, false);
  assert.equal(nonStaffHud.infernalEnergyCostPct, 70);
  assert.equal(nonStaffHud.infernalSoulCost, 15);

  const staffHud = getSoulAbilityHudState(
    makeState({ soul: 100, soulsCollected: 20, activeWeaponId: 'lucifer_staff' })
  );
  assert.equal(staffHud.isStaffEquipped, true);
  assert.equal(staffHud.resonanceAvailable, false);
  assert.equal(staffHud.resonanceLockedByWeapon, true);
  assert.equal(staffHud.infernalAvailable, true);
  assert.equal(staffHud.infernalEnergyReady, true);
  assert.equal(staffHud.infernalSoulsReady, true);
});

test('T21: SharedGamepadPoller resolves R1+X, R1+Y, and clean R1 release without input conflicts', () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let pressedButtons: number[] = [];

  const mockPad = () => ({
    connected: true,
    id: 'Xbox Wireless Controller',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, idx) => ({
      pressed: pressedButtons.includes(idx),
      touched: pressedButtons.includes(idx),
      value: pressedButtons.includes(idx) ? 1 : 0,
    })),
  });

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      getGamepads: () => [mockPad()],
    },
  });

  try {
    const poller = new SharedGamepadPoller();

    // Clean R1 tap & release => switchWeaponPressed only
    pressedButtons = [5];
    let f = poller.poll();
    assert.equal(f.switchWeaponPressed, false);
    assert.equal(f.resonancePressed, false);
    assert.equal(f.infernalPressed, false);

    pressedButtons = [];
    f = poller.poll();
    assert.equal(f.switchWeaponPressed, true);
    assert.equal(f.resonancePressed, false);
    assert.equal(f.infernalPressed, false);

    // R1 + X (btn 5 + btn 2) => resonancePressed only; suppresses attack & switchWeapon
    pressedButtons = [5];
    poller.poll();
    pressedButtons = [5, 2];
    f = poller.poll();
    assert.equal(f.resonancePressed, true);
    assert.equal(f.infernalPressed, false);
    assert.equal(f.attackPressed, false);
    assert.equal(f.switchWeaponPressed, false);

    pressedButtons = [];
    f = poller.poll();
    assert.equal(f.switchWeaponPressed, false);

    // R1 + Y (btn 5 + btn 3) => infernalPressed only; suppresses heavy & switchWeapon
    pressedButtons = [5];
    poller.poll();
    pressedButtons = [5, 3];
    f = poller.poll();
    assert.equal(f.infernalPressed, true);
    assert.equal(f.resonancePressed, false);
    assert.equal(f.heavyPressed, false);
    assert.equal(f.switchWeaponPressed, false);

    pressedButtons = [];
    f = poller.poll();
    assert.equal(f.switchWeaponPressed, false);
  } finally {
    if (originalNavigator) {
      Object.defineProperty(globalThis, 'navigator', originalNavigator);
    } else {
      delete (globalThis as Record<string, unknown>).navigator;
    }
  }
});

test('T21: engine removes passive soul regen and separates red energy orbs from cyan health orbs', () => {
  const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
  const spritesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/sprites.ts'), 'utf8');

  assert.ok(!engineSrc.includes('dt * 3.2'), 'Passive Soul Meter regen trickle should be removed');
  assert.ok(!engineSrc.includes('weapon.soulGain'), 'Per-hit weapon.soulGain refill should be removed');
  assert.ok(!engineSrc.includes('p.soul = p.maxSoul'), 'Checkpoint/memory full-meter refill should be removed');
  assert.ok(!engineSrc.includes('this.infernalSouls'), 'Duplicate infernalSouls counter should be removed');
  assert.ok(engineSrc.includes("orb.kind === 'energy'"), 'engine must branch on energy vs health soul orbs');
  assert.ok(engineSrc.includes('trySoulResonance'), 'engine must expose manual trySoulResonance');
  assert.ok(engineSrc.includes('KeyR'), 'keyboard R must be mapped for Soul Resonance');
  assert.ok(engineSrc.includes('KeyG'), 'keyboard G must be mapped for Pentagram Strike');
  assert.ok(spritesSrc.includes('#ff2940'), 'drawSoulOrb must render energy orbs in vivid crimson red');
});
