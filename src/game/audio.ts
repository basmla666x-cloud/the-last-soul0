import type { GameSettings, WeaponId } from './types';
import {
  SOUNDTRACK_SCORES,
  noteToFreq,
  type DrumHit,
  type InstrumentKind,
  type MusicThemeId,
  type ThemeScore,
} from './soundtrack';

export type { MusicThemeId };

export type AmbientKind = 'none' | 'rain' | 'heavyRain' | 'wind' | 'swamp' | 'fire' | 'void';

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicCompressor: DynamicsCompressorNode | null = null;
  private musicReverbNode: ConvolverNode | null = null;
  private musicReverbWet: GainNode | null = null;
  private musicWarmthFilter: BiquadFilterNode | null = null;
  private activeThemeBus: GainNode | null = null;

  private sfxGain: GainNode | null = null;
  private sfxCompressor: DynamicsCompressorNode | null = null;
  private ambientGain: GainNode | null = null;
  private dialogueGain: GainNode | null = null;
  private musicDuckFactor = 1;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private currentAmbient: AmbientKind = 'none';

  private currentTheme: MusicThemeId = 'silence';
  private musicSchedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private activeScore: ThemeScore | null = null;
  private activeBusAtInit: GainNode | null = null;

  private settings: GameSettings;
  private unlocked = false;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.dialogueGain = this.ctx.createGain();

      // Studio-clean soft glue compressor for layered retro-orchestral music
      this.musicCompressor = this.ctx.createDynamicsCompressor();
      this.musicCompressor.threshold.value = -16;
      this.musicCompressor.knee.value = 18;
      this.musicCompressor.ratio.value = 3.2;
      this.musicCompressor.attack.value = 0.012;
      this.musicCompressor.release.value = 0.18;

      this.musicWarmthFilter = this.ctx.createBiquadFilter();
      this.musicWarmthFilter.type = 'lowpass';
      this.musicWarmthFilter.frequency.value = 3400;
      this.musicWarmthFilter.Q.value = 0.55;

      // Tight protective limiter/compressor on SFX bus so multi-hit combat never clips or muddies
      this.sfxCompressor = this.ctx.createDynamicsCompressor();
      this.sfxCompressor.threshold.value = -14;
      this.sfxCompressor.knee.value = 10;
      this.sfxCompressor.ratio.value = 4.5;
      this.sfxCompressor.attack.value = 0.004;
      this.sfxCompressor.release.value = 0.12;

      this.musicWarmthFilter.connect(this.musicCompressor);
      this.musicCompressor.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.sfxCompressor);
      this.sfxCompressor.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.dialogueGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Generate reusable 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Generate damped stone-hall stereo convolution reverb impulse response (SFX)
      const irLen = Math.floor(sr * 1.15);
      const ir = this.ctx.createBuffer(2, irLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const buf = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          const decay = Math.pow(1 - t, 3.2);
          const early = i < sr * 0.04 ? 0.55 : 1;
          buf[i] = (Math.random() * 2 - 1) * decay * early;
        }
      }
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = ir;
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.24;
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.sfxGain);

      // Generate lush warm cathedral reverb impulse response (Music!)
      const mIrLen = Math.floor(sr * 2.35);
      const mIr = this.ctx.createBuffer(2, mIrLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const buf = mIr.getChannelData(ch);
        let lpState = 0;
        for (let i = 0; i < mIrLen; i++) {
          const t = i / mIrLen;
          const env = Math.pow(1 - t, 2.5) * Math.min(1, i / (sr * 0.025));
          const white = Math.random() * 2 - 1;
          // Gentle one-pole high-frequency air damping so reverb sounds velvety, never hissy
          lpState = lpState * 0.72 + white * 0.28;
          buf[i] = lpState * env * 0.85;
        }
      }
      this.musicReverbNode = this.ctx.createConvolver();
      this.musicReverbNode.buffer = mIr;
      this.musicReverbWet = this.ctx.createGain();
      this.musicReverbWet.gain.value = 0.45;
      this.musicReverbNode.connect(this.musicReverbWet);
      this.musicReverbWet.connect(this.musicCompressor);

      this.unlocked = true;
      this.applySettings(this.settings);
      if (this.currentTheme !== 'silence') {
        this.startMusicLoop(this.currentTheme);
      }
      if (this.currentAmbient !== 'none') {
        this.startAmbientLoop(this.currentAmbient);
      }
    } catch {
      // Headless or blocked audio
    }
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambientGain || !this.dialogueGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume * this.musicDuckFactor, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
    this.ambientGain.gain.setTargetAtTime(settings.ambientVolume, now, 0.08);
    this.dialogueGain.gain.setTargetAtTime(settings.dialogueVolume, now, 0.03);
  }

  public setTheme(theme: MusicThemeId): void {
    if (this.currentTheme === theme) return;
    this.currentTheme = theme;
    this.currentStep = 0;
    if (!this.ctx || !this.unlocked) return;
    this.startMusicLoop(theme);
  }

  private startMusicLoop(theme: MusicThemeId): void {
    if (this.musicSchedulerTimer !== null) {
      window.clearInterval(this.musicSchedulerTimer);
      this.musicSchedulerTimer = null;
    }
    if (!this.ctx || !this.musicWarmthFilter || !this.musicReverbNode || !this.musicReverbWet) return;

    const now = this.ctx.currentTime;

    // Smooth crossfade out of previous theme bus so transitions feel cinematic
    if (this.activeThemeBus) {
      const oldBus = this.activeThemeBus;
      try {
        oldBus.gain.cancelScheduledValues(now);
        oldBus.gain.setValueAtTime(oldBus.gain.value, now);
        oldBus.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      } catch {
        // Ignore
      }
      window.setTimeout(() => {
        try {
          oldBus.disconnect();
        } catch {
          // Ignore
        }
      }, 850);
      this.activeThemeBus = null;
    }

    const score = SOUNDTRACK_SCORES[theme];
    if (!score || theme === 'silence' || score.steps <= 0) {
      this.activeScore = null;
      return;
    }

    // Create fresh bus for the new theme fading smoothly in
    const themeBus = this.ctx.createGain();
    themeBus.gain.setValueAtTime(0.0001, now);
    themeBus.gain.linearRampToValueAtTime(1.0, now + 0.35);
    themeBus.connect(this.musicWarmthFilter);
    themeBus.connect(this.musicReverbNode);

    this.musicWarmthFilter.frequency.setTargetAtTime(score.warmthHz, now, 0.25);
    this.musicReverbWet.gain.setTargetAtTime(score.reverbWet, now, 0.25);

    this.activeThemeBus = themeBus;
    this.activeBusAtInit = themeBus;
    this.activeScore = score;
    this.currentStep = 0;
    this.nextStepTime = now + 0.04;

    // Sample-accurate Web Audio lookahead scheduler
    const lookaheadSec = 0.14;
    const schedulerTick = () => {
      if (!this.ctx || !this.activeScore || !this.activeThemeBus || this.ctx.state !== 'running') return;
      const sc = this.activeScore;
      const bus = this.activeThemeBus;
      if (bus !== this.activeBusAtInit) return;

      const stepDur = 60 / (sc.bpm * sc.stepsPerBeat);
      while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
        const swingAmt = sc.swing ?? 0;
        const swingOffset = this.currentStep % 2 === 1 ? stepDur * swingAmt : 0;
        this.scheduleScoreStep(sc, bus, this.currentStep, this.nextStepTime + swingOffset, stepDur);
        this.nextStepTime += stepDur;
        this.currentStep = (this.currentStep + 1) % sc.steps;
      }
    };

    schedulerTick();
    this.musicSchedulerTimer = window.setInterval(schedulerTick, 30);
  }

  private scheduleScoreStep(
    score: ThemeScore,
    bus: GainNode,
    step: number,
    time: number,
    stepDur: number
  ): void {
    // 1. Trigger warm chord pad / organ / choir when a chord slot begins
    for (const ch of score.chords) {
      if (ch.step === step) {
        const dur = ch.len * stepDur;
        for (const n of ch.notes) {
          const freq = noteToFreq(n);
          if (freq !== null) {
            this.playMusicVoice(bus, score.chordInstrument, freq, time, dur, score.chordGain / Math.sqrt(ch.notes.length), true);
          }
        }
      }
    }

    // 2. Trigger each melodic / counter-melody / arpeggio / bass track with tie duration lookahead
    for (const track of score.tracks) {
      const tok = track.steps[step];
      if (!tok || tok === '-' || tok === '_' || tok === '.') continue;
      const freq = noteToFreq(tok);
      if (freq === null) continue;

      let tieLen = 1;
      for (let k = 1; k < score.steps; k++) {
        const nextTok = track.steps[(step + k) % score.steps];
        if (nextTok === '_') tieLen++;
        else break;
      }
      const mult = track.sustainMult ?? 1;
      const dur = tieLen * stepDur * mult;
      const cents = track.detuneCents ?? 0;
      const detunedFreq = cents !== 0 ? freq * Math.pow(2, cents / 1200) : freq;
      this.playMusicVoice(bus, track.instrument, detunedFreq, time, dur, track.gain, false);
    }

    // 3. Trigger rhythmic drum pattern
    if (score.drums && step < score.drums.length) {
      const hit = score.drums[step] as DrumHit;
      if (hit && hit !== '.') {
        this.playMusicDrum(bus, hit, time, score.drumGain ?? 0.11);
      }
    }
  }

  private playMusicVoice(
    dest: AudioNode,
    instrument: InstrumentKind,
    freq: number,
    t: number,
    dur: number,
    gainPeak: number,
    isChord: boolean
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (instrument === 'musicBox') {
      // Crystalline FM/additive celesta chime — haunting nostalgic game music-box sparkle
      const body = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const sparkle = ctx.createOscillator();
      const g = ctx.createGain();
      const og = ctx.createGain();
      const sg = ctx.createGain();

      body.type = 'sine';
      body.frequency.setValueAtTime(freq, t);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.0, t);
      sparkle.type = 'triangle';
      sparkle.frequency.setValueAtTime(freq * 3.005, t);

      const tail = Math.max(dur * 1.45, 0.95);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      og.gain.setValueAtTime(gainPeak * 0.24, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + tail * 0.45);

      sg.gain.setValueAtTime(gainPeak * 0.09, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

      body.connect(g);
      overtone.connect(og);
      og.connect(dest);
      sparkle.connect(sg);
      sg.connect(dest);
      g.connect(dest);

      body.start(t);
      overtone.start(t);
      sparkle.start(t);
      body.stop(t + tail + 0.05);
      overtone.stop(t + tail * 0.5 + 0.05);
      sparkle.stop(t + 0.26);
      return;
    }

    if (instrument === 'piano') {
      // Warm detuned upright felt piano
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'triangle';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, t);
      o1.detune.setValueAtTime(-3.5, t);
      o2.frequency.setValueAtTime(freq * 1.0018, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(2800, freq * 5.2), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.25), t + Math.max(0.65, dur * 1.4));

      const tail = Math.max(dur * 1.35, 0.72);
      const peak = isChord ? gainPeak * 0.85 : gainPeak;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.014);
      g.gain.exponentialRampToValueAtTime(peak * 0.42, t + Math.min(0.28, tail * 0.4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      o1.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      o1.start(t);
      o2.start(t);
      o1.stop(t + tail + 0.05);
      o2.stop(t + tail + 0.05);
      return;
    }

    if (instrument === 'lead') {
      // Expressive 16-bit SNES-style singing flute/violin with delayed soft vibrato
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, t);
      o1.detune.setValueAtTime(-4, t);
      o2.frequency.setValueAtTime(freq, t);
      o2.detune.setValueAtTime(4, t);

      // Gentle expressive vibrato blooms after initial attack
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(5.6, t);
      lfoGain.gain.setValueAtTime(0.0, t);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.0085, t + Math.min(0.32, dur * 0.6));
      lfo.connect(lfoGain);
      lfoGain.connect(o1.frequency);
      lfoGain.connect(o2.frequency);

      lp.type = 'lowpass';
      lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(Math.min(2600, freq * 3.8), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.1), t + Math.max(0.25, dur));

      const tail = Math.max(dur * 1.12, 0.22);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + 0.032);
      g.gain.setValueAtTime(gainPeak * 0.86, t + Math.max(0.05, tail * 0.72));
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail + 0.08);

      o1.connect(lp);
      o2.connect(lp);
      lp.connect(g);
      g.connect(dest);
      o1.start(t);
      o2.start(t);
      lfo.start(t);
      const stopAt = t + tail + 0.12;
      o1.stop(stopAt);
      o2.stop(stopAt);
      lfo.stop(stopAt);
      return;
    }

    if (instrument === 'harp') {
      // Shimmering retro Castlevania / Chrono Trigger plucked harp arpeggio
      const o1 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(Math.min(3400, freq * 4.5), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), t + 0.38);

      const tail = Math.max(dur * 1.2, 0.42);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      o1.connect(lp);
      lp.connect(g);
      g.connect(dest);
      o1.start(t);
      o1.stop(t + tail + 0.04);
      return;
    }

    if (instrument === 'organ') {
      // Gothic cathedral pipe organ (16' + 8' + 4' harmonic blend)
      const oSub = ctx.createOscillator();
      const oMid = ctx.createOscillator();
      const oHigh = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      const subG = ctx.createGain();
      const hiG = ctx.createGain();

      oSub.type = 'triangle';
      oMid.type = 'sawtooth';
      oHigh.type = 'square';
      oSub.frequency.setValueAtTime(freq * 0.5, t);
      oMid.frequency.setValueAtTime(freq, t);
      oHigh.frequency.setValueAtTime(freq * 2.0, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isChord ? 1350 : 1950, t);
      lp.Q.value = 0.8;

      subG.gain.value = 0.55;
      hiG.gain.value = isChord ? 0.14 : 0.18;

      const tail = Math.max(dur * 1.05, 0.25);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + (isChord ? 0.09 : 0.025));
      g.gain.setValueAtTime(gainPeak * 0.9, t + Math.max(0.09, tail * 0.82));
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail + 0.18);

      oSub.connect(subG);
      subG.connect(lp);
      oMid.connect(lp);
      oHigh.connect(hiG);
      hiG.connect(lp);
      lp.connect(g);
      g.connect(dest);

      oSub.start(t);
      oMid.start(t);
      oHigh.start(t);
      const stopAt = t + tail + 0.22;
      oSub.stop(stopAt);
      oMid.stop(stopAt);
      oHigh.stop(stopAt);
      return;
    }

    if (instrument === 'strings' || instrument === 'choir') {
      // Lush detuned bowed string / ethereal formant choir chord voice
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const bp = ctx.createBiquadFilter();
      const g = ctx.createGain();

      o1.type = instrument === 'choir' ? 'sawtooth' : 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(freq, t);
      o1.detune.setValueAtTime(-7, t);
      o2.frequency.setValueAtTime(freq, t);
      o2.detune.setValueAtTime(7, t);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(instrument === 'choir' ? 1150 : 920, t);
      lp.Q.value = instrument === 'choir' ? 2.2 : 0.9;

      bp.type = 'peaking';
      bp.frequency.setValueAtTime(instrument === 'choir' ? 760 : 520, t);
      bp.Q.value = 1.6;
      bp.gain.value = instrument === 'choir' ? 5.5 : 2.0;

      const attack = Math.min(0.45, dur * 0.28);
      const tail = Math.max(dur + 0.35, 0.8);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gainPeak, t + attack);
      g.gain.setValueAtTime(gainPeak * 0.82, t + Math.max(attack, dur * 0.88));
      g.gain.exponentialRampToValueAtTime(0.0001, t + tail);

      o1.connect(lp);
      o2.connect(lp);
      lp.connect(bp);
      bp.connect(g);
      g.connect(dest);
      o1.start(t);
      o2.start(t);
      o1.stop(t + tail + 0.06);
      o2.stop(t + tail + 0.06);
      return;
    }

    // Bass: warm rounded sub sine + punchy harmonic triangle
    const sub = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    sub.type = 'sine';
    harm.type = 'triangle';
    sub.frequency.setValueAtTime(freq, t);
    harm.frequency.setValueAtTime(freq * 2, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, t);

    const hGain = ctx.createGain();
    hGain.gain.value = 0.24;

    const tail = Math.max(dur * 0.96, 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + 0.015);
    g.gain.setValueAtTime(gainPeak * 0.78, t + Math.max(0.02, tail * 0.65));
    g.gain.exponentialRampToValueAtTime(0.0001, t + tail + 0.05);

    sub.connect(g);
    harm.connect(hGain);
    hGain.connect(lp);
    lp.connect(g);
    g.connect(dest);
    sub.start(t);
    harm.start(t);
    sub.stop(t + tail + 0.08);
    harm.stop(t + tail + 0.08);
  }

  private playMusicDrum(dest: AudioNode, hit: DrumHit, t: number, gainPeak: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (hit === 'K') {
      // Punchy rounded kick drum
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.13);
      g.gain.setValueAtTime(gainPeak * 1.15, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.19);
    } else if (hit === 'T') {
      // Deep resonant orchestral timpani drum
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(88, t);
      osc.frequency.exponentialRampToValueAtTime(55, t + 0.36);
      g.gain.setValueAtTime(gainPeak * 1.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.46);
    } else if (hit === 'S' && this.noiseBuffer) {
      // Crisp snare snap + warm body tone
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t);
      bp.Q.value = 0.85;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainPeak * 0.72, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 0.8, 0.16);

      const tone = ctx.createOscillator();
      const tg = ctx.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(185, t);
      tone.frequency.exponentialRampToValueAtTime(92, t + 0.08);
      tg.gain.setValueAtTime(gainPeak * 0.45, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      tone.connect(tg);
      tg.connect(dest);
      tone.start(t);
      tone.stop(t + 0.1);
    } else if (hit === 'H' && this.noiseBuffer) {
      // Soft metallic brushed hi-hat / wooden shaker
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5200, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainPeak * 0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 1.2, 0.065);
    } else if (hit === 'C' && this.noiseBuffer) {
      // Dramatic orchestral crash cymbal shimmer
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(4200, t);
      bp.Q.value = 0.45;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainPeak * 0.36, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      src.connect(bp);
      bp.connect(g);
      g.connect(dest);
      src.start(t, Math.random() * 0.4, 1.2);
    }
  }

  public setAmbient(kind: AmbientKind): void {
    if (this.currentAmbient === kind) return;
    this.currentAmbient = kind;
    if (!this.ctx || !this.unlocked) return;
    this.startAmbientLoop(kind);
  }

  private startAmbientLoop(kind: AmbientKind): void {
    if (this.ambientSource) {
      try {
        this.ambientSource.stop();
      } catch {
        // Ignore
      }
      this.ambientSource = null;
      this.ambientFilter = null;
    }
    if (!this.ctx || !this.ambientGain || !this.noiseBuffer || kind === 'none') return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    if (kind === 'rain' || kind === 'heavyRain') {
      filter.type = 'bandpass';
      filter.frequency.value = kind === 'heavyRain' ? 1650 : 1200;
      filter.Q.value = 0.6;
      g.gain.value = kind === 'heavyRain' ? 0.16 : 0.095;
    } else if (kind === 'wind') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      g.gain.value = 0.11;
    } else if (kind === 'swamp') {
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.4;
      g.gain.value = 0.1;
    } else if (kind === 'fire') {
      filter.type = 'bandpass';
      filter.frequency.value = 560;
      filter.Q.value = 0.8;
      g.gain.value = 0.11;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      g.gain.value = 0.12;
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ambientGain);
    src.start();
    this.ambientSource = src;
    this.ambientFilter = filter;
  }

  private randPitch(spread = 0.09): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  public playFootstep(running = false): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Grit scrape layer
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (running ? 780 : 520) * this.randPitch(0.16);
    filter.Q.value = 1.1;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(running ? 0.085 : 0.048, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t, Math.random() * 1.4, 0.085);

    // Subtle boot heel thud
    const heel = this.ctx.createOscillator();
    const hGain = this.ctx.createGain();
    heel.type = 'sine';
    heel.frequency.setValueAtTime((running ? 115 : 88) * this.randPitch(0.12), t);
    heel.frequency.exponentialRampToValueAtTime(42, t + 0.045);
    hGain.gain.setValueAtTime(running ? 0.06 : 0.032, t);
    hGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    heel.connect(hGain);
    hGain.connect(this.sfxGain);
    heel.start(t);
    heel.stop(t + 0.055);
  }

  public playJump(isDouble = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isDouble ? 'sine' : 'triangle';
    const f0 = (isDouble ? 240 : 140) * this.randPitch(0.06);
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.1, t + 0.14);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playLand(heavy = false): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = heavy ? 280 : 380;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.2 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.18 : 0.09));
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random(), heavy ? 0.2 : 0.1);
  }

  public playDash(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(980, t);
    f.frequency.exponentialRampToValueAtTime(220, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.17, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 1.2, 0.2);
  }

  public playSwing(heavy = false, weaponId: WeaponId = 'ashen_blade'): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const dur = heavy ? 0.3 : 0.17;

    // Layer 1: Filtered air blade whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    const fStart =
      weaponId === 'bell_hammer'
        ? heavy ? 420 : 620
        : weaponId === 'mirror_shard'
        ? heavy ? 1650 : 2400
        : weaponId === 'lantern_scythe'
        ? heavy ? 860 : 1380
        : heavy ? 740 : 1480;
    f.frequency.setValueAtTime(fStart * this.randPitch(0.08), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, fStart * 0.22), t + dur);
    f.Q.value = weaponId === 'mirror_shard' ? 2.8 : 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.18, t + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(t, Math.random() * 0.8, dur + 0.02);

    // Layer 2: Steel/glass/bronze resonance transient
    const edge = this.ctx.createOscillator();
    const edgeG = this.ctx.createGain();
    edge.type = weaponId === 'bell_hammer' ? 'triangle' : 'sine';
    const ringFreq =
      weaponId === 'bell_hammer'
        ? heavy ? 165 : 220
        : weaponId === 'mirror_shard'
        ? heavy ? 1320 : 1760
        : weaponId === 'lantern_scythe'
        ? heavy ? 540 : 720
        : heavy ? 680 : 980;
    edge.frequency.setValueAtTime(ringFreq * this.randPitch(0.05), t + 0.012);
    edge.frequency.exponentialRampToValueAtTime(ringFreq * 0.58, t + dur * 0.85);
    edgeG.gain.setValueAtTime(0.0001, t);
    edgeG.gain.linearRampToValueAtTime(weaponId === 'mirror_shard' ? 0.075 : heavy ? 0.06 : 0.042, t + 0.02);
    edgeG.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.85);
    edge.connect(edgeG);
    edgeG.connect(this.sfxGain);
    if (this.reverbSend) edgeG.connect(this.reverbSend);
    edge.start(t);
    edge.stop(t + dur);
  }

  public playHit(heavy = false, weaponId: WeaponId = 'ashen_blade', comboStep = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const comboMult = 1 + Math.min(8, Math.max(0, comboStep - 1)) * 0.032;

    // Layer 1: Sub-bass body impact punch
    const punch = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime((heavy ? 145 : 195) * comboMult * this.randPitch(0.08), t);
    punch.frequency.exponentialRampToValueAtTime(34, t + (heavy ? 0.2 : 0.11));
    pGain.gain.setValueAtTime(heavy ? 0.36 : 0.24, t);
    pGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.22 : 0.12));
    punch.connect(pGain);
    pGain.connect(this.sfxGain);
    punch.start(t);
    punch.stop(t + (heavy ? 0.24 : 0.14));

    // Layer 2: Crisp flesh/armor crunch transient
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const cFilter = this.ctx.createBiquadFilter();
    cFilter.type = 'bandpass';
    cFilter.frequency.setValueAtTime((heavy ? 1150 : 1850) * comboMult * this.randPitch(0.12), t);
    cFilter.Q.value = 1.25;
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(heavy ? 0.28 : 0.19, t);
    cGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.13 : 0.075));
    crunch.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(this.sfxGain);
    if (this.reverbSend) cGain.connect(this.reverbSend);
    crunch.start(t, Math.random() * 1.1, heavy ? 0.15 : 0.09);

    // Layer 3: Weapon-signature metallic clang harmonics
    const freqs =
      weaponId === 'bell_hammer'
        ? [196, 392, 587]
        : weaponId === 'mirror_shard'
        ? [1180, 1890, 2640]
        : weaponId === 'lantern_scythe'
        ? [440, 880, 1320]
        : [520, 1080, 1690];
    freqs.forEach((fq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = idx === 0 ? 'triangle' : 'sine';
      ring.frequency.setValueAtTime(fq * comboMult * this.randPitch(0.06), t);
      ring.frequency.exponentialRampToValueAtTime(fq * comboMult * 0.94, t + (heavy ? 0.34 : 0.19));
      const amp = (heavy ? 0.07 : 0.048) / (idx + 1);
      rg.gain.setValueAtTime(amp, t);
      rg.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.36 : 0.2));
      ring.connect(rg);
      rg.connect(this.sfxGain);
      if (this.reverbSend && idx < 2) rg.connect(this.reverbSend);
      ring.start(t);
      ring.stop(t + (heavy ? 0.38 : 0.22));
    });
  }

  public playIntroClockTick(accent = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 880 : 660, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.045);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(accent ? 0.055 : 0.036, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.075);
  }

  public playPerfectDodge(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((fq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fq, t + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(fq * 1.04, t + i * 0.025 + 0.24);
      g.gain.setValueAtTime(0.0001, t + i * 0.025);
      g.gain.linearRampToValueAtTime(0.095 / (i + 1), t + i * 0.025 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.025 + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.025);
      osc.stop(t + i * 0.025 + 0.3);
    });
  }

  public playShrineActivate(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Resonant gothic sanctuary chord (D3 - A3 - D4 - F#4 - A4)
    const chord = [146.83, 220, 293.66, 369.99, 440];
    chord.forEach((fq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      const delay = i * 0.055;
      osc.frequency.setValueAtTime(fq, t + delay);
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.linearRampToValueAtTime(0.11 / Math.sqrt(i + 1), t + delay + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.6);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + delay);
      osc.stop(t + delay + 1.65);
    });
  }

  public playCipherDiscover(orderIndex = 1): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Ascending haunting music-box scale across the 8 secret digits (I..VIII)
    const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 739.99, 783.99];
    const base = scale[Math.max(0, Math.min(7, orderIndex - 1))];
    [base, base * 1.5].forEach((fq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const start = t + idx * 0.07;
      osc.frequency.setValueAtTime(fq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.07, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(start);
      osc.stop(start + 0.9);
    });
  }

  public playGroundSlam(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.34);
    sg.gain.setValueAtTime(0.38, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.38);

    const grit = this.ctx.createBufferSource();
    grit.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(640, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.25);
    const gg = this.ctx.createGain();
    gg.gain.setValueAtTime(0.24, t);
    gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    grit.connect(f);
    f.connect(gg);
    gg.connect(this.sfxGain);
    if (this.reverbSend) gg.connect(this.reverbSend);
    grit.start(t, Math.random() * 0.6, 0.28);
  }

  public playComboRankUp(tier = 1): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const base = 440 * Math.pow(1.12246, Math.min(6, Math.max(0, tier - 1)));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.16);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.065, t + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playShieldBreak(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Shattering crystalline burst
    [1318, 1760, 2093, 2637, 3136].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * this.randPitch(0.07), t + i * 0.024);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + i * 0.024 + 0.32);
      g.gain.setValueAtTime(0.075, t + i * 0.024);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.024 + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.024);
      osc.stop(t + i * 0.024 + 0.36);
    });
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t, Math.random(), 0.25);
  }

  public playSoulPickup(combo = 0): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const base = 523.25 * Math.pow(1.06, Math.min(8, combo));
    [1, 1.5].forEach((mult, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * mult * this.randPitch(0.03), t + idx * 0.035);
      osc.frequency.exponentialRampToValueAtTime(base * mult * 1.08, t + 0.32);
      g.gain.setValueAtTime(0.001, t + idx * 0.035);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.075 : 0.045, t + idx * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + idx * 0.035);
      osc.stop(t + 0.44);
    });
  }

  public playMendLantern(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Soft hearth whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(1180, t + 0.32);
    bp.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.14, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t, Math.random(), 0.48);

    // Warm healing chord
    [293.66, 440, 587.33, 739.99].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.05);
      g.gain.setValueAtTime(0.001, t + i * 0.05);
      g.gain.linearRampToValueAtTime(0.068, t + i * 0.05 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.72);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.05);
      osc.stop(t + i * 0.05 + 0.76);
    });
  }

  public playFireIgnite(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(280, t);
    lp.frequency.exponentialRampToValueAtTime(980, t + 0.14);
    lp.frequency.exponentialRampToValueAtTime(340, t + 0.42);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.2, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(t, Math.random() * 0.6, 0.48);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.24);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playSoulPulse(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [329.63, 440, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.55);
      g.gain.setValueAtTime(0.0001, t + i * 0.03);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.03 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.03);
      osc.stop(t + 0.75);
    });
  }

  public playBossRoar(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(96, t);
    osc.frequency.linearRampToValueAtTime(52, t + 0.68);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    osc.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.78);
  }

  public playGhostCue(appear = true): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(appear ? 392 : 523.25, t);
    osc.frequency.exponentialRampToValueAtTime(appear ? 523.25 : 261.63, t + 0.65);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.78);
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [293.66, 440, 587.33].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.09);
      g.gain.setValueAtTime(0.001, t + i * 0.09);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.6);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.09);
      osc.stop(t + i * 0.09 + 0.62);
    });
  }

  public playDoor(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.linearRampToValueAtTime(72, t + 0.35);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playMenuClick(select = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(select ? 520 : 380, t);
    osc.frequency.exponentialRampToValueAtTime(select ? 660 : 310, t + 0.06);
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  public playDialogueBlip(speaker: string): void {
    if (!this.ctx || !this.dialogueGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    let freq = 260;
    if (speaker === 'mother') freq = 410;
    else if (speaker === 'love') freq = 470;
    else if (speaker === 'hero') freq = 240;
    else if (speaker === 'denial' || speaker === 'envy') freq = 185;
    else if (speaker === 'greed' || speaker === 'apathy' || speaker === 'wrath') freq = 115;
    else if (speaker === 'despair') freq = 155;
    osc.type = speaker === 'mother' || speaker === 'love' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq * this.randPitch(0.08), t);
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g);
    g.connect(this.dialogueGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playProjectile(impact = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = impact ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(impact ? 190 : 380, t);
    osc.frequency.exponentialRampToValueAtTime(impact ? 48 : 160, t + 0.14);
    g.gain.setValueAtTime(impact ? 0.13 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  public playSwampBubble(): void {
    if (!this.ctx || !this.ambientGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const f = 140 + Math.random() * 110;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 2.4, t + 0.09);
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(g);
    g.connect(this.ambientGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playBossHeavySlam(metallic = false): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Deep earth-shaking sub-bass thump
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(108, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.42);
    sg.gain.setValueAtTime(0.42, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.48);

    // Stone crumble burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(metallic ? 1400 : 480, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.36);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.3, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    if (this.reverbSend) ng.connect(this.reverbSend);
    src.start(t, Math.random() * 0.8, 0.4);

    // Metallic anchor/chain clang for Greed
    if (metallic) {
      [215, 388, 612].forEach((f, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f * this.randPitch(0.05), t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.85, t + 0.55);
        og.gain.setValueAtTime(0.09 / (idx + 1), t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
        osc.connect(og);
        og.connect(this.sfxGain);
        if (this.reverbSend) og.connect(this.reverbSend);
        osc.start(t);
        osc.stop(t + 0.6);
      });
    }
  }

  public playBossLeap(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.exponentialRampToValueAtTime(1120, t + 0.24);
    bp.frequency.exponentialRampToValueAtTime(190, t + 0.44);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random(), 0.48);
  }

  public playBossSporeVolley(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [160, 210, 275].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      osc.frequency.exponentialRampToValueAtTime(f * 2.1, t + i * 0.06 + 0.22);
      g.gain.setValueAtTime(0.001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.11, t + i * 0.06 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.26);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.28);
    });
  }

  public playTrainHorn(): void {
    if (!this.ctx || !this.ambientGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Distant haunting dual-tone commuter horn
    [146.83, 185.0].forEach((freq) => {
      if (!this.ctx || !this.ambientGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.985, t + 2.4);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.048, t + 0.35);
      g.gain.setValueAtTime(0.042, t + 1.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.ambientGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 2.7);
    });
  }

  public playPhoneChime(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Subtle realistic soft two-note phone chime
    [880, 1174.66].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + i * 0.14);
      g.gain.setValueAtTime(0.0001, t + i * 0.14);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.14 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.14 + 0.55);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.14);
      osc.stop(t + i * 0.14 + 0.6);
    });
  }

  public playCutsceneChord(mood: 'melancholy' | 'hope' | 'dawn' | 'tension'): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const chords: Record<typeof mood, number[]> = {
      melancholy: [220, 261.63, 329.63, 392],
      hope: [261.63, 329.63, 392, 493.88],
      dawn: [293.66, 369.99, 440, 587.33],
      tension: [164.81, 196, 246.94, 311.13],
    };
    chords[mood].forEach((freq, i) => {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = mood === 'tension' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.07);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(mood === 'dawn' ? 1400 : mood === 'hope' ? 1100 : 680, t);
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.linearRampToValueAtTime(mood === 'tension' ? 0.042 : 0.068, t + i * 0.07 + 0.32);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.musicGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.07);
      osc.stop(t + 3.3);
    });
  }

  public playDawnShimmer(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Delicate sunlit bird-like morning harmonic flutters
    const notes = [1046.5, 1318.5, 1567.98, 1760, 2093];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = t + i * 0.35 + Math.random() * 0.1;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * this.randPitch(0.04), start);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, start + 0.18);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.042, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  public playBrakeScreech(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Filtered tire-on-wet-asphalt brake slide
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1750, t);
    bp.frequency.exponentialRampToValueAtTime(760, t + 0.85);
    bp.Q.value = 4.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(t, Math.random() * 0.5, 0.95);

    // Subtle deep low thump
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(92, t + 0.52);
    thump.frequency.exponentialRampToValueAtTime(28, t + 1.05);
    tg.gain.setValueAtTime(0.001, t + 0.52);
    tg.gain.linearRampToValueAtTime(0.24, t + 0.56);
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    thump.connect(tg);
    tg.connect(this.sfxGain);
    thump.start(t + 0.52);
    thump.stop(t + 1.12);
  }

  public silenceAllAudio(): void {
    this.setTheme('silence');
    this.setAmbient('none');
  }

  public playMedicalBeep(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.015);
    g.gain.setValueAtTime(0.055, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playBreathing(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, t);
    bp.frequency.linearRampToValueAtTime(340, t + 1.15);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.052, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.65);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.4, 1.7);
  }

  public playGlitchBurst(duration = 0.22): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(280, t + duration);
    bp.Q.value = 3.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.6, duration + 0.02);
  }

  public playParryDeflect(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Metallic cathedral blade ring
    [880, 1318.5, 2093, 2637].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * this.randPitch(0.03), t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.38);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.09 / (i + 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42 + i * 0.05);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.5);
    });
    // Sub punch impact
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    sg.gain.setValueAtTime(0.24, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.24);
    // Crisp spark hiss
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(this.sfxGain);
    n.start(t, Math.random() * 0.4, 0.16);
  }

  public playSoulResonanceIgnite(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Rising dark-fire choir swell
    [146.83, 220, 293.66, 440, 587.33].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i < 2 ? 'sawtooth' : 'triangle';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, t);
      lp.frequency.exponentialRampToValueAtTime(2200, t + 0.26);
      lp.frequency.exponentialRampToValueAtTime(680, t + 0.85);
      osc.frequency.setValueAtTime(freq * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.02, t + 0.35);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.08 + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.96);
    });
    // Flame ignition rush
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, t);
    bp.frequency.exponentialRampToValueAtTime(1600, t + 0.32);
    bp.Q.value = 1.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.2, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t, Math.random() * 0.3, 0.58);
  }

  public playDarkFireWave(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.24);
    bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.5, 0.28);
  }

  public playInfernalCharge(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Ominous ascending tritone ritual drone
    [98, 138.59, 196, 277.18].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(180, t);
      lp.frequency.exponentialRampToValueAtTime(2400, t + 1.12);
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 1.15);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.055, t + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.24);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 1.26);
    });
  }

  public playInfernalJudgment(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Colossal sub-bass pillar slam
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.72);
    sg.gain.setValueAtTime(0.32, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.88);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.9);
    // Thunderous inferno roar
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + 0.95);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    if (this.reverbSend) ng.connect(this.reverbSend);
    src.start(t, Math.random() * 0.2, 1.08);
    // Golden bell-chord judgment ring
    [220, 329.63, 440, 659.25].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.85);
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.92);
    });
  }

  /** Smoothly attenuates music during dialogue, audio logs, or tense quiet beats. */
  public duckMusic(active: boolean, level = 0.36): void {
    this.musicDuckFactor = active ? Math.max(0.1, Math.min(1, level)) : 1;
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(
      this.settings.musicVolume * this.musicDuckFactor,
      now,
      active ? 0.18 : 0.32
    );
  }

  /** Layered enemy impact tailored by material class with subtle pitch/timbre jitter. */
  public playEnemyHitByClass(
    enemyClass: 'flesh' | 'armor' | 'spectral' | 'bone' | 'demonic',
    heavy = false
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2;
    const gainMul = heavy ? 1.25 : 0.95;

    // 1. Sub-bass impact punch (weight & momentum)
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    const subBase = enemyClass === 'armor' ? 92 : enemyClass === 'bone' ? 120 : enemyClass === 'demonic' ? 76 : 108;
    sub.frequency.setValueAtTime(subBase * jitter, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + (heavy ? 0.19 : 0.11));
    sg.gain.setValueAtTime((heavy ? 0.22 : 0.14) * gainMul, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.21 : 0.13));
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.24);

    // 2. Material transient layer
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    const ng = this.ctx.createGain();
    if (enemyClass === 'armor') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2600 * jitter, t);
      flt.Q.value = 5.5;
      ng.gain.setValueAtTime(0.18 * gainMul, t);
      // metallic clang overtone
      const clang = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      clang.type = 'square';
      clang.frequency.setValueAtTime(640 * jitter, t);
      clang.frequency.exponentialRampToValueAtTime(390 * jitter, t + 0.12);
      cg.gain.setValueAtTime(0.075 * gainMul, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      clang.connect(cg);
      cg.connect(this.sfxGain);
      if (this.reverbSend) cg.connect(this.reverbSend);
      clang.start(t);
      clang.stop(t + 0.16);
    } else if (enemyClass === 'bone') {
      flt.type = 'highpass';
      flt.frequency.setValueAtTime(1650 * jitter, t);
      ng.gain.setValueAtTime(0.16 * gainMul, t);
    } else if (enemyClass === 'spectral') {
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1250 * jitter, t);
      flt.frequency.exponentialRampToValueAtTime(420, t + 0.18);
      flt.Q.value = 2.8;
      ng.gain.setValueAtTime(0.13 * gainMul, t);
    } else if (enemyClass === 'demonic') {
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1900 * jitter, t);
      flt.frequency.exponentialRampToValueAtTime(210, t + 0.22);
      ng.gain.setValueAtTime(0.22 * gainMul, t);
    } else {
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1400 * jitter, t);
      flt.frequency.exponentialRampToValueAtTime(310, t + 0.11);
      ng.gain.setValueAtTime(0.16 * gainMul, t);
    }
    ng.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.18 : 0.12));
    src.connect(flt);
    flt.connect(ng);
    ng.connect(this.sfxGain);
    if (this.reverbSend && (enemyClass === 'spectral' || enemyClass === 'demonic' || heavy)) {
      ng.connect(this.reverbSend);
    }
    src.start(t, Math.random() * 0.4, 0.22);
  }

  /** Clear windup telegraph cue so the player can read incoming enemy attacks by ear. */
  public playEnemyTelegraph(enemyClass: 'flesh' | 'armor' | 'spectral' | 'bone' | 'demonic'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = enemyClass === 'demonic' ? 'sawtooth' : enemyClass === 'spectral' ? 'sine' : 'triangle';
    const startF = enemyClass === 'demonic' ? 145 : enemyClass === 'armor' ? 210 : enemyClass === 'spectral' ? 560 : 320;
    const endF = enemyClass === 'spectral' ? 880 : startF * 1.48;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  /** Distinct collapse/shatter/dissolve audio when an enemy falls. */
  public playEnemyDeath(enemyClass: 'flesh' | 'armor' | 'spectral' | 'bone' | 'demonic'): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = enemyClass === 'spectral' ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(enemyClass === 'demonic' ? 160 : enemyClass === 'spectral' ? 420 : 195, t);
    osc.frequency.exponentialRampToValueAtTime(enemyClass === 'demonic' ? 34 : 52, t + 0.44);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(enemyClass === 'bone' ? 2200 : 950, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + 0.42);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.48);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const ng = this.ctx.createGain();
    const nf = this.ctx.createBiquadFilter();
    nf.type = enemyClass === 'bone' ? 'bandpass' : 'lowpass';
    nf.frequency.setValueAtTime(enemyClass === 'bone' ? 1750 : 720, t);
    ng.gain.setValueAtTime(0.12, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    src.connect(nf);
    nf.connect(ng);
    ng.connect(this.sfxGain);
    if (this.reverbSend) ng.connect(this.reverbSend);
    src.start(t, Math.random() * 0.4, 0.38);
  }

  /** Demonic acolyte raising Lucifer's Staff to etch a rotating pentagram seal. */
  public playAcolytePentagramCharge(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [110, 155.56, 220].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(280, t);
      lp.frequency.exponentialRampToValueAtTime(1600, t + 0.65);
      lp.Q.value = 2.4;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.09, t + 0.68);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.74);
    });
  }

  /** Erupting demonic pentagram pillar slam (slightly distinct from hero's judgment bell). */
  public playAcolytePentagramBlast(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 0.48);
    sg.gain.setValueAtTime(0.24, t);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.58);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.52);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.2, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    if (this.reverbSend) ng.connect(this.reverbSend);
    src.start(t, Math.random() * 0.3, 0.62);
  }

  /** Heavy cathedral bell + sub-drop when a boss shifts phases. */
  public playBossPhaseShift(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [82.41, 123.47, 246.94].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(i === 0 ? 340 : 1200, t);
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, t + 1.05);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.18);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 1.2);
    });
  }

  /** Shattering crates, urns, or cursed reliquaries. */
  public playPropShatter(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100 + Math.random() * 500, t);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.4, 0.22);
  }

  /** Distinct chime for crimson Soul Energy orbs vs cool healing Soul orbs. */
  public playSoulOrbPickup(isRedEnergy: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = isRedEnergy ? [330, 494, 660] : [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isRedEnergy ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (0.96 + Math.random() * 0.08), t + idx * 0.032);
      g.gain.setValueAtTime(0.0001, t + idx * 0.032);
      g.gain.linearRampToValueAtTime(isRedEnergy ? 0.075 : 0.06, t + idx * 0.032 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.032 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + idx * 0.032);
      osc.stop(t + idx * 0.032 + 0.26);
    });
  }

  public playRitualPulse(intensity = 0.5): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const level = Math.max(0.02, Math.min(0.16, 0.04 + intensity * 0.11));
    [65.41, 98.0, 123.47].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * (1 + intensity * 0.04), t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.85);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(220 + intensity * 380, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level / (i + 1.15), t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  public playStoneDoor(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(140, t);
    lp.frequency.linearRampToValueAtTime(320, t + 0.35);
    lp.frequency.exponentialRampToValueAtTime(95, t + 0.95);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.98);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.5, 1.0);
  }

  public playLuciferRoar(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.duckMusic(true, 0.28);
    window.setTimeout(() => this.duckMusic(false), 1150);
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(128, t);
    sub.frequency.exponentialRampToValueAtTime(38, t + 1.05);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t);
    lp.frequency.exponentialRampToValueAtTime(110, t + 1.05);
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.24, t + 0.07);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    sub.connect(lp);
    lp.connect(sg);
    sg.connect(this.sfxGain);
    if (this.reverbSend) sg.connect(this.reverbSend);
    sub.start(t);
    sub.stop(t + 1.2);

    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, t);
    bp.frequency.exponentialRampToValueAtTime(180, t + 0.9);
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.18, t + 0.08);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    n.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    n.start(t, Math.random() * 0.4, 1.0);
  }

  public playRelicChime(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.duckMusic(true, 0.32);
    window.setTimeout(() => this.duckMusic(false), 1050);
    [293.66, 440, 587.33, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      g.gain.setValueAtTime(0.0001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.095, t + i * 0.08 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.08 + 1.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 1.2);
    });
  }

  public dispose(): void {
    if (this.musicSchedulerTimer !== null) {
      window.clearInterval(this.musicSchedulerTimer);
      this.musicSchedulerTimer = null;
    }
    try {
      this.ambientSource?.stop();
      this.activeThemeBus?.disconnect();
      void this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ambientFilter = null;
    this.activeThemeBus = null;
    this.activeScore = null;
  }
}
