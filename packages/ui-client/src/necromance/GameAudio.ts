import type { NecromanceCue } from '@necromance/cardinal-engine';
import type { NecromanceSave } from '@necromance/core-runtime';

export type MusicScene = 'home' | 'explore' | 'exploreRegion' | 'exploreDepth'
  | 'battle' | 'battleArea' | 'battleRegion' | 'battleDepth';
type Tracks = Partial<Record<MusicScene, string>>;
type Channel = 'master' | 'bgm' | 'se';
type Settings = Record<Channel, number> & { muted: boolean };
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
const key = 'necromance.audio.v1';
const defaults: Settings = { master: 100, bgm: 100, se: 100, muted: false };

function normalize(value: Partial<Settings>): Settings {
  const volume = (n?: number) => typeof n === 'number' && Number.isFinite(n)
    ? Math.max(0, Math.min(100, Math.round(n))) : 100;
  return { master: volume(value.master), bgm: volume(value.bgm), se: volume(value.se), muted: value.muted === true };
}

export class GameAudio {
  private preferences = defaults;
  private current?: MusicScene;
  private context?: AudioContext;
  private buses?: Record<'bgm' | 'se', GainNode>;
  private generation = 0;
  private playing?: { source: AudioBufferSourceNode; fade: GainNode };

  constructor(private readonly tracks: Tracks = {}, private readonly storage: () => StorageAccess = () => localStorage) {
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
    this.preferences = normalize({ ...this.preferences, ...change });
    this.applyVolumes();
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
        const buses = { bgm: context.createGain(), se: context.createGain() };
        buses.bgm.connect(context.destination);
        buses.se.connect(context.destination);
        this.context = context;
        this.buses = buses;
        this.applyVolumes();
        void this.transition();
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
    } catch { /* Retry on a subsequent gesture. */ }
  };

  setScene(scene: MusicScene) {
    if (scene === this.current) return;
    this.current = scene;
    void this.transition();
  }

  private async transition() {
    const generation = ++this.generation;
    const context = this.context;
    if (!context || !this.buses) return;
    const url = this.current && this.tracks[this.current];
    const seconds = 0.5;
    try {
      const old = this.playing;
      if (old) {
        this.playing = undefined;
        const now = context.currentTime;
        const level = old.fade.gain.value;
        old.fade.gain.cancelScheduledValues(now);
        old.fade.gain.setValueAtTime(level, now);
        old.fade.gain.linearRampToValueAtTime(0, now + seconds);
        old.source.stop(now + seconds);
      }
      if (!url) return;
      const response = await fetch(url);
      if (!response.ok || generation !== this.generation) return;
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (generation !== this.generation) return;
      const source = context.createBufferSource(), fade = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(fade).connect(this.buses.bgm);
      source.onended = () => { source.disconnect(); fade.disconnect(); };
      const now = context.currentTime;
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(1, now + seconds);
      source.start(now);
      this.playing = { source, fade };
    } catch { /* Missing music must never block gameplay. */ }
  }

  playCue(cue: NecromanceCue, save?: NecromanceSave) {
    const context = this.context;
    if (this.buses && this.gain('se') > 0 && context?.state === 'running') {
      try {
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

export const gameAudio = new GameAudio();

if (typeof window !== 'undefined') {
  for (const event of ['pointerdown', 'pointerup', 'keydown', 'click']) {
    window.addEventListener(event, gameAudio.unlock, true);
  }
}
