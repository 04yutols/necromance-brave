# NB2 ヘッドレス実行契約

2026-11-05。保存設計NB1-04を段階実装する追加契約。固定済みfoundation/authoring 1.0.0の生成器・入力資料・成果物を保持するため、実行規則をengineのexecution/、Runtimeをcore-runtimeのnecromance/へ分離した。旧CombatSession/旧codecへ新型をcastしない。

## 発行した実行規則

`NB-ACQUISITION-1.0.0`は正規の小区間（深度1）の獲得・成長・編成・帰還と基本遭遇を実行する。文書版、基礎版、制作版から独立した実行版である。bindingはfoundationの版/digest、Scaler版、技能/イベント版、正規Rulesの係数digestを保持し、不一致は再生検査で拒否する。世界・物語・UI・クラウド・全深度進行は非対応。制作パックや旧保存を受理しない。

敵HP/ATK/DEF/AGI、報酬は正規Scaler/Progressionと明示適格種の骨格から算出する。人数比でHPを変更しない。基本遭遇の待ちはRulesの24を基に速度の整数比で計算し、主人公の通常行動/種行動の待ちは基礎Rulesから取得する。初回単独戦の応答機会を確保する初期採用値であり、NB2-04の戦術監査前に勝率合格を意味しない。ダメージの最低値1、防御の半分を軽減、乱数9500〜10500bpsは実行Rulesに一元化した。

## 正規の獲得と成長

新規開始は本人一身体・同居魂の識別だけを作り、死霊0体、両系level1、深度1の基準武器一つを所持する。通常遭遇の勝利だけが報酬と身体機会を生成する。ENCOUNTER入力から人物/由来や任意HPを受け取らず、適格3種だけを正規Rulesで生成する。NB3の物語配置/経路とは別の小区間Runtimeである。

勝利時の所持集合へ個体育成、本人の勇者/死霊術へ全量の基礎育成を一度付与。前後、上限、破棄分と受領者を保存し、後から獲得した個体へ遡及しない。通貨は一度。獲得/研究素材/見送りは身体ごとの排他選択。研究素材は一身体1単位とし、用途/換金は未対応。所持12・出撃3、同種別IDを許す。無料追いつき水準は登録安全深度×2レベルを上限内で採用し、技能発見やHP回復を作らない。

編成・中核・回復・再構成・解放は安全点でだけ実行する。離散は遠征IDへ紐付け、同遠征へ再投入しない。帰還やロードは回復せず、明示RECOVER/RECONSTRUCTだけが修復する。解放は対象IDの確認、待機、お気に入り解除、別の所持個体を要求し、墓標を保持する。

## 保存と再送

kind NECROMANCE/schemaVersion 1.0.0。NB1-04の所有を採用し、現段階のidentity/actors/ownership/inventory/progression/expedition/combat/events/receiptsを厳格に実装。世界時計/世界/物語/知識/表示は未対応で、推測値の空状態を作らない。追加する際はschemaと明示移行を定義する。イベントはheadlessの独立版で、世界tickを偽造せず遭遇countを持つ。完全なNB1-04の世界イベント実装とは区別する。

全確定コマンドを保持する。producerの連続seq、command ID、入力digest、結果、high-waterを同じ状態へ記録する。同一内容は前の結果、異内容はID_CONFLICT、失われた旧seqはRESULT_EVICTED、世代不一致はREVISION_CONFLICT。未知フィールド/版/不正値を拒否する。codecは初期条件と全コマンドを同じRuntimeで再実行して全状態を照合し、現在値や履歴の改変を自己ハッシュだけで許可しない。履歴圧縮/移行は未対応。

独立DB necromance-brave-necromance-v1のsave storeを使い、一つの原子的recordへcurrent/meta相当のgeneration/直前3世代backup/archiveを格納する。CASはraw currentと世代を含むrecord全体を照合し、競合/容量失敗時は候補・receipt/outboxを公開しない。storeは再読込まで停止する。復旧/取込は旧rawをarchiveへ残す。旧二DBを開かず、新クラウドも接続しない。32MiB/40万node/深さ40/単文字列8MiBを検査する。長時間/実機/大量保存の成立はNB6/7で別に実証する。
