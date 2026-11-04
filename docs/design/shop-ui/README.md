# 朱墨の号令：武具店

[鍛冶](../forge-ui/README.md)に続き、武具店を同じ配色・文字・操作領域で組み直した。武器・盾・消耗品・売却を切り替え、選んだ対象と確定操作を対応させる。

## 選択と比較

武器と盾の絵には既存のCardinalVisualGeneratorと黒鉄のSVG描画を使い、階層・種・品物ID・希少度を渡す。盾もキャラが持つものと同じ造形を単体表示する。品物の武器攻撃力または盾防御力、重量、強化値、ソウル枠、武器の特性、価格を確認できる。

購入前の能力比較はインベントリを複製し、AuthorityEquipmentResolverへ候補を渡して求める。攻撃力・防御力・最大HP・重量は、ソウル・副装備・権能を含む実際の装備計算に従う。権能に合わない候補には理由を表示する。購入と装備変更は独立しており、購入だけで装備は変えない。

閲覧、品目変更、品物選択、売却確認・中止は保存や乱数を進めない。選択時は対象の比較欄へ移り、品目を変えたときは選択した見出しの操作へフォーカスを保つ。

## 取引と保存

品揃えと価格はGameRuntime.marketから取得する。購入時はその時点の見積り・選択ID・所持金・街の状態を確認し、既存のpurchase / purchaseShieldを呼ぶ。生成後の実物IDを受け取り、端末保存成功後に購入結果を表示する。武器の購入結果から、実物を選んだ状態で装備比較へ進める。盾は収納され、副装備変更を別に行う。

費用不足は具体的な不足額を示して確定操作を無効にする。取引中の入力は共通の処理で止め、同一クリック処理中の連続入力で二重決済しない。通常の連続した別操作で同じ品物を複数購入する既存仕様は維持する。

売却一覧は控え武器のみ。売値はCardinalEconomyRules.saleを使う。ソウル装着中とCol上限の場合は理由を表示する。確定前に対象・受取額・取り消せないことを表示し、「売却する」で既存のsellWeaponを呼ぶ。確認の中止は資産を変更しない。取引結果は今回の操作表示で、移動や再読み込みで消え、取引を再実行しない。保存後の結果へフォーカスと表示位置を戻す。

## 補給と加工

消耗品はそれぞれのCardinalEconomyRulesの単価、現在数、99個の上限を表示し、既存のpurchasePotionで1個ずつ購入する。帰還報告の補給操作は消耗品へ直接進む。

ソウルの刻印は補助欄へまとめ、実際の選択武器を明示する。レシピはGameRuntime.marketから取得し、読み込み済みの階層パックにも一致させる。既存のForge.imprintへ接続する。鍛冶・装備比較・ソウルラボ・手帳との行き来を残す。

探索中は帰還が必要なことを表示し、購入・売却・刻印操作を出さない。固定3ゾーンの6:80:14と44px以上の操作領域を維持する。320x568でも選択品の価格と確定操作を確認でき、比較や品揃えは中央だけをスクロールして読む。

## 検証

```sh
npm run build -w @necromance/ui-client
npm test -w @necromance/ui-client -- tests/shop.spec.ts tests/forge.spec.ts tests/game.spec.ts tests/preparation.spec.ts tests/return-report.spec.ts tests/battle-result.spec.ts tests/exploration.spec.ts tests/floor-map.spec.ts tests/town-hub.spec.ts tests/live-battle.spec.ts tests/battle-language.spec.ts tests/world.spec.ts tests/offline-update.spec.ts
```

実装コミット: `b149b6c`。ビルドと関連139件のテストが通過した。

ユーザーのブラウザーと保存データを使わず、隔離したChromeとCardinalで生成した品物を使う。武具店の10件では、見積りの非破壊性、実際に装備した能力との一致、価格・購入ID・乱数消費、連打防止、消耗品の種別・上限、不足表示、盾の副装備変更、権能制約、売却の確認・中止・ソウル制限、オフライン復帰、街以外の利用制限を検証する。

## 確認画像

- `shop-390.png` / `shop-320.png`：選択品の見た目・価格・装備比較と固定操作。
- `purchase.png`：保存済みの購入結果と実物の装備比較への導線。
- `shield.png`：盾と副装備にしたときの比較。
- `shortage.png` / `supplies-shortage.png`：所持金不足と消耗品上限。
- `supplies.png`：消耗品の補給。
- `restriction.png`：権能で装備できない品物の表示。
- `sale-confirm.png` / `sale.png`：売却確認と結果。
- `socketed-sale.png`：ソウル装着中の売却制限。

続く[ソウルラボの改修](../soul-lab-ui/README.md)で、憑依・抽出・融合・分解の対象と変化、保存後の結果を見やすくした。
