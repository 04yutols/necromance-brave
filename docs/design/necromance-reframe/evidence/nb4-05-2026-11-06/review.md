# NB4-05 通常進行の動画と操作記録

2026-11-06。ローカルmainの `2b02bbe` から着手。保存が空のChromeブラウザーコンテキストを二つ使い、タイトルから通常の乱数初期化で開始した。能力、死霊、深度、魔神化の監査用付与を使っていない。戦闘の判断は表示中の手番、予兆、対象、状態、SP、技の使用可否から選んだ。保存の読取は開始条件、再開、終端状態の検証に使った。

| 経路 | 寸法 | seed | 操作 | 確定コマンド | 戦闘 | 戦闘中の入力 | 次の行動へ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 本筋 | 390×844 | 4011680487 | 118 | 68 | 2勝 | 42 | 24 |
| 寄り道 | 320×568 | 4044080406 | 144 | 81 | 3勝 | 47 | 29 |

両経路で死霊を獲得・編成して番獣を倒し、帰還後に再編成して王都の入口へ再出撃した。寄り道では二個体を比較し、戦闘で任意指示を使った。各経路で戦闘途中・物語の途中・再出撃後を読み直し、三箇所とも保存が同じだった。全コマンドを通常の初期入力から再生し、各再開点と終端の保存を再現した。[正式レポート](run/report.json) [検証要約](verification.json)

操作数はクリックと選択の合計で、タイトルの起動と三回の再読込を別に数える。反復では「次の行動へ」が本筋24回、寄り道29回。予兆への対処を考える際に、自動操作は状態タブを本筋で7回、寄り道で5回開いた。これらは記録した二経路の実数。初見での迷いや操作の負担は人手レビューで確認する。

- 本筋の[動画](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-main/journey.webm)、[操作ログ](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-main/input-log.json)、[確定コマンド](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-main/commands.json)
- 寄り道の[動画](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-detour/journey.webm)、[操作ログ](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-detour/input-log.json)、[確定コマンド](run/natural-play-browser/browser-artifacts/tests/necromance-natural-play-normal-opening-journey-detour/commands.json)

魔神化は監査保存から始める別条件で、起動、解除、回復、保存形式での再開を確認した。通常の二経路では未習得のまま帰還・再出撃した。初見の人手レビューは参加者0人。実機評価も未実施のため、タスクは `VERIFYING`、gameゲートは `NOT_READY`。初見用の入口と記録票を用意した。[初見レビュー記録票](human-review.md) [プレビュー確認](preview.json)
