# Test info

- Name: game.spec.ts >> authored enemy initiative is announced and player input stays disabled across reload
- Location: tests/game.spec.ts:391:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  getByText('敵が先制', { exact: true })
Expected: visible
Received: hidden
Timeout:  15000ms

Call log:
  - Expect "toBeVisible" getByText('敵が先制', { exact: true }) with timeout 15000ms
  - waiting for getByText('敵が先制', { exact: true })
    23 × locator resolved to <span>…</span>
       - unexpected value "hidden"

```

```yaml
- banner: 第1層 / 腐竜の墓所
- main "冒険画面":
  - region "戦闘フィールドとコマンド":
    - img "四人の隊列と敵の戦闘フィールド"
    - button "行動順"
    - list "行動順。詳細は行動順ボタンで確認できます":
      - listitem: 次 敵
      - listitem: 2 自分
      - listitem: 3 攻撃役
    - button "敵の情報"
    - heading "執行者コボルドロード" [level=1]
    - text: HP 2750 / 2750 体幹 0 / 100 体幹を守っている（あと20カウント） 3段連携で体勢を崩せる
    - article:
      - button "ルドアスの状態"
      - text: ルドアス 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "Stormの状態"
      - text: Storm 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "Bladeの状態"
      - text: Blade 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "テリフィの状態"
      - text: テリフィ 429 HP HP 429 / 429 ・ SP 100
    - strong: 次の行動を待っている
    - text: 攻撃対象：敵本体
    - button "次の行動へ":
      - strong: 次の行動へ
    - button "作戦を開く"
- status
- contentinfo "戦闘コマンド":
  - text: 残りSP 100
  - button "全スキル"
  - button "入れ替え"
  - button "道具を開く"
  - button "スラント・エッジを使う" [disabled]:
    - strong: スラント エッジ
    - text: 22 待機中
  - button "スラント・エッジの説明"
  - button "技を登録"
  - button "技を登録"
  - button "攻撃" [disabled]:
    - strong: 攻撃
  - button "交代" [disabled]:
    - strong: 交代
    - text: スキル後に交代
  - button "受け流し" [disabled]:
    - strong: 受け流し
    - text: 予兆を待つ
```

