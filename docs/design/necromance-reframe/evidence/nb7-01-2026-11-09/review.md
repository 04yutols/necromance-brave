# NB7-01 端末とアクセシビリティの評価 レビュー報告

文書契約版: `NB-DEVICE-ACCESSIBILITY-1.0.0`
実施日: 2026-11-09
評価状態: `VERIFYING`（自動ハーネス完了、物理端末確認待ち）

## 1. 概要

本評価は、仕様書 `docs/specs/necromance_device_accessibility_spec.md` に基づき、序盤UI（`necromance-opening.html`）および共通表示基盤（`display.css`, `opening.css`）を対象として、スマートフォン端末の物理的・環境的制約およびアクセシビリティ要件への適合性を検証したものである。

「PC幅の変更だけで実機合格にしない」原則に則り、Playwright自動テストハーネスによる寸法・セーフエリア・拡大・操作系・スクリーンリーダーツリーの網羅的測定を実施した上で、物理端末確認用のチェックリストを作成し、タスク状態を `VERIFYING` として記録する。

## 2. 自動テストハーネスの検証結果

検証スクリプト: `packages/ui-client/tests/necromance-device-accessibility.spec.ts`
詳細測定値JSON: `device-accessibility-evaluation.json`

| 検証項目 | 測定条件 / 対象 | 測定結果 | 判定 |
| --- | --- | --- | --- |
| セーフエリア適合 | iPhone 13/14（390×844）, iPhone SE（320×568）<br>上部47px、下部34px変数印加 | 上部パディング47px、下部パディング34px確保<br>横スクロールバー発生なし（横あふれゼロ） | 合格（PASS） |
| アドレスバー伸縮 | Android Chrome 想定リサイズ<br>390×645 -> 390×585 -> 390×645<br>430×932 -> 430×860 -> 430×932 | 高度変化時もレイアウト破綻なし<br>ゲーム進行・IndexedDB状態を完全保持 | 合格（PASS） |
| 200%ズーム | 390×844 ビューポートでの200%拡大相当 | ステージ幅390pxで横スクロール発生なし<br>最小操作要素 61.35px × 57.70px（44px基準充足） | 合格（PASS） |
| キーボードとフォーカス | Tab移動、`:focus-visible` スタイル、画面遷移後のフォーカス復元 | Tab順序正常、フォーカスリング視認可能<br>画面切替後も主見出し/操作部へフォーカス維持 | 合格（PASS） |
| スクリーンリーダーと非色情報 | ARIA属性（`aria-current`, `aria-label`）、状態ラベルテキスト | ナビゲーションおよび主見出しがツリーに露出<br>出撃中・待機中・離散中などの状態が文字で明示 | 合格（PASS） |
| 画面回転切替 | 縦向き 390×844 <-> 横向き 844×390 | 横向き時に幅480px上限で中央配置（219px縮退なし）<br>縦向き復帰時も元寸法390pxへ正常復元 | 合格（PASS） |

## 3. 実装上の要点と改修内容

1. **セーフエリア変数の二重適用構造**:
   `packages/ui-client/src/necromance/display.css` において、`padding-top: max(env(safe-area-inset-top, 0px), var(--nb-safe-top, 0px));` および `padding-bottom: max(env(safe-area-inset-bottom, 0px), var(--nb-safe-bottom, 0px));` を採用。標準デスクトップや未指定環境では0pxのベースラインを厳格に保ちつつ、実端末のネイティブセーフエリアおよびテスト変数の双方に正確に応答する設計とした。

2. **画面横回転時のアスペクト比縮退防止**:
   `packages/ui-client/src/necromance/opening.css` に `@media (orientation: landscape) and (max-height: 500px)` メディアクエリを追加し、横向き時に `#nb-opening` の幅が極端に狭まる現象を解消、最大幅480pxの中央配置とした。

## 4. 物理端末検証に向けた申し送り

Playwrightによるヘッドレス自動検証は全項目合格したが、以下の項目は物理ハードウェアでの手動確認を要するため、`physical-device-checklist.md` を用いて実地確認を実施すること。

- 物理端末でのタップ追従性と親指操作ゾーンの疲労度
- 実機Mobile Safariでのダイナミックアイランド干渉の実見
- 物理TalkBack/VoiceOverでの音声読み上げテンポと操作感
- 端末状態: `VERIFYING`（gameゲート未達成を継続）
