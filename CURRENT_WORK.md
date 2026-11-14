# 最新の開発着手入口

更新日: 2026-11-14。現在の優先作業は **序盤の冒険一周のUX是正**。

## 最新のロードマップと進捗

1. **[現在のロードマップ: ゲームサイクル改善](docs/design/necromance-reframe/game-cycle-recovery-roadmap.md)**
2. **[現在の進捗の正本: GCタスクJSON](docs/design/necromance-reframe/game-cycle-recovery-tasks.json)**
3. [一巡全体の評価・19件の課題](docs/design/necromance-reframe/game-cycle-ux-review-2026-11-12.md)
4. [UI・戦闘・技術基盤の評価](docs/design/necromance-reframe/uiux-quality-review-2026-11-12.md)

着手するGCタスク、状態、依存、readFirst、entryPoints、changeScope、合格条件、最新の証跡はJSONを読む。次のコマンドが現在の着手先を表示する。ロードマップ本文やこの入口へ状態を重複記入しない。

```sh
git status --short --branch
git log -3 --oneline
git remote -v
node docs/design/necromance-reframe/validate-agent-plan.mjs
node docs/design/necromance-reframe/validate-game-cycle-plan.mjs
```

## 別チャットで再開するとき

- `AGENTS.md` と本書を読み、GCタスクJSONのIN_PROGRESSまたはVERIFYINGを引き継ぐ。なければ検査が表示する着手可能タスクから依存順に進める。
- 対象タスクのreadFirst、entryPoints、最新証跡を読む。計画を最初から作り直さない。
- 保存・獲得・世界時間・数式は正規Rules/Runtimeを使い、UI独自の回復・報酬を作らない。新実行版を暗黙に発行しない。
- 可視UIだけの進行と、隔離チェックポイントからの確認を別の証跡にする。新しい出力先を使い、実証後だけDONEにする。
- 実装、採用理由、検証、残件をGCタスクJSONと証跡へ記録し、関連変更をローカルmainへコミットする。
- 実機・初見人手・長時間・配布判定は未確認のまま残す。自動テストやGCのDONEをgameゲートの合格に代用しない。

## 既存計画との関係

[NB0〜NB7の全体ロードマップ](docs/design/quality-improvement-roadmap.md)と[NBタスクJSON](docs/design/necromance-reframe/agent-tasks.json)は、採用規則と既存工程の正本として保持する。GCタスクは2026-11-12に確認した退行・接続不足の是正を管理し、NBの完了履歴や規則を上書きしない。各番号の状態はそれぞれのJSONだけで管理する。

`ui-ux-revamp-roadmap.md` と `ui-ux-zero-base-redesign-tracker.md` は過去の刷新履歴。そこにある「完了」「実機検証完了」は現行の品質合格を意味しない。現在の着手先には本書から進む。

## iPhone・Safariの確認を引き継ぐとき

[GC-08の実機レビュー手順](docs/design/necromance-reframe/evidence/game-cycle-recovery-2026-11-14/gc-08/owner-review.md)に固定ビルド・ローカル配信の起動方法・記録先をまとめた。進捗と最新証跡は引き続きGC JSONを読む。過去の配信URLや自己申告だけから、初見・実機・長時間を合格にしない。
