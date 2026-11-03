# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: progression-device.spec.ts >> registration to real combat, return and reload preserves save at 320
- Location: tests/progression-device.spec.ts:13:50

# Error details

```
Test timeout of 150000ms exceeded.
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - banner [ref=e3]:
    - generic [ref=e4]: 第1層 / 自由都市はじまりの街
    - generic [ref=e5]: 175 Col
    - button "実進行の計測記録を開く" [disabled] [ref=e6]: 計測
  - main "冒険画面" [ref=e7]:
    - generic [ref=e8]:
      - generic [ref=e9]:
        - generic [ref=e10]:
          - text: 第1層 / 冒険の成果
          - heading "街へ帰還" [level=1] [ref=e11]
          - paragraph [ref=e12]: 自由都市はじまりの街
          - generic [ref=e13]: 四人のHP/SPが回復しました
        - figure [ref=e15]
      - region "持ち帰った成果" [ref=e17]:
        - generic [ref=e18]:
          - generic [ref=e19]: 持ち帰ったCol
          - generic [ref=e20]: 175 Col
        - generic [ref=e21]:
          - generic [ref=e22]: 鑑定した武具
          - generic [ref=e23]: 1点
      - region "次の支度" [ref=e24]:
        - heading "次の支度" [level=2] [ref=e26]
        - generic [ref=e27]:
          - button "装備を比較" [ref=e28] [cursor=pointer]
          - button "補給する" [ref=e32] [cursor=pointer]
          - button "主街へ" [ref=e36] [cursor=pointer]
      - group [ref=e40]:
        - generic "鑑定された武具 1点" [ref=e41] [cursor=pointer]:
          - text: 鑑定された武具
          - generic [ref=e42]: 1点
      - generic [ref=e43]:
        - heading "持ち帰った鉱石" [level=2] [ref=e45]
        - generic [ref=e46]:
          - generic [ref=e47]:
            - term [ref=e48]: 低級
            - definition [ref=e49]: "4"
          - generic [ref=e50]:
            - term [ref=e51]: 中級
            - definition [ref=e52]: "0"
          - generic [ref=e53]:
            - term [ref=e54]: 上級
            - definition [ref=e55]: "0"
      - group [ref=e56]:
        - generic "仲間の整備 3人に変化" [ref=e57] [cursor=pointer]:
          - text: 仲間の整備
          - generic [ref=e58]: 3人に変化
      - group [ref=e59]:
        - generic "探索の進展 1地点を開拓" [ref=e60] [cursor=pointer]:
          - text: 探索の進展
          - generic [ref=e61]: 1地点を開拓
  - status [ref=e62]: ユルインが両手大槌・精製をオシアンへ譲渡 / ユルインが細剣・標準 +1を装備 / オシアンが両手大槌・精製 +3を装備
  - contentinfo "主要画面" [ref=e63]:
    - button "主街" [ref=e64] [cursor=pointer]
    - button "地図" [ref=e68] [cursor=pointer]
    - button "探索" [ref=e72] [cursor=pointer]
    - button "ソウル" [ref=e76] [cursor=pointer]
    - button "手帳" [ref=e80] [cursor=pointer]
```
