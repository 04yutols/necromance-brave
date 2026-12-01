import { expect, test } from '@playwright/test';
import {
  NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
  necromanceBellTowerMidbossRules,
} from '@necromance/cardinal-engine';
import { createNecromanceGame, encodeNecromanceSave } from '@necromance/core-runtime';

/*
 * 差し戻しレビュー（6cf847c）指摘1〜3 対応・検証記録:
 * - 指摘1（中）保存の誤分類解消:
 *   BellTowerMidbossTrial.ts の inspectStoredSnapshot で NONE / LEGACY / INVALID(reason) / VALID を分離。
 *   旧試作 326ecb7 形式と確認できた場合のみ「旧試作の保存です。同じ条件でやり直してください」を表示し、
 *   破損 JSON・想定外の型・未知の preset・非 TRIAL 保存・復号失敗は原因別の「保存を読み込めませんでした（...）」で再開無効化。
 * - 指摘2（中）再開後の手番・CTB進行検証:
 *   再読込後再開テストで、保存時と再開時の CTB カウント・手番表示・行動順（actorId/role/nextAt/active）・耐性・予兆・
 *   revision・auditDigest の一致を検証し、さらに再開後に 1 手進めて CTB 進行と行動ログ記録を確認。
 * - 指摘3（低）旧形式検出の識別テスト:
 *   旧 326ecb7 形式に加え、壊れた JSON・想定外の型（数値・配列・任意文字列・非 326 二重文字列・将来封筒形式）・
 *   非 TRIAL 保存・未知の preset・現行封筒の復号失敗を個別に投入し、期待文言と再開無効化をそれぞれ検証。
 */

const STORAGE_KEY = 'nb-bell-midboss-trial-save-v1';
const LEGACY_SAVE_NOTICE = '旧試作の保存です。同じ条件でやり直してください';
const SCREENSHOT_DIR = process.env.BELL_MIDBOSS_SCREENSHOT_DIR;
const TRIAL_EQUIPMENT_WORLD_ID = `bell_trial_${NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION.replace(/[^A-Za-z0-9_-]/g, '_')}`;

function buildEncodedNormalSave(): string {
  return encodeNecromanceSave(
    createNecromanceGame({
      worldId: 'normal_world',
      seed: 42,
      rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
    }),
  );
}

function buildEncodedValidTrialSave(): string {
  return encodeNecromanceSave(
    createNecromanceGame({
      worldId: TRIAL_EQUIPMENT_WORLD_ID,
      seed: 42,
      rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
      purpose: 'TRIAL',
    }),
  );
}

async function assertInvalidSnapshotRejected(
  page: import('@playwright/test').Page,
  raw: string,
  expectedNotice: string,
) {
  await page.addInitScript(
    ({ key, value }) => {
      if (sessionStorage.getItem(key) === null) {
        sessionStorage.setItem(key, value);
      }
    },
    { key: STORAGE_KEY, value: raw },
  );
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveText(expectedNotice);
  await expect(page.locator('.nb-trial-notice')).not.toHaveText(LEGACY_SAVE_NOTICE);
}

type TurnOrderEntry = {
  actorId: string | null;
  role: string | null;
  nextAt: string | null;
  active: string | null;
};

async function readTurnOrder(page: import('@playwright/test').Page): Promise<TurnOrderEntry[]> {
  return page.locator('.nb-order ol li').evaluateAll(items =>
    items.map(item => ({
      actorId: item.getAttribute('data-actor-id'),
      role: item.getAttribute('data-role'),
      nextAt: item.getAttribute('data-next-at'),
      active: item.getAttribute('data-active'),
    })),
  );
}

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

test('390px: Bell Tower mid-boss telegraph, defend mitigation, reset, bind -> interrupt immunity -> save/resume -> defend', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');

  const intent = page.locator('[data-intent]');
  await expect(intent).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(intent).toContainText(/あと\s+2 CTB/);
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-390.png`, fullPage: true });
  }

  // 1. Defend 1st Bell Strike and confirm prevented damage is visible
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
  await expect(page.locator('[data-trial-log]')).toContainText(/防護で \d+ 軽減/);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-defended-390.png`, fullPage: true });
  }

  // 2. Reset to identical start and Bind 1st Bell Strike -> 2nd Bell Strike arrives during interrupt immunity
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-prevented]')).toHaveText('累計防護軽減: 0');
  await expect(intent).toContainText('鐘撃');

  await page.locator('button[data-command="NRA_BIND"]').click();
  await expect(page.locator('[data-trial-interrupts]')).toHaveText('妨害: 1回');

  // Advance with basic attacks if Hero acts once before 2nd Bell Strike is prepared
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent-immune="true"]').count()) break;
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }

  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(intent).toContainText('中断耐性中');
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-immune-390.png`, fullPage: true });
  }

  // 3. Mid-battle save & resume preserves telegraph, turn, and interrupt immunity
  const immuneIntentText = (await intent.textContent()) ?? '';
  await page.locator('button[data-trial-save]').click();
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-intent-immune="true"]')).toHaveCount(0);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(intent).toHaveText(immuneIntentText);

  // 4. Defend against 2nd Bell Strike while immune
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('320px: readable layout and wounded/low-SP preset falls back to Defend', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeVisible();
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-320.png`, fullPage: true });
  }

  // Switch to wounded / low-SP preset
  await page.locator('[data-trial-preset-select]').selectOption('wounded-lowsp');
  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeDisabled();
  await expect(page.locator('button[data-command="NRA_HERO_DEFEND"]')).toBeEnabled();
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('undead-targeted Bell Strike never recommends Hero self-defend mitigation, and resume restores preset selection & reset target', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // Finding 3: save under geared-1 (1 undead), switch to no-bind, resume -> select & reset return to geared-1
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();
  await page.locator('button[data-trial-save]').click();

  await page.locator('[data-trial-preset-select]').selectOption('no-bind');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('no-bind');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toHaveCount(0);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-trial-preset', 'geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();

  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('button[data-command="NRA_BIND"]')).toBeEnabled();

  // Finding 2: with 2 undead, bind 1st Bell Strike -> when 2nd Bell Strike targets an undead ally during immunity,
  // guidance must NOT claim Hero self-defend mitigates it.
  await page.locator('[data-trial-preset-select]').selectOption('geared-2');
  await page.locator('button[data-command="NRA_BIND"]').click();
  let sawUndeadTargetDuringImmunity = false;
  for (let i = 0; i < 6; i++) {
    const immuneCount = await page.locator('[data-intent-immune="true"]').count();
    if (immuneCount > 0) {
      const targetName = (await page.locator('[data-intent-target]').textContent()) ?? '';
      if (targetName && targetName !== '主人公') {
        sawUndeadTargetDuringImmunity = true;
        const responseText = (await page.locator('[data-intent-response]').textContent()) ?? '';
        expect(responseText).not.toContain('身構え（0 SP）で軽減');
        expect(responseText).not.toContain('身構えで軽減');
        expect(responseText).toMatch(/防御を予約可能|防護は間に合わない（身構えは主人公専用）|を防護/);
        break;
      }
      break;
    }
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }
  expect(sawUndeadTargetDuringImmunity).toBe(true);
});

test('current fixed-version save resumes with preset, immunity, turn, CTB count intact after reload and continues progression', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await page.locator('button[data-command="NRA_BIND"]').click();
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent-immune="true"]').count()) break;
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
  }
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(page.locator('.nc-battle-decision[data-ready="true"]')).toBeVisible();

  const savedIntentText = (await page.locator('[data-intent]').textContent()) ?? '';
  const savedImmuneText = (await page.locator('[data-trial-immune]').textContent()) ?? '';
  const savedCountAttr = await page.locator('[data-trial-count]').getAttribute('data-trial-count');
  const savedCount = Number(savedCountAttr);
  expect(Number.isInteger(savedCount) && savedCount > 0).toBe(true);
  const savedTurnHeading = (await page.locator('.nc-battle-decision h2').textContent()) ?? '';
  const savedOrder = await readTurnOrder(page);
  expect(savedOrder.some(entry => entry.active === 'true' && entry.role === 'PROTAGONIST')).toBe(true);
  const savedRevision = await page.locator('main[data-revision]').getAttribute('data-revision');
  const savedDigest = await page.locator('#nb-opening').getAttribute('data-audit-digest');

  await page.locator('button[data-trial-save]').click();
  await expect(page.locator('.nb-trial-notice')).toContainText(`途中保存しました（${savedCount} CTB）`);

  await page.goto('/bell-tower-midboss-trial.html?preset=no-bind');
  await expect(page.locator('button[data-trial-resume]')).toBeEnabled();
  await page.locator('button[data-trial-resume]').click();

  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-trial-preset', 'geared-1');
  await expect(page.locator('.nb-trial-notice')).toContainText(`保存した状態から再開しました（${savedCount} CTB）`);
  await expect(page.locator('[data-trial-count]')).toHaveAttribute('data-trial-count', String(savedCount));
  await expect(page.locator('[data-trial-count]')).toHaveText(`現在: ${savedCount} CTB`);
  await expect(page.locator('.nc-battle-decision[data-ready="true"]')).toBeVisible();
  await expect(page.locator('.nc-battle-decision h2')).toHaveText(savedTurnHeading);
  await expect(page.locator('[data-intent-immune="true"]')).toBeVisible();
  await expect(page.locator('[data-trial-immune]')).toHaveText(savedImmuneText);
  await expect(page.locator('[data-intent]')).toHaveText(savedIntentText);
  await expect(page.locator('main[data-revision]')).toHaveAttribute('data-revision', savedRevision ?? '');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-audit-digest', savedDigest ?? '');
  expect(await readTurnOrder(page)).toEqual(savedOrder);

  // Advance 1 step after resume and verify CTB progression continues cleanly
  await page.locator('button[data-command="NRA_HERO_DEFEND"]').click();
  const afterCount = Number(await page.locator('[data-trial-count]').getAttribute('data-trial-count'));
  expect(afterCount).toBeGreaterThan(savedCount);
  const afterDigest = await page.locator('#nb-opening').getAttribute('data-audit-digest');
  expect(afterDigest).not.toBe(savedDigest);
  expect(await page.locator('[data-trial-log] ol li').count()).toBeGreaterThan(0);
  await expect(page.locator('.nb-trial-notice')).toHaveCount(0);
  const settledCount = await page.locator('[data-trial-settled]').count();
  if (settledCount === 0) {
    await expect(page.locator('.nc-battle-decision[data-ready="true"]')).toBeVisible();
    const afterRevision = Number(await page.locator('main[data-revision]').getAttribute('data-revision'));
    expect(afterRevision).toBeGreaterThan(Number(savedRevision));
  }
});

test('legacy 326ecb7 trial save disables resume button and shows legacy guidance notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const encounterId = necromanceBellTowerMidbossRules.encounter.id;
  await page.addInitScript(
    ({ key, worldId, rulesetVersion, bellEncounterId }) => {
      const legacy326Payload = JSON.stringify(
        JSON.stringify({
          kind: 'NECROMANCE',
          schemaVersion: '1.6.0',
          worldId,
          revision: 1,
          receipts: {
            initial: {
              worldId,
              seed: 42,
              rulesetVersion,
            },
            commands: [
              {
                producerId: 'ui',
                actionSeq: 1,
                commandId: 'legacy-cmd-1',
                expectedRevision: 0,
                operation: { kind: 'OPENING_ENCOUNTER', definitionId: bellEncounterId },
              },
            ],
          },
        }),
      );
      sessionStorage.setItem(key, legacy326Payload);
    },
    {
      key: STORAGE_KEY,
      worldId: TRIAL_EQUIPMENT_WORLD_ID,
      rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
      bellEncounterId: encounterId,
    },
  );

  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveText(LEGACY_SAVE_NOTICE);
});

test('corrupt JSON snapshot disables resume with corrupt-data notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    '{not-valid-json',
    '保存を読み込めませんでした（データ破損）。同じ条件でやり直してください',
  );
});

test('unexpected primitive and array snapshots disable resume with unsupported-format notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    '12345',
    '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  );
  await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), {
    key: STORAGE_KEY,
    value: '["bell-tower"]',
  });
  await page.reload();
  expect(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY)).toBe('["bell-tower"]');
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveText(
    '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  );
  await expect(page.locator('.nb-trial-notice')).not.toHaveText(LEGACY_SAVE_NOTICE);
});

test('arbitrary JSON string and double-stringified non-326 normal save are not misclassified as legacy', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    JSON.stringify('arbitrary-non-legacy-string'),
    '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  );
  const doubleStringifiedNormal = JSON.stringify(buildEncodedNormalSave());
  await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), {
    key: STORAGE_KEY,
    value: doubleStringifiedNormal,
  });
  await page.reload();
  expect(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY)).toBe(doubleStringifiedNormal);
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveText(
    '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  );
  await expect(page.locator('.nb-trial-notice')).not.toHaveText(LEGACY_SAVE_NOTICE);
});

test('future envelope format disables resume with unsupported-format notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    JSON.stringify({ formatVersion: 2, preset: 'geared-solo', save: buildEncodedValidTrialSave() }),
    '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください',
  );
});

test('unknown preset snapshot disables resume with unknown-preset notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    JSON.stringify({ preset: 'unknown-preset', save: buildEncodedValidTrialSave() }),
    '保存を読み込めませんでした（未対応のプリセット）。同じ条件でやり直してください',
  );
});

test('non-TRIAL purpose save in current envelope disables resume with non-TRIAL notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    JSON.stringify({ preset: 'geared-solo', save: buildEncodedNormalSave() }),
    '保存を読み込めませんでした（試作専用以外の保存）。同じ条件でやり直してください',
  );
});

test('current envelope decode failure (future schemaVersion) disables resume with decode-failure notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assertInvalidSnapshotRejected(
    page,
    JSON.stringify({ preset: 'geared-solo', save: JSON.stringify({ kind: 'NECROMANCE', schemaVersion: '9.9.9' }) }),
    '保存を読み込めませんでした（復号失敗）。同じ条件でやり直してください',
  );
});
