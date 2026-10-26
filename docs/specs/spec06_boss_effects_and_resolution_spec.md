# SPEC-06: ボス効果・予兆・効果解決順序

適用日: 2026-10-26。BossRules 1.0.0、ベイク形式2.5.0。HP・敵基準ATK・武器・熟練度・経験値曲線は変更しない。

## 正本と実行

固定10体の常在効果は原本JSONの `floorBoss.gimmick.opcodes`、奥義は `phase2Ultimate.execution` を正本とする。CardinalBossRulesが検査し、生成器・EnvironmentalAuraResolver・CombatSession・MCPのベイクで同じ定義を使う。表示文から正規表現で戦闘効果を推測しない。旧保存にopcodeがなければ階層定義から復元する。11層以降は同じ型で既存Tier規則を計算する。

<!-- BEGIN CARDINAL BOSS effects -->
| 層 | 常在効果オペコード | 奥義: 対象 / ヒット | 追加効果 |
| --- | --- | --- | --- |
| 1 | {"slipPct":0.05,"accuracyPenalty":0.2} | ALL / 4 | {"hitCount":4,"targetRule":"ALL","ailments":[{"id":"AIL_03_BLEED","stacks":1,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 2 | {"pierceAccuracyPenalty":0.25,"evasionPenalty":0.15} | HATE / 1 | {"hitCount":1,"targetRule":"HATE","ailments":[{"id":"AIL_04_PARALYSIS","stacks":1,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 3 | {"slipPct":0.04,"postMultiplier":1.2} | ALL / 1 | {"hitCount":1,"targetRule":"ALL","ailments":[{"id":"AIL_01_POISON","stacks":2,"chance":1},{"id":"AIL_04_PARALYSIS","stacks":1,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 4 | {"skillRecoilPct":0.04} | FRONT / 1 | {"hitCount":1,"targetRule":"FRONT","ailments":[],"defIgnoreBps":10000,"defDownBps":0,"defDownCounts":0} |
| 5 | {"defenseMultiplier":0.8,"slipPct":0.02} | HATE / 6 | {"hitCount":6,"targetRule":"HATE","ailments":[{"id":"AIL_03_BLEED","stacks":2,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 6 | {"slipPct":0.06,"healingMultiplier":0.7} | HATE / 1 | {"hitCount":1,"targetRule":"HATE","ailments":[{"id":"AIL_03_BLEED","stacks":3,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 7 | {"burnSlip":true,"accuracyPenalty":0.2} | ALL / 1 | {"hitCount":1,"targetRule":"ALL","ailments":[{"id":"AIL_02_BURN","stacks":2,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 8 | {"slipPct":0.05,"bleedChanceBonus":0.3} | ALL / 1 | {"hitCount":1,"targetRule":"ALL","ailments":[{"id":"AIL_03_BLEED","stacks":3,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 9 | {"critPenalty":0.2,"slipPct":0.05} | ALL / 1 | {"hitCount":1,"targetRule":"ALL","ailments":[{"id":"AIL_05_FREEZE","stacks":1,"chance":1}],"defIgnoreBps":0,"defDownBps":0,"defDownCounts":0} |
| 10 | {"statMultiplier":0.85,"slipPct":0.06} | ALL / 5 | {"hitCount":5,"targetRule":"ALL","ailments":[],"defIgnoreBps":0,"defDownBps":3000,"defDownCounts":20} |
<!-- END CARDINAL BOSS effects -->

表の空でない全キーをランタイムへ対応付ける。slipPctは最大HP比の10c周期、burnSlipは敵ATKの35%を10c毎。未定義だった錆び霧は最大HP2%/10c、血霧は敵の出血抽選に+30パーセントポイントと確定する。状態異常の毒/火傷と環境スリップは独立し、同時に存在できる。MID料理は環境スリップだけ半減する。M02は常在オーラとsealMilestone付き行動を戦闘開始時に除去し、残りの重みを正規化する。ボス自体の奥義と形態変化は除去しない。

phase1Skillsの3名称は通常行動、補助枠の攻撃行動、予兆付き強撃に対応付ける。名称にだけ含まれる「アーマー」等から未定義のバフは生成しない。通常行動の選択重みを75:25に分けて前二者へ割り当て、合計を維持する。奥義の倍率は行動全体の倍率で、連撃数倍にはしない。命中・回避・パリィは対象ごとに一度判定し、軽減後の整数ダメージを均等分割、余りは最終段へ付ける。対象死亡後の段は停止する。追加異常は命中・生存対象へ表のスタック数を付与し、初期chance=1は確定付与とする。DEF低下はBucket B、持続20c、同一groupで重複しない。FRONTは現在の生存前衛だけを対象にする。

## 予兆とパリィ

標準大技は6〜8c。第6層の旧「5c」記述は6cへ統一し、第5層奥義は7c、第6層奥義は6cを保持する。第81〜90層の未封印重力だけ標準値から2c短縮し、最低4cとする。最終5cで手番外パリィ入力を受け付ける。起動10SP、成功時に総35SP回復、純増25SP（最大SPの余剰切り捨て前）。「+25」は純増表記であり回復処理値ではない。吹雪の回復半減は総回復量を切り捨てで17SPにし、純増7SPとする。受付時間、後硬直取消、体幹削り、BREAK耐性20cは既存追補に従う。

## 解決順と同時発生

CTBは原仕様どおり最小wait分を一括減算し、その経過区間を決定論的に解決する。同一waitの順はpartyの固定格納順、最後に敵。経過時はタイマー/バフ満了→状態異常・罠（party順→敵）→BREAK復帰/耐性→生存中のHP50%形態移行→終了判定→後衛回復→周期オーラ。終了後は残りの経過効果や行動を行わない。各オーラ周期は全員に処理してから終了判定する。

手番開始は毒tick→死亡/勝利確認・形態移行→生存者だけ再生→行動。行動は費用→自傷出血→命中判定→ダメージ・生存者への追加異常→体幹蓄積→反撃→生存時の形態移行→終了判定を基準とする。形態移行は直前に生じたBREAKも解除し、復帰耐性を優先する。すでに発動した全体攻撃の各対象は同じ攻撃包として解決し、途中のパリィBREAKは次の敵行動を止める。本人へのパリィ無効化は同包内でも適用する。主人公死亡時は残りの敵攻撃を停止する。味方による攻撃で敵が死亡した場合、状態付与・BREAK・形態移行を追加しない。相打ちは主人公死亡を優先し敗北とする。逃走時刻と状態異常による敵死亡が同じ経過処理なら敵死亡を優先し、時刻到達後の新規攻撃で逃走を覆せない。VIP死亡は敵死亡より優先する。

形態変化は生存中のHP50%以下で一度だけ、状態異常と詠唱を解除し待機0c。BREAK中ならBREAKを解除し復帰耐性20cを開始する。敵死亡時は形態移行・BREAKしない。[BREAK追補](break_recovery_balance_addendum.md)を統合した優先規則である。

## 検証と残範囲

生成表をビルドで照合し、10体のオペコード・前衛/単体対象・連撃・各追加状態・DEF低下・パリィSP収支・毒死亡後の再生禁止・同時死亡・封印・保存再開を回帰検証する。固定ボスの行動倍率・封印対象技の調整値はcombat_balance_profiles.jsonに保存し、HPや基準ATKで代用しない。全100層×2戦闘シード×封印有無各1000戦の勝率15〜30%/75〜90%と即死リスク0を再検証する。全42剣技の個別実装はIMPL-02、全装備/戦術別最適化はVAL-01へ残す。

現行84技と実育成を使う階層主の調整、開幕耐性、低耐久者の単発KO方針は [実育成難易度規則](reachable_combat_balance_spec.md) を参照。既存戦闘の保存済み定義は維持する。
