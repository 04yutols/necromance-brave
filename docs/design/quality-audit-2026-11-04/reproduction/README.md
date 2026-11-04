品質監査の再採取
================

リポジトリのルート、指定のNode/npm、依存のインストール済み環境で実行する。Chromeを使用。端末の通常保存とは別のheadlessブラウザコンテキストで実行し、毎回終了する。今回採取したHEADはe0e5d17207f4。将来の再採取では実行したHEADと差分も別に記録する。

製品ビルドとローカル起動:

```sh
npm run build
npm run preview -w @necromance/ui-client -- --port 4173 --strictPort
```

別のターミナルで、新しい出力先を指定して採取する。captureが出力ディレクトリを作成する。今回の証拠のフォルダーは指定しない。

```sh
export QUALITY_AUDIT_DIR=/tmp/necromance-quality-new-review
node docs/design/quality-audit-2026-11-04/reproduction/capture.mjs
node docs/design/quality-audit-2026-11-04/reproduction/balance.mjs
node docs/design/quality-audit-2026-11-04/reproduction/playback.mjs
node docs/design/quality-audit-2026-11-04/reproduction/world.mjs
```

captureは17場面×4寸法。登録の名前や初回のランダムシードはその起動で生成するため、画像の完全一致を検査するスクリプトではない。固定された検証保存はseed76544、第1層、STANDARDの独立受注を使用。fixtureの街・在庫・戦闘は通常のエンジンとランタイムから生成する。準備資産の付与や敵HP/ATKの手書き固定はしていない。

balanceは正規MCPの第1・5・10層、seed42、封印有無各1,000試行。基準パーティの旧技パケット・魂なしという出力の条件を必ず残す。現代構成の全武器・全戦術の実証に読み替えない。

今回対象にしたブラウザテスト:

```sh
npm test -w @necromance/ui-client -- game.spec.ts battle-language.spec.ts world.spec.ts --grep-invert 'authenticated HTTP sync'
```

現HEADで7件不合格だったことを本評価に記録している。HTTP同期のUIテストは過去の比較画像へ直接出力するため除外した。テストは通常のtest-resultsを上書きする。新しい監査で残す場合は、実行後に別フォルダーへ複製する。他の画像生成型テストには過去のdocs/designへ直接出力するものがあり、無差別に全UIテストを実行しない。

Nodeはcardinal-engine、core-runtime、cardinal-mcp、sync-serverの各パッケージの既存test、およびnode --test scripts/__tests__/*.test.mjsを実行した。SSEとHTTPのテストはローカルポートを使える環境が必要。初回のポート制限エラーは合格にも製品不具合にも数えず、対象を再実行して判定する。

MCPのクエスト体験評価はcardinal_audit_quest_experienceにfloor=1/5/25/100、masterSeed=76544、mode=STANDARDを渡した。history/evidenceなしの出力は、必要カウンターの静的診断と欠測の確認用。満足度の実測ではない。
