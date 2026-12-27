import React, { useEffect, useState } from 'react';
import { Gamepad2, Trash2 } from 'lucide-react';
import { ALL_MEMORIES } from '../game/levels';
import { UI_STRINGS } from '../game/localization';
import { formatPlaytime } from '../game/physics';
import { ALL_CHESTS } from '../game/systems/chests';
import {
  DEFAULT_BINDINGS,
  DEFAULT_GAMEPAD_BINDINGS,
  deleteSaveSlot,
  formatGamepadButton,
  formatKeyCode,
  getMostRecentSave,
  loadAllSaveSlots,
} from '../game/storage';
import {
  UI_SCALE_MAX,
  UI_SCALE_META,
  UI_SCALE_MIN,
  UI_SCALE_STEP,
  cloneDefaultUiScale,
  getUiScaleLabel,
  mergeUiScale,
  type UiElementKey,
} from '../game/systems/uiScale';
import type {
  DialogueSpeed,
  GameSettings,
  GamepadBindings,
  KeyBindings,
  Language,
  SaveSlotData,
} from '../game/types';
import { MemoriesPuzzleBoard } from './MemoriesBoard';
import { GothicCornerOrnaments, GothicDivider, GothicTitleEmblem } from './GothicFrame';

interface OverlayButtonProps {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  dataStart?: boolean;
}

export const OverlayButton: React.FC<OverlayButtonProps> = ({
  children,
  onClick,
  disabled,
  primary,
  dataStart,
}) => (
  <button
    type="button"
    data-start={dataStart ? 'true' : undefined}
    disabled={disabled}
    onClick={onClick}
    className={`soul-btn px-5 py-2.5 text-sm tracking-[0.08em] whitespace-nowrap shrink-0 cursor-pointer ${
      primary ? 'soul-btn-primary font-semibold' : 'text-[#dcd7cd]'
    }`}
  >
    {children}
  </button>
);

const TITLE_EMBERS = [
  { left: '12%', bottom: '18%', size: 4, delay: '0s', duration: '8s' },
  { left: '28%', bottom: '12%', size: 3, delay: '2.1s', duration: '9.5s' },
  { left: '62%', bottom: '20%', size: 4, delay: '1.2s', duration: '7.6s' },
  { left: '78%', bottom: '14%', size: 5, delay: '3.4s', duration: '8.8s' },
  { left: '86%', bottom: '28%', size: 3, delay: '0.6s', duration: '10s' },
];

export const TitleMenu: React.FC<{
  lang: Language;
  canContinue: boolean;
  controllerConnected?: boolean;
  isPlayStationController?: boolean;
  part1Unlocked?: boolean;
  noForgivenessUnlocked?: boolean;
  onChangeLanguage?: (next: Language) => void;
  onContinue: () => void;
  onNewGame: () => void;
  onOpenLoad: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onQuit: () => void;
  onOpenWayBack?: () => void;
  onOpenJourney?: () => void;
  onOpenNoForgiveness?: () => void;
}> = ({
  lang,
  canContinue,
  controllerConnected = false,
  isPlayStationController = false,
  part1Unlocked = false,
  noForgivenessUnlocked = false,
  onChangeLanguage,
  onContinue,
  onNewGame,
  onOpenLoad,
  onOpenSettings,
  onOpenCredits,
  onQuit,
  onOpenWayBack,
  onOpenJourney,
  onOpenNoForgiveness,
}) => {
  const ui = UI_STRINGS[lang];
  const isRtl = lang === 'ar';
  const latestSave = canContinue ? getMostRecentSave() : null;

  const menuItems = [
    { label: ui.continueGame, onClick: onContinue, disabled: !canContinue, start: canContinue, secret: false, testId: undefined as string | undefined },
    { label: ui.newGame, onClick: onNewGame, disabled: false, start: !canContinue, secret: false, testId: undefined as string | undefined },
    { label: ui.loadGame, onClick: onOpenLoad, disabled: false, start: false, secret: false, testId: undefined as string | undefined },
    ...(onOpenJourney
      ? [{ label: ui.chaptersTitle, onClick: onOpenJourney, disabled: false, start: false, secret: false, testId: 'journey-menu-btn' as string | undefined }]
      : []),
    ...(onOpenWayBack
      ? [{
          label: part1Unlocked
            ? ui.wayBack
            : isRtl
            ? `${ui.wayBack} · 🔒`
            : `${ui.wayBack} · Locked`,
          onClick: onOpenWayBack,
          disabled: !part1Unlocked,
          start: false,
          secret: false,
          testId: 'wayback-menu-btn' as string | undefined,
        }]
      : []),
    { label: ui.settings, onClick: onOpenSettings, disabled: false, start: false, secret: false, testId: undefined as string | undefined },
    { label: ui.credits, onClick: onOpenCredits, disabled: false, start: false, secret: false, testId: undefined as string | undefined },
    ...(noForgivenessUnlocked && onOpenNoForgiveness
      ? [{ label: 'NO FORGIVENESS', onClick: onOpenNoForgiveness, disabled: false, start: false, secret: true, testId: 'nf-menu-btn' as string | undefined }]
      : []),
    { label: ui.quit, onClick: onQuit, disabled: false, start: false, secret: false, testId: undefined as string | undefined },
  ];

  const footerHint = controllerConnected
    ? isPlayStationController
      ? ui.menuPadHintPs
      : ui.menuPadHintStd
    : ui.menuNavHint;

  return (
    <div
      className="fixed inset-0 flex flex-col justify-between p-4 sm:p-6 lg:px-16 lg:py-7 pointer-events-none select-none overflow-hidden"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Subtle dark gothic red-rain backdrop transform once NO FORGIVENESS is unlocked */}
      {noForgivenessUnlocked && (
        <div
          aria-hidden="true"
          data-testid="nf-menu-transform"
          className="pointer-events-none fixed inset-0 bg-cover bg-center opacity-35 mix-blend-lighten"
          style={{
            backgroundImage: "url('/src/assets/images/nf_bg_factory_cathedral_1797979390240.jpg')",
            filter: 'contrast(1.15) saturate(0.8)',
          }}
        />
      )}
      {/* Measured directional scrim for razor-sharp WCAG AA legibility over twilight trees */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background: isRtl
            ? noForgivenessUnlocked
              ? 'radial-gradient(ellipse 68% 72% at 50% 48%, rgba(14,6,8,0.86) 0%, rgba(10,5,7,0.62) 52%, rgba(6,4,6,0.34) 100%)'
              : 'radial-gradient(ellipse 68% 72% at 50% 48%, rgba(6,8,12,0.82) 0%, rgba(6,8,12,0.52) 52%, rgba(6,8,12,0.18) 100%)'
            : noForgivenessUnlocked
              ? 'linear-gradient(90deg, rgba(14,6,8,0.90) 0%, rgba(10,5,7,0.60) 36%, rgba(8,4,6,0.22) 66%, rgba(6,4,6,0.08) 100%)'
              : 'linear-gradient(90deg, rgba(6,8,12,0.84) 0%, rgba(6,8,12,0.52) 34%, rgba(6,8,12,0.14) 64%, rgba(6,8,12,0.03) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-36"
        style={{
          background: 'linear-gradient(to top, rgba(5,7,10,0.80) 0%, rgba(5,7,10,0) 100%)',
        }}
      />
      {/* Gentle drifting lantern ember motes */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {TITLE_EMBERS.map((m, idx) => (
          <span
            key={idx}
            className="title-ember"
            style={{
              left: m.left,
              bottom: m.bottom,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDelay: m.delay,
              animationDuration: m.duration,
            }}
          />
        ))}
      </div>

      {/* Top edge bar: subtle unboxed language toggle */}
      <div className="relative z-10 flex items-center justify-end w-full pointer-events-auto">
        {onChangeLanguage && (
          <div className="flex items-center gap-3 text-xs tracking-[0.12em]">
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`pb-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b ${
                lang === 'en'
                  ? 'text-[#f2eadb] border-[#c9b99b]'
                  : 'text-[#8c8880] border-transparent hover:text-[#dcd6cb]'
              }`}
            >
              English
            </button>
            <span className="text-[#5e5c57]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onChangeLanguage('ar')}
              className={`pb-0.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b ${
                lang === 'ar'
                  ? 'text-[#f2eadb] border-[#c9b99b]'
                  : 'text-[#8c8880] border-transparent hover:text-[#dcd6cb]'
              }`}
            >
              العربية
            </button>
          </div>
        )}
      </div>

      {/* Monumental lockup + console-navigable menu (centered for Arabic, asymmetric left for English) */}
      <div
        data-menu-scope="true"
        className={`relative z-10 max-w-lg pointer-events-auto flex flex-col gap-2.5 sm:gap-3 lg:gap-3.5 animate-subtle-in ${
          isRtl ? 'self-center items-center text-center' : 'items-start'
        }`}
      >
        <div
          className={`flex flex-col gap-1 lg:gap-1.5 ${
            isRtl ? 'items-center text-center' : 'items-start'
          }`}
        >
          {/* Hanging cathedral soul-lantern emblem */}
          <GothicTitleEmblem
            className={`w-16 h-16 sm:w-20 sm:h-20 lg:w-[88px] lg:h-[88px] -mb-1 ${
              isRtl ? 'self-center' : 'self-start ms-2'
            }`}
          />

          {isRtl ? (
            /* Sculptural centered Arabic centerpiece lockup */
            <div className="flex flex-col items-center text-center gap-4 lg:gap-5">
              <h1
                className="font-display-auto text-5xl sm:text-6xl lg:text-[76px] font-bold leading-[1.28] tracking-normal text-[#f4ecdc] whitespace-nowrap"
                style={{
                  textShadow:
                    '0 1px 0 rgba(255,248,232,0.18), 0 6px 24px rgba(0,0,0,0.78), 0 2px 6px rgba(0,0,0,0.58)',
                }}
              >
                الروح الأخيرة
              </h1>
              <span
                dir="ltr"
                className="text-[11px] lg:text-xs tracking-[0.44em] text-[#d5c39f] font-normal mt-0.5"
                style={{
                  fontFamily: 'Cinzel, Georgia, serif',
                  textShadow: '0 2px 10px rgba(0,0,0,0.85)',
                }}
              >
                THE LAST SOUL
              </span>
            </div>
          ) : (
            /* Monumental English display lockup */
            <div dir="ltr" className="max-w-full">
              <svg
                viewBox="0 0 490 62"
                className="w-[270px] sm:w-[350px] lg:w-[460px] h-auto overflow-visible"
                role="img"
                aria-label="THE LAST SOUL"
              >
                <defs>
                  <linearGradient id="soulTitleGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#faf5ea" />
                    <stop offset="68%" stopColor="#e6dbc4" />
                    <stop offset="100%" stopColor="#c4b08b" />
                  </linearGradient>
                </defs>
                <text
                  x="0"
                  y="46"
                  textAnchor="start"
                  fill="url(#soulTitleGrad)"
                  fontFamily="Cinzel, Georgia, serif"
                  fontSize="42"
                  letterSpacing="6.5"
                  fontWeight="600"
                >
                  THE LAST SOUL
                </text>
              </svg>
            </div>
          )}

          <GothicDivider compact className={`pt-0.5 ${isRtl ? 'justify-center' : 'justify-start'}`} />

          <div
            className={`flex items-center gap-3 w-full max-w-[380px] ${
              isRtl ? 'justify-center' : ''
            }`}
          >
            <p className="text-xs lg:text-sm text-[#cec5b6] tracking-[0.04em] leading-relaxed" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
              {ui.subtitle}
            </p>
          </div>
        </div>

        {/* Carved obsidian & wrought-iron menu placard housing console-navigable items */}
        <div
          className={`soul-menu-placard w-full max-w-[290px] sm:max-w-[310px] px-3 py-2.5 sm:px-3.5 sm:py-3 ${
            isRtl ? 'self-center' : ''
          }`}
        >
          <GothicCornerOrnaments size="sm" opacityClass="opacity-90" />
          <nav
            className={`relative z-10 flex flex-col gap-0.5 w-full ${
              isRtl ? 'items-center' : 'items-start'
            }`}
            aria-label="Main Menu"
          >
            {menuItems.map((item) => (
              <button
                key={item.label}
                type="button"
                data-start={item.start ? 'true' : undefined}
                data-testid={item.testId}
                disabled={item.disabled}
                onClick={item.onClick}
                className={`title-menu-btn w-full min-h-[34px] lg:min-h-[36px] px-3.5 py-1.5 text-[13px] lg:text-[14px] tracking-[0.12em] disabled:text-[#5e5a53] disabled:cursor-not-allowed cursor-pointer flex items-center gap-3 whitespace-nowrap ${
                  item.secret ? 'text-[#e08f8f] hover:text-[#f8cece]' : 'text-[#ddd5c5]'
                } ${isRtl ? 'justify-center text-center' : 'text-start'}`}
              >
                <span
                  aria-hidden="true"
                  className={`menu-diamond w-2 h-2 shrink-0 ${item.secret ? 'bg-[#b83d3d]' : 'bg-[#ebd6a7]'}`}
                />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {/* Quiet unboxed latest save summary when a save exists */}
        {latestSave && (
          <div
            className={`text-[11px] lg:text-xs text-[#9c968b] flex items-center gap-2 tracking-[0.05em] ${
              isRtl ? 'justify-center' : ''
            }`}
          >
            <span>{ui.areas[latestSave.areaId].name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#d6c5a3]">{latestSave.progressPercent}%</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatPlaytime(latestSave.playtimeSeconds)}</span>
          </div>
        )}
      </div>

      {/* Clean context-aware bottom controls margin */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 w-full">
        <div className="flex items-center gap-2 text-[11px] tracking-[0.08em] text-[#aba59a]">
          {controllerConnected && <Gamepad2 className="w-3.5 h-3.5 text-[#d6c5a3] shrink-0" aria-hidden="true" />}
          <span>{footerHint}</span>
        </div>
        <p className="hidden md:block text-[10px] tracking-[0.07em] text-[#7f7c75]">
          {ui.controlHint}
        </p>
      </div>
    </div>
  );
};

export const ModalShell: React.FC<{
  title: string;
  lang: Language;
  children: React.ReactNode;
  maxWidth?: string;
  rebinding?: boolean;
  headerIcon?: React.ReactNode;
}> = ({ title, lang, children, maxWidth = 'max-w-lg', rebinding = false, headerIcon }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-3 lg:p-5"
    style={{ backgroundColor: 'rgba(4, 5, 8, 0.84)' }}
    dir={lang === 'ar' ? 'rtl' : 'ltr'}
  >
    <div
      data-menu-scope="true"
      data-rebinding={rebinding ? 'true' : undefined}
      className={`soul-frame relative w-full ${maxWidth} animate-subtle-in`}
    >
      <GothicCornerOrnaments size="md" />
      <div className="max-h-[90vh] overflow-y-auto p-5 sm:p-6 lg:p-7">
        <div className="soul-frame-header flex flex-col items-center text-center gap-1.5 mb-4 lg:mb-5">
          <div className="flex items-center justify-center gap-2.5 sm:gap-3 px-4">
            {headerIcon}
            <h2
              className="font-display-auto text-base sm:text-lg lg:text-xl tracking-[0.14em] text-[#f2ebdc]"
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.88)' }}
            >
              {title}
            </h2>
          </div>
          <GothicDivider compact />
        </div>
        {children}
      </div>
    </div>
  </div>
);

export const SaveSlotsModal: React.FC<{
  lang: Language;
  mode: 'load' | 'save' | 'new';
  onClose: () => void;
  onLoadSlot: (slot: number) => void;
  onSaveSlot: (slot: number) => void;
  onStartNewSlot?: (slot: number, occupied: boolean) => void;
}> = ({ lang, mode, onClose, onLoadSlot, onSaveSlot, onStartNewSlot }) => {
  const ui = UI_STRINGS[lang];
  const [slots, setSlots] = useState<(SaveSlotData | null)[]>(() => loadAllSaveSlots());

  const handleDelete = (slot: number) => {
    deleteSaveSlot(slot);
    setSlots(loadAllSaveSlots());
  };

  const title =
    mode === 'save'
      ? ui.saveGame
      : mode === 'new'
      ? ui.chooseSlotTitle
      : ui.loadGame;

  return (
    <ModalShell title={title} lang={lang} maxWidth="max-w-2xl">
      <div className="space-y-3 mb-6">
        {slots.map((data, idx) => (
          <div
            key={idx}
            className="soul-slot flex flex-col sm:flex-row items-stretch sm:items-center gap-4 p-3.5"
          >
            {data && <GothicCornerOrnaments size="xs" opacityClass="opacity-55" />}
            {/* Thumbnail */}
            <div className="w-full sm:w-32 h-20 shrink-0 bg-[#090b0f] border border-[#d6cfc2]/12 overflow-hidden flex items-center justify-center">
              {data?.thumbnail ? (
                <img
                  src={data.thumbnail}
                  alt={`${ui.slotLabel} ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[11px] text-[#5e5c57]">
                  {data ? ui.areas[data.areaId].name : '—'}
                </span>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display-auto text-sm text-[#e8e3d8] truncate">
                  {data ? ui.areas[data.areaId].name : `${ui.slotLabel} ${idx + 1} · ${ui.emptySlot}`}
                </span>
                {data && (
                  <span className="text-xs font-mono tabular-nums text-[#c9b99b]">
                    {data.progressPercent}%
                  </span>
                )}
              </div>
              {data && (
                <>
                  <div className="text-xs text-[#949088] mt-1 font-mono tabular-nums">
                    {ui.playtime} {formatPlaytime(data.playtimeSeconds)} · {new Date(data.savedAt).toLocaleDateString()}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-mono tabular-nums text-[#bdb5a5] mt-1.5">
                    <span>{ui.bossesSilencedLabel}: {data.defeatedBosses?.length ?? 0}/6</span>
                    <span>{ui.chestsLabel}: {data.openedChests?.length ?? 0}/{ALL_CHESTS.length}</span>
                    <span>{ui.bestiaryLabel}: {new Set([...(data.encounteredEnemies ?? []), ...(data.defeatedBosses ?? [])]).size}/11</span>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mode === 'save' ? (
                <OverlayButton
                  primary
                  onClick={() => {
                    onSaveSlot(idx);
                    setSlots(loadAllSaveSlots());
                  }}
                >
                  {ui.saveGame}
                </OverlayButton>
              ) : mode === 'new' ? (
                <OverlayButton
                  primary={!data}
                  onClick={() => onStartNewSlot?.(idx, Boolean(data))}
                >
                  {ui.startHere}
                </OverlayButton>
              ) : (
                <OverlayButton
                  primary
                  disabled={!data}
                  onClick={() => onLoadSlot(idx)}
                >
                  {ui.loadGame}
                </OverlayButton>
              )}
              {data && (
                <button
                  type="button"
                  onClick={() => handleDelete(idx)}
                  aria-label="Delete save"
                  className="p-2.5 border border-[#d6cfc2]/18 text-[#9e948c] hover:text-[#e07070] hover:border-[#e07070]/50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <OverlayButton onClick={onClose}>{ui.back}</OverlayButton>
      </div>
    </ModalShell>
  );
};

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onOpenTouchEditor?: () => void;
  onClose: () => void;
  onReturnToMenu?: () => void;
}> = ({ settings, onChange, onOpenTouchEditor, onClose, onReturnToMenu }) => {
  const ui = UI_STRINGS[settings.language];
  const [rebinding, setRebinding] = useState<keyof KeyBindings | null>(null);
  const [rebindingPad, setRebindingPad] = useState<keyof GamepadBindings | null>(null);

  useEffect(() => {
    if (!rebinding) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onChange({
        ...settings,
        bindings: { ...settings.bindings, [rebinding]: e.code },
      });
      setRebinding(null);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [rebinding, settings, onChange]);

  // Live PlayStation / Gamepad button capture
  useEffect(() => {
    if (!rebindingPad) return;
    let rafId = 0;
    const initialPressed = new Set<number>();
    const gpInit = navigator.getGamepads?.() ?? [];
    for (const gp of gpInit) {
      if (!gp) continue;
      gp.buttons.forEach((b, i) => {
        if (b.pressed || b.value > 0.5) initialPressed.add(i);
      });
    }

    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      for (const gp of pads) {
        if (!gp) continue;
        for (let i = 0; i < gp.buttons.length; i++) {
          const btn = gp.buttons[i];
          const isDown = Boolean(btn?.pressed || (btn?.value ?? 0) > 0.55);
          if (isDown && !initialPressed.has(i)) {
            onChange({
              ...settings,
              gamepadBindings: {
                ...(settings.gamepadBindings ?? DEFAULT_GAMEPAD_BINDINGS),
                [rebindingPad]: i,
              },
            });
            setRebindingPad(null);
            return;
          }
          if (!isDown) initialPressed.delete(i);
        }
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [rebindingPad, settings, onChange]);

  const setVol = (key: 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'ambientVolume' | 'dialogueVolume', value: number) => {
    onChange({ ...settings, [key]: value });
  };

  const toggleFullscreen = () => {
    const next = !settings.fullscreen;
    if (next) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
    onChange({ ...settings, fullscreen: next });
  };

  const bindingRows: { key: keyof KeyBindings; label: string }[] = [
    { key: 'left', label: ui.moveLeft },
    { key: 'right', label: ui.moveRight },
    { key: 'jump', label: ui.jump },
    { key: 'dash', label: ui.dash },
    { key: 'attack', label: ui.attack },
    { key: 'heavyAttack', label: ui.heavyAttack },
    { key: 'soulPulse', label: ui.soulPulse },
    { key: 'interact', label: ui.interact },
    { key: 'bag', label: ui.bagLabel },
    { key: 'pause', label: ui.pauseKey },
  ];

  const gamepadRows: { key: keyof GamepadBindings; label: string }[] = [
    { key: 'jump', label: ui.jump },
    { key: 'interact', label: ui.interact },
    { key: 'attack', label: ui.attack },
    { key: 'heavyAttack', label: ui.heavyAttack },
    { key: 'bag', label: ui.bagLabel },
    { key: 'switchWeapon', label: ui.switchWeaponLabel },
    { key: 'prevWeapon', label: ui.prevWeaponLabel },
    { key: 'nextWeapon', label: ui.nextWeaponLabel },
    { key: 'pause', label: ui.pauseKey },
  ];

  const activeGamepadBindings = settings.gamepadBindings ?? DEFAULT_GAMEPAD_BINDINGS;

  return (
    <ModalShell
      title={ui.settings}
      lang={settings.language}
      maxWidth="max-w-2xl"
      rebinding={Boolean(rebinding || rebindingPad)}
    >
      <div className="space-y-6 mb-6">
        {/* Language Toggle */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#d6cfc2]/10">
          <span className="text-sm text-[#dcd7cd]">{ui.language}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...settings, language: 'en' })}
              className={`px-3.5 py-1.5 text-xs border cursor-pointer ${
                settings.language === 'en'
                  ? 'bg-[#dfdace] text-[#0c0e12] border-[#dfdace]'
                  : 'text-[#bdb7ac] border-[#d6cfc2]/20 hover:border-[#d6cfc2]/45'
              }`}
            >
              {ui.english}
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...settings, language: 'ar' })}
              className={`px-3.5 py-1.5 text-xs border cursor-pointer ${
                settings.language === 'ar'
                  ? 'bg-[#dfdace] text-[#0c0e12] border-[#dfdace]'
                  : 'text-[#bdb7ac] border-[#d6cfc2]/20 hover:border-[#d6cfc2]/45'
              }`}
            >
              {ui.arabic}
            </button>
          </div>
        </div>

        {/* Audio & Display Brightness Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          {([
            ['masterVolume', ui.masterVolume],
            ['musicVolume', ui.musicVolume],
            ['sfxVolume', ui.sfxVolume],
            ['ambientVolume', ui.ambientVolume],
            ['dialogueVolume', ui.dialogueVolume],
          ] as const).map(([key, label]) => {
            const pct = Math.round(settings[key] * 100);
            return (
              <label key={key} className="flex flex-col gap-1.5 text-xs text-[#b8b2a8] group">
                <div className="flex justify-between items-center">
                  <span className="group-hover:text-[#ece5d8] transition-colors">{label}</span>
                  <span className="font-mono tabular-nums text-[#e6cf9b] text-[11px]">
                    {pct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={settings[key]}
                  onChange={(e) => setVol(key, parseFloat(e.target.value))}
                  style={{ '--slider-pct': `${pct}%` } as React.CSSProperties}
                  className="soul-slider w-full"
                />
              </label>
            );
          })}
          {(() => {
            const bright = settings.brightness ?? 1;
            const bPct = Math.round(((bright - 0.65) / (1.35 - 0.65)) * 100);
            return (
              <label className="flex flex-col gap-1.5 text-xs text-[#b8b2a8] group">
                <div className="flex justify-between items-center">
                  <span className="group-hover:text-[#ece5d8] transition-colors">
                    {settings.language === 'ar' ? 'السطوع' : 'Brightness'}
                  </span>
                  <span className="font-mono tabular-nums text-[#e6cf9b] text-[11px]">
                    {Math.round(bright * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="settings-brightness-slider"
                  min={0.65}
                  max={1.35}
                  step={0.01}
                  value={bright}
                  onChange={(e) =>
                    onChange({ ...settings, brightness: parseFloat(e.target.value) })
                  }
                  style={{ '--slider-pct': `${Math.max(0, Math.min(100, bPct))}%` } as React.CSSProperties}
                  className="soul-slider w-full"
                />
              </label>
            );
          })()}
        </div>

        {/* Gameplay & Display toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#d6cfc2]/10 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#cfc9be]">{ui.dialogueSpeed}</span>
            <select
              value={settings.dialogueSpeed}
              onChange={(e) => onChange({ ...settings, dialogueSpeed: e.target.value as DialogueSpeed })}
              className="bg-[#161920] border border-[#d6cfc2]/22 text-[#e6e1d6] px-2.5 py-1.5 text-xs"
            >
              <option value="slow">{ui.speedSlow}</option>
              <option value="normal">{ui.speedNormal}</option>
              <option value="fast">{ui.speedFast}</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#cfc9be]">{ui.resolutionScale}</span>
            <select
              value={settings.resolutionScale}
              onChange={(e) =>
                onChange({
                  ...settings,
                  resolutionScale: e.target.value as GameSettings['resolutionScale'],
                })
              }
              className="bg-[#161920] border border-[#d6cfc2]/22 text-[#e6e1d6] px-2.5 py-1.5 text-xs"
            >
              <option value="auto">{ui.resAuto}</option>
              <option value="crisp">{ui.resCrisp}</option>
              <option value="soft">{ui.resSoft}</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => onChange({ ...settings, screenShake: !settings.screenShake })}
            className="flex items-center justify-between px-3 py-2 border border-[#d6cfc2]/16 text-[#cfc9be] hover:bg-[#171a22] cursor-pointer"
          >
            <span>{ui.screenShake}</span>
            <span className="text-[#dfdace]">{settings.screenShake ? ui.on : ui.off}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...settings, subtitles: !settings.subtitles })}
            className="flex items-center justify-between px-3 py-2 border border-[#d6cfc2]/16 text-[#cfc9be] hover:bg-[#171a22] cursor-pointer"
          >
            <span>{ui.subtitles}</span>
            <span className="text-[#dfdace]">{settings.subtitles ? ui.on : ui.off}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...settings, vsync: !settings.vsync })}
            className="flex items-center justify-between px-3 py-2 border border-[#d6cfc2]/16 text-[#cfc9be] hover:bg-[#171a22] cursor-pointer"
          >
            <span>{ui.vsync}</span>
            <span className="text-[#dfdace]">{settings.vsync ? ui.on : ui.off}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex items-center justify-between px-3 py-2 border border-[#d6cfc2]/16 text-[#cfc9be] hover:bg-[#171a22] cursor-pointer"
          >
            <span>{ui.fullscreen}</span>
            <span className="text-[#dfdace]">{settings.fullscreen ? ui.on : ui.off}</span>
          </button>
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border border-[#d6cfc2]/16 text-[#cfc9be]">
            <span>{ui.touchControls}</span>
            <select
              value={settings.showTouchControls ?? 'auto'}
              onChange={(e) =>
                onChange({
                  ...settings,
                  showTouchControls: e.target.value as 'auto' | 'on' | 'off',
                })
              }
              className="bg-[#161920] border border-[#d6cfc2]/22 text-[#e6e1d6] px-2 py-0.5 text-xs"
            >
              <option value="auto">{ui.touchAuto}</option>
              <option value="on">{ui.touchOn}</option>
              <option value="off">{ui.touchOff}</option>
            </select>
          </div>
        </div>

        {/* Mobile Touch Controls Customization */}
        {onOpenTouchEditor && (
          <div className="pt-3 border-t border-[#d6cfc2]/10" data-testid="mobile-customize-section">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="text-xs tracking-[0.14em] text-[#a39e94]">{ui.touchEditorTitle}</div>
                <p className="text-[11px] text-[#858178] mt-0.5">{ui.touchSavedAuto}</p>
              </div>
              <button
                type="button"
                data-testid="open-touch-editor-btn"
                onClick={onOpenTouchEditor}
                className="px-3.5 py-1.5 text-xs font-medium border border-[#e0cfa8]/45 bg-[#231f17] text-[#f3e4c3] hover:bg-[#312b1f] transition-colors cursor-pointer whitespace-nowrap"
              >
                {ui.customizeTouchBtn}
              </button>
            </div>
          </div>
        )}

        {/* UI Customization — 11 Independent Element Size Sliders + Live Preview */}
        {(() => {
          const isRtl = settings.language === 'ar';
          const uiScale = mergeUiScale(settings.uiScale);
          const setUiElement = (key: UiElementKey, value: number) => {
            onChange({
              ...settings,
              uiScale: {
                ...uiScale,
                [key]: value,
              },
            });
          };
          const pv = (k: UiElementKey) => 0.65 + (uiScale[k] - UI_SCALE_MIN) / (UI_SCALE_MAX - UI_SCALE_MIN) * 0.55;
          return (
            <div
              className="pt-3 border-t border-[#d6cfc2]/10 space-y-3"
              data-testid="ui-customization-section"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-xs tracking-[0.14em] text-[#e8dcc2] font-semibold">
                    {isRtl ? 'تخصيص الواجهة وأحجام العناصر' : 'UI CUSTOMIZATION'}
                  </div>
                  <p className="text-[11px] text-[#8c877d] mt-0.5">
                    {isRtl
                      ? 'عدّل حجم كل عنصر بشكل مستقل — يُحفظ تلقائيًا ويُطبّق على جميع المراحل.'
                      : 'Scale each HUD element independently — saved automatically across all stages.'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="ui-scale-reset-btn"
                  onClick={() =>
                    onChange({
                      ...settings,
                      uiScale: cloneDefaultUiScale(),
                    })
                  }
                  className="px-3 py-1 text-[11px] border border-[#c9b99b]/40 text-[#e4d5b7] hover:bg-[#231f17] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isRtl ? 'استعادة الافتراضي' : 'Restore Defaults'}
                </button>
              </div>

              {/* Compact Live Preview Stage */}
              <div
                aria-hidden="true"
                data-testid="ui-scale-preview"
                className="relative w-full h-28 rounded-[2px] border border-[#d6cfc2]/18 overflow-hidden bg-gradient-to-b from-[#0b0f18] via-[#121622] to-[#080a0f] p-2 select-none"
              >
                {/* Top-start cluster */}
                <div className="absolute top-2 start-2 flex items-start gap-1.5">
                  <div
                    className="w-6 h-6 border border-[#c9b99b]/55 bg-[#1b202b] flex items-center justify-center text-[8px] text-[#e6d5b2]"
                    style={{ transform: `scale(${pv('portrait')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                  >
                    ●
                  </div>
                  <div className="flex flex-col gap-1">
                    <div
                      className="w-16 h-1.5 bg-[#dcd0b6] border border-[#07090d]"
                      style={{ transform: `scale(${pv('healthBar')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                    />
                    <div
                      className="w-14 h-1 bg-[#e6263c] border border-[#07090d]"
                      style={{ transform: `scale(${pv('soulEnergyBar')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                    />
                    <div
                      className="text-[7px] font-mono text-[#b8dffb] leading-none"
                      style={{ transform: `scale(${pv('soulsCounter')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                    >
                      {isRtl ? 'أرواح 12' : 'SOULS 12'}
                    </div>
                    <div
                      className="flex gap-0.5"
                      style={{ transform: `scale(${pv('weaponsBar')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                    >
                      <span className="w-2.5 h-2.5 border border-[#f4e8ca] bg-[#2a211c]" />
                      <span className="w-2.5 h-2.5 border border-[#ff7b54] bg-[#5a1622]" />
                    </div>
                  </div>
                </div>
                {/* Top-center stage extra */}
                <div
                  className="absolute top-2 left-1/2 -translate-x-1/2 w-20 h-1.5 bg-[#090b10] border border-[#c9b99b]/40"
                  style={{ transform: `translateX(-50%) scale(${pv('hudExtras')})`, transformOrigin: 'top center' }}
                />
                {/* Top-end bag & utility buttons */}
                <div className="absolute top-2 end-2 flex items-center gap-1">
                  <div
                    className="w-4 h-4 border border-[#d6cfc2]/45 bg-[#121620] text-[7px] flex items-center justify-center text-[#efe8da]"
                    style={{ transform: `scale(${pv('bagButton')})`, transformOrigin: isRtl ? 'top left' : 'top right' }}
                  >
                    ▤
                  </div>
                  <div
                    className="flex gap-0.5"
                    style={{ transform: `scale(${pv('utilityButtons')})`, transformOrigin: isRtl ? 'top left' : 'top right' }}
                  >
                    <span className="w-4 h-4 border border-[#d6cfc2]/35 bg-[#121620]" />
                    <span className="w-4 h-4 border border-[#d6cfc2]/35 bg-[#121620]" />
                  </div>
                </div>
                {/* Toast & Memory badges */}
                <div
                  className="absolute top-9 end-2 px-1.5 py-0.5 border border-[#c9b99b]/40 bg-[#0b0d13]/90 text-[6.5px] text-[#e8d9b8]"
                  style={{ transform: `scale(${pv('toastBox')})`, transformOrigin: isRtl ? 'top left' : 'top right' }}
                >
                  {isRtl ? 'تنبيه' : 'TOAST'}
                </div>
                <div
                  className="absolute top-12 start-2 px-1.5 py-0.5 border border-[#96b8db]/45 bg-[#131926]/90 text-[6.5px] text-[#cfe0f2]"
                  style={{ transform: `scale(${pv('memoryPopup')})`, transformOrigin: isRtl ? 'top right' : 'top left' }}
                >
                  {isRtl ? 'ذكرى' : 'MEMORY'}
                </div>
                {/* Bottom dialogue frame */}
                <div
                  className="absolute bottom-2 left-1/2 -translate-x-1/2 w-[56%] h-6 border border-[#d6b97c]/55 bg-[#0a0c12]/95 px-2 flex items-center text-[7px] text-[#f5efe2]/85"
                  style={{ transform: `translateX(-50%) scale(${pv('dialogueBox')})`, transformOrigin: 'bottom center' }}
                >
                  {isRtl ? 'معاينة إطار الحوار...' : 'Dialogue frame preview...'}
                </div>
              </div>

              {/* 11 Independent Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {UI_SCALE_META.map((item) => {
                  const val = uiScale[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex flex-col gap-1 text-[11.5px] text-[#c7c1b6]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate">{getUiScaleLabel(item, settings.language)}</span>
                        <span
                          dir="ltr"
                          data-testid={`ui-scale-val-${item.key}`}
                          className="font-mono tabular-nums text-[11px] text-[#f0dfc0] shrink-0"
                        >
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid={`ui-scale-slider-${item.key}`}
                        min={UI_SCALE_MIN}
                        max={UI_SCALE_MAX}
                        step={UI_SCALE_STEP}
                        value={val}
                        onChange={(e) => setUiElement(item.key, parseFloat(e.target.value))}
                        className="soul-slider w-full"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Keybindings */}
        <div className="pt-3 border-t border-[#d6cfc2]/10">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs tracking-[0.14em] text-[#a39e94]">{ui.controls}</span>
            <button
              type="button"
              onClick={() => onChange({ ...settings, bindings: { ...DEFAULT_BINDINGS } })}
              className="text-xs text-[#c9b99b] hover:underline cursor-pointer"
            >
              {ui.resetDefaults}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {bindingRows.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between px-3 py-1.5 border border-[#d6cfc2]/12 text-xs"
              >
                <span className="text-[#bdb7ac]">{row.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRebindingPad(null);
                    setRebinding(row.key);
                  }}
                  className="font-mono px-2 py-0.5 border border-[#d6cfc2]/25 text-[#e6e1d6] hover:bg-[#1f232d] cursor-pointer"
                >
                  {rebinding === row.key ? ui.pressAnyKey : formatKeyCode(settings.bindings[row.key])}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* PlayStation / Controller Button Remapping */}
        <div className="pt-3 border-t border-[#d6cfc2]/10" data-testid="controller-settings-section">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs tracking-[0.14em] text-[#a39e94]">{ui.gamepadControls}</span>
            <button
              type="button"
              onClick={() =>
                onChange({ ...settings, gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS } })
              }
              className="text-xs text-[#c9b99b] hover:underline cursor-pointer"
            >
              {ui.resetControllerDefaults}
            </button>
          </div>
          <p className="text-[10px] text-[#858178] mb-2.5">{ui.noControllerHint}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {gamepadRows.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between px-3 py-1.5 border border-[#d6cfc2]/12 text-xs"
              >
                <span className="text-[#bdb7ac]">{row.label}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRebinding(null);
                    setRebindingPad((prev) => (prev === row.key ? null : row.key));
                  }}
                  className={`font-mono px-2.5 py-0.5 border cursor-pointer ${
                    rebindingPad === row.key
                      ? 'border-[#f2d694] bg-[#2a2417] text-[#f5e1a8]'
                      : 'border-[#d6cfc2]/25 text-[#e6e1d6] hover:bg-[#1f232d]'
                  }`}
                >
                  {rebindingPad === row.key
                    ? ui.pressControllerBtn
                    : formatGamepadButton(activeGamepadBindings[row.key])}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        {onReturnToMenu ? (
          <OverlayButton onClick={onReturnToMenu}>{ui.returnToMenu}</OverlayButton>
        ) : (
          <div />
        )}
        <OverlayButton primary onClick={onClose}>
          {ui.close}
        </OverlayButton>
      </div>
    </ModalShell>
  );
};

export const MemoriesModal: React.FC<{
  lang: Language;
  collectedIds: string[];
  onClose: () => void;
}> = ({ lang, collectedIds, onClose }) => {
  const ui = UI_STRINGS[lang];
  const collectedCount = ALL_MEMORIES.filter((m) => collectedIds.includes(m.id)).length;

  return (
    <ModalShell
      title={`${ui.memoriesCollectedLabel} · ${collectedCount} / ${ALL_MEMORIES.length}`}
      lang={lang}
      maxWidth="max-w-2xl"
    >
      <MemoriesPuzzleBoard lang={lang} collectedIds={collectedIds} />

      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-[#8d8a84]">
          {collectedCount > 0 ? ui.puzzleSelectHint : ''}
        </span>
        <OverlayButton onClick={onClose}>{ui.close}</OverlayButton>
      </div>
    </ModalShell>
  );
};

export const CreditsModal: React.FC<{
  lang: Language;
  onClose: () => void;
}> = ({ lang, onClose }) => {
  const ui = UI_STRINGS[lang];
  const roles = [ui.creditsRole1, ui.creditsRole2, ui.creditsRole3, ui.creditsRole4, ui.creditsRole5];
  return (
    <ModalShell title={ui.credits} lang={lang} maxWidth="max-w-md">
      <div className="space-y-4 mb-6 text-center py-2">
        <div className="font-display-auto text-lg tracking-[0.22em] text-[#f2ebdc]" dir="ltr">
          THE LAST SOUL
        </div>
        <GothicDivider compact />
        <div className="pt-2 pb-3 space-y-1.5">
          <div className="text-[11px] tracking-[0.12em] text-[#a39e94]">
            {ui.creditsCreatedBy}
          </div>
          <div
            data-testid="credits-creator-name"
            className="text-xl font-semibold tracking-[0.06em] text-[#f4e4c1]"
            dir="ltr"
          >
            Abdulrahman Rady
          </div>
          <div className="text-[11px] text-[#8d8a84]">{ui.creditsCreatorNote}</div>
        </div>
        <div className="space-y-2 text-xs text-[#b8b2a8]">
          {roles.map((r) => (
            <div key={r}>{r}</div>
          ))}
        </div>
      </div>
      <div className="flex justify-center">
        <OverlayButton onClick={onClose}>{ui.back}</OverlayButton>
      </div>
    </ModalShell>
  );
};
