import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
export const lock = JSON.parse(await readFile(new URL('../package-lock.json',import.meta.url)));
export const dependencies = Object.entries(lock.packages).filter(([path,meta])=>path.includes('node_modules/')&&!meta.link).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([path,meta])=>({path,name:path.split('node_modules/').at(-1),version:meta.version,license:meta.license,dev:!!meta.dev,optional:!!meta.optional}));
if (dependencies.some(d=>!d.license)) throw new Error('A locked dependency has no declared license; inspect its source before packaging');
const text = '# 固定依存のライセンス一覧\n\npackage-lock.jsonから生成。宣言されたライセンスと開発用・任意依存の区分を記録する。全項目をUIへ含めるという意味ではない。独自部分の権利留保は [LICENSE.md](../LICENSE.md)、配布物と原文同梱は [配布範囲](RELEASE_SCOPE.md) を参照。\n\n| パッケージ | 固定版 | 宣言 | 区分 |\n| --- | --- | --- | --- |\n'+dependencies.map(d=>`| ${d.name} | ${d.version} | ${d.license} | ${d.dev?'開発用':'通常'}${d.optional?'・任意':''} |`).join('\n')+'\n';
const target = new URL('../docs/THIRD_PARTY_DEPENDENCIES.md',import.meta.url);
if(process.argv[1]===fileURLToPath(import.meta.url)){
if(process.argv.includes('--check')){if(await readFile(target,'utf8')!==text)throw new Error('Dependency notices are stale; run npm run notices');}
else await writeFile(target,text);
}
