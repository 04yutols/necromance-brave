# NB2 実行・監査API

2026-11-05。API 1.0.0。正本はpackages/cardinal-mcp/src/execution/api.tsのEXECUTION_TOOLS。宣言・厳格入力・CLI/stdio/SSE・resourceが同じ実装を呼ぶ。旧NB1の制作APIと固定authoring 1.0.0のsource digestを保つため、独立した実行入口を追加した。

入口は`node packages/cardinal-mcp/dist/execution/index.js`（stdio）、`--sse 0`（localhostの空きport）、`--list-tools`、`--list-resources`、`--resource URI`、`--call NAME JSON`。旧index.jsは旧契約/静的制作に限定した以前の能力宣言を保持する。新Runtimeを旧四人模擬戦へ転送しない。

4ツールは対応範囲の取得、保存チェックポイントの正規再生、同じ自律関数による純粋な予測、新RuntimeのSMOKE/FULL監査。全入力はapiVersion 1.0.0と宣言された全必須項目だけを受理する。監査は対応済み実行版を明示し、SMOKEは10試行、FULLは1,000試行と別枠の戦術比較を行う。SMOKEを完了ゲートへ使わない。予測/再生は保存やPRNGを変更しない。制作パック、旧保存、未知版、不正IDや改変された状態を推測受理しない。

構造化出力とtext JSONを一致させ、エラーはcode/severity/path/ruleId/relatedIds/message/repairHintで返す。CLIは非ゼロ、MCPはisError。対応範囲と監査契約はcardinal://necromance-execution/v1/capabilitiesおよびaudit-contractで公開する。世界/正式物語/UI/実機/クラウドは未対応。

FULLは同一条件の再実行と比較を含み、既定の60秒を超える場合がある。SDK呼出しはRequestOptionsのtimeoutを300000ms以上に明示する。応答は要約/各試行指標/traceDigestであり、完全操作列は専用監査スクリプトの新規artifactに保存する。公開した結果の編集で正規能力宣言や監査基準を変更できないよう、返却時にコピーする。
