import type { CSSProperties } from 'react';
import type { Language } from '../types';
import type { UiElementKey } from './uiScale';

export interface HudLayoutSlot {
  /** Horizontal anchor position in viewport percent (0..100) */
  x: number;
  /** Vertical anchor position in viewport percent (0..100) */
  y: number;
  /** Scale multiplier (0.6..1.6) */
  scale: number;
}

export type HudLayoutConfig = Partial<Record<UiElementKey, HudLayoutSlot>>;

export const HUD_LAYOUT_LIMITS = {
  minX: 2,
  maxX: 98,
  minY: 2,
  maxY: 96,
  minScale: 0.6,
  maxScale: 1.6,
  scaleStep: 0.05,
} as const;

export const HUD_ELEMENT_KEYS: UiElementKey[] = [
  'portrait',
  'healthBar',
  'soulEnergyBar',
  'soulsCounter',
  'weaponsBar',
  'hudExtras',
  'bagButton',
  'utilityButtons',
  'toastBox',
  'memoryPopup',
  'dialogueBox',
];

export interface HudElementMeta {
  key: UiElementKey;
  labelEn: string;
  labelAr: string;
  defaultLtr: HudLayoutSlot;
  defaultRtl: HudLayoutSlot;
  anchorX: 'start' | 'center' | 'end';
  anchorY: 'top' | 'center' | 'bottom';
  /** Approximate preview size in px at 1280×720 for the interactive layout editor */
  previewW: number;
  previewH: number;
}

export const HUD_ELEMENT_META: Record<UiElementKey, HudElementMeta> = {
  portrait: {
    key: 'portrait',
    labelEn: 'Hero Portrait',
    labelAr: 'صورة البطل',
    defaultLtr: { x: 4.5, y: 7.5, scale: 1 },
    defaultRtl: { x: 95.5, y: 7.5, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 60,
    previewH: 60,
  },
  healthBar: {
    key: 'healthBar',
    labelEn: 'Health Bar',
    labelAr: 'شريط الصحة',
    defaultLtr: { x: 14, y: 4.5, scale: 1 },
    defaultRtl: { x: 86, y: 4.5, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 178,
    previewH: 26,
  },
  soulEnergyBar: {
    key: 'soulEnergyBar',
    labelEn: 'Soul Energy Bar',
    labelAr: 'شريط طاقة الروح',
    defaultLtr: { x: 14, y: 9.5, scale: 1 },
    defaultRtl: { x: 86, y: 9.5, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 178,
    previewH: 22,
  },
  soulsCounter: {
    key: 'soulsCounter',
    labelEn: 'Souls & Parry Counter',
    labelAr: 'عداد الأرواح والصدّ',
    defaultLtr: { x: 14, y: 13.8, scale: 1 },
    defaultRtl: { x: 86, y: 13.8, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 178,
    previewH: 20,
  },
  weaponsBar: {
    key: 'weaponsBar',
    labelEn: 'Weapons & Abilities',
    labelAr: 'الأسلحة والقدرات',
    defaultLtr: { x: 14, y: 19.5, scale: 1 },
    defaultRtl: { x: 86, y: 19.5, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 190,
    previewH: 52,
  },
  hudExtras: {
    key: 'hudExtras',
    labelEn: 'Stage Map & Objective',
    labelAr: 'خريطة المرحلة والهدف',
    defaultLtr: { x: 50, y: 5.5, scale: 1 },
    defaultRtl: { x: 50, y: 5.5, scale: 1 },
    anchorX: 'center',
    anchorY: 'top',
    previewW: 240,
    previewH: 34,
  },
  bagButton: {
    key: 'bagButton',
    labelEn: 'Bag / Archive Button',
    labelAr: 'زر الحقيبة / التسجيلات',
    defaultLtr: { x: 88, y: 5.5, scale: 1 },
    defaultRtl: { x: 12, y: 5.5, scale: 1 },
    anchorX: 'end',
    anchorY: 'top',
    previewW: 44,
    previewH: 38,
  },
  utilityButtons: {
    key: 'utilityButtons',
    labelEn: 'Menu / Audio / Pause',
    labelAr: 'الإعدادات والصوت والإيقاف',
    defaultLtr: { x: 94.5, y: 5.5, scale: 1 },
    defaultRtl: { x: 5.5, y: 5.5, scale: 1 },
    anchorX: 'end',
    anchorY: 'top',
    previewW: 108,
    previewH: 38,
  },
  toastBox: {
    key: 'toastBox',
    labelEn: 'Notifications',
    labelAr: 'التنبيهات السريعة',
    defaultLtr: { x: 88, y: 14, scale: 1 },
    defaultRtl: { x: 12, y: 14, scale: 1 },
    anchorX: 'end',
    anchorY: 'top',
    previewW: 160,
    previewH: 30,
  },
  memoryPopup: {
    key: 'memoryPopup',
    labelEn: 'Memory Cards',
    labelAr: 'بطاقات الذكريات',
    defaultLtr: { x: 14, y: 34, scale: 1 },
    defaultRtl: { x: 86, y: 34, scale: 1 },
    anchorX: 'start',
    anchorY: 'top',
    previewW: 200,
    previewH: 64,
  },
  dialogueBox: {
    key: 'dialogueBox',
    labelEn: 'Dialogue Box',
    labelAr: 'مربع الحوار',
    defaultLtr: { x: 50, y: 84, scale: 1 },
    defaultRtl: { x: 50, y: 84, scale: 1 },
    anchorX: 'center',
    anchorY: 'bottom',
    previewW: 420,
    previewH: 76,
  },
};

export function clampHudSlot(slot: Partial<HudLayoutSlot>, fallback: HudLayoutSlot): HudLayoutSlot {
  const clamp = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
  return {
    x: Number(clamp(slot.x, HUD_LAYOUT_LIMITS.minX, HUD_LAYOUT_LIMITS.maxX, fallback.x).toFixed(1)),
    y: Number(clamp(slot.y, HUD_LAYOUT_LIMITS.minY, HUD_LAYOUT_LIMITS.maxY, fallback.y).toFixed(1)),
    scale: Number(clamp(slot.scale, HUD_LAYOUT_LIMITS.minScale, HUD_LAYOUT_LIMITS.maxScale, fallback.scale).toFixed(2)),
  };
}

export function getDefaultHudSlot(key: UiElementKey, isRtl: boolean): HudLayoutSlot {
  const meta = HUD_ELEMENT_META[key];
  return isRtl ? { ...meta.defaultRtl } : { ...meta.defaultLtr };
}

export function mergeHudLayout(
  partial: HudLayoutConfig | undefined | null
): HudLayoutConfig {
  const out: HudLayoutConfig = {};
  if (!partial || typeof partial !== 'object') return out;
  for (const key of HUD_ELEMENT_KEYS) {
    const incoming = partial[key];
    if (incoming && typeof incoming === 'object') {
      const fb = HUD_ELEMENT_META[key].defaultLtr;
      out[key] = clampHudSlot(incoming, fb);
    }
  }
  return out;
}

export function getHudElementLabel(key: UiElementKey, lang: Language): string {
  const meta = HUD_ELEMENT_META[key];
  return lang === 'ar' ? meta.labelAr : meta.labelEn;
}

/**
 * Returns inline positioning CSS only when the player explicitly moved/customized
 * an element in the interactive drag & resize HUD Layout Editor.
 * When undefined, elements stay in their natural responsive flex layout.
 */
export function getHudCustomPlacementStyle(
  key: UiElementKey,
  hudLayout: HudLayoutConfig | undefined,
  fallbackScale = 1,
  fallbackOrigin = 'top left'
): CSSProperties {
  const slot = hudLayout?.[key];
  if (!slot) {
    if (Math.abs(fallbackScale - 1) < 0.001) {
      return { transformOrigin: fallbackOrigin };
    }
    return {
      transform: `scale(${fallbackScale})`,
      transformOrigin: fallbackOrigin,
    };
  }
  return {
    position: 'fixed',
    left: `${slot.x}%`,
    top: `${slot.y}%`,
    transform: `translate(-50%, -50%) scale(${slot.scale})`,
    transformOrigin: 'center center',
    zIndex: key === 'dialogueBox' ? 45 : 35,
    maxWidth: '94vw',
  };
}

/**
 * Converts a drag movement in screen coordinates into a safe clamped percentage slot
 * so dragged elements can never disappear outside the viewport.
 */
export function clampDraggedCenter(
  clientX: number,
  clientY: number,
  viewportW: number,
  viewportH: number
): { x: number; y: number } {
  const vw = Math.max(1, viewportW);
  const vh = Math.max(1, viewportH);
  return {
    x: Number(
      Math.max(HUD_LAYOUT_LIMITS.minX, Math.min(HUD_LAYOUT_LIMITS.maxX, (clientX / vw) * 100)).toFixed(1)
    ),
    y: Number(
      Math.max(HUD_LAYOUT_LIMITS.minY, Math.min(HUD_LAYOUT_LIMITS.maxY, (clientY / vh) * 100)).toFixed(1)
    ),
  };
}
