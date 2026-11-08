# NB6-03 主人公の通常攻撃に初版の剣リグを接続

初版のキャラクターカタログと剣リグを、通常形態の主人公の待機姿勢と横斬りに使う。セーブにある主人公ID、seed、武器IDと深度を既存の造形へ渡す。戦場の黒鉄と朱墨に合わせて色を調整し、胴に魂の結び目を付けた。

既存のレシピからキャラクターだけを描画し、待機、踏み込み、接触、構え直しの姿を武器ごとに用意する。刃先は戦闘画面にいる実際の対象へ合わせる。描画時間300 msの中でリグの命中点に達すると、敵が後ろへ反応し、設定済みの音と振動を再生する。勝利を決めた一撃は決着の画面で再生してから探索へ戻る。演出の発火には保存確定した攻撃結果を使う。素材読込前と動きを減らす設定では簡易SVGを表示する。

[戦闘演出の契約](../../../../../specs/necromance_battle_presentation_spec.md)

## 検証

Chromeで通常開始からEXまで通し、前回の590件の操作列、章別の集計、最終digestが一致した。演出4件、戦術UI3件、通常開始UI3件、既存のキャラクター・演出エンジン15件が通過した。初撃と勝利の一撃で、保存済みの別の命中IDを再生した。戦闘途中の再読込では過去の命中を再生しなかった。

今回のChrome通し試験のステップは約319秒で、前回の約270秒より長かった。試験には画面検査、保存の再生、キャプチャを含む。実際の入力から操作復帰までの時間は別に計測する。

[通常画面の待機姿勢（320×568）](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-th-6290b-the-battle-in-the-normal-UI/hero-sword-idle-320x568.png)

[実際の刃先の接触を採取した描画レイヤー](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-th-6290b-the-battle-in-the-normal-UI/hero-sword-impact.png)

[実行報告](run/report.json)

[照合結果](verification.json)

今回の接続範囲は主人公の通常攻撃。死霊・ボスの素材、魔神化への初版素材の適用、深度96と100での自律行動の待ち時間、実機の手触りは今後確認する。NB6-03は `IN_PROGRESS`、gameゲートは `NOT_READY`。
