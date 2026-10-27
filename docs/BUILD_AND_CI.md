# ビルド・CI・再生成

検証基準はNode 22.22.0、npm 10.9.4。`.nvmrc` / `.node-version` / `packageManager` に固定し、enginesでもViteの要求を満たす22系へ絞る。別のNode主版は対応確認に含めない。標準の依存導入はロックファイルを守る `npm ci`。

```sh
nvm use
npm ci
npm run verify
npm run check:reproducible
```

`build` はengine、runtime、sync-server、MCPの依存順に構築し、マスタ原本・参照表・コンパイル済みprovenanceと、Tier 1の検閲済みストーリー/マニフェストを照合してからUIを構築する。古いマニフェストと依存ライセンス一覧は自動上書きせず失敗する。依存変更時は `npm run notices` で一覧を再生成する。正本変更時は次を実行し、差分をレビューする。

```sh
npm run update:masters
npm run build -w @necromance/core-runtime
npm run build -w @necromance/cardinal-mcp
npm run bake:tier1
npm run verify
```

`check:manifests` は書き換えを伴わない。ベイク元は `scripts/bake-tier1.mjs` の執筆済み素材と四大マスタ/生成器。MCP検閲を通してから書き出す。追加執筆はstory-weaverの手順に従う。

## CIと監査頻度

`.github/workflows/verify.yml` はmain更新・PR・手動実行で、固定Node/npm、`npm ci`、ロック済みPlaywrightのChromium導入、全検証（基準40万戦を含む）、二連続再ビルド、追跡ファイルの差分なしを確認する。権限はcontents:read、秘密情報不要、配備・pushは行わない。生成物ハッシュ・UIプレビュー包装とブラウザ失敗資料を14日保存する。現時点ではローカル検証済み、GitHubでの実行は未確認。

ローカルは既存Google Chrome、CIは `PLAYWRIGHT_CHANNEL=chromium` のロック済みブラウザを使用する。Chrome版を固定したことにはならない。実機Safari/Androidの対応証拠はOPS-02に分ける。

通常の `verify` と、育成を含む長時間監査を区別する。戦闘係数を変更する際は凍結済み到達可能パーティで `audit:campaign`、経路条件を変更する際は `audit:reachable-growth` と `audit:natural-authority` を実行する。複数百万戦と300〜400時間モデルをすべてのPRで自動再実行はしない。過去レポートの日付・入力ハッシュ・基準を残し、新しい結果で旧失敗を消さない。

## 管理対象と再現性の範囲

Gitにはソース、仕様原本、執筆素材、検閲済みTier 1公開マニフェスト、監査結果、package-lockを保存する。node_modules、dist、原本の生成コピー、私有セーブ/認証情報 `.local` は保存しない。

`check:reproducible` は二回のビルドの全510ファイル（現時点）を比較し、`.local/build-artifacts.json` にハッシュと実行環境・lockハッシュを出す。2026-10-27には依存なしの別ディレクトリで `npm ci --offline` とビルドを実行し、既存環境と全ファイル完全一致、意図的に古くしたマニフェストの拒否を確認した。オフライン導入は手元のnpmキャッシュを使用した結果であり、初回導入にはレジストリ接続が必要。OS/CPU/Nodeをまたぐバイト一致や、未実行のGitHubジョブの成功は保証しない。[結果](verification/ops01-reproducible-build.json)。
