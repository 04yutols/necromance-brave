# NB6-04 成立したCPUの役割と大規模保存の拡張

## 採用範囲と理由

実行規則版 `NB-WORLD-FACTIONS-1.0.0`（イベント版 `NB-WORLD-FACTIONS-EVENT-1.0.0`）を追加し、既存の22実行版（`NB-ACQUISITION-1.0.0` 〜 `NB-EQUIPMENT-1.0.0`）の規則ダイジェストと保存再生を完全保全したまま、B0回収・補給隊に加えて意味のある異なる目的を持つ2勢力と大規模保存移行・未確認深度一覧を実装した。

1. **B0回収・補給隊（`SALVAGE_SUPPLY` / `NBJ_UPPER_SALVAGE_SUPPLY`）**:
   - 序盤領域の任意回収とB0携行薬市場を担当し、主人公の本筋事件には介入しない。
2. **深層調査・記録隊（`REGIONAL_SURVEY` / `NBJ_REGIONAL_SURVEY`）**:
   - 地域拠点深度 `[9, 20, 33, 42, 50, 60, 72]` を周期（準備4・移動6・調査4・帰還6・休息8 = 28 tick）で巡回し、`NecromanceRegionalRules.generate` に基づく生態・危険報告（`SURVEY_RECORDED`）を記録する。
   - 安全点での `WORLD_OBSERVE_FACTIONS`（0 tick）により未読報告を観測した際、報告IDごとに一度だけ `researchRemnants: 2` を付与し、`claimedReportIds` で重複報酬を防ぐ。
3. **武力試験・将位挑戦者（`TRIAL_CHALLENGER` / `NBJ_MARTIAL_TRIAL` / `D-CHALLENGE`）**:
   - 深度25・34の実績確認（`MERIT_RECOGNIZED`）を経て `ELIGIBLE` となり、深度51の委任試験官との非殺傷試験（`nonLethal: true`）に挑戦する。敗退時は死亡・消滅ではなく `TRIAL_REPELLED` として12 tickの冷却後に再挑戦し、合格時は `TRIAL_CERTIFIED` となる。魔王討伐（深度100）や第12章・EXの本人事件はCPUが代行・先取りしない。
   - 主人公自身も到達または章接続が深度25以上に達した時点で `ELIGIBLE` となり、安全点で `WORLD_UNDERTAKE_TRIAL`（4 tick）を実行して非殺傷の将位・管轄試験を完遂できる。合格報酬（`col: 240`, `researchRemnants: 4`）は `certificationResultId` と `progression.rewards` で単回受領に固定し、再実行は `TRIAL_ALREADY_CERTIFIED` で拒否する。
4. **大規模保存・章移行・未確認層の一覧化**:
   - 所持上限12体の死霊個体・解放履歴（`releasedIds`）・5部位装備（`WEAPON`, `HEAD`, `BODY`, `ARM`, `ACCESSORY`）・3勢力の仕事状態・章進行を含む保存を、`NB-SUPPLY-CONTACT-1.0.0 -> NB-CAMPAIGN-ENTRY-1.11.0 -> NB-EQUIPMENT-1.0.0 -> NB-WORLD-FACTIONS-1.0.0` の順で明示移行し、エンコード・デコードおよび初期入力からの全コマンド再生でバイト単位の一致を確認した。
   - 深度 `1..100` のうち本人到達または調査隊報告の観測で確認済みの層を `verifiedDepths`、未確認の層を `unverifiedDepths`（`NecromanceWorldRules.computeUnverifiedDepths`）として常時一覧化し、未確認層を推測で既知扱いしない。

[複数勢力と大規模保存仕様](../../../../specs/necromance_world_factions_spec.md) [共有時計と世界仕様](../../../../specs/necromance_opening_world_spec.md) [規則正本](../../../../specs/necromance_rules_authority_spec.md)

## 検証

`engine` および `world` 検証プロファイル（`check:masters`、`@necromance/cardinal-engine` 211件、`@necromance/core-runtime` 279件、`@necromance/cardinal-mcp` 契約29件＋実行契約11件）を実行し、全件通過を確認した。

- **複数勢力と非殺傷試験の決定論検証**:
  - `seed = 4`（初回試験 `TRIAL_REPELLED` -> 冷却 -> 再挑戦 `TRIAL_CERTIFIED`）で、深層調査・記録隊の深度9・20報告と将位挑戦者の非殺傷試験遷移を検証。
  - `WORLD_OBSERVE_FACTIONS` による研究残滓の単回付与と直後の再実行拒否（`NO_NEW_FACTION_REPORTS`）、および `WORLD_UNDERTAKE_TRIAL` の資格判定・単回報酬（240 COL / 残滓4）・重複拒否（`TRIAL_ALREADY_CERTIFIED`）を確認。
- **大規模保存・旧版移行・未確認層一覧の検証**:
  - `nb5-03` の実ブラウザー証跡チェックポイントから死霊12体所持＋1体解放履歴を構築し、4段階の実行版アップグレードと5部位装備獲得を経て保存・復元・全コマンド再生が完全一致することを確認。
  - 確認済み深度 `[1, 9, 20]` に対し、未確認の97層（深度 `2..8`, `10..19`, `21..100`）が `unverifiedDepths` として欠落なく一覧化されることを確認。

[検証要約](verification.json)
