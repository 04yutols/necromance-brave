# NB1-01 新規則正本・ガバナンス整合の記録

実施日: 2026-11-05。基準HEAD: ローカルmain `0f97fc7`。開始時の作業ツリーはクリーン、remote未登録。引き継ぎ文書、採用資料、原本4件のmanifest、NB0の計画/レビューと引き継ぎ検証を確認した。新しい計画は作成せず、既存37タスクのID・依存・完了条件・採用決定を保持した。

## 成果物と採用理由

- [規則正本](../../../../specs/necromance_rules_authority_spec.md): 文書契約版 `NB-RULES-DESIGN-1.0.0`。NB0の規則をIDで参照できる形へ移した。主人公自身の勇者性、意志を持つ同居魂と通常死霊の分離、主人公＋最大3体、個体育成と連結補正、指揮、魔神化、時計、事件/知識を同じ入口から実装へ渡すため。細則は採用文書を参照し、章帯・数式等の別コピーを増やさない。
- [適用範囲台帳](../../../../specs/necromance_legacy_contract_inventory.md)と[全件一覧](legacy-inventory.json): 基準HEADの仕様/マスタ/技能71ファイルを棚卸し。旧四人/スカウト/巨塔/必須三段/武器・技熟練/前景時計/旧勝率の所在と後続工程を記録した。旧本文は互換経路の参照として保持し、主要入口10仕様へ適用注記を追加した。
- [AGENTS](../../../../../AGENTS.md)と専門スキル3件: 新方式の契約を入口にし、旧方式手順は互換保守用途へ分けた。技能参照4件も本文を保ち適用注記だけ追加。禁止語規約は無変更。旧値へ合わせるため新方式を戻す行動、未対応の旧MCPを新監査として呼ぶ行動を防ぐため。
- [タスクJSON](../../agent-tasks.json): NB1-01をIN_PROGRESSからVERIFYING、完了条件確認後DONEへ進めた。成果物・範囲・文書検証プロファイル・証跡を追記。後続タスクのreadFirstへ正本を追加した。ゲーム実行版`rulesetVersion: null`は保持する。

文書契約版を独立させた理由は、設計採用と実行可能な規則版の混同を避けるため。新数値/型・保存版・MCP能力・生成/出所の実装検証前にゲーム版を発行しない。新しいゲーム規則の比較採用は行っておらず、今回の判断は正本の優先順位・識別・適用範囲の整備である。

## 規則と完了条件の照合

| 対象 | 正本の規則群 | 確認と後続 |
| --- | --- | --- |
| 主人公固有設定 | HERO、AUTH | 主人公自身が魔族の勇者。親友本人は意志を持ち、死霊指示・服従・素材にしない。CPUへ複製しない |
| 死霊と個体 | UNDEAD、HERO | 0〜3体/所持12、適格身体・機会・核・霊骸・個体を分け、離散から同一遠征へ再投入しない。NB1-02/04、NB2で実装 |
| 魔界下降と章 | WORLD、EVENT | 深度/章/地域/安全点/物語到達を分離。12章/EXの因果を採用表へ接続し、Scalerとの数理対応は未監査と明示 |
| 技能/成長 | GROWTH、SKILL、COMBAT | 同時育成・勇者の本人行動・一度だけの連結補正、六分類、4枠、武器基礎/応用。旧84技の個別採否はNB1-03へ |
| 魔神化 | FORM | 本人3機会/通常2行動の回復と新しい寄与。最終防護/支援の固有期限を保持。物語損耗を反復永久罰へ変換しない |
| 時計/勢力/事件 | TIME、EVENT、UI | 行動/CTB時間、正確な剰余、入力障壁、同tick因果層、4事件区分、知識と通知、主人公中心画面。比率等の具体値は未確定 |
| 規約継承 | GOV | 命名・禁止名・絵文字・数式正本・丸め/出所・旧保存保全を保持。旧16変数の実名一覧を実コードと照合 |
| 旧仕様/技能の適用 | AUTH、棚卸し | 全旧仕様は新方式へ自動必須化しない。主要入口の注記と技能の新旧分岐を確認。旧API公開文書の技能説明は互換契約として保持 |

引き継ぎに「3枠へ更新済み」とあった運用/指揮文書には実際には2体記述が残っていた。後発の3枠改訂と主人公像を優先する関係を新正本へ明記した。NB0原文や当時の検査器/証跡は保全し、その古い期待値に新正本を合わせない。成長文書末尾の魔神化/時計未決定という記述も、その後のNB0-05/06で解決済みとして扱う。

現行NarrativeGovernanceは旧仲間変数と巨塔ロアを要求する。新方式で生者三人/巨塔を追加して旧検閲を通すのは不適切なため、共通語彙規約と旧バンドルの構造検査を区別した。新束縛・知識/事件/検閲/ベイクの実装はNB1-05/06、NB3-03へ渡す。

この表は単一エージェントの文書レビューであり、第三者評価やRuntimeでの実証ではない。専門スキル編集には`skill-creator`の編集・検証手順を使用した。

## 検証と保全

実行コマンドと結果は[start](start-plan-validation.json)、[IN_PROGRESS](in-progress-plan-validation.json)、[VERIFYING](verifying-plan-validation.json)、[最終計画](plan-validation.json)、[文書/保全検査](authority-checks.json)を参照する。

```sh
node docs/design/necromance-reframe/validate-agent-plan.mjs
node docs/design/necromance-reframe/evidence/nb1-01-2026-11-05/check-authority.mjs
/Users/yuto/miniforge3/bin/python3 /Users/yuto/.codex/skills/.system/skill-creator/scripts/quick_validate.py .agents/skills/cardinal-floor-architect
/Users/yuto/miniforge3/bin/python3 /Users/yuto/.codex/skills/.system/skill-creator/scripts/quick_validate.py .agents/skills/cardinal-story-weaver
/Users/yuto/miniforge3/bin/python3 /Users/yuto/.codex/skills/.system/skill-creator/scripts/quick_validate.py .agents/skills/cardinal-combat-balancer
git diff --check
```

文書検査器はstdoutへ結果を返す読み取り専用。出力を自動上書きしない。[保全manifest](preserved-inputs.json)に基準HEADの文書編集対象以外の全追跡ファイルのSHA-256を保持し、原本・NB0採用文書・旧検証証跡・ゲーム実装・数値/マスタ・公開成果物・旧検査器が同一であることを照合する。旧仕様/技能参照の注記を除いた本文も基準HEADと比較する。

全件棚卸し・変更範囲・Markdownリンク・追加差分の絵文字/禁止語・変数レジストリ・技能frontmatter・規則ID重複・計画依存/決定の保全と`git diff --check`を検査する。入力ハッシュは出力自身を除く。チェック結果の成功は、規則の意味が正しく実装されたことを保証しない。

初回の[文書検査](initial-authority-checks.json)では、保全した旧本文の既存語彙を新規追加として検出し、16変数以外のコマンド名を変数一覧へ混ぜていた。検査対象を新しい追加差分と変数一覧の段落へ修正した。標準`/usr/bin/python3`にはPyYAMLがなかったため、既存のminiforge Python（PyYAML 6.0.2）で技能検査器を実行した。依存のインストールや環境変更は行っていない。

## 次工程と未実施

NB1-01完了後は既存依存でNB1-02（型/数理・生成）、NB1-03（旧84技全件対応台帳）、NB1-04（保存/イベント/移行契約）が着手可能になる。ゲームとカーディナルの契約を同時に追い、MCP/CLI・生成/ベイク・同期/出所・検証入口は既存の依存順で実装する。

新方式の本体・新Rules/数値・MCP/CLI・保存・UIは未実装。今回ビルド、旧監査の一括再実行、新方式1,000試行、物語検閲/ベイク、CPU遠征、自然進行、実寸/実機、人の評価は実施していない。コード/実行マスタ/公開版の変更がない文書タスクのため、文書・保全検査に絞った。旧成功や紙上比較を新方式の実装合格へ合算しない。
