import { expect, test } from '@playwright/test';
import { battleMusic } from '../src/necromance/OpeningAudio.js';
import {
  GameAudio,
  effectGains, resultEffect,
  defaultJingleTracks,
  defaultMusicTracks,
  type MusicScene,
} from '../src/necromance/GameAudio.js';
import { route, start, tab } from './cycle-test-driver.js';

interface RampCall {
  level: number;
  time: number;
}

interface ValueCall {
  level: number;
  time: number;
}

interface MockGain {
  id: number;
  connectedTo: unknown[];
  disconnected: boolean;
  connect: (target: unknown) => unknown;
  disconnect: () => void;
  gain: {
    value: number;
    cancelledAt: number[];
    values: ValueCall[];
    ramps: RampCall[];
    cancelScheduledValues: (time: number) => void;
    setValueAtTime: (level: number, time: number) => void;
    linearRampToValueAtTime: (level: number, time: number) => void;
    exponentialRampToValueAtTime: (level: number, time: number) => void;
  };
}

interface MockSource {
  buffer: { label: string; duration: number } | null;
  loop: boolean;
  connectedTo: MockGain | null;
  startedAt: number[];
  stoppedAt: number[];
  disconnected: boolean;
  onended?: () => void;
  connect: (node: MockGain) => MockGain;
  disconnect: () => void;
  start: (time?: number) => void;
  stop: (time?: number) => void;
}

function createMockAudioEnv(durations: Record<string, number> = {}) {
  const gains: MockGain[] = [];
  const sources: MockSource[] = [];
  let latestContext: MockAudioContext | undefined;

  class MockAudioContext {
    state: AudioContextState = 'running';
    currentTime = 10;
    destination = { kind: 'destination' };

    constructor() {
      latestContext = this;
    }

    resume() {
      this.state = 'running';
      return Promise.resolve();
    }

    createGain() {
      const node: MockGain = {
        id: gains.length,
        connectedTo: [],
        disconnected: false,
        connect(target: unknown) {
          this.connectedTo.push(target);
          return target;
        },
        disconnect() {
          this.disconnected = true;
        },
        gain: {
          value: 1,
          cancelledAt: [],
          values: [],
          ramps: [],
          cancelScheduledValues(time: number) {
            this.cancelledAt.push(time);
          },
          setValueAtTime(level: number, time: number) {
            this.values.push({ level, time });
            this.value = level;
          },
          linearRampToValueAtTime(level: number, time: number) {
            this.ramps.push({ level, time });
            this.value = level;
          },
          exponentialRampToValueAtTime(level: number, time: number) {
            this.ramps.push({ level, time });
            this.value = level;
          },
        },
      };
      gains.push(node);
      return node;
    }

    decodeAudioData(buffer: ArrayBuffer) {
      const label = new TextDecoder().decode(buffer);
      return Promise.resolve({ label, duration: durations[label] ?? 12 });
    }

    createBufferSource() {
      const source: MockSource = {
        buffer: null,
        loop: false,
        connectedTo: null,
        startedAt: [],
        stoppedAt: [],
        disconnected: false,
        connect(node: MockGain) {
          this.connectedTo = node;
          return node;
        },
        disconnect() {
          this.disconnected = true;
        },
        start(time = 0) {
          this.startedAt.push(time);
        },
        stop(time = 0) {
          this.stoppedAt.push(time);
        },
      };
      sources.push(source);
      return source;
    }
  }

  return {
    MockAudioContext,
    gains,
    sources,
    context: () => latestContext!,
  };
}

test('volume, mute and storage survive reconstruction independently of the save', () => {
  const values = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  const audio = new GameAudio({}, {}, storage);
  expect(audio.gain('se')).toBe(1);
  audio.update({ master: 50, bgm: 30, se: 80, muted: true });
  const restored = new GameAudio({}, {}, storage);
  expect(restored.gain('se')).toBe(0);
  expect(restored.gain('bgm')).toBe(0);
  restored.update({ muted: false });
  expect(restored.gain('bgm')).toBe(0.15);
  expect(restored.gain('se')).toBe(0.4);
  restored.update({ master: 150, bgm: -5 });
  expect(restored.settings).toMatchObject({ master: 100, bgm: 0 });
});

test('all scenes can change before unlock without tracks or storage', () => {
  const audio = new GameAudio({}, {}, () => { throw Error('unavailable'); });
  audio.update({ muted: true });
  const scenes: MusicScene[] = ['home', 'explore', 'battle', 'battleArea', 'exploreRegion',
    'battleRegion', 'exploreDepth', 'battleDepth', 'home'];
  for (const scene of scenes) {
    audio.setScene(scene);
    audio.setScene(scene);
    expect(audio.scene).toBe(scene);
  }
});

test('default track and jingle catalog defines all scenes and loads safely in Node', () => {
  expect(defaultMusicTracks.home).toEqual({ url: '/audio/bgm-home.m4a', gain: 0.58, loopFade: 2.0 });
  expect(defaultMusicTracks.explore).toEqual({ url: '/audio/bgm-explore.m4a', gain: 0.68, loopFade: 1.5 });
  expect(defaultMusicTracks.exploreRegion).toEqual({ url: '/audio/bgm-explore-region.m4a', gain: 0.66, loopFade: 1.5 });
  expect(defaultMusicTracks.exploreDepth).toEqual({ url: '/audio/bgm-explore-depth.m4a', gain: 0.65, loopFade: 1.5 });
  expect(defaultMusicTracks.battle).toEqual({ url: '/audio/bgm-battle.m4a', gain: 0.68, loopFade: 1.5 });
  expect(defaultMusicTracks.battleArea).toEqual({ url: '/audio/bgm-battle-area.m4a', gain: 0.70, loopFade: 1.5 });
  expect(defaultMusicTracks.battleRegion).toEqual({ url: '/audio/bgm-battle-region.m4a', gain: 0.66, loopFade: 1.5 });
  expect(defaultMusicTracks.battleDepth).toEqual({ url: '/audio/bgm-battle-depth.m4a', gain: 0.69, loopFade: 1.5 });
  expect(defaultJingleTracks.victory).toEqual({ url: '/audio/jingle-victory.m4a', gain: 0.60 });
  expect(defaultJingleTracks.defeat).toEqual({ url: '/audio/jingle-defeat.m4a', gain: 0.91 });
});

test('a fresh game unlocks battle SE and tracks the displayed scene', async ({ page }) => {
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      document.documentElement.dataset.oscillator = this.state;
      return create.call(this);
    };
  });
  await start(page);
  const root = page.locator('#nb-opening');
  await expect(root).toHaveAttribute('data-music-scene', 'home');
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await expect(root).toHaveAttribute('data-music-scene', 'explore');
  await route(page, 'board-wolf');
  await expect(root).toHaveAttribute('data-music-scene', 'battle');
  await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-oscillator', 'running');
});

test('session audio controls persist after reload', async ({ page }) => {
  await start(page);
  await page.locator('[data-session-settings]').click();
  const sliders = page.locator('[data-volume]');
  for (let i = 0; i < 3; ++i) await sliders.nth(i).fill(String(20 + i));
  await page.locator('[data-mute]').check();
  await page.locator('[data-resume-session]').click();
  await page.reload();
  await page.locator('[data-session-settings]').click();
  for (let i = 0; i < 3; ++i) await expect(sliders.nth(i)).toHaveValue(String(20 + i));
  await expect(page.locator('[data-mute]')).toBeChecked();
});

test('battle music follows registered bosses and the opening guardian', () => {
  expect(battleMusic('NBO_ENCOUNTER_FIRST')).toBe('battle');
  expect(battleMusic('NBO_ENCOUNTER_GUARDIAN')).toBe('battleArea');
  expect(battleMusic('ENC_RTR01_BOSS')).toBe('battleArea');
  expect(battleMusic('ENC_RTR07_BOSS')).toBe('battleRegion');
  expect(battleMusic('ENC_DA_DEPTH_3_SUCCESSOR')).toBe('battleDepth');
});

test('lazy music ignores stale loads and fades only the current track', async () => {
  const requests: string[] = [];
  const blocked = Promise.withResolvers<Response>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const env = createMockAudioEnv({ slow: 12, fast: 12 });
  let audio: GameAudio | undefined;
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => {
      requests.push(String(url));
      return url === 'slow' ? blocked.promise : new Response(String(url));
    };
    audio = new GameAudio({
      home: { url: 'slow', gain: 0.58, loopFade: 2.0 },
      battle: { url: 'fast', gain: 0.68, loopFade: 1.5 },
    });
    audio.setScene('home');
    expect(requests).toEqual([]);
    audio.unlock();
    audio.setScene('battle');
    audio.setScene('battle');
    await expect.poll(() => env.sources.map(s => s.buffer?.label)).toEqual(['fast']);
    blocked.resolve(new Response('slow'));
    await new Promise(resolve => setTimeout(resolve, 0));
    audio.setScene('explore');
    expect(requests).toEqual(['slow', 'fast']);
    expect(env.sources.map(s => s.buffer?.label)).toEqual(['fast']);
    expect(env.sources[0].loop).toBe(false);
    // Initial fade-in uses track gain (0.68), loop fade-out scheduled to 0 at end, then scene transition fades to 0 at 10.5.
    expect(env.sources[0].connectedTo?.gain.ramps).toEqual([
      { level: 0.68, time: 10.5 },
      { level: 0, time: 22 },
      { level: 0, time: 10.5 },
    ]);
    expect(env.sources[0].stoppedAt).toEqual([10.5]);
  } finally {
    audio?.update({ muted: true });
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('per-track gain drives fade target, crossfade loop starts at end minus loopFade, and overdue recovery reschedules', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const env = createMockAudioEnv({ home: 12 });
  let audio: GameAudio | undefined;
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => new Response(String(url));
    audio = new GameAudio({
      home: { url: 'home', gain: 0.58, loopFade: 2.0 },
    });
    audio.setScene('home');
    audio.unlock();
    await expect.poll(() => env.sources.length).toBe(1);

    const first = env.sources[0];
    expect(first.loop).toBe(false);
    expect(first.startedAt).toEqual([10]);
    expect(first.connectedTo?.gain.ramps).toEqual([
      { level: 0.58, time: 10.5 },
      { level: 0, time: 22 },
    ]);
    // Voice fade connects to bgmDuck (gains[1]), which connects to bgm bus (gains[0]).
    expect(first.connectedTo?.connectedTo).toEqual([env.gains[1]]);
    expect(env.gains[1].connectedTo).toEqual([env.gains[0]]);

    // Advance clock to end - loopFade - lookahead (22 - 2 - 0.5 = 19.5) and trigger scheduler.
    env.context().currentTime = 19.5;
    audio.ensureLoopScheduled();
    expect(env.sources.length).toBe(2);

    const second = env.sources[1];
    expect(second.loop).toBe(false);
    // Scheduled exactly at end - loopFade = 10 + 12 - 2 = 20.
    expect(second.startedAt).toEqual([20]);
    expect(second.connectedTo?.gain.ramps).toEqual([
      { level: 0.58, time: 22 },
      { level: 0, time: 32 },
    ]);

    // Simulate background throttling past second voice end (t = 40 > 32) and recovery on unlock.
    env.context().currentTime = 40;
    audio.unlock();
    expect(env.sources.length).toBe(3);
    expect(env.sources[2].startedAt).toEqual([40]);
    expect(env.sources[2].connectedTo?.gain.ramps[0]).toEqual({ level: 0.58, time: 40.5 });
  } finally {
    audio?.update({ muted: true });
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('scene transition and mute cancel loop reservations and stop all active voices', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  const env = createMockAudioEnv({ home: 1.0, battle: 10 });
  let audio: GameAudio | undefined;
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => {
      requests.push(String(url));
      return new Response(String(url));
    };
    audio = new GameAudio({
      home: { url: 'home', gain: 0.58, loopFade: 0.2 },
      battle: { url: 'battle', gain: 0.68, loopFade: 1.5 },
    });
    audio.setScene('home');
    audio.unlock();
    await expect.poll(() => env.sources.length).toBe(1);

    // Advance into lookahead so a 2nd voice of home is pre-scheduled at 10.8 (while currentTime = 10.6).
    env.context().currentTime = 10.6;
    audio.ensureLoopScheduled();
    expect(env.sources.length).toBe(2);
    expect(env.sources[1].startedAt).toEqual([10.8]);

    // Transition to battle: playing voice fades out to 11.1, future pre-scheduled voice stops immediately at 10.6.
    audio.setScene('battle');
    await expect.poll(() => env.sources.length).toBe(3);
    expect(env.sources[0].stoppedAt).toEqual([11.1]);
    expect(env.sources[1].stoppedAt).toEqual([10.6]);
    expect(env.sources[2].buffer?.label).toBe('battle');

    // Wait beyond home's loop interval; old home loop must never spawn another voice.
    await new Promise(resolve => setTimeout(resolve, 120));
    expect(env.sources.map(s => s.buffer?.label)).toEqual(['home', 'home', 'battle']);

    // Mute cancels active battle voice and loop; unmuting resumes battle from buffer cache without re-fetch.
    audio.update({ muted: true });
    expect(env.gains[0].gain.value).toBe(0);
    expect(env.sources[2].stoppedAt).toEqual([11.1]);
    audio.update({ muted: false });
    await expect.poll(() => env.sources.length).toBe(4);
    expect(env.sources[3].buffer?.label).toBe('battle');
    expect(requests).toEqual(['home', 'battle']);
  } finally {
    audio?.update({ muted: true });
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('decoded BGM cache keeps two recent scenes and guards abnormally short buffers', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  const env = createMockAudioEnv({ a: 10, b: 10, c: 10, tiny: 0.1, short: 1.0 });
  let audio: GameAudio | undefined;
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => {
      requests.push(String(url));
      return new Response(String(url));
    };
    audio = new GameAudio({
      home: { url: 'a', gain: 0.58, loopFade: 2.0 },
      explore: { url: 'b', gain: 0.68, loopFade: 1.5 },
      battle: { url: 'c', gain: 0.68, loopFade: 1.5 },
      battleArea: { url: 'tiny', gain: 0.70, loopFade: 2.0 },
      battleRegion: { url: 'short', gain: 0.66, loopFade: 2.0 },
    });
    audio.setScene('home');
    audio.unlock();
    await expect.poll(() => env.sources.length).toBe(1);
    audio.setScene('explore');
    await expect.poll(() => env.sources.length).toBe(2);
    // Revisit home -> cached, no re-fetch.
    audio.setScene('home');
    await expect.poll(() => env.sources.length).toBe(3);
    expect(requests).toEqual(['a', 'b']);
    // Visit battle -> evicts explore (LRU), keeps home & battle.
    audio.setScene('battle');
    await expect.poll(() => env.sources.length).toBe(4);
    // Revisit explore -> must fetch again.
    audio.setScene('explore');
    await expect.poll(() => env.sources.length).toBe(5);
    expect(requests).toEqual(['a', 'b', 'c', 'b']);

    // Ultra-short buffer (0.1s < loopFade 2.0s) plays once without looping or runaway timers.
    audio.setScene('battleArea');
    await expect.poll(() => env.sources.length).toBe(6);
    env.context().currentTime = 20;
    audio.ensureLoopScheduled();
    expect(env.sources.length).toBe(6);

    // Short buffer <= loopFade (1.0s <= 2.0s) clamps fade safely so loopStep remains positive.
    audio.setScene('battleRegion');
    await expect.poll(() => env.sources.length).toBe(7);
    // effectiveFade = 0.25, loopStep = 0.75 -> next start at 20.75 (not <= 20).
    env.context().currentTime = 20.5;
    audio.ensureLoopScheduled();
    expect(env.sources.length).toBe(8);
    expect(env.sources[7].startedAt).toEqual([20.75]);
  } finally {
    audio?.update({ muted: true });
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('jingle prevents duplicate play, ducks BGM to 0.3, restores on end or scene transition, and leaves no ducking on failure', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const requests: string[] = [];
  let failDefeat = true;
  const env = createMockAudioEnv({ home: 12, explore: 12, victory: 11.8, defeat: 12.0 });
  let audio: GameAudio | undefined;
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => {
      requests.push(String(url));
      if (url === 'defeat' && failDefeat) return new Response(null, { status: 404 });
      return new Response(String(url));
    };
    audio = new GameAudio(
      {
        home: { url: 'home', gain: 0.58, loopFade: 2.0 },
        explore: { url: 'explore', gain: 0.68, loopFade: 1.5 },
      },
      {
        victory: { url: 'victory', gain: 0.60 },
        defeat: { url: 'defeat', gain: 0.91 },
      },
    );
    audio.setScene('home');
    audio.unlock();
    await expect.poll(() => env.sources.length).toBe(1);

    const bgmBus = env.gains[0];
    const bgmDuck = env.gains[1];

    // Duplicate playJingle while fetching and while playing is ignored.
    const firstPlay = audio.playJingle('victory');
    const dupWhileLoading = audio.playJingle('victory');
    await Promise.all([firstPlay, dupWhileLoading]);
    await audio.playJingle('victory');

    expect(requests).toEqual(['home', 'victory']);
    expect(env.sources.length).toBe(2);
    const jingleSource = env.sources[1];
    expect(jingleSource.buffer?.label).toBe('victory');
    // Jingle routes directly to bgmBus (bypassing bgmDuck) with its track gain.
    expect(jingleSource.connectedTo?.gain.value).toBe(0.60);
    expect(jingleSource.connectedTo?.connectedTo).toEqual([bgmBus]);
    expect(bgmDuck.gain.ramps).toEqual([{ level: 0.3, time: 10.3 }]);

    // Ending the jingle restores bgmDuck to 1.0 over 0.3s.
    env.context().currentTime = 21.8;
    jingleSource.onended?.();
    expect(bgmDuck.gain.ramps).toEqual([
      { level: 0.3, time: 10.3 },
      { level: 1, time: 22.1 },
    ]);

    // Replaying victory uses cached buffer (no re-fetch), and interrupting scene transition releases ducking.
    env.context().currentTime = 25;
    await audio.playJingle('victory');
    expect(requests).toEqual(['home', 'victory']);
    expect(env.sources.length).toBe(3);
    expect(bgmDuck.gain.ramps.at(-1)).toEqual({ level: 0.3, time: 25.3 });

    env.context().currentTime = 27;
    audio.setScene('explore');
    expect(bgmDuck.gain.ramps.at(-1)).toEqual({ level: 1, time: 27.3 });
    await expect.poll(() => env.sources.length).toBe(4);
    // When the interrupted jingle ends later, it does not add another redundant ramp.
    env.sources[2].onended?.();
    expect(bgmDuck.gain.ramps.at(-1)).toEqual({ level: 1, time: 27.3 });

    // Missing jingle (404) continues silently and does not duck BGM.
    const rampsBefore404 = bgmDuck.gain.ramps.length;
    await audio.playJingle('defeat');
    expect(bgmDuck.gain.ramps.length).toBe(rampsBefore404);
    expect(env.sources.length).toBe(4);

    // Once available, defeat jingle plays cleanly with its configured gain (0.91).
    failDefeat = false;
    await audio.playJingle('defeat');
    expect(env.sources.length).toBe(5);
    expect(env.sources[4].connectedTo?.gain.value).toBe(0.91);
    expect(bgmDuck.gain.ramps.at(-1)).toEqual({ level: 0.3, time: 27.3 });
  } finally {
    audio?.update({ muted: true });
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('missing audio assets (404) stay silent without blocking gameplay', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/audio/**', route => route.fulfill({ status: 404 }));
  await start(page);
  const root = page.locator('#nb-opening');
  await expect(root).toHaveAttribute('data-music-scene', 'home');
  await tab(page, 'explore').click();
  await route(page, 'D1_ENTRY');
  await expect(root).toHaveAttribute('data-music-scene', 'explore');
  await route(page, 'board-wolf');
  await expect(root).toHaveAttribute('data-music-scene', 'battle');
  await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
  expect(errors).toEqual([]);
});

test('battle SE starts after unlock and keeps the original hit tone until muted', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const played: string[] = [];
  const frequencies: number[] = [];
  const record = (value: number) => { frequencies.push(value); };
  class Context {
    state = 'running';
    currentTime = 0;
    createGain() {
      return { connect() {}, gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
    }
    createOscillator() {
      return { type: '', connect: (node: GainNode) => node, start() { played.push(this.type); }, stop() {},
        frequency: { setValueAtTime: record, exponentialRampToValueAtTime: record } };
    }
  }
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context });
    const audio = new GameAudio();
    const cue = { eventId: 'test', kind: 'hit', actorId: null, targetId: null, abilityId: null } as const;
    audio.playCue(cue);
    expect(played).toEqual([]);
    audio.unlock();
    audio.playCue(cue);
    audio.update({ muted: true });
    audio.playCue(cue);
    audio.update({ muted: false, se: 0 });
    audio.playCue(cue);
    expect(played).toEqual(['triangle']);
    expect(frequencies).toEqual([120, 64]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});

test('one result sound per commit, including dismantled drops and multi-level gains', () => {
  const drops = (...tiers: string[]) => tiers.map(rarity => ({ item: { rarity }, autoDismantled: true }));
  expect(resultEffect({})).toBeUndefined();
  expect(resultEffect({ binding: false })).toBe('necromance-failure');
  expect(resultEffect({ binding: true })).toBe('necromance-success');
  expect(resultEffect({ pickup: true })).toBe('chest-open');
  expect(resultEffect({ drops: drops('NORMAL') })).toBeUndefined();
  expect(resultEffect({ drops: drops('MAGIC') })).toBe('drop-magic');
  const loot = drops('RARE', 'MAGIC');
  expect(resultEffect({ drops: loot })).toBe('drop-rare');
  expect(resultEffect({ drops: loot, leveled: true })).toBe('level-up');
  const epic = [...loot, ...drops('EPIC')];
  expect(resultEffect({ drops: epic, leveled: true })).toBe('drop-epic');
  const best = [...drops('FLOOR_UNIQUE'), ...epic];
  expect(resultEffect({ drops: best, leveled: true })).toBe('drop-unique');
  expect(resultEffect({ drops: best, leveled: true, unlocked: true })).toBe('job-unlock');
});

test('battle samples and results use the SE bus, bounded cache and independent gains', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  const env = createMockAudioEnv();
  const requests: string[] = [];
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: env.MockAudioContext });
    globalThis.fetch = async url => {
      requests.push(String(url));
      return new Response(String(url));
    };
    const audio = new GameAudio();
    audio.unlock();
    expect(requests).toEqual([]);
    audio.update({ master: 50, se: 80, bgm: 0 });
    const cue = { eventId: 'e', actorId: null, targetId: null, abilityId: null };
    await audio.playCue({ ...cue, kind: 'interrupt', detail: 'BOSS_INTENT_BROKEN' });
    await audio.playCue({ ...cue, kind: 'tell', detail: 'HEX' });
    await audio.playCue({ ...cue, kind: 'status', detail: 'BOSS_FRENZY:1' });
    await audio.playCue({ ...cue, kind: 'status', detail: 'BOSS_FRENZY_TICK:1' });
    await audio.playCue({ ...cue, kind: 'status', detail: 'BOSS_FRENZY:2' });
    await audio.playCue({ ...cue, kind: 'form', detail: 'ACTIVE' });
    await audio.playCue({ ...cue, kind: 'form', detail: 'END' });
    expect(env.sources.map(s => s.buffer?.label)).toEqual(
      ['break-success', 'omen-warning', 'berserk-start', 'berserk-start', 'demon-transform'].map(n => '/audio/se-' + n + '.m4a'));
    expect(requests).toHaveLength(4);
    expect(effectGains).toEqual({
      'necromance-success': 0.32, 'necromance-failure': 0.29, 'break-success': 0.36,
      'omen-warning': 0.12, 'berserk-start': 0.32, 'drop-magic': 0.23, 'drop-rare': 0.26,
      'drop-epic': 0.30, 'drop-unique': 0.36, 'demon-transform': 0.37, 'level-up': 0.32,
      'chest-open': 0.27, 'job-unlock': 0.14,
    });
    for (const name of Object.keys(effectGains) as (keyof typeof effectGains)[]) {
      await audio.playEffect(name, 0.6);
      const source = env.sources.at(-1)!;
      expect(source.buffer?.label).toBe('/audio/se-' + name + '.m4a');
      expect(source.startedAt).toEqual([10.6]);
      expect(source.connectedTo?.gain.value).toBe(effectGains[name]);
      expect(source.connectedTo?.connectedTo[0]).toBe(env.gains[2]);
    }
    expect(env.gains[2].gain.value).toBe(0.4);
    const count = requests.length;
    await audio.playEffect('necromance-success');
    expect(requests).toHaveLength(count + 1);
    audio.update({ muted: true });
    await audio.playEffect('level-up');
    audio.update({ muted: false, se: 0 });
    await audio.playEffect('level-up');
    expect(requests).toHaveLength(count + 1);
    audio.update({ se: 100 });
    globalThis.fetch = async () => { throw Error('offline'); };
    await audio.playEffect('omen-warning');
    expect(env.sources).toHaveLength(19);
  } finally {
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
});
