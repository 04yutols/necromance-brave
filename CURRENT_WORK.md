# 最新の開発着手入口

更新日: 2026-11-29。現在の優先作業は **全画面・ゲーム体験の刷新**。UR-14では、[初帰還の拠点](docs/design/necromance-reframe/ui-renewal/hub-journey.md#初帰還と依頼詳細)の依頼詳細を整理し、[水路の救援](docs/design/necromance-reframe/ui-renewal/depth-one-district-board.md#救援個体の強さの比較)の魔狼にHP 1.20倍・攻撃力1.10倍と初撃予兆を採用した。次は深度1の実機試遊で、依頼への気づき、マップ、戦闘中の防護の判断、帰還を確認する。

## 最新のロードマップと進捗の正本

1. **[最新ロードマップ: 全画面・ゲーム体験の刷新](docs/design/necromance-reframe/ui-renewal-roadmap.md)**
2. **[人が読む進捗一覧（自動生成）](docs/design/necromance-reframe/ui-renewal-progress.md)**
3. **[最新の状態・依存・次の行動: URタスクJSON](docs/design/necromance-reframe/ui-renewal-tasks.json)**
4. [品質目標と100点の評価表](docs/design/necromance-reframe/ui-renewal/quality-rubric.md)
5. [全画面・状態の台帳](docs/design/necromance-reframe/ui-renewal/screen-inventory.md)
6. [参考作品の比較調査](docs/design/necromance-reframe/ui-renewal/reference-study.md) / [UR-07 ストーリー表示の10作品比較](docs/design/necromance-reframe/ui-renewal/story-presentation-study.md) / [出発前の準備の6作品比較](docs/design/necromance-reframe/ui-renewal/departure-preparation-study.md) / [現地探索の5作品比較](docs/design/necromance-reframe/ui-renewal/exploration-reference-study.md) / [スマホRPGの探索方式とプレイヤーの要望](docs/design/necromance-reframe/ui-renewal/mobile-exploration-study.md)
7. [マップと現地探索の導線](docs/design/necromance-reframe/ui-renewal/map-field-journey.md) / [拠点を起点にした導線](docs/design/necromance-reframe/ui-renewal/hub-journey.md) / [冒険一周の情報設計](docs/design/necromance-reframe/ui-renewal/interaction-architecture.md) / [状態別の戻り方](docs/design/necromance-reframe/ui-renewal/state-transitions.md)
8. [造形・演出の方向性](docs/design/necromance-reframe/ui-renewal/art-direction.md)、[本人/死霊の比較案](docs/design/necromance-reframe/ui-renewal/character-direction.md)、[5場面の比較画像](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-14/ur-03/direction-01/direction-board-1440.png)
9. [最新の線画と展開](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-14/ur-04/wireframes-02/review.md) / [配置・文字拡大の採否](docs/design/necromance-reframe/ui-renewal/wireframe-review.md)
10. [完成見本の最新初稿・採否と残件](docs/design/necromance-reframe/ui-renewal/mockup-review.md) / [最新の開ける画面見本](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-15/ur-05/recovery-01/mockup-study.html) / [戦況・技・対象・限定指示の契約](docs/design/necromance-reframe/ui-renewal/battle-decision-contract.md) / [帰還から次の準備への契約](docs/design/necromance-reframe/ui-renewal/cycle-decision-contract.md) / [一周の体験点検](docs/design/necromance-reframe/ui-renewal/journey-review.md)
11. [強化・分解・再構成・回復と編成の検証履歴](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-14/ur-05/preparation-01/review.md) / [準備の表示契約](docs/design/necromance-reframe/ui-renewal/preparation-decision-contract.md)
12. [全16領域の日本語・長い名称の一次推敲記録](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-15/ur-05/language-01/review.md) / [推敲の採否](docs/design/necromance-reframe/ui-renewal/copy-review.md) / [日本語の仕上げ工程](docs/design/necromance-reframe/ui-renewal/language-quality.md)

13. [死霊の状態・補給隊・同じ主人公と装備の最新見本](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-15/ur-05/visual-01/review.md) / [採否と未完了](docs/design/necromance-reframe/ui-renewal/visual-state-review.md)

14. [物語人物の専用造形・開発用の比較（物語情報あり）](docs/design/necromance-reframe/ui-renewal/story-person-review.md)。通常の画面見本とは別ファイル。本番の表示接続・動作は後続。

15. [敗北・撤退・保存復旧の最新見本と検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-15/ur-05/recovery-01/review.md) / [全画面の採否と操作試作へ渡す条件](docs/design/necromance-reframe/ui-renewal/mockup-adoption-review.md)

16. [操作試作の着手範囲と専用ナビ状態](docs/design/necromance-reframe/ui-renewal/prototype-start.md)。一周の初版は接続済み。残る画面と復帰経路は作業中。

17. [現在操作できる一周の試作・検証と残件](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/redeparture-01/review.md) / [本人の一周完走報告](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/redeparture-owner-01/owner-review.md) / [技の即時発動と詳細の検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/skill-tap-01/review.md) / [戦闘下部パネルの検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/combat-panel-01/review.md) / [直前の技選択の検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/combat-choice-01/review.md) / [勝利と帰還画面の検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/combat-results-01/review.md) / [探索の本人試遊](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/field-feedback-01/review.md) / [探索の二方式比較](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-07/spatial-exploration-01/review.md) / [現地のボタン方式](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-20/ur-07/exploration-01/review.md) / [マップからの出発導線](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-20/ur-07/map-departure-01/review.md) / [帰還時の自動回復](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-20/ur-07/departure-01/review.md) / [序章の比較試作](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-20/ur-07/opening-01/review.md) / [一時状態・正規Runtime・入力記録の契約](docs/design/necromance-reframe/ui-renewal/prototype-cycle-contract.md) / [補給隊・携行薬・任意回収の契約](docs/design/necromance-reframe/ui-renewal/prototype-world-contract.md)。 [一周の人手評価手順](docs/design/necromance-reframe/ui-renewal/prototype-play-review.md)。

18. 操作試作の履歴は[補給隊との接触・取引](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-19/ur-06/world-01/review.md)、 [敗北・離散からの立て直し](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-16/ur-06/recovery-01/review.md)、[本文・成長・技セット](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-16/ur-06/reading-01/review.md)、[冒険一周の初版](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-15/ur-06/cycle-01/review.md)を保持する。

19. [本番UIの中断・再開と表示設定](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-08/session-01/review.md) / [本番UIの共通詳細パネルと戻り先](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-08/detail-01/review.md) / [本番UIの入口、保存の読み直し、初見評価の引き継ぎ](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-08/entry-01/review.md)。

20. [本番UIの拠点・マップ・出発と任意準備](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-09/map-01/review.md)。

21. [本番UIの風景探索、戦闘への移行と現地への復帰](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-09/field-01/review.md)。

22. [本番UIの序章・現地会話と物語の記録](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-21/ur-09/story-01/review.md)。

23. [本番UIの補給隊・携行薬・世界時間](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-09/world-01/review.md)。

24. [本番UIの武具選択と装着](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-10/equipment-01/review.md)。

25. [本番UIの鍛冶確認と保存結果](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-10/forge-01/review.md)。

26. [本番UIの死霊編成と再構成](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-10/roster-01/review.md)。

27. [本番UIの勇者の成長と死霊術の連結](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-10/growth-01/review.md) / [戦闘画面の本番接続の入口](docs/design/necromance-reframe/ui-renewal/battle-decision-contract.md#本番の着手点)。

28. [本番戦闘の技・対象・限定指示](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-11/controls-01/review.md)。

29. [本番戦闘の接触・防護・離散と戦場の資源表示](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-11/feedback-01/review.md)。

30. [リリース済み作品の縦画面比較](docs/design/necromance-reframe/ui-renewal/portrait-battle-study.md) / [構成を刷新した本番戦闘と検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-22/ur-11/portrait-01/review.md)。

31. [通常進行の救援戦と、途中保存した指示の再開](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-11/rescue-01/review.md)。

32. [主筋での魔神化の習得、発動と保存再開](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-11/awakening-01/review.md)。

33. [戦利品画面・確率での死霊化・帰還時の自動回復](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-12/rewards-01/review.md)。

34. [全16領域の接続・全編と保存復元の回帰](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-13/integration-01/review.md)。

35. [現行ビルドのiPhone Safari試遊手順](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-14/owner-01/owner-review.md)。

36. [iPhone Safariの本人記録と、出発・探索・装備の修正](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-23/ur-14/owner-navigation-01/review.md)。

37. [拠点から各施設へ進み、帰還成果から再出撃する導線の検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-24/ur-14/hub-01/review.md)。

38. [マップの行き先選択、現地の道と手掛かり、戦闘後の探索再開の検証](docs/design/necromance-reframe/evidence/ui-renewal-2026-11-26/ur-14/map-field-01/review.md)。

工程の状態をこの入口へ重複記入しない。次の検査が現在タスク、次の行動、着手可能タスクを表示する。

```sh
git status --short --branch
git log -3 --oneline
git remote -v
node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs
node docs/design/necromance-reframe/validate-agent-plan.mjs
node docs/design/necromance-reframe/validate-game-cycle-plan.mjs
```

## 別チャットで再開するとき

- AGENTS.md→本書→UR JSONのIN_PROGRESSまたはVERIFYING（なければ検査のready）→対象のreadFirst・entryPoints・evidence・remaining・nextActionを読む。旧計画のcurrentから新しい着手先を推測しない。
- URはユーザーが承認した全画面刷新の計画。再開時に同じ計画を作り直さず、設計・完成見本・操作試作・人手評価・実装・実証を依存順に進める。
- 固定の5タブや6:80:14、縦積みカードを要件として戻さない。スマホ縦画面と安全な入力を保ち、プレイヤーの判断から構成する。
- 主人公＋死霊0〜3体、所持12体、魂の同居、手番停止CTBと限定指示、二重成長・一形態、正規Rules/Runtime・保存互換は保持する。
- 参考資料の事実・実画面の観測・実機操作・設計仮説を分ける。試作の模擬状態を正規進行の成功へ数えない。
- 新規ソース・正本をレジストリへ登録し、新しい場所へ検証する。担当タスクのchangeScopeを守り、成果・採否・関連API・証跡・状態・次の行動を更新してローカルmainへコミットする。
- テスト件数やDONE率を品質点・完成率へ換算しない。未確認は未確認として残す。

## 既存計画との関係

[NBロードマップ](docs/design/quality-improvement-roadmap.md)と[NB JSON](docs/design/necromance-reframe/agent-tasks.json)はゲーム規則・全体工程の正本。

[GCロードマップ](docs/design/necromance-reframe/game-cycle-recovery-roadmap.md)と[GC JSON](docs/design/necromance-reframe/game-cycle-recovery-tasks.json)は機能修復履歴・既存回帰基準。GC-08の未確認は保持する。GCの現在タスクはURの優先作業ではない。

旧ui-ux-revamp-roadmap、ui-ux-zero-base-redesign-tracker、advanced/zero-base仕様は過去の提案。完了記載や固定レイアウトを現行品質・採用要件に使わない。

## 既存UIの評価と実機確認

[修復前の一周評価](docs/design/necromance-reframe/game-cycle-ux-review-2026-11-12.md)、[修復後のGC-08記録](docs/design/necromance-reframe/evidence/game-cycle-recovery-2026-11-14/gc-08/review.md)、[旧UIのiPhone確認手順](docs/design/necromance-reframe/evidence/game-cycle-recovery-2026-11-14/gc-08/owner-review.md)を基準として保持する。過去のURLが稼働中とは仮定しない。旧UIへのレビューと、これから作る新UIの評価を分ける。
