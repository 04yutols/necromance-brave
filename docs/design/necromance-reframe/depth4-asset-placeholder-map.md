# 深度4「残り火の巡礼」素材プレースホルダ対応表（dots 164対象待ち）

本ファイルは、深度4骨格量産時点で dots 素材（164対象）が未着のため既存素材流用・プレースホルダとしている箇所と、素材受領後の差し替え口を一覧化する。

## 合計内訳（164対象）

| カテゴリ | 対象数 | 現行の仮表現 | 差し替え口（コード / CLI） |
| --- | ---: | --- | --- |
| 地域素材（4地域×24＋深度ボス1） | 97 | 通常種・既存背景・汎用アイコン流用 | `node scripts/create-necromance-region.mjs assets --id <slug> --from <manifest.json> --write` → `packages/ui-client/src/necromance/art/registeredRegionArt/NR_*.json` |
| 装備アイコン（10種×3レア度、護符分離込み） | 30 | 深度3/1アイコン流用（`placeholder: true`） | `packages/ui-client/src/necromance/art/depth4EquipmentIconData.ts`（護符3点は深度1〜3の `leg:RARE/EPIC/FLOOR_UNIQUE` とも共通差し替え） |
| 地図まわり（深度3・4 各11対象） | 22 | `adoptedBasinArt`（深度2地図素材）流用 | `packages/cardinal-engine/src/execution/depths/depth-{3,4}/depth.json`、`packages/ui-client/src/necromance/MapArtCatalog.ts`、`packages/ui-client/src/necromance/art/adoptedMapArtData.ts`（または `create-necromance-depth.mjs assets`） |
| 3次職立ち絵（6職×通常/魔神化） | 12 | 2次/1次職立ち絵の黒シルエット表示 | `packages/ui-client/src/necromance/art/jobPilot/<job>-{normal,form}.webp`、`packages/ui-client/src/necromance/JobProgressionView.ts`、`packages/ui-client/src/necromance/cycle-presentation.css` |
| 魔神化演出（カットイン背景・残り火の炎・灰の羽） | 3 | 未組み込み（キー予約のみ） | `packages/ui-client/src/necromance/art/depth4PlaceholderCatalog.ts` (`DEPTH4_DEMON_VFX_PLACEHOLDER_KEYS`) → 演出実装時に接続 |

## 1. 地域素材 97対象（4地域×24＋深度ボス1）

各地域は `registeredRegionArt` に登録されると自動でプレースホルダより優先される。

| 地域ID / スラッグ | 対象（各24＋R4深度ボス1） | 素材キープレフィックス / 現行フォールバック |
| --- | --- | --- |
| `NR_ASH_PILGRIM_ROAD` (`ash-pilgrim-road`) | ボス7（07専用種 `NRS_ASH_PILGRIM_ROAD_LORD`）、戦闘背景7、小景7、紋章1、スキル2（`NRA_ASH_CLEAR_WEDGE`, `NRA_PILGRIM_ORDER`） | `depth4:boss:ENC_ASH_PILGRIM_ROAD_AREA_07_BOSS` → `NRS_ARMOR` / 背景 → `COLLAPSED_ROAD` / スキル → `bind`,`order` |
| `NR_EMBER_HAMLET` (`ember-hamlet`) | ボス7（07専用種 `NRS_EMBER_HAMLET_LORD`）、戦闘背景7、小景7、紋章1、スキル2（`NRA_SHARED_FIRE_WEDGE`, `NRA_HAMLET_ORDER`） | `depth4:boss:ENC_EMBER_HAMLET_AREA_07_BOSS` → `NRS_WISP` / 背景 → `OLD_TOWN_GUARDHOUSE` / スキル → `bind`,`order` |
| `NR_REVERSE_STYX` (`reverse-styx`) | ボス7（07専用種 `NRS_REVERSE_STYX_LORD`）、戦闘背景7、小景7、紋章1、スキル2（`NRA_CURRENT_CUT_WEDGE`, `NRA_FERRY_ORDER`） | `depth4:boss:ENC_REVERSE_STYX_AREA_07_BOSS` → `NRS_SKELETON` / 背景 → `OLD_SLUICE` / スキル → `bind`,`order` |
| `NR_NAMELESS_GRAVE_HILL` (`nameless-grave-hill`) | ボス7（07専用種 `NRS_NAMELESS_GRAVE_HILL_LORD`）＋深度ボス1（`ENC_NG_DEPTH_4_ASH_PILGRIM` / `NRS_ASH_PILGRIM`）、戦闘背景7、小景7、紋章1、スキル2（`NRA_ENGRAVE_WEDGE`, `NRA_GRAVEKEEPER_ORDER`） | `depth4:boss:ENC_NAMELESS_GRAVE_HILL_AREA_07_BOSS` → `NRS_ARMOR`、`depth4:boss:ENC_NG_DEPTH_4_ASH_PILGRIM` → `NRS_SHELL` / 背景 → `INNER_OSSUARY` / スキル → `bind`,`order` |

## 2. 装備アイコン 30対象（護符分離込み）

差し替え先：`packages/ui-client/src/necromance/art/depth4EquipmentIconData.ts`

- 武器6種×3レア度（18対象）: `depth4:equip:{sword,staff,bow,axe,spear,dagger}:{RARE,EPIC,FLOOR_UNIQUE}`
- 防具3種×3レア度（9対象）: `depth4:equip:{head,body,arm}:{RARE,EPIC,FLOOR_UNIQUE}`
- 護符1種×3レア度（3対象）: `depth4:equip:talisman:{RARE,EPIC,FLOOR_UNIQUE}`（コードキーは `leg:{RARE,EPIC,FLOOR_UNIQUE}`。深度1〜3の遡及護符アイコン差し替えにも共通使用予定。`TALISMAN_RETROACTIVE_ICON_KEYS` に一覧）

## 3. 地図まわり 22対象（深度3・4 各11対象）

既存表示を壊さないため骨格のみ配置し、`depth-3/depth.json` と `depth-4/depth.json` は `adoptedBasinArt`（深度2地図素材）を流用、`MapArtCatalog.ts` の `depthUiOverlays[3]` / `depthUiOverlays[4]` で経路オーバーレイを仮配置している。

- 深度3（11対象）: `map:depth3:{base, territory:NR_ARTISAN_GRAVEYARD, territory:NR_MERCENARY_LODGE, territory:NR_TRIAL_CORRIDOR, territory:NR_DEMON_ALTAR, route, exit, fog, unexplored, regionPin, depthBossPin}`
- 深度4（11対象）: `map:depth4:{base, territory:NR_ASH_PILGRIM_ROAD, territory:NR_EMBER_HAMLET, territory:NR_REVERSE_STYX, territory:NR_NAMELESS_GRAVE_HILL, route, exit, fog, unexplored, regionPin, depthBossPin}`

## 4. 3次職立ち絵 12対象（6職×通常/魔神化）

差し替え先：`packages/ui-client/src/necromance/art/jobPilot/` + `JobProgressionView.ts` + `cycle-presentation.css`

| 職ID | 職名 | 素材キー | 現行シルエット流用元 |
| --- | --- | --- | --- |
| `RIFT_KNIGHT` | 断界騎士 | `tier3:portrait:RIFT_KNIGHT:{normal,form}` | `breaker-knight-normal.webp`（黒シルエット化） |
| `GHOST_GENERAL` | 幽陣の将 | `tier3:portrait:GHOST_GENERAL:{normal,form}` | `soul-marshal-normal.webp`（黒シルエット化） |
| `TIME_WARDEN` | 時縛の楔師 | `tier3:portrait:TIME_WARDEN:{normal,form}` | `wedge-normal.webp`（黒シルエット化） |
| `SANCTUARY` | 聖域の治癒師 | `tier3:portrait:SANCTUARY:{normal,form}` | `healer-normal.webp`（黒シルエット化） |
| `OATH_HERO` | 冥誓の勇者 | `tier3:portrait:OATH_HERO:{normal,form}` | `warrior-normal.webp`（黒シルエット化） |
| `SOUL_MASTER` | 死霊統率者 | `tier3:portrait:SOUL_MASTER:{normal,form}` | `mage-normal.webp`（黒シルエット化） |

## 5. 魔神化演出 3対象

コード予約先：`packages/ui-client/src/necromance/art/depth4PlaceholderCatalog.ts` (`DEPTH4_DEMON_VFX_PLACEHOLDER_KEYS`)

- `vfx:demon-form:cutin-bg`: 魔神化カットイン背景
- `vfx:demon-form:ember-flame`: 残り火の炎
- `vfx:demon-form:ash-feathers`: 灰の羽
