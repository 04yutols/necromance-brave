# 本編の物語演出を追加する

本編の確定結果を読む表示用カタログ。戦闘、報酬、選択肢やクエスト自体は既存の正式定義で管理する。原稿から任意コードを実行する機能はない。

## 物語の固定設定

- 勇者の正式名はロリイン。主人公の固有名はこのカタログでは固定せず「主人公」と表示する。旧資料のアルド／ラインは参照名にすぎず、画面に出さない。
- ロリインは一人で魔王に挑み、命を落とす。主人公はその場にいない。魔王が死霊術でロリインの魂を主人公の魂に無理やり結び付けたのであり、主人公が自分で結縛したのではない。
- 心臓の拍動・胸元の光は魂の結縛を体感させる演出で、魂の結ばれる先は主人公の魂。ロリインは独立した意志を持ち、通常の死霊や編成枠とは別。魔王の真意は序章では明かさない。
- 根拠は2026-12-29のユーザー訂正と docs/design/necromance-reframe/hero-identity-clarification.md。古い資料の記載が異なる場合は最新の正本を優先する。

## 編集と確認

1. 通常の依存導入と cardinal-engine、core-runtime のビルドを済ませる。実行版変更後は再ビルドする。
2. 下の例は未承認のテスト用。実際は承認済み原稿を docs/story-scenes/d02/NR_BOTTOMLESS_WELL_TOWN/BOTTOMLESS_WELL_TOWN_AREA_01.json のように配置する。エリアごとに1ファイル。既存エリアなら scenes に追加する。深度1は d01 を参照。cast.json に話者と立ち絵を登録し、素材は packages/ui-client/public 内の相対パスを指定する。立ち絵なしは null。
3. リポジトリ直下で npm run story:scenes -- --write を実行する。入力全体を照合し、登録一覧、latest、provenance を再生成する。変更した原稿と素材、StoryCatalog.json と governance/provenance.json を同時に管理する。検証エラーは出力前に停止し、同期エラー時は退避内容を戻す。単一プロセスで実行する。強制終了や同時書込に対する複数ファイルの原子性は保証しない。
4. npm run story:scenes -- --check と node --test scripts/__tests__/story-scenes.test.mjs を実行する。UIの通常ビルドでも照合する。既存版からの変更を確認するため生成物を削除せずに実行する。

## テスト専用の差分

```json
{
  "schema":1, "chapter":2, "depth":2,
  "region":"NR_BOTTOMLESS_WELL_TOWN", "area":"BOTTOMLESS_WELL_TOWN_AREA_01",
  "scenes":[{
    "id":"D2_TEST_WELL", "revision":1, "order":200, "title":"井戸端の市",
    "gate":{"kind":"ARRIVAL"}, "background":"@area", "template":"dialogue",
    "pages":[{"speaker":"ロリイン","text":"ロリイン「井戸の音が聞こえる。」"}]
  }]
}
```

```sh
npm run story:scenes -- --validate packages/ui-client/tests/fixtures/story-depth2.json
npm run story:scenes -- --preview packages/ui-client/tests/fixtures/story-depth2.json
```

http://127.0.0.1:5187/necromance-opening.html で本編を開く。追加分はメモリ内のみ。プレビュー用のポートには別のブラウザ保存領域がある。未登録エリア用の追加ファイルを1件渡せる。将来このエリアを本番登録するときはテスト例を別の未登録エリアへ移す。

## 条件と表示

- PROLOGUE は intro 専用。王都の初期道路では OBSERVED が正式パックの AFTER のシーンID、BINDING が最初の死霊化 SUCCESS / FAILURE を参照する。取得以外を失敗扱いにしない。
- 定義地域の ARRIVAL は初訪問、DISCOVER は ref のタイル、CLUE は ref の手掛かり、RETURN は攻略後の帰還。CLEAR はエリア突破、REGION_RETURN は最終エリアからの地域攻略確定。VICTORY は登録遭遇IDの勝利結果。QUEST は該当エリアの依頼IDの完了、JOB_TIER は解放条件の深度ボスのエリアに配置し ref を数値 2 または 3 とする。参照は現行版で検証する。新種の条件、演出、まだ存在しないゲーム上のイベントには実装修正が必要。
- chapter、depth、order、id の順。cut は背景主体、dialogue は話者の立ち絵付き。text は話者表記を含む完成文。各ページで background を上書きできる。@area は登録済みエリア背景。seconds は1〜30秒、既定8秒。effect は ship または shadow と overlay 画像を対で指定する。sound は序章以外の途中ページで次へを押した時の mp3。画像は webp/png/jpg。権利確認済みの素材のみ使用する。
- auto、skip、replay は省略時 true。replay は記録一覧への掲載と再読を兼ねる。auto は演出を有効にした冒険で、確定操作の前後に条件が初めて成立した時のみ。戦闘中や別ダイアログ中に割り込まない。表示機会のなかった場面は記録から読む。中断再開には replay を有効にする。スキップ後は冒頭から読める。
- DUPLICATE_GATE は重複条件、UNKNOWN_OR_UNREACHABLE_GATE は対象外の参照、PAGE_OR_SPEAKER は未定義話者等、MISSING_ASSET は素材不足。検査対象は登録ID、スコープ、既知の同義条件と表示不能な設定。全プレイ経路の網羅証明や素材のデコード保証は行わない。

## 互換性

公式 StoryPackage の22件と digest は固定。正式な観測・履歴・再生とセーブの検証は既存Runtimeに任せる。表示カタログはこの digest が一致する時だけ利用する。latest は正規化した原稿、素材ハッシュ、登録結果、実行版と公式 digest から決める。公認パックの差替えが必要になった場合は旧パックを保持し、digest 別の選択、旧履歴の復元、明示移行を先にRuntime側で用意する。

同一IDの本文変更時は revision を増やす。既存条件の付け替えと削除は拒否する。既提示の自動再生抑止は維持し、改稿した場面のローカルな頁位置・読了表示のみリセットする。公式既読は変化しない。素材のみの入替えでも latest は更新される。表示版は常に最新の文面を読むため、過去の演出の完全再現には該当Git版が必要。

端末内の演出位置は v8 と同じ worldId、初期seed、開始版の組に属する。同じ識別子の復元コピーは同じ端末で共有し、異なる冒険は分離する。これらの位置と自動表示の有効化はセーブの書出し・他端末への移入には含まれない。初回印のない旧データでは自動割り込みをせず、依頼の物語タブから達成済みの内容だけを読む。条件判定にローカルな読了情報を使って進行を解放することはない。
