# 物語人物4役の専用静止造形と表示境界

2026-11-15 / UR-05 / base 417e109。開発用の比較は物語情報を含む。通常のゲーム進行・戦闘・保存・本番リグ・正式本文のベイクは実行しない。

[採否と事実/造形案の区別](../../../../ui-renewal/story-person-review.md) / [人物の正本対応](../../../../ui-renewal/story-person-art-contract.json) / [組み込みimagegenの全プロンプト・原画・参照・hash](../../../../ui-renewal/assets/story-person-v1/generation-record.json)。軍団長・変貌した騎士・魂を縛られた先代団長・魔王の専用原画4点を採用した。背景の残った魔王2案は不採用として保持する。髪色・年齢感・装束は造形上の提案に限る。

## 表示範囲

- [既定の非表示見本](concealed/people-study.html)は将来の名前・sourceId・件数・原画のバイトを含まない。
- 観測済みの対峙を仮定する[軍団長](observed-commander/people-study.html) / [騎士](observed-knight/people-study.html) / [先代団長](observed-predecessor/people-study.html) / [魔王](observed-monarch/people-study.html)は、正確なkind/sourceIdの一組に一致する一人だけを表示する。別人や数式用種へ差し替えない。
- [全4役の開発専用比較](developer-only/people-study.html)は明示した専用フラグから生成する。通常の見本へ一覧を埋め込まない。
- [通常の全画面見本](../visual-01/mockup-study.html)は新しく生成したものとバイト単位で一致し、今回の人物情報を追加しない。

## 検証と限界

[11検査・60配置の結果](checks/people-check.json)。390×844/320×568、文字100/200%。4役×画像正常/実際のPNG読込失敗/再読込の48配置と、非表示/未知/終了済みの12配置を検査し、横はみ出し・本文領域の消失・ページ例外は0。画像の欠落時は既に表示した呼称と中立の枠を残す。由来16組の一致/不一致、同じPERSON内の別人、未観測時の画像ローダー非呼出も検査した。各PNGのRGBAと透明な周囲は数値と目視で確認した。

[開発用の造形比較](checks/developer-art-board.png) / [由来付き開発比較](checks/developer-people-board.png) / [小画面の先代団長](checks/predecessor-ready-small.png) / [文字200%で騎士画像欠落](checks/knight-failed-small.png)。同じ人物の輪郭と人物由来を確認した。全画面の同等品質・初見理解の採点はまだ行わない。

[実行コマンド](run/commands.json) / [最終確認](verification.json)。再実行は全て新しい出力先を指定する。

人物の表示条件は宣言した見本用入力であり、Runtimeからの観測権限・通常到達の実証ではない。原本・正式物語・旧版・旧保存・既存素材は保持する。正規Rules/Runtime/保存接続、全ポーズ/装備/握り/接地/接触/音、実機・読み上げ・初見評価は後続。UR-05はIN_PROGRESS、品質点は未採点、gameはNOT_READY。次は敗北/撤退・非対応保存/競合と全画面の採否を仕上げる。
