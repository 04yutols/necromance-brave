# 技のワンタップ発動と詳細

2026年11月21日。技そのものは一度のタップで使い、効果を読む操作に工夫を加えるという本人の提案を反映した。

- [操作試作](cycle-prototype.html)
- [即時発動と詳細のボタン](checks/quick-320.png)・[効果の詳細](checks/detail-320.png)・[文字200%](checks/quick-320-text200.png)
- [複数対象の選択](checks/target-320.png)・[検証結果](verification.json)・[再現コマンド](run/commands.json)

## 参考にした操作

- 『オクトパストラベラー 大陸の覇者』は戦闘中のアビリティ選択で長押しすると効果を読める。戦場で効果を調べられる考え方を採用し、本作では隣の「詳細」ボタンをタップして開く。[スクウェア・エニックスのサポート](https://support.jp.square-enix.com/faqarticle.php?c=0&id=18682&kid=79788&la=0&page=0&pv=10&ret=faq&sc=0&so=4)
- 『DISSIDIA DUELLUM FINAL FANTASY』のCBT報告では、タップ発動と長押し中の効果範囲表示を区別し、指を外して離すと発動を取り消せる仕様を案内した。本作では発動と閲覧を別の操作にし、詳細を閉じても発動しない。[スクウェア・エニックスのCBT報告](https://www.jp.square-enix.com/ddff/cbtreport/)
- 『ワイルドリフト』ではタップ発動時の対象に規則を置き、公式パッチノートでも誤発動を減らすため対象の見直しを記録している。本作では正規Runtimeで合法な対象が一つのときだけ即時発動し、複数なら選択を求める。[Riot Gamesのパッチノート](https://wildrift.leagueoflegends.com/en-us/news/game-updates/wild-rift-patch-notes-2-4/)

## 試作と変更範囲

「技」で一覧を開き、「技名を使う」で一度の発動を確定する。表示は従来の下部パネルを使い、戦場を残す。右隣の「詳細」は説明、対象、消費SP、待ち、使用できない理由を読む。内容は正規Rulesと採用済みの名称・説明に従う。死霊への指示を組み合わせる場合はこの詳細から設定に入れる。

Chrome系のChromiumとWebKitで、320×568、390×844および文字200%を検査した。詳細閲覧と対象選択では時間・SP・乱数が変わらず、一意の対象への発動は正規 `ACT_TACTICAL` 一件となる。未装着の技は詳細を読めるが発動は無効。初見プレイ、一押し時の誤タップ、iPhone Safari実機での操作感は人手評価を残す。
