# Test info

- Name: world.spec.ts >> competitive world starts separately, accepts personal quests and pauses while reading or manually stopped
- Location: tests/world.spec.ts:7:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  locator('[data-action="world-open"]')
Expected: visible
Received: hidden
Timeout:  15000ms

Call log:
  - Expect "toBeVisible" locator('[data-action="world-open"]') with timeout 15000ms
  - waiting for locator('[data-action="world-open"]')
    25 × locator resolved to <button data-value="" class="full primary" data-action="world-open">生成した四人で競争世界を始める</button>
       - unexpected value "hidden"

```

```yaml
- banner: NECROMANCE BRAVE 0 Col
- main "冒険画面":
  - text: ネクロマンスブレイブ 冒険者登録
  - heading "冥府へ、名を刻め。" [level=1]: 冥府へ、 名を刻め。
  - paragraph: 冒険者の名前を決めて、三人の仲間と出発します。
  - figure
  - region "冒険者名の設定":
    - text: 冒険者名
    - textbox "冒険者名": ヴルアス
    - paragraph: 候補の名前を使うか、4〜6文字で入力してください。
    - button "名前を再生成"
  - group: 保存ファイルから再開する
  - group: 競争世界について
- status
- contentinfo "冒険の開始":
  - text: 冒険者登録
  - strong: 1 / 2
  - button "この名前で登録する"
```

