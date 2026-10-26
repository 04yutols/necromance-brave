# 認証付き同期サーバーの起動

リポジトリ直下で実行する。外部サービスへの登録は不要。

```sh
npm ci
npm run build
npm run sync:account -- --account primary
npm run sync:server
```

`sync:account` が一度だけ表示するBearerトークンを保管する。アカウント作成/追加はサーバーを停止して行う。既存IDの上書きは拒否する。既定の保存先は `.local/sync-server`、待受先は `http://127.0.0.1:8787`。このディレクトリはGit対象外で、トークンのハッシュ・現在版・過去版を保存する。

ゲームの主街から「保存同期」を開き、サーバーURLとトークンを入力して「接続して同期」を実行する。既存クラウドセーブがある場合は、表示された名前・Lv・保存時刻を確認して端末/クラウドを選ぶ。復元は街で実行する。接続トークンは端末のIndexedDBに保持し、接続解除で削除する。ゲームセーブとバックアップへは含めない。

別の保存ディレクトリと待受設定を使う例:

```sh
npm run sync:account -- --account primary --data-dir .local/production-sync
npm run sync:server -- --data-dir .local/production-sync --host 127.0.0.1 --port 8787 --origins https://game.example.com
```

外部公開時は運用するHTTPSリバースプロキシからこの待受へ接続し、`--origins` へゲームの配信Originを完全一致で指定する。複数Originはカンマ区切り。既定はlocalhost/127.0.0.1の5173/4173のみ。同じ保存ディレクトリで複数サーバーを同時起動しない。

バックアップは停止中にデータディレクトリ全体をコピーし、復旧は停止中にディレクトリを戻す。現在版・履歴・操作IDを分離して戻さない。トークンを失効するには停止中に `accounts.json` の当該エントリを削除する。再発行は当該アカウントのtokenHashを新しい256bitトークンのSHA-256へ変更し、同じaccountIdと保存ファイルを保持して再起動する。平文トークンをファイルやGitへ記載しない。

現在版は明示削除まで、履歴は20件/30日、重複排除IDは256件/30日を保持する。詳しい送信対象・競合契約は [確定仕様](specs/impl08_authenticated_http_sync_spec.md) に記載する。今回の検証はローカルの実HTTPまでで、外部ホストへの配備は行っていない。
