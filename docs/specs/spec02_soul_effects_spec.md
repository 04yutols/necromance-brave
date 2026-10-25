# SPEC-02: ソウル補正・効果・再計算の確定仕様

適用日: 2026-10-25。ソウル規則版 `1.0.0`、生成設定schemaVersion `1.1.0`。保存形式はversion 2を維持する。

本書で未定義だったソウル係数と効果の適用を確定する。保護対象の階層数式、敵の行動木、刻印・Affixの係数、経験値曲線は変更しない。

## 1. 正本と決定理由

- 汎用魂: `cardinal_procedural_generators_config.json` の `soulRules` が数値の正本。全14骨格のBaseBonus・FloorGrowthと効果キーを定義する。
- 第1〜10層の固定ボス魂: `tier1_floor1_to_10_master_data.json` の `bossUniqueSoul.effects` と `burstSpec` が数値の正本。既存のLv1/Lv5効果文の数値を維持する。汎用骨格のパッシブを重ねない。
- 計算: `CardinalSoulRules` の純粋関数を生成器、ランタイム、MCP、UIが共用する。表示文から効果を推測しない。
- 本書の3表は上記JSONから生成する参照表。`npm run update:masters` で再生成し、通常ビルドと `check:masters` で不整合を拒否する。

汎用係数は既存仕様から算出できなかったため、本件で新しく採用する設計値である。固定加算は階層成長に埋もれない小規模な線形成長、割合加算はRank 1・第100層で主に4〜10%とする。一般魂は主効果1枠、精鋭魂は主・副効果2枠で差を付け、骨格の既存テーマを維持する。特級魂は下記の固有定義を優先する。これらは全装備条件で同じ勝率にする係数ではない。

## 2. 数式・単位・グレード

```text
EffectAmount(F, Rank, effect) = floor((BaseBonus + F * FloorGrowth) * (1 + 0.25 * (Rank - 1)))
```

- Fは魂の入手階層（1〜100）で固定し、現在の探索階層へ追従しない。Rankは整数1〜5。
- BaseBonusとFloorGrowthは非負、小数点以下2桁まで。内部では100倍した整数と `(Rank + 3) / 4` を用い、最後に1回だけ切り捨てる。
- `STR/VIT/AGI/DEX`、`maxSp`、`turnSpRegen`、`parryBreakFlat` はポイントまたは体幹値。`Bps`で終わる効果はbasis pointsで、100 bps = 1%、10000 bps = 100%。確率への加算はパーセントポイント。
- `effectMultiplier` は旧形式との互換表示値である。効果計算はRankから行い、この値と二重乗算しない。
- COMMON_SOULは表の主効果だけ、ELITE_SOULは2効果。敵のELITEとSUB_BOSSによる効果量の追加倍率は付けない。
- 第11〜100層のBOSS_UNIQUE_SOULは骨格の2効果に `weaponAtkBps=800`（Rank 1で8%、Rank 5で16%、階層成長なし）を追加する。
- 第1〜10層の固定ボス魂は表の2効果だけ。全てgrowth=0で、Rank 2/3/4は1.25/1.50/1.75倍を切り捨て、Rank 5ではRank 1の2倍となり、既存Lv5表に一致する。

<!-- BEGIN CARDINAL SOUL coefficients -->
| 骨格 | 一般魂の効果: BaseBonus / FloorGrowth | 精鋭魂で追加する効果: BaseBonus / FloorGrowth |
| --- | --- | --- |
| SKEL_WOLF | AGI: 3 / 0.2 | postDelayReductionBps: 300 / 2 |
| SKEL_KOBOLD | STR: 3 / 0.15 | DEX: 2 / 0.1 |
| SKEL_SLIME | maxHpBps: 400 / 4 | ailmentResistBps: 400 / 4 |
| SKEL_SKELETON | critDamageBps: 500 / 5 | defIgnoreBps: 300 / 3 |
| SKEL_INSECT | ailmentChanceBps: 500 / 5 | DEX: 2 / 0.1 |
| SKEL_WYVERN | evadeBps: 200 / 2 | switchDamageBps: 500 / 5 |
| SKEL_GOLEM | VIT: 4 / 0.2 | defBps: 400 / 4 |
| SKEL_WRAITH | lifeStealBps: 100 / 1 | maxSp: 3 / 0.05 |
| SKEL_LIZARD | elementDamageBps: 500 / 5 | breakDamageBps: 500 / 5 |
| SKEL_PLANT | turnHpRegenBps: 50 / 0.5 | turnSpRegen: 1 / 0.02 |
| SKEL_ARMOR | parryBreakFlat: 5 / 0.1 | guardReductionBps: 300 / 3 |
| SKEL_ASSASSIN | critRateBps: 300 / 3 | bleedChanceBps: 500 / 5 |
| SKEL_DRAKE | allStatsBps: 200 / 2 | maxHpBps: 400 / 4 |
| SKEL_DEMON | skillDamageBps: 500 / 5 | skillSpReductionBps: 300 / 3 |
<!-- END CARDINAL SOUL coefficients -->

## 3. 固定ボス魂と解放技

<!-- BEGIN CARDINAL SOUL bosses -->
| 層 | Rank 1の構造化効果 | 解放技の構造化定義 |
| --- | --- | --- |
| 1 | weaponAtkBps: 1500 / parryBreakFlat: 20 | `{"spCost":40,"breakDamage":45,"damageMult":2.8}` |
| 2 | breakDamageBps: 2000 / maxHpBps: 1200 | `{"spCost":40,"breakDamage":40,"damageMult":3,"defIgnoreBps":2500}` |
| 3 | ailmentChanceBps: 1500 / afflictedDamageBps: 1500 | `{"spCost":40,"breakDamage":40,"damageMult":2.6,"ailment":"AIL_01_POISON","guaranteedAilment":true}` |
| 4 | defBps: 2000 / castReductionBps: 1500 | `{"spCost":40,"breakDamage":50,"damageMult":3.2}` |
| 5 | critRateBps: 1000 / postDelayReductionBps: 1200 | `{"spCost":40,"breakDamage":40,"damageMult":3.4,"guaranteedCrit":true}` |
| 6 | AGI: 15 / switchDamageBps: 1800 | `{"spCost":40,"breakDamage":40,"damageMult":2.9,"enemyWait":6}` |
| 7 | STR: 18 / fireOrStrikeDamageBps: 1600 | `{"spCost":40,"breakDamage":40,"damageMult":3.5,"ailment":"AIL_02_BURN","guaranteedAilment":true}` |
| 8 | lifeStealBps: 400 / maxSp: 15 | `{"spCost":40,"breakDamage":40,"damageMult":3.1,"lifeStealBps":400}` |
| 9 | allStatsBps: 800 / shatterDamageBps: 2500 | `{"spCost":40,"breakDamage":40,"damageMult":3.4,"ailment":"AIL_05_FREEZE","guaranteedAilment":true}` |
| 10 | weaponAtkBps: 2000 / tripleSwitchDamageBps: 2500 | `{"spCost":40,"breakDamage":65,"damageMult":4}` |
<!-- END CARDINAL SOUL bosses -->

- 固定ボスの同定は `grade=BOSS_UNIQUE_SOUL`、魂のfloor、対応する階層主のmonsterIdの組。選ばれた汎用骨格や表示名、ドロップ個体IDに依存させない。
- 全解放技はSlot 1限定、SP 40、基本行動15c・技後硬直20c。Rankはパッシブを伸ばし、解放倍率・体幹値・確定効果・敵待機加算は変えない。
- 汎用解放技は既存の `2.40 + 0.01F` 倍、体幹基礎値40。固定技で体幹値が明記されない場合も40とする。「体幹+45」等は通常の40に加算せず、その技の体幹基礎値45として扱う。
- 魂と解放技の元素は従来通り入手階層Tier（エリートは変異属性を優先）から得る。固定技の確定毒・火傷・凍結は元素とは別の固有オペコードである。
- 確定会心は命中時の会心判定を確定させる。確定状態異常は命中後に1スタックを与え、通常の確率・耐性判定を迂回する。ミスや敵パリィで無効化された攻撃には付かない。通常技は元素に対応する既存25%判定を使う。
- 第8層解放技の追加吸収率は、既存Rank 1パッシブと同じ4%と確定する。パッシブ分と加算し、Rankでは追加吸収率を増やさない。与ダメージは対象の残HPまでに制限する。
- 敵待機+6cは命中時に加算する。既存の形態変化割り込み・BREAK復帰処理の優先関係は維持する。
- 仲間AIも、回復・解毒・防御などの優先行動後、攻撃作戦・敵BREAK中・作戦別の温存SPを残して40以上ある場合に解放技を使う。

## 4. 常時補正（Bucket A）と発動効果

ソウル常時補正は装着武器の最大3枠を合計する。同じ効果キーは加算し、B/Cバケットの一時バフへ登録しない。主武器だけが有効で、保管武器のソケットから効果を得ない。

```text
EffectiveStat[k] = floor((BaseStat[k] + sum(SoulFlat[k])) * (1 + sum(allStatsBps)/10000))
TotalATK = floor(EffectiveSTR * 2.5) + floor(WeaponATK * (1 + sum(weaponAtkBps)/10000))
MaxHP = floor((250 + Level*35 + EffectiveVIT*18) * (1 + sum(maxHpBps)/10000))
DEF = floor(floor(EffectiveVIT * 1.8) * (1 + sum(defBps)/10000))
MaxSP = 100 + sum(maxSp)
```

この常時補正後に既存のB/Cバケット、環境・状況倍率、最終ダメージの切り捨てを適用する。`weaponAtkBps` は元のTotalATK式のSoulAtkPctに対応し、CharATKへの二重適用はしない。武器個体の保存ATKは変更しない。

| 効果キー | 発動と計算 |
| --- | --- |
| postDelayReductionBps | 技後硬直の倍率から短縮率を引く。基本行動待機には掛けない。Affix短縮との和は60%まで |
| critRateBps / evadeBps | 派生会心率・回避率へ加算。会心率60%、回避率35%の既存上限を使用。硬直中・麻痺中の回避無効は維持。既存の剣技変異による追加判定はその後に適用 |
| critDamageBps | 会心倍率1.50へ加算（500 bpsなら1.55）。非会心時は無効 |
| defIgnoreBps | 既存シグネチャーと解放技固有値へ加算し、防御無視合計80%まで |
| ailmentChanceBps / ailmentResistBps | `baseChance*(1+DEX*0.002) + SoulInflict - AccumulatedResistance - SoulResistance`。通常判定を5〜95%へ制限。確定付与は別経路 |
| bleedChanceBps | 直接命中ごとに1回、値を基本確率とした出血付与判定。上記DEX・付与補正と対象耐性を使用 |
| breakDamageBps / parryBreakFlat | 通常の体幹削りへ乗数加算 / パリィの基礎45（シグネチャー時80）へ固定加算。3段目確定BREAKは耐性規則を維持 |
| skillDamageBps / skillSpReductionBps | 剣技のみ威力を加算 / SP消費を `ceil(cost*(1-reduction))`。通常攻撃、ソウル、パリィ、支援、スイッチの消費は対象外。吹雪の消費増加は節約計算後 |
| switchDamageBps / tripleSwitchDamageBps | スイッチ突進すべて / 3段目突進だけの与ダメージを加算 |
| elementDamageBps | 元素を持つ直接攻撃の与ダメージを加算。継続ダメージは対象外 |
| fireOrStrikeDamageBps | 火元素または打撃の直接攻撃で1回だけ加算。両方成立しても2回加算しない |
| afflictedDamageBps | 命中前に毒または出血がある対象へ与ダメージ加算。両方あっても1回だけ |
| shatterDamageBps | 氷砕きの追撃部分0.50だけを増幅。2500 bpsなら総倍率 `1 + 0.50*1.25 = 1.625`。体幹追撃40は変えない |
| lifeStealBps | 直接命中時、実際に減らす対象HPから切り捨てて回復。過剰ダメージ、DoT、反射から吸わない。毒・呪詛・環境の回復減衰を適用。蘇生しない |
| turnHpRegenBps / turnSpRegen | 自分の手番開始時、毒処理の後、生存中だけ最大HP比回復 / 固定SP回復。HP回復には毒・呪詛の減衰を適用。敵味方の他の手番や時間経過で追加発動しない |
| guardReductionBps / castReductionBps | ガードの既存軽減45%へ加算して総軽減80%まで / 技後硬直中の被ダメージ倍率へ `(1-reduction)` を乗算 |

威力の条件付きソウル補正は、該当する割合の和を1つの乗数 `1+sum` とする。独立したソウルごとの乗算はしない。ATK/DEF/HP/基礎ステータス割合に新しい上限は設けない。確率・無効化・消費0を防ぐ補助効果の上限は次の通り。

<!-- BEGIN CARDINAL SOUL caps -->
| 効果 | 装備ソウル合計の上限（bps） |
| --- | --- |
| postDelayReductionBps | 6000 |
| defIgnoreBps | 8000 |
| evadeBps | 3500 |
| critRateBps | 6000 |
| ailmentChanceBps | 9500 |
| ailmentResistBps | 8000 |
| guardReductionBps | 8000 |
| castReductionBps | 8000 |
| skillSpReductionBps | 5000 |
| lifeStealBps | 3000 |
<!-- END CARDINAL SOUL caps -->

## 5. 個体・重複・装備操作

- `SoulItem.id` はドロップ個体識別子。`monsterId` は `ENEMY_Fxxx_slot` の定義識別子で、入手階層と生態系スロットを含む。異なるドロップ接尾辞・ランクでも同一monsterIdなら同じ武器に重複装着できない。
- 同じ骨格でもmonsterIdが異なれば併用可能。同じ個体IDは所有武器一覧の1武器にだけ装着でき、別武器へ移す前に無料抽出する。UIは装備中と保管中の両方を検査する。
- Slot 2/3はパッシブだけ。Slot 1が空なら属性・解放技をSlot 2から繰り上げない。武器固有の属性があればそれを使う。
- 抽出で魂を複製・消費しない。分解・刻印素材としての消費は、装着中の全所有武器を確認して拒否する。ボス魂の分解禁止は維持する。
- 限界突破は先にRank・効果定義・資源を検査してから支払い、Rankと互換倍率を更新する。効果は直後に再計算する。融合コストと素材・装着保護は [SPEC-05](spec05_facilities_and_growth_economy_spec.md) で確定済み。
- 装着・抽出・装備交換・強化・限界突破・成長後は `refreshEquipment` または `SoulEquipmentResolver.apply` で再計算する。仲間の街バッチも同じ関数を使う。低レベルAPIの呼出元は所有武器一覧と再計算の責務を持つ。

## 6. 再計算・保存互換性

- `CombatActor.baseStats` は装備適用前の素の値、`stats` は現在装備込みの値。ポイント割り振り・レベル成長・戦績合成の優位判定は素の値を使う。補正済みstatsへ再加算しない。
- 装備変更時のHP/SPは新しい最大値でクランプし、上限が増えても回復・蘇生しない。帰還時の全回復とレベル成長による既存のHP増分回復はそれぞれの処理で行う。
- 新しい戦闘スナップショットはbaseStats、解決済みsoulEffects、soulBurst、規則版を保存する。戦闘再開時はこれをそのまま使い、乱数状態・残カウント・実効値を再生成しない。
- 旧魂はskeletonがなければ既存のpassive識別子から14骨格を一意に復元する。固定ボスはmonsterIdで同定し、旧 `effectMultiplier` や保存された汎用burstの値を再乗算しない。所持品ID・個数・ランク・財布は変えない。
- 旧version 2の非戦闘セーブは魂の装着があれば読込時に再計算。旧戦闘セーブはその戦闘を旧値で完走し、次の装備操作・新規戦闘・帰還で新規則へ移る。魂のない旧個体を読込だけで再抽選しない。
- 未対応の明示規則版、未知の骨格・効果キー、不正Rank、ソケットの参照欠落・同一monsterIdの重複は黙って補完せず拒否する。一般の破損復旧・多重起動はVAL-03の対象。
- MCPは古い魂の規則版、骨格・グレード・所有敵の不一致、古い解放技を現行版としてベイクしない。ベイク済みTier 1は再生成する。原本ダイジェストは4マスタ、Scalerソース、SoulRulesソースから作る。SPEC-03以降はProgressionRulesソースも含める。

## 7. 検証と適用範囲

`npm run verify` で全100層×14骨格×5ランクの係数、固定ボス10種、効果の発動、保存・再開、実ブラウザでの装着・抽出・昇格を検証する。`npm run audit:souls` は全100層・14骨格・3枠・Rank 1〜5の1,000戦と100件の戦闘途中再開を検証し、結果を `docs/verification/spec02-soul-audit.json` に保存する。

既存の勝率目標15〜30% / 75〜90%は `BASELINE_NO_SOULS` の基準パーティ条件を維持して監査する。装着魂と育成による勝率の上昇を同じ目標帯へ無理に戻さない。魂を含む全生成シード・全装備・戦術別の難易度最適化はVAL-01、刻印・Affix等の残接続はIMPL-01で引き続き管理する。
