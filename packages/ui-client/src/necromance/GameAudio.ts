import type { NecromanceCue } from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';

export type MusicScene = 'home' | 'explore' | 'exploreRegion' | 'exploreDepth'
  | 'battle' | 'battleArea' | 'battleRegion' | 'battleDepth';
export type JingleName = 'victory' | 'defeat';

export interface MusicTrack {
  url: string;
  gain: number;
  loopFade: number;
}

export interface JingleTrack {
  url: string;
  gain: number;
}

export type MusicTracks = Partial<Record<MusicScene, MusicTrack>>;
export type JingleTracks = Partial<Record<JingleName, JingleTrack>>;

type Channel = 'master' | 'bgm' | 'se';
type Settings = Record<Channel, number> & { muted: boolean };
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

interface ActiveVoice {
  source: AudioBufferSourceNode;
  fade: GainNode;
  startTime: number;
}

interface LoopState {
  generation: number;
  buffer: AudioBuffer;
  track: MusicTrack;
  effectiveFade: number;
  loopStep: number;
  nextStartTime: number;
  tailEndTime: number;
}

interface ActiveJingle {
  name: JingleName;
  id: number;
  source?: AudioBufferSourceNode;
  gain?: GainNode;
}

const key = 'necromance.audio.v1';
const defaults: Settings = { master: 100, bgm: 100, se: 100, muted: false };

const TRANSITION_FADE = 0.5;
const DUCK_GAIN = 0.3;
const DUCK_FADE = 0.3;
const LOOP_LOOKAHEAD = 0.5;
const MIN_LOOP_STEP = 0.25;
const MIN_TIMER_MS = 50;

// Decoded AudioBuffer cache limits: up to 2 recent BGM scenes + 2 jingles + 6 effects.
const MAX_CACHED_MUSIC_BUFFERS = 2;
const MAX_CACHED_JINGLE_BUFFERS = 2;

const audioBaseUrl = (typeof import.meta !== 'undefined' && import.meta.env
  ? import.meta.env.BASE_URL
  : undefined) ?? '/';

const audioUrl = (file: string) => `${audioBaseUrl}audio/${file}`;

export const defaultMusicTracks: MusicTracks = {
  home: { url: audioUrl('bgm-home.m4a'), gain: 0.58, loopFade: 2.0 },
  explore: { url: audioUrl('bgm-explore.m4a'), gain: 0.68, loopFade: 1.5 },
  exploreRegion: { url: audioUrl('bgm-explore-region.m4a'), gain: 0.66, loopFade: 1.5 },
  exploreDepth: { url: audioUrl('bgm-explore-depth.m4a'), gain: 0.65, loopFade: 1.5 },
  battle: { url: audioUrl('bgm-battle.m4a'), gain: 0.68, loopFade: 1.5 },
  battleArea: { url: audioUrl('bgm-battle-area.m4a'), gain: 0.70, loopFade: 1.5 },
  battleRegion: { url: audioUrl('bgm-battle-region.m4a'), gain: 0.66, loopFade: 1.5 },
  battleDepth: { url: audioUrl('bgm-battle-depth.m4a'), gain: 0.69, loopFade: 1.5 },
};

export const defaultJingleTracks: JingleTracks = {
  victory: { url: audioUrl('jingle-victory.m4a'), gain: 0.60 },
  defeat: { url: audioUrl('jingle-defeat.m4a'), gain: 0.91 },
};

export const effectGains = {
  'necromance-success': 0.32, 'necromance-failure': 0.29,
  'break-success': 0.36, 'omen-warning': 0.12, 'berserk-start': 0.32,
  'drop-magic': 0.23, 'drop-rare': 0.26, 'drop-epic': 0.30, 'drop-unique': 0.36,
  'demon-transform': 0.37, 'level-up': 0.32, 'chest-open': 0.27, 'job-unlock': 0.14,
};
export type EffectName = keyof typeof effectGains;

// Count the roll even when automatic dismantling consumed the item.
export function resultEffect({ unlocked, binding, pickup, drops = [], leveled }: {
  unlocked?: boolean;
  binding?: boolean;
  pickup?: boolean;
  drops?: readonly { item: { rarity: string } }[];
  leveled?: boolean;
}): EffectName | undefined {
  if (unlocked) return 'job-unlock';
  if (binding !== undefined) return binding ? 'necromance-success' : 'necromance-failure';
  const rarities = new Set(drops.map(drop => drop.item.rarity));
  if (rarities.has('FLOOR_UNIQUE')) return 'drop-unique';
  if (rarities.has('EPIC')) return 'drop-epic';
  if (leveled) return 'level-up';
  if (rarities.has('RARE')) return 'drop-rare';
  if (rarities.has('MAGIC')) return 'drop-magic';
  if (pickup) return 'chest-open';
}

function normalize(value: Partial<Settings>): Settings {
  const volume = (n?: number) => typeof n === 'number' && Number.isFinite(n)
    ? Math.max(0, Math.min(100, Math.round(n))) : 100;
  return { master: volume(value.master), bgm: volume(value.bgm), se: volume(value.se), muted: value.muted === true };
}

function rememberBuffer(cache: Map<string, AudioBuffer>, url: string, buffer: AudioBuffer, maxEntries: number) {
  cache.delete(url);
  cache.set(url, buffer);
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export class GameAudio {
  private preferences = defaults;
  private current?: MusicScene;
  private context?: AudioContext;
  private buses?: { bgm: GainNode; bgmDuck: GainNode; se: GainNode };
  private generation = 0;
  private readonly activeVoices = new Set<ActiveVoice>();
  private loopState?: LoopState;
  private loopTimer?: ReturnType<typeof setTimeout>;
  private readonly musicBuffers = new Map<string, AudioBuffer>();
  private readonly jingleBuffers = new Map<string, AudioBuffer>();
  private readonly effectBuffers = new Map<string, AudioBuffer>();
  private readonly effects = new Set<AudioBufferSourceNode>();
  private effectGeneration = 0;
  private activeJingle?: ActiveJingle;
  private jingleSeq = 0;
  private ducked = false;

  constructor(
    private readonly tracks: MusicTracks = {},
    private readonly jingles: JingleTracks = {},
    private readonly storage: () => StorageAccess = () => localStorage,
  ) {
    try { this.preferences = normalize(JSON.parse(storage().getItem(key) ?? '{}')); }
    catch { /* Storage may be unavailable or corrupted. */ }
  }

  get settings(): Readonly<Settings> { return this.preferences; }
  get scene() { return this.current; }

  gain(channel: 'bgm' | 'se') {
    const p = this.preferences;
    return p.muted ? 0 : p.master * p[channel] / 10000;
  }

  update(change: Partial<Settings>) {
    const wasMuted = this.preferences.muted;
    this.preferences = normalize({ ...this.preferences, ...change });
    this.applyVolumes();
    if (this.preferences.muted && !wasMuted) {
      this.stopMusicAndCancelLoop();
      this.stopActiveJingle(true);
      this.effectGeneration++;
      for (const source of this.effects) source.stop();
      this.effects.clear();
    } else if (!this.preferences.muted && wasMuted && this.current && this.context && !this.loopState) {
      void this.transition();
    }
    try { this.storage().setItem(key, JSON.stringify(this.preferences)); }
    catch { /* Keep the in-memory settings. */ }
  }

  private applyVolumes() {
    if (!this.buses) return;
    this.buses.se.gain.value = this.gain('se');
    this.buses.bgm.gain.value = this.gain('bgm');
  }

  unlock = () => {
    try {
      if (!this.context || this.context.state === 'closed') {
        const context = new AudioContext();
        const buses = {
          bgm: context.createGain(),
          bgmDuck: context.createGain(),
          se: context.createGain(),
        };
        buses.bgmDuck.gain.value = 1;
        buses.bgmDuck.connect(buses.bgm);
        buses.bgm.connect(context.destination);
        buses.se.connect(context.destination);
        this.context = context;
        this.buses = buses;
        this.musicBuffers.clear();
        this.jingleBuffers.clear();
        this.effectBuffers.clear();
        this.effects.clear();
        this.activeVoices.clear();
        this.loopState = undefined;
        this.clearLoopTimer();
        this.activeJingle = undefined;
        this.ducked = false;
        this.applyVolumes();
        void this.transition();
      } else {
        this.ensureLoopScheduled();
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
    } catch { /* Retry on a subsequent gesture. */ }
  };

  handleVisibilityChange = () => {
    if (typeof document === 'undefined' || document.hidden) return;
    if (this.context && this.context.state === 'suspended') {
      void this.context.resume().catch(() => {});
    }
    this.ensureLoopScheduled();
  };

  setScene(scene: MusicScene) {
    if (scene === this.current) return;
    this.current = scene;
    void this.transition();
  }

  private clearLoopTimer() {
    if (this.loopTimer !== undefined) {
      clearTimeout(this.loopTimer);
      this.loopTimer = undefined;
    }
  }

  private stopMusicAndCancelLoop() {
    ++this.generation;
    this.clearLoopTimer();
    this.loopState = undefined;
    this.fadeOutActiveVoices();
  }

  private fadeOutActiveVoices() {
    const context = this.context;
    if (!context || this.activeVoices.size === 0) return;
    const now = context.currentTime;
    const voices = [...this.activeVoices];
    this.activeVoices.clear();
    for (const voice of voices) {
      try {
        voice.fade.gain.cancelScheduledValues(now);
        if (voice.startTime > now) {
          voice.fade.gain.setValueAtTime(0, now);
          voice.source.stop(now);
        } else {
          const level = voice.fade.gain.value;
          voice.fade.gain.setValueAtTime(level, now);
          voice.fade.gain.linearRampToValueAtTime(0, now + TRANSITION_FADE);
          voice.source.stop(now + TRANSITION_FADE);
        }
      } catch { /* Voice may already have ended. */ }
    }
  }

  private setDucking(target: number, fadeSeconds = DUCK_FADE) {
    const context = this.context;
    const duck = this.buses?.bgmDuck;
    if (!context || !duck) return;
    const now = context.currentTime;
    const level = duck.gain.value;
    duck.gain.cancelScheduledValues(now);
    duck.gain.setValueAtTime(level, now);
    if (fadeSeconds > 0) {
      duck.gain.linearRampToValueAtTime(target, now + fadeSeconds);
    } else {
      duck.gain.setValueAtTime(target, now);
    }
    this.ducked = target < 1;
  }

  private stopActiveJingle(releaseDuck: boolean) {
    const current = this.activeJingle;
    ++this.jingleSeq;
    this.activeJingle = undefined;
    if (current?.source && this.context) {
      try { current.source.stop(this.context.currentTime); } catch { /* Already stopped. */ }
    }
    if (releaseDuck && this.ducked) {
      this.setDucking(1, 0);
    }
  }

  private computeLoopParams(duration: number, requestedFade: number) {
    if (!Number.isFinite(duration) || duration <= 0) return undefined;
    const fade = Number.isFinite(requestedFade) && requestedFade > 0 ? requestedFade : 0;
    // Clamp crossfade when duration <= 2 * loopFade so fade-in and fade-out never overlap.
    const effectiveFade = duration >= fade * 2 ? fade : Math.max(0, duration * 0.25);
    const loopStep = duration - effectiveFade;
    const canLoop = loopStep >= MIN_LOOP_STEP;
    return { effectiveFade: canLoop ? effectiveFade : 0, loopStep, canLoop };
  }

  private startMusicVoice(
    context: AudioContext,
    buffer: AudioBuffer,
    track: MusicTrack,
    startTime: number,
    fadeInSeconds: number,
    effectiveFade: number,
    canLoop: boolean,
  ) {
    if (!this.buses) return;
    const source = context.createBufferSource();
    const fade = context.createGain();
    source.buffer = buffer;
    source.loop = false;
    source.connect(fade).connect(this.buses.bgmDuck);

    const targetGain = Math.max(0, track.gain);
    const safeFadeIn = Math.min(fadeInSeconds, Math.max(0, buffer.duration - effectiveFade));
    if (safeFadeIn > 0) {
      fade.gain.setValueAtTime(0, startTime);
      fade.gain.linearRampToValueAtTime(targetGain, startTime + safeFadeIn);
    } else {
      fade.gain.setValueAtTime(targetGain, startTime);
    }

    if (canLoop && effectiveFade > 0) {
      const fadeOutStart = startTime + buffer.duration - effectiveFade;
      const endTime = startTime + buffer.duration;
      fade.gain.setValueAtTime(targetGain, fadeOutStart);
      fade.gain.linearRampToValueAtTime(0, endTime);
    }

    const voice: ActiveVoice = { source, fade, startTime };
    this.activeVoices.add(voice);
    source.onended = () => {
      this.activeVoices.delete(voice);
      source.disconnect?.();
      fade.disconnect?.();
    };
    source.start(startTime);
  }

  private armLoopTimer(context: AudioContext) {
    this.clearLoopTimer();
    const state = this.loopState;
    if (!state || state.generation !== this.generation || this.preferences.muted) return;
    if (state.loopStep < MIN_LOOP_STEP) return;

    const now = context.currentTime;
    const lookahead = Math.min(LOOP_LOOKAHEAD, state.loopStep * 0.5);
    if (now >= state.nextStartTime - lookahead) {
      this.scheduleNextLoop(context);
      return;
    }

    const delayMs = Math.max(MIN_TIMER_MS, Math.ceil((state.nextStartTime - lookahead - now) * 1000));
    this.loopTimer = setTimeout(() => {
      this.loopTimer = undefined;
      if (this.context === context) this.ensureLoopScheduled();
    }, delayMs);
  }

  private scheduleNextLoop(context: AudioContext) {
    const state = this.loopState;
    if (!state || state.generation !== this.generation || this.preferences.muted) return;

    const now = context.currentTime;
    const overdue = now > state.nextStartTime;
    const startTime = overdue ? now : state.nextStartTime;
    const fadeIn = overdue && now >= state.tailEndTime
      ? Math.min(TRANSITION_FADE, state.effectiveFade || TRANSITION_FADE)
      : state.effectiveFade;

    this.startMusicVoice(context, state.buffer, state.track, startTime, fadeIn, state.effectiveFade, true);
    state.nextStartTime = startTime + state.loopStep;
    state.tailEndTime = startTime + state.buffer.duration;
    this.armLoopTimer(context);
  }

  ensureLoopScheduled = () => {
    const context = this.context;
    const state = this.loopState;
    if (!context || !state || state.generation !== this.generation || this.preferences.muted) return;
    if (context.state === 'closed') return;
    this.armLoopTimer(context);
  };

  private async loadMusicBuffer(context: AudioContext, url: string, generation: number): Promise<AudioBuffer | undefined> {
    const cached = this.musicBuffers.get(url);
    if (cached) {
      rememberBuffer(this.musicBuffers, url, cached, MAX_CACHED_MUSIC_BUFFERS);
      return cached;
    }
    const response = await fetch(url);
    if (!response.ok || generation !== this.generation || this.context !== context) return undefined;
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (generation !== this.generation || this.context !== context) return undefined;
    rememberBuffer(this.musicBuffers, url, buffer, MAX_CACHED_MUSIC_BUFFERS);
    return buffer;
  }

  private async loadSample(context: AudioContext, url: string, cache: Map<string, AudioBuffer>, limit: number): Promise<AudioBuffer | undefined> {
    const cached = cache.get(url);
    if (cached) {
      rememberBuffer(cache, url, cached, limit);
      return cached;
    }
    const response = await fetch(url);
    if (!response.ok || this.context !== context) return undefined;
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    if (this.context !== context) return undefined;
    rememberBuffer(cache, url, buffer, limit);
    return buffer;
  }

  private async transition() {
    const generation = ++this.generation;
    this.clearLoopTimer();
    this.loopState = undefined;
    if (this.ducked) this.setDucking(1, DUCK_FADE);
    if (this.activeJingle && !this.activeJingle.source) {
      ++this.jingleSeq;
      this.activeJingle = undefined;
    }
    const context = this.context;
    if (!context || !this.buses) return;
    this.fadeOutActiveVoices();
    if (this.preferences.muted) return;
    const track = this.current && this.tracks[this.current];
    if (!track) return;
    try {
      const buffer = await this.loadMusicBuffer(context, track.url, generation);
      if (!buffer || generation !== this.generation || this.context !== context || this.preferences.muted) return;
      const params = this.computeLoopParams(buffer.duration, track.loopFade);
      if (!params) return;

      const now = context.currentTime;
      this.startMusicVoice(context, buffer, track, now, TRANSITION_FADE, params.effectiveFade, params.canLoop);
      if (params.canLoop) {
        this.loopState = {
          generation,
          buffer,
          track,
          effectiveFade: params.effectiveFade,
          loopStep: params.loopStep,
          nextStartTime: now + params.loopStep,
          tailEndTime: now + buffer.duration,
        };
        this.armLoopTimer(context);
      }
    } catch { /* Missing music must never block gameplay. */ }
  }

  async playJingle(name: JingleName): Promise<void> {
    const track = this.jingles[name];
    const context = this.context;
    const buses = this.buses;
    if (!track || !context || !buses || context.state === 'closed' || this.preferences.muted) return;
    if (this.activeJingle?.name === name) return;
    if (this.activeJingle) this.stopActiveJingle(false);
    const id = ++this.jingleSeq;
    this.activeJingle = { name, id };
    try {
      const buffer = await this.loadSample(context, track.url, this.jingleBuffers, MAX_CACHED_JINGLE_BUFFERS);
      if (!buffer || this.activeJingle?.id !== id || this.context !== context || this.preferences.muted) {
        if (this.activeJingle?.id === id) this.activeJingle = undefined;
        return;
      }
      if (!Number.isFinite(buffer.duration) || buffer.duration <= 0) {
        if (this.activeJingle?.id === id) this.activeJingle = undefined;
        return;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = Math.max(0, track.gain);
      source.connect(gain).connect(buses.bgm);
      this.activeJingle = { name, id, source, gain };
      source.onended = () => {
        source.disconnect?.();
        gain.disconnect?.();
        if (this.activeJingle?.id === id) {
          this.activeJingle = undefined;
          if (this.ducked) this.setDucking(1, DUCK_FADE);
        }
      };
      source.start(context.currentTime);
      this.setDucking(DUCK_GAIN, DUCK_FADE);
    } catch {
      if (this.activeJingle?.id === id) this.activeJingle = undefined;
    }
  }

  /** A short descending impulse, with a softer second contact. Uses the SE
   * bus so the existing volume, mute and suspension controls always apply. */
  demonPulse(delay: number, level: number, signal: AbortSignal) {
    const context = this.context, bus = this.buses?.se;
    if (!bus || !this.gain('se') || context?.state !== 'running' || signal.aborted) return;
    try {
      const start = context.currentTime + Math.max(0, delay);
      for (const offset of [0, .068]) {
        const at = start + offset;
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.frequency.setValueAtTime(offset ? 112 : 160, at);
        oscillator.frequency.exponentialRampToValueAtTime(45, at + .104);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(offset ? level * .42 : level, at + .007);
        gain.gain.exponentialRampToValueAtTime(.0001, at + .134);
        oscillator.connect(gain).connect(bus);
        const stop = () => oscillator.stop();
        signal.addEventListener('abort', stop, {once:true});
        oscillator.onended = () => {
          signal.removeEventListener('abort', stop);
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(at);
        oscillator.stop(at + .14);
      }
    } catch { /* The visual timeline is independent of Web Audio. */ }
  }


  async playEffect(name: EffectName, delay = 0, signal?: AbortSignal) {
    const context = this.context;
    const bus = this.buses?.se;
    if (!bus || !this.gain('se') || context?.state !== 'running') return;
    const generation = this.effectGeneration;
    const start = context.currentTime + delay;
    try {
      const buffer = await this.loadSample(context, audioUrl(`se-${name}.m4a`), this.effectBuffers, 6);
      if (signal?.aborted || !buffer || generation !== this.effectGeneration || context !== this.context ||
          !this.gain('se') || context.state !== 'running') return;
      // Skip the missed lead-in on a cold decode to preserve the impact anchor.
      const late = signal ? Math.max(0, context.currentTime - start) : 0;
      if (signal && late >= buffer.duration) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = effectGains[name];
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(bus);
      const stop = () => source.stop();
      signal?.addEventListener('abort', stop, {once:true});
      source.onended = () => {
        signal?.removeEventListener('abort', stop);
        this.effects.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      if (signal) source.start(Math.max(start, context.currentTime), late);
      else source.start(Math.max(start, context.currentTime));
      this.effects.add(source);
    } catch { /* Optional samples must never block gameplay. */ }
  }

  playCue(cue: NecromanceCue, save?: NecromanceSave) {
    const context = this.context;
    if (this.buses && this.gain('se') > 0 && context?.state === 'running') {
      try {
        // Replace the synthetic interrupt accent so the break has a single attack.
        if (cue.kind === 'interrupt' && cue.detail === 'BOSS_INTENT_BROKEN') return this.playEffect('break-success');
        if (cue.kind === 'tell') return this.playEffect('omen-warning');
        if (cue.kind === 'status' && /^BOSS_FRENZY:\d+$/.test(cue.detail ?? '')) return this.playEffect('berserk-start');
        if (cue.kind === 'form' && cue.detail === 'ACTIVE') return this.playEffect('demon-transform');
        const isDemonActive = save?.combat?.control?.form?.state.kind === 'ACTIVE';
        const isHero = cue.actorId === 'protagonist' || (save && cue.actorId === save.identity.protagonistId);
        let frequency: readonly [number, number] | undefined;
        let waveform: OscillatorType = cue.kind === 'hit' ? 'triangle' : 'sine';
        let duration = 0.17;
        let ramp = 0.13;

        if (cue.abilityId === 'NRA_DEMON_STRIKE' || (isHero && isDemonActive && cue.kind === 'hit')) {
          frequency = [98, 49];
          waveform = 'sawtooth';
          duration = 0.14;
          ramp = 0.11;
        } else if (cue.abilityId === 'NRA_DEMON_AWAKEN') {
          frequency = [196, 392];
          waveform = 'sawtooth';
          duration = 0.14;
          ramp = 0.11;
        } else if (cue.abilityId === 'NRA_HERO_BREAK' || cue.abilityId === 'NRA_RESONANCE') {
          frequency = [123, 62];
          waveform = 'triangle';
          duration = 0.12;
          ramp = 0.10;
        } else if (cue.abilityId === 'NRA_WEAPON_APPLICATION') {
          frequency = [185, 110];
          waveform = 'triangle';
          duration = 0.10;
          ramp = 0.08;
        } else {
          frequency = tones[cue.kind as keyof typeof tones];
          waveform = cue.kind === 'hit' ? 'triangle' : 'sine';
          duration = 0.17;
          ramp = 0.13;
        }

        if (frequency) {
          const start = context.currentTime;
          const oscillator = context.createOscillator(), gain = context.createGain();
          oscillator.type = waveform;
          oscillator.frequency.setValueAtTime(frequency[0], start);
          oscillator.frequency.exponentialRampToValueAtTime(frequency[1], start + ramp);
          gain.gain.setValueAtTime(.0001, start);
          gain.gain.exponentialRampToValueAtTime(.075, start + .018);
          gain.gain.exponentialRampToValueAtTime(.0001, start + duration - 0.01);
          oscillator.connect(gain).connect(this.buses.se);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
          oscillator.start(start);
          oscillator.stop(start + duration);
        }
      } catch { /* Unsupported audio does not affect the committed action. */ }
    }
  }
}

export const tones = { hit: [120, 64], guard: [262, 196], support: [392, 523], bind: [294, 185], interrupt: [220, 155],
  tell: [105, 135], form: [196, 294], status: [155, 123], contribution: [330, 440] } as const;

export const gameAudio = new GameAudio(defaultMusicTracks, defaultJingleTracks);

if (typeof window !== 'undefined') {
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    window.addEventListener(event, gameAudio.unlock, true);
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', gameAudio.handleVisibilityChange);
}
