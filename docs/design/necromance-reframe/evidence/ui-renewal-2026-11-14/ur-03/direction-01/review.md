# UR-03 造形の比較・初回記録

2026-11-14 / 基準main f86d895。UR-03はIN_PROGRESS。新UIや新しい魔神化の完成ではない。

既存の人物/片手剣接触列/追加敵の5資料を画像として確認し、現行OpeningScenery/HeroSwordPlayback/CombatMaterials/BattlePlaybackとCharacterPresentation等の正規ソースを照合した。[13項目の素材採否](../../../../ui-renewal/asset-adoption.json)に再利用先・採用理由・不足を記録した。

## 今回の方向

[アート方向](../../../../ui-renewal/art-direction.md)を作成。石/鉄/骨色と限られた灯を基準にし、拠点/準備/探索/戦闘/帰還を比較する方向ボードを作った。背景は比較用のSVG、人物は既存CardinalCharacterPresentationからの実描画。旧生者3人を新編成へ戻していない。

[比較画像](direction-board-1440.png) / [小幅での資料表示](direction-board-320.png) / [画像込みHTML](direction-study.html)。これは配置/操作を決める前の造形資料で、ゲーム画面の完成見本ではない。

生成元はrender-direction-study.mjsとdirection-study.html。実行:

```sh
node docs/design/necromance-reframe/ui-renewal/render-direction-study.mjs --output dist/necromance-verification/ui-renewal-art-UNIQUE
```

materials.jsonに固定seedの描画レシピ・入力3ファイルのSHA-256・RGBA/PNGのSHA-256を記録した。造形専用の固定入力で通常保存を作っていない。デスクトップChromiumで1440/320幅の資料を描画し、全7画像の読込と320幅の横はみ出しなしを確認。画像を目視し、5場面・日本語の欠け・人物/敵の輪郭と足元を点検した。物理iPhone/ゲームUXの合格ではない。

ヘッドレス初回起動はサンドボックスのMachPort権限で失敗し、権限拡張で描画成功。ゲーム操作や外部公開は行っていない。撮影スクリプトはrun/capture.cjs、結果はcapture.json。

## 判明した不足と次の作業

1. 既存の顔/髪/剣の動きは使えるが、通常の魔族主人公と死霊の見分けは弱い。
2. 魔神化は現状の赤系色変換だけで完成にしない。同じ本人・装備・位置を引き継ぐ造形の対比が必要。
3. 物語上の人物をモンスターで代用する現行表示は、その人物の最終姿として採らない。対象別の差し替え優先度を決める。
4. 音はソースのみ確認、今回未聴取。通常/重い攻撃/連続自律のテンポは操作試作で比較する。

今回のボードを100点やリリース相当とは評価しない。品質未採点、実機/人手未実証を保持する。

共通の資料/出所検証は[UR-02実行ログ](../../ur-02/architecture-02/run/)、この場所のverification.jsonは同じ結果の保存コピー。3計画/出所検査と出所テスト15/15、参照検査が成功。本番の実行実装と数式のdigestを保持した。
