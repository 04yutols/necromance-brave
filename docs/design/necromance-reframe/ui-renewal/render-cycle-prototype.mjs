import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve,relative,join} from 'node:path';
import {createRequire} from 'node:module';
import {NECROMANCE_EQUIPMENT_VERSION} from '../../../../packages/cardinal-engine/dist/index.js';
import {sha,preflight,buildGraph} from '../../../../scripts/lib/necromance-provenance.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url)),args=process.argv.slice(2),base='docs/design/necromance-reframe/ui-renewal/';
if (args[0] !== '--output' || !args[1] || (args.length !== 2 && !(args.length === 3 && ['--cycle-regression','--page-regression'].includes(args[2])))) {
 throw Error('Use --output dist/necromance-verification/FRESH [--cycle-regression|--page-regression]');
}
const entryMode = args[2] === '--cycle-regression' ? 'cycle' : 'title';
const defaultOpeningStyle = args[2] ? 'pages' : 'scene';
const autoRecoverAtBase = !args[2];
const out=resolve(root,args[1]),sub=relative(join(root,'dist/necromance-verification'),out);if(!sub||sub.startsWith('..'))throw Error('FRESH_VERIFICATION_OUTPUT_REQUIRED');
await preflight(root);
const req=createRequire(join(root,'packages/ui-client/package.json')),{build}=await import(pathToFileURL(req.resolve('vite')).href);
const bundle=await build({configFile:false,root,logLevel:'warn',build:{write:false,minify:false,lib:{entry:join(root,base+'prototype-cycle-client.mjs'),name:'NecromanceCyclePrototype',formats:['iife']}}});
const chunks=bundle.output||bundle[0]?.output,code=chunks.find(c=>c.type==='chunk').code;
const images={},imageHashes={};
const old=JSON.parse(await readFile(join(root,base+'assets/ur05/generation-record.json'))),current=JSON.parse(await readFile(join(root,base+'assets/ur05-v2/generation-record.json')));
for(const entry of [...old.entries.filter(e=>['outpost','road','forge','wolf'].includes(e.id)),...current.entries.filter(e=>['hero-normal-base','shell-states','wisp-states','supply-crew'].includes(e.id))]){
 const bytes=await readFile(join(root,entry.output));if(sha(bytes)!==entry.outputSha256)throw Error('Asset drift: '+entry.id);images[entry.id]='data:image/png;base64,'+bytes.toString('base64');imageHashes[entry.output]=sha(bytes);
}
for(const kind of ['shell','wisp']){const e=current.entries.find(e=>e.id===kind+'-states'),[w,h]=e.outputDimensions;for(const state of ['live','bound']){const [x,y,rw,rh]=e.frames[state],svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}" viewBox="${x} ${y} ${rw} ${rh}"><image href="${images[e.id]}" width="${w}" height="${h}"/></svg>`;images[kind+'-'+state]='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');}delete images[e.id];}
const hero=current.entries.find(e=>e.id==='hero-normal-base'),css=await readFile(join(root,base+'prototype-cycle.css'),'utf8'),safe=v=>JSON.stringify(v).replaceAll('<','\\u003c');
const graph=await buildGraph(root);
const buildMetadata={entryMode,defaultOpeningStyle,autoRecoverAtBase,runtimeVersion:NECROMANCE_EQUIPMENT_VERSION,bundleSha256:sha(code),productionSourceDigest:graph.productionSourceDigest,componentDigests:Object.fromEntries(Object.entries(graph.components).map(([k,v])=>[k,v.digest||v.masterDataDigest]))};
const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ネクロマンスブレイブ 開発用操作試作</title><style>${css}</style><body><div class="prototype-layout"><aside class="prototype-review"><h1>冒険一周の操作試作</h1><details><summary>開発用の操作試作・条件</summary><p>採用した完成見本を一時メモリの正規Runtimeで操作します。通常のセーブ・実績は作りません。再読込で最初に戻ります。</p><p>内部の規則・正本を含む開発資料です。商品版の公開・物語の開示許可・品質合格ではありません。</p><label>試作条件<select id="prototype-roster"><option value="0">初期条件・所持0体</option><option value="1">準備済み・所持1体</option><option value="3">準備済み・所持3体</option><option value="12">準備済み・所持12体</option></select></label><label>序章の表示<select id="prototype-opening-style"><option value="scene"${defaultOpeningStyle==='scene'?' selected':''}>拠点の会話</option><option value="pages"${defaultOpeningStyle==='pages'?' selected':''}>ページ式</option></select></label><label>再現用seed<input id="prototype-seed" type="number" min="0" max="4294967295" value="7"></label><p>所持0体は序章から始まります。準備済み条件では目的確認・戦闘・獲得・帰還・回復を済ませた状態から拠点を確認できます。</p><button id="prototype-reset">この条件で最初から試す</button><label>文字<select id="prototype-scale"><option value="1">100%</option><option value="2">200%</option></select></label><button id="prototype-export">試作の入力記録を書き出す</button><p id="prototype-status" aria-live="polite"></p></details></aside><div class="cycle-frame" id="prototype-frame"><p>操作試作を読み込んでいます。</p></div></div><noscript>JavaScriptを有効にすると試作を操作できます。</noscript><script id="prototype-build" type="application/json">${safe(buildMetadata)}</script><script id="prototype-assets" type="application/json">${safe({images,hero:{width:hero.outputDimensions[0],height:hero.outputDimensions[1],weaponSocket:hero.weaponSocket}})}</script><script>${code.replaceAll('</script','<\\/script')}</script></body></html>`;
const sourcePaths=[base+'prototype-navigation.mjs',base+'prototype-world-panels.mjs',base+'prototype-progression.mjs',base+'prototype-progression-panels.mjs','packages/ui-client/src/necromance/OpeningChoices.ts',base+'prototype-cycle-session.mjs',base+'prototype-cycle-client.mjs',base+'prototype-cycle.css',base+'render-cycle-prototype.mjs',base+'assets/ur05/generation-record.json',base+'assets/ur05-v2/generation-record.json','packages/ui-client/src/renderer/BlackIronArt.ts'];
const sourceHashes=Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,sha(await readFile(join(root,p)))])));
await mkdir(out);await writeFile(join(out,'cycle-prototype.html'),html);await writeFile(join(out,'inputs.json'),JSON.stringify({scope:'DEVELOPER_ISOLATED_MEMORY_RUNTIME_PROTOTYPE_NOT_NORMAL_SAVE_OR_RELEASE',entryMode,defaultOpeningStyle,autoRecoverAtBase,rulesetVersion:null,runtimeVersion:NECROMANCE_EQUIPMENT_VERSION,gameRuntimeExecuted:false,normalSaveCreated:false,persistenceConnected:false,sourceHashes,imageHashes,productionSourceDigest:graph.productionSourceDigest,componentDigests:Object.fromEntries(Object.entries(graph.components).map(([k,v])=>[k,v.digest||v.masterDataDigest])),bundleSha256:sha(code),htmlSha256:sha(html),htmlBytes:Buffer.byteLength(html),buildDoesNotExecuteGame:true},null,2)+'\n');
console.log(JSON.stringify({passed:true,output:relative(root,out),htmlBytes:Buffer.byteLength(html),persistenceConnected:false}));
