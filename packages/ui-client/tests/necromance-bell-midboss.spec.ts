import { expect, test } from '@playwright/test';
import {
  NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
  canonicalJson,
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
 *
 * 差し戻し対応ラウンド2（98cb485 に対する Codex 再レビュー残指摘1-3）対応・検証記録:
 * - 残指摘1（LEGACY判定条件の厳密化と境界テスト・空文字列の扱い明示）:
 *   BellTowerMidbossTrial.ts の isLegacy326Snapshot を 326ecb7 実装固有の条件へ厳密化:
 *   (1) canonicalJson(inner) === parsed（encodeNecromanceSave 出力のまま）,
 *   (2) receipts / receipts.initial / receipts.byProducer の厳密キー一致（purpose なし・producerId='OPENING_UI' のみ）,
 *   (3) commands.length === revision かつ鐘守の怨霊遭遇コマンド必須,
 *   (4) receipts.initial に purpose:'TRIAL' のみを補った候補が decodeNecromanceSave の完全決定論リプレイに合格。
 *   旧形式に似せた 8 種の破損・部分一致データが LEGACY ではなく INVALID（未対応の形式）に倒れることを境界テストで検証。
 *   空文字列 ("") が NONE（保存なし・再開ボタン無効・エラー案内なし）扱いになる意図をコードコメントと専用テストで明示。
 * - 残指摘2（再開後の進行を対照経路と比較）:
 *   独立した2コンテキストで同一初期条件（geared-1）・同一操作列を実行し、
 *   (a) 途中で保存→別プリセットへ再読込→再開して複数手進める経路と、(b) 保存も再読込もせずに進める対照経路で、
 *   分岐直後（T0）および以降の複数手（T1-T3）すべての CTB カウント・手番・行動順・revision・auditDigest・
 *   耐性・予兆・防護軽減が完全一致することを検証。
 * - 残指摘3（実フィクスチャに近い旧保存での検証）:
 *   git 履歴（326ecb7..HEAD）の差分が receipts.initial.purpose 追加と { preset, save } 封筒化のみであることを根拠に、
 *   現行試作の途中保存から取得した完全な NecromanceSave の receipts.initial.purpose を除去して
 *   JSON.stringify(canonicalJson(legacySave)) とした 326ecb7 実出力同一フィクスチャ（geared-solo 戦闘途中 /
 *   ungeared-1 初期の両 rulesetVersion）を再構成し、LEGACY 検出・文言・再開無効化を検証。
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

type TrialStateSnapshot = {
  presetAttr: string | null;
  presetSelect: string;
  auditDigest: string | null;
  count: number;
  prevented: string;
  interrupts: string;
  immune: string;
  settled: string | null;
  revision: string | null;
  ready: string | null;
  turnHeading: string | null;
  turnOrder: TurnOrderEntry[];
  intentText: string | null;
  intentImmune: string | null;
};

async function captureTrialState(page: import('@playwright/test').Page): Promise<TrialStateSnapshot> {
  const settledEl = page.locator('[data-trial-settled]');
  const settled = (await settledEl.count()) > 0 ? await settledEl.getAttribute('data-trial-settled') : null;
  const revisionEl = page.locator('main[data-revision]');
  const decisionEl = page.locator('.nc-battle-decision');
  const headingEl = page.locator('.nc-battle-decision h2');
  const intentEl = page.locator('[data-intent]');
  const intentImmuneEl = page.locator('[data-intent-immune]');
  return {
    presetAttr: await page.locator('#nb-opening').getAttribute('data-trial-preset'),
    presetSelect: await page.locator('[data-trial-preset-select]').inputValue(),
    auditDigest: await page.locator('#nb-opening').getAttribute('data-audit-digest'),
    count: Number(await page.locator('[data-trial-count]').getAttribute('data-trial-count')),
    prevented: (await page.locator('[data-trial-prevented]').textContent()) ?? '',
    interrupts: (await page.locator('[data-trial-interrupts]').textContent()) ?? '',
    immune: (await page.locator('[data-trial-immune]').textContent()) ?? '',
    settled,
    revision: (await revisionEl.count()) > 0 ? await revisionEl.getAttribute('data-revision') : null,
    ready: (await decisionEl.count()) > 0 ? await decisionEl.getAttribute('data-ready') : null,
    turnHeading: (await headingEl.count()) > 0 ? (await headingEl.textContent()) ?? '' : null,
    turnOrder: (await page.locator('.nb-order ol li').count()) > 0 ? await readTurnOrder(page) : [],
    intentText: (await intentEl.count()) > 0 ? (await intentEl.textContent()) ?? '' : null,
    intentImmune: (await intentImmuneEl.count()) > 0 ? await intentImmuneEl.getAttribute('data-intent-immune') : null,
  };
}

/**
 * git 履歴（326ecb7）の BellTowerMidbossTrial.ts が実際に sessionStorage へ書き出していた保存文字列を再構成する。
 *
 * 実形式との同一性根拠（git diff 326ecb7..HEAD より）:
 * - 326ecb7 の保存処理は `JSON.stringify(encodeNecromanceSave(save))`（canonicalJson の二重JSON文字列）。
 * - 326ecb7..HEAD で cardinal-engine への変更は 0 行、core-runtime への変更は
 *   (1) createNecromanceGame での `purpose: 'TRIAL'` 許可、(2) 鐘守遭遇時の `purpose === 'TRIAL'` / 番所クリア検証、
 *   (3) NecromanceSaveStore の TRIAL 保存拒否のみであり、戦闘・探索・乱数・イベント生成は完全に同一。
 * - 現行 BellTowerMidbossTrial.ts の差分も `purpose: 'TRIAL'` 指定と `{ preset, save }` 封筒化のみ。
 * よって現行試作の途中保存で得た完全な NecromanceSave から `receipts.initial.purpose` を削除し、
 * `JSON.stringify(canonicalJson(legacySave))` とした文字列は 326ecb7 実出力と 1 バイトの差異もなく一致する。
 */
async function captureLegacy326RealFixture(
  page: import('@playwright/test').Page,
  preset: 'geared-solo' | 'ungeared-1',
  actions: readonly string[] = [],
): Promise<{
  currentSaveJson: string;
  legacySaveObj: Record<string, unknown>;
  legacyPayload: string;
}> {
  await page.goto(`/bell-tower-midboss-trial.html?preset=${preset}`);
  await page.evaluate(key => sessionStorage.removeItem(key), STORAGE_KEY);
  for (const command of actions) {
    await page.locator(`button[data-command="${command}"]`).click();
  }
  await page.locator('button[data-trial-save]').click();
  const rawEnvelope = await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY);
  expect(rawEnvelope).toBeTruthy();
  const envelope = JSON.parse(rawEnvelope!) as { preset: string; save: string };
  const legacySaveObj = JSON.parse(envelope.save) as Record<string, unknown>;
  const receipts = legacySaveObj.receipts as { initial: Record<string, unknown> };
  expect(receipts.initial.purpose).toBe('TRIAL');
  delete receipts.initial.purpose;
  const legacyPayload = JSON.stringify(canonicalJson(legacySaveObj));
  return { currentSaveJson: envelope.save, legacySaveObj, legacyPayload };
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

test('resumed progression after save/reload matches uninterrupted control path across multiple turns', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const baseURL = testInfo.project.use.baseURL;
  const resumeContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const controlContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  try {
    const resumePage = await resumeContext.newPage();
    const controlPage = await controlContext.newPage();

    await resumePage.goto('/bell-tower-midboss-trial.html?preset=geared-1');
    await controlPage.goto('/bell-tower-midboss-trial.html?preset=geared-1');

    // 共通の前半操作列: 1回目の鐘撃を拘束し、中断耐性中の2回目鐘撃まで進める
    await resumePage.locator('button[data-command="NRA_BIND"]').click();
    await controlPage.locator('button[data-command="NRA_BIND"]').click();

    let resumeLeadAttacks = 0;
    for (let i = 0; i < 4; i++) {
      if (await resumePage.locator('[data-intent-immune="true"]').count()) break;
      await resumePage.locator('button[data-command="NRA_HERO_ATTACK"]').click();
      resumeLeadAttacks++;
    }
    let controlLeadAttacks = 0;
    for (let i = 0; i < 4; i++) {
      if (await controlPage.locator('[data-intent-immune="true"]').count()) break;
      await controlPage.locator('button[data-command="NRA_HERO_ATTACK"]').click();
      controlLeadAttacks++;
    }
    expect(resumeLeadAttacks).toBe(controlLeadAttacks);
    await expect(resumePage.locator('[data-intent-immune="true"]')).toBeVisible();
    await expect(controlPage.locator('[data-intent-immune="true"]')).toBeVisible();

    // 経路 (a): 途中保存 -> 別プリセットへ再読込 -> 保存から再開
    // 経路 (b): 保存も再読込もせずそのまま継続
    await resumePage.locator('button[data-trial-save]').click();
    await resumePage.goto('/bell-tower-midboss-trial.html?preset=no-bind');
    await expect(resumePage.locator('button[data-trial-resume]')).toBeEnabled();
    await resumePage.locator('button[data-trial-resume]').click();

    // T0（分岐直後）の一致確認
    const stateT0Resume = await captureTrialState(resumePage);
    const stateT0Control = await captureTrialState(controlPage);
    expect(stateT0Resume).toEqual(stateT0Control);

    // T1〜T3（再開後の複数手進行）を同一操作列で進め、毎手で全指標の一致を確認
    const followUpActions = ['NRA_HERO_DEFEND', 'NRA_HERO_ATTACK', 'NRA_HERO_ATTACK'] as const;
    let prevCount = stateT0Control.count;
    let executedSteps = 0;
    for (const command of followUpActions) {
      await resumePage.locator(`button[data-command="${command}"]`).click();
      await controlPage.locator(`button[data-command="${command}"]`).click();
      executedSteps++;

      const stateResume = await captureTrialState(resumePage);
      const stateControl = await captureTrialState(controlPage);
      expect(stateResume).toEqual(stateControl);
      expect(stateResume.count).toBeGreaterThan(prevCount);
      prevCount = stateResume.count;
      if (stateControl.settled !== null) break;
    }
    expect(executedSteps).toBe(followUpActions.length);
  } finally {
    await resumeContext.close();
    await controlContext.close();
  }
});

test.describe('legacy 326ecb7 real fixtures and boundary classification', () => {
  const unsupportedNotice = '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください';
  let gearedFixture: { currentSaveJson: string; legacySaveObj: Record<string, unknown>; legacyPayload: string };
  let campaignFixture: { currentSaveJson: string; legacySaveObj: Record<string, unknown>; legacyPayload: string };

  test.beforeAll(async ({ browser }, testInfo) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({
      baseURL: testInfo.project.use.baseURL,
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      gearedFixture = await captureLegacy326RealFixture(page, 'geared-solo', ['NRA_BIND']);
      campaignFixture = await captureLegacy326RealFixture(page, 'ungeared-1');
    } finally {
      await context.close();
    }
  });

  test('legacy 326ecb7 trial save (geared-solo mid-battle real fixture) disables resume and shows legacy notice', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      ({ key, value }) => {
        if (sessionStorage.getItem(key) === null) sessionStorage.setItem(key, value);
      },
      { key: STORAGE_KEY, value: gearedFixture.legacyPayload },
    );
    await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
    await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
    await expect(page.locator('.nb-trial-notice')).toHaveText(LEGACY_SAVE_NOTICE);
  });

  test('legacy 326ecb7 trial save (ungeared-1 initial real fixture) disables resume and shows legacy notice', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      ({ key, value }) => {
        if (sessionStorage.getItem(key) === null) sessionStorage.setItem(key, value);
      },
      { key: STORAGE_KEY, value: campaignFixture.legacyPayload },
    );
    await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
    await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
    await expect(page.locator('.nb-trial-notice')).toHaveText(LEGACY_SAVE_NOTICE);
  });

  test('boundary: minimal synthetic 326-like object missing required fields falls back to INVALID', async ({ page }) => {
    const encounterId = necromanceBellTowerMidbossRules.encounter.id;
    const minimalSynthetic = JSON.stringify(
      canonicalJson({
        kind: 'NECROMANCE',
        schemaVersion: '1.6.0',
        worldId: TRIAL_EQUIPMENT_WORLD_ID,
        revision: 1,
        receipts: {
          initial: {
            worldId: TRIAL_EQUIPMENT_WORLD_ID,
            seed: 42,
            rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
          },
          commands: [
            {
              producerId: 'OPENING_UI',
              actionSeq: 1,
              commandId: 'OPENING_UI_1',
              expectedRevision: 0,
              operation: { kind: 'OPENING_ENCOUNTER', definitionId: encounterId },
            },
          ],
          byProducer: { OPENING_UI: { highWater: 1, entries: {} } },
        },
      }),
    );
    await assertInvalidSnapshotRejected(page, minimalSynthetic, unsupportedNotice);
  });

  test('boundary: real 326 fixture missing combat field falls back to INVALID', async ({ page }) => {
    const broken = structuredClone(gearedFixture.legacySaveObj);
    delete broken.combat;
    await assertInvalidSnapshotRejected(page, JSON.stringify(canonicalJson(broken)), unsupportedNotice);
  });

  test('boundary: real 326 fixture with tampered combat.count (replay mismatch) falls back to INVALID', async ({ page }) => {
    test.setTimeout(60_000);
    const broken = structuredClone(gearedFixture.legacySaveObj);
    (broken.combat as { count: number }).count += 1;
    await assertInvalidSnapshotRejected(page, JSON.stringify(canonicalJson(broken)), unsupportedNotice);
  });

  test('boundary: real 326 fixture with truncated commands falls back to INVALID', async ({ page }) => {
    test.setTimeout(60_000);
    const broken = structuredClone(gearedFixture.legacySaveObj);
    const receipts = broken.receipts as { commands: unknown[] };
    receipts.commands.pop();
    broken.revision = receipts.commands.length;
    await assertInvalidSnapshotRejected(page, JSON.stringify(canonicalJson(broken)), unsupportedNotice);
  });

  test('boundary: real 326 fixture with extra key in receipts.initial falls back to INVALID', async ({ page }) => {
    const broken = structuredClone(gearedFixture.legacySaveObj);
    ((broken.receipts as { initial: Record<string, unknown> }).initial).extra = 1;
    await assertInvalidSnapshotRejected(page, JSON.stringify(canonicalJson(broken)), unsupportedNotice);
  });

  test('boundary: double-stringified current TRIAL save (with purpose) falls back to INVALID', async ({ page }) => {
    await assertInvalidSnapshotRejected(page, JSON.stringify(gearedFixture.currentSaveJson), unsupportedNotice);
  });

  test('boundary: non-canonical pretty-printed 326 fixture falls back to INVALID', async ({ page }) => {
    await assertInvalidSnapshotRejected(
      page,
      JSON.stringify(JSON.stringify(gearedFixture.legacySaveObj, null, 2)),
      unsupportedNotice,
    );
  });

  test('boundary: real 326 fixture with unexpected producerId falls back to INVALID', async ({ page }) => {
    const broken = structuredClone(gearedFixture.legacySaveObj);
    const receipts = broken.receipts as {
      commands: Array<{ producerId: string }>;
      byProducer: Record<string, unknown>;
    };
    receipts.commands[0].producerId = 'OTHER_PRODUCER';
    receipts.byProducer = { OTHER_PRODUCER: receipts.byProducer.OPENING_UI };
    await assertInvalidSnapshotRejected(page, JSON.stringify(canonicalJson(broken)), unsupportedNotice);
  });
});

test('empty string snapshot is treated as NONE (no saved data) with no error notice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // 空文字列 ("") は未保存 (null) と同様に「保存なし (NONE)」として扱い、
  // 再開ボタン無効・エラー通知なし（初期状態）になることを明示的に検証する。
  await page.addInitScript(
    ({ key }) => {
      sessionStorage.setItem(key, '');
    },
    { key: STORAGE_KEY },
  );
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
  expect(await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY)).toBe('');
  await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
  await expect(page.locator('.nb-trial-notice')).toHaveCount(0);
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
