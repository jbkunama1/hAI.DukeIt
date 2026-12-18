import { CustomAudioSlot, EnemyType } from './types';

/**
 * Procedural Web Audio API synthesizer + custom local audio pack loader for NUKE EM 3D.
 * - Supports loading user-supplied local .mp3/.wav/.ogg music & SFX files (including
 *   auto-matching classic filenames like grabbag, shotgun, pig, octabrain, kick, etc.).
 * - Falls back seamlessly to built-in 1996 SoundBlaster-style FM/rock music, punchy SFX,
 *   distinct Pig Cop oinks/squeals, Reptilian alien screeches, and Octabrain groans.
 */

const THEME_MUSIC_URL = '/audio/heavy-caliber.m4a';

interface SynthTrackSpec {
  bpm: number;
  bassType: OscillatorType;
  bassFilterStart: number;
  bassFilterEnd: number;
  bassGain: number;
  leadTypeA: OscillatorType;
  leadTypeB: OscillatorType;
  leadIntervalMult: number;
  leadFilterFreq: number;
  leadGain: number;
  kickGain: number;
  snareGain: number;
  snareFreq: number;
  hatAccentGain: number;
  hatSoftGain: number;
  extraKickMask: readonly number[];
  bassRiff: readonly number[];
  leadMelody: readonly number[];
}

// Pre-allocated per-sector procedural 90s SoundBlaster FM-rock tracks (zero runtime array allocation)
const SYNTH_TRACKS: readonly SynthTrackSpec[] = [
  // E1L1 — Hollywood Rooftops: 136 BPM driving E-minor 90s action rock
  {
    bpm: 136,
    bassType: 'sawtooth',
    bassFilterStart: 1380,
    bassFilterEnd: 350,
    bassGain: 0.34,
    leadTypeA: 'sawtooth',
    leadTypeB: 'square',
    leadIntervalMult: 1.498,
    leadFilterFreq: 1320,
    leadGain: 0.2,
    kickGain: 0.48,
    snareGain: 0.28,
    snareFreq: 2150,
    hatAccentGain: 0.12,
    hatSoftGain: 0.06,
    extraKickMask: [14, 30],
    bassRiff: [
      82.41, 0, 82.41, 98.0, 110.0, 0, 98.0, 82.41,
      82.41, 0, 123.47, 110.0, 98.0, 82.41, 87.31, 0,
      82.41, 0, 82.41, 98.0, 110.0, 123.47, 130.81, 0,
      146.83, 130.81, 123.47, 110.0, 98.0, 87.31, 82.41, 0,
    ],
    leadMelody: [
      164.81, 0, 0, 196.0, 220.0, 0, 196.0, 0,
      164.81, 0, 246.94, 220.0, 196.0, 0, 174.61, 0,
      164.81, 0, 0, 196.0, 220.0, 0, 261.63, 0,
      293.66, 0, 246.94, 0, 220.0, 196.0, 164.81, 0,
    ],
  },
  // E1L2 — Red Light Metro: 142 BPM D-minor/Phrygian dark industrial subway groove
  {
    bpm: 142,
    bassType: 'square',
    bassFilterStart: 1120,
    bassFilterEnd: 270,
    bassGain: 0.36,
    leadTypeA: 'sawtooth',
    leadTypeB: 'sawtooth',
    leadIntervalMult: 1.335,
    leadFilterFreq: 1080,
    leadGain: 0.21,
    kickGain: 0.52,
    snareGain: 0.3,
    snareFreq: 1850,
    hatAccentGain: 0.13,
    hatSoftGain: 0.055,
    extraKickMask: [6, 14, 22, 30],
    bassRiff: [
      73.42, 73.42, 0, 77.78, 73.42, 0, 98.0, 0,
      73.42, 73.42, 110.0, 0, 87.31, 77.78, 73.42, 0,
      73.42, 0, 87.31, 98.0, 110.0, 0, 116.54, 110.0,
      98.0, 87.31, 77.78, 0, 98.0, 87.31, 73.42, 0,
    ],
    leadMelody: [
      146.83, 0, 155.56, 0, 146.83, 0, 196.0, 0,
      146.83, 0, 220.0, 0, 174.61, 155.56, 146.83, 0,
      220.0, 0, 233.08, 0, 220.0, 196.0, 174.61, 0,
      261.63, 0, 233.08, 220.0, 196.0, 174.61, 155.56, 0,
    ],
  },
  // E1L3 — L.A. Memorial Stadium: 148 BPM F#-minor high-energy arena climax
  {
    bpm: 148,
    bassType: 'sawtooth',
    bassFilterStart: 1620,
    bassFilterEnd: 410,
    bassGain: 0.36,
    leadTypeA: 'sawtooth',
    leadTypeB: 'square',
    leadIntervalMult: 1.498,
    leadFilterFreq: 1680,
    leadGain: 0.22,
    kickGain: 0.54,
    snareGain: 0.32,
    snareFreq: 2450,
    hatAccentGain: 0.15,
    hatSoftGain: 0.07,
    extraKickMask: [2, 10, 14, 18, 26, 30],
    bassRiff: [
      92.5, 0, 92.5, 110.0, 123.47, 0, 138.59, 123.47,
      92.5, 0, 146.83, 138.59, 123.47, 110.0, 98.0, 0,
      92.5, 92.5, 110.0, 0, 123.47, 138.59, 146.83, 0,
      164.81, 146.83, 138.59, 123.47, 110.0, 123.47, 138.59, 0,
    ],
    leadMelody: [
      185.0, 0, 220.0, 0, 246.94, 0, 277.18, 246.94,
      185.0, 0, 293.66, 277.18, 246.94, 0, 220.0, 0,
      277.18, 0, 329.63, 0, 369.99, 0, 329.63, 293.66,
      369.99, 0, 329.63, 293.66, 277.18, 246.94, 220.0, 0,
    ],
  },
];

export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private underwaterFilter: BiquadFilterNode | null = null;
  private isUnderwater = false;
  private distortionCurve: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicEnabled = true;
  private masterVolume = 0.92;
  private musicVolume = 0.5;
  private sfxVolume = 1.0;
  private voiceEnabled = true;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicSectorIdx = 0;
  private musicActive = false;
  private rampageActive = false;
  private manualThemePlaying = false;
  private disposed = false;

  // Rampage theme soundtrack ("Heavy Caliber") + custom user-loaded audio overrides
  private themeRawPromise: Promise<ArrayBuffer | null> | null = null;
  private themeDecodePromise: Promise<AudioBuffer | null> | null = null;
  private themeMusicBuffer: AudioBuffer | null = null;
  private themeLoadFailed = false;
  private customBuffers = new Map<CustomAudioSlot, AudioBuffer[]>();
  private customLabels: Partial<Record<CustomAudioSlot, string>> = {};
  private customMusicSource: AudioBufferSourceNode | null = null;
  private playingSourceKind: 'none' | 'theme' | 'custom' = 'none';

  private jetpackSrc: AudioBufferSourceNode | null = null;
  private jetpackGain: GainNode | null = null;
  private lastVoiceTime = 0;

  constructor() {
    this.preloadThemeTrack();
  }

  private preloadThemeTrack(): void {
    if (
      this.themeRawPromise ||
      typeof window === 'undefined' ||
      typeof fetch === 'undefined'
    ) {
      return;
    }
    this.themeRawPromise = fetch(THEME_MUSIC_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch(() => null);
  }

  private ensureThemeDecoded(): void {
    if (this.disposed || this.themeMusicBuffer || this.themeLoadFailed || this.themeDecodePromise || !this.ctx) {
      return;
    }
    this.preloadThemeTrack();
    if (!this.themeRawPromise) {
      this.themeLoadFailed = true;
      return;
    }
    const ctx = this.ctx;
    this.themeDecodePromise = this.themeRawPromise
      .then(async (raw) => {
        if (!raw || this.disposed) return null;
        return ctx.decodeAudioData(raw.slice(0));
      })
      .then((decoded) => {
        this.themeDecodePromise = null;
        if (this.disposed) return null;
        if (decoded) {
          this.themeMusicBuffer = decoded;
          if (this.manualThemePlaying || (this.musicActive && this.rampageActive)) {
            this.syncMusicPlayback();
          }
          return decoded;
        }
        this.themeLoadFailed = true;
        this.manualThemePlaying = false;
        this.syncMusicPlayback();
        return null;
      })
      .catch(() => {
        this.themeDecodePromise = null;
        this.themeLoadFailed = true;
        this.manualThemePlaying = false;
        this.syncMusicPlayback();
        return null;
      });
  }

  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.underwaterFilter = this.ctx.createBiquadFilter();
      this.underwaterFilter.type = 'lowpass';
      this.underwaterFilter.frequency.value = this.isUnderwater ? 580 : 20000;
      this.underwaterFilter.Q.value = 0.85;
      this.underwaterFilter.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.underwaterFilter);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? this.musicVolume : 0;
      this.musicGain.connect(this.underwaterFilter);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.distortionCurve = this.makeDistortionCurve(36);
    }

    this.ensureThemeDecoded();

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public static isSpeechSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  public isSpeechSupported(): boolean {
    return RetroAudioEngine.isSpeechSupported();
  }

  public setMasterVolume(v: number): void {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        this.masterVolume,
        this.ctx?.currentTime || 0,
        0.02,
      );
    }
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.ctx && this.musicEnabled) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    }
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && RetroAudioEngine.isSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public applyAudioSettings(master: number, music: number, sfx: number, voice: boolean): void {
    this.setMasterVolume(master);
    this.setMusicVolume(music);
    this.setSfxVolume(sfx);
    this.setVoiceEnabled(voice);
  }

  public playSettingsPreview(kind: 'sfx' | 'music' | 'voice'): void {
    this.unlock();
    if (kind === 'sfx') {
      this.playPistol();
    } else if (kind === 'voice') {
      this.speakOneLiner('Lock and load!', true);
    } else if (kind === 'music' && this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      const notes = [164.81, 196.0, 220.0];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        g.gain.setValueAtTime(0.28, now + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.14);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.15);
      });
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  // ===========================================================================
  // CUSTOM LOCAL AUDIO PACK INTEGRATION
  // ===========================================================================
  public getCustomAudioMap(): Partial<Record<CustomAudioSlot, string>> {
    return { ...this.customLabels };
  }

  public async loadCustomSlot(slot: CustomAudioSlot, file: File): Promise<boolean> {
    this.unlock();
    if (!this.ctx) return false;
    try {
      const arr = await file.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      if (slot === 'oneliner') {
        const existing = this.customBuffers.get('oneliner') ?? [];
        existing.push(decoded);
        this.customBuffers.set('oneliner', existing);
        this.customLabels.oneliner = `${existing.length} voice clip${existing.length > 1 ? 's' : ''}`;
      } else {
        this.customBuffers.set(slot, [decoded]);
        this.customLabels[slot] = file.name;
      }

      if (slot === 'music' && this.musicActive) {
        this.stopMusic();
        this.startMusic();
      }
      return true;
    } catch {
      return false;
    }
  }

  public async loadAutoMatchedFiles(files: FileList | File[]): Promise<number> {
    const list = Array.from(files);
    let loaded = 0;
    for (const file of list) {
      const n = file.name.toLowerCase();
      let slot: CustomAudioSlot | null = null;
      if (/grabbag|music|theme|stalker|dethtoll|soundtrack|e1l1|midi|bgm/.test(n)) slot = 'music';
      else if (/shotgun|shtgn|pump/.test(n)) slot = 'shotgun';
      else if (/pistol|gun|fire/.test(n)) slot = 'pistol';
      else if (/chain|ripper|mini/.test(n)) slot = 'chaingun';
      else if (/pipe|pbomb|deton/.test(n)) slot = 'pipebomb';
      else if (/freez|cryo|ice/.test(n)) slot = 'freezer';
      else if (/devast|micro/.test(n)) slot = 'devastator';
      else if (/rpg|rocket|launch/.test(n)) slot = 'rpg';
      else if (/expl|boom|bomb|barrel/.test(n)) slot = 'explosion';
      else if (/kick|boot/.test(n)) slot = 'kick';
      else if (/pig|oink|snort|cop/.test(n)) slot = 'pigcop';
      else if (/lizard|troop|pred|capt|alien|laser/.test(n)) slot = 'trooper';
      else if (/octa|brain/.test(n)) slot = 'octabrain';
      else if (/secret|bonus|found/.test(n)) slot = 'secret';
      else if (/pick|item|key|med|health|ammo/.test(n)) slot = 'pickup';
      else if (/hail|kickass|groovy|comeget|shake|damn|piece|rock|duke|voice|quip/.test(n)) slot = 'oneliner';
      else if (file.size > 400_000) slot = 'music'; // Large audio track defaults to music

      if (slot && (await this.loadCustomSlot(slot, file))) {
        loaded++;
      }
    }
    return loaded;
  }

  public clearCustomAudio(): void {
    this.customBuffers.clear();
    this.customLabels = {};
    if (this.musicActive) {
      this.stopMusic();
      this.startMusic();
    }
  }

  private playCustomSfx(slot: CustomAudioSlot, volume = 0.95): boolean {
    if (!this.ctx || !this.sfxGain) return false;
    const list = this.customBuffers.get(slot);
    if (!list || list.length === 0) return false;
    const buffer = list[Math.floor(Math.random() * list.length)];
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start(0);
    return true;
  }

  // ===========================================================================
  // GLOBAL AUDIO CONTROLS
  // ===========================================================================
  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute && RetroAudioEngine.isSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (!mute) {
      this.unlock();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (enabled) {
      this.unlock();
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? this.musicVolume : 0, this.ctx.currentTime, 0.04);
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public speakOneLiner(text: string, force = false, volumeScale = 1): void {
    if (this.muted || !this.voiceEnabled) return;
    const now = performance.now();
    if (!force && now - this.lastVoiceTime < 2200) return;
    this.lastVoiceTime = now;

    // Play user's custom Duke voice clip if loaded!
    if (this.playCustomSfx('oneliner', Math.max(0.08, 0.84 * volumeScale))) {
      return;
    }

    if (!RetroAudioEngine.isSpeechSupported()) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.pitch = 0.56;
      utter.rate = 1.04;
      utter.volume = Math.max(
        0.04,
        Math.min(0.86, 0.72 * volumeScale * this.masterVolume * (0.35 + 0.65 * this.sfxVolume)),
      );
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find(
        (v) => /en/i.test(v.lang) && /male|david|daniel|mark|alex|google us english/i.test(v.name),
      );
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore synthesis errors
    }
  }

  // ===========================================================================
  // MUSIC ENGINE (1996 SoundBlaster Synth Default + Rampage & Menu Theme Trigger)
  // ===========================================================================
  public isThemeSongPlaying(): boolean {
    return this.manualThemePlaying || (this.musicActive && this.rampageActive);
  }

  public toggleManualThemeSong(): boolean {
    this.unlock();
    const shouldPlay = !this.isThemeSongPlaying();
    if (shouldPlay) {
      this.manualThemePlaying = true;
      if (this.muted) {
        this.setMuted(false);
      }
      if (!this.musicEnabled) {
        this.setMusicEnabled(true);
      }
    } else {
      this.manualThemePlaying = false;
      this.rampageActive = false;
    }
    this.syncMusicPlayback();
    return this.isThemeSongPlaying();
  }

  public setRampageMode(active: boolean): void {
    if (this.rampageActive === active) return;
    this.rampageActive = active;
    this.syncMusicPlayback();
  }

  public startMusic(resetManualPreview = false): void {
    this.unlock();
    this.musicActive = true;
    if (resetManualPreview) {
      this.manualThemePlaying = false;
    }
    this.syncMusicPlayback();
  }

  private syncMusicPlayback(): void {
    if (this.disposed) return;

    const wantsThemeSong =
      this.manualThemePlaying || (this.musicActive && this.rampageActive);

    if (wantsThemeSong) {
      if (this.themeMusicBuffer && this.ctx && this.musicGain) {
        this.stopSynthMusicTimer();
        if (this.playingSourceKind !== 'theme') {
          this.stopCustomMusicSource();
          const src = this.ctx.createBufferSource();
          src.buffer = this.themeMusicBuffer;
          src.loop = true;
          src.connect(this.musicGain);
          src.start(0);
          this.customMusicSource = src;
          this.playingSourceKind = 'theme';
        }
        return;
      }
      if (!this.themeLoadFailed) {
        this.ensureThemeDecoded();
        if (!this.musicActive) return;
      }
    }

    if (!this.musicActive) {
      this.stopSynthMusicTimer();
      this.stopCustomMusicSource();
      return;
    }

    // Manual user-loaded Audio Pack music override (when not playing Heavy Caliber)
    const customMusic = this.customBuffers.get('music');
    if (customMusic && customMusic.length > 0 && this.ctx && this.musicGain) {
      this.stopSynthMusicTimer();
      if (this.playingSourceKind !== 'custom') {
        this.stopCustomMusicSource();
        const src = this.ctx.createBufferSource();
        src.buffer = customMusic[0];
        src.loop = true;
        src.connect(this.musicGain);
        src.start(0);
        this.customMusicSource = src;
        this.playingSourceKind = 'custom';
      }
      return;
    }

    // Default: always play the 1996 SoundBlaster FM-metal synth
    this.stopCustomMusicSource();
    this.startSynthMusicLoop();
  }

  public setMusicSector(sectorIndex: number): void {
    const safe = Math.max(0, Math.min(SYNTH_TRACKS.length - 1, Math.floor(sectorIndex)));
    if (this.musicSectorIdx === safe) return;
    this.musicSectorIdx = safe;
    this.musicStep = 0;
    if (this.musicTimer !== null) {
      this.stopSynthMusicTimer();
      if (this.musicActive && !this.rampageActive && !this.manualThemePlaying) {
        this.startSynthMusicLoop();
      }
    }
  }

  private startSynthMusicLoop(): void {
    if (this.musicTimer !== null) return;

    const track = SYNTH_TRACKS[this.musicSectorIdx] ?? SYNTH_TRACKS[0];
    const stepMs = (60 / track.bpm / 4) * 1000;
    const bassRiff = track.bassRiff;
    const leadMelody = track.leadMelody;
    const extraKicks = track.extraKickMask;

    this.musicTimer = window.setInterval(() => {
      if (
        !this.ctx ||
        !this.musicGain ||
        this.muted ||
        !this.musicEnabled ||
        this.ctx.state !== 'running'
      ) {
        return;
      }
      const now = this.ctx.currentTime;
      const idx = this.musicStep % bassRiff.length;
      const bassFreq = bassRiff[idx];
      const leadFreq = leadMelody[idx];

      if (bassFreq > 0) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = track.bassType;
        osc.frequency.setValueAtTime(bassFreq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(track.bassFilterStart, now);
        filter.frequency.exponentialRampToValueAtTime(track.bassFilterEnd, now + 0.11);
        gain.gain.setValueAtTime(track.bassGain, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      if (leadFreq > 0 && this.distortionCurve) {
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const shaper = this.ctx.createWaveShaper();
        const tone = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc1.type = track.leadTypeA;
        osc2.type = track.leadTypeB;
        osc1.frequency.setValueAtTime(leadFreq, now);
        osc2.frequency.setValueAtTime(leadFreq * track.leadIntervalMult, now);

        shaper.curve = this.distortionCurve;
        tone.type = 'bandpass';
        tone.frequency.setValueAtTime(track.leadFilterFreq, now);
        tone.Q.value = 0.85;

        gain.gain.setValueAtTime(track.leadGain, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

        osc1.connect(shaper);
        osc2.connect(shaper);
        shaper.connect(tone);
        tone.connect(gain);
        gain.connect(this.musicGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.17);
        osc2.stop(now + 0.17);
      }

      let isExtraKick = false;
      for (let k = 0; k < extraKicks.length; k++) {
        if (extraKicks[k] === idx) {
          isExtraKick = true;
          break;
        }
      }
      if (idx % 4 === 0 || isExtraKick) {
        const kOsc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(155, now);
        kOsc.frequency.exponentialRampToValueAtTime(46, now + 0.085);
        kGain.gain.setValueAtTime(idx % 4 === 0 ? track.kickGain : track.kickGain * 0.78, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        kOsc.connect(kGain);
        kGain.connect(this.musicGain);
        kOsc.start(now);
        kOsc.stop(now + 0.12);
      }

      if (idx % 8 === 4 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = track.snareFreq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(track.snareGain, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.11);
      }

      if ((idx % 2 === 0 || this.musicSectorIdx === 2) && this.noiseBuffer) {
        const hSrc = this.ctx.createBufferSource();
        hSrc.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6800;
        const hg = this.ctx.createGain();
        hg.gain.setValueAtTime(
          idx % 4 === 2 ? track.hatAccentGain : track.hatSoftGain,
          now,
        );
        hg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        hSrc.connect(hp);
        hp.connect(hg);
        hg.connect(this.musicGain);
        hSrc.start(now);
        hSrc.stop(now + 0.045);
      }

      this.musicStep++;
    }, stepMs);
  }

  private stopSynthMusicTimer(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private stopCustomMusicSource(): void {
    if (this.customMusicSource) {
      try {
        this.customMusicSource.stop();
      } catch {
        // ignore
      }
      this.customMusicSource = null;
    }
    this.playingSourceKind = 'none';
  }

  public stopMusic(): void {
    this.musicActive = false;
    this.rampageActive = false;
    this.manualThemePlaying = false;
    this.stopSynthMusicTimer();
    this.stopCustomMusicSource();
  }

  // ===========================================================================
  // WEAPON & WORLD SFX
  // ===========================================================================
  public setJetpackSound(active: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    if (active && !this.jetpackSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.28, now + 0.06);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      this.jetpackSrc = src;
      this.jetpackGain = g;
    } else if (!active && this.jetpackSrc && this.jetpackGain) {
      this.jetpackGain.gain.setTargetAtTime(0.0001, now, 0.04);
      const oldSrc = this.jetpackSrc;
      setTimeout(() => {
        try {
          oldSrc.stop();
        } catch {
          // ignore
        }
      }, 120);
      this.jetpackSrc = null;
      this.jetpackGain = null;
    }
  }

  public playPistol(): void {
    this.unlock();
    if (this.playCustomSfx('pistol')) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1900, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.75, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.13);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.09);
    og.gain.setValueAtTime(0.65, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playShotgun(): void {
    this.unlock();
    if (this.playCustomSfx('shotgun')) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.3);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.84, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.34);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.2);
    og.gain.setValueAtTime(0.8, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);

    [0.24, 0.35].forEach((offset, i) => {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
      const cSrc = this.ctx.createBufferSource();
      cSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 2400 : 3200, now + offset);
      bp.Q.value = 3;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.32, now + offset);
      cg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
      cSrc.connect(bp);
      bp.connect(cg);
      cg.connect(this.sfxGain);
      cSrc.start(now + offset);
      cSrc.stop(now + offset + 0.06);
    });
  }

  public playChaingun(): void {
    this.unlock();
    if (this.playCustomSfx('chaingun', 0.85)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350 + Math.random() * 300, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.62, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.08);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(64, now + 0.065);
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playRpgLaunch(): void {
    this.unlock();
    if (this.playCustomSfx('rpg')) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.4);
  }

  public playPipeBombThrow(): void {
    this.unlock();
    if (this.playCustomSfx('pipebomb', 0.85)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  public playPipeBombBounce(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.065);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playDetonatorClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.setValueAtTime(2100, now + 0.03);
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playFreezerShot(): void {
    this.unlock();
    if (this.playCustomSfx('freezer', 0.85)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    lfo.frequency.value = 52;
    lfoG.gain.value = 180;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.18);
    lfo.stop(now + 0.18);
  }

  public playIceShatter(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.36);

    [1950, 2650, 3420].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + idx * 0.025 + 0.14);
      og.gain.setValueAtTime(0.28, now + idx * 0.025);
      og.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.15);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.16);
    });
  }

  public playDevastatorShot(): void {
    this.unlock();
    if (this.playCustomSfx('devastator', 0.85)) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.62, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.21);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.12);
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playShrinkerShot(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3200, now);
    osc.frequency.exponentialRampToValueAtTime(450, now + 0.22);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playSquish(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(750, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  public playTripbombPlace(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1760, now + 0.08);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playWallShatter(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.6);
  }

  public playGlassShatter(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.3);

    const freqs = [2150, 2980, 3820];
    for (let i = 0; i < freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i], now + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.72, now + i * 0.025 + 0.14);
      og.gain.setValueAtTime(0.24, now + i * 0.025);
      og.gain.exponentialRampToValueAtTime(0.001, now + i * 0.025 + 0.16);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now + i * 0.025);
      osc.stop(now + i * 0.025 + 0.18);
    }
  }

  public playWoodBreak(heavy = true): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 620 : 940, now);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.62 : 0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.26 : 0.11));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + (heavy ? 0.28 : 0.12));

    if (heavy) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
      og.gain.setValueAtTime(0.45, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  public playHydrantBurst(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Metallic cap pop
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
    og.gain.setValueAtTime(0.42, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);

    // Pressurized water spray hiss
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(2800, now + 0.55);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.68);
  }

  public playSecretFound(): void {
    this.unlock();
    if (this.playCustomSfx('secret', 0.95)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Classic 90s retro secret discovery arpeggio chime!
    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.36, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.36);
    });
  }

  public playExplosion(intensity = 1): void {
    this.unlock();
    if (this.playCustomSfx('explosion', Math.min(1.0, intensity))) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1350, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.68);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(Math.min(0.86, 0.82 * intensity), now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.75);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.52);
    sg.gain.setValueAtTime(Math.min(0.82, 0.76 * intensity), now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.58);
  }

  public playBootKick(connected: boolean): void {
    this.unlock();
    if (this.playCustomSfx('kick')) return;
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(680, now);
    bp.frequency.exponentialRampToValueAtTime(200, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.16);

    if (connected) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.16);
      og.gain.setValueAtTime(1.0, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(og);
      og.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  }

  public playWeaponSwitch(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.Q.value = 4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playFootstep(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playJump(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.1);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playLand(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playDoorSlide(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.linearRampToValueAtTime(760, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.65);
  }

  private distanceGain(distance: number, maxDist = 38): number {
    return Math.max(0.12, Math.min(1, 1 - distance / maxDist));
  }

  public playAlienLaser(distance = 10): void {
    this.playEnemyLaserBolt(distance);
  }

  public playEnemyLaserBolt(distance = 10): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1420 + Math.random() * 180, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.095);
    g.gain.setValueAtTime(0.28 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3100, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.2 * vol, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      n.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + 0.06);
    }
  }

  public playEnemyShotgun(distance = 10): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 42);

    // Punchy 12-gauge blast crack + low boom
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2900, now);
    lp.frequency.exponentialRampToValueAtTime(340, now + 0.24);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.74 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.28);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    sg.gain.setValueAtTime(0.7 * vol, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.19);
  }

  public playEnemySlug(distance = 12): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 44);

    // High-velocity rifled slug crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.68 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.16);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    og.gain.setValueAtTime(0.55 * vol, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playOctabrainBlast(distance = 12): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 42);

    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.34);
    lfo.frequency.value = 34;
    lfoG.gain.value = 110;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.Q.value = 2.0;

    g.gain.setValueAtTime(0.55 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  public playOctabrainSpikes(distance = 12): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 36);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.12);
    g.gain.setValueAtTime(0.35 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playEnemyJetpack(distance = 12): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 30);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playBulletWhiz(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3600, now);
    bp.frequency.exponentialRampToValueAtTime(780, now + 0.085);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.095);
  }

  public playRicochet(distance = 10): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = this.distanceGain(distance, 26);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2100 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + 0.09);
    g.gain.setValueAtTime(0.18 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Distinct creature vocalizations:
   * - Pig Cop: Nasal snort/oink & frantic hog squeal on death
   * - Assault Trooper: Reptilian lizard screech/hiss
   * - Octabrain: Deep resonant warbling psychic alien groan
   */
  public playEnemyVocal(type: EnemyType, event: 'alert' | 'hurt' | 'death'): void {
    this.unlock();
    if (this.playCustomSfx(type, event === 'death' ? 0.8 : 0.62)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    if (type === 'pigcop') {
      // Brutal guttural Pig Cop snort/oink & demonic hog death squeal!
      const osc = this.ctx.createOscillator();
      const subOsc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = 'sawtooth';
      subOsc.type = 'square';
      const dur = event === 'death' ? 0.52 : event === 'alert' ? 0.32 : 0.18;
      if (event === 'death') {
        osc.frequency.setValueAtTime(590, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.11);
        osc.frequency.exponentialRampToValueAtTime(110, now + dur);
        subOsc.frequency.setValueAtTime(120, now);
        subOsc.frequency.exponentialRampToValueAtTime(48, now + dur);
      } else {
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + dur * 0.42);
        osc.frequency.exponentialRampToValueAtTime(105, now + dur);
        subOsc.frequency.setValueAtTime(82, now);
        subOsc.frequency.exponentialRampToValueAtTime(58, now + dur);
      }

      lfo.frequency.value = event === 'death' ? 38 : 54;
      lfoGain.gain.value = 72;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(event === 'death' ? 1050 : 540, now);
      bp.Q.value = 2.6;

      g.gain.setValueAtTime(event === 'death' ? 0.48 : 0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(bp);
      subOsc.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      subOsc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.02);
      subOsc.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
      return;
    }

    if (type === 'trooper') {
      // Vicious demonic reptilian screech & guttural hiss
      const osc = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 0.4 : 0.2;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(event === 'death' ? 460 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(event === 'death' ? 75 : 220, now + dur);

      mod.frequency.value = 82;
      modGain.gain.value = 155;
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      g.gain.setValueAtTime(event === 'death' ? 0.44 : 0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      mod.start(now);
      osc.stop(now + dur + 0.02);
      mod.stop(now + dur + 0.02);
      return;
    }

    if (type === 'octabrain') {
      // Octabrain nightmarish deep demonic psychic roar/groan
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 0.58 : 0.28;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(event === 'death' ? 240 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(event === 'death' ? 42 : 95, now + dur);
      lfo.frequency.value = 24;
      lfoG.gain.value = 55;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 680;

      g.gain.setValueAtTime(event === 'death' ? 0.48 : 0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
      return;
    }

    if (type === 'enforcer') {
      // Cybernetic assault warrior: metallic rasp and aggressive roar
      const osc = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modG = this.ctx.createGain();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 0.48 : 0.22;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(event === 'death' ? 320 : 440, now);
      osc.frequency.exponentialRampToValueAtTime(event === 'death' ? 68 : 190, now + dur);

      mod.type = 'square';
      mod.frequency.setValueAtTime(110, now);
      modG.gain.setValueAtTime(160, now);
      mod.connect(modG);
      modG.connect(osc.frequency);

      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1200, now);
      bp.Q.value = 2.4;

      g.gain.setValueAtTime(event === 'death' ? 0.48 : 0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);

      osc.start(now);
      mod.start(now);
      osc.stop(now + dur + 0.02);
      mod.stop(now + dur + 0.02);
      return;
    }

    if (type === 'commander') {
      // Floating alien warlord: high psychic command pulse and eerie wail
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      const hp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 0.65 : 0.32;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(event === 'death' ? 780 : 560, now);
      osc.frequency.exponentialRampToValueAtTime(event === 'death' ? 120 : 380, now + dur);

      lfo.frequency.setValueAtTime(42, now);
      lfoG.gain.setValueAtTime(180, now);
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);

      hp.type = 'highpass';
      hp.frequency.setValueAtTime(320, now);

      g.gain.setValueAtTime(event === 'death' ? 0.46 : 0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(hp);
      hp.connect(g);
      g.connect(this.sfxGain);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
      return;
    }

    if (type === 'sentry') {
      // Mechanical security crawler: servo chirps & capacitor discharge death
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 0.35 : 0.14;

      osc.type = 'sawtooth';
      if (event === 'death') {
        osc.frequency.setValueAtTime(1450, now);
        osc.frequency.exponentialRampToValueAtTime(80, now + dur);
      } else {
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1320, now + dur);
      }

      g.gain.setValueAtTime(event === 'death' ? 0.44 : 0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.01);
      return;
    }

    if (type === 'boss') {
      // Overlord: apocalyptic tectonic roar & sub-bass earthquake
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const dur = event === 'death' ? 1.4 : 0.45;

      osc1.type = 'sawtooth';
      osc2.type = 'square';
      osc1.frequency.setValueAtTime(event === 'death' ? 160 : 130, now);
      osc1.frequency.exponentialRampToValueAtTime(event === 'death' ? 24 : 55, now + dur);

      osc2.frequency.setValueAtTime(event === 'death' ? 82 : 65, now);
      osc2.frequency.exponentialRampToValueAtTime(event === 'death' ? 18 : 34, now + dur);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(850, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + dur);

      g.gain.setValueAtTime(event === 'death' ? 0.68 : 0.52, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc1.connect(lp);
      osc2.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.05);
      osc2.stop(now + dur + 0.05);
      return;
    }
  }

  public playSentryWarningBeep(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1950, now);
    osc.frequency.setValueAtTime(2600, now + 0.035);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playGrenadeBounce(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(950 + Math.random() * 120, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.06);
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCommanderSummon(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.42);

    lfo.frequency.setValueAtTime(48, now);
    lfoG.gain.setValueAtTime(140, now);
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.frequency.exponentialRampToValueAtTime(450, now + 0.4);

    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);

    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.46);
    lfo.stop(now + 0.46);
  }

  public playBossShockwave(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.6);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(320, now);
    lp.frequency.exponentialRampToValueAtTime(50, now + 0.6);

    g.gain.setValueAtTime(0.58, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);

    osc.start(now);
    osc.stop(now + 0.66);
  }

  public playPlayerHurt(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.2);
    g.gain.setValueAtTime(0.68, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playHazardTick(kind: 'toxic' | 'fire'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Bandpass/highpass sizzle burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = kind === 'toxic' ? 'bandpass' : 'highpass';
    filter.frequency.setValueAtTime(kind === 'toxic' ? 2100 : 1250, now);
    filter.Q.value = kind === 'toxic' ? 3.2 : 1.1;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(kind === 'toxic' ? 0.32 : 0.38, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.17);

    // Subtle Geiger tick (toxic) or flame crackle thump (fire)
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = kind === 'toxic' ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(kind === 'toxic' ? 620 : 135, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'toxic' ? 240 : 62, now + 0.09);
    og.gain.setValueAtTime(kind === 'toxic' ? 0.14 : 0.22, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playPickup(isKey = false): void {
    this.unlock();
    if (!isKey && this.playCustomSfx('pickup', 0.85)) return;
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = isKey ? [523.25, 659.25, 783.99, 1046.5] : [493.88, 739.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      g.gain.setValueAtTime(0.28, now + i * 0.065);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.15);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.16);
    });
  }

  public playNukeSwitch(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [330, 440, 554.37, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.38, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.25);
    });
  }

  public playEmptyClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1100, now);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playInventoryCycle(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.045);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playTallyTick(final = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = final ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(final ? 780 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(final ? 1140 : 420, now + (final ? 0.08 : 0.025));
    g.gain.setValueAtTime(final ? 0.14 : 0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (final ? 0.095 : 0.03));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (final ? 0.1 : 0.035));
  }

  public playNightVisionToggle(active: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(active ? 380 : 1950, now);
    osc.frequency.exponentialRampToValueAtTime(active ? 2200 : 280, now + 0.16);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playHoloDeploy(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [520, 780, 1040, 1320].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      g.gain.setValueAtTime(0.2, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.15);
    });
  }

  public playElevatorMove(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.18);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playElevatorStop(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playTrainWarningHorn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    // Two-tone metro horn + departure warning chime
    const chord = [196, 247];
    chord.forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.setValueAtTime(freq * 0.98, now + 0.45);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.04);
      g.gain.setValueAtTime(0.16, now + 0.36);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.68);
    });
    // High metro warning bell ding-ding
    [0, 0.28].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const bell = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(1180, now + offset);
      bg.gain.setValueAtTime(0.22, now + offset);
      bg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
      bell.connect(bg);
      bg.connect(this.sfxGain);
      bell.start(now + offset);
      bell.stop(now + offset + 0.22);
    });
  }

  public playTrainImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public setUnderwater(submerged: boolean): void {
    if (this.isUnderwater === submerged) return;
    this.isUnderwater = submerged;
    if (!this.ctx || !this.underwaterFilter) return;
    const now = this.ctx.currentTime;
    this.underwaterFilter.frequency.setTargetAtTime(submerged ? 580 : 20000, now, 0.08);
    this.underwaterFilter.Q.setTargetAtTime(submerged ? 1.45 : 0.75, now, 0.08);
  }

  public playSplash(heavy = false): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 680 : 980, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + (heavy ? 0.42 : 0.24));
    bp.Q.value = 1.1;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(heavy ? 0.56 : 0.34, now + 0.02);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.46 : 0.28));

    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.48);

    // Sub-bass water thud
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 135 : 175, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    og.gain.setValueAtTime(heavy ? 0.36 : 0.2, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playUnderwaterBubble(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const base = 340 + Math.random() * 240;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.11);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDrowningGasp(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.24);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public dispose(): void {
    this.disposed = true;
    this.stopMusic();
    this.setJetpackSound(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
