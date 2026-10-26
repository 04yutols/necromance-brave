# SPEC-07: 秘匿権能・装備許可・連撃の確定仕様

実戦・副装備・ソロ試練の契約は [IMPL-04追補](impl04_authority_trial_and_equipment_spec.md) を参照する。

適用日: 2026-10-26。AuthorityRules 1.0.0、静的ベイク2.6.0。

## 正本と適用範囲

生成設定JSONのauthorityRulesを正本とし、CardinalAuthorityRulesとCardinalUniqueSkillSynthesizerで係数・装備許可・銘・Gate用定義を合成する。生成表は通常ビルドで照合する。本件は全許可構成の正確な合成とGate条件を確定する。副装備の実物所持/描画/戦闘効果、秘奥義の実コマンド・完全ミラー試練の実戦接続はIMPL-04の範囲である。生成可能であることを取得済みと扱わない。

## 装備許可とGate

片手は直剣・細剣・刀・短剣、両手重武器は両手斧・大鎌・大槌。副装備なしを最優先してIAI、重武器主をTITAN、片手主+盾をAEGIS、片手主+片手副をDUALとする。片手主+重武器副は不可。TITANは盾/全7武器を許可し、原仕様の大鎌+両手斧の例を優先して「副武器は片手のみ」を修正する。IAIは全7主武器を許可する。

従来の224という例数を固定上限として使わない。7主武器×9副装備（全7武器/盾/EMPTY）×4優位能力=252照会、装備互換だけなら51組、優位条件込みではDUAL32・TITAN24・AEGIS4・IAI14の計74構成を許可する。VIT/STRなどの代表例表記は主/次点であり、Gateの最優位条件を緩和しない。

Gate1は75〜100層、Gate2はLv750以上・素の上位850/700、Gate3は主800・別2種400以上を共通条件とする。DUALは片手副600とAGI/DEX優位、TITANはSTR優位、AEGISはVIT優位かつFRONT_TANKが正の最上位戦績、IAIは主900とAGI/DEX優位を追加する。Gate4〜6の取得・戦績・試練境界は [SPEC-08](spec08_telemetry_and_trial_boundaries_spec.md) で確定済み。能力同値はSTR>AGI>DEX>VIT。未知装備、負/非有限/非安全整数の素能力、欠けた熟練度は拒否する。低い値は数値を補完せずGate不合格とする。

<!-- BEGIN CARDINAL AUTHORITY hits -->
| トポロジー | BaseHits | 下限 / 上限 |
| --- | --- | --- |
| TOPOLOGY_DUAL | 7 | 5 / 24 |
| TOPOLOGY_TITAN | 3 | 5 / 24 |
| TOPOLOGY_AEGIS | 4 | 5 / 24 |
| TOPOLOGY_IAI | 9 | 5 / 24 |
<!-- END CARDINAL AUTHORITY hits -->

## 秘奥義の正規化

HitCountはBaseHits+floor(AGI/120)+floor(DEX/250)、最後に5〜24へクランプする。AEGISの不足値は既存実装の4を正式採用する。TITAN5〜8やIAI18〜24は典型例であり、追加の固定上限ではない。

総倍率は `6+min(1.5,(STR+AGI+DEX)/2000)` を維持し、従来の小数2桁丸めを廃止する。整数 `totalDamageUnits=12000+min(3000,STR+AGI+DEX)` と分母2000を保持する。各段の重みを通常85/最終220とし、`hitFraction[h]=totalDamageUnits*weight[h] / (2000*(85*(N-1)+220))` とする。全段は共通分母を持ち、分子合計が総倍率と厳密一致する。従来式の `0.85+1.35/N` 倍への増減を除去する。floatは表示・外部互換値で、厳密検査は整数分子/分母を使う。消費SP75は維持する。

属性は所有するRank5魂の個数が最多の属性を継承し、同数はFIRE>ICE>BOLT>DARK、Rank5がなければNONEとする。段数・威力・属性は同じ入力から同じ定義を返す。UIDは規則版・装備・優位能力・結び付く戦績・属性・素能力スナップショットを含む。王道銘は原仕様の対応表を維持し、可変ヒット数は常に計算値である。

## 戦績パッシブ

最上位戦績は累計の実数で比較し、閾値による割り算はしない。同値はC0〜C9順。初回合成時の戦績種類をバインドし、その種類の累計だけで以後成長する。別戦績が追い越しても取得済み権能を自動で別種へ書き換えない。上限は成長分の上限でありBaseを含まない。

`bonusBps=baseBps+min(growthCapBps,floor(count/250)*50)`。全10系統にBase5%・成長上限20%（合計最大25%）を新規確定する。パリィ2500回で10%という既存例を保持する。効果コードの戦闘条件・加算バケットはIMPL-04で実行接続する。

<!-- BEGIN CARDINAL AUTHORITY passives -->
| 戦績 | 効果コード | Base bps | 成長上限bps | 最大合計bps |
| --- | --- | --- | --- | --- |
| CLUTCH_HP10 | LOW_HP_DAMAGE | 500 | 2000 | 2500 |
| PARRY_MASTER | POST_PARRY_DAMAGE | 500 | 2000 | 2500 |
| SWITCH_CHAIN | SWITCH_DAMAGE | 500 | 2000 | 2500 |
| BREAK_CRUSHER | BREAK_DAMAGE | 500 | 2000 | 2500 |
| SKILL_SEEKER | SKILL_DAMAGE | 500 | 2000 | 2500 |
| CRISIS_EDGE | TELEGRAPH_DAMAGE | 500 | 2000 | 2500 |
| FRONT_TANK | CAST_DAMAGE_REDUCTION | 500 | 2000 | 2500 |
| SOUL_RESONANCE | SOUL_DAMAGE | 500 | 2000 | 2500 |
| WEAK_HUNTER | DOUBLE_WEAK_DAMAGE | 500 | 2000 | 2500 |
| FLAWLESS_WIN | FLAWLESS_DAMAGE | 500 | 2000 | 2500 |
<!-- END CARDINAL AUTHORITY passives -->

## 装備係数と盾

<!-- BEGIN CARDINAL AUTHORITY equipment -->
| 定数 | 値 |
| --- | --- |
| dualSubAtkBps | 6500 |
| dualNormalSp | 22 |
| titanWeightBreakBpsPerWt | 200 |
| aegisShieldAtkBps | 10000 |
| aegisParryExtraCounts | 2 |
| aegisCounterHpBps | 500 |
| iaiBaseDelayBps | 5000 |
| iaiCritDamageBps | 22500 |
| iaiCastEvadeBps | 5000 |
| shieldWeaponDefBps | 6500 |
| shieldWeightWT | 8 |
| titanSubAtkBps | 6500 |
<!-- END CARDINAL AUTHORITY equipment -->

DUAL副ATK65%、通常SP22、最大魂6枠。TITAN重量ペナルティ1.15を1.0にし重量1WT当たりBreak+2%。AEGIS盾DEFを100%ATKへ加え受付+2c・最大HP5%カウンター。IAIは剣技基本待機50%・条件付き会心倍率2.25・硬直中回避50%。記載のない倍率を追加しない。

不足する盾DEFは `floor(CardinalFloorScaler.getWeaponAtk(F,rarity,plus)*0.65)` と新規確定する。同階層同レア強化武器の共通尺度を使用し、独自の階層近似を作らない。盾の現物生成・売買・装備UIはIMPL-04で扱う。既存取得品に新定義を黙って上書きせず、旧定義の保持と再生成の境界はSPEC-08/VAL-03で扱う。

## 検証

252照会の全許可/拒否と74優位構成、全10パッシブの境界・上限、5〜24段の分数合計、巨大な安全整数・同値能力・同値戦績・属性同数、全100層の盾尺度を検証する。通常戦闘への権能発動は本件の合格条件に混ぜず、IMPL-04で追跡する。
