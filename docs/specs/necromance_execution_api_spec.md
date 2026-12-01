> NB3-03追加: 独立実行APIは[正規物語契約](necromance_story_runtime_spec.md)のcompile/validate/bake/project/auditを追加し、計11 tools/5 resourcesとなる。最新はNB-NARRATIVE-1.0.0。旧制作APIの予約操作は変更せず、全章/世界/UIは未対応とする。

# NB2 実行・監査API

2026-11-05。API 1.0.0。正本はpackages/cardinal-mcp/src/execution/api.tsのEXECUTION_TOOLS。宣言・厳格入力・CLI/stdio/SSE・resourceが同じ実装を呼ぶ。旧NB1の制作APIと固定authoring 1.0.0のsource digestを保つため、独立した実行入口を追加した。

入口は`node packages/cardinal-mcp/dist/execution/index.js`（stdio）、`--sse 0`（localhostの空きport）、`--list-tools`、`--list-resources`、`--resource URI`、`--call NAME JSON`。旧index.jsは旧契約/静的制作に限定した以前の能力宣言を保持する。新Runtimeを旧四人模擬戦へ転送しない。

既存4ツールは対応範囲の取得、保存チェックポイントの正規再生、同じ自律関数による純粋な予測、NB2 RuntimeのSMOKE/FULL監査。全入力はapiVersion 1.0.0と宣言された全必須項目だけを受理する。NB2監査はNB-AUDIT-1.0.0を明示し、SMOKEは10試行、FULLは1,000試行と別枠の戦術比較を行う。SMOKEを完了ゲートへ使わない。予測/再生は保存やPRNGを変更しない。制作パック、旧保存、未知版、不正IDや改変された状態を推測受理しない。

構造化出力とtext JSONを一致させ、エラーはcode/severity/path/ruleId/relatedIds/message/repairHintで返す。CLIは非ゼロ、MCPはisError。対応範囲と監査契約はcardinal://necromance-execution/v1/capabilitiesおよびaudit-contractで公開する。世界/正式物語/UI/実機/クラウドは未対応。

FULLは同一条件の再実行と比較を含み、既定の60秒を超える場合がある。SDK呼出しはRequestOptionsのtimeoutを300000ms以上に明示する。応答は要約/各試行指標/traceDigestであり、完全操作列は専用監査スクリプトの新規artifactに保存する。公開した結果の編集で正規能力宣言や監査基準を変更できないよう、返却時にコピーする。

## NB3-02の追加

apiVersion 1.0.0へ二つの独立したツールと一リソースを追加した。既存4操作の入力/出力とNB2監査版を保持する。capabilitiesのrulesetVersionはNB2監査の既定、latestRulesetVersionは最新のNB-OPENING-1.0.0、publishedは旧4版と新序盤版の対応範囲を返す。openingRouteResultsKnowledgeと、まだ未対応のopeningNarrativePackage/正式storyReachabilityを分ける。

| 操作 | 必須入力 | 出力 |
| --- | --- | --- |
| cardinal_get_necromance_opening_progress | apiVersion、checkpoint | 正規再生した現在地・選べる経路/行動と本人の既知結果。未開示の文章/人物/件数や通常保存への書込みを返さない |
| cardinal_audit_necromance_opening | apiVersion、rulesetVersion=NB-OPENING-1.0.0、mode | SMOKEは6ルート、FULLは6条件×8seedの48ルート。通常新規開始から正規操作だけで実行。各ルート2回と途中保存/記録再生を照合 |

`cardinal://necromance-execution/v1/opening-contract`は開発者向けの序盤規則全体であり、プレイヤー向けの知識射影ではない。通常表示にはcheckpointからのprogressと、NB3-03で用意する正式パックの射影を使う。初接触前の行動名は「周囲を見渡す」とし、首領の名前や内部の将来事件IDを事前に表示しない。

完全な通常操作列は`node scripts/audit-necromance-opening.mjs --output dist/necromance-verification/opening-UNIQUE`またはopening検証profileのopening-progress/opening-artifacts/paths.json.gzへ保存する。本文の正式検閲/ベイク、世界時間/CPU、自然進行/実機、全章の到達をこの成功から推測しない。

## NB5-02の追加

capabilitiesの最新実行版は `NB-WORLD-1.0.0` となり、`openingWorldRuntime` で序盤の対応を公開する。NB2戦闘監査の既定版は `NB-AUDIT-1.0.0` を維持する。`cardinal_get_necromance_opening_progress` は世界対応保存を正規再生した場合だけ `world` を追加し、現在tick・端数、停止理由、B0で見える在庫、観測済みの報告、本人の任意回収結果を返す。保存への書込みは発生しない。[序盤の共有世界時計契約](necromance_opening_world_spec.md)

## NB5-03の補給隊との接触

capabilities の最新実行版を `NB-SUPPLY-CONTACT-1.0.0` とし、`openingSupplyContact` を公開する。既存の序盤progressは対応する保存でだけ `world.contact` を追加し、直接の接触可否、観測した報告、拠点にいる場合の取引、本人の携行薬と手当て可否を返す。旧保存の射影とNB2監査の既定版を保つ。 [序盤共有世界の契約](necromance_opening_world_spec.md)

## NB6-01の局地遠征

`cardinal_generate_necromance_region` は生成器版・深度2〜99・seedを受け取る。`cardinal_get_necromance_regional_progress` は `NB-REGIONAL-AUDIT-1.0.0` の設定済み監査保存を再生して現在地と選べる行き先を返す。二つとも書込みなし。最新通常実行版は従来の補給隊版。 [地域生成と局地遠征](necromance_regional_spec.md)
## NB6-02の都市から山稜への連絡路

`cardinal_get_necromance_campaign_progress` は版付きチェックポイントを再生して現在地と選択肢を返す。`NB-CAMPAIGN-ENTRY-1.2.0` で深度20までの射影を追加し、救援戦の地点、山稜事件を観測済みか、安全点からの出発に回復や再構成が必要かを返す。旧版の射影と通常開始版を保持する。対応範囲は `campaignCityAndRidge` で公開する。 [長編の物語と通行](necromance_campaign_spec.md)

`NB-CAMPAIGN-ENTRY-1.3.0` は同じキャンペーンprogressに第4章の現在地、封鎖の巡回路に必要な補給費、魂の伝承の観測状態を追加する。物語射影は本人が観測した本文だけを返す。対応範囲は `campaignFort` で公開する。

`NB-CAMPAIGN-ENTRY-1.4.0` は神殿の現在地、対峙・持ち替えの可否、騎士の目撃・戦闘の決着・武具の調査の状態をキャンペーンprogressで射影する。対応範囲は `campaignTemple` で公開する。

`NB-SUPPLY-CONTACT-1.5.0` は実行レジストリの `OPENING_CANAL_RESCUE_TUNING` に対応する。通常の「水路の救援」の区画進入から戦闘を開始し、能力や予兆の係数はコマンド入力に含めない。旧実行版の保存は元のRules digestと戦闘条件で再生する。

`NB-SUPPLY-CONTACT-1.6.0` は実行レジストリの `OPENING_BARRACKS_HUNT` に対応する。既存の `OPENING_ACCEPT_REQUEST` と `OPENING_BOARD_STEP` を使い、受注と達成のイベントは依頼IDで区別する。保存schemaは1.4.0のまま。1.5.0の保存は拠点で `UPGRADE_EXECUTION` による切り替えを受け付け、保存ストアが切替前の原本を保管する。

`NB-SUPPLY-CONTACT-1.7.0` は実行レジストリの `OPENING_DISTRICT_DISCOVERY` に対応する。区画の入場履歴で開示を保持し、`OPENING_BOARD_STEP` の検証内で `OPENING_BOARD_SUPPLY_FOUND` または `OPENING_BOARD_TREATED` を記録する。携行薬の残数は購入数と探索で拾った数から使用数を引いて算出する。探索で拾った薬は補給隊の売り在庫を消費しない。1.5.0と1.6.0の保存は拠点で切り替えられる。

`NB-SUPPLY-CONTACT-1.8.0` は実行レジストリの `OPENING_OLD_SLUICE_AREA` に対応する。`OPENING_ENTER_AREA` で旧水門跡の入口盤面へ入り、`OPENING_BOARD_STEP` で発見済み区画の保持、研究残滓・携行薬の回収、Lv.2怨霊・エリアボスとの正規CTB戦闘、突破記録（`OPENING_AREA_CLEARED`）と帰還を確定する。携行薬に対応しない旧実行版（`NB-OPENING-1.0.0`、`NB-NARRATIVE-1.0.0`、`NB-WORLD-1.0.0`）では開通せず、補給接触対応版への移行後に利用できる。1.5.0〜1.7.0の保存は拠点で切り替えられる。

`NB-SUPPLY-CONTACT-1.9.0` は `OPENING_AREA_BOARD_V2` を公開する。出撃イベントに記録した盤面版で旧水門跡の探索途中を再生し、拠点からの新しい出撃で拡張盤面を使う。`cardinal_validate_necromance_area_board` は `apiVersion: "1.0.0"`、`board`、`profile` を受け取り、有効性・課題・区画数・経路指標を返す。`STANDARD_AREA` は新規制作基準、`LEGACY_COMPAT` は旧盤面の互換検証に用いる。帰還で持ち帰れる手掛かり集合が64件を超えた場合は `CLUE_STATE_SPACE_TRUNCATED` を返し、`valid` は `false` になる。定義と基準は `cardinal://necromance-execution/v1/area-board-contract` で参照できる。

`NB-SUPPLY-CONTACT-1.10.0` と、`NB-CAMPAIGN-ENTRY-1.14.0`、`NB-EQUIPMENT-1.3.0`、`NB-WORLD-FACTIONS-1.3.0` は `OPENING_OLD_TOWN_GUARDHOUSE_AREA` を公開する。旧水門跡の突破と拠点帰還を経て、`OPENING_ENTER_AREA` の `OLD_TOWN_GUARDHOUSE` と `OPENING_BOARD_STEP` で第3エリアへ入場・進行する。道中戦・最奥戦・帰還は既存の盤面とCTBのコマンドを使う。旧版の探索途中は同じ実行版で継続し、対応する新しい版への移行は拠点で行う。

最新の序盤実行版 `NB-SUPPLY-CONTACT-1.11.0` と、`NB-CAMPAIGN-ENTRY-1.15.0`、`NB-EQUIPMENT-1.4.0`、`NB-WORLD-FACTIONS-1.4.0` は `OPENING_BELL_TOWER_RUINS_AREA` を公開する。第3エリアを突破・帰還した後、`OPENING_ENTER_AREA` の `BELL_TOWER_RUINS` と `OPENING_BOARD_STEP` で第4エリアへ入場・進行する。戦闘勝利に伴う鍵と銘板の取得は `OPENING_BOARD_KEY_FOUND` と `OPENING_BOARD_CLUE_FOUND`、中ボス撃破は `OPENING_AREA_CLEARED` で記録する。

`NB-CAMPAIGN-ENTRY-1.5.0` は、深度50までの現在地・通行選択と、盆地の取引記録・事件を観測した状態を返す。対応範囲は `campaignBasin` で公開する。地域生成器で得た候補と、プレイヤーが実際に観測した固定事件は別に扱う。

`NB-CAMPAIGN-ENTRY-1.6.0` は、深度60までの現在地・通行選択、盗賊団との再会と関門を越えた後の観測状態を返す。巡回路のランクと補給費は、該当する地点で戦闘を選べる段階に射影する。対応範囲は `campaignGateway` で公開する。

`NB-CAMPAIGN-ENTRY-1.7.0` は、深度72までの通行、痕跡の観測、先代団長を止めた状態、本人による魂の解放を射影する。対応範囲は `campaignForest` で公開する。

`NB-CAMPAIGN-ENTRY-1.8.0` は、深度82までの現在地・通行選択、親友との決意、城門の防備と突破の状態を射影する。対応範囲は `campaignCastleGate` で公開する。

`NB-CAMPAIGN-ENTRY-1.9.0` は、深度99までの現在地・通行選択、研究記録の観測、防備の突破、玉座前の準備を射影する。対応範囲は `campaignThroneApproach` で公開する。

`NB-CAMPAIGN-ENTRY-1.10.0` は、深度100の魔王との対峙、勝利、決着、静けさ、魂の回収への抵抗、EXの開示を射影する。対応範囲は `campaignFinale` で公開する。開示された本文は `cardinal_project_necromance_story` で取得できる。地域生成APIの対象は深度2〜99のまま。

`NB-CAMPAIGN-ENTRY-1.11.0` は、深度28の軍団長との対決、非殺傷の勝利、本人の観測、通過済み旧セーブの通行継承を射影する。対応範囲は `campaignCommanderDuel` で公開する。
