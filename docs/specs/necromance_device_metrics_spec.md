# 応答性能・演出・連続動作測定仕様書

文書契約版: `NB-DEVICE-METRICS-1.0.0`
関連タスク: `NB7-02`

## 1. 目的と測定哲学

本仕様は、コマンド実行時の体感応答速度、演出再生時間、長時間連続稼働における耐久性を客観的数値として計測・評価するための契約を定める。
主観的な「重い/軽い」の印象に依存せず、ブラウザー内部のミリ秒単位の分離計測値（`window.__nbOpeningMetrics`）を記録する。

## 2. コマンド処理の4段階分離計測

すべてのユーザーコマンド（`commit`）について、以下の4つのタイムスタンプを `performance.now()` で分離計測する:

1. `inputAcceptedMs`: ユーザー操作を受け付け、UIルート要素を不活性化（`aria-disabled="true"`, `busy=true`）するまでの遅延。
   - 目標: P95 <= 100ms（素材準備後の受付表示目標）
2. `saveCommittedMs`: IndexedDBへの永続化トランザクション（`store.dispatch`）が完了するまでの時間。
3. `presentationStartedMs`: 新規状態のDOM描画（`render`）が完了し、画面上に最新情報が表示されるまでの時間。
4. `controlRestoredMs`: アニメーション再生（フィニッシュ演出等）を含め、操作権がユーザーへ完全に返還されるまでの時間。

これらの値は常に `0 <= inputAcceptedMs <= saveCommittedMs <= presentationStartedMs <= controlRestoredMs` の順序を保つこと。

## 3. 中断と復帰（Interruption & Recovery）契約

- ページがバックグラウンドに回った際（`visibilitychange` イベント、`document.hidden === true`）:
  - 世界時計の進行（`store.setWorldHidden(true)`）および剣速アニメーションの描画ループ（`playback.stopSword()`）を直ちに停止すること。
  - 中断回数 `hiddenPauses` を1加算すること。
- ページがフォアグラウンドに復帰した際（`document.hidden === false`）:
  - 自動進行タイマーの安全な再スケジュールを実施し、復帰回数 `resumes` を1加算すること。
  - バックグラウンド中の未確定ターンや重複コマンドの発行を防止すること。
  - 連続3回以上の中断・復帰・再読込（IndexedDBからの復元）を経ても、DOMノード数や保存リビジョンが異常増殖せず有界に保たれること。

## 4. 長時間連続動作プロトコル（30分/90分耐久試験）

自動Playwrightによる32回以上の操作シーケンス（探索、戦闘、獲得、育成、装備換装、連帯配分、帰還）に加えて、物理端末での30分および90分の連続動作試験を実施する:

### 4.1 測定項目
1. 発熱（Thermal Throttling）: フレームレート低下やコマ落ちの有無。
2. メモリー推移（JS Heap / DOM Nodes）: ガベージコレクション後のベースライン増加率（リークの有無）。
3. 電池消費（Battery Drain）: 30分あたりのバッテリー減少率（%）。
4. 誤操作率（Mis-tap Rate）: 連続操作時の意図しないダブルタップや位置ズレ。

### 4.2 記録方法
- 実機検証結果は `endurance-protocol.md` の記録票に機種名、OSバージョン、計測環境、標本数とともに記録する。
- 端末未接続または人手未実施の項目は推測で合格とせず、空欄または未実施として正直に記載する。
