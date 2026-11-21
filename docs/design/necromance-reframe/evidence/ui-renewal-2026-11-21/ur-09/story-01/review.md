# 本番UIの序章・現地会話と物語の記録

2026年11月21日。拠点の「序章を読む」と、現地で観測した会話の「会話を聞く」から、その場所の風景に台詞を表示する。「話を続ける」を押すと、それまでの発話を残したまま、次の台詞が会話に加わる。親友は同じ身体の内側から聞こえる話者として表す。絵は本番の景色と主人公を使った。序章を開く操作は任意で、拠点からマップへ直接進める。

- [拠点での序章 320×568](checks/prologue-320.png)・[親友との会話 390×844](checks/companion-390.png)・[文字200%](checks/companion-320-text-200.png)
- [王都の入口での会話](checks/field-conversation-390.png)・[読了後の記録](checks/journal-320.png)
- [検証結果](verification.json)・[実行コマンド](run/commands.json)・[確認したビルド](inputs.json)

「閉じる」と拠点や現地に戻る。「会話の続きを聞く」や再読込で、保存された台詞に戻れる。読む画面を開いた場所はブラウザーのセッションに保持し、利用できない場合は物語の記録から保存位置を開く。会話を開く・進める・閉じる・既読にする操作は正規の `STORY_OPEN`・`STORY_NEXT`・`STORY_CLOSE`・`STORY_SKIP` を使う。読み終えた会話は「記録を読み返す」で発話をまとめて参照できる。記録の展開で保存や既読を更新しない。

正式な `projectNecromanceStory` が返した観測済みの本文と話者だけを使った。本文の余白をタップしたり押し続けたりしても台詞は進まない。開いている間の世界時間停止は正規カーソルから得る。「中断・設定」で手動停止を解除した後も、会話を閉じるまで読書の停止は続く。新規開始seed 42で、現地の会話と再開位置、各操作で事件・知識・戦闘・財布・世界時間が変わらないことをIndexedDBから確認した。 [StoryView](../../../../../../../packages/ui-client/src/necromance/StoryView.ts)・[OpeningView](../../../../../../../packages/ui-client/src/necromance/OpeningView.ts)・[OpeningApp](../../../../../../../packages/ui-client/src/necromance/OpeningApp.ts)

Chromium・WebKitで各7項目、ブラウザーの既存回帰32件、物語パックとRuntimeの既存テスト14件が通過した。

UR-09は継続中。次は拠点と現地から補給隊・携行薬・世界時間を見られるようにし、報告・取引・手当て・任意回収を正規の状態に接続する。iPhone Safari実機、無助言の初見評価、人物の演出仕上げは未実施。
