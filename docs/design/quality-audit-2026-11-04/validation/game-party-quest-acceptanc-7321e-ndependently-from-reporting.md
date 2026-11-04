# Test info

- Name: game.spec.ts >> party quest acceptance is required and persists independently from reporting
- Location: tests/game.spec.ts:407:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('[data-floor-quest="Q_F001_SUPPLY_1"]')
Timeout: 15000ms
- Expected substring  - 1
+ Received string     + 2

- 進行中
+ 決戦準備 / 目標達成第1層 毒霧の帰還標：巡回路に残された印毒霧で見失った帰還標を、前線の巡回記録からつなぎ直す。補給係は、地図のないまま出発する者をもう増やしたくないと言う。
+ 白骨の荒野から補給隊の標識が消えた。崩れた坑道へ通じる道を調べ、行き交う脅威を減らしてほしい。フィールドの開拓%80 / 80通常種の巡回討伐100 / 30報酬を確認Col140低級鉱石2中級鉱石0魂の粉塵0街で報告する街で報告し、報酬を受け取れます。

Call log:
  - Expect "toContainText" locator('[data-floor-quest="Q_F001_SUPPLY_1"]') with timeout 15000ms
  - waiting for locator('[data-floor-quest="Q_F001_SUPPLY_1"]')
    34 × locator resolved to <article class="support-card" data-floor-quest="Q_F001_SUPPLY_1">…</article>
       - unexpected value "決戦準備 / 目標達成第1層 毒霧の帰還標：巡回路に残された印毒霧で見失った帰還標を、前線の巡回記録からつなぎ直す。補給係は、地図のないまま出発する者をもう増やしたくないと言う。
白骨の荒野から補給隊の標識が消えた。崩れた坑道へ通じる道を調べ、行き交う脅威を減らしてほしい。フィールドの開拓%80 / 80通常種の巡回討伐100 / 30報酬を確認Col140低級鉱石2中級鉱石0魂の粉塵0街で報告する街で報告し、報酬を受け取れます。"

```

```yaml
- article:
  - text: 決戦準備 / 目標達成
  - heading "第1層 毒霧の帰還標：巡回路に残された印" [level=2]
  - paragraph: 毒霧で見失った帰還標を、前線の巡回記録からつなぎ直す。補給係は、地図のないまま出発する者をもう増やしたくないと言う。 白骨の荒野から補給隊の標識が消えた。崩れた坑道へ通じる道を調べ、行き交う脅威を減らしてほしい。
  - term: フィールドの開拓%
  - definition: 80 / 80
  - term: 通常種の巡回討伐
  - definition: 100 / 30
  - group: 報酬を確認
  - button "街で報告する"
  - paragraph: 街で報告し、報酬を受け取れます。
```

