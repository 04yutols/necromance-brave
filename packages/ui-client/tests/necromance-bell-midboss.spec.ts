import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import {
  NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION,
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
 *   (4) receipts.initial に purpose:'TRIAL' のみを補った候補が decodeNecromanceSave の決定論リプレイに合格。
 *   旧形式に似せた 8 種の破損・部分一致データが LEGACY ではなく INVALID（未対応の形式）に倒れることを境界テストで検証。
 *   空文字列 ("") が NONE（保存なし・再開ボタン無効・エラー案内なし）扱いになる意図をコードコメントと専用テストで明示。
 * - 残指摘2（再開後の進行を対照経路と比較）:
 *   独立した2コンテキストで同一初期条件（geared-1）・同一操作列を実行し、
 *   (a) 途中で保存→別プリセットへ再読込→再開して複数手進める経路と、(b) 保存も再読込もせずに進める対照経路で、
 *   分岐直後（T0）および以降の複数手（T1-T3）すべての CTB カウント・手番・行動順・revision・auditDigest・
 *   耐性・予兆・防護軽減が完全一致することを検証。
 * - 残指摘3（実フィクスチャに近い旧保存での検証）:
 *   ラウンド2では現行実装から再構成していたが、ラウンド3で下記へ置き換え済み。
 *
 * 差し戻し対応ラウンド3（552b82d / 5a2ed00 に対する Codex 3回目レビュー残件1-2）対応・検証記録:
 * - 残件1（旧版コード 326ecb7 で生成した固定フィクスチャの埋め込み）:
 *   現行実装からの動的再構成を廃止し、git commit 326ecb7 のコード自体を独立 worktree でビルド・起動し、
 *   Playwright Chromium で操作して sessionStorage から実取得した保存文字列 2 種
 *   （geared-solo 戦闘途中 / ungeared-1 初期、両 rulesetVersion）を固定定数として埋め込み、
 *   SHA-256 照合のうえ LEGACY 判定・案内文言・再開無効化を検証。
 * - 残件2（リプレイ照合コメントの過大表現修正）:
 *   BellTowerMidbossTrial.ts の isLegacy326Snapshot コメントを、生成元の証明ではなく
 *   旧試作 326ecb7 形式と整合するデータであることの確認にとどまる旨の正確な表現へ修正。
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
  const intentImmuneEl = page.locator('[data-intent][data-interrupt-immune="true"]');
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
    intentImmune: (await intentImmuneEl.count()) > 0 ? await intentImmuneEl.getAttribute('data-interrupt-immune') : null,
  };
}

/**
 * 旧試作コミット 326ecb7 のコード自体を実行して取得した固定フィクスチャの生成手順:
 *
 * 1. 対象コミットと実行コード:
 *    - コミット: 326ecb7（「第4エリア「鐘楼跡（仮）」中ボス「鐘守の怨霊（仮）」の案A戦闘試作とCTB検証を追加する」）
 *    - 実行対象: 326ecb7 の `packages/cardinal-engine` / `packages/core-runtime` / `packages/ui-client`
 *      （特に `packages/ui-client/src/necromance/BellTowerMidbossTrial.ts` の旧保存実装
 *      `sessionStorage.setItem('nb-bell-midboss-trial-save-v1', JSON.stringify(encodeNecromanceSave(save)))`）
 * 2. ビルド・起動手順:
 *    - `git worktree add --detach <tmp-worktree> 326ecb7` で 326ecb7 を独立展開し、
 *      worktree 内の `@necromance/*` を指す workspace リンクを用意して
 *      `npm run build -w @necromance/cardinal-engine && npm run build -w @necromance/core-runtime && npm run build -w @necromance/ui-client` を実行。
 *    - 326ecb7 の `packages/ui-client` で `npm run preview -- --port 4199 --strictPort` を起動。
 * 3. Playwright Chromium（viewport 390x844）での操作と取得値:
 *    - フィクスチャ A（`LEGACY_326_GEARED_SOLO_MID_BATTLE_GZIP_B64`）:
 *      `/bell-tower-midboss-trial.html?preset=geared-solo` を開く -> `[data-intent]` 表示待ち ->
 *      `button[data-command="NRA_BIND"]` をクリック -> `button[data-trial-save]` をクリック
 *      （通知: `途中保存しました（28 CTB）。`）-> `sessionStorage.getItem('nb-bell-midboss-trial-save-v1')` を取得。
 *      実測値: 210,018 bytes, schemaVersion `1.6.0`, rulesetVersion `NB-EQUIPMENT-1.3.0`,
 *      worldId `bell_trial_NB-EQUIPMENT-1_3_0`, seed 42, purpose なし, revision 134, CTB 28,
 *      SHA-256 `888a0d30b27fee636d7114d601400d8f4ebaece26f2618184bebde30dbb2c5e3`。
 *    - フィクスチャ B（`LEGACY_326_UNGEARED_1_INITIAL_GZIP_B64`）:
 *      `/bell-tower-midboss-trial.html?preset=ungeared-1` を開く -> `[data-intent]` 表示待ち ->
 *      `button[data-trial-save]` をクリック（通知: `途中保存しました（12 CTB）。`）->
 *      `sessionStorage.getItem('nb-bell-midboss-trial-save-v1')` を取得。
 *      実測値: 207,028 bytes, schemaVersion `1.6.0`, rulesetVersion `NB-CAMPAIGN-ENTRY-1.14.0`,
 *      worldId `bell_trial_NB-CAMPAIGN-ENTRY-1_14_0`, seed 42, purpose なし, revision 148, CTB 12,
 *      SHA-256 `64decaf1f692b4597eff59aeeba97f740f43beb3a319715a0439821b04da1f9d`。
 * 4. 定数埋め込み形式:
 *    - 生文字列のまま埋め込むと二重JSONエスケープを含め約 500 KB に膨らむため、
 *      取得した生文字列をそのまま gzip (level 9) + base64 化した固定定数をファイル末尾に保持し、
 *      テスト実行時に `gunzipSync` で 1 バイトの差異もなく復元したうえで上記 SHA-256 と照合する。
 *    - 復元・照合の過程に現行実装の生成ロジックは一切介在しない。
 */
const LEGACY_326_GEARED_SOLO_MID_BATTLE_SHA256 =
  '888a0d30b27fee636d7114d601400d8f4ebaece26f2618184bebde30dbb2c5e3';
const LEGACY_326_UNGEARED_1_INITIAL_SHA256 =
  '64decaf1f692b4597eff59aeeba97f740f43beb3a319715a0439821b04da1f9d';

type DecodedLegacy326Fixture = {
  readonly legacyPayload: string;
  readonly legacySaveObj: Record<string, unknown>;
};

function decodeFixedLegacy326Fixture(
  gzipBase64: string,
  expectedSha256: string,
): DecodedLegacy326Fixture {
  const legacyPayload = gunzipSync(Buffer.from(gzipBase64, 'base64')).toString('utf8');
  const actualSha256 = createHash('sha256').update(legacyPayload).digest('hex');
  if (actualSha256 !== expectedSha256) {
    throw new Error(`Legacy 326ecb7 fixed fixture SHA-256 mismatch: expected ${expectedSha256}, got ${actualSha256}`);
  }
  const innerJson = JSON.parse(legacyPayload) as string;
  const legacySaveObj = JSON.parse(innerJson) as Record<string, unknown>;
  return { legacyPayload, legacySaveObj };
}

async function assertNoHorizontalOverflow(page: import('@playwright/test').Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
}

async function openTrialSkills(page: import('@playwright/test').Page) {
  if (await page.locator('[data-battle-skill-back]').count()) {
    await page.locator('[data-battle-skill-back]').click();
  }
  if (!await page.locator('[data-skill-sheet-list]').count()) {
    if (await page.locator('[data-battle-close]').count()) {
      await page.locator('[data-battle-close]').click();
    }
    await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
  }
  await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();
}

async function closeTrialSkills(page: import('@playwright/test').Page) {
  if (await page.locator('[data-battle-skill-back]').count()) {
    await page.locator('[data-battle-skill-back]').click();
  }
  if (await page.locator('[data-battle-close]').count()) {
    await page.locator('[data-battle-close]').click();
  }
}

async function runTrialAction(page: import('@playwright/test').Page, abilityId: 'NRA_HERO_ATTACK' | 'NRA_HERO_DEFEND' | 'NRA_BIND') {
  if (abilityId === 'NRA_HERO_ATTACK') {
    await closeTrialSkills(page);
    await page.locator('button[data-command="NRA_HERO_ATTACK"]').click();
    return;
  }
  await openTrialSkills(page);
  const row = page.locator(`[data-battle-select-skill="${abilityId}"]`);
  if (!await row.getAttribute('data-command')) await row.click();
  await page.locator(`button[data-command="${abilityId}"]`).click();
}

test('390px: Bell Tower mid-boss telegraph, defend mitigation, reset, bind -> interrupt immunity -> save/resume -> defend', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');

  const intent = page.locator('[data-intent]');
  await expect(intent).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(intent).not.toContainText('CTB');
  await expect(page.locator('.nb-order ol li').first()).toHaveAttribute('data-role', 'PROTAGONIST');
  await expect(page.locator('.nb-order li[data-role="ENEMY"]:not([data-repeat]) .nc-intent-icon')).toBeVisible();
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
  await expect(page.locator('.nc-battle-actions [data-battle-panel="skills"]')).toBeVisible();
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_HERO_DEFEND"]')).toBeVisible();
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toBeVisible();
  await closeTrialSkills(page);
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-390.png`, fullPage: true });
  }

  // 1. Defend 1st Bell Strike and confirm prevented damage is visible
  await runTrialAction(page, 'NRA_HERO_DEFEND');
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
  await expect(page.locator('[data-trial-log]')).toContainText(/防護で \d+ 軽減/);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-defended-390.png`, fullPage: true });
  }

  // 2. Reset to identical start and Bind 1st Bell Strike -> 2nd Bell Strike arrives during interrupt immunity
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-prevented]')).toHaveText('累計防護軽減: 0');
  await expect(intent).toContainText('鐘撃');

  await runTrialAction(page, 'NRA_BIND');
  await expect(page.locator('[data-trial-interrupts]')).toHaveText('妨害: 1回');

  // Advance with basic attacks if Hero acts once before 2nd Bell Strike is prepared
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent][data-interrupt-immune="true"]').count()) break;
    await runTrialAction(page, 'NRA_HERO_ATTACK');
  }

  await expect(page.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();
  await expect(intent).toContainText('鐘撃');
  await expect(page.locator('[data-omen-panel]')).toContainText('中断耐性中');
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-immune-390.png`, fullPage: true });
  }

  // 3. Mid-battle save & resume preserves telegraph, turn, and interrupt immunity
  const immuneIntentText = (await intent.textContent()) ?? '';
  await page.locator('button[data-trial-save]').click();
  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-intent][data-interrupt-immune="true"]')).toHaveCount(0);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();
  await expect(intent).toHaveText(immuneIntentText);

  // 4. Defend against 2nd Bell Strike while immune
  await runTrialAction(page, 'NRA_HERO_DEFEND');
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('320px: readable layout and wounded/low-SP preset falls back to Defend', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await expect(page.locator('[data-intent-target]')).toHaveText('主人公');
  await expect(page.locator('.nb-order')).toBeVisible();
  await expect(page.locator('button[data-command="NRA_HERO_ATTACK"]')).toBeVisible();
  await expect(page.locator('.nc-battle-actions [data-battle-panel="skills"]')).toBeVisible();
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_HERO_DEFEND"]')).toBeVisible();
  await closeTrialSkills(page);
  await assertNoHorizontalOverflow(page);

  if (SCREENSHOT_DIR) {
    await page.screenshot({ path: `${SCREENSHOT_DIR}/bell-midboss-initial-320.png`, fullPage: true });
  }

  // Switch to wounded / low-SP preset
  await page.locator('[data-trial-preset-select]').selectOption('wounded-lowsp');
  await expect(page.locator('[data-intent]')).toContainText('鐘撃');
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toBeDisabled();
  await expect(page.locator('[data-battle-select-skill="NRA_HERO_DEFEND"]')).toBeEnabled();
  await runTrialAction(page, 'NRA_HERO_DEFEND');
  await expect(page.locator('[data-trial-prevented]')).not.toHaveText('累計防護軽減: 0');
});

test('undead-targeted Bell Strike never recommends Hero self-defend mitigation, and resume restores preset selection & reset target', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // Finding 3: save under geared-1 (1 undead), switch to no-bind, resume -> select & reset return to geared-1
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toBeEnabled();
  await closeTrialSkills(page);
  await page.locator('button[data-trial-save]').click();

  await page.locator('[data-trial-preset-select]').selectOption('no-bind');
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('no-bind');
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toHaveCount(0);
  await closeTrialSkills(page);

  await page.locator('button[data-trial-resume]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-trial-preset', 'geared-1');
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toBeEnabled();
  await closeTrialSkills(page);

  await page.locator('button[data-trial-reset]').click();
  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await openTrialSkills(page);
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toBeEnabled();
  await closeTrialSkills(page);

  // Finding 2: with 2 undead, bind 1st Bell Strike -> when 2nd Bell Strike targets an undead ally during immunity,
  // guidance must NOT claim Hero self-defend mitigates it.
  await page.locator('[data-trial-preset-select]').selectOption('geared-2');
  await runTrialAction(page, 'NRA_BIND');
  let sawUndeadTargetDuringImmunity = false;
  for (let i = 0; i < 6; i++) {
    const immuneCount = await page.locator('[data-intent][data-interrupt-immune="true"]').count();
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
    await runTrialAction(page, 'NRA_HERO_ATTACK');
  }
  expect(sawUndeadTargetDuringImmunity).toBe(true);
});

test('current fixed-version save resumes with preset, immunity, turn, CTB count intact after reload and continues progression', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bell-tower-midboss-trial.html?preset=geared-1');

  await runTrialAction(page, 'NRA_BIND');
  for (let i = 0; i < 4; i++) {
    if (await page.locator('[data-intent][data-interrupt-immune="true"]').count()) break;
    await runTrialAction(page, 'NRA_HERO_ATTACK');
  }
  await expect(page.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();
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
  await expect(page.locator('.nb-trial-notice')).toHaveText('途中保存しました。');

  await page.goto('/bell-tower-midboss-trial.html?preset=no-bind');
  await expect(page.locator('button[data-trial-resume]')).toBeEnabled();
  await page.locator('button[data-trial-resume]').click();

  await expect(page.locator('[data-trial-preset-select]')).toHaveValue('geared-1');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-trial-preset', 'geared-1');
  await expect(page.locator('.nb-trial-notice')).toHaveText('保存した状態から再開しました。');
  await expect(page.locator('[data-trial-count]')).toHaveAttribute('data-trial-count', String(savedCount));
  await expect(page.locator('[data-trial-count]')).toBeHidden();
  await expect(page.locator('.nc-battle-decision[data-ready="true"]')).toBeVisible();
  await expect(page.locator('.nc-battle-decision h2')).toHaveText(savedTurnHeading);
  await expect(page.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();
  await expect(page.locator('[data-trial-immune]')).toHaveText(savedImmuneText);
  await expect(page.locator('[data-intent]')).toHaveText(savedIntentText);
  await expect(page.locator('main[data-revision]')).toHaveAttribute('data-revision', savedRevision ?? '');
  await expect(page.locator('#nb-opening')).toHaveAttribute('data-audit-digest', savedDigest ?? '');
  expect(await readTurnOrder(page)).toEqual(savedOrder);

  // Advance 1 step after resume and verify CTB progression continues cleanly
  await runTrialAction(page, 'NRA_HERO_DEFEND');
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
    await runTrialAction(resumePage, 'NRA_BIND');
    await runTrialAction(controlPage, 'NRA_BIND');

    let resumeLeadAttacks = 0;
    for (let i = 0; i < 4; i++) {
      if (await resumePage.locator('[data-intent][data-interrupt-immune="true"]').count()) break;
      await runTrialAction(resumePage, 'NRA_HERO_ATTACK');
      resumeLeadAttacks++;
    }
    let controlLeadAttacks = 0;
    for (let i = 0; i < 4; i++) {
      if (await controlPage.locator('[data-intent][data-interrupt-immune="true"]').count()) break;
      await runTrialAction(controlPage, 'NRA_HERO_ATTACK');
      controlLeadAttacks++;
    }
    expect(resumeLeadAttacks).toBe(controlLeadAttacks);
    await expect(resumePage.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();
    await expect(controlPage.locator('[data-intent][data-interrupt-immune="true"]')).toBeVisible();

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
      await runTrialAction(resumePage, command);
      await runTrialAction(controlPage, command);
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

test.describe('legacy 326ecb7 fixed fixtures and boundary classification', () => {
  const unsupportedNotice = '保存を読み込めませんでした（未対応の形式）。同じ条件でやり直してください';
  let gearedFixture: DecodedLegacy326Fixture;
  let campaignFixture: DecodedLegacy326Fixture;

  test.beforeAll(() => {
    gearedFixture = decodeFixedLegacy326Fixture(
      LEGACY_326_GEARED_SOLO_MID_BATTLE_GZIP_B64,
      LEGACY_326_GEARED_SOLO_MID_BATTLE_SHA256,
    );
    campaignFixture = decodeFixedLegacy326Fixture(
      LEGACY_326_UNGEARED_1_INITIAL_GZIP_B64,
      LEGACY_326_UNGEARED_1_INITIAL_SHA256,
    );
  });

  test('legacy 326ecb7 trial save (geared-solo mid-battle fixed fixture) disables resume and shows legacy notice', async ({ page }) => {
    test.setTimeout(60_000);
    const receipts = gearedFixture.legacySaveObj.receipts as { initial: Record<string, unknown> };
    expect(receipts.initial).toEqual({
      rulesetVersion: NECROMANCE_EQUIPMENT_GUARDHOUSE_VERSION,
      seed: 42,
      worldId: TRIAL_EQUIPMENT_WORLD_ID,
    });
    expect(Object.hasOwn(receipts.initial, 'purpose')).toBe(false);
    expect(gearedFixture.legacySaveObj.revision).toBe(134);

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

  test('legacy 326ecb7 trial save (ungeared-1 initial fixed fixture) disables resume and shows legacy notice', async ({ page }) => {
    test.setTimeout(60_000);
    const receipts = campaignFixture.legacySaveObj.receipts as { initial: Record<string, unknown> };
    expect(receipts.initial).toEqual({
      rulesetVersion: NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION,
      seed: 42,
      worldId: `bell_trial_${NECROMANCE_CAMPAIGN_GUARDHOUSE_VERSION.replace(/[^A-Za-z0-9_-]/g, '_')}`,
    });
    expect(Object.hasOwn(receipts.initial, 'purpose')).toBe(false);
    expect(campaignFixture.legacySaveObj.revision).toBe(148);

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
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/bell-tower-midboss-trial.html?preset=geared-solo');
    await runTrialAction(page, 'NRA_BIND');
    await page.locator('button[data-trial-save]').click();
    const rawEnvelope = await page.evaluate(key => sessionStorage.getItem(key), STORAGE_KEY);
    expect(rawEnvelope).toBeTruthy();
    const envelope = JSON.parse(rawEnvelope!) as { preset: string; save: string };
    const doubleStringifiedCurrent = JSON.stringify(envelope.save);
    await page.evaluate(
      ({ key, value }) => sessionStorage.setItem(key, value),
      { key: STORAGE_KEY, value: doubleStringifiedCurrent },
    );
    await page.reload();
    await expect(page.locator('button[data-trial-resume]')).toBeDisabled();
    await expect(page.locator('.nb-trial-notice')).toHaveText(unsupportedNotice);
    await expect(page.locator('.nb-trial-notice')).not.toHaveText(LEGACY_SAVE_NOTICE);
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

// 326ecb7 実取得フィクスチャ定数（gzip level 9 + base64、生成手順はファイル上部 decodeFixedLegacy326Fixture コメント参照）
const LEGACY_326_GEARED_SOLO_MID_BATTLE_GZIP_B64 =
  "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" +
  "V8g+2k1nraIvOCH6YuzEVmQlxJQYCofKN4rFggRDtXSXg1lMPmecrdJeypIzc1Gf91lMDVBDCVHbUFRi9gKWdC4m45wKmuzk+hR3" +
  "PU7NORY0Ldag2xQ0nQ6L1LxqseZb0NSpmOzaNUHzLGmaF/nwlyVNF0uaujlWOxfHCqisIgPWx4BotBbl0fjscsi5KPdySpps8CoY" +
  "8FCSi0q8KcBEMRV0lbPfXVrS9Mby12+trN4ZHEcuqWmK7E0yhUgAQYLLGYOCAZ7ttKbp+e//7ac//bOK7fvgZ7Otafra8tL9k2+f" +
  "r2rCVlVNQOZiYZPms9ImnFbadK3CJlB+qLRJjS9sUmd1TX6osEkN1TWpkbImGClrcm4+di6S0WKMnpSvS9yZoNhprHSvSnh2ZU2t" +
  "bPnKZU2O5yIezB4cZ4/k6+iVMMdUXMk6pljKLHhkxyE+LyOUbRXLuy6hrGsVAtWq621DiSlOuLgExMkHJ47EomG0FTj4+WT8G0Mv" +
  "e+Gfh2TLai6yJdDRW89U+QxEee+0tTYEKcWjdvxyOGbPaCznQVuplU0WlJOQs8MAgsaQoCQdsSJNR+UM87FhVinGFI1zXhevK0y5" +
  "GLRQktFwHmt1XZZZj9PYVS8Q0c6aZhZAq6mDuEBFO2ueWeemkt1epKKdFc8st4p3auhoSgGjZ0gkCahQ9iFrNinFnNDV1OyoKd1f" +
  "Wt+8DLaX+tJ4eOPO2r2V1ZOAcZb9nb1np1eBkVm1CgNq7E6fm4wUg+Kc857AxWjQMwUPxnG0PAf63FNu65fBnlsMuiIB0HIIKQaw" +
  "KkIkA4p8FB7luuZWgTvdEW+fkzbArMUIRBtFmaJJAXswEL3i6yM+PUaIvm7W3ntjHEYpohPrQpD4fLZlPOKzweydC551P4xwq9iZ" +
  "po5YT2RBTck550KCbADQaPBKYcoqzyBfWG9fs4lTq/kXl1xC3DTVEIZ1ZfuOU765L3l7cFw6t4pPVbQhB9uhXh/9yKX09NEtk5K4" +
  "QoDaWXLgUhYSYw2QgewG0M6dvXR2LnttZfnunYEdPto+7NWj3EYocqf+fuMB1U34xoV/3tjuyWmwZOA5qmtZem25H6k4PBlqsws1" +
  "3x7vf96p8RfJE164vLq5/tbo2wf/f3N9eXnz9K/Ro9SFH7kDW68vbdahfbuRnJxUNTbbwOMQt3vbu4829p7unOrycO/pTjurO73x" +
  "H3/nl8ff+YPj9392/P7fHH/nn/smf7D7aKMXenJ48mtPYuj10b0I1viKEq1f2+uFR3u724dXiZIeSnMgquyVlXWhrta9g8H0mpBF" +
  "DQcM/bkvgzW4dPv28sZGczccim/YSkqBUUUfbLSFArEzxvYX+NL6vXPBkOS5Xu7QKjEWfXSiletH3/rsK8OvjqQxpCQlaGEoSRN4" +
  "kv5B4I3lpTuj34baLBMUQ2DxCGgjkRsgZk+iIEPfFwbkLDFJVqjqOnSaihrsLzXucxqsH4n83Fra2Bza/yfFfSa/ftgKPvuDP/z0" +
  "Z9972XEf+DzEfRjmE/a5eVWNXmpgYzT6vb+arUb7Ft+WnchzN34iPVdlDrMTAQw3g3JD7ER2LDsRuonqVNdR52Xe5aI6v1hkU45n" +
  "pk6tJpFNjVdnA+w/Uefgej0LfV66t1zU5yf/+N9ffPDhJz/+zWy12ux4L0WpGhrC5VG9grJ2ZutU+/GKbdbv/kl0fohGbHihNvD+" +
  "Ga3Uy44YFzX76a8+/uSXP5+xWs/OPm2V62jGa/bCiu0bwIhqUZ1XLrrhXIqdsKc2d8kx6m21qeI43bbpsuh0cDFatoWi9t5qHUmX" +
  "QcXsqWJPmyt+XnJj1CyERTwj+SufkVrnO0222kcJBBUnoz1rq7NFmZDv/Ny7YWRzUamMszstKTfBC+vxXrjP8Xiyv+rpXnj568u3" +
  "H1Q/PF25oCA1d0sDRpKrbH61uiVNaIv6/IMfv/jhd75gbVGd8TPj6WTq1hbVXdoW9aJql5ZfX9mYelO1JqGVwuAClGhCpoI2nl+x" +
  "H33/0199/OX2ev3tVc9ie23tj50DR5Yts3XFJ+MVJ4MaJvjj3x3tWrygXX1euxqGtIuTNttmJc5Uu1+2qP68t6i++SUJ9heLBPvm" +
  "lxDALx4E8BtNhqvXk5MESArpseRb4VAe7G7/3lOps+0jHuqzT5vP7m/3nt3f2+6D+bH/+c5eelvynRMbaLCFNVf79CDJ4a1nFS88" +
  "wFucJP6mty4/hV6cB4icvAJikehYx5q8K2B8UB6AVGERhVZavALF2iKg2VbMBgFbklBUsOLQeAwtXuGQONqsk49WexND8I6cjoF9" +
  "sghtJuJChTIU8h5iLEC63iykUAQbhWuyeOorpudRzyA3xH7SW6YSfk8dyHQE4dRXCEhBIJd1LMkUpxMDs69Zh1iyvVwcLROBQ9KA" +
  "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" +
  "n3z/8vmP333/21/8074/9PCtWEb/8b0K8l0ceCeL2xX9d7dr2H+7/DxdPr731bfHvb3doi7/x/N6OazCbE4ImXKD4gGtTGemRpnq" +
  "vN7X9fWjh9/ef3z/4YPHl58//OZXv35yigoevvZ6lB8+XBMPv+SH8UONmvI0B+CcrVoHtMI8S8LKJCSp2puRXtf/kWAuKWWLeErr" +
  "nBIyt8SacsPks+/1+EX589Pn5a0ePX3Ti/TD6Fft6tmunSj2uO/lij/hX25R//2XD/pf2DR5b9OsDO1j9/jQpCl1Onu/of+R1bz/" +
  "8MHlf3v4+aHDsf0+vrprSTv24J35wZ9edx49/ObJexU//6n1Zr58/sNuF58f2rH2yvL4xQjept1eXz+/pSZ5VYuaF3WZrpWswcxT" +
  "kbQzE6vk2vk0LaLTtWj7g/8BL9Ch0uddmcZ/DUV6pye7Jrny+sdX787j86/2x/xOpw6Hf/mv9x59eYJq6TQftYBJ4lrTqFjcCdS8" +
  "p6S5naZacrpqbX/w0wP10+vVjWcq/S0qBQiW0JrVNid3xnDX82ToSKhZT1MpO12ltj/406vUe9XPT+49evKfXq12/eM3N7JjZbg0" +
  "MmPKUroCW9KUOlRsEc4hynAofCrPfn9oaH/0mwNx6KsXo12NV28b5R+/X6W+qoIC0oZbqbM7+WDOSYb4KKVl8JxPU0E/XQW3P/jT" +
  "q+DjJ4/u//PFz0LvTlWUhdqVcNxv7uOcJbTXNYB8eHu9/FC+G2/5Ul+OH8rVs6tn3/36xW9/8U+Zg8nh5fOnT/cs1Ds2+hscCmdu" +
  "ZlOLbbapxTnViTXlbI1kljmHCvjsJz6kcIb3sP3F/2JqvP0S3rkan7SEvRrv6E/eqTEvtTjbOy1235Fx3bESS1Gl1rGkTmMmnTNK" +
  "oVpXTUZNy8dX4u0vfnqL/47fYrKttxh3vEVv32LYTdO9YzV2b8NT6NEo1QgNUNSUqtfhy/D1MTXOp6vx9hf/q6jxGTDyIyDZW9X4" +
  "jCXstVjSNS3e0ZPeeIvtPS12JjiqxCfvZds1s9k7Um4cccLOo83ZSUnilZx46mN8RiRp+4ufEMXfMaIQ2kAUuGN3fqPFshuge8dP" +
  "MfVu3BCbmaJ2YAPVNLpQZGoXOaWPoMTbX/yEKP6OEYVeh8W7aR7XtXg/5eCddwc/gXcHXufwmUbrVqIqvGtrBU2hDSE8NTXEZ7zF" +
  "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";

const LEGACY_326_UNGEARED_1_INITIAL_GZIP_B64 =
  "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" +
  "bGTOXjrOg9ocYdoGYdoawrQdmtQeedDipfmsgt1Ll8HRpgUN3t05BPX8vLrW0sSNGNnzS9KB4BgVW1uUUthoCDXxuBkSkjnGNEhk" +
  "2Eefxz9sgzBtDWHaDGF6wyPuKK1I8xqUBtYgImsPCcyiBrAm2UmSrgtHqsPDtLXmKhjtCLxliwVmTdVbZiOGmptqAbSUILQwkrdE" +
  "ms94gzBtFXDNEJcOTUGGy3tny0bdakghOMlQJE2dcGBEDq7yRb3HOLxl+8AM1XqkY14uW5QiZUscITVG7T5zVfNWSNmUZIfYm9nf" +
  "pyn/cPn9D/+Wr/vVLVHu7RCmj/h3T25fX755/aL/L/+WL5akczcD/OvbXq97O//pw8IXf/jVm7f9Kl9v/v7vf/jVny5f3/35x2e/" +
  "ffrsD7/yz3979aa9r/1q9gn+z/cGFL9Y18GdDwjmA2r93fXl6+kL21/0BC7Onr08//30S2bj/fr5d2fHDxe/WJcRmw837hruuHx9" +
  "eWu0zx4/vzh79uXzb5+9PDu/+M3T8xcvdw/8wzcdP3r6Yl1GYj56nI8+l8tXl9d/uxn6+aOL352dP7949PLloy//dXvFrnq9vvxz" +
  "/8Ov/vn1+1evbs/k0ZcvL37z/Pzr6Rt/fNP65rc8f3Y2feXtm1eX9W9f/pBff9/9DP+7T/Pd9dXln/rjy9ft8vX30/f/69nZN9P3" +
  "X+er7/v1zVgu+uv+498udBKj88YbLXJMLsPQqNEk/bcp/j128dIX69WU88Wjhavz6Ml3j559+YBTyF+s0+7nQ0mf99EXT75YpyPN" +
  "F49PsY/6xXrCaD4UOWQfHz999uS/6AbaF+txjfmq6Sk2EMKiPQ37BmOfr+K0fMtwZC8egfB5/ab1W0RPsB8+7cBP9Yc3l7VvF+N/" +
  "fPv0/Owu/Lj9xTdv3765un7/+tZ6X9z62ilmugi8YC/ygnggUnzx6DdnHxMowiLWgr1gC3DhnTo/+/L5dw8BfrAIXmAveoEd8KW+" +
  "udockyfPv3767OnzZ5vL1d++evO33m55Nn4x/nzZ3udXF+zkFq89sZCH93PwTitDU655IjFv3JsP8/zm/OybR+cPWfVFZAR7oRGk" +
  "Q4/Jy/Ozs5cf9aAs4hHYC0hgByK5fP1nH/T3twf94tvz785+vzjwp8++O3vx8ulvH718yPgXQQzsRTEghy750ydnFy9+d/bVVx91" +
  "2RdRBOyFEaBH+3ILY/8ZvlxchB5xL/SATxJ7VOi9ewlM6jnlQCg1hAgGRq6xZA9Yv0XsEfdijxhOASTjchxkryWPcJLRLFrbuD/O" +
  "ET+frWn9Fo1/3Gv8I55kNxeNf9xr/CN93s1p/RZBRdwLKmI6yW4u4oW4Fy/Ek0Qw4qL1j3utf5TPZ2tav0UYEvfCkKin9eA+/kxx" +
  "Ea/gXrwS7R8GzXERIuBeiIDhGGj7b09ffPNRR70IJXAvlEA4GtnuH/rPALa4nGPZCz7wkwQfYBmsds+0avGWIDFoa0VCRJSWxgPW" +
  "bxF84P40z0nABy6CD9wLPvAkiRNcNOW415Rj+ny2pvVbBB+4F3zgScAHLoIP3As+UD7v5rR+i+AD94IPPDH4+PgzpUXwQXvBB/7j" +
  "wActgg/aCz7oUPCxCfd9xAEv4g7aizvoeNzx228fnT95+ujZxydILGIP2os96JPEHpoGNC/0GjGU4TVOpirFvBV3NHzIPVtmmOzF" +
  "HnQS7EGL2IP2czZOgj1oEXvQXuxB6fPZmtZvEXvQXuxBJ8EetIg9aC/2IPm8m9P6LWIP2os96CQ8jrSID9JefED2eTen9VsEK2kv" +
  "WEnh8/pN67eIndJe7JTg8/pN67eI29Je3JbiSV6TRRSU9qKghJ8Ws+/jb+Myx3YvYEv0+RpM67cIMdN+ZvBJMlVpEbClvYAt8efd" +
  "nNZvEWKmvRAzyX/3Z2QRW6a92DKdBFvyIrbkvdgyfcaWm/VbxJa8F1tyOIwg9/zxi7Pz784uzs++fvT02YsTUOR4Ed3xXnTHcNgM" +
  "vnr+/F8vHp0//3Z7oz/y6BexFe/FVhwPG/2Xz5/95un51xffPHrx4tFvz04xg0U8xnvxGC9zcV9+e/6AgjdexDi8F+Mw7VrOG4bt" +
  "h1t4FOn2i3vc4mcvXp5/++XLB0xquSJpL/Dg9Evxi7+49xMNA8YYZOI39Ey5SMUQoiYGVyKc/0SKaqalU8yunWsjpNStssv51FDK" +
  "x+Iw8yJs4v0VSrtg01XPN7/jqycXL7769umXmxtW3uSr9l2/2v6wR9h//ej87NGvHz9/dP7k1/Gfwj+FfeF1D8H79z5gbouQhvdC" +
  "GpZDKlB95BcvXt6Yp8tXffsZ7169v6z9Ir99e/Um1x8uevbq36MHvwgreC+sYP0Yg3+br6/evHpAudsi/JC98IM/SfgRsI3KhDVy" +
  "D95nEGOMOTeOxTsPxges3yL8kL3wQ07CE5ZFKCF7oYSchCcsi9BA9kIDOUnYRRbNvOw183KS5JMs2nnZa+eFPt+7af0WIYXshRRy" +
  "kliGLFcN7zXKcpLkkyyaUdlfOSyLxI2vH708O3/66KuHMzdOcAwWja7sNbryUYxuu8qXry/+kl/96QHF3YuGV/caXrGPMfKay+Xr" +
  "/gCUo4v2TvfaOw0fY9ib/32fr/sDRr5oG3WvbVT4GCMvb969e8CYFy2o7rWg+mmSXVumGtFlv2NyicNOHGPXPkbW5m7i0eu3aPN1" +
  "r83Xk9h8XbT5utfm60kIJ7poQXWvBdWTWFBdtKC614LqaZQ3lqU39lpQ/bRi6ye4cIv2WPfLb5wktm6LNtb22li1k4xm0XTaXtNp" +
  "J3EVbdEc2l5zaPDZtEzrt2iaba9ptpM4t7Zo6GyvobOTGDpbNHS219DZSQydLRo622voLH0+6dP6LZpm22ua7SSm2RZNs+01zSYn" +
  "Gc2y2tRee2d68Nl6cvabs384XvihX725gKLeeSllbxs9ehuWE9qIrVkp1Yu1jhfIWlHI2i+RZacR7FqWnAoLmlPhNANa1nAK+0Wc" +
  "ApxmQMtSS2G/1lKIpxnQspRS2K+lFPDzA79ZwmX9p7BfACrQafZ0Wagp7FdqCp+N9nYJl4Wjwn7lqMAfI+DV/3p5/ZBhL+tFhf2C" +
  "UUFWE9wvn//bs0112O+ef/vi7OMnsCEs60aF/cJR4edFpL9/n6/aD2/ev+sX11e5/undQ+QWl43xfr3KzbQ/yuD/kq/rD2/fPCQB" +
  "D2t6kfuN96epGFms1FKaImI0zNxSsJQrNA0tZh4PWcJluLGkGXkauLGi7Lgg7QingRsryo0L0o2ApxnQsvFeUG+E0xjvFZXFBZlF" +
  "SJ+v4WYJl433guwj8Gn2dNksL+g4gpxmQMuGdkGhEfTEWe4TnIdlNUdYkHOEj2aZ65v3V9d/y1ftIeNftsz75RQhho81/nfXb173" +
  "i9Jf1x8eMoMVLeX9hjHCx5pBvmwX5c1fHzL6ZSsaFwSS48ca/bh68/ohqG5ZLRH2yyXCol7iUWN/WPYelqUVYb+2Inya4ooRlNE7" +
  "PRnVTGSUWgBDqCiY6sCHLOEymNgvrwin0VeEZYFF2K+wCKeRWIRljUXYL7II8TSmeVm0EParFkI8TReGZW1B2C8uCNE+X8PNEi4b" +
  "8P1ih4CniYsvyxjCfh1DwNM4qrjSgmC/icXTOKrLQn+ACz0G8POp3yzhsv3eL08Ip9EnhGWBQtivUAifpkThKfZ02X7vFymE06gU" +
  "wrJMIezXKQQ8jf1e1v2D/cJ/gKex38vyfLBfnw/ws/3eLuGy/d6vFwh0Gvu9LAcI+/UAgeDznm6WcBlx7JcjBPpoTv0Ds3y00v5o" +
  "PzbZJQW4XOe8Xpj70eqcYVlSEGihk9Kn1kppWa8Q9gsWAqWjFT0fn331lWdvz84vvn765PHzFy8+urYnLAsIwn4FQTiNhCAsawjC" +
  "fhFBoI8CDPygTJuSX21+xdX7V/1dv75XFv7lo6+/efT0t89+PXXT/TX8E9C2Nvxd7+1G/fQvb65e3cyi9FevLq6vLvOrix0/fwF0" +
  "Ef7wq6lV8dXtSflyTEO48+bfGc35o1//xnUuHr18+vzZr+FDlfrURXl53GffnT17eXv0I/94+epvm+8++/L8+debVfN/efP+dZuW" +
  "9smtju8NKAhkZW2jIWNlkhiQpSUBi1QKDSsxmiYcJWYpSk1bxNgreGPyO7/59mB/msc0/VsfGkAaM5WoA7i2zBRHxh6kRGt9ZBw8" +
  "lK2lNCAHjhUhppo7jNx62YoFHL2tNb+6fP397e+P/xT9HyfDWH/oP+a7w+ebn7x+c/W37e5NxvjsdX3z/vX1h/Pn1nL7lQsZPVUF" +
  "IlbUMKIQshpHMLWebnD6zbdvD8XtX4C9pNoGJUjGrTNy0h4tZqypgz+Fh2oJT2yRiw/PzuXrd9f5de07Br3+mX4za31/ddVfTxkn" +
  "2JFR2gKUN++v65sfNybgu6dfvny+bVb95i+vb63YgdTMD33IP/zgny+r78cB0GTa1jdv+9ZCfnP26OWjx1+dXZz9X9989fx8umyb" +
  "b7q87rs7s/39i7vrlLCNphQDqtUsQlV7DLlmDVWad4o/pr/Ewoasf9AhG3K8BPkvt30HjeWh27dZ4vu7JzxqDWmQseFAS924Nqwg" +
  "GvJw1vNxN+vfnn/1m7WNXP/Mh2zkeq72l9vIg8byke+hjIK9D+EqIxcxMSAExFrFanGewVHd6Jf2b/WTHrJ/661kf7n9O2gsP+3f" +
  "N2fnL54/e/TVxYsPA7q7b5Ph3bVla3bx4YB6cf8OMMfHW7abL/z8rdj+po/70hWyOLj0XIJo7S0H5Box5BhSKB6bO6TD56SrdBB+" +
  "WP+8/3z4YZ28/PG3ZWAuFEsg5K4cpHRVpRzaqChDj2y8urQhq5/0kGdrvX/aL7d9B43lI5udnjhahh5GRAExtdGwyoBBFeKBb9id" +
  "Nh8LW7j+Yf/57tS6TuZxtuQnZcQ7K8NpxKJcAlcYPXLrI7ScksTO1YudDn/dDgHj65/3kMu0rirzy+3bQWP5mW/h36fgRL2+cXkf" +
  "P794/PzJ7y+enH359MnZk81XP9K8Jo/9YvPFi8QFrUhpwurbxmSlp8hRY5A+tsTG6XQ8+a0rpj768nenHE+uKpZakd5KBGAiQmZO" +
  "MFghZ/1pPBNCvfjq+fNvLjbCnKccltWUE1FupYBQbyUEM+QgVlNh13e/O6wPx/FUA1KGknJuKSKHoEChFqbO3FLMycpPA7p5Uqei" +
  "00cvT7lKQG1kg9G1h0qxUSyQ8ggjUGwK8adBbZVfL7ZKsKcclFqNuYQuHVqCHlOSGnpMCFBG7PnWoL49/+a5lxCdbCjByEaIEIKl" +
  "UENnqjhGIeuxxXTrsr149Bu/bL99+uLl2fkpVwdjN2pQrNegOZBgqBhw1IGxVGu3huRm//QH25QJKhhi6j0my4yxZOUQR21l3DpD" +
  "mwZsFy++Pf/u7PenXKNKrXMoCTUwW8lWJOVMpZql0qH+NCR/zU+/RI17ElKGmnqKKBoiqKbIudY00G7Gc/Ebz4I+fvTsydOXF197" +
  "r7pTjSiIYpbQWVqpQ3vLWRkyx1F6GKPfHdH52dfPHj074XC0pdGgZmMOWSGKWWltqOMUGtVuDO7l1bvr5x8jGrH53NvGe1r0bcov" +
  "v3+XX51vx/shwXfkiD1z47+pf7miKr4T2t2MZxeW2wzk5ssH7OVOQPfAbXybr64v6+Xb/Pr6w8oc+NN//NmHchFv39zpx2e/ffps" +
  "cSe3CbWLy9ZfX0+h5IPGvrybsLCZmxEdsJfrBucT2cuDJrK+lxs4fcS1XEVZG+/LU5EXJVEkq9h6ieZ5uoFFQ1ewngt6lfMBu75w" +
  "h28Gf8C+r6P6T2TfD5rI+r6773LErh9y2J5dXL15f91vfoYbYhDGJFVpZBZlHtRThxSFvWXF+uYv7P1mAgfs/Lr/9Ins/EETWd/5" +
  "bR7j0K0/6FOPSQ8ccOUXXvqFLMz9l/6Ql+qTeOkPmcj6vv8USDx069dR/hfHRfMOQGxh/9YvR0Lv7f664/2J7P5BE1nf/Q+NZT4e" +
  "/v7iAfjygBOA+0/A7e44q9d/NcjxqVz/QyZywAG44UAeegAOAhr3bH6UECknHd1CqVYlcq1lECqzYDjs9V86ADeTOOAArMdxPpED" +
  "cNBE1g/AnRjDIQdg/eU54DYvmPIPAzrkNh/yGn0St/mQiRyymZvGWwe/5oc8Ivcus3OPiAQIE4cWJGoZnNsAVU80HhaBoaX938zh" +
  "gO1fTzZ8Itt/0ETWt3+bcD4RkFvPlR/guen+jV+gJNzf99XQ96ey74dM5IB9nyL7h2/8uuk4wB7Lwk5ux3PAVh50Bj+FrTxoIutb" +
  "uUlzn+gGr7Nl1/cdF27wfhrEvV1fT8x8Irt+0EQWdt23/c93aw+2a31TwPH3m/qRm7Ko19e5Xm/+Mi77q3bePQfzE0nn7fur+kN+" +
  "N1WfePni++0f/RfV6/JlvprKEPyffsyv3+dX3/h+/+FX/zzyq3fdl7m861d/vqmeuaH+vPW/T8UwN1zD92/fvvpQ0FD72+veXv5w" +
  "9eb99z/84Vf/vJEMuvVZ7f0txuMUB572YvdB/+PuE/YvF4/DxYtHX32339ubBnXxP9+Ui5YUKtTcKohwT5Y7cTKiXs2U7pW+fXP+" +
  "/LunL54+f/bi4vHzb3/7u5eHHMHtp133/OPDT+L2l/zYfyz9yoUaqzFj5hKjKIp6SK0OtpgSb5u23P8hDrWYqEBO1FFSKFILl4hE" +
  "MSSsm3P8Nv/t1Zv84Ry9uqlO+rG3y3r5eiot8jluCqf8b/HvO47/5pNvXHsm0UigKELYU4koFRVrkTTKDLh4VvPp82cX//L88bau" +
  "sv7JP3Wq/9r34B35gb/82Tl//u3LW4yf/9LnZly9+XGaxeNtUdbmsLx4213faprr9ZsdJO7FU9RCk9F6FMDcoqpgidyxoFWvV2mH" +
  "nSI6/BStf+A/4AXaMn1+omn89zhIP52TqUguX79/99N6PP5qs8w/nant4l/8/tH5kwOOFlAHjVFySckaaNeRSXHIUK5B7bCjxYcf" +
  "rfUP/PxA/fLn6t4zFX7OkUoWtKTWIGMaIVS1zqAMiVm61XrYkdLDj9T6B/7yR+oWBfrlo/OX/+WP1SRkcX8ikxbExbDEnJkYFC1a" +
  "biI0CjT2qtKwFem7yq//tFXWOP96K7D67m2vl/3dB+GOF9tawNUTWJRyD2SFVJtqdgxkFhK1nnNOfNgJtMNP4PoH/vIn8MXL86f/" +
  "evZJHLtDz8ns1GX32+/P45gh1OviOH5ywPKP+fv+QQT4qv+YL19fvv7+d2/9OyZdiqs3r15teoNMmvb3tFyOnMz6OxrAEdiIozH2" +
  "mqpQCozWWwpNsxzoO4QjHtLVT/xvdozXH8KTH+ODhrA5xpNW4E/H2OaneFIZ3Z5is0mV/8SHmJiz5CyBuAzx0FvBkYNWQEzK6cBD" +
  "fIQHvP6Jn9/i/8RvMd17i2l2ijfNGz6c4qmt6olPMZKpcIypk5LBEDORVIyZawuhHHiK4+GneP0T/7uc4iNA5EfAsTtP8RFD2B5i" +
  "vXOIU5gdYtx87QOgmFoz7D7FB09m9RiPwiptSGg1ciiMBgFaQpaSOuOh0Ug8/Bivf+Lnx/g/8WPM9x7jODvH4fZTPAnbnvgpLkzS" +
  "GuEoIVCOycPbVFjHoI4cDwUURwRD1z/xHxpeOHv58qv/8uGFjfadDyLdPZw7S7fXA+ptWBJLKVBSCiaGSgotj4plLov0EQ7R+if+" +
  "cV/W+Pk3/uGeFD3gKHkPlovQRSphqNawdx0GMsooreUcAhe5e5a+fHT+W6cVffn8u02J6H/txF5+m+vltaddXS30f73PU6mVe0e3" +
  "H7ebjPDiMeoezK5WLJWMMUmspUAeFIelTHyfY/rid4/Oz5582M87R+mICPr6p36OoP9SEfS7ofG1QPrB+b4qKA6XePShhboMzj3k" +
  "CKXnyHjg83RECH39Ez+fqX94VuZW8vhxOOAYiVbCmgYYsUUNpYJCz0BdYsvjwABiPCL2sv6Jv/wxenL21dP/FoZtYqwknhu1d9dv" +
  "Nju5emI4lZCJsWrJnAtJJItSfciVatEDT8wRcY71T/zlT8y/PH98cfbsyX/5E7NP9ugOCDrq/CSA0gI2HDZCSSJZW0FTiAa52eHn" +
  "549bGaOf5M7z1fdvtuOpV/0vW25cvr7O9U//li+n9/EDp24zdv/rD+6kJvF9u/wZ7vCr/uf+agsZX+ftmj1+ldum+P/qzavNl85e" +
  "fPn8/OUHqsaNGvX3lzfDy9d/+tC5sPUxva/TH/86xYEm0uFff/fToH/Mf30xBT3DBEf/0vPbN6+f9LfXP3zghd1dA767BnCzBpuA" +
  "0+XPSDLcrEG8vQb/8b//v//4P//3f/zv/+c//s//e3cpvnx0fv7UxdZ3rkX4sBZTK7bNUkyJt81S2O2VCGFtJZw3udEkf/C9/J9v" +
  "yoOfjv0UQR/5X/KrV/16epw3aiHf/3C90611JbQbx3ZKqG+/6/YGT83/frgJvVw+PFK5tCeQNuN59aHJx3aDwocN0lsbhIx3N2hP" +
  "Qv+qv7t8d/3ND397d1knquytRhr7kv2brf7TnR968dWjF7+b/umvU1orhYko/Lr/9fpG6fvI9fhn4y8e8jRs9ur46/TPTH9fEJ67" +
  "2rxfrEaGan/fKbZ/T5P9xbfffPPV72/p2v88hf3bBvEnifuLzads7OXrN395/eLyum/N2JbxeAfBzlykP04H5epPfbtTt28O3rk5" +
  "ntZ5l1/9eRN79ElcX/X87v3EmI4wPQK3WNf/Pr8Mh8dC7lu8qaDrHstuY/xqv3z7EzN7UwRwg78W1Rh2tGKYnMMNI/zlxvLh36du" +
  "NB8k/EcQZBhAPAYyt1KQInYhgZ41DYZGJSZsZh1KFhYRaabaJIip3hE4ejhjeAPnDprs/iYms8mme5PlAtm1MmywSclFKdoIiimH" +
  "kbtwhBawll5Gia1BGZa7skkC8VjaQZM9gNh6xGT3tjGJs8nKvcmCduo9GWaSUm2QtEAlBrDWLPdeMSWhkVzXPLMXE5Lk3CCn3EGy" +
  "HDLZA6iWR0x2b4sTnE1W701WhRGtQIdSUu+oroLCA7KmllMfiolGqdzN698zZtHaZKRswrFs23Vf/WwS4BGT3ds+hWaT3bxEt2Yr" +
  "DTBiG8KtQejUY+dmNRFDidnCyAlqgDasFySwmFrukUqm2ov1dshsD2K4PYDec8QS7e30luZLBPeXKCYszEWjZBw5Rok5eFeJkK2p" +
  "tNoHFAUG5BKIGOMgirVCSpV6Pej0H8ADOWK2sLePHM+ne/8Z5yZkNXDKWakG5FzZvDS4VRs5mxQeCCOzSmzd2FRspAFdG1Qe4ZDp" +
  "HkRReEB69pg12mvpZL5GdG+NApSGmMlfwhxbGt1fg1x7I+olsa9IEhnBKjIWlDZ60WLaSxwicNCtOSR3+IDMzTFrtLfxms7X6L7R" +
  "KCNDAADogbIlHbFJKZ0HEVeaVqWENlgpgNlgt2yVtBc35rCVvLn62dmFY6a7t1mbzadr96ZbLUEYRmpVoPfKUrKixiH+9HFKQUuj" +
  "rqMPhl4Ht9BKRwkwEpXBBwGC9cD3MdPd39hsDvZivDffnHMdTFhAlI1KwhG7gXljhZzDGEFHMemUiOqI0JhZNLaSY4rpsCtwUEz4" +
  "QWHB42NBf/z7H++18YK7XbxurQ0OqSFKGbFUQUe4EAZkIERLhhraaKX2iLVbSk2HUGcUrLFo1SAn7s315m139+H2ryUVqCVia7XG" +
  "BpI7DuLcNFhMXHLpHoqw2kPoGBLnDJo5yahC/UZna/Nr73l6zx6duxb4d2e3nb29fbfmFbR3PcV9fbk+/ObLrSv0+KZP18Yj886D" +
  "z7Z+0QeCW/j7g5zNX/3/RDvnwMoqAwA=";
