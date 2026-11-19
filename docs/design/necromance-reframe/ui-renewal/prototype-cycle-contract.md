# 操作試作の一時状態・正規Runtime・入力記録

2026-11-19 / UR-06。完成見本の[採否](mockup-adoption-review.md)を使った開発用の一周試作。通常保存/実績・自然進行・製品品質の合格とは分ける。

## 同じ実装で動く範囲

`createCyclePrototype`は、発行済みの`NB-EQUIPMENT-1.0.0`を正規レジストリから使い、`createNecromanceGame/applyNecromanceCommand`をブラウザーの一時メモリへ接続する。戦闘・CTB・自律/一指示・獲得/成長/報酬・武具/費用・編成/再構成/回復・序盤の地点/知識/経路は正規処理が決める。表示側に戦闘計算や独自のドロップ/経験値/危険度を作らない。

通常の形式を持つRuntime状態オブジェクトは生成する。`SaveStore`、IndexedDB、localStorage、既存セーブの読込/取込、通常保存の作成には接続しない。外側の試作契約は`rulesetVersion:null`、実際に実行する版は別項目`runtimeVersion`。文書版や制作版をゲーム実行版に代入しない。`gameRuntimeExecuted:true`は隔離したメモリ内の実行だけを意味する。通常保存/自然進行の包括合格を宣言しない。

内部の実装/正本を含む開発資料として配布範囲を限定する。未遭遇の人物の造形カタログは読み込まない。Runtimeのバンドルに含まれる正本の情報を、商品公開用の開示制御とみなさない。

## 実装した操作と表示

| 場面 | 試作の操作 | 正本/関連API |
| --- | --- | --- |
| 拠点・マップ・準備 | 地点選択→準備→武具/死霊→同じ行き先へ戻る。閲覧では移動/消費をしない | `createPrototypeNavigation`と更新済み表示入力、Opening Rulesの既知経路 |
| 出発・探索 | 選択した隣接地点へ出発/移動、現在地の調査、観測後の経路、遭遇前の確認 | `OPENING_MOVE/OPENING_INVESTIGATE/OPENING_ENCOUNTER`、`getNecromanceOpeningProgress` |
| 戦闘 | 攻撃/防御の一入力、技/対象/一指示、現在の予約、公開予兆と対象、費用/待ち、直前の行動 | `ACT_TACTICAL`、`abilityUnavailable`、`predictNecromanceUndeadAction`、Rules/Execution.wait |
| 自動進行 | 本人行動後に`AUTO_PENDING`だけを自動処理し、本人手番/決着で止める | `ADVANCE`。非表示中はUIの自動入力を止め、実時間を補完しない |
| 決着・身体 | 勝利報酬と未決の身体を同じ文脈に表示し、三択の後は同じ現地へ戻る | `ACQUIRE`。12体時は個体化だけ不可。別個体/核/Lv.1/XP0を保持 |
| 帰還・成果 | 明示帰還→確定した成果→同じ獲得品の比較/同じ個体の編成→拠点→再出撃 | `RETURN`、`NecromanceResultsProjector.read/observe`。閲覧で報酬を再発行しない |
| 武具・編成 | 品IDで装備/費用確認後の強化、0〜3体の下書き/確定、方針の明示変更、回復/再構成 | `EQUIP_ITEM/UPGRADE_ITEM/PREPARE/PREPARE_TACTICS/RECOVER/RECONSTRUCT` |
| 目的・記録・本文 | 観測済み本文、途中で閉じる/同じページへ再開/既読/読み返し、元の選択へ復帰 | `OpeningChoices`、`projectNecromanceStory`、`STORY_OPEN/NEXT/CLOSE/SKIP` |
| 成長・習得・技セット | 正規18能力と二つの成長、必要段階/学習、セット案と一回の確定 | `actorStats18`、`TRAIN`、`PREPARE_TACTICS`。学習時だけ正規の準備時間が進む |

装備の比較は同じ成長で正規18能力から計算する。強化の確認では「この品を装備したとき」の強化前→強化後を示し、現在の装備からの入替差と区別する。本人の武器は実際のitemId/depth/rarityを`CardinalVisualGenerator`と既存BlackIronArtへ渡し、既存の静止基体の同じ手元へ合成する。装甲/全ポーズのリグを完成したとはしない。画像は一度Blob URLへ変換して表示時の巨大なdata URL反復を避ける。物理端末の速度合格ではない。

画面の更新では表示中のスクロール位置を保持し、文脈の変化では本文へフォーカスを戻す。文字200%は副操作を本文へ移す。日本語は内部の装備slot/rarityをそのまま見出しへ出さず、操作・対象・費用・不足を説明する。

[補給隊・携行薬・任意回収](prototype-world-contract.md)も同じ正規Runtimeへ接続した。観測/接触は情報だけ、購入/手当て/回収/明示待機は正式な行動として時間を進める。報告の確認前に価格や未来の結果を独自生成しない。

## 開始条件と再現

標準の初期条件は所持0体でタイトルから始まる。序章の閲覧後にプレイヤーが明示して `OPENING_BEGIN` を確定する。[冒頭・中断と再開の契約](prototype-session-contract.md)を参照する。所持1/3/12体は、同じ正規Runtimeで戦闘・獲得・帰還・回復・配備を行った独立の開発条件。能力や成長・所有の直接編集、監査用の習得、制作パックの注入は行わない。初期化コマンドは`INITIALIZATION`として手操作と区別する。

「入力記録を書き出す」は、試作条件/seed/実行版/バンドルと生産ソースのdigest、正規の初期入力、UI操作と正規コマンド/イベントを持つ開発用JSONを作る。通常保存のkind/schemaは持たず、ゲームへ取り込まない。`USER`/`AUTOMATIC`/`INITIALIZATION`/`UI`/`UI_REJECTED`を区別する。別の正規Runtimeからコマンド列を再生し、場所・財布・HP/SP・成長能力・所持/配備を照合する。

物語の閲覧と事件進行、学習と技セットの違いは[専用契約](prototype-reading-growth-contract.md)へ記載する。正式本文の変更や再ベイクは行っていない。

## まだ接続・実証していないこと

- 本番の設定・全勢力の接触・全16領域の通常UI実装。序章、文字設定、同じページ内での一時停止・再開、序盤補給隊の接触と取引は試作に接続済み。
- 保存停止/競合からの再開。序盤の主人公敗北と離散後の同じ核の再構成・再出撃は[専用契約](prototype-recovery-contract.md)の範囲で操作実証済み。救援失敗や他地域の退避へ一般化しない。
- 魔神化の到達/学習/一形態の途中再開。序盤で未習得のままにし、試作から無条件に習得させない。
- 本番の攻撃/被弾/接触/音、全装備と全ポーズ、実機・初見・長時間・楽しさの評価。

UR-06の操作試作を完了した。J07（探索の選択の薄さ）とJ10（往復/スクロール負担）はUR-07で人手評価する。品質点は未評価、gameはNOT_READY。
