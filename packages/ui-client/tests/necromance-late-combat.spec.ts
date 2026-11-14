import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { applyNecromanceCommand, createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
import type { Command, NewNecromanceGame } from '@necromance/core-runtime';

const evidence = new URL('../../../docs/design/necromance-reframe/evidence/nb6-02-2026-11-08/pacing/', import.meta.url);
const proof = JSON.parse(readFileSync(new URL('verification.json', evidence), 'utf8'));
const trace: { initial: NewNecromanceGame; commands: Command[] } = JSON.parse(readFileSync(new URL(proof.browser.commandTrace.path, evidence), 'utf8'));
const baseline = process.env.NECROMANCE_COMBAT_BASELINE === '1';
const durations = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (ratio: number) => Math.round(sorted[Math.ceil(sorted.length * ratio) - 1]);
  return { samples: sorted.length, p50: percentile(.5), p95: percentile(.95), total: Math.round(sorted.reduce((sum, value) => sum + value, 0)) };
};

for (const depth of [96, 100]) {
  test('late combat measures the durable normal route at depth ' + depth, async ({ page }, info) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 320, height: 568 });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    let state = createNecromanceGame(trace.initial);
    let start = 0;
    for (const [index, command] of trace.commands.entries()) {
      state = applyNecromanceCommand(state, command).save;
      if (state.combat?.depth === depth && state.combat.phase === 'WAITING_INPUT') { start = index + 1; break; }
    }
    assert.ok(start);
    const saved = encodeNecromanceSave(state), generation = state.revision;
    const script: Command[] = [];
    const guardTargets = new Map<number, string>();
    for (const command of trace.commands.slice(start)) {
      if (state.combat!.control?.enemyIntent) guardTargets.set(command.expectedRevision, state.combat!.control.enemyIntent.targetId);
      state = applyNecromanceCommand(state, command).save;
      script.push(command);
      if (state.combat!.phase === 'SETTLED') break;
    }
    assert.equal(state.combat!.outcome, 'VICTORY');
    const expected = encodeNecromanceSave(state);

    await page.addInitScript(() => {
      const records: Record<number, { start?: number; durable?: number; rendered?: number }> = {};
      const intervals: number[] = [];
      const data = { records, intervals };
      Object.defineProperty(window, '__lateCombat', { value: data });
      let start: number | undefined, input: number | undefined, revision: number | undefined;
      const writes = new WeakMap<IDBTransaction, { durable?: number }>();
      const transaction = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) {
        const tx = transaction.apply(this, args);
        if (tx.mode === 'readwrite') tx.addEventListener('complete', () => {
          const record = writes.get(tx);
          if (record) record.durable = performance.now();
        }, { once: true });
        return tx;
      };
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (this.name === 'save' && key === 'current' && document.querySelector('#nb-opening[aria-busy="true"]')) {
          revision = value.generation;
          const record = records[revision!] ??= {};
          record.start = start;
          writes.set(this.transaction, record);
        }
        return put.call(this, value, key);
      };
      document.addEventListener('click', event => {
        if (event.target instanceof Element && event.target.closest('[data-command^="NRA_"]')) input = performance.now();
      }, true);
      new MutationObserver(changes => {
        if (changes.some(change => change.attributeName === 'aria-busy' && change.oldValue === null)) start = performance.now();
        const root = document.querySelector('#nb-opening');
        if (!root || root.hasAttribute('aria-busy') || revision === undefined) return;
        const current = records[revision];
        if (current?.durable !== undefined && current.rendered === undefined) {
          current.rendered = performance.now();
          if (input !== undefined && root.querySelector('[data-phase="WAITING_INPUT"],[data-phase="SETTLED"],[data-screen="explore"]')) {
            intervals.push(current.rendered - input);
            input = undefined;
          }
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['aria-busy'] });
    });
    await page.goto('/necromance-opening.html');
    await page.evaluate(async ({ database, current, generation }) => {
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(database, 1);
        open.onupgradeneeded = () => open.result.createObjectStore('save');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result, tx = db.transaction('save', 'readwrite');
          tx.objectStore('save').put({ current, generation, backups: [], archives: [] }, 'current');
          tx.oncomplete = () => { db.close(); resolve(); };
          tx.onerror = () => { db.close(); reject(tx.error); };
        };
      });
    }, { database: NECROMANCE_DATABASE, current: saved, generation });
    await page.reload();
    const phase = page.locator('[data-phase]');
    type Timings = { records: Record<number, { start?: number; durable?: number; rendered?: number }>; intervals: number[] };
    const readTiming = () => page.evaluate(() => (window as unknown as { __lateCombat: Timings }).__lateCombat);
    let earlier: Timings = { records: {}, intervals: [] };
    let heroInputs = 0;
    await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
    if (depth === 100 && !baseline) {
      await expect(page.locator('[data-monarch-layout]')).toBeVisible();
      await expect(page.locator('[data-command="NRA_HERO_ATTACK"]')).toBeInViewport({ratio:.98});
      for (const id of ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_BIND', 'NRA_HERO_GUARD', 'NRA_HERO_BREAK', 'NRA_WEAPON_APPLICATION']) {
        await page.locator('[data-command="' + id + '"]').scrollIntoViewIfNeeded();
        await expect(page.locator('[data-command="' + id + '"]')).toBeInViewport({ ratio: .98 });
      }
      await page.screenshot({ path: info.outputPath('monarch-320x568.png') });
    }
    for (const command of script) {
      const operation = command.operation;
      if (!('abilityId' in operation)) continue;
      await expect(phase).toHaveAttribute('data-revision', String(command.expectedRevision));
      await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
      if (!baseline && heroInputs === 2) {
        earlier = await readTiming();
        await page.reload();
        await expect(phase).toHaveAttribute('data-revision', String(command.expectedRevision));
        await expect(phase).toHaveAttribute('data-phase', 'WAITING_INPUT');
        await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
      }
      if (depth === 100 && !baseline && (operation.abilityId === 'NRA_BIND' || operation.abilityId === 'NRA_HERO_GUARD')) {
        await page.locator('[data-intent]').scrollIntoViewIfNeeded();
        await expect(page.locator('[data-intent]')).toBeInViewport({ ratio: .98 });
        await page.locator('[data-command="' + operation.abilityId + '"]').scrollIntoViewIfNeeded();
        await expect(page.locator('[data-command="' + operation.abilityId + '"]')).toBeInViewport({ ratio: .98 });
      }
      if (depth === 100 && !baseline && operation.abilityId === 'NRA_HERO_GUARD') {
        const target = page.getByRole('combobox', { name: '味方を対象にする技の対象' });
        const threat = guardTargets.get(command.expectedRevision);
        if (threat) await expect(target).toHaveValue(threat);
        await target.selectOption(operation.targetId);
      }
      await page.locator('[data-command="' + operation.abilityId + '"]').click();
      heroInputs++;
    }
    await expect(page.locator('[data-screen="explore"]')).toBeVisible();
    const actual = await page.evaluate(async database => await new Promise<string>((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result, tx = db.transaction('save', 'readonly'), request = tx.objectStore('save').get('current');
        tx.oncomplete = () => { db.close(); resolve(request.result.current); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    }), NECROMANCE_DATABASE);
    expect(actual).toBe(expected);
    expect(decodeNecromanceSave(actual).revision).toBe(state.revision);
    expect(errors).toEqual([]);
    const latest = await readTiming();
    const timing = { records: { ...earlier.records, ...latest.records }, intervals: [...earlier.intervals, ...latest.intervals] };
    const saves: number[] = [], renders: number[] = [], waits: number[] = [];
    for (const command of script) {
      const entry = timing.records[command.expectedRevision + 1], previous = timing.records[command.expectedRevision];
      if (entry?.start !== undefined && entry.durable !== undefined && entry.rendered !== undefined) {
        saves.push(entry.durable - entry.start);
        renders.push(entry.rendered - entry.durable);
        if (command.operation.kind === 'ADVANCE' && previous?.rendered !== undefined) waits.push(entry.start - previous.rendered);
      }
    }
    expect(saves).toHaveLength(script.length);
    expect(timing.intervals).toHaveLength(script.filter(command => 'abilityId' in command.operation).length);
    await writeFile(info.outputPath('depth-' + depth + '-timing.json'), JSON.stringify({
      mode: baseline ? 'BASELINE' : 'UPDATED', depth, finalRevision: state.revision, matchingSave: true, battleResumed: !baseline,
      commands: script.length, automatic: script.filter(command => command.operation.kind === 'ADVANCE').length,
      clickToControlMs: durations(timing.intervals), scheduledWaitMs: durations(waits), commitThroughIndexedDbMs: durations(saves),
      durableToDomMs: durations(renders), timing, errors
    }, null, 2) + '\n');
  });
}
