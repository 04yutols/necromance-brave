export function renderBossTable(tier1) {
 return ['| 層 | 常在効果オペコード | 奥義: 対象 / ヒット | 追加効果 |','| --- | --- | --- | --- |', ...tier1.floors.map(f=>{const b=f.floorBoss,e=b.phase2Ultimate.execution;return `| ${f.floor} | ${JSON.stringify(b.gimmick.opcodes)} | ${e.targetRule} / ${e.hitCount} | ${JSON.stringify(e)} |`;})].join('\n');
}
export function assertBossTable(spec,tier1) {const b='<!-- BEGIN CARDINAL BOSS effects -->',e='<!-- END CARDINAL BOSS effects -->';if(!spec.includes(`${b}\n${renderBossTable(tier1)}\n${e}`)||spec.split(b).length!==2||spec.split(e).length!==2)throw new Error('Boss opcode reference table is stale');}
