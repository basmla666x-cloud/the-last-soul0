import React, { useEffect, useState } from 'react';
import { Flame, Heart, Lock, Sparkles, Sword, BookOpen, Package, Skull } from 'lucide-react';
import { ALL_MEMORIES } from '../game/levels';
import { UI_STRINGS } from '../game/localization';
import { SOUL_REWARD_CONFIG } from '../game/physics';
import { getSpritePack, onSpritePackReady, ECHO_SHRINE_BG_URL, NF_RELIC_ABYSSAL_HORN_URL } from '../game/spriteImages';
import { BESTIARY_ENTRIES, isBestiaryEntryUnlocked } from '../game/systems/bestiary';
import { ALL_ECHO_SHRINES, computeShrineMaxHpBonus } from '../game/systems/echoShrines';
import { SECRET_DIGITS, loadNfSave } from '../game/noForgiveness/secretCode';
import { WEAPONS, WEAPON_ORDER } from '../game/weapons';
import type { HudSnapshot, Language, WeaponId } from '../game/types';
import { MemoriesPuzzleBoard } from './MemoriesBoard';
import { BestiarySprite } from './BestiarySprite';
import { ModalShell, OverlayButton } from './Overlays';

export const BagModal: React.FC<{
  hud: HudSnapshot;
  lang: Language;
  onSelectWeapon: (id: WeaponId) => void;
  onMend: () => void;
  onClose: () => void;
}> = ({ hud, lang, onSelectWeapon, onMend, onClose }) => {
  const ui = UI_STRINGS[lang];
  const isRtl = lang === 'ar';
  const [tab, setTab] = useState<'weapons' | 'memories' | 'items' | 'bestiary'>('weapons');
  const [weaponUrls, setWeaponUrls] = useState<Partial<Record<WeaponId, string>>>(
    () => ({ ...getSpritePack().weaponIconUrls })
  );

  useEffect(() => {
    return onSpritePackReady((pack) => {
      setWeaponUrls({ ...pack.weaponIconUrls });
    });
  }, []);

  const unlockedBestiaryCount = BESTIARY_ENTRIES.filter((entry) =>
    isBestiaryEntryUnlocked(entry, hud.encounteredEnemies, hud.defeatedBosses)
  ).length;

  const tabs: { id: 'weapons' | 'memories' | 'items' | 'bestiary'; label: string; count?: string; icon: React.ReactNode }[] = [
    {
      id: 'weapons',
      label: ui.bagWeaponsTab,
      count: `${hud.unlockedWeapons.length}/${WEAPON_ORDER.length}`,
      icon: <Sword className="w-3.5 h-3.5" />,
    },
    {
      id: 'memories',
      label: ui.bagMemoriesTab,
      count: `${hud.collectedMemories.length}/${ALL_MEMORIES.length}`,
      icon: <BookOpen className="w-3.5 h-3.5" />,
    },
    {
      id: 'items',
      label: ui.bagItemsTab,
      icon: <Package className="w-3.5 h-3.5" />,
    },
    {
      id: 'bestiary',
      label: ui.bagBestiaryTab,
      count: `${unlockedBestiaryCount}/${BESTIARY_ENTRIES.length}`,
      icon: <Skull className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <ModalShell
      title={`${ui.bagLabel} · ${hud.isPlayStationController ? 'L1' : 'I'}`}
      lang={lang}
      maxWidth="max-w-2xl"
    >
      {/* Sleek horizontal tab bar */}
      <div className="flex items-center gap-2 mb-4 pb-2 border-b border-[#d6cfc2]/12 overflow-x-auto">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              data-testid={`bag-tab-${t.id}`}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#dfdace] text-[#0c0e12] border-[#dfdace] font-semibold'
                  : 'bg-transparent text-[#bfb9ae] border-[#d6cfc2]/20 hover:border-[#d6cfc2]/45'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.count && (
                <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-[#282b33]' : 'text-[#8c877f]'}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Weapons Arsenal */}
      {tab === 'weapons' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
          {WEAPON_ORDER.map((wid) => {
            const w = WEAPONS[wid];
            const unlocked = hud.unlockedWeapons.includes(wid);
            const active = hud.activeWeaponId === wid;
            const url = weaponUrls[wid];
            const isLegendary = wid === 'lucifer_staff';
            return (
              <div
                key={wid}
                className={`p-2.5 border transition-colors flex flex-col justify-between gap-1.5 ${
                  isLegendary ? 'sm:col-span-2' : ''
                } ${
                  active
                    ? isLegendary
                      ? 'border-[#e0a268] bg-[#1f171a]'
                      : 'border-[#e8dfc8] bg-[#1a1e28]'
                    : unlocked
                    ? 'border-[#d6cfc2]/22 bg-[#12151c]'
                    : 'border-[#d6cfc2]/10 bg-[#0d0f14] opacity-55'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 shrink-0 flex items-center justify-center border border-[#d6cfc2]/16 bg-[#0a0c10]">
                    {url ? (
                      <img
                        src={url}
                        alt={isRtl ? w.nameAr : w.nameEn}
                        className={`w-10 h-10 object-contain ${unlocked ? '' : 'grayscale opacity-35'}`}
                      />
                    ) : unlocked ? (
                      <Sword className="w-5 h-5 text-[#dfdace]" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#78746d]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display-auto text-sm text-[#ece6da] truncate">
                        {unlocked ? (isRtl ? w.nameAr : w.nameEn) : ui.undiscoveredLabel}
                      </span>
                      {active && (
                        <span className="text-[10px] font-mono text-[#ecd69e] shrink-0">
                          {ui.equippedLabel}
                        </span>
                      )}
                    </div>
                    {unlocked ? (
                      <>
                        <p className="text-[11px] text-[#9ec4e6] mt-0.5 leading-snug">
                          {isRtl ? w.perkAr : w.perkEn}
                        </p>
                        <p className="text-[10px] text-[#989389] mt-1 leading-snug line-clamp-3">
                          {isRtl ? w.loreAr : w.loreEn}
                        </p>
                      </>
                    ) : (
                      <p className="text-[11px] text-[#6d6a64] mt-1">
                        {isRtl ? 'استكشف العالم للعثور عليه.' : 'Explore the realms to recover it.'}
                      </p>
                    )}
                  </div>
                </div>

                {unlocked && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#d6cfc2]/10">
                    <div className="flex items-center gap-3 text-[10px] font-mono tabular-nums text-[#bdb7ac]">
                      <span>{ui.damageLabel} {w.lightDamage + hud.lanternBonusDamage}</span>
                      <span>{ui.heavyLabel} {w.heavyDamage + hud.lanternBonusDamage}</span>
                      <span>{ui.reachLabel} {w.reach}</span>
                    </div>
                    <button
                      type="button"
                      disabled={active}
                      onClick={() => onSelectWeapon(wid)}
                      className={`px-2.5 py-1 text-[11px] border cursor-pointer disabled:cursor-default ${
                        active
                          ? 'border-[#dfdace]/30 text-[#dfdace]/60'
                          : 'border-[#dfdace]/55 text-[#f2ece0] hover:bg-[#dfdace] hover:text-[#0c0e12] transition-colors'
                      }`}
                    >
                      {active ? ui.equippedLabel : ui.equipLabel}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Interlocking Jigsaw Puzzle Memories */}
      {tab === 'memories' && (
        <MemoriesPuzzleBoard lang={lang} collectedIds={hud.collectedMemories} />
      )}

      {/* Tab 3: Lantern, Souls & Relics */}
      {tab === 'items' && (
        <div className="space-y-3 mb-4">
          <div className="p-3.5 border border-[#d6cfc2]/18 bg-[#12151c] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 flex items-center justify-center border border-[#c9b99b]/35 bg-[#1b1a16] text-[#f2d694]">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <div className="font-display-auto text-sm text-[#ece6da]">
                  {ui.soulsLabel}: <span className="font-mono tabular-nums text-[#b8e2ff]">{hud.soulsCollected}</span>
                </div>
                <div className="text-[11px] text-[#a59f94] mt-0.5">
                  {ui.lanternTierLabel}: <span className="font-mono text-[#f2d694]">+{hud.lanternBonusDamage}</span>{' '}
                  {isRtl ? '(كل 10 أرواح تزيد الضرر)' : '(+2 damage every 10 souls)'}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={!hud.canMend}
              onClick={onMend}
              className="px-3 py-1.5 text-xs border border-[#f5d590]/55 text-[#f5e3be] hover:bg-[#f5d590]/20 disabled:opacity-35 disabled:cursor-not-allowed flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>
                {ui.mendAction} ({SOUL_REWARD_CONFIG.mendCostSouls})
              </span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 border border-[#d6cfc2]/14 bg-[#10131a]">
              <div className="text-[10px] tracking-[0.12em] text-[#8d8a84] mb-1">
                {ui.bossesSilencedLabel}
              </div>
              <div className="font-mono text-lg tabular-nums text-[#eae5da]">
                {hud.defeatedBosses.length} / 6
              </div>
            </div>
            <div className="p-3 border border-[#d6cfc2]/14 bg-[#10131a]">
              <div className="text-[10px] tracking-[0.12em] text-[#8d8a84] mb-1">
                {ui.memoriesCollectedLabel}
              </div>
              <div className="font-mono text-lg tabular-nums text-[#eae5da]">
                {hud.collectedMemories.length} / {ALL_MEMORIES.length}
              </div>
            </div>
            <div className="p-3 border border-[#d6cfc2]/14 bg-[#10131a] col-span-2 sm:col-span-1">
              <div className="text-[10px] tracking-[0.12em] text-[#8d8a84] mb-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#c9b99b]" />
                <span>{ui.progress}</span>
              </div>
              <div className="font-mono text-lg tabular-nums text-[#eae5da]">
                {hud.progressPercent}%
              </div>
            </div>
          </div>

          {/* Echo Resonance Shrines Expansion Progress Banner */}
          {(() => {
            const activeShrines = hud.activatedShrines ?? [];
            const bonusHp = computeShrineMaxHpBonus(new Set(activeShrines));
            return (
              <div
                data-testid="bag-echo-shrines-card"
                className="relative overflow-hidden border border-[#9be8b8]/28 bg-[#0c1210] p-3.5"
              >
                <img
                  src={ECHO_SHRINE_BG_URL}
                  alt=""
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover game-canvas-pixel opacity-35"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0a0f0d]/92 via-[#0a0f0d]/72 to-[#0a0f0d]/85"
                />
                <div className="relative z-10 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-display-auto text-sm text-[#e8f5ec]">
                      {isRtl ? 'مزارات الصدى القديمة' : 'Ancient Echo Shrines'}
                    </div>
                    <p className="text-[11px] text-[#a9cbb5] mt-0.5 leading-snug">
                      {isRtl
                        ? 'كل مزار يمنح +8 من أقصى طاقة وحالة رنين تزيد ضررك.'
                        : 'Each shrine grants +8 Max HP and a temporary Resonance damage surge.'}
                    </p>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-mono text-lg tabular-nums text-[#b9f5cb]">
                      {activeShrines.length} / {ALL_ECHO_SHRINES.length}
                    </div>
                    <div className="font-mono text-[10px] text-[#e7cf96]">
                      +{bonusHp} HP
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Engraved 8-Slot Secret Cipher Ledger (I..VIII) */}
          {(() => {
            const foundIds = new Set(hud.discoveredDigits ?? []);
            return (
              <div
                data-testid="bag-cipher-ledger"
                className="border border-[#c99d99]/28 bg-[#120e11] p-3.5"
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="font-display-auto text-xs tracking-[0.14em] text-[#f2d4c8]">
                    {isRtl ? 'سجل النقوش السرية (I – VIII)' : 'Engraved Cipher Ledger (I – VIII)'}
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#e6c4a8]">
                    {foundIds.size} / {SECRET_DIGITS.length}
                  </span>
                </div>
                <div dir="ltr" className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {SECRET_DIGITS.map((d) => {
                    const found = foundIds.has(d.id);
                    return (
                      <div
                        key={d.id}
                        data-testid={`bag-cipher-slot-${d.orderIndex}`}
                        title={isRtl ? d.hintAr : d.hintEn}
                        className={`flex flex-col items-center justify-center py-2 px-1 border text-center transition-colors ${
                          found
                            ? 'border-[#e6be78] bg-[#241a15] shadow-[inset_0_0_10px_rgba(230,190,120,0.16)]'
                            : 'border-[#7a5d60]/45 bg-[#0d0a0c]'
                        }`}
                      >
                        <span className="font-mono text-[9px] tracking-wider text-[#d9b2ab]">
                          {d.orderNumeral}
                        </span>
                        <span
                          className={`font-mono text-lg font-bold leading-tight mt-0.5 ${
                            found ? 'text-[#fff0cb]' : 'text-[#6c5558]'
                          }`}
                        >
                          {found ? d.digit : '·'}
                        </span>
                        {!found && (
                          <span className="text-[8.5px] text-[#9c8286] leading-tight mt-0.5 truncate max-w-full">
                            {isRtl ? d.hintAr.replace(`${d.orderNumeral} · `, '') : d.hintEn.replace(`${d.orderNumeral} · `, '')}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10.5px] text-[#b89fa3] mt-2 leading-snug">
                  {isRtl
                    ? 'توجد ثمانية ألواح حجرية منقوشة بالترتيب الروماني عبر فصول القصة.'
                    : 'Eight glowing carved stone plaques hide in Roman-numeral order across the campaign.'}
                </p>
              </div>
            );
          })()}

          {/* Secret Optional Boss Relic: Sigil of the Abyssal Horn */}
          {(() => {
            const nfSave = loadNfSave();
            const hasRelic = Boolean(nfSave.worldFlags?.hasAbyssalHorn);
            return (
              <div
                data-testid="bag-abyssal-relic-card"
                className={`relative overflow-hidden border p-3.5 flex items-center gap-3.5 transition-colors ${
                  hasRelic
                    ? 'border-[#cf4545]/60 bg-gradient-to-r from-[#1d0b0e] via-[#130a0c] to-[#1a100c] shadow-[inset_0_0_24px_rgba(180,36,42,0.18)]'
                    : 'border-[#5a4a4c]/35 bg-[#0c0a0d] opacity-75'
                }`}
              >
                <div className="w-14 h-14 shrink-0 flex items-center justify-center border border-[#9a6b48]/45 bg-[#090608]">
                  <img
                    src={NF_RELIC_ABYSSAL_HORN_URL}
                    alt={isRtl ? 'ختم قرن الهاوية' : 'Sigil of the Abyssal Horn'}
                    className={`w-12 h-12 object-contain game-canvas-pixel ${hasRelic ? '' : 'grayscale opacity-25'}`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display-auto text-sm text-[#f4dfd8]">
                      {hasRelic
                        ? isRtl
                          ? 'ختم قرن الهاوية'
                          : 'Sigil of the Abyssal Horn'
                        : isRtl
                        ? 'أثر محرّم مفقود'
                        : 'Lost Forbidden Relic'}
                    </span>
                    <span className={`font-mono text-[10px] tracking-[0.14em] ${hasRelic ? 'text-[#f0a878]' : 'text-[#76686a]'}`}>
                      {hasRelic ? (isRtl ? 'مُقتنى' : 'BOUND') : isRtl ? 'مجهول' : 'SEALED'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#c8ada4] mt-0.5 leading-snug">
                    {hasRelic
                      ? isRtl
                        ? '+18% طاقة روحية مكتسبة، ويوسّع نجمة عصا لوسيفر ويخفض تكلفتها إلى 12 روحًا.'
                        : '+18% Soul Energy orb gain, widens Lucifer’s Staff pentagram, and lowers its soul cost to 12.'
                      : isRtl
                      ? 'همساتٌ تصعد من تحت الدير… لا يظهر إلا لمن يشهد الطقس حتى نهايته.'
                      : 'Whispers rise beneath the cathedral… only appears to those who witness the ritual to its end.'}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Tab 4: Bestiary Encyclopedia */}
      {tab === 'bestiary' && (
        <div className="space-y-4 mb-4">
          {(['enemy', 'boss'] as const).map((group) => {
            const entries = BESTIARY_ENTRIES.filter((e) => e.category === group);
            return (
              <div key={group}>
                <div className="text-[11px] font-display-auto tracking-[0.14em] text-[#c9b99b] mb-2">
                  {group === 'enemy' ? ui.bestiaryEnemiesGroup : ui.bestiaryBossesGroup}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {entries.map((entry) => {
                    const unlocked = isBestiaryEntryUnlocked(
                      entry,
                      hud.encounteredEnemies,
                      hud.defeatedBosses
                    );
                    const defeatedCount =
                      group === 'boss'
                        ? hud.defeatedBosses.includes(entry.id as HudSnapshot['defeatedBosses'][number])
                          ? 1
                          : 0
                        : hud.defeatedEnemyCounts[entry.id] ?? 0;
                    return (
                      <div
                        key={entry.id}
                        className={`p-3 border transition-colors ${
                          unlocked
                            ? group === 'boss'
                              ? 'border-[#d6b77f]/30 bg-[#15141a]'
                              : 'border-[#d6cfc2]/20 bg-[#12151c]'
                            : 'border-[#d6cfc2]/10 bg-[#0d0f14] opacity-60'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <BestiarySprite id={entry.id} category={entry.category} unlocked={unlocked} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-display-auto text-sm text-[#ece6da] truncate">
                                  {unlocked ? (isRtl ? entry.nameAr : entry.nameEn) : ui.undiscoveredLabel}
                                </div>
                                <div className="text-[10px] text-[#9b958b] mt-0.5 leading-snug">
                                  {unlocked
                                    ? `${isRtl ? entry.roleAr : entry.roleEn} · ${isRtl ? entry.regionAr : entry.regionEn}`
                                    : ui.bestiaryLockedHint}
                                </div>
                              </div>
                              {!unlocked && <Lock className="w-3.5 h-3.5 text-[#78746d] shrink-0 mt-0.5" />}
                            </div>
                          </div>
                        </div>

                        {unlocked && (
                          <>
                            <p className="text-[10.5px] text-[#bdb7ac] mt-2 leading-relaxed">
                              {isRtl ? entry.loreAr : entry.loreEn}
                            </p>
                            <p className="text-[10px] text-[#9ec4e6] mt-1.5 leading-snug">
                              {ui.bestiaryTacticLabel}: {isRtl ? entry.tacticAr : entry.tacticEn}
                            </p>
                            <div className="flex items-center gap-3 text-[10px] font-mono tabular-nums text-[#cfc9be] mt-2 pt-2 border-t border-[#d6cfc2]/10">
                              <span>{ui.bestiaryHpLabel} {entry.hp}</span>
                              <span>{ui.bestiaryDmgLabel} {entry.damage}</span>
                              <span>{ui.bestiaryDefeatedLabel} {defeatedCount}</span>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-[#8d8a84]">
          {tab === 'memories' && hud.collectedMemories.length > 0 ? ui.puzzleSelectHint : ''}
        </span>
        <OverlayButton onClick={onClose}>{ui.close}</OverlayButton>
      </div>
    </ModalShell>
  );
};
