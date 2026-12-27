import React, { useEffect, useRef, useState } from 'react';
import { Delete, VolumeX } from 'lucide-react';
import {
  SECRET_DIGITS,
  loadNfSave,
  unlockNoForgivenessChapter,
  validateSecretPassword,
} from '../game/noForgiveness/secretCode';
import { NF_POST_ENDING_GATE } from '../game/noForgiveness/story';
import { DEMONIC_EYE_SHEET_URL, NF_TRANSITION_PASSAGE_BG_URL, getSpritePack } from '../game/spriteImages';
import type { Language } from '../game/types';

const KEYPAD_BG_URL = '/src/assets/images/nf_keypad_bg_1797980866135.jpg';
const KEYPAD_PANEL_URL = '/src/assets/images/nf_keypad_panel_1797980865442.jpg';
const ENDING_EYE_GLITCH_BG = '/src/assets/images/ending_eye_glitch_1798172697360.jpg';

const AMBIENT_MOTES = [
  { left: '12%', bottom: '18%', size: 3, delay: '0s', dur: '8s' },
  { left: '24%', bottom: '12%', size: 2, delay: '1.8s', dur: '9.5s' },
  { left: '76%', bottom: '14%', size: 3, delay: '0.9s', dur: '7.8s' },
  { left: '88%', bottom: '22%', size: 2, delay: '2.6s', dur: '10.2s' },
  { left: '18%', bottom: '36%', size: 2, delay: '3.4s', dur: '8.8s' },
  { left: '82%', bottom: '34%', size: 2, delay: '1.2s', dur: '9.2s' },
];

let cachedCutoutPanelUrl: string | null = null;

/**
 * Strips the outer connected near-black backdrop from the generated gothic iron
 * lock tablet via edge flood-fill so the carved arch pediment and chamfered
 * corners float transparently over the sealed cathedral vault chamber.
 */
function stripOuterBlackBackdrop(img: HTMLImageElement): string | null {
  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (w < 16 || h < 16) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const isOuterBg = (idx: number): boolean => {
      const p = idx * 4;
      return data[p] < 18 && data[p + 1] < 18 && data[p + 2] < 22;
    };

    const enqueue = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      if (!isOuterBg(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      enqueue(x, 0);
      enqueue(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      enqueue(0, y);
      enqueue(w - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      data[idx * 4 + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      enqueue(x - 1, y);
      enqueue(x + 1, y);
      enqueue(x, y - 1);
      enqueue(x, y + 1);
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export const PostEndingGateModal: React.FC<{
  lang: Language;
  initialStep?: 'eye_glitch' | 'choice';
  onStayIllusion: () => void;
  onUnlockedEnter: () => void;
  onEnterWayBack?: () => void;
}> = ({ lang, initialStep = 'eye_glitch', onStayIllusion, onUnlockedEnter, onEnterWayBack }) => {
  const isRtl = lang === 'ar';
  const [step, setStep] = useState<'eye_glitch' | 'choice' | 'keypad' | 'accepted'>(initialStep);
  const [hoveredRealm, setHoveredRealm] = useState<'none' | 'wayback' | 'truth' | 'stay'>('none');
  const [passageBgFailed, setPassageBgFailed] = useState(false);
  const [glitchPhaseIdx, setGlitchPhaseIdx] = useState(0);
  const [canSkipEye, setCanSkipEye] = useState(false);
  const [eyeImgFailed, setEyeImgFailed] = useState(false);
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const [panelSrc, setPanelSrc] = useState<string>(() => cachedCutoutPanelUrl ?? KEYPAD_PANEL_URL);
  const [panelFailed, setPanelFailed] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const sprites = getSpritePack();

  useEffect(() => {
    if (cachedCutoutPanelUrl) {
      setPanelSrc(cachedCutoutPanelUrl);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const cutout = stripOuterBlackBackdrop(img);
      if (cutout) {
        cachedCutoutPanelUrl = cutout;
        setPanelSrc(cutout);
      }
    };
    img.onerror = () => {
      if (!cancelled) setPanelFailed(true);
    };
    img.src = KEYPAD_PANEL_URL;
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        audioCtxRef.current?.close();
      } catch {
        // ignore audio context teardown errors
      }
      audioCtxRef.current = null;
    };
  }, []);

  const playLockTone = (kind: 'key' | 'error' | 'unlock' | 'hover' | 'enter') => {
    try {
      const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
        return;
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === 'key') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(72, now + 0.055);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.065);
      } else if (kind === 'error') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.linearRampToValueAtTime(84, now + 0.22);
        gain.gain.setValueAtTime(0.075, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (kind === 'hover') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.055);
      } else if (kind === 'enter') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.42);
        gain.gain.setValueAtTime(0.085, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
        osc.start(now);
        osc.stop(now + 0.48);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.65);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
        osc.start(now);
        osc.stop(now + 0.72);
      }
    } catch {
      // ignore blocked Web Audio errors
    }
  };

  const playGlitchBurst = () => {
    try {
      const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (ua && !ua.hasBeenActive) return;
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtor();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
        return;
      }
      const now = ctx.currentTime;

      // Deep sub-bass drop beneath the cracked eye
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(34, now + 1.45);
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.11, now + 0.18);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.55);

      // Brief filtered white-noise tear burst synchronized to the flash
      const dur = 0.24;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) {
        ch[i] = (Math.random() * 2 - 1) * (i % 90 < 45 ? 1 : 0.35);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + dur);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.048, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now + 0.55);
    } catch {
      // ignore blocked Web Audio errors
    }
  };

  useEffect(() => {
    if (step !== 'eye_glitch') return;
    playGlitchBurst();
    const skipTimer = window.setTimeout(() => setCanSkipEye(true), 700);
    const t1 = window.setTimeout(() => setGlitchPhaseIdx(1), 780);
    const t2 = window.setTimeout(() => {
      setGlitchPhaseIdx(2);
      playLockTone('error');
    }, 1580);
    const t3 = window.setTimeout(() => {
      setGlitchPhaseIdx(3);
      playLockTone('error');
    }, 2350);
    const finishTimer = window.setTimeout(() => setStep('choice'), 3400);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        if (Date.now() > 0) setStep('choice');
      }
    };
    const keyAttach = window.setTimeout(() => {
      window.addEventListener('keydown', onKey);
    }, 700);

    return () => {
      window.clearTimeout(skipTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(finishTimer);
      window.clearTimeout(keyAttach);
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const submitCode = (candidate: string) => {
    if (validateSecretPassword(candidate)) {
      playLockTone('unlock');
      setErrorMsg(null);
      unlockNoForgivenessChapter();
      setStep('accepted');
      window.setTimeout(() => {
        onUnlockedEnter();
      }, 2400);
    } else {
      playLockTone('error');
      setShake(true);
      setErrorMsg(isRtl ? NF_POST_ENDING_GATE.keypadWrongAr : NF_POST_ENDING_GATE.keypadWrongEn);
      window.setTimeout(() => {
        setShake(false);
        setCode('');
      }, 420);
    }
  };

  const pressDigit = (d: string) => {
    if (step !== 'keypad') return;
    if (code.length >= 8) return;
    playLockTone('key');
    setErrorMsg(null);
    const next = code + d;
    setCode(next);
    if (next.length === 8) {
      window.setTimeout(() => submitCode(next), 140);
    }
  };

  const pressBack = () => {
    if (step !== 'keypad') return;
    playLockTone('key');
    setErrorMsg(null);
    setCode((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    if (step !== 'keypad') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        pressBack();
      } else if (e.key === 'Escape') {
        onStayIllusion();
      } else if (e.key === 'Enter' && code.length === 8) {
        submitCode(code);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const renderVaultBackdrop = (dimOpacity: string, showMotes: boolean) => (
    <>
      {!bgFailed ? (
        <img
          src={KEYPAD_BG_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center game-canvas-pixel"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#241214_0%,#09080b_55%,#030304_100%)]"
        />
      )}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${dimOpacity}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.22)_0%,rgba(4,4,6,0.78)_72%,rgba(2,2,4,0.94)_100%)]"
      />
      {showMotes &&
        AMBIENT_MOTES.map((m, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="title-ember"
            style={{
              left: m.left,
              bottom: m.bottom,
              width: m.size,
              height: m.size,
              animationDelay: m.delay,
              animationDuration: m.dur,
              background: 'radial-gradient(circle, rgba(210, 88, 76, 0.85) 0%, rgba(140, 32, 32, 0) 74%)',
            }}
          />
        ))}
    </>
  );

  if (step === 'eye_glitch') {
    const flashQuotes = isRtl
      ? ['', '١٠:١٥', 'لقد دفنتَ الحقيقة', 'لا غفران']
      : ['', '10:15', 'YOU BURIED IT', 'NO FORGIVENESS'];
    const activeQuote = flashQuotes[glitchPhaseIdx] ?? '';
    const eyeFrame = Math.min(3, Math.max(0, glitchPhaseIdx));
    const col = eyeFrame % 2;
    const row = Math.floor(eyeFrame / 2);
    // Offset slightly inward to hide thin divider seams on the 2x2 sheet
    const imgLeft = col === 0 ? '-4%' : '-104%';
    const imgTop = row === 0 ? '-4%' : '-104%';

    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="nf-eye-glitch-sequence"
        onClick={() => {
          if (canSkipEye) setStep('choice');
        }}
        className={`fixed inset-0 z-[95] bg-[#000000] flex items-center justify-center overflow-hidden select-none ${
          canSkipEye ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        {/* 4-Frame Terrifying Demonic Eye Pixel-Art Sequence */}
        <div
          className={`pointer-events-none absolute inset-0 overflow-hidden nf-eye-sequence ${
            eyeFrame >= 2 ? 'nf-demonic-tremble' : ''
          }`}
        >
          {!eyeImgFailed ? (
            <img
              src={DEMONIC_EYE_SHEET_URL}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setEyeImgFailed(true)}
              className="absolute max-w-none w-[208%] h-[208%] object-cover game-canvas-pixel transition-none"
              style={{
                left: imgLeft,
                top: imgTop,
              }}
            />
          ) : (
            <img
              src={ENDING_EYE_GLITCH_BG}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover object-center game-canvas-pixel"
              style={{ filter: 'contrast(1.45) saturate(1.8) hue-rotate(-32deg) brightness(0.7)' }}
            />
          )}
        </div>

        {/* Creeping blood-crimson edge vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: 0.48 + eyeFrame * 0.16,
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 28%, rgba(88,6,14,0.42) 68%, rgba(0,0,0,0.96) 100%)',
          }}
        />

        {/* Horizontal scanline & violent crimson CRT tear bars */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.34)_0px,rgba(0,0,0,0.34)_2px,transparent_2px,transparent_5px)]"
        />
        <div
          aria-hidden="true"
          className="nf-scan-tear pointer-events-none absolute left-0 right-0 top-[24%] h-3 bg-[#c81824]/38 mix-blend-screen"
        />
        <div
          aria-hidden="true"
          className="nf-scan-tear pointer-events-none absolute left-0 right-0 top-[52%] h-2.5 bg-[#ff2a38]/32 mix-blend-screen"
          style={{ animationDelay: '160ms' }}
        />
        <div
          aria-hidden="true"
          className="nf-scan-tear pointer-events-none absolute left-0 right-0 top-[74%] h-4 bg-[#6e0c14]/45 mix-blend-screen"
          style={{ animationDelay: '310ms' }}
        />

        {/* Threatening blood-whisper typography with chromatic glitch */}
        {activeQuote && (
          <div className="relative z-10 px-6 text-center pointer-events-none">
            <p className="nf-rgb-echo nf-blood-glitch font-display-auto text-3xl sm:text-6xl font-bold tracking-[0.22em] text-[#ffd6d6] drop-shadow-[0_0_28px_rgba(210,18,28,0.95)]">
              {activeQuote}
            </p>
          </div>
        )}

        {/* Pure pitch-black crimson fracture blackout (ZERO white flash!) */}
        <div
          aria-hidden="true"
          className="nf-gate-flash pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(56,4,10,0.55)_0%,#050102_58%,#000000_100%)]"
        />

        {canSkipEye && (
          <span className="absolute bottom-6 inset-x-0 z-20 text-center text-[11px] tracking-[0.22em] text-[#c88a8e]/70 pointer-events-none">
            {isRtl ? 'اضغط للمتابعة' : 'CLICK TO CONTINUE'}
          </span>
        )}
      </div>
    );
  }

  if (step === 'accepted') {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="nf-gate-accepted"
        className="fixed inset-0 z-[90] bg-[#040405] flex flex-col items-center justify-center p-6 text-center overflow-hidden"
      >
        {renderVaultBackdrop('bg-[#030304]/88', false)}
        <div className="relative z-10 flex flex-col items-center animate-subtle-in">
          <VolumeX className="w-6 h-6 text-[#b24b4b]/80 mb-6" aria-hidden="true" />
          <p className="font-display-auto text-xl sm:text-3xl tracking-[0.06em] text-[#ebe5d9] font-light drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            {isRtl ? NF_POST_ENDING_GATE.keypadAcceptedAr : NF_POST_ENDING_GATE.keypadAcceptedEn}
          </p>
        </div>
      </div>
    );
  }

  if (step === 'keypad') {
    const gemGlowOpacity = errorMsg ? 0.72 : Math.min(0.65, 0.16 + code.length * 0.06);

    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        data-testid="nf-keypad-modal"
        className="fixed inset-0 z-[90] bg-[#050507] flex flex-col items-center justify-center p-4 sm:p-6 select-none overflow-hidden"
      >
        {renderVaultBackdrop('bg-[#070609]/42', true)}

        {/* Wrought-Iron Gothic Lock Tablet */}
        <div
          className={`relative z-10 w-[min(92vw,420px)] aspect-[3/4] max-h-[90vh] flex items-center justify-center ${
            shake ? 'nf-keypad-shake' : 'animate-subtle-in'
          }`}
        >
          {/* Tablet image frame with zero-broken-image fallback */}
          {!panelFailed ? (
            <img
              src={panelSrc}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setPanelFailed(true)}
              className="pointer-events-none absolute inset-0 w-full h-full object-contain drop-shadow-[0_24px_48px_rgba(0,0,0,0.92)] game-canvas-pixel"
            />
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6%] bg-[#1d1f24] border-2 border-[#5a5e66] shadow-[0_24px_48px_rgba(0,0,0,0.9)]"
            />
          )}

          {/* Subtle dynamic crimson glow on the carved top pediment gem */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-[6.8%] w-16 h-16 rounded-full transition-opacity duration-200"
            style={{
              opacity: gemGlowOpacity,
              background: errorMsg
                ? 'radial-gradient(circle, rgba(220,58,58,0.85) 0%, rgba(155,28,28,0) 70%)'
                : 'radial-gradient(circle, rgba(196,68,68,0.75) 0%, rgba(120,28,28,0) 70%)',
            }}
          />

          {/* Recessed inner slate control bay aligned precisely inside the frame border */}
          <div className="relative z-10 w-[63%] h-[69%] mt-[8%] flex flex-col justify-between py-2.5 sm:py-3.5">
            {/* Engraved header + subtle discovered cipher bezel + 8 rune-like digit slots */}
            <div className="text-center">
              <h2 className="font-display-auto text-[11px] sm:text-[13px] font-semibold tracking-[0.2em] text-[#e2dacb] mb-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                {isRtl ? NF_POST_ENDING_GATE.keypadTitleAr : NF_POST_ENDING_GATE.keypadTitleEn}
              </h2>

              {(() => {
                const discoveredIds = new Set(loadNfSave().discoveredDigits);
                if (discoveredIds.size === 0) return null;
                return (
                  <div
                    dir="ltr"
                    data-testid="nf-discovered-bezel"
                    className="flex items-center justify-center gap-1 mb-2.5 px-1.5 py-1 bg-[#0b0d10]/75 border border-[#8e6d5d]/35"
                  >
                    {SECRET_DIGITS.map((d) => {
                      const found = discoveredIds.has(d.id);
                      return (
                        <div key={d.id} className="flex flex-col items-center w-[20px] sm:w-[22px]">
                          <span className="font-mono text-[7px] text-[#b49c96] leading-none">
                            {d.orderNumeral}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-bold leading-tight ${
                              found ? 'text-[#f6d99a]' : 'text-[#525660]'
                            }`}
                          >
                            {found ? d.digit : '·'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <div
                dir="ltr"
                className="flex items-center justify-center gap-1 font-mono tabular-nums"
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <React.Fragment key={i}>
                    {i === 4 && (
                      <span
                        aria-hidden="true"
                        className="w-px h-5 bg-[#8a7f7a]/55 mx-0.5 shrink-0"
                      />
                    )}
                    <span
                      data-testid={`nf-digit-slot-${i}`}
                      className={`w-[22px] h-[34px] sm:w-[26px] sm:h-[38px] flex items-center justify-center border text-sm sm:text-base transition-colors duration-150 ${
                        code[i]
                          ? 'border-[#c45652] text-[#f7f2e8] bg-[#1a1012] shadow-[inset_0_2px_6px_rgba(0,0,0,0.75),0_0_8px_rgba(182,62,62,0.28)]'
                          : errorMsg
                          ? 'border-[#a84444]/80 text-[#9c5454] bg-[#130d0e] shadow-[inset_0_2px_6px_rgba(0,0,0,0.75)]'
                          : 'border-[#5a606a]/90 text-[#868c97] bg-[#111418] shadow-[inset_0_2px_6px_rgba(0,0,0,0.82)]'
                      }`}
                    >
                      {code[i] ?? '·'}
                    </span>
                  </React.Fragment>
                ))}
              </div>

              <div className="min-h-[22px] flex items-center justify-center mt-2.5">
                {errorMsg ? (
                  <p
                    role="alert"
                    data-testid="nf-keypad-error"
                    className="nf-rgb-echo text-[11px] sm:text-xs text-[#f08484] tracking-wide font-medium drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                  >
                    {errorMsg}
                  </p>
                ) : (
                  <span
                    dir="ltr"
                    className="font-mono tabular-nums text-[11px] tracking-[0.16em] text-[#b4bac4]/85"
                  >
                    {code.length} / 8
                  </span>
                )}
              </div>
            </div>

            {/* Tactile Engraved Iron Keypad Grid */}
            <div dir="ltr" className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => pressDigit(d)}
                  className="h-12 sm:h-[52px] border border-[#525861] bg-gradient-to-b from-[#252a32] to-[#14171c] hover:from-[#312326] hover:to-[#1a1113] hover:border-[#b04d4d] active:translate-y-[1px] active:shadow-inner text-[#f0eae0] font-mono tabular-nums text-lg font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.11),0_3px_6px_rgba(0,0,0,0.58)] focus-visible:outline-2 focus-visible:outline-[#c9b99b] focus-visible:outline-offset-1 transition-all duration-150 cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                aria-label={isRtl ? 'رجوع' : 'Back'}
                onClick={onStayIllusion}
                className="h-12 sm:h-[52px] border border-[#474c54] bg-gradient-to-b from-[#1e2127] to-[#111317] hover:border-[#85807a] hover:text-[#f0ebe2] active:translate-y-[1px] text-[#cec8be] text-xs font-medium tracking-[0.1em] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_6px_rgba(0,0,0,0.52)] focus-visible:outline-2 focus-visible:outline-[#c9b99b] focus-visible:outline-offset-1 transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                {isRtl ? 'رجوع' : 'ESC'}
              </button>
              <button
                type="button"
                onClick={() => pressDigit('0')}
                className="h-12 sm:h-[52px] border border-[#525861] bg-gradient-to-b from-[#252a32] to-[#14171c] hover:from-[#312326] hover:to-[#1a1113] hover:border-[#b04d4d] active:translate-y-[1px] active:shadow-inner text-[#f0eae0] font-mono tabular-nums text-lg font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.11),0_3px_6px_rgba(0,0,0,0.58)] focus-visible:outline-2 focus-visible:outline-[#c9b99b] focus-visible:outline-offset-1 transition-all duration-150 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                aria-label={isRtl ? 'حذف' : 'Backspace'}
                onClick={pressBack}
                className="h-12 sm:h-[52px] border border-[#474c54] bg-gradient-to-b from-[#1e2127] to-[#111317] hover:border-[#b04d4d] hover:text-[#f5e7e1] active:translate-y-[1px] text-[#cec2bd] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_6px_rgba(0,0,0,0.52)] focus-visible:outline-2 focus-visible:outline-[#c9b99b] focus-visible:outline-offset-1 transition-all duration-150 cursor-pointer"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Split-World Passage Selection Screen: Part I Dawn vs Part II Abyss
  const fissureShift =
    hoveredRealm === 'wayback' ? 'translateX(6%)' : hoveredRealm === 'truth' ? 'translateX(-6%)' : 'translateX(0%)';
  const leftDim = hoveredRealm === 'truth' ? 'opacity-72' : hoveredRealm === 'wayback' ? 'opacity-20' : 'opacity-42';
  const rightDim = hoveredRealm === 'wayback' ? 'opacity-72' : hoveredRealm === 'truth' ? 'opacity-18' : 'opacity-42';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="nf-post-ending-choice"
      className="fixed inset-0 z-[90] bg-[#040306] flex flex-col items-center justify-center p-4 sm:p-8 text-center select-none overflow-hidden"
    >
      {/* Full-bleed split-world passage backdrop */}
      {!passageBgFailed ? (
        <img
          src={NF_TRANSITION_PASSAGE_BG_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setPassageBgFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center game-canvas-pixel transition-transform duration-700 ease-out"
          style={{
            transform:
              hoveredRealm === 'wayback'
                ? 'scale(1.04) translateX(1.2%)'
                : hoveredRealm === 'truth'
                ? 'scale(1.04) translateX(-1.2%)'
                : 'scale(1.01)',
          }}
        />
      ) : (
        renderVaultBackdrop('bg-[#050407]/72', true)
      )}

      {/* Atmospheric side weighting overlays */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#0a0705] via-[#120c08]/80 to-transparent transition-opacity duration-500 ${leftDim}`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[#090204] via-[#1a0509]/82 to-transparent transition-opacity duration-500 ${rightDim}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.12)_0%,rgba(4,3,6,0.78)_76%,rgba(2,1,4,0.96)_100%)]"
      />

      {/* Animated center dimensional energy fissure */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 transition-transform duration-500 nf-fissure-pulse"
        style={{
          transform: `translateX(-50%) ${fissureShift}`,
          background:
            'linear-gradient(180deg, transparent 0%, rgba(214,185,124,0.55) 28%, rgba(255,96,96,0.92) 52%, rgba(168,26,38,0.68) 76%, transparent 100%)',
          boxShadow: '0 0 28px rgba(196,48,54,0.72), 0 0 64px rgba(214,185,124,0.28)',
        }}
      />

      {/* Drifting embers across both realms */}
      {AMBIENT_MOTES.map((m, idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className="title-ember"
          style={{
            left: m.left,
            bottom: m.bottom,
            width: m.size,
            height: m.size,
            animationDelay: m.delay,
            animationDuration: m.dur,
            background:
              idx % 2 === 0
                ? 'radial-gradient(circle, rgba(226,192,126,0.88) 0%, rgba(168,118,46,0) 74%)'
                : 'radial-gradient(circle, rgba(224,72,72,0.88) 0%, rgba(132,20,24,0) 74%)',
          }}
        />
      ))}

      <div className="relative z-10 w-full max-w-5xl flex flex-col items-center animate-subtle-in">
        {/* Compact character portrait crest */}
        <div className="flex items-center justify-center gap-4 sm:gap-7 mb-5">
          {sprites.motherPortraitUrl && (
            <img
              src={sprites.motherPortraitUrl}
              alt=""
              className="w-12 h-12 sm:w-14 sm:h-14 object-contain grayscale contrast-125 border border-[#c9b99b]/40 bg-[#120e0b]/85 p-1 shadow-[0_8px_18px_rgba(0,0,0,0.72)]"
            />
          )}
          {sprites.heroPortraitUrl && (
            <img
              src={sprites.heroPortraitUrl}
              alt=""
              className="w-16 h-16 sm:w-20 sm:h-20 object-contain border-2 border-[#a83a3a]/85 bg-[#160b0e]/92 p-1 shadow-[0_12px_28px_rgba(0,0,0,0.88),0_0_20px_rgba(168,58,58,0.28)]"
            />
          )}
          {sprites.lovePortraitUrl && (
            <img
              src={sprites.lovePortraitUrl}
              alt=""
              className="w-12 h-12 sm:w-14 sm:h-14 object-contain grayscale contrast-125 border border-[#9e3c42]/45 bg-[#11080a]/85 p-1 shadow-[0_8px_18px_rgba(0,0,0,0.72)]"
            />
          )}
        </div>

        <h2
          className="font-display-auto text-lg sm:text-2xl font-medium tracking-[0.12em] text-[#f4ecde] mb-2"
          style={{ textShadow: '0 2px 14px rgba(0,0,0,0.98), 0 0 6px rgba(0,0,0,0.95)' }}
        >
          {isRtl ? 'مفترق العوالم' : 'THRESHOLD OF REALMS'}
        </h2>
        <p
          className="max-w-xl px-3 py-1 text-sm sm:text-base text-[#ebe3d4] leading-relaxed mb-7 font-light bg-[#070508]/55 rounded-sm backdrop-blur-[2px]"
          style={{ textShadow: '0 2px 12px rgba(0,0,0,0.98)' }}
        >
          {isRtl ? NF_POST_ENDING_GATE.promptAr : NF_POST_ENDING_GATE.promptEn}
        </p>

        {/* Two distinct world cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 w-full max-w-3xl mb-6">
          {onEnterWayBack && (
            <button
              type="button"
              data-testid="nf-enter-wayback-btn"
              onMouseEnter={() => {
                setHoveredRealm('wayback');
                playLockTone('hover');
              }}
              onMouseLeave={() => setHoveredRealm('none')}
              onFocus={() => setHoveredRealm('wayback')}
              onClick={() => {
                playLockTone('enter');
                onEnterWayBack();
              }}
              className={`group relative overflow-hidden p-5 sm:p-6 text-start transition-all duration-300 cursor-pointer border backdrop-blur-sm active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-[#e2c27f] focus-visible:outline-offset-2 ${
                hoveredRealm === 'wayback'
                  ? 'border-[#e4c47d] bg-[#21190f]/86 shadow-[0_0_32px_rgba(214,185,124,0.28),inset_0_1px_0_rgba(255,240,196,0.22)] -translate-y-0.5'
                  : 'border-[#c9a968]/45 bg-[#14100b]/74 shadow-[0_12px_28px_rgba(0,0,0,0.68)]'
              }`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none block h-[2px] w-12 mb-3 bg-gradient-to-r from-[#e2c27f] to-transparent transition-all duration-300 group-hover:w-20"
              />
              <span className="block font-display-auto text-base sm:text-lg font-semibold text-[#fff1cc] tracking-[0.06em] mb-1.5">
                {isRtl ? 'الفصل الثاني · طريق العودة' : 'Part II · The Way Back'}
              </span>
              <span className="block text-xs sm:text-sm text-[#d9ccb2]/88 leading-relaxed">
                {isRtl
                  ? 'اعبر الفجر الرمادي وأتمم رحلة الذكريات نحو القاعة الصامتة.'
                  : 'Step into the fading ash dawn and walk the echoes back toward the quiet hall.'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="nf-wake-truth-btn"
            onMouseEnter={() => {
              setHoveredRealm('truth');
              playLockTone('hover');
            }}
            onMouseLeave={() => setHoveredRealm('none')}
            onFocus={() => setHoveredRealm('truth')}
            onClick={() => {
              playLockTone('enter');
              setStep('keypad');
            }}
            className={`group relative overflow-hidden p-5 sm:p-6 text-start transition-all duration-300 cursor-pointer border backdrop-blur-sm active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-[#d44e4e] focus-visible:outline-offset-2 ${
              hoveredRealm === 'truth'
                ? 'border-[#cf4545] bg-[#240b0e]/88 shadow-[0_0_36px_rgba(186,44,44,0.38),inset_0_1px_0_rgba(255,150,150,0.18)] -translate-y-0.5'
                : 'border-[#9e3539]/55 bg-[#16080a]/78 shadow-[0_12px_28px_rgba(0,0,0,0.72)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none block h-[2px] w-12 mb-3 bg-gradient-to-r from-[#cf4545] to-transparent transition-all duration-300 group-hover:w-20"
            />
            <span className="block font-display-auto text-base sm:text-lg font-semibold text-[#f8d8d4] tracking-[0.06em] mb-1.5">
              {isRtl ? NF_POST_ENDING_GATE.wakeTruthAr : NF_POST_ENDING_GATE.wakeTruthEn}
            </span>
            <span className="block text-xs sm:text-sm text-[#d6b6b4]/86 leading-relaxed">
              {isRtl
                ? 'اكسر الختم الثُماني وانزل إلى الهاوية القرمزية حيث لا غفران.'
                : 'Break the eight-digit seal and descend into the crimson abyss where nothing is forgiven.'}
            </span>
          </button>
        </div>

        {/* Quiet third path: stay inside the illusion */}
        <button
          type="button"
          onMouseEnter={() => {
            setHoveredRealm('stay');
            playLockTone('hover');
          }}
          onMouseLeave={() => setHoveredRealm('none')}
          onClick={() => {
            playLockTone('key');
            onStayIllusion();
          }}
          className="soul-btn px-7 py-2.5 text-xs sm:text-sm tracking-[0.1em] border-[#dad4c8]/30 bg-[#0b0a0d]/72 text-[#d4cec4] hover:border-[#c9b99b]/65 hover:text-[#f5efe4] cursor-pointer whitespace-nowrap"
        >
          {isRtl ? NF_POST_ENDING_GATE.stayIllusionAr : NF_POST_ENDING_GATE.stayIllusionEn}
        </button>
      </div>
    </div>
  );
};
