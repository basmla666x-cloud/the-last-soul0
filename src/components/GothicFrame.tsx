import React from 'react';
import {
  UI_BAG_CREST_URL,
  UI_GOTHIC_CORNER_URL,
  UI_MENU_DIVIDER_URL,
  UI_TITLE_EMBLEM_URL,
} from '../game/spriteImages';

export const GothicCornerOrnaments: React.FC<{
  size?: 'xs' | 'sm' | 'md' | 'lg';
  opacityClass?: string;
}> = ({ size = 'md', opacityClass = 'opacity-95' }) => {
  const dim =
    size === 'xs'
      ? 'w-5 h-5 -top-1 -left-1'
      : size === 'sm'
      ? 'w-7 h-7 -top-1.5 -left-1.5'
      : size === 'lg'
      ? 'w-12 h-12 sm:w-14 sm:h-14 -top-2 -left-2'
      : 'w-9 h-9 sm:w-11 sm:h-11 -top-1.5 -left-1.5';

  const base = `pointer-events-none select-none absolute game-canvas-pixel ${opacityClass}`;
  const wh =
    size === 'xs'
      ? 'w-5 h-5'
      : size === 'sm'
      ? 'w-7 h-7'
      : size === 'lg'
      ? 'w-12 h-12 sm:w-14 sm:h-14'
      : 'w-9 h-9 sm:w-11 sm:h-11';
  const off =
    size === 'xs'
      ? '1px'
      : size === 'sm'
      ? '-3px'
      : size === 'lg'
      ? '-6px'
      : '-4px';

  void dim;

  return (
    <>
      <img
        src={UI_GOTHIC_CORNER_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`${base} ${wh}`}
        style={{ top: off, left: off }}
      />
      <img
        src={UI_GOTHIC_CORNER_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`${base} ${wh}`}
        style={{ top: off, right: off, transform: 'scaleX(-1)' }}
      />
      <img
        src={UI_GOTHIC_CORNER_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`${base} ${wh}`}
        style={{ bottom: off, left: off, transform: 'scaleY(-1)' }}
      />
      <img
        src={UI_GOTHIC_CORNER_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className={`${base} ${wh}`}
        style={{ bottom: off, right: off, transform: 'scale(-1, -1)' }}
      />
    </>
  );
};

export const GothicDivider: React.FC<{
  className?: string;
  compact?: boolean;
}> = ({ className = '', compact = false }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none select-none flex items-center justify-center w-full ${className}`}
  >
    <img
      src={UI_MENU_DIVIDER_URL}
      alt=""
      referrerPolicy="no-referrer"
      className={`game-canvas-pixel object-contain opacity-90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
        compact ? 'h-5 sm:h-6 w-auto max-w-[260px]' : 'h-7 sm:h-8 w-auto max-w-[340px]'
      }`}
    />
  </div>
);

export const GothicBagCrest: React.FC<{ sizeClass?: string }> = ({
  sizeClass = 'w-10 h-10 sm:w-11 sm:h-11',
}) => (
  <img
    src={UI_BAG_CREST_URL}
    alt=""
    aria-hidden="true"
    referrerPolicy="no-referrer"
    className={`${sizeClass} object-contain shrink-0 game-canvas-pixel drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]`}
  />
);

export const GothicTitleEmblem: React.FC<{ className?: string }> = ({ className = '' }) => (
  <img
    src={UI_TITLE_EMBLEM_URL}
    alt=""
    aria-hidden="true"
    referrerPolicy="no-referrer"
    className={`pointer-events-none select-none game-canvas-pixel object-contain soul-title-emblem-glow ${className}`}
  />
);
