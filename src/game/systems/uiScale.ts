import type { CSSProperties } from 'react';
import type { Language } from '../types';

export type UiElementKey =
  | 'utilityButtons'
  | 'bagButton'
  | 'portrait'
  | 'healthBar'
  | 'soulEnergyBar'
  | 'weaponsBar'
  | 'soulsCounter'
  | 'hudExtras'
  | 'toastBox'
  | 'memoryPopup'
  | 'dialogueBox';

export type UiScaleConfig = Record<UiElementKey, number>;

export const UI_SCALE_MIN = 0.65;
export const UI_SCALE_MAX = 1.55;
export const UI_SCALE_STEP = 0.05;

export const DEFAULT_UI_SCALE: UiScaleConfig = {
  utilityButtons: 1,
  bagButton: 1,
  portrait: 1,
  healthBar: 1,
  soulEnergyBar: 1,
  weaponsBar: 1,
  soulsCounter: 1,
  hudExtras: 1,
  toastBox: 1,
  memoryPopup: 1,
  dialogueBox: 1,
};

export interface UiScaleMetaItem {
  key: UiElementKey;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  /** Maximum safe scale on compact mobile viewports (< 640px wide). */
  mobileMax: number;
}

export const UI_SCALE_META: UiScaleMetaItem[] = [
  {
    key: 'utilityButtons',
    labelEn: 'Menu / Audio / Pause',
    labelAr: 'أزرار القائمة والصوت والإيقاف',
    descEn: 'Top utility icons including mute, settings and pause',
    descAr: 'أيقونات التحكم العلوية للصوت والإعدادات والإيقاف',
    mobileMax: 1.25,
  },
  {
    key: 'bagButton',
    labelEn: 'Inventory / Bag Button',
    labelAr: 'زر الحقيبة والمقتنيات',
    descEn: 'Quick inventory bag button on the top HUD edge',
    descAr: 'زر فتح الحقيبة والمقتنيات في أعلى الشاشة',
    mobileMax: 1.25,
  },
  {
    key: 'portrait',
    labelEn: 'Character Portrait',
    labelAr: 'صورة الشخصية',
    descEn: 'Hero bust silhouette next to vitality bars',
    descAr: 'صورة البطل الجانبية بجانب مؤشرات الحالة',
    mobileMax: 1.22,
  },
  {
    key: 'healthBar',
    labelEn: 'Vitality / Health Bar',
    labelAr: 'شريط الصحة',
    descEn: 'Main health meter and delayed ghost-damage bar',
    descAr: 'شريط الحياة الأساسي وشريط أثر الضرر',
    mobileMax: 1.25,
  },
  {
    key: 'soulEnergyBar',
    labelEn: 'Soul Energy Bar',
    labelAr: 'شريط طاقة الروح',
    descEn: 'Crimson orb energy meter and resonance readout',
    descAr: 'شريط الطاقة القرمزي ومؤشر رنين الروح',
    mobileMax: 1.25,
  },
  {
    key: 'weaponsBar',
    labelEn: 'Weapons & Abilities',
    labelAr: 'الأسلحة والقدرات',
    descEn: 'Weapon slots including Lucifer’s Staff and ability cues',
    descAr: 'أيقونات الأسلحة بما فيها عصا لوسيفر والقدرات',
    mobileMax: 1.22,
  },
  {
    key: 'soulsCounter',
    labelEn: 'Souls & Energy Counters',
    labelAr: 'عداد الأرواح والطاقة',
    descEn: 'Collected souls count, parry cue and mend button',
    descAr: 'عداد الأرواح المجمّعة وإشارات الصدّ والشفاء',
    mobileMax: 1.25,
  },
  {
    key: 'hudExtras',
    labelEn: 'Other HUD Elements',
    labelAr: 'العناصر الثابتة الأخرى',
    descEn: 'Stage map, objective label, combo chain and tape button',
    descAr: 'خريطة المرحلة والهدف والتتابع وزر الأشرطة',
    mobileMax: 1.2,
  },
  {
    key: 'toastBox',
    labelEn: 'Toasts & Notifications',
    labelAr: 'الرسائل والإشعارات',
    descEn: 'Transient save, checkpoint and event banners',
    descAr: 'رسائل الحفظ ونقاط التفتيش والتنبيهات السريعة',
    mobileMax: 1.18,
  },
  {
    key: 'memoryPopup',
    labelEn: 'Memory & Scene Cards',
    labelAr: 'بطاقات الذكريات والمشاهد',
    descEn: 'Floating parchment memory and archive card overlays',
    descAr: 'نوافذ عرض الذكريات والمقتنيات القصصية',
    mobileMax: 1.15,
  },
  {
    key: 'dialogueBox',
    labelEn: 'Dialogue Boxes',
    labelAr: 'مربعات الحوار والنصوص',
    descEn: 'Story dialogue frames, speaker portraits and choices',
    descAr: 'إطارات الحوار وصور المتحدثين وخيارات القصة',
    mobileMax: 1.12,
  },
];

export function clampUiScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const clamped = Math.max(UI_SCALE_MIN, Math.min(UI_SCALE_MAX, value));
  return Math.round(clamped * 100) / 100;
}

export function cloneDefaultUiScale(): UiScaleConfig {
  return { ...DEFAULT_UI_SCALE };
}

export function mergeUiScale(partial?: Partial<Record<UiElementKey, unknown>> | null): UiScaleConfig {
  const out = cloneDefaultUiScale();
  if (!partial || typeof partial !== 'object') return out;
  for (const item of UI_SCALE_META) {
    if (Object.prototype.hasOwnProperty.call(partial, item.key)) {
      out[item.key] = clampUiScale(partial[item.key]);
    }
  }
  return out;
}

export function getEffectiveUiScale(
  key: UiElementKey,
  config: Partial<UiScaleConfig> | undefined,
  viewportWidth: number,
  viewportHeight = 720
): number {
  const raw = clampUiScale(config?.[key] ?? 1);
  if (viewportWidth < 640 || viewportHeight < 500) {
    const meta = UI_SCALE_META.find((m) => m.key === key);
    const maxMobile = meta?.mobileMax ?? 1.2;
    return Math.min(raw, maxMobile);
  }
  return raw;
}

export function getUiScaleLabel(item: UiScaleMetaItem, lang: Language): string {
  return lang === 'ar' ? item.labelAr : item.labelEn;
}

export function getUiScaleTransformStyle(
  scale: number,
  origin: string
): CSSProperties {
  const s = clampUiScale(scale);
  if (Math.abs(s - 1) < 0.001) {
    return { transformOrigin: origin };
  }
  return {
    transform: `scale(${s})`,
    transformOrigin: origin,
  };
}

/**
 * Pure helper mapping a horizontal/vertical anchor pair to an RTL-aware CSS transformOrigin
 * so scaled HUD elements expand inward and never clip past screen borders.
 */
export function getHudTransformOrigin(
  horizontal: 'start' | 'center' | 'end',
  vertical: 'top' | 'center' | 'bottom',
  isRtl: boolean
): string {
  const x =
    horizontal === 'center'
      ? 'center'
      : horizontal === 'start'
      ? isRtl
        ? 'right'
        : 'left'
      : isRtl
      ? 'left'
      : 'right';
  return `${x} ${vertical}`;
}
