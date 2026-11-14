# 全画面・状態の管理台帳

2026-11-14。画面の役割を16領域として管理する。現行の5タブを新構成に流用する指示ではない。実装担当はUR JSONのscreensに記載し、構成・ワイヤー・完成見本・試作・統合評価では全領域を確認する。

| ID | 領域 | プレイヤーが理解・判断すること | 必要な状態 | 現行の調査入口 |
| --- | --- | --- | --- | --- |
| S01 | タイトル・開始・再開 | 開始/再開の違い、対象版、既存保存 | 新規・再開・非対応版・読み込めない保存 | `packages/ui-client/src/necromance/OpeningApp.ts` |
| S02 | 拠点 | 旅の目的、帰還の実感、準備先と再出発 | 初回・帰還後・新しい成果・準備不足 | `packages/ui-client/src/necromance/components/StrongholdHubComponent.ts` |
| S03 | 行き先・経路選択 | 現在地、接続、到達、危険と目的の比較 | 未踏・開通済・戻り道・候補が多い・通行不可 | `packages/ui-client/src/necromance/OpeningChoices.ts` |
| S04 | 出撃前の準備確認 | 出発先と実HP/SP、装備・配備、未解決の不足 | 準備済・不足・再出撃・安全点の違い | `packages/ui-client/src/necromance/OpeningView.ts` |
| S05 | 探索・移動・調査 | 今いる場所、次の目的、進行と撤退の判断 | 移動・調査・遭遇・再戦・安全点・連戦 | `packages/ui-client/src/necromance/components/AbyssDescentComponent.ts` |
| S06 | 物語・会話・選択 | 誰が何を知り、選択や観測が何を変えるか | 初読・既読・途中再開・選択・一覧へ戻る | `packages/ui-client/src/necromance/OpeningView.ts` |
| S07 | 戦闘 | 予兆・行動順・対象・費用・自律・指示の判断 | 入力待ち・自動進行・強敵・異常・離散・形態・救援 | `packages/ui-client/src/necromance/TacticalBattle.ts` |
| S08 | 死霊獲得・身体の扱い | 個体化・素材・見送りの意味と上限 | 通常獲得・所持12体・共有回収済・処理済 | `packages/ui-client/src/necromance/OpeningChoices.ts` |
| S09 | 戦闘の決着と戦利品 | 勝敗、成長、獲得と消耗、冒険を続ける判断 | 勝利・敗北・撤退・重複受領防止・品の比較 | `packages/ui-client/src/necromance/ResultsView.ts` |
| S10 | 遠征完了・帰還リザルト | 今回の成果と失ったもの、街で次に変えること | 初帰還・途中帰還・目的達成・再読込後 | `packages/ui-client/src/necromance/ResultsView.ts` |
| S11 | 武具・装備・鍛冶 | 品の価値と比較、費用、強化・分解の選択 | 五枠・入替・装着中・不足・候補なし・版の違い | `packages/ui-client/src/necromance/components/SoulForgeComponent.ts` |
| S12 | 死霊の所持・編成・育成 | 別個体・役割・3枠と12体・方針・再構成 | 0/1/3体配備・12体所持・待機・離散・安全点 | `packages/ui-client/src/necromance/components/RosterBinderComponent.ts` |
| S13 | 主人公の成長・技・連結 | 勇者と死霊術の成長、装着と連結の効果 | 未習得・習得済・装着枠・比較・不足 | `packages/ui-client/src/necromance/PreparationViews.ts` |
| S14 | 依頼・知識・物語記録 | 目的と発見の再確認、本文と結果の区別 | 未受注・進行・完了・未読・既読・記録が空 | `packages/ui-client/src/necromance/OpeningView.ts` |
| S15 | 世界・勢力・接触・通知 | 他者の動きが冒険に及ぼした意味 | 接触・回収済・取引・通知済・時間停止 | `packages/ui-client/src/necromance/OpeningView.ts` |
| S16 | 設定・保存・中断復帰 | 設定変更と進行確定を区別し、安全に復帰 | 音/動きOFF・競合・容量エラー・破損・旧版・復帰 | `packages/ui-client/src/necromance/OpeningApp.ts` |

## 共通の状態と接続

各領域で「通常」「情報/個体/品が空」「不足/使用不可」「処理中」「失敗」「途中再開」「戻る」を扱う。存在しない機能や未解放の内容は、実装済みとして描かない。新UIの保存書き出し・取込等も、現行の正規APIと対応版を棚卸ししてから設計へ採用する。

出発・移動・戦闘開始・技の実行・獲得・強化・分解・回復・帰還は確定入力。タブ・地図の閲覧・比較・図鑑・記録・説明を開く操作は閲覧。閲覧のつもりで確定入力を発行させない。操作が確定される場所、取り消せる範囲、戻り先、保存境界をUR-02で各領域に記載する。

最初の調査で優先する接続は、拠点→行き先→出撃前確認、戦闘→身体→冒険再開、帰還→遠征成果→武具/死霊の準備→再出撃。戦闘だけを高精細にし、ほかの画面が旧構成のままの試作は全画面刷新の完成見本にしない。
