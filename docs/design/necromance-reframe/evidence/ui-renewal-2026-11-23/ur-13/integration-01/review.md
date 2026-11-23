# UR-13 通常進行と保存の統合回帰

通常開始から本筋・寄り道の二経路を操作した。開始時のseedは、死霊化に成功して本筋では1体、寄り道では2体を編成できる42に固定した。個体・戦果・操作順はゲームのRuntimeで確定する。死霊化の失敗は別の通常開始でseed 1を使用する。全編の自動操作は別試験で、保存内の戦況から監査器が選んだ行動を画面上で入力する。人手による判断や所要時間の測定は含まない。

帰還操作でHPとSPが回復し、帰還成果から編成を開いて再出撃できる。帰還から再出撃までの確定操作列に手動回復はない。戦闘途中・物語途中・再出撃直後はIndexedDBを再読込し、同じ保存を開く。挙動は確定操作の独立再生とも照合する。

現在の保存が破損した場合、対応している実行版でCodec再生に成功するバックアップから選べる。場所・保存番号・主人公のHPとSPを確認する段階では読み取りだけを行う。復元時は `NecromanceSaveStore.restoreBackup` と IndexedDB のCASが、元のデータの退避と候補への置換を同じトランザクションで行う。候補表示後に保存が変わっていれば、読み直して候補を確認し直す。容量不足では端末の空き容量を案内する。 [表示と復旧の契約](../../../../ui-renewal/recovery-decision-contract.md)

## 16領域の実装と検証

| 領域 | 本番の表示・関連API | ブラウザーでの確認 |
| --- | --- | --- |
| S01 タイトル・開始・再開 | `OpeningApp`、`NecromanceSaveStore.load/start` | タイトルから新規開始、戦闘と物語の再開、対応外の旧実行版を開いた場合の表示 |
| S02 拠点 | `StrongholdHubComponent`、`RETURN` | 帰還で拠点に着き、同じ旅の成果を開く |
| S03 行き先・経路選択 | `OpeningChoices`、`OpeningView`、`OPENING_MOVE/CAMPAIGN_ENTER` | マップで行き先を選んで出発。街道の未踏の分岐から移動。深度100とEXまで通行 |
| S04 出撃前の準備 | 地図の準備導線、`PreparationViews`、`PREPARE/EQUIP_ITEM` | 目的地を選んでから武具を比較し、装備を変更して同じ行き先に戻る |
| S05 探索 | `AbyssDescentComponent`、`OPENING_MOVE/OPENING_INVESTIGATE/OPENING_ENCOUNTER` | 現地の経路、瓦礫の調査、魔物への接近と戦闘、決着後の移動 |
| S06 物語 | `OpeningView`、`projectNecromanceStory`、`STORY_OPEN/NEXT/CLOSE` | 通常開始から本文を読み、開いた状態での再開を確認。深度100後のEXも再開 |
| S07 戦闘 | `TacticalBattle`、`ACT_FORM/ADVANCE`、`BattlePlayback` | 手番・予兆・対象・SP、単発の確定と自動進行、救援対象と指示の再開、通常進行で未習得の魔神化を表示しない |
| S08 死霊獲得 | `ResultsView`、`ACQUIRE` | 成功・失敗、素材・見送りを確認。所持12体の別試験で素材と見送りを確認 |
| S09 戦闘の決着・戦利品 | `ResultsView`、`projectNecromanceResults` | 勝利時の入手と未確定の身体、敗北と撤退。再読込と再閲覧で戦果が重複しない |
| S10 遠征完了・帰還成果 | `journeyResultCard`、`projectNecromanceResults` | 実際の収入と回復、達成表示、準備への導線と次の出撃 |
| S11 武具・装備・鍛冶 | `SoulForgeComponent`、`NecromanceEquipmentRules`、`UPGRADE_ITEM/DISMANTLE_ITEM` | 実際の品名・装着中と候補・能力差・強化費用・分解結果を照合。帰還から同じ品を開く |
| S12 死霊の編成・育成 | `RosterBinderComponent`、`PREPARE/PREPARE_TACTICS/RECONSTRUCT` | 通常経路で同じ個体を編成して再出撃。隔離した12体でID・離散・再構成を確認 |
| S13 成長・技・連結 | `PreparationViews`、`TRAIN/ALLOCATE_LINK_POINTS/PREPARE_TACTICS` | 通常経路で習得と装着。武具対応後の連結配分を本人と個体の正規状態に照合 |
| S14 依頼・旅の記録 | `OpeningView`、`projectNecromanceStory`、確定した本人結果 | 依頼の達成表示、成果の達成・未達、記録の本文からの再開 |
| S15 世界時間・補給隊 | `WorldPanel`、`projectNecromanceWorld`、`WORLD_WAIT/WORLD_BUY_MEDICINE/WORLD_USE_MEDICINE` | 通常経路の接触・回収・取引後、保存された所持数と通知の再読込を確認 |
| S16 設定・保存・中断 | `OpeningApp`、`WORLD_SET_PAUSE`、`NecromanceSaveStore` | 中断・演出設定と再開、オフライン、他タブ競合、容量、対応外・破損、明示確認によるバックアップ復元 |

## 日本語表示の照合

- 帰還成果の収入額・獲得個体の名前・回復後の資源は確定保存から取得した実データと比較した。死霊化に失敗した場合も戦利品は受け取り済みと表示し、財布と成長の確定内容が保たれる。
- 武具の取得・装着・比較・強化・分解は実際の対象ID、名前、費用、増減と照合した。戦闘の任意指示では未確定の下書きと保存済みの予約を検査した。
- 復元候補の場所・保存番号・HP/SPを確認している間は現在の保存を維持する。閉じた場合と競合した場合に進行が変わらず、確定後に復元を案内する。

320pxの帰還画面ではタイトルが途中で折り返され、回復の案内が通知と成果の両方に出る。小さい画面での読み順と表示の重複は実機評価に引き継ぐ。 [帰還の画面](screens/return-results-320.png)

プレイヤーが初見で用語や選択結果を理解できるか、iPhone Safariでの改行や操作性、長時間の実機試遊はUR-14で確認する。品質点は未採点。gameゲートは `NOT_READY`。

[実行結果と再現条件](verification.json)
