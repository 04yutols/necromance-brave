# NB1-06 魔界の生成・検閲・ベイク契約

制定日: 2026-11-05。制作パイプライン版 `authoringVersion: 1.0.0`。型/数理の基礎版、NB1-05の基礎制作API版、文書契約版、保存schema、未発行の実行rulesetVersionと区別する。[公開マニフェスト](necromance_authoring_manifest.json)がMCPの入出力schemaと操作/リソースの正本で、エンジンの`NecromanceAuthoring`をMCP・CLI・ファイル出力で共用する。

## 意味入力と正本

| 入力 | 意味・検査 |
| --- | --- |
| authoringVersion / id / seed | 対応する制作版、安定したパックID、uint32 seed。実日時を生成に使わない |
| location | 章ID・地域ID・深度を分離。[章/事実/因果カタログ](necromance_authoring_catalog.json)と採用済みNB0の章表へ一致させる |
| foundation | 正規の基礎生成入力。seed/depthの二重指定は意味入力と一致必須。主人公＋0〜3体、所持12体、由来・個体育成と連結補正を基礎Rulesで計算する |
| abilityIds | 正規NRA能力への参照。旧84技、NBD/NBE候補は実行定義として受理しない |
| externalFacts | 当該パックの前提となる既知の事実。獲得済みの証明ではない。後章の事実と、同パックの未達結果の前取りを拒否する |
| events | 4所有区分、所有者、前提事件/事実、結果の事実、固定因果と不可逆状態 |
| factions | 初期のB0回収・補給隊一組。明示した構成員、既知深度、物資の初期定義。主人公/勇者の魂・二重成長・魔神化を複製しない |
| terms / narrative | 型付きの語句、会話/噂/通知、発火する事件と前後段階、話者、事実参照、変数束縛 |

未知項目・版・ID、不正な整数、非JSON、循環、重複したID、容量超過を拒否する。上限は制作要求/成果物512KiB、深さ40、5万node。最大64事件・128文章・32語句・1勢力/6構成員を初期の著作単位として選んだ。通常保存の容量や勢力人口の規則ではない。基礎APIの64KiB制限は維持する。

章表は12章の不均等な1〜100帯と同地点のEXを保持する。B0を0層、EXを101層、章番号をScalerのfloorにしない。EXの`encounterComparison`はnullとし、敵のスケールを未割当にする。foundation内の深度100は本人/死霊と比較武器の基礎計算用であり、EX敵のHP/ATKを決めた値ではない。

B0はregionId NR_B0/depth nullの深度外コンテキストとし、敵スケールとfloor変数を持たせない。foundation.depthは入力で明示した本人の比較用深度だけを使い、B0=0へ変換しない。章帯に置く固定事件をB0へ移すことも拒否する。

locationは制作対象の場所であって、プレイヤーの章完了/到達実績ではない。所持個体の生成、勢力の物資初期値、事実の前提を入力しただけで、戦闘・獲得・配送・成長・実績を付与しない。

## コンパイルからベイクへ

1. 意味入力を厳格に読み、章/地域/深度、基礎個体、能力、事件と知識、変数と話者、共通の禁止語/絵文字を検査する。
2. 所持・参照集合・事件・勢力・語句をID順に正規化する。出撃順と文章の著作順は保持する。勢力構成員名はseedと安定IDを領域分離したSyllableNameGeneratorで生成する。
3. `NECROMANCE_AUTHORING_COMPILED`へ元の正規化入力、計算済み定義、出所、静的検閲の範囲、digestを保持する。
4. 検証は元入力から全体を正規再生成して比較する。digest文字列や`valid:true`だけを信用せず、改変後に自己ハッシュを付け直しても拒否する。
5. 変更のないコンパイル結果だけから`NECROMANCE_AUTHORING_PACKAGE`を返す。検証したcompiledDigestと再生成結果を記録し、利用用途を`AUTHORING_ONLY_NOT_SAVE`、rulesetVersionをnullとする。

同じ意味入力・正本・生成器から同じ成果物を返す。無関係な文章編集や配列順の変更で、同じIDの個体/構成員名を再抽選しない。文章編集はパックのdigestを変えるが、本人/死霊の能力・所持状態は変えない。バイト列のdigestは整合検査で、署名や実際の獲得/達成履歴の真正性ではない。

## 事件の因果と知識

PERSONAL_STORYとREPEATABLE_EXPLORATIONは本人、SHARED_OPTIONALはWORLD、FACTION_JOBは明示した勢力に属する。固定の主要事件は正規beatを参照し、章・主人公所有・前提・結果・不可逆状態を保持する。若い騎士の死、副団長の処刑、先代の解放、魔王との決着とEXの開示を、別勢力の成果や通常の死霊獲得へ差し替えない。

事件の前提は非循環で、後続の事実は先行事件か明示した外部前提からのみ参照できる。必須の固定事件を、先取り可能な共有任意対象や勢力の仕事/接触へ依存させない。事件の結果事実は適切な一つのproducerを持ち、公開開始時の事実や同じ事実を二重生産しない。

文章はBEFORE/AFTERを持ち、結果を知る文章を事件前へ置かない。`usesFacts`と`requiresFacts`、語句の開示条件、固定の保護語句を照合する。EXの正体/真意、裏切り/死亡を早い章の本文・語句へ混ぜない。知識検査の対象は構造化した事実と条件・保護語句であり、任意の自由文の意味全体を自動証明するものではない。新しい本文は原本との内容レビューを併用し、今回の作例はエージェントの照合結果を証跡に残す。

章/事件カタログは既に採用した因果の検査入口であり、全章の到達経路・会話・ボス・報酬を著作済みとは扱わない。魔神化の習得章、未添付の固定人物の声や来歴をここで追加しない。

## 16変数と表示用の射影

[束縛規約](necromance_authoring_bindings.json)に既存16変数すべての扱いを定義する。player_nameは正規生成名、floorは深度、tier_themeは地域の表示名へ束縛する。旧10階刻みのTier/巨塔テーマへ戻さない。

ally_dps/ally_tank/ally_healは、明示指定した死霊個体IDの名前参照としてだけ使える。役割や配列位置から自動的に個体を割り当てず、生者三人・同居魂で空欄を埋めない。未出撃/離散ならその文章全体を省く。残りの語句変数は型付きtermへの明示参照と知識条件を要求する。player_weapon、player_weapon_type、ally_dps_weapon、ally_tank_weaponは現基礎版に実物装備の束縛がないため使用を拒否する。16変数のうち無関係な変数の出現を必須にしない。

表示用の射影はベイク済みパックと、呼出元が用意した本人の既知事実・所有者付き結果・観測結果ID・出撃/離散集合から可視文章だけを返す。知らない結果は文章の出現/消失や件数にも反映せず、未開示のID/名前/件数や開発用定義を添えない。固有事件にCPU所有の結果を渡すことも拒否する。表示/既読で事件・知識・報酬を更新しない。

このviewは制作時のプレビュー入力であり、Runtimeの保存結果や知識の認証APIではない。ゲーム接続時は正規Runtimeの確定状態/観測から組み立て、ブラウザの自己申告を実績へ変換しない。旧四人用の束縛器や5アンカーを検閲のために呼び出さない。

## 技の表示名

[基礎18能力の表示マスタ](necromance_ability_presentation.json)を今回採用した。武器の動作、死霊の骨格/生態、死霊術、勇者の意志、共鳴、変容の由来へ沿わせた名前と説明を持ち、正規NRA ID/出所と一対一で検査する。

例は「踏込撃」「骨牙の追撃」「甲殻の庇護」「縛魂の楔」「誓いの護り」「残響の誓撃」「冥光断」「魂環守護」「残響指揮」。18能力の制作表示名の採用であり、旧84技全件の正式命名や実戦演出の完成ではない。カタログ閲覧で学習/装着/魔神化を解禁せず、説明を理由に正規Rulesにない追加手番・拘束消費・完全無敵等を発生させない。

## MCP・CLI・出所

| ツール | 処理 |
| --- | --- |
| cardinal_compile_necromance_authoring | authoringVersion＋intentからコンパイル |
| cardinal_validate_necromance_authoring | artifactを正規再生成と比較 |
| cardinal_bake_necromance_authoring | 検証後のcompiledから不変パッケージを返す |
| cardinal_project_necromance_narrative | package＋viewから可視の文章だけを返す |

`cardinal://necromance-authoring/v1/`のcontract/geography/ability-presentation/narrative-bindingsを参照する。NB1-05の基礎制作API 1.0.0は入力/出力を維持する別の対応範囲であり、新パイプラインはauthoringVersionで識別する。通常ゲーム用の予約操作cardinal_bake_necromance_packageは、Runtime後のNB3-03へ残す。旧10ツールと旧URIは互換経路のまま保持する。

```sh
npm run build -w @necromance/cardinal-engine
npm run build -w @necromance/core-runtime
npm run build -w @necromance/cardinal-mcp
npm run bake:necromance-authoring -- --input docs/specs/examples/necromance_authoring_ch01.json --output dist/necromance-authoring/ch01.json
npm run bake:necromance-authoring -- --input docs/specs/examples/necromance_authoring_ch01.json --output dist/necromance-authoring/ch01.json --check
npm run audit:necromance-authoring
```

MCPと汎用CLIの--callは同じディスパッチと純粋な実装を呼ぶ。出力schemaを公開定義から検証し、MCPにはstructuredContentと同じJSON本文、失敗には構造化診断を返す。ファイル出力CLIは明示したdist/necromance-authoringまたは一時ディレクトリだけへ原子的に新規作成する。同内容は再利用し、異なる内容の既存ファイル・公開先・通常保存を上書きしない。--checkは比較だけを行う。

sync-necromance-authoring.mjsで新正本/採用資料/保存原本/生成器/MCP・CLI接続/基礎版の出所を別領域へ同期する。元4大マスタとfoundationのdigestは保持し、生成先を直接編集しない。旧原本4資料のハッシュと、source/distの一致をビルド時に検査する。

## 採用理由と後続

旧FloorNarrativeBundle/ベイクへ新設定を入れると、生者三人・巨塔・旧技/ソウルの契約を復活させてしまうため、専用の型と共通パイプラインを採用した。計算と個体生成は基礎版を再利用し、物語・表示名・事件/勢力の定義を分けることで旧保存/公開版を保全する。

今回の作例は[第1章の制作入力](examples/necromance_authoring_ch01.json)で、正規ゲーム進行前の検証用データである。エンジン/MCPと静的検閲・ベイクの契約を実装した段階で、ヘッドレス実行後に制作するNB3の遊べる物語パックを先行公開していない。NB1-07/08は出所/互換の総合監査と検証入口、NB2以降は獲得・戦闘・保存・世界の実行と接続、NB3/NB6は正式な章の著作/到達を担当する。
