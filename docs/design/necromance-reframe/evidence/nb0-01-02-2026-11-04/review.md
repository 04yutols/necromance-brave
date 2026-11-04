# NB0-01/02 設計の点検・実行記録

実施日: 2026-11-04。引き継ぎ元: ローカルmain `ddd1b6d`。開始時の作業ツリーはクリーン、remoteは未登録。対象は同コミットに対する作業ツリー上の文書変更。設計識別は`NB0-GEOGRAPHY-1`と`NB0-UNDEAD-1`、実行用の規則版は未設定。

## 1. 成果物と採用の範囲

- [魔界・深淵・章の対応](../../abyss-chapter-design.md): 地理の比較、接続図、12章＋EXの深度帯と事件、下降・補給・帰還・再訪、原本との差分。
- [死霊の運用](../../undead-operation-design.md): 方式と定員の比較、用語、獲得条件、編成・待機、育成、不能・再構成・解放、復活の抜け道と現行コードとの差分。
- [タスクJSON](../../agent-tasks.json): D-GEOGRAPHYとD-UNDEADの採用根拠と状態。その他のOPENは維持。職業・指揮・行動順・魔神化・時計・挑戦制度は採用していない。

詳細な位置関係、深度配分、残滓核の方式、最大2体・所持12体は、比較を経て今回エージェントが採用した設計判断。ユーザー指定や原本に元から書かれた細則とは表現していない。

## 2. 完了条件に対する文書レビュー

| 対象 | 点検結果 | 根拠 |
| --- | --- | --- |
| 100層下降の目的と順序 | 復讐と魂の調査。隣接接続を実際に確保し、章境界では調査・封鎖解除・固有事件を前提にする | NB0-01 §1〜4 |
| 拠点と再訪 | B0は100層の外。主要安全点は9/25/51/73/99。既知の連結路を帰還・補給に使い、未踏の下降を飛ばさない | NB0-01 §2/4 |
| 章と深度 | 第1〜12章で1〜100を一度ずつ割当。EXは同一地点の決着後で、101層ではない | NB0-01 §3、自動点検 |
| 人物と勢力の順序 | 盗賊団は1→7、騎士と副団長は2→各事件、軍団長は4→8、先代は痕跡→8の解放、監視者の正体確定はEX | NB0-01 §3/5、保存原本4資料を照合 |
| 固定の悲劇・解放 | 第3章の見捨て、第5章の殺害、第6章の処刑、第8章の魂の解放を維持。偽の救命分岐・死霊収集への変換を設けない | NB0-01 §3/5、NB0-02 §6 |
| 終幕の因果 | 魔王が勇者を結縛→復讐と魂の成長→討伐→回収抵抗→亀裂と残滓→監視者。見かけの平和からEXへの接続に現実時間の待機を要求しない | NB0-01 §3/5 |
| 地理差分と出典の衝突 | 現世の大陸を魔界の上下地域へ対応。ロアのAct 2幽霊都市と第2章の差は詳細プロットを優先。飛空艇の横移動と縦路の封鎖を両立 | NB0-01 §1/5 |
| 未添付の人物詳細 | 役割で参照し、口調・施術場所・娘の結末・軍団長の生死を確定しない | NB0-01 §1/3/5 |
| 身体・魂・残滓の区別 | 初回媒介の身体、本人の魂、適格残滓、継続する核、霊骸、勇者本人、人格拘束/複製魂を区別 | NB0-02 §1 |
| 獲得と満杯 | 適格な身体から確定獲得。人格由来・不明は拒否。12体満杯なら素材か見送り。再送は同じ結果を返し、召喚した身体から循環獲得しない | NB0-02 §2 |
| 出撃・待機・育成 | 主人公＋最大2体、待機は拠点。全所持への基礎育成と新規の追いつきを採用。成長係数・能力数値を独自定義していない | NB0-02 §3/4 |
| 不能・再召喚 | 核を保持し、離散後の同一戦闘への復帰は不可。遠征を退いて安全点で無料再構成。全員不能・金欠・保存再開の扱いを明記 | NB0-02 §5 |
| 解放と損失 | 明示した不可逆操作で個体固有の継続・成長を失い、図鑑と解放記録を保持。同種の別個体は獲得できる。最後の個体とお気に入りを保護 | NB0-02 §5 |
| 完全復活の抜け道 | 人物の変成体、先代の拘束、処刑、勇者、複製魂、魔王の残滓、分類変更、旧ソウル変換を個別に点検。対象の由来は変身や名前に依存させない | NB0-02 §6 |
| 現コードとの境界 | floor単位の旧物語入力、装備用SoulItem、敵定義ID、四人固定入力は新しい規則と未接続。新型と数理・保存・MCPはNB1 | 両文書の後続への受渡し |

上記は原本と設計文書の整合レビュー。別の人による承認、プレイヤーの理解・面白さ、実行中の到達を観測した結果ではない。

## 3. 実行した検証と再実行手順

開始時の`git status --short`は出力なし。`git log -3 --oneline`で`ddd1b6d`を確認。既存の計画検査はpassed、37タスク中DONE 1件、NOT_STARTED 36件、readyはNB0-01/02だった。

作業中はNB0-01をIN_PROGRESS→VERIFYING、次にNB0-02をIN_PROGRESS→VERIFYINGとした。2決定へ採用根拠を追加して設計を点検し、計画検査に通した記録を[VERIFYING時点](verifying-plan-validation.json)に保存。その後DONEとし、[完了時点の計画検査](plan-validation.json)を保存した。計画検査スクリプトは変更していない。

次の読取専用の点検を実行し、結果を[design-checks.json](design-checks.json)へ保存する。設計の意味は上表のレビュー、機械点検は原本・深度帯・リンク・文書規約・差分の対象確認を担当する。パッケージのビルドやゲームテストではない。

```sh
python3 - <<'PY' > docs/design/necromance-reframe/evidence/nb0-01-02-2026-11-04/design-checks.json
from pathlib import Path
import hashlib, json, re, subprocess
root = Path.cwd()
base = root / 'docs/design/necromance-reframe'
checks = []
def check(name, passed, detail):
    checks.append({'check': name, 'passed': bool(passed), 'detail': detail})
manifest = json.loads((base / 'sources/manifest.json').read_text())
for row in manifest['files']:
    actual = hashlib.sha256((base / 'sources' / row['savedAs']).read_bytes()).hexdigest()
    check('source-sha256:' + row['savedAs'], actual == row['sha256'], actual)
geo = (base / 'abyss-chapter-design.md').read_text()
rows = [tuple(map(int, m)) for m in re.findall(r'^\| 第(\d+)章 \| (\d+)〜(\d+) \|', geo, re.M)]
coverage = [depth for _, low, high in rows for depth in range(low, high + 1)]
check('chapter-depth-coverage', [c for c, _, _ in rows] == list(range(1, 13)) and coverage == list(range(1, 101)), rows)
check('ex-same-depth', len(re.findall(r'^\| EX章 \| 100〜100 \|', geo, re.M)) == 1, 'EX is a story stage after chapter 12')
paths = [Path(p) for p in subprocess.check_output(['git', 'diff', '--name-only'], text=True).splitlines()]
paths += [base.relative_to(root) / n for n in ['abyss-chapter-design.md', 'undead-operation-design.md', 'evidence/nb0-01-02-2026-11-04/review.md']]
paths = sorted(set(paths))
terms_file = (root / '.agents/skills/cardinal-story-weaver/references/forbidden_terms.md').read_text()
terms = [term for line in terms_file.splitlines() if 'キャラクター名:' in line or '固有スキル名:' in line for term in re.findall(r'`([^`]+)`', line)]
invalid_links, violations = [], []
for path in paths:
    text = (root / path).read_text()
    if re.search('[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F\u20E3]', text) or any(term.casefold() in text.casefold() for term in terms):
        violations.append(str(path))
    if path.suffix == '.md':
        # Generated evidence files are checked after all commands have finished.
        for target in re.findall(r'\]\(([^)]+)\)', text):
            if target.startswith(('https://', 'http://', '#')):
                continue
            if not (root / path.parent / target.split('#')[0]).exists():
                invalid_links.append({'path': str(path), 'target': target})
check('local-markdown-links', not invalid_links, invalid_links)
check('document-governance', not violations, violations)
check('change-scope', all(str(p).startswith('docs/design/') for p in paths), [str(p) for p in paths])
diff = subprocess.run(['git', 'diff', '--check'], capture_output=True, text=True)
check('git-diff-check', diff.returncode == 0, diff.stdout + diff.stderr)
result = {'scope': 'DESIGN_DOCUMENT_CHECKS_ONLY', 'baseHead': subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip(), 'node': subprocess.check_output(['node', '--version'], text=True).strip(), 'inputSha256': {str(p): hashlib.sha256((root / p).read_bytes()).hexdigest() for p in paths}, 'passed': all(c['passed'] for c in checks), 'checks': checks}
print(json.dumps(result, ensure_ascii=False, indent=2))
raise SystemExit(0 if result['passed'] else 1)
PY
```

`verifying-plan-validation.json`はVERIFYING時の入力ハッシュ、`plan-validation.json`はDONE時の入力ハッシュを保持する。後者と`design-checks.json`が最終文書に対応する。計画検査は次で再実行できる（過去の証跡を保つ場合は新しい出力先を使う）。

```sh
node docs/design/necromance-reframe/validate-agent-plan.mjs
git diff --check
```

## 4. 未実行と次の作業

ゲームのソース・仕様正本・マスタ・生成物・保存・公開版は未変更。新方式のビルド、MCPでの戦闘/生成、1,000試行、物語検閲・ベイク、自然進行・UI・実機は未実行。会話や`FloorNarrativeBundle`は作っておらず、旧ナラティブ検閲の成功を主張しない。保存済みの品質監査と原本、NB0-07の既存検査証跡は上書きしていない。

次に着手可能なのはNB0-03、NB0-04、NB0-06。特に最大2体の指揮と離散の意味、所持全体への基礎育成、無償の追いつきの成長水準、帰還路と世界時間の費用を具体化する。能力係数やScalerの深度対応はNB1、編成の楽しさ・実際の操作量・無料再構成と連戦のバランスはNB2以降の検証対象。
