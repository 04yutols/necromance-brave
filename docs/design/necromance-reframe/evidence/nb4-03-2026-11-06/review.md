# NB4-03 戦闘判断、技能比較、魔神化の表示

2026-11-06。ローカルmainの `c050a84` から着手。序盤の戦闘に行動、指示、状態、魔神化の4ページを加えた。共通欄で個体を区別できる行動順、敵の予兆、対象、発動CTBを確認する。320×568では指示の補足を短くし、4ページの選択と確定が収まるようにした。

戦闘の技能と対象は `abilityUnavailable`、形態と費用は `formActionUnavailable`、拘束の放出は `canReleaseNecromanceBinding` と照合する。予約の実行と画面の見通しは `predictNecromanceUndeadAction` を共用する。表示切替は保存を更新せず、指示と主人公の行動の確定を一つのコマンドにする。通常の序盤Chromeでは死霊に防御を予約し、主人公の防護を同じ死霊に使った。予約中の再読込後、死霊自身の手番で実行された。

技能は勇者2枠・死霊術1枠・自由1枠に分ける。 `NecromanceRules.calculateAbility` で装着中と候補の基礎値を比較し、訓練条件・中核条件・重複を示す。武器の基準は `CardinalFloorScaler.getWeaponBaseAtk`、本人の攻撃は `NecromanceRules.heroStats`、死霊の育成内訳は `NecromanceRules.undeadStats` を使う。武器は保持中の武器と深度別の計算例を比較する範囲。[戦闘判断UI契約](../../../../specs/necromance_tactical_ui_spec.md)

通常の序盤では魔神化は未習得。確認用ビルドはNB2-03の登録済み監査保存を読み、起動コマンド直前までを再生して始める。起動に添えた防護の合計40 SP、発動後の残り2機会、通常行動に添える解除、解除後2回の通常行動による回復、codec再開前後の同一digestを確認した。監査画面から通常用IndexedDBは作られなかった。通常ビルドと4174番のプレビューを別に確認した。[出力確認](production.json) [プレビュー確認](preview.json)

正式検証は13ステップが成功した。Chromeの6試験で通常進行と監査用形態の境界を確認し、拠点系20画面と戦闘判断16画面を保存した。正規指揮・形態のテストと実行APIのCLI・stdio・localhost SSEを再実行した。ヘッドレス1,000試行がエラーゼロで完走し、追加250比較を含む行動記録のdigestはNB2-04と一致した。[正式レポート](run/report.json) [検証要約と再現条件](verification.json)

正式な物語での魔神化習得、武器取得と交換、実機と初見の人手評価は後続。gameゲートは `NOT_READY`。
