# CTB硬直・4バケットバフ・状態異常シナジー定数リファレンス

> 適用区分: 旧方式専用の参照。新方式への採用は[新規則正本](../../../../docs/specs/necromance_rules_authority_spec.md)と対象タスクの監査に従い、旧数値・巨塔・交代条件を自動適用しない。数式はCardinalFloorScaler/正規Rulesから取得する。

## 1. 4バケット分離乗算モデル
`EffectiveStat = floor((BaseStat + FlatBonus) * M_Gear * clamp(0.50, 1.80, M_Active) * M_Unique * M_Situational)`

## 2. 6大状態異常（Status Ailments）
- `AIL_01_POISON`（蝕毒 / 最大3スタック）: ターン開始時 `4.0% * Stack`（ボスは `1.5% * Stack`）スリップ ＋ 被回復量 `-15%`。
- `AIL_02_BURN`（火傷 / 最大3スタック）: 10c毎 `floor(ATK * 0.35 * Stack)` 火ダメ ＋ 物理DEF `-10% * Stack`。
- `AIL_03_BLEED`（出血 / 最大5スタック）: 行動時 `2.5% * Stack` ダメ ＋ 被体幹削り `+15%`。**5スタック到達で即座に『大出血（`2.50 * ATK` 防御無視）』がバーストしスタック0へリセット**。
- `AIL_04_PARALYSIS`（麻痺 / 非重複）: 技後硬直 `+35%` 延長、回避 `0%`、スイッチ解除が `30%` で不発。
- `AIL_05_FREEZE`（凍結 / 非重複）: 付与時にCTB待機カウント `+10c` 遅延。**凍結中に打撃（`STRIKE`）または火（`FIRE`）が命中すると『氷砕き（ダメージ1.50倍＋体幹削り+40）』が発生して凍結解除**。
- `AIL_06_CURSE`（呪詛 / 非重複）: 被HP回復量 `-50%` 半減、通常連斬SP回復 `+15 -> +7` 半減、挑発ヘイト `-50%`。
