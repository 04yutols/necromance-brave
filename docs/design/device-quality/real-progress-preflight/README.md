# Q5: 実進行と保存へ進む前のローカル確認

2026-11-03。実機30〜35で、現行版のオンライン・準備後のオフライン・非表示中断と後続1回の提出を受領した。固定戦闘ラボでの端末確認はここで一区切りにし、次の対象を実際の操作・保存・連戦へ切り替える。固定再生の追加20回や、同じ離脱手順の再試行は求めない。

後続で [実進行の計測入口](../progression-entry/README.md) を実装し、本人限定Siteの版11へ配信した。下記の「未用意」は、この予備確認時点の履歴。現在の次工程は新しい入口での実機1往復と再読み込み。

## 今回確認した範囲

現行のゲームソースは `b03a0b501518` から変更せず、既存の実画面の探索→戦闘→成果→帰還→支度→再出発の一巡と、保存設定・別タブの競合・破損原本の検出をローカルで検証した。Chrome4件・デスクトップWebKit4件が対象別の実行で成功。各ブラウザーで320×568・390×844の一巡と保存を確認する。[監査](REVIEW.json) に結果・テストソースとローカル成果物のハッシュを保存する。

`journey/` と `save/` はChrome、`webkit/` はデスクトップWebKit。各サイズの16場面の画像・進行状態、保存4場面の記録と補助画像、一巡の動画を保存する。報酬の街への移動、帰還表示から主街への読取だけの移動、カーディナルの価格に沿う薬の購入、再出発時の所持品保持、競合タブの上書き防止と破損原本の保持を確認した。

初回のWebKit320幅は、初期表示の素材取得が残る間にテスト用セーブを注入して再読込する設定で、素材のaccess-controlエラー2件を記録し失敗した。[初回記録](diagnostics/initial-webkit-320-error.md) と [設定の調整](diagnostics/SETUP.json) を保持する。初期画面と肖像素材の準備を待ってからセーブを置き換えるようテスト初期化を整え、一巡の2サイズを両ブラウザーで再確認した。エラーを除外せず、ゼロ件の判定を維持する。元のゲームコードは変更していない。

既存の画像・原本を上書きしないため、テストに証拠の出力先指定を追加し、ブラウザー別の専用設定を用意した。標準出力先は維持する。ローカルHTTP待受は最初に実行環境の制限で開始できず、許可されたローカル実行で検証した。一時設定のモジュール参照の修正も検証記録へ残す。

```sh
JOURNEY_EVIDENCE_DIR="$PWD/docs/design/device-quality/real-progress-preflight/journey/" SAVE_EVIDENCE_DIR="$PWD/docs/design/device-quality/real-progress-preflight/save/" npm test -w @necromance/ui-client -- --config playwright.real-progress.config.ts
REAL_PROGRESS_BROWSER=webkit JOURNEY_EVIDENCE_DIR="$PWD/docs/design/device-quality/real-progress-preflight/webkit/journey/" SAVE_EVIDENCE_DIR="$PWD/docs/design/device-quality/real-progress-preflight/webkit/save/" npm test -w @necromance/ui-client -- --config playwright.real-progress.config.ts
node scripts/review-real-progress-preflight.mjs
```

## 実機の次工程に残るもの

この一巡は資源と開始ノードを制御したテスト用セーブを使う。戦闘の再生は動きを抑える設定で、自然な初回登録からの20戦、実際の指の反応時間、長時間のメモリーや熱は測っていない。保存試験も、破損原本を保持して復旧画面を表示する範囲で、実機のバックアップ復元完遂やクラウド同期の確認ではない。

現在の本人限定Siteは固定再生専用で、実進行・保存用の計測入口は未用意。既存の固定再生JSONへ実戦の回数や保存の確認を補完しない。次の実装では実進行の入力・保存チェックポイントを計測できる入口を準備し、次の順に検証する。

1. 出発→探索→実際の戦闘→成果→帰還→支度→再出発の1往復。入力と操作復帰、実際の保存結果、再読込後の一致を記録する。
2. 通常戦・精鋭・階層主二形態と仲間の戦闘不能など、未測定の代表条件を分けて確認する。
3. ゲーム結果や能力値を変更して回数を作らず、実進行20戦の保存・二重精算・遅延の傾向を確認する。問題を修正後に60戦へ広げる。

素材準備3〜5秒台、中断回の89ms、未取得のSafariヒープ、電源・熱、実機のタッチは残件として保持する。Q5全体は継続中。今回、ゲームの配信や共有範囲は変更せず、今の固定再生ページでの追加JSONは不要。
