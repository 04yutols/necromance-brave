# ボス候補の一括測定

Actions の `measure-boss` に下記のような JSON を `batch_json` として渡す。従来の `condition_json` は `stage_mode=auto` で指定件数を全件測定し、従来の `merged-summary` 成果物も出す。両方指定すると `batch_json` が優先される。

```json
{
  "defaults": {
    "ruleset": "NB-SUPPLY-CONTACT-1.41.0",
    "route": { "mode": "standard" },
    "policies": ["skill", "reactive"]
  },
  "stage": { "seedStart": 132, "trialCount": 24, "confirmCount": 96 },
  "targets": [
    {
      "id": "fp01",
      "encounterId": "ENC_STOPPED_FUNERAL_PROCESSION_AREA_01_BOSS",
      "bandPreset": "entry",
      "candidates": [
        { "id": "current" },
        { "id": "hp500", "overrides": { "bossHpBps": 500000 } }
      ]
    },
    {
      "id": "fp02",
      "encounterId": "ENC_STOPPED_FUNERAL_PROCESSION_AREA_02_BOSS",
      "bandPreset": "normal"
    }
  ]
}
```

候補の overrides は測定中のみ適用する。省略時は本番値。ID は英数字・ハイフン・アンダースコアを推奨する。ローカルでは上の JSON をファイルに保存し、毎回新しい出力先を使う。

```sh
node scripts/measure-necromance-boss-batch.mjs run --file batch.json --workers 2 --output-dir dist/measure-run-01
```

Actions は対象ごとにジョブを分ける。`shards` と `confirm_shards` は対象ごとのジョブ分割数で、既定は各1。ローカルの run はジョブを順に処理する。どちらも各ジョブ内でシードを workers（既定2、auto は利用可能なコア数）に分配し、同一シードの候補は同じワーカーで到達チェックポイントを共有する。各型は従来と同じ順序で評価する。

## 試し測定での打ち切り

既定では skill・budget-max の到達分の勝率について Wilson 95% 信頼区間と下表の範囲が重なる場合のみ、全型で残り72件を追加する。到達0件は打ち切り。判定セルのシミュレーションエラーは処理を失敗させる。

| bandPreset | 試し測定の比較範囲 | 24件すべて到達した場合の続行勝数 |
| --- | --- | --- |
| normal（既定） | 65〜75% | 12〜22 |
| entry | 40〜75% | 5〜22 |
| depth | 30%前後の目安として25〜35% | 2〜12 |

この判定は候補の絞り込み専用。打ち切った候補が96件では合格する可能性がある。全候補を同じ96件で比較する場合は `stage` を `{"mode":"single","seedStart":132,"trialCount":96}` にする。Actions の件数入力は空欄なら JSON の設定を使う。

`batch-summary.json` の entries に候補ごとの段階・判定理由・型別内訳、`entries/<対象>/<候補>/seeds.jsonl` にシード別結果を出す。確定分は試し測定の24件を含む。経過時間は候補グループ全体で共有するため、個別の summary の elapsedMs は合算しない。

## 並列上限（ボス並列 x ワーカー数）

ジョブ数や同時実行ワーカー数が無制限に膨らまないよう、`plan` / `gate` で以下を強制する（`batch_json.limits` または CLI フラグで上書き可能）。

- `maxStageJobs`（既定 32）: 1段階あたりの最大マトリクスジョブ数。対象数 x `shards` が上限を超える場合は `shards` を自動縮小し、対象数自体が上限を超える場合は計画時にエラーで停止する。
- `maxParallelJobs`（既定 16）と `maxTotalWorkers`（既定 32）: `maxParallel * workers <= maxTotalWorkers` を満たすよう Actions の `strategy.max-parallel` を算出する。
- `maxWorkersPerJob`（既定 8）: 1ジョブあたりワーカー数の上限（`workers=auto` もこの上限以下に丸める）。

## 結果再利用（厳格一致のみ）

`--reuse-dir <dir>`（複数指定可）または Actions の `reuse_run_id` を指定すると、過去の `summary.json` + `seeds.jsonl` を走査し、以下の5項目がすべて同一のシードだけ過去結果を再利用する。

1. 版（`rulesetVersion` / `equipmentVersion` / `balanceVersion` / `campaignVersion` / 各 `rulesDigest` / `arrivalConstructionVersion` / `boardVersion`）
2. 到達条件（対象・ルートモード・各エリア周回数・装備モード・標準状態・パッシブ参照）
3. 戦術（`policies`）
4. シード番号（`seed`）
5. ボス数値（`effectiveBps` / `effectiveGuard` / `effectiveBreak`）

いずれか1項目でも異なる場合や `ERROR` 結果の再利用は禁止され、必ず新規シミュレーションが走る。

## 固定費の内訳計測

各ジョブおよび `batch-summary.json` の `timingBreakdown`（および Markdown サマリ）に、以下の5区分を分離出力する。

- `ciWaitMs`: `setup` / `gate` 完了からシャードジョブ開始までの CI 待ち時間
- `buildMs`: チェックアウト・依存導入・ビルド（および再利用成果物取得）時間
- `arrivalPrepMs`: 到達チェックポイント取得・標準化・ボス突入準備時間（ワーカー合算）
- `combatMs`: 戦術別 CTB 戦闘シミュレーション時間（ワーカー合算）
- `aggregationMs`: シャード集計・`gate`・`merge` の集計時間

## 24シード異常検知 -> 外れ値のみ再測定 -> 96シード確認

1. **24シード異常検知（合否に使わない）**: `stage_mode=anomaly`（または `stage.mode="anomaly"`）で24シードを実行する。Stage 2 は起動せず、各候補は `passFailEligible: false` / `verdict: "SCREENING_ONLY"` として記録され、`followUp.outlierTargetIds`・`followUp.outlierRemeasureBatch`・`followUp.confirmBatch` を出力する。
2. **外れ値のみ再測定**: 外れ値になったボスの数値だけを調整し、`target_ids` に `followUp.outlierTargetIds` を渡す（または `followUp.outlierRemeasureBatch` を使う）ことで外れ値だけを再測定する。
3. **96シード確認**: `stage_mode=single`・`trial_count=96` に前回の `reuse_run_id`（ローカルでは `--reuse-dir`）を渡して実行する。未変更ボスは24シード分を厳格一致で再利用して残り72シードのみ計算し、数値変更した外れ値ボスは96シード全件を新規測定する。96シード以上でのみ `passFailEligible: true` として合否帯（`PASS` / `BELOW_BAND` / `ABOVE_BAND`）を判定する。

## 深度ボス

`node scripts/create-necromance-depth.mjs measure --depth 1` で対象と判定帯を確認できる。`--json` を付けた出力を Actions の `measure-boss` の `batch_json` へ渡す。件数の上書きは空欄にする。ローカルで計画だけを確認する手順は以下のとおり。

```sh
node scripts/create-necromance-depth.mjs measure --depth 1 --json > batch.json
node scripts/measure-necromance-boss-batch.mjs plan --file batch.json
```

測定対象は最新の補給版で有効な門番。深度2の門番は未設定。深度2へ降りるための門番は深度1を指定する。

### 新しい深度を開通する順序

1. 最初の地域を登録し、深度のスロットを確定する。技能を能力マスタ、装備セットを `depthEquipmentSets` に実装してから、該当する `skills[].planned` と `equipmentPlanned` を外す。深度2では Lv.32 の「反響の楔」が `NRA_ECHO_WEDGE`、Lv.35 の「引き上げの号令」が `NRA_HAUL_ORDER` に対応する。
2. エンジンを再ビルドし、`node scripts/create-necromance-depth.mjs check --depth 2` と `node scripts/create-necromance-depth.mjs version --depth 2` で検証する。計画中の項目が残っている間は版を発行できない。
3. `version --depth 2 --write` で成長を3系統とバランス版に登録する。エリアはまだ公開されない。再ビルド後に地域CLIの `version` でエリアを開き、測定に進む。未公開の版を取り消す場合は地域CLIの `undo-version` で末尾から順に戻し、再ビルドする。

## 自動操作の方策（policies）

`skill`（技能型）・`spam`（通常攻撃のみ）・`reactive`（受け身型）・`mixed`・`guard`・`order`（号令型）が使える。`order` は2027-01-02追加の測定専用方策で、`skill` と同じ動きのまま、主人公の4手に1回（1・5・9…手目）だけ装着中の号令（`*_ORDER`）を死霊へ使う。既存方策は号令を一度も選ばないため、過去測定の `orderUses=0` は計測漏れではなく方策側の未使用だった。既存方策の挙動は変えていないので過去測定と比較できる。シード別結果（`seeds.jsonl`）には行動内訳（`heroActionCounts` 等）、種族別死霊ダメージ、被ダメージ、回復前のHP/SP（`heroHpBeforeRecovery` 等）、到達時の装着スキル（`arrival.loadout`）も記録する。
