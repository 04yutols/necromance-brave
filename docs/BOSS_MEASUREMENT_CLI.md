# ボス勝率測定 CLI (`scripts/measure-necromance-boss.mjs`)

ボスの勝率・CTB・到達状態を、条件ファイル（JSON）1つで再現可能に測定するための CLI。
ゲーム本体の数値・仕様・版番号は一切変更せず、コンパイル済みの `@necromance/cardinal-engine`・`@necromance/core-runtime`・`@necromance/cardinal-mcp` を使ってヘッドレス測定を行う。

## 事前条件

初回または `packages/` を変更した後は、先にビルドしておくこと。

```sh
npm run build
```

## 基本の実行方法

```sh
node scripts/measure-necromance-boss.mjs <condition.json> [options]
```

### CLI オプション

| オプション | 既定値 | 説明 |
| --- | --- | --- |
| `--workers <N>` | `2` | `worker_threads` の並列数。`1` を指定すると同一プロセスで実行する。CPU 資源に合わせて調整可能。 |
| `--output-dir <DIR>` | 条件ファイルの `outputDir` | 出力先ディレクトリを上書き指定する。 |
| `--checkpoint-dir <DIR>` | `dist/necromance-verification/measure-cli/checkpoints` | 到達チェックポイントの保存・再利用ディレクトリを上書き指定する。 |
| `--no-checkpoint` | 無効（再利用オン） | チェックポイントの読み込み・保存を無効化し、毎回先頭から経路を歩く。 |
| `--help`, `-h` | - | ヘルプと条件ファイル例を表示する。 |

## 条件ファイル（JSON）の項目一覧

| 項目 | 必須 | 既定値 | 説明 |
| --- | --- | --- | --- |
| `encounterId` | 必須 | - | 測定対象のボス遭遇 ID（下記一覧参照）。 |
| `route.startArea` | 任意 | `"A"` | 開始エリア（`"A"` または `"COLLAPSED_ROAD"`）。現行 Runtime の解放契約により `A` 開始のみ対応。 |
| `route.targetArea` | 任意 | `encounterId` から自動判定 | 対象エリア（例: `"E"` または `"COLLAPSED_BARRACKS"`）。指定時は `encounterId` と整合検証する。 |
| `route.rounds` | 任意 | 各エリアの既定周回数（Cardinal 定義の `targetRuns`） | 各エリアの周回数マップ（例: `{ "A": 5, "B": 5, "C": 5, "D": 5, "E": 5 }`）。 |
| `route.gears` | 任意 | `["budget-max"]` | 評価する装備条件の配列。`"budget-max"`（装備改修第2段以降では解放済み部位を店で通常品購入→装備→強化する前提）、`"zero"`、`"fixed-normal-max"`（深度対応の通常品一式・バランス型フル強化 `+5` へボス前に置換）、`"passive-ref"`（固定装備をベースにパッシブ付き参考装備へ置換）を複数指定可。 |
| `route.zeroGearMode` | 任意 | `"paired"` | `"zero"` の評価方式。`"paired"` は `budget-max` 到達時点の直前で初期装備 WORN+0 に差し替えて比較する。`"route"` は経路全体を通して無強化で歩く（D 以降では道中敗北で未到達になる場合がある）。 |
| `route.passiveRef` | `"passive-ref"` 使用時は必須 | なし | パッシブ付き参考条件の指定。`{ "items": [{ "slot", "archetype", "rarity", "plusLevel" }] }`（個別指定）または `{ "archetype", "rarity", "slots", "count", "plusLevel" }`（省略指定。`rarity` は `"RARE"` / `"EPIC"` / `"FLOOR_UNIQUE"`、`plusLevel` 省略または `"max"` で成長型＋レア度＋エリア上限）。 |
| `route.singleUndead` | 任意 | `true` | 死霊出撃上限 1 体規則（現行の序盤〜E/F 規則に一致）。 |
| `overrides` | 任意 | なし（本番値） | 対象ボスへの候補上書き。省略または `null` 指定の軸は本番の確定値を使う。 |
| `overrides.bossHpBps` | 任意 | `null` | ボス HP の上書き倍率（basis points、例: `77500` = 7.75 倍）。 |
| `overrides.bossAttackBps` | 任意 | `null` | ボス攻撃力の上書き倍率（basis points、例: `14500`）。 |
| `overrides.bossDefBps` | 任意 | `null` | ボス防御力の上書き倍率（basis points、例: `55000`）。 |
| `overrides.guardReductionBps` | 任意 | `null` | 敵の守り軽減率（basis points、1〜9999、例: `5000` = 50%軽減）。`bossGuard` 定義を持つボスのみ有効。 |
| `overrides.guardDurationCounts` | 任意 | `null` | 敵の守り持続時間（CTB カウント、1〜10000、例: `90`）。 |
| `overrides.guardIntervalActions` | 任意 | `null` | 敵の守り発動間隔（行動段階数、2〜100、例: `3` = 防護→通常→強撃の一巡）。 |
| `overrides.guardWait` | 任意 | `null` | 敵の守り行動の CTB 基本ウェイト（1〜1000、例: `24`）。 |
| `seeds` | 必須 | - | `{ "start": 132, "count": 96 }` 形式、または重複のない非負整数配列 `[42, 43, ...]`。 |
| `policies` | 任意 | `["skill", "spam", "reactive"]` | 評価する方策の配列。`"skill"` / `"spam"` / `"reactive"` から複数指定可。 |
| `outputDir` | 必須（`--output-dir` 省略時） | - | `summary.json` と `seeds.jsonl` の出力先ディレクトリ。 |
| `checkpointDir` | 任意 | `dist/necromance-verification/measure-cli/checkpoints` | 到達チェックポイントの保存先。 |
| `useCheckpoints` | 任意 | `true` | `false` でチェックポイント再利用をオフ。 |
| `workers` | 任意 | `2` | ワーカー数（`--workers` が優先）。 |

### 対応している `encounterId` 一覧

| エリア | areaId | encounterId |
| --- | --- | --- |
| `A` | `COLLAPSED_ROAD` | `NBO_ENCOUNTER_GUARDIAN` |
| `B` | `OLD_SLUICE` | `NBO_ENCOUNTER_SLUICE_BOSS` |
| `C` | `OLD_TOWN_GUARDHOUSE` | `NBO_ENCOUNTER_GUARDHOUSE_BOSS` |
| `D` | `BELL_TOWER_RUINS` | `NBO_ENCOUNTER_BELL_TOWER_MIDBOSS` |
| `E` | `COLLAPSED_BARRACKS` | `ENC_BARRACKS_BOSS` |
| `F` | `INNER_OSSUARY` | `ENC_OSSUARY_BOSS` |
| `G` | `EXECUTION_HALL` | `ENC_EXECUTION_HALL_BOSS` |

## 条件ファイルの例

### 例 1: E ボスを本番確定値で測定（上書きなし）

```json
{
  "encounterId": "ENC_BARRACKS_BOSS",
  "route": {
    "startArea": "A",
    "targetArea": "E",
    "rounds": { "A": 5, "B": 5, "C": 5, "D": 5, "E": 5 },
    "gears": ["budget-max"],
    "zeroGearMode": "paired"
  },
  "seeds": { "start": 132, "count": 96 },
  "policies": ["skill"],
  "outputDir": "dist/necromance-verification/measure-cli/e-prod"
}
```

### 例 2: E ボスに候補値（HP のみ 77500）を上書きして測定

```json
{
  "encounterId": "ENC_BARRACKS_BOSS",
  "route": {
    "startArea": "A",
    "targetArea": "E",
    "rounds": { "A": 5, "B": 5, "C": 5, "D": 5, "E": 5 },
    "gears": ["budget-max", "zero"],
    "zeroGearMode": "paired"
  },
  "overrides": {
    "bossHpBps": 77500
  },
  "seeds": { "start": 132, "count": 96 },
  "policies": ["skill", "spam", "reactive"],
  "outputDir": "dist/necromance-verification/measure-cli/e-hp77500"
}
```

実行例:

```sh
node scripts/measure-necromance-boss.mjs path/to/condition.json --workers 2
```

## 出力ファイル

`outputDir` 配下に以下 2 ファイルを出力する。

1. `summary.json`
   - 実行時の版情報（`rulesetVersion` / `equipmentVersion` / `balanceVersion` / `rulesDigest`）
   - 対象ボス・経路・上書き有無・本番値と実効値・解決後の敵ステータス
   - チェックポイントの利用統計（`hits` / `misses` / `resumedFromPrefix` / `written`）
   - `cells` および `byGear[gear].byPolicy[policy]`: 勝敗数・勝率・95% Wilson 区間・CTB 中央値・P90・到達状態の要約（レベル・現在レベル内 XP・累積 XP・勇者の最大 HP / 開始時 HP / 攻撃 / 防御・出撃死霊数）
2. `seeds.jsonl`
   - seed ごとの到達結果、到達時ステータス・装備・所持金、装備条件×方策ごとの勝敗・CTB・与被ダメージ詳細。
   - 防護関連フィールドとして `enemyGuards`（敵 `ENEMY_GUARD` 発動回数）、`enemyGuardExpired`（期限解除回数）、`enemyGuardPrevented`（敵の自己防護 `ENEMY_GUARD` のみによる被ダメージ軽減量）、`allyGuardPrevented`（味方側の防護のみによる被ダメージ軽減量）を個別に記録する。

## チェックポイント再利用の仕組み

### キャッシュキーに含まれる要素

キャッシュキー（`buildCheckpointIdentity`）は以下を正規化 JSON 化して SHA-256 ハッシュした先頭 16 桁を使用する。

- `schemaVersion`（CLI スキーマ版）
- `arrivalConstructionVersion`（`ARRIVAL_CONSTRUCTION_VERSION`: 到達状態を作る経路歩行処理の専用版）
- `rulesetVersion`、`equipmentVersion`、`balanceVersion`
- エンジンから計算した `openingRulesDigest` / `equipmentRulesDigest`
- 対象エリア（`targetArea`）・遭遇 ID（`encounterId`）・盤面版（`boardVersion`）
- 経路装備条件（`routeGear`）、`singleUndead`
- 開始エリアから対象エリアまでの各エリア周回数列（`routeSteps`）

### 自動で無効化される変更・手動対応が必要な変更

- **自動で別キーになる（無効化される）変更**:
  - 上記キャッシュキーに含まれる値が変わった場合（規則版・装備版・バランス版、`openingRulesDigest` / `equipmentRulesDigest` にハッシュされる規則定義・数値、対象エリア・遭遇 ID・盤面版、経路装備条件、`singleUndead`、A〜対象エリアの周回数列、および `schemaVersion` / `arrivalConstructionVersion`）。
- **自動では検出されない変更（運用ルール）**:
  - `scripts/measure-necromance-boss.mjs` 内の経路歩行処理（タイルの通過順、薬の使用位置、装備強化の手順、途中再開処理など）を変更した場合、同じ設定値のままではハッシュが変化しない。**経路歩行の処理を変更した際は、必ず `ARRIVAL_CONSTRUCTION_VERSION` を上げること。**
  - `rulesDigest` や版定数に反映されないランタイム実装（`core-runtime` の実行ロジックや `OpeningBalanceRun` / 経路戦闘 AI など）を変更した場合も自動では無効化されない。この場合は `--no-checkpoint` を指定するか、チェックポイントディレクトリを削除して再生成すること。

### 前段エリアからの途中再開

- 例として E ボスのチェックポイントが既に保存されている状態で F ボスを同じ A〜E 経路・同じキー条件で測定すると、E の到達チェックポイントから再開して E ボス撃破後〜F 周回だけを実行する。A〜E のいずれかの周回数や条件が 1 か所でも異なれば E のキーが一致しないため、変更前の E チェックポイントは再利用されず先頭から歩き直す。
