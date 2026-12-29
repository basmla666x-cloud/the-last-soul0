import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Backpack,
  Check,
  Hand,
  Heart,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Sword,
  Volume2,
  Pause,
  LayoutGrid,
} from 'lucide-react';
import {
  HUD_ELEMENT_KEYS,
  HUD_ELEMENT_META,
  HUD_LAYOUT_LIMITS,
  clampDraggedCenter,
  clampHudSlot,
  getDefaultHudSlot,
  getHudElementLabel,
  type HudLayoutConfig,
  type HudLayoutSlot,
} from '../game/systems/hudLayout';
import type { UiElementKey } from '../game/systems/uiScale';
import {
  TOUCH_LAYOUT_LIMITS,
  clampTouchSlot,
  cloneDefaultTouchLayout,
  mergeTouchLayout,
} from '../game/touchLayout';
import type { Language, TouchControlId, TouchLayout } from '../game/types';
import { UI_STRINGS } from '../game/localization';

interface HudLayoutEditorProps {
  lang: Language;
  hudLayout?: HudLayoutConfig;
  touchLayout?: TouchLayout;
  onChangeHudLayout: (next: HudLayoutConfig) => void;
  onChangeTouchLayout: (next: TouchLayout) => void;
  onClose: () => void;
}

type EditorTab = 'hud' | 'touch';

export const HudLayoutEditor: React.FC<HudLayoutEditorProps> = ({
  lang,
  hudLayout,
  touchLayout,
  onChangeHudLayout,
  onChangeTouchLayout,
  onClose,
}) => {
  const isRtl = lang === 'ar';
  const ui = UI_STRINGS[lang];
  const [tab, setTab] = useState<EditorTab>('hud');
  const [selectedHud, setSelectedHud] = useState<UiElementKey>('healthBar');
  const [selectedTouch, setSelectedTouch] = useState<TouchControlId>('joystick');
  const dragRef = useRef<
    | {
        mode: 'move' | 'resize';
        target: EditorTab;
        id: string;
        pointerId: number;
        offsetX: number;
        offsetY: number;
        startDist: number;
        startScale: number;
      }
    | null
  >(null);

  const safeHudLayout = hudLayout ?? {};
  const safeTouchLayout = mergeTouchLayout(touchLayout);

  const getSlot = (key: UiElementKey): HudLayoutSlot => {
    return safeHudLayout[key] ?? getDefaultHudSlot(key, isRtl);
  };

  const setHudSlot = (key: UiElementKey, nextSlot: HudLayoutSlot) => {
    onChangeHudLayout({
      ...safeHudLayout,
      [key]: clampHudSlot(nextSlot, getDefaultHudSlot(key, isRtl)),
    });
  };

  const resetSelectedHud = () => {
    const next = { ...safeHudLayout };
    delete next[selectedHud];
    onChangeHudLayout(next);
  };

  const resetAllHud = () => {
    onChangeHudLayout({});
  };

  const resetAllTouch = () => {
    onChangeTouchLayout(cloneDefaultTouchLayout());
  };

  const beginMove = (
    target: EditorTab,
    id: string,
    e: React.PointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (target === 'hud') setSelectedHud(id as UiElementKey);
    else setSelectedTouch(id as TouchControlId);

    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    dragRef.current = {
      mode: 'move',
      target,
      id,
      pointerId: e.pointerId,
      offsetX: e.clientX - cx,
      offsetY: e.clientY - cy,
      startDist: 1,
      startScale: 1,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const beginResize = (
    target: EditorTab,
    id: string,
    e: React.PointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const slot =
      target === 'hud'
        ? getSlot(id as UiElementKey)
        : safeTouchLayout[id as TouchControlId];
    const cx = (slot.x / 100) * vw;
    const cy = (slot.y / 100) * vh;
    dragRef.current = {
      mode: 'resize',
      target,
      id,
      pointerId: e.pointerId,
      offsetX: 0,
      offsetY: 0,
      startDist: Math.max(24, Math.hypot(e.clientX - cx, e.clientY - cy)),
      startScale: slot.scale,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);

    if (drag.mode === 'move') {
      const clamped = clampDraggedCenter(
        e.clientX - drag.offsetX,
        e.clientY - drag.offsetY,
        vw,
        vh
      );
      if (drag.target === 'hud') {
        const key = drag.id as UiElementKey;
        const cur = getSlot(key);
        setHudSlot(key, { ...cur, x: clamped.x, y: clamped.y });
      } else {
        const id = drag.id as TouchControlId;
        onChangeTouchLayout({
          ...safeTouchLayout,
          [id]: clampTouchSlot({
            ...safeTouchLayout[id],
            x: clamped.x,
            y: clamped.y,
          }),
        });
      }
      return;
    }

    // Resize via corner handle drag
    const slot =
      drag.target === 'hud'
        ? getSlot(drag.id as UiElementKey)
        : safeTouchLayout[drag.id as TouchControlId];
    const cx = (slot.x / 100) * vw;
    const cy = (slot.y / 100) * vh;
    const dist = Math.max(20, Math.hypot(e.clientX - cx, e.clientY - cy));
    const nextScale = drag.startScale * (dist / drag.startDist);
    if (drag.target === 'hud') {
      const key = drag.id as UiElementKey;
      setHudSlot(key, { ...slot, scale: nextScale });
    } else {
      const id = drag.id as TouchControlId;
      onChangeTouchLayout({
        ...safeTouchLayout,
        [id]: clampTouchSlot({
          ...safeTouchLayout[id],
          scale: nextScale,
        }),
      });
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
  };

  const activeScale =
    tab === 'hud' ? getSlot(selectedHud).scale : safeTouchLayout[selectedTouch].scale;
  const activePos =
    tab === 'hud'
      ? { x: getSlot(selectedHud).x, y: getSlot(selectedHud).y }
      : { x: safeTouchLayout[selectedTouch].x, y: safeTouchLayout[selectedTouch].y };

  const adjustScale = (delta: number) => {
    if (tab === 'hud') {
      const cur = getSlot(selectedHud);
      setHudSlot(selectedHud, { ...cur, scale: cur.scale + delta });
    } else {
      const cur = safeTouchLayout[selectedTouch];
      onChangeTouchLayout({
        ...safeTouchLayout,
        [selectedTouch]: clampTouchSlot({ ...cur, scale: cur.scale + delta }),
      });
    }
  };

  const setExactScale = (val: number) => {
    if (tab === 'hud') {
      const cur = getSlot(selectedHud);
      setHudSlot(selectedHud, { ...cur, scale: val });
    } else {
      const cur = safeTouchLayout[selectedTouch];
      onChangeTouchLayout({
        ...safeTouchLayout,
        [selectedTouch]: clampTouchSlot({ ...cur, scale: val }),
      });
    }
  };

  const renderHudPreview = (key: UiElementKey) => {
    switch (key) {
      case 'portrait':
        return (
          <div className="w-12 h-12 rounded-full border border-[#d4be8e]/70 bg-[#14171f]/90 flex items-center justify-center text-[#f0e0be] text-[10px] font-mono">
            {isRtl ? 'بطل' : 'HERO'}
          </div>
        );
      case 'healthBar':
        return (
          <div className="w-[172px] flex flex-col gap-0.5 px-1">
            <div className="flex justify-between text-[9px] font-mono text-[#ebe3d3]">
              <span>{ui.hpLabel}</span>
              <span>100</span>
            </div>
            <div className="h-2.5 w-full bg-[#090b10] border border-[#dfd4bd]/50 overflow-hidden">
              <div className="h-full w-4/5 bg-[#dcd0b6]" />
            </div>
          </div>
        );
      case 'soulEnergyBar':
        return (
          <div className="w-[172px] flex flex-col gap-0.5 px-1">
            <div className="flex justify-between text-[9px] font-mono text-[#ff9ea8]">
              <span>{isRtl ? 'طاقة الروح' : 'SOUL ENERGY'}</span>
              <span>72%</span>
            </div>
            <div className="h-2 w-full bg-[#150709] border border-[#ff4252]/65 overflow-hidden">
              <div
                className="h-full w-[72%]"
                style={{ background: 'linear-gradient(90deg, #7c0d20 0%, #e6263c 80%, #ff6b78 100%)' }}
              />
            </div>
          </div>
        );
      case 'soulsCounter':
        return (
          <div className="w-[172px] flex items-center justify-between px-1 text-[10px] font-mono text-[#b8dffb]">
            <span>● {ui.soulsLabel} 18</span>
            <span className="text-[#d6cfc2]/80">[C] {isRtl ? 'صدّ' : 'PARRY'}</span>
          </div>
        );
      case 'weaponsBar':
        return (
          <div className="flex flex-col gap-1 px-1">
            <div className="flex items-center gap-1.5">
              {['1', '2', '3', '4', '5'].map((n, i) => (
                <div
                  key={n}
                  className={`w-8 h-8 border flex items-center justify-center text-[10px] font-mono ${
                    i === 4
                      ? 'border-[#ff7b54] bg-[#781726]/65 text-[#ffe1a6]'
                      : 'border-[#d6cfc2]/45 bg-[#0e1118]/90 text-[#e8dfc8]'
                  }`}
                >
                  {n}
                </div>
              ))}
            </div>
          </div>
        );
      case 'hudExtras':
        return (
          <div className="flex flex-col items-center gap-1 px-2">
            <div className="w-48 h-2.5 bg-[#090b10] border border-[#c9b99b]/60 relative">
              <span className="absolute left-1/3 top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-[#f7f3ea]" />
              <span className="absolute right-2 top-0 bottom-0 w-1 bg-[#e0c27d]" />
            </div>
            <span className="text-[9px] tracking-[0.14em] text-[#d6cfc2]/80 uppercase">
              {isRtl ? 'خريطة المرحلة والهدف' : 'STAGE MAP & OBJECTIVE'}
            </span>
          </div>
        );
      case 'bagButton':
        return (
          <div className="h-9 px-2.5 border border-[#d6cfc2]/55 bg-[#0c0e14]/90 flex items-center gap-1.5 text-[#efe8da] text-[10px] font-mono">
            <Backpack className="w-4 h-4 text-[#e0c489]" />
            <span>[I]</span>
          </div>
        );
      case 'utilityButtons':
        return (
          <div className="flex items-center gap-1.5">
            <div className="w-8 h-8 border border-[#d6cfc2]/45 bg-[#0c0e14]/90 flex items-center justify-center text-[#dcd7cd]">
              <Settings className="w-3.5 h-3.5" />
            </div>
            <div className="w-8 h-8 border border-[#d6cfc2]/45 bg-[#0c0e14]/90 flex items-center justify-center text-[#dcd7cd]">
              <Volume2 className="w-3.5 h-3.5" />
            </div>
            <div className="w-8 h-8 border border-[#d6cfc2]/45 bg-[#0c0e14]/90 flex items-center justify-center text-[#dcd7cd]">
              <Pause className="w-3.5 h-3.5" />
            </div>
          </div>
        );
      case 'toastBox':
        return (
          <div className="px-4 py-1.5 bg-[#0e0c10]/95 border border-[#c9b99b]/55 text-[11px] text-[#e8d9b8] whitespace-nowrap">
            {isRtl ? 'تم حفظ التقدّم' : 'Checkpoint Saved'}
          </div>
        );
      case 'memoryPopup':
        return (
          <div className="w-[196px] p-2.5 bg-[#121622]/94 border border-[#96b8db]/55 text-[10px] text-[#dbe8f6]">
            <div className="font-semibold text-[#bcd6f0] mb-0.5">
              {isRtl ? 'بطاقة ذكرى' : 'Memory Fragment'}
            </div>
            <div className="opacity-75 truncate">
              {isRtl ? 'صدى صوت قديم...' : 'An echo of a forgotten voice...'}
            </div>
          </div>
        );
      case 'dialogueBox':
        return (
          <div className="w-[min(420px,78vw)] px-4 py-3 bg-[#0a0c12]/96 border border-[#d6b97c]/70 text-xs text-[#f2eadc]">
            <div className="text-[10px] text-[#e4c88c] font-semibold mb-1">
              {isRtl ? 'الحوار' : 'Dialogue Frame'}
            </div>
            <div className="text-[11px] opacity-80">
              {isRtl ? 'اسحب لتغيير المكان أو كبّر من الزاوية...' : 'Drag to move or pull the corner to resize...'}
            </div>
          </div>
        );
    }
  };

  const touchLabel = (id: TouchControlId): string => {
    switch (id) {
      case 'joystick':
        return ui.touchBtnJoystick;
      case 'jump':
        return ui.touchBtnJump;
      case 'attack':
        return ui.touchBtnAttack;
      case 'heavy':
        return ui.touchBtnHeavy;
      case 'interact':
        return ui.touchBtnInteract;
      case 'mend':
        return ui.touchBtnMend;
      case 'resonance':
        return isRtl ? 'رنين' : 'Resonance';
      case 'infernal':
        return isRtl ? 'خماسية' : 'Pentagram';
    }
  };

  const activeName =
    tab === 'hud' ? getHudElementLabel(selectedHud, lang) : touchLabel(selectedTouch);

  return (
    <div
      data-testid="hud-layout-editor"
      className="fixed inset-0 z-[120] select-none touch-none overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at center, rgba(16,18,26,0.92) 0%, rgba(5,6,10,0.97) 100%)',
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* Alignment Grid Guides */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-22"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(226,204,158,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(226,204,158,0.16) 1px, transparent 1px)',
          backgroundSize: '8% 10%',
        }}
      />
      {/* Subtle center crosshair lines */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-y-0 left-1/2 w-px bg-[#d8c08b]/18" />
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-1/2 h-px bg-[#d8c08b]/18" />

      {/* Center Compact Floating Inspector Toolbar */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[140] w-[min(94vw,540px)] pointer-events-auto"
      >
        <div className="soul-frame p-3 sm:p-4 bg-[#0b0d14]/96 border-[#c9b385]/55 flex flex-col gap-2.5 shadow-2xl max-h-[88dvh] overflow-y-auto">
          {/* Header + Mode Switch */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <Move className="w-4 h-4 text-[#e2c68c] shrink-0" />
              <h2 className="font-display-auto text-sm sm:text-base text-[#f5eedf] tracking-wide truncate">
                {isRtl ? 'محرر تخطيط الواجهة' : 'HUD Layout Editor'}
              </h2>
            </div>

            <div className="flex items-center gap-1 border border-[#c9b385]/30 p-0.5 bg-[#07080d]">
              <button
                type="button"
                data-testid="hud-editor-tab-hud"
                onClick={() => setTab('hud')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] cursor-pointer transition-colors ${
                  tab === 'hud'
                    ? 'bg-[#e6cfa2] text-[#0d0f15] font-semibold'
                    : 'text-[#d4ccbe] hover:bg-[#1a1e28]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{isRtl ? 'عناصر الواجهة' : 'HUD'}</span>
              </button>
              <button
                type="button"
                data-testid="hud-editor-tab-touch"
                onClick={() => setTab('touch')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] cursor-pointer transition-colors ${
                  tab === 'touch'
                    ? 'bg-[#e6cfa2] text-[#0d0f15] font-semibold'
                    : 'text-[#d4ccbe] hover:bg-[#1a1e28]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{isRtl ? 'أزرار اللمس' : 'Touch'}</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-[#aba496] leading-snug">
            {isRtl
              ? 'اضغط على أي عنصر واسحبه لأي مكان في الشاشة، ثم اسحب المقبض الذهبي في الزاوية لتكبيره أو تصغيره.'
              : 'Select and drag any element anywhere on screen. Pull its corner handle or use the controls below to resize.'}
          </p>

          {/* Selected Element Controls */}
          <div className="flex flex-col gap-2 pt-2 border-t border-[#d6cfc2]/14">
            <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-[#f0dfc0] font-semibold" data-testid="hud-editor-selected-name">
                  {activeName}
                </span>
                <span dir="ltr" className="text-[10px] font-mono text-[#9c968b] tabular-nums">
                  X:{Math.round(activePos.x)}% · Y:{Math.round(activePos.y)}%
                </span>
              </div>
              <span dir="ltr" data-testid="hud-editor-selected-scale" className="font-mono text-xs text-[#f2dfb8] tabular-nums">
                {Math.round(activeScale * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={isRtl ? 'تصغير' : 'Smaller'}
                data-testid="hud-editor-shrink-btn"
                onClick={() => adjustScale(-0.1)}
                className="w-8 h-8 border border-[#c9b385]/45 bg-[#151822] text-[#f0e5cf] hover:bg-[#232836] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                data-testid="hud-editor-scale-slider"
                min={tab === 'hud' ? HUD_LAYOUT_LIMITS.minScale : TOUCH_LAYOUT_LIMITS.minScale}
                max={tab === 'hud' ? HUD_LAYOUT_LIMITS.maxScale : TOUCH_LAYOUT_LIMITS.maxScale}
                step={0.05}
                value={activeScale}
                onChange={(e) => setExactScale(parseFloat(e.target.value))}
                className="soul-slider flex-1"
              />
              <button
                type="button"
                aria-label={isRtl ? 'تكبير' : 'Larger'}
                data-testid="hud-editor-grow-btn"
                onClick={() => adjustScale(0.1)}
                className="w-8 h-8 border border-[#c9b385]/45 bg-[#151822] text-[#f0e5cf] hover:bg-[#232836] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-[#d6cfc2]/14">
            <div className="flex items-center gap-1.5 flex-wrap">
              {tab === 'hud' && (
                <button
                  type="button"
                  data-testid="hud-editor-reset-selected-btn"
                  onClick={resetSelectedHud}
                  className="px-2.5 py-1.5 text-[11px] border border-[#c9b385]/35 text-[#dfd3b8] hover:bg-[#1a1f2b] cursor-pointer"
                >
                  {isRtl ? 'إعادة العنصر' : 'Reset Element'}
                </button>
              )}
              <button
                type="button"
                data-testid="hud-editor-reset-all-btn"
                onClick={tab === 'hud' ? resetAllHud : resetAllTouch}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] border border-[#c9b385]/35 text-[#dfd3b8] hover:bg-[#1a1f2b] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{isRtl ? 'إعادة الكل' : 'Reset All'}</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="hud-editor-done-btn"
              onClick={onClose}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#ecd9b4] text-[#0d0f15] hover:bg-[#f7e9cb] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isRtl ? 'حفظ وإغلاق' : 'Save & Done'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Draggable & Resizable HUD Elements */}
      {tab === 'hud' &&
        HUD_ELEMENT_KEYS.map((key) => {
          const slot = getSlot(key);
          const selected = selectedHud === key;
          const meta = HUD_ELEMENT_META[key];
          return (
            <div
              key={key}
              data-testid={`hud-draggable-${key}`}
              onPointerDown={(e) => beginMove('hud', key, e)}
              style={{
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                transform: `translate(-50%, -50%) scale(${slot.scale})`,
                zIndex: selected ? 132 : 125,
              }}
              className={`fixed cursor-grab active:cursor-grabbing p-1.5 transition-shadow ${
                selected
                  ? 'ring-2 ring-[#f3dca8] bg-[#161a26]/55 shadow-[0_0_24px_rgba(243,220,168,0.35)]'
                  : 'ring-1 ring-[#d6cfc2]/35 bg-[#0a0c12]/35 hover:ring-[#f3dca8]/70'
              }`}
            >
              <div className="pointer-events-none">{renderHudPreview(key)}</div>

              <span className="pointer-events-none absolute -top-5 left-0 px-1.5 py-0.5 bg-[#07090e]/92 border border-[#c9b385]/45 text-[9px] text-[#f0e0be] whitespace-nowrap">
                {isRtl ? meta.labelAr : meta.labelEn}
              </span>

              {/* Corner Drag-to-Resize Handle */}
              <button
                type="button"
                aria-label={isRtl ? 'تغيير الحجم' : 'Resize'}
                data-testid={`hud-resize-${key}`}
                onPointerDown={(e) => beginResize('hud', key, e)}
                className="absolute -bottom-2 -right-2 w-4 h-4 bg-[#f0d79e] border border-[#12141a] cursor-nwse-resize flex items-center justify-center shadow"
              >
                <span className="w-1.5 h-1.5 bg-[#12141a]" />
              </button>
            </div>
          );
        })}

      {/* Draggable & Resizable Touch Controls */}
      {tab === 'touch' &&
        (
          [
            { id: 'joystick' as TouchControlId, icon: <Move className="w-6 h-6" />, cls: 'w-28 h-28' },
            { id: 'jump' as TouchControlId, icon: <ArrowUp className="w-5 h-5" />, cls: 'w-14 h-14' },
            { id: 'attack' as TouchControlId, icon: <Sword className="w-5 h-5" />, cls: 'w-14 h-14' },
            { id: 'heavy' as TouchControlId, icon: <Sparkles className="w-4 h-4" />, cls: 'w-12 h-12' },
            { id: 'interact' as TouchControlId, icon: <Hand className="w-4 h-4" />, cls: 'h-11 px-3.5' },
            { id: 'mend' as TouchControlId, icon: <Heart className="w-4 h-4" />, cls: 'h-10 px-3' },
            { id: 'resonance' as TouchControlId, icon: <Sparkles className="w-4 h-4 text-[#ff9ea8]" />, cls: 'h-10 px-3' },
            { id: 'infernal' as TouchControlId, icon: <Sparkles className="w-4 h-4 text-[#ffd282]" />, cls: 'h-10 px-3' },
          ] as const
        ).map(({ id, icon, cls }) => {
          const slot = safeTouchLayout[id];
          const selected = selectedTouch === id;
          return (
            <div
              key={id}
              data-testid={`touch-draggable-${id}`}
              onPointerDown={(e) => beginMove('touch', id, e)}
              style={{
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                opacity: Math.max(0.55, slot.opacity),
                transform: `translate(-50%, -50%) scale(${slot.scale})`,
                zIndex: selected ? 132 : 125,
              }}
              className={`fixed rounded-full border flex items-center justify-center gap-1.5 text-[#f2ece0] bg-[#121622]/70 cursor-grab active:cursor-grabbing ${cls} ${
                selected
                  ? 'ring-2 ring-[#f3dca8] border-[#f3dca8]'
                  : 'border-[#d6cfc2]/45 hover:border-[#f3dca8]/75'
              }`}
            >
              <div className="pointer-events-none flex items-center gap-1 text-[11px]">
                {icon}
                {(id === 'interact' || id === 'mend' || id === 'resonance' || id === 'infernal') && (
                  <span>{touchLabel(id)}</span>
                )}
              </div>
              <button
                type="button"
                aria-label={isRtl ? 'تغيير الحجم' : 'Resize'}
                onPointerDown={(e) => beginResize('touch', id, e)}
                className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#f0d79e] border border-[#12141a] cursor-nwse-resize"
              />
            </div>
          );
        })}
    </div>
  );
};
