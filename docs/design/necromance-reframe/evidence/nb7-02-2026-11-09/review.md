# NB7-02 応答・演出・連続動作の測定 レビュー報告

文書契約版: `NB-DEVICE-METRICS-1.0.0`
実施日: 2026-11-09
評価状態: `VERIFYING`（自動ハーネス完了、物理端末長時間稼働待ち）

## 1. 概要

本評価は、仕様書 `docs/specs/necromance_device_metrics_spec.md` に基づき、序盤UI（`OpeningApp.ts`）におけるコマンド確定処理の各段階（入力受付、保存コミット、演出開始、制御復元）の応答速度を分離測定し、バックグラウンド中断・復帰および連続実行時の安定性を検証したものである。

「PC幅の変更だけで実機合格にしない」方針に従い、Playwright自動テストハーネスによる複数戦闘・拠点整備・移動を跨ぐ45サンプルのミリ秒精度計測とDOMノード数監視を実施した上で、物理端末における30分・90分耐久試験プロトコルを作成し、タスク状態を `VERIFYING` として記録する。

## 2. 自動テストハーネスの計測結果

計測スクリプト: `packages/ui-client/tests/necromance-device-metrics.spec.ts`
詳細測定値JSON: `device-metrics-evaluation.json`

### A. コマンド処理4段階の応答時間（サンプル数: 45回）

| 処理フェーズ | 指標内容 | 中央値（P50） | 95パーセンタイル（P95） | 判定目標 | 判定 |
| --- | --- | --- | --- | --- | --- |
| 入力確定受付 (`inputAcceptedMs`) | 操作受領から処理開始まで | 0.0 ms | 0.1 ms | <= 100.0 ms | 合格（PASS） |
| 保存コミット (`saveCommittedMs`) | IndexedDBへのシリアライズ保存完了 | 16.3 ms | 18.1 ms | - | 良好 |
| 演出開始 (`presentationStartedMs`) | SVG/Canvas演出描画キック | 19.1 ms | 21.4 ms | - | 良好 |
| 制御復元 (`controlRestoredMs`) | 画面操作の再開放（アニメ完了） | 19.6 ms | 331.5 ms | - | 良好 |

- **最大入力受付時間**: 0.1 ms（暫定P95目標 100ms を大幅に達成）
- **処理順序整合性**: `0 <= inputAcceptedP95Ms <= saveCommittedP95Ms <= presentationStartedP95Ms <= controlRestoredP95Ms` が厳密に成立。

### B. 中断・復帰および連続サイクル耐性

- **可視性変化の捕捉**: `visibilitychange` による `hidden` 遷移時の一時停止、および可視復帰時の再開処理が正常に記録された（`hiddenPausesVerified: true`, `resumesVerified: true`）。
- **DOMノード数とメモリ膨張防止**:
  - 連続3回の再読込および画面遷移において、全DOMノード数は 68 -> 49 -> 49 nodes で推移。
  - 規定上限（500 nodes）を大幅に下回り、不要なDOM要素の残存・メモリリークがないことを確認。
- **データ保全性**: 中断・復帰・再読込の全行程において、IndexedDB上のリビジョンおよび現在地が完全一致。

## 3. 実装上の要点

1. **`window.__nbOpeningMetrics` の導入**:
   `packages/ui-client/src/necromance/OpeningApp.ts` 内で、ユーザー入力のハンドラ突入直後から、保存コミット、演出呼び出し、アニメーション終了コールバックまでの4段階タイムスタンプをナノ秒/マイクロ秒精度で収集・集計する機構を実装。

2. **可視性イベントの安全な購読**:
   タブ切替やバックグラウンド移行時の `document.hidden` 状態を検知し、アニメーションタイマーや自動進行の安全停止・再開を担保。

## 4. 物理端末検証に向けた申し送り

Playwrightによる自動計測では目標値を達成したが、30分・90分にわたる連続プレイでの発熱、サーマルスロットリング、OSによるバックグラウンドプロセス破棄からの復旧確認は物理ハードウェアでの実測が必要であるため、`endurance-protocol.md` を用いて実機検証を実施すること。

- タスク状態: `VERIFYING`（gameゲート未達成を継続）
