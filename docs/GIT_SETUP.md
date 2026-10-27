# Git管理とGitHubへの接続

## 管理対象

コード、仕様書、原本JSON、専門スキル、テスト、ロックファイル、検証レポート、UI用のベイク済みマニフェストをGitで管理する。

`node_modules/`、`dist/`、ブラウザのテスト出力、キャッシュ、環境変数ファイルや秘密鍵は管理対象から除外する。`.agents/skills/` はプロジェクトの実装規約として管理対象に含める。

4大マスタは `docs/specs/` の原本だけを管理する。`packages/cardinal-engine/src/generated/masters/` のコピー・出所情報はビルド生成物として除外する。

独自部分の権利を留保し、利用許諾は後日決定する方針を2026-10-27に確認した。[権利表記](../LICENSE.md) を参照。GitHubのPublic設定だけでOSSライセンスを付与しない。

## GitHubで作成する内容

- リポジトリ名: `necromance-brave`
- 公開範囲: Public（2026-10-25のユーザー指定）
- GitHub側のアカウント・リポジトリ作成はユーザーが行う。
- 初回push用には、README・`.gitignore`・ライセンスを自動追加しない空のリポジトリを作成する。

## ローカルから接続する

プロジェクトのルートで実行する。`<repository-url>` は作成したGitHubリポジトリのHTTPSまたはSSH URLへ置き換える。先にGitHub CLI、Gitの認証ヘルパー、またはSSHを使って、その所有者アカウントで認証する。

```sh
git status
git log -1 --oneline
git remote -v
git remote add origin <repository-url>
git push -u origin main
```

すでに `origin` がある場合は登録済みURLを確認し、必要な場合だけ `git remote set-url origin <repository-url>` で変更する。GitHub側に既存のコミットがある場合は履歴を確認して統合し、初回pushのために強制pushしない。

push後は次のコマンドでローカルとリモートの先端が一致することを確認する。

```sh
git rev-parse HEAD
git ls-remote origin refs/heads/main
```

## 以降の変更

```sh
git status
git diff
git add <changed-files>
git diff --cached
git commit -m "Describe the change"
git push
```

認証情報・アクセストークンをremote URLや設定ファイル、コミット本文へ書かない。ユーザー名・メールアドレスは必要に応じてこのリポジトリのローカル設定だけで変更する。
