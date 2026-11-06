# NB4-01 先制表示と戦闘画面の基準

2026-11-06。開始点はローカルmainの `7cc3cca`。作業ツリーはクリーンで、remoteは未設定だった。計画検査で着手可能だったNB4-01を選び、タスクの依存は維持した。

先制の案内は、敵が次の行動者で、初回手番の前にいるときに表示する。表示順を決める旧CSSは先頭ラベルを一律に隠していたため、先制時だけ読める領域に戻した。待機欄に敵が先に動く理由を示し、既存の「次の行動へ」で進める。再読込の前後で保存済み戦闘状態を比較し、先制行動後に案内が外れることを試験する。

新方式の画面は `display-study` ビルドで確認する。通常の戦闘と準備の導線は後続タスクで接続する。表示判断は `projectDisplayBattle` に集め、費用と可否を `NecromanceRules.ability` と `abilityUnavailable` から取り、採用済みの名称を制作APIの表示マスタから参照する。画面での行動は `applyNecromanceCommand` を通して独立したメモリー状態へ一件ずつ確定する。[表示基準](../../../../specs/necromance_display_baseline_spec.md)

5状態のうち、通常・待機・再開はNB3-03の帰還保存に由来する死霊一体の戦闘。不足は同じ保存から単独で出て防護のSPを使い切る。戦闘不能はseed42の初戦で実際に敗北した結果。再開は待機をcodecで往復し、戦闘状態と保存のdigestが同一であることを検査する。画面の対象やHP/SPを手書きで付与していない。

320×568の最初の試走では、各技に繰り返した待機理由で下端があふれた。判断欄で状態をまとめ、技には個別に必要なSP不足などを表示した。44pxの操作寸法と標準の本文サイズを保ち、待機と再開の短い画面を目視した。

旧7件は変更前にすべて再現した。今回の変更では、旧画面の見出しや導線をたどった先で、保存や数値を検証するようにした。[変更前のPlaywright記録](before/report.json)

| 旧テスト | 原因 | 追試の確認点 |
| --- | --- | --- |
| 剣技手帳 | 詳細の見出しと数値が分離し、書式が変わっていた | 詳細を開いて熟練150と上限200を確認。習得/未習得、武器切替、再読込後の表示と保存値を比較 |
| 敵の先制 | CSSが先頭のラベルを非表示にしていた | 先制案内と次の操作を表示。攻撃無効と保存の再読込一致、先制後の案内解除を確認 |
| 依頼受注 | 受注前から累積目標を満たした入力だった | 受注後の目標達成と未報告を区別。再読込後に手動報告し、保存がCLAIMEDになることを確認 |
| 既攻略層への移動 | 層名が見出しとは別の表示へ移っていた | 第5層の依頼手帳と保存の現在層、再読込後の討伐済み大扉の無効を確認 |
| 階層パック取込 | 保存同期や依頼手帳から次の施設へ直接移れなくなっていた | 主街を経由して依頼と武具店を確認。特殊戦闘の実ルールとオフライン再開後の保存一致を検査 |
| 競争世界の開始 | 登録の入口が閉じた詳細に入っていた | 詳細を開いて開始し、受注、読書/手動停止、旧個人保存の保持、世界の再開入口まで確認 |
| 競争世界の戦闘再開 | 同じ詳細の入口でテストが止まっていた | オフライン再開の戦闘snapshotと、本人の通常攻撃が世界の操作列で進むことを検査 |

監査初回の通し実行は4分上限で中断した。再実行ではPlaywrightを直接起動し、コンソールを実行中に保存するよう改めた。上限は旧49件のスイートに限って延長した。中断時の `Channel closed` は画面の不合格件数へ加えていない。

初回の通し実行で、旧テストが固定先へ出す未追跡の一時画像 `packages/ui-client/test-results/registration-mobile.png` が上書きされた。固定先だった3件の出力をPlaywrightの実行別フォルダーへ移した。過去の品質監査ディレクトリと追跡済み証跡は保全した。

49件と21件が通った後、監査側のハッシュ比較に修正が必要だった。数値キーを持つreceiptを汎用JSON処理で整列すると、保存codecの正規文字列とは順序が異なる。画面が用いるdigestとcodec出力のバイトを照合するよう改め、5保存の一致を個別に再検証した。

## 検証結果と基準画像

正式なdisplay profileは9工程成功。旧互換49件は、上表の7件を含め全件成功した。過去の画像を直接出力するHTTP同期1件は対象外。新方式21件と検証ゲート23件も成功した。全20枚で一画面に収まり、補助文字12px以上と主要操作44×44px以上を確認した。5保存を再生し、各画面のdigestと照合した。[正式実行](run/report.json) [旧互換の記録](run/legacy-ui-tests/browser-artifacts/playwright.json)

| 状態 | 320×568 | 390×645 | 390×844 | 430×932 |
| --- | --- | --- | --- | --- |
| 通常 | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-normal-at-320x568/normal-320x568.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-normal-at-390x645/normal-390x645.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-normal-at-390x844/normal-390x844.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-normal-at-430x932/normal-430x932.png) |
| SP不足 | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registe-a1fdb-lay-insufficient-at-320x568/insufficient-320x568.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registe-67f5e-lay-insufficient-at-390x645/insufficient-390x645.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registe-9de0d-lay-insufficient-at-390x844/insufficient-390x844.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registe-a55b6-lay-insufficient-at-430x932/insufficient-430x932.png) |
| 待機 | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-waiting-at-320x568/waiting-320x568.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-waiting-at-390x645/waiting-390x645.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-waiting-at-390x844/waiting-390x844.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-waiting-at-430x932/waiting-430x932.png) |
| 戦闘不能 | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-downed-at-320x568/downed-320x568.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-downed-at-390x645/downed-390x645.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-downed-at-390x844/downed-390x844.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-downed-at-430x932/downed-430x932.png) |
| 再開 | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-resumed-at-320x568/resumed-320x568.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-resumed-at-390x645/resumed-390x645.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-resumed-at-390x844/resumed-390x844.png) | [PNG](run/display-baselines/browser-artifacts/tests/necromance-display-registered-display-resumed-at-430x932/resumed-430x932.png) |

通常ビルドで先制表示のスタイルを確認した。基準ページはdisplay-studyビルドで取得できる。公開済みの階層パック10件も再生成照合を通過した。[通常ビルド](production/check.json) [公開パック照合](public-package-check/stdout.txt)

NB4-01をDONEとする。通常導線のIndexedDB、自然進行、実機は後続の検証で扱う。gameゲートはNOT_READY。次の着手先はNB4-02。
