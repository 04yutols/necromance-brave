import { expect, test } from '@playwright/test';
import { battleMusic } from '../src/necromance/OpeningAudio.js';
import { GameAudio, type MusicScene } from '../src/necromance/GameAudio.js';
import { route, start, tab } from './cycle-test-driver.js';

test('volume, mute and storage survive reconstruction independently of the save', () => {
  const values = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  const audio = new GameAudio({}, storage);
  expect(audio.gain('se')).toBe(1);
  audio.update({ master: 50, bgm: 30, se: 80, muted: true });
  const restored = new GameAudio({}, storage);
  expect(restored.gain('se')).toBe(0);
  expect(restored.gain('bgm')).toBe(0);
  restored.update({ muted: false });
  expect(restored.gain('bgm')).toBe(0.15);
  expect(restored.gain('se')).toBe(0.4);
  restored.update({ master: 150, bgm: -5 });
  expect(restored.settings).toMatchObject({ master: 100, bgm: 0 });
});

test('all scenes can change before unlock without tracks or storage', () => {
  const audio = new GameAudio({}, () => { throw Error('unavailable'); });
  audio.update({ muted: true });
  const scenes: MusicScene[] = ['home', 'explore', 'battle', 'battleArea', 'exploreRegion',
    'battleRegion', 'exploreDepth', 'battleDepth', 'home'];
  for (const scene of scenes) {
    audio.setScene(scene);
    audio.setScene(scene);
    expect(audio.scene).toBe(scene);
  }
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
  const ramps: number[] = [], stops: number[] = [], starts: string[] = [];
  const requests: string[] = [];
  const blocked = Promise.withResolvers<Response>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  const originalFetch = globalThis.fetch;
  class Context {
    state = 'running';
    currentTime = 10;
    createGain() {
      return { connect() {}, gain: { value: 1, cancelScheduledValues() {}, setValueAtTime() {},
        linearRampToValueAtTime(level: number) { ramps.push(level); } } };
    }
    decodeAudioData(buffer: ArrayBuffer) { return new TextDecoder().decode(buffer); }
    createBufferSource() {
      return { buffer: '', connect: (node: GainNode) => node, start() { starts.push(this.buffer); },
        stop(time: number) { stops.push(time); } };
    }
  }
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context });
    globalThis.fetch = async url => {
      requests.push(String(url));
      return url === 'slow' ? blocked.promise : new Response(String(url));
    };
    const audio = new GameAudio({ home: 'slow', battle: 'fast' });
    audio.setScene('home');
    expect(requests).toEqual([]);
    audio.unlock();
    audio.setScene('battle');
    audio.setScene('battle');
    await expect.poll(() => starts).toEqual(['fast']);
    blocked.resolve(new Response('slow'));
    await new Promise(resolve => setTimeout(resolve, 0));
    audio.setScene('explore');
    expect(requests).toEqual(['slow', 'fast']);
    expect(starts).toEqual(['fast']);
    expect(ramps).toEqual([1, 0]);
    expect(stops).toEqual([10.5]);
  } finally {
    globalThis.fetch = originalFetch;
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else Reflect.deleteProperty(globalThis, 'AudioContext');
  }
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
