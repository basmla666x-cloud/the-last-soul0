import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('t25: all 5 handcrafted gothic UI frame and emblem assets exist on disk', () => {
  const assets = [
    'src/assets/images/ui_gothic_corner.png',
    'src/assets/images/ui_obsidian_panel_tex.jpg',
    'src/assets/images/ui_menu_divider.png',
    'src/assets/images/ui_bag_crest.png',
    'src/assets/images/ui_title_emblem.png',
  ];
  for (const rel of assets) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing UI asset: ${rel}`);
    assert.ok(fs.statSync(abs).size > 8000, `UI asset too small: ${rel}`);
  }
});

test('t25: spriteImages exports all 5 UI asset URLs and GothicFrame provides reusable components', () => {
  const si = fs.readFileSync(path.join(ROOT, 'src/game/spriteImages.ts'), 'utf8');
  assert.ok(si.includes('UI_GOTHIC_CORNER_URL'));
  assert.ok(si.includes('UI_OBSIDIAN_PANEL_TEX_URL'));
  assert.ok(si.includes('UI_MENU_DIVIDER_URL'));
  assert.ok(si.includes('UI_BAG_CREST_URL'));
  assert.ok(si.includes('UI_TITLE_EMBLEM_URL'));

  const gf = fs.readFileSync(path.join(ROOT, 'src/components/GothicFrame.tsx'), 'utf8');
  assert.ok(gf.includes('export const GothicCornerOrnaments'));
  assert.ok(gf.includes('export const GothicDivider'));
  assert.ok(gf.includes('export const GothicBagCrest'));
  assert.ok(gf.includes('export const GothicTitleEmblem'));
});

test('t25: Main Menu, ModalShell, and BagModal are framed with handcrafted obsidian & wrought-iron assets', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  assert.ok(css.includes('ui_obsidian_panel_tex.jpg'), '.soul-frame uses carved obsidian texture');
  assert.ok(css.includes('.soul-menu-placard'), 'Main Menu placard style exists');
  assert.ok(css.includes('.soul-slot'), 'Inventory slot frame style exists');
  assert.ok(css.includes('.soul-tab-active'), 'Active brass tab style exists');
  assert.ok(css.includes('.soul-title-emblem-glow'), 'Hanging lantern emblem glow animation exists');

  const overlays = fs.readFileSync(path.join(ROOT, 'src/components/Overlays.tsx'), 'utf8');
  assert.ok(overlays.includes('<GothicTitleEmblem'), 'Main Menu renders hanging cathedral soul-lantern emblem');
  assert.ok(overlays.includes('soul-menu-placard'), 'Main Menu wraps nav items in carved obsidian placard');
  assert.ok(overlays.includes('<GothicCornerOrnaments size="md" />'), 'ModalShell wraps all menus in 4-corner wrought-iron filigree');
  assert.ok(overlays.includes('headerIcon'), 'ModalShell supports custom crest icons');

  const bag = fs.readFileSync(path.join(ROOT, 'src/components/BagModal.tsx'), 'utf8');
  assert.ok(bag.includes('headerIcon={<GothicBagCrest />}'), 'BagModal displays pilgrim satchel crest');
  assert.ok(bag.includes('soul-tab-active'), 'BagModal uses engraved brass tabs');
  assert.ok(bag.includes('soul-slot-legendary'), 'BagModal frames legendary weapons and relic with crimson-brass styling');
});
