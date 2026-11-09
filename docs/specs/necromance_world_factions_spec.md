# 成立したCPUの役割と大規模保存の拡張

新実行版は `NB-WORLD-FACTIONS-1.0.0`。従来の22実行版の再生と出所契約を完全に保持し、`hasNecromanceWorldFactions(rulesetVersion)` によって新機能を限定的に適用する。既存の規則・検証ハッシュ・進行ダイジェストを一切変更せず、3組の自立したCPU勢力と100深度の大規模保存拡張を実現する。

## 3組の自立したCPU勢力

世界時計の進捗に連動して自律行動する3組のCPU勢力を定義する。

### 1. 縁辺の回収・補給隊（SALVAGE_SUPPLY）
- 役割: 序盤拠点B0および深度1周辺の資材回収と物資補給（`NBJ_SALVAGE_SUPPLY`）
- 規則版: `NB-SUPPLY-1.0.0`
- 動作: 拠点で食料・薬品を調達し、既知経路を巡回して護衛戦と任意回収（`SHARED_OPTIONAL`）を行う。回収結果は拠点在庫と報告に反映される。

### 2. 深層調査・記録隊（REGIONAL_SURVEY）
- 役割: 深層の地勢・環境・生態系の定期調査と記録（`NBJ_REGIONAL_SURVEY`、職務名「深層調査・記録隊」）
- 調査対象深度: `[9, 20, 33, 42, 50, 60, 72]`
- 状態遷移と所要時間:
  - `PREPARE`（4 tick）: 遠征準備
  - `TRAVEL`（6 tick）: 対象深度への移動
  - `SURVEY`（4 tick）: 現地調査と記録。`NecromanceRegionalRules.generate` により決定論的に地勢・危機情報を抽出して `SurveyReportEntry` を生成（残滓2個付与）
  - `RETURN`（6 tick）: 深度1（拠点）への帰還
  - `REST`（8 tick）: 隊の休息と次回準備。全対象深度完了後は `DONE` へ移行
- 観測操作: `WORLD_OBSERVE_FACTIONS` によりプレイヤーが拠点で調査報告を観測。未受領の報告から研究残滓が安全にウォレットへ加算される。

### 3. 武力試験・将位挑戦者（TRIAL_CHALLENGER）
- 役割: 武力試練への資格獲得と将位挑戦（`NBJ_MARTIAL_TRIAL`、職務名「武力試験・将位挑戦者」）
- 実績深度: `[25, 34]`、試練深度: `51`
- 状態遷移と所要時間:
  - `PREPARE`（5 tick）
  - `MERIT_25`（8 tick）: 深度25での武勲獲得（`MERIT_RECOGNIZED`、非致死）
  - `MERIT_34`（8 tick）: 深度34での武勲獲得（`MERIT_RECOGNIZED`、資格 `ELIGIBLE` 昇格、非致死）
  - `TRIAL`（12 tick = 移動6 + 戦闘6）: 深度51での将位試練
    - 初回挑戦時: 世界seed依存で約半数のseedにおいて `TRIAL_REPELLED`（非致死撃退）となり、`COOLDOWN`（12 tick）を経て再挑戦で `TRIAL_CERTIFIED` へ到達
    - その他seedおよび2回目挑戦時: `TRIAL_CERTIFIED`（資格 `CERTIFIED` 昇格、非致死）
- 主人公固有領域の保護:
  - CPU挑戦者は将位の武力試験（`D-CHALLENGE`）のみを対象とし、主人公固有の魔王対峙、親友との対話、章固有の重要事件（`PERSONAL_STORY`）を侵害・更新しない。

## 主人公の武力試験（D-CHALLENGE）

- 資格要件: 深度25以上の安全拠点到達（`highestSafeDepth >= 25`）または本編接続深度25以上（`campaign.connectedThrough >= 25`）
- 実行操作: `WORLD_UNDERTAKE_TRIAL`
  - 安全拠点（`location === 'SAFE'`）かつ待機中のみ実行可能（所要時間4 tick）
  - 資格未達時は `TRIAL_QUALIFICATION_REQUIRED`、受審済みの場合は `TRIAL_ALREADY_CERTIFIED` で安全に拒絶
  - 認定時に報酬（240 COL、研究残滓4個）を授与し、永続領収書（`rewards[certificationResultId]`）に記録して重複受取を防止

## 大規模保存と移行保証

`NB-WORLD-FACTIONS-1.0.0` は以下の大規模保存条件において完全な決定論的再生を保証する。

1. **死霊所持枠と除籍履歴**: 最大所持数12体の死霊、出撃3枠、および除籍済み死霊の全履歴を保全。
2. **装具5枠と大量インベントリ**: 武器・頭部・胴部・腕部・脚部の5枠装着状態と、50件を超える所持装具の全性能・強化値・ユニーク特性を完全保持。
3. **章間移行と段階的昇格**:
   - `NB-SUPPLY-CONTACT-1.0.0` から拠点B0での本編接続（`initializeNecromanceCampaign`）、装具系初期化（`initializeNecromanceEquipment`）、勢力初期化（`initializeNecromanceWorldFactions`）への一括昇格。
   - `NB-CAMPAIGN-ENTRY-1.11.0` や `NB-EQUIPMENT-1.0.0` からのシームレスな移行。
   - 移行前の元セーブアーカイブを完全退避し、過去の未受取報酬の再付与や実績消失をゼロとする。
4. **未踏深度の明示的報告（unverifiedDepths）**:
   - `NecromanceWorldRules.computeUnverifiedDepths` により、プレイヤーが実際に安全点として登録した深度、本編踏破深度、観測済み調査隊報告の深度を正規化して `verifiedDepths` を算出し、1〜100深度のうち未確認の深度一覧を `unverifiedDepths` として明示報告する。
