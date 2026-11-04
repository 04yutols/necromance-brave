# Test info

- Name: game.spec.ts >> the skill book lists twelve branches per weapon with unlock and per-skill mastery progress after reload
- Location: tests/game.spec.ts:375:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('[data-skill-book="SK_SW1_07"]')
Expected substring: "技熟練 150.0 / 200.0"
Received string:    "第1段階 / 前衛の敵1体構え崩し基本SP20習得済み連続攻撃を繰り出す。防御などの構えには、体幹ダメージが1.5倍になる。技熟練と成長技熟練 / 現層上限150 / 200威力+2.2%体幹ダメージ+1.5%消費SPの軽減0"
Timeout: 15000ms

Call log:
  - Expect "toContainText" locator('[data-skill-book="SK_SW1_07"]') with timeout 15000ms
  - waiting for locator('[data-skill-book="SK_SW1_07"]')
    34 × locator resolved to <article data-learned="true" data-skill-book="SK_SW1_07" class="support-card skillbook-entry">…</article>
       - unexpected value "第1段階 / 前衛の敵1体構え崩し基本SP20習得済み連続攻撃を繰り出す。防御などの構えには、体幹ダメージが1.5倍になる。技熟練と成長技熟練 / 現層上限150 / 200威力+2.2%体幹ダメージ+1.5%消費SPの軽減0"

```

```yaml
- article:
  - text: 第1段階 / 前衛の敵1体
  - heading "構え崩し" [level=2]
  - text: 基本SP
  - strong: "20"
  - paragraph: 習得済み
  - paragraph: 連続攻撃を繰り出す。
  - paragraph: 防御などの構えには、体幹ダメージが1.5倍になる。
  - group: 技熟練と成長
```

