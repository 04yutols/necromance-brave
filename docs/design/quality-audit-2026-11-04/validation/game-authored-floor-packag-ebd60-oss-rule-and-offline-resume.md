# Test info

- Name: game.spec.ts >> authored floor package reaches town, quests, market, live sub boss rule and offline resume
- Location: tests/game.spec.ts:475:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: '依頼手帳', exact: true })

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - banner [ref=f1e3]:
    - generic [ref=f1e4]: 第1層 / 検証の街
    - generic [ref=f1e5]: 0 Col
  - main "冒険画面" [ref=f1e6]:
    - paragraph [ref=f1e7]: 接続の確認
    - generic [ref=f1e8]:
      - generic [ref=f1e9]:
        - generic [ref=f1e10]:
          - generic [ref=f1e11]: 冒険の備え / 街の施設
          - button "主街へ戻る" [ref=f1e12] [cursor=pointer]
        - heading "保存と同期" [level=1] [ref=f1e16]
        - paragraph [ref=f1e17]: この端末の進行を守り、別の端末へ引き継ぐ。
      - navigation "保存の項目" [ref=f1e18]:
        - link "この端末" [ref=f1e19] [cursor=pointer]:
          - /url: "#save-local"
        - link "クラウド" [ref=f1e20] [cursor=pointer]:
          - /url: "#save-cloud"
      - generic [ref=f1e21]:
        - generic [ref=f1e22]:
          - heading "この端末の保存" [level=2] [ref=f1e23]
          - generic [ref=f1e24]: 冒険の進行
        - paragraph [ref=f1e25]: 探索や戦闘の途中も、この端末の保存から再開できます。ファイルへ退避する内容に認証トークンは含みません。
        - generic [ref=f1e26]:
          - button "この画面の進行を退避" [ref=f1e27] [cursor=pointer]
          - button "最新の端末保存を読み直す" [ref=f1e31] [cursor=pointer]
        - region "端末バックアップ" [ref=f1e35]:
          - heading "端末バックアップ" [level=2] [ref=f1e37]
          - paragraph [ref=f1e38]: 過去の保存版へ戻せます。復元すると、現在の端末保存を保管し、選んだ版の進行へ置き換えます。
          - button "端末バックアップを確認" [ref=f1e39] [cursor=pointer]
        - group [ref=f1e41]:
          - generic "保存ファイル・階層パックの読み込み" [ref=f1e42] [cursor=pointer]
      - generic [ref=f1e43]:
        - heading "クラウド保存" [level=2] [ref=f1e45]
        - status [ref=f1e46]: 同期は未設定です
        - paragraph [ref=f1e47]: 街での成長・装備・資産と、階層主討伐時の進捗を同期します。探索途中の戦闘と未鑑定品は、この端末に残ります。
        - generic [ref=f1e48]:
          - text: 同期サーバー
          - textbox "同期サーバー" [ref=f1e49]:
            - /placeholder: https://save.example.com
            - text: http://127.0.0.1:8787
        - generic [ref=f1e50]:
          - text: 認証トークン
          - textbox "認証トークン" [ref=f1e51]
        - button "接続して同期" [ref=f1e52] [cursor=pointer]
      - generic [ref=f1e54]:
        - button "武具店" [ref=f1e55] [cursor=pointer]
        - button "手帳を開く" [ref=f1e59] [cursor=pointer]
  - status [ref=f1e63]: 第1層のパックを読み込みました
  - contentinfo "主要画面" [ref=f1e64]:
    - button "主街" [ref=f1e65] [cursor=pointer]
    - button "地図" [ref=f1e69] [cursor=pointer]
    - button "探索" [ref=f1e73] [cursor=pointer]
    - button "ソウル" [ref=f1e77] [cursor=pointer]
    - button "手帳" [ref=f1e81] [cursor=pointer]
```

