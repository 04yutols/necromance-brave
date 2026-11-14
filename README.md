> 現在の開発・引継ぎは **[CURRENT_WORK.md](CURRENT_WORK.md)** から開始してください。最新の優先ロードマップは[全画面・ゲーム体験の刷新](docs/design/necromance-reframe/ui-renewal-roadmap.md)、進捗の正本はURタスクJSONです。以下には旧方式の説明を含みます。GCの機能修復と自動試験の成功を、商品UI・実機・配布品質の合格に置き換えないでください。

# Necromance Brave

新規登録は全100層の長編進行です。各層12依頼、五層境界16依頼、二十五層大章20依頼を用意し、街の「依頼手帳」で進行・報告・記録を確認できます。標準初回攻略300〜400時間を設計目標とし、旧セーブは街から長編へ参加できます。時間予算と実走モデルの区別、節目ボスの比較条件は [長編進行仕様](docs/specs/long_campaign_quest_and_boss_spec.md) を参照してください。

TypeScript / npm workspaces による、決定論的生成エンジンとローカル保存対応の縦画面RPGです。
検証基準はNode.js 22.22.0、npm 10.9.4です。`nvm use` で指定版を選択できます。

初回はリポジトリのルートで以下を実行します。nvmを使わない場合は、指定版のNode.jsを用意して `npm ci` から進めてください。

```sh
nvm use
npm ci
npm run build
npm run dev:ui
```

起動後、ブラウザで [http://127.0.0.1:5173](http://127.0.0.1:5173) を開きます。ポートが使用中の場合は、ターミナルに表示されたURLを開いてください。起動したターミナルは開いたままにし、停止するときは `Ctrl+C` を押します。

次回以降の起動は、リポジトリのルートで `npm run dev:ui` を実行します。カーディナルやcore-runtimeを変更した後は、先に `npm run build` を実行して依存パッケージを更新してください。

製品ビルドの表示やオフライン動作を確認する場合は、開発サーバーの代わりに以下を実行し、[http://127.0.0.1:4173](http://127.0.0.1:4173) を開きます。

```sh
npm run build
npm run preview --workspace=@necromance/ui-client -- --port 4173 --strictPort
```

セーブはブラウザと接続先URLのオリジンごとに保存されます。開発用の5173番とプレビュー用の4173番では別のセーブになります。ゲーム内の端末保存の書き出し・取込で移せます。ローカルで遊ぶ場合、MCPサーバーやクラウド同期サーバーの起動は不要です。

自律する冒険者と攻略を競う場合は、登録画面か個人攻略の街にある「競争世界」を開きます。標準はユーザー1組とCPU4組で、全員が第1層から始まります。CPUも同じ時間で探索・育成・依頼を進め、階層主を先に倒すことがあります。依頼は各パーティーに残り、他者の達成で終了しません。世界画面の下部で一時停止・再開でき、記録を読む間や画面を離れている間も全世界が停止します。

個人攻略のセーブは保持し、競争世界を別保存します。競争世界は端末保存と世界ファイルの書き出し・取込に対応しています。世界のHTTPクラウド同期は未接続です。[実装範囲と世界の保存契約](docs/specs/world_runtime_implementation_spec.md) を参照してください。

実装を検証する場合は、起動とは別に `npm run verify` を実行してください。

`verify` は依存順のビルド、Node の単体・結合テスト、Chrome でのブラウザテストを実行します。ローカルのブラウザテストにはGoogle Chromeを使用します。CI用Chromiumと固定環境・再生成手順は [ビルドとCI](docs/BUILD_AND_CI.md) を参照してください。

```sh
npm run mcp:start
node packages/cardinal-mcp/dist/index.js --sse
node packages/cardinal-mcp/dist/index.js --call cardinal_compute_floor_scaling '{"floorStart":1,"floorEnd":100}'
node packages/cardinal-mcp/dist/index.js --call cardinal_audit_world_simulation '{"accountId":42,"cpuParties":4,"ticks":100}'
npm run bake:tier1
npm run audit:all
npm run audit:strict
npm run audit:balance
npm run audit:balance:all
npm run audit:world-runtime
```

MCP は stdio とローカルホストの SSE（既定ポート3100）に対応します。`PORT` でポートを変更できます。インポートだけではサーバーを起動しません。

`bake:tier1` は執筆済みの第1〜10層ストーリーを検閲し、`dist/floors/` とクライアントの静的マニフェストを書き出します。4大マスタの正本は `docs/specs/` だけです。`build` はコピーを `packages/cardinal-engine/src/generated/masters/` へ生成し、原本・計算値・参照表・コンパイル済みデータの不整合があれば停止します。HP・ATK・武器成長・地図売却は `CardinalFloorScaler` を使用します。

数式や正本を変更した場合は `npm run update:masters` で計算済みの値とTier 1・ソウル参照表を再生成し、`npm run check:masters` で検査します。監査・ベイクも開始前に整合性を検査します。[SPEC-01追補](docs/specs/spec01_master_data_authority_spec.md) に端数処理、固定ボスの倍率、旧データの移行方針を記載しています。

`audit:all` は100階層について、封印有無それぞれ1,000試行の実測レポートを `docs/verification/audit.json` に保存します。`audit:strict` は目標勝率が未達なら終了コード1を返します。通常の機能テストと難易度監査は別の判定です。

`audit:balance` は第1〜10層の同一ボスを2種類の戦闘乱数で計40,000戦検証し、`docs/verification/combat-balance-tier1.json` に結果と行動プロファイルを保存します。`audit:balance:all` は全100層・計400,000戦を検証し、`docs/verification/combat-balance-all.json` を保存します。全100層で目標勝率に合格済みです。BREAK復帰後20cの耐性と手番外パリィを実装しています。全100層を勝率の終了コード判定まで行う場合は `npm run audit:strict -- --all-floors` を実行します。

ブラウザの製品ビルドは Service Worker でアプリをキャッシュし、初回読み込み後は通信を切っても再開できます。セーブは IndexedDB に保存されます。クラウド同期は認証付きHTTPサーバー・永続送信待ち・競合選択・復元前バックアップまで実装しています。[サーバー起動手順](docs/SYNC_SERVER.md) を参照してください。

実装範囲、仕様の不一致、未完了項目は [実装状況](docs/IMPLEMENTATION_STATUS.md) を参照してください。

仕様不足・実装未完・検証や運用の検討事項は [残課題一覧](docs/REMAINING_TASKS.md) に、優先度・依存関係・完了条件とともに整理しています。GitHubへ接続する手順は [Git管理](docs/GIT_SETUP.md) を参照してください。

ソウル係数・効果・重複・保存互換性は [SPEC-02追補](docs/specs/spec02_soul_effects_spec.md) に従います。`npm run audit:souls` で全100層・魂装着1,000戦と戦闘途中再開100件を検証します。全装備・全戦術での難易度最適化は残課題VAL-01の対象です。

経験値・敵DEF/AGI・ロール成長は [SPEC-03追補](docs/specs/spec03_progression_and_enemy_stats_spec.md) に従います。`npm run audit:progression` は、全100層の勝利入力モデルでXP・熟練度・武器購入の数値到達性を検証します。全100層の実プレイ踏破は残課題VAL-02で扱います。

宝箱の解除・暗闇・30c持ち越し・ミミックは [SPEC-04追補](docs/specs/spec04_traps_and_chests_spec.md) に従います。`npm run audit:traps` で全100層の判定・ミミック戦と罠状態の再開を検証します。

剣技は7武器×12技の84種です。武器熟練による技の解放と、実戦で命中させて育つ技別熟練度を分離しています。主街の「剣技手帳」で条件・成長・効果を確認できます。[追加仕様](docs/specs/skill_expansion_and_mastery_spec.md) を参照してください。

現行の戦闘は84剣技と技別熟練度を使用します。`npm run audit:reachable-growth` で通常育成の構成を採取し、`npm run audit:reachable-combat` で育成度に応じた重みつき難易度を監査できます。[実育成難易度規則](docs/specs/reachable_combat_balance_spec.md) に入力、区分、重み、再現手順と保存互換性を記載しています。

戦闘中は「反撃支援を依頼」で仲間の攻撃・挑発を控えてもらい、回復と防御の支援を受けられます。手動剣技の硬直中はスイッチを選択できます。`npm run audit:natural-authority` は実際のクリア後セーブから追加修練と秘匿試練を監査します。[自然取得の契約](docs/specs/val02_natural_authority_reachability_spec.md) を参照してください。

端末保存は三世代バックアップ・破損時の原本退避・ファイル入出力・複数タブ競合の停止に対応します。[保存と復旧](docs/specs/val03_local_save_recovery_spec.md) を参照してください。

更新を準備した場合も、保存後にゲームのタブをすべて閉じるまで現在版を使い続けます。拡大・キーボード・オフラインの確認範囲は [画面と更新](docs/MOBILE_AND_OFFLINE.md) を参照してください。

独自のコード・文書・データ・素材は [権利留保](LICENSE.md) とし、利用許諾は後日決定します。第三者依存には各ライセンスが適用されます。`npm run package:preview` で原文を同梱したローカルUIアーカイブを生成できます。[配布範囲](docs/RELEASE_SCOPE.md) を参照してください。
