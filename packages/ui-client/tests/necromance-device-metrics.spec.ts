import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
import type { NecromanceSave } from '@necromance/core-runtime';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

const evidencePath = new URL('../../../docs/design/necromance-reframe/evidence/nb7-02-2026-11-09/device-metrics-evaluation.json', import.meta.url).pathname;

const run = (page: Page, action: string) => page.locator(`[data-run="${action}"]`);
const tab = (page: Page, screen: string) => page.locator(`nav [data-tab="${screen}"]`);
const select = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });

async function readStoredSave(page: Page): Promise<string> {
  return page.evaluate(database => new Promise<string>((resolve, reject) => {
    const connection = indexedDB.open(database, 1);
    connection.onerror = () => reject(connection.error);
    connection.onsuccess = () => {
      const db = connection.result, tx = db.transaction('save', 'readonly');
      const record = tx.objectStore('save').get('current');
      tx.oncomplete = () => { db.close(); resolve(record.result.current); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    };
  }), NECROMANCE_DATABASE);
}

async function stored(page: Page): Promise<NecromanceSave> {
  return decodeNecromanceSave(await readStoredSave(page));
}

async function chooseRoute(page: Page, id: string, label = '探索の行き先と行動') {
  await select(page, label).selectOption(id);
  await run(page, 'explore').click();
}

async function finishBattle(page: Page) {
  const currentBattle = async () => JSON.parse(await readStoredSave(page)) as NecromanceSave;
  for (let i = 0; i < 75; i++) {
    await expect.poll(async () => (await currentBattle()).combat?.phase, { timeout: 10000 }).not.toBe('AUTO_PENDING');
    const save = await currentBattle();
    if (save.combat?.phase === 'SETTLED') {
      expect((await stored(page)).combat!.outcome).toBe('VICTORY');
      await expect(page.locator('[data-screen="explore"]')).toBeVisible();
      return;
    }
    const operation = chooseOpeningAuditInput(save);
    const commandId = operation.kind === 'ACT_TACTICAL' ? operation.abilityId : 'NRA_HERO_ATTACK';
    const cmdBtn = page.locator(`[data-command="${commandId}"]`);
    if (await cmdBtn.isVisible()) {
      await cmdBtn.click();
      await expect.poll(async () => (await currentBattle()).revision).toBeGreaterThan(save.revision);
    }
  }
}

async function handlePendingBodyIfAny(page: Page) {
  const s = await stored(page);
  const opp = s.ownership.opportunities.find(o => o.choice === null);
  if (opp) {
    await chooseRoute(page, opp.opportunityId + '_ACQUIRE', '身体の扱い');
  }
}

test.describe('NB7-02: Device Metrics and Endurance Evaluation', () => {
  test('measures separated command latencies, P95 target, and handles visibility interruption/recovery', async ({ page }) => {
    test.setTimeout(120000);
    const evaluationResults: Record<string, unknown> = {
      specVersion: 'NB-DEVICE-METRICS-1.0.0',
      timestamp: new Date().toISOString(),
      phases: {},
    };

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/necromance-opening.html');

    const startBtn = page.getByRole('button', { name: '冒険を始める' });
    if (await startBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await startBtn.click();
    }
    await expect(page.locator('#nb-opening')).toBeVisible();

    // 1. Warm-up: First battle and acquisition to warm up caches
    let s = await stored(page);
    if (!s.story?.results.NBO_BEGIN) {
      await tab(page, 'explore').click();
      await run(page, 'explore').click();
    }
    s = await stored(page);
    if (s.expedition.siteId === 'B0') {
      await tab(page, 'explore').click();
      await chooseRoute(page, 'D1_ENTRY');
    }
    s = await stored(page);
    if (s.expedition.siteId === 'D1_ENTRY') {
      const opp = s.ownership.opportunities.find(o => o.choice === null);
      if (opp) {
        await chooseRoute(page, opp.opportunityId + '_ACQUIRE', '身体の扱い');
      } else {
        await chooseRoute(page, 'NBO_ENCOUNTER_FIRST');
        await finishBattle(page);
        await handlePendingBodyIfAny(page);
      }
    }

    // Return to B0 to prepare
    if ((await stored(page)).expedition.siteId !== 'B0') {
      await run(page, 'return').click();
    }

    // 2. Clear warm-up samples to measure clean post-warmup metrics
    await page.evaluate(() => {
      window.__nbOpeningMetrics?.clear();
    });

    // 3. Execute 32+ operations across preparation, battles, recovery, and movement
    // Step A: Preparation at B0
    await tab(page, 'prep').click();

    // Recover with recovery category selected
    await select(page, '準備のカテゴリ').selectOption('recovery');
    const recoverBtn = run(page, 'recover');
    if (await recoverBtn.isVisible()) await recoverBtn.click();

    // Lessons in training
    await select(page, '準備のカテゴリ').selectOption('training');
    for (const lessonId of ['lesson-01', 'lesson-02', 'lesson-03']) {
      const lessonBtn = run(page, lessonId);
      if (await lessonBtn.isVisible().catch(() => false) && await lessonBtn.isEnabled().catch(() => false)) {
        await lessonBtn.click();
        await page.waitForTimeout(30);
      }
    }

    // World wait
    await select(page, '準備のカテゴリ').selectOption('world');
    const waitBtn = run(page, 'world-wait');
    if (await waitBtn.isVisible().catch(() => false)) {
      await waitBtn.click();
      await page.waitForTimeout(30);
    }

    // Step B: Battles at D1_ENTRY
    for (let round = 0; round < 3; round++) {
      await tab(page, 'explore').click();
      await chooseRoute(page, 'D1_ENTRY');

      // Check if repeatable battle is available
      await chooseRoute(page, 'NBO_ENCOUNTER_WOLF_REVISIT');
      await finishBattle(page);
      await handlePendingBodyIfAny(page);

      // Return to B0
      await run(page, 'return').click();

      // Recover at B0
      await tab(page, 'prep').click();
      await select(page, '準備のカテゴリ').selectOption('recovery');
      const rec = run(page, 'recover');
      if (await rec.isVisible()) await rec.click();
    }

    // Step C: Site exploration and survey
    await tab(page, 'explore').click();
    await chooseRoute(page, 'D1_ENTRY');
    await chooseRoute(page, 'D1_SAFE');
    await chooseRoute(page, 'D1_STREET');
    await chooseRoute(page, 'SURVEY_STREET');
    await run(page, 'return').click();

    // 4. Read metrics summary
    const summary = await page.evaluate(() => window.__nbOpeningMetrics?.summary());
    expect(summary).toBeDefined();
    expect(summary!.count).toBeGreaterThanOrEqual(30);

    // Target: inputAcceptedP95Ms <= 100ms
    expect(summary!.inputAcceptedP95Ms).not.toBeNull();
    expect(summary!.inputAcceptedP95Ms!).toBeLessThanOrEqual(100);

    // Timing order: 0 <= inputAcceptedP95Ms <= saveCommittedP95Ms <= presentationStartedP95Ms <= controlRestoredP95Ms
    expect(summary!.inputAcceptedP95Ms!).toBeGreaterThanOrEqual(0);
    expect(summary!.saveCommittedP95Ms!).toBeGreaterThanOrEqual(summary!.inputAcceptedP95Ms!);
    expect(summary!.presentationStartedP95Ms!).toBeGreaterThanOrEqual(summary!.saveCommittedP95Ms!);
    expect(summary!.controlRestoredP95Ms!).toBeGreaterThanOrEqual(summary!.presentationStartedP95Ms!);

    evaluationResults.phases['commandLatency'] = {
      sampleCount: summary!.count,
      inputAcceptedP50Ms: summary!.inputAcceptedP50Ms,
      inputAcceptedP95Ms: summary!.inputAcceptedP95Ms,
      saveCommittedP50Ms: summary!.saveCommittedP50Ms,
      saveCommittedP95Ms: summary!.saveCommittedP95Ms,
      presentationStartedP50Ms: summary!.presentationStartedP50Ms,
      presentationStartedP95Ms: summary!.presentationStartedP95Ms,
      controlRestoredP50Ms: summary!.controlRestoredP50Ms,
      controlRestoredP95Ms: summary!.controlRestoredP95Ms,
      maxInputAcceptedMs: summary!.maxInputAcceptedMs,
      provisionalP95TargetMet: summary!.inputAcceptedP95Ms! <= 100,
    };

    // 5. Interruption & Recovery (visibilitychange)
    const hiddenMetricsBefore = await page.evaluate(() => ({
      hiddenPauses: window.__nbOpeningMetrics?.hiddenPauses ?? 0,
      resumes: window.__nbOpeningMetrics?.resumes ?? 0,
    }));

    // Trigger document.hidden = true
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const hiddenCount = await page.evaluate(() => window.__nbOpeningMetrics?.hiddenPauses ?? 0);
    expect(hiddenCount).toBe(hiddenMetricsBefore.hiddenPauses + 1);

    // Trigger document.hidden = false
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const resumeCount = await page.evaluate(() => window.__nbOpeningMetrics?.resumes ?? 0);
    expect(resumeCount).toBe(hiddenMetricsBefore.resumes + 1);

    // Reload page from IndexedDB and confirm consistency across 3 cycles
    const cycleSnapshots = [];
    for (let c = 0; c < 3; c++) {
      await page.reload();
      await expect(page.locator('#nb-opening')).toBeVisible();
      const currentSave = await stored(page);
      const domNodeCount = await page.evaluate(() => document.querySelectorAll('*').length);

      expect(domNodeCount).toBeLessThan(500);
      cycleSnapshots.push({
        cycle: c + 1,
        revision: currentSave.revision,
        domNodeCount,
        location: currentSave.expedition.siteId,
      });

      // Quick move step
      await tab(page, 'explore').click();
      if ((await stored(page)).expedition.siteId === 'B0') {
        await chooseRoute(page, 'D1_ENTRY');
        await run(page, 'return').click();
      } else {
        await run(page, 'return').click();
      }
    }

    evaluationResults.phases['interruptionAndRecovery'] = {
      hiddenPausesVerified: hiddenCount > 0,
      resumesVerified: resumeCount > 0,
      consecutiveCycles: cycleSnapshots,
      boundedDomNodes: cycleSnapshots.every(s => s.domNodeCount < 500),
    };

    // Save structured evidence JSON
    await mkdir(dirname(evidencePath), { recursive: true });
    await writeFile(evidencePath, JSON.stringify(evaluationResults, null, 2), 'utf8');
  });
});
