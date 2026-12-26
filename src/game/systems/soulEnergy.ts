import type { WeaponId } from '../types';

/**
 * Centralized Soul Energy, Soul Resonance, and Lucifer's Staff Resource Manager.
 *
 * Single shared Soul Meter (0..maxSoul) rules:
 * - NO automatic regeneration over time.
 * - Recharges ONLY from red Soul Energy orbs dropped by defeated enemies.
 * - Health-restoring soul pickups are strictly separate ('health' orbs) and
 *   only restore HP + increment collected soul inventory (soulsCollected).
 * - Soul Resonance:
 *     • Requires 100% Soul Meter.
 *     • Unavailable when Lucifer's Staff is equipped.
 *     • Consumes 100% of Soul Meter (sets soul = 0) on manual activation.
 * - Lucifer's Staff – Pentagram Strike (Infernal Judgment):
 *     • Requires Lucifer's Staff equipped.
 *     • Requires 100% Soul Meter AND at least 15 collected souls.
 *     • Consumes 70% of maxSoul (leaves 30% remaining toward next charge).
 *     • Consumes exactly 15 collected souls.
 */

export const SOUL_ENERGY_PER_ORB = 20;
export const SOUL_RESONANCE_DURATION = 8.5;
export const SOUL_RESONANCE_COOLDOWN = 0.5;
export const INFERNAL_SOUL_COST = 15;
export const INFERNAL_ENERGY_COST_FRAC = 0.7;

export type SoulOrbKind = 'health' | 'energy';

export interface SoulEnergyState {
  soul: number;
  maxSoul: number;
  soulsCollected: number;
  activeWeaponId: WeaponId;
  dead: boolean;
  soulResonanceActive: boolean;
  soulResonanceCooldown: number;
  infernalCastActive: boolean;
}

export type ResonanceCheckReason =
  | 'ok'
  | 'dead'
  | 'wrong_weapon'
  | 'already_active'
  | 'cast_active'
  | 'on_cooldown'
  | 'insufficient_energy';

export type InfernalCheckReason =
  | 'ok'
  | 'dead'
  | 'wrong_weapon'
  | 'already_active'
  | 'insufficient_energy'
  | 'insufficient_souls'
  | 'insufficient_both';

export interface AbilityTransitionResult<R extends string> {
  activated: boolean;
  reason: R;
  nextSoul: number;
  nextSoulsCollected: number;
  energyConsumed: number;
  soulsConsumed: number;
}

export interface SoulAbilityHudState {
  soulPct: number;
  isStaffEquipped: boolean;
  resonanceAvailable: boolean;
  resonanceLockedByWeapon: boolean;
  resonanceReason: ResonanceCheckReason;
  infernalAvailable: boolean;
  infernalEnergyReady: boolean;
  infernalSoulsReady: boolean;
  infernalReason: InfernalCheckReason;
  infernalSoulCost: number;
  infernalEnergyCostPct: number;
}

function safeMaxSoul(maxSoul: number): number {
  return Number.isFinite(maxSoul) && maxSoul > 0 ? maxSoul : 100;
}

export function clampSoul(soul: number, maxSoul: number): number {
  const cap = safeMaxSoul(maxSoul);
  if (!Number.isFinite(soul)) return 0;
  return Math.max(0, Math.min(cap, soul));
}

export function clampSoulsCollected(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.floor(count));
}

/**
 * Returns integer percentage 0..100 of the shared Soul Meter.
 */
export function getSoulPercent(soul: number, maxSoul: number): number {
  const cap = safeMaxSoul(maxSoul);
  return Math.max(0, Math.min(100, Math.round((clampSoul(soul, cap) / cap) * 100)));
}

export function isSoulMeterFull(soul: number, maxSoul: number): boolean {
  const cap = safeMaxSoul(maxSoul);
  return clampSoul(soul, cap) >= cap - 0.001;
}

/**
 * Adds Soul Energy from a RED Soul Energy orb pickup, safely clamped to [0, maxSoul].
 */
export function gainSoulEnergy(soul: number, maxSoul: number, amount = SOUL_ENERGY_PER_ORB): number {
  const delta = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return clampSoul(clampSoul(soul, maxSoul) + delta, maxSoul);
}

/**
 * Spends Soul Energy safely without ever going negative.
 */
export function spendSoulEnergy(soul: number, maxSoul: number, amount: number): number {
  const delta = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return clampSoul(clampSoul(soul, maxSoul) - delta, maxSoul);
}

/**
 * Returns how many RED Soul Energy orbs a defeated enemy drops.
 */
export function getSoulEnergyDropCount(kind: 'watcher' | 'fleer' | 'charger' | 'spitter' | 'sentinel' | 'boss'): number {
  switch (kind) {
    case 'boss':
      return 6;
    case 'sentinel':
      return 4;
    case 'charger':
      return 3;
    case 'spitter':
    case 'watcher':
    case 'fleer':
    default:
      return 2;
  }
}

export function checkSoulResonance(state: SoulEnergyState): {
  ok: boolean;
  reason: ResonanceCheckReason;
} {
  if (state.dead) return { ok: false, reason: 'dead' };
  if (state.activeWeaponId === 'lucifer_staff') return { ok: false, reason: 'wrong_weapon' };
  if (state.soulResonanceActive) return { ok: false, reason: 'already_active' };
  if (state.infernalCastActive) return { ok: false, reason: 'cast_active' };
  if (state.soulResonanceCooldown > 0) return { ok: false, reason: 'on_cooldown' };
  if (!isSoulMeterFull(state.soul, state.maxSoul)) return { ok: false, reason: 'insufficient_energy' };
  return { ok: true, reason: 'ok' };
}

export function tryActivateSoulResonance(
  state: SoulEnergyState
): AbilityTransitionResult<ResonanceCheckReason> {
  const curSoul = clampSoul(state.soul, state.maxSoul);
  const curSouls = clampSoulsCollected(state.soulsCollected);
  const check = checkSoulResonance(state);
  if (!check.ok) {
    return {
      activated: false,
      reason: check.reason,
      nextSoul: curSoul,
      nextSoulsCollected: curSouls,
      energyConsumed: 0,
      soulsConsumed: 0,
    };
  }
  return {
    activated: true,
    reason: 'ok',
    nextSoul: 0,
    nextSoulsCollected: curSouls,
    energyConsumed: curSoul,
    soulsConsumed: 0,
  };
}

export function checkInfernalJudgment(state: SoulEnergyState): {
  ok: boolean;
  reason: InfernalCheckReason;
} {
  if (state.dead) return { ok: false, reason: 'dead' };
  if (state.activeWeaponId !== 'lucifer_staff') return { ok: false, reason: 'wrong_weapon' };
  if (state.infernalCastActive) return { ok: false, reason: 'already_active' };
  const energyOk = isSoulMeterFull(state.soul, state.maxSoul);
  const soulsOk = clampSoulsCollected(state.soulsCollected) >= INFERNAL_SOUL_COST;
  if (!energyOk && !soulsOk) return { ok: false, reason: 'insufficient_both' };
  if (!energyOk) return { ok: false, reason: 'insufficient_energy' };
  if (!soulsOk) return { ok: false, reason: 'insufficient_souls' };
  return { ok: true, reason: 'ok' };
}

export function tryActivateInfernalJudgment(
  state: SoulEnergyState
): AbilityTransitionResult<InfernalCheckReason> {
  const cap = safeMaxSoul(state.maxSoul);
  const curSoul = clampSoul(state.soul, cap);
  const curSouls = clampSoulsCollected(state.soulsCollected);
  const check = checkInfernalJudgment(state);
  if (!check.ok) {
    return {
      activated: false,
      reason: check.reason,
      nextSoul: curSoul,
      nextSoulsCollected: curSouls,
      energyConsumed: 0,
      soulsConsumed: 0,
    };
  }
  const energyCost = Math.round(cap * INFERNAL_ENERGY_COST_FRAC);
  const nextSoul = clampSoul(curSoul - energyCost, cap);
  const nextSoulsCollected = clampSoulsCollected(curSouls - INFERNAL_SOUL_COST);
  return {
    activated: true,
    reason: 'ok',
    nextSoul,
    nextSoulsCollected,
    energyConsumed: curSoul - nextSoul,
    soulsConsumed: INFERNAL_SOUL_COST,
  };
}

export function getSoulAbilityHudState(state: SoulEnergyState): SoulAbilityHudState {
  const res = checkSoulResonance(state);
  const inf = checkInfernalJudgment(state);
  const isStaff = state.activeWeaponId === 'lucifer_staff';
  const energyReady = isSoulMeterFull(state.soul, state.maxSoul);
  const soulsReady = clampSoulsCollected(state.soulsCollected) >= INFERNAL_SOUL_COST;

  return {
    soulPct: getSoulPercent(state.soul, state.maxSoul),
    isStaffEquipped: isStaff,
    resonanceAvailable: res.ok,
    resonanceLockedByWeapon: isStaff,
    resonanceReason: res.reason,
    infernalAvailable: inf.ok,
    infernalEnergyReady: energyReady,
    infernalSoulsReady: soulsReady,
    infernalReason: inf.reason,
    infernalSoulCost: INFERNAL_SOUL_COST,
    infernalEnergyCostPct: Math.round(INFERNAL_ENERGY_COST_FRAC * 100),
  };
}
