import assert from 'node:assert/strict';
import test from 'node:test';
import { AREAS } from './levels';
import { ALL_CHESTS, CHESTS_BY_AREA, findNearbyChest } from './systems/chests';

test('T8: curated chests are 4 rarer containers (2 Soul Reliquaries + 2 Thermal Energy Chests) with no lore popups or healing', () => {
  assert.equal(ALL_CHESTS.length, 4, 'expected 4 rarer curated chests');
  const expectedAreas = ['woods', 'city', 'valley', 'fortress'];
  assert.deepEqual(
    ALL_CHESTS.map((c) => c.areaId),
    expectedAreas
  );
  const ids = new Set<string>();
  let thermalCount = 0;
  for (const ch of ALL_CHESTS) {
    assert.ok(!ids.has(ch.id), `duplicate chest id: ${ch.id}`);
    ids.add(ch.id);
    assert.ok(ch.souls > 0, `${ch.id} must grant positive souls`);
    if (ch.style === 'thermal') {
      thermalCount++;
      assert.ok((ch.thermalEnergy ?? 0) > 0, `${ch.id} thermal chest must grant positive thermalEnergy`);
    }
    assert.equal('healHp' in ch, false, `${ch.id} should not grant HP heal`);
    assert.equal('loreTitleEn' in ch, false, `${ch.id} should not carry popup lore`);
    assert.equal('loreTextAr' in ch, false, `${ch.id} should not carry popup lore`);
  }
  assert.equal(thermalCount, 2, 'expected 2 rare Thermal Energy Chests');
});

test('T8: every chest rests squarely on a real solid platform surface in its area', () => {
  for (const ch of ALL_CHESTS) {
    const area = AREAS[ch.areaId];
    assert.ok(area, `missing area ${ch.areaId}`);
    const match = area.platforms.some(
      (p) => ch.x >= p.x && ch.x <= p.x + p.w && Math.abs(ch.y - p.y) <= 2
    );
    assert.ok(
      match,
      `chest ${ch.id} at (${ch.x}, ${ch.y}) in ${ch.areaId} does not sit on a solid platform top`
    );
  }
});

test('T8: findNearbyChest detects closed chests within range and skips opened ones', () => {
  const woodsChests = CHESTS_BY_AREA.woods ?? [];
  assert.equal(woodsChests.length, 1);
  const ch = woodsChests[0];
  const nearPlayer = { x: ch.x - 16, y: ch.y - 54, w: 32, h: 54 };
  const farPlayer = { x: ch.x + 240, y: ch.y - 54, w: 32, h: 54 };

  assert.equal(findNearbyChest(woodsChests, new Set(), nearPlayer)?.id, ch.id);
  assert.equal(findNearbyChest(woodsChests, new Set([ch.id]), nearPlayer), null);
  assert.equal(findNearbyChest(woodsChests, new Set(), farPlayer), null);
});
