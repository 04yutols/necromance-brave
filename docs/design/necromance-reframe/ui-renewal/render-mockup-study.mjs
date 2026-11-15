import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,relative,join} from 'node:path';
import {createHash} from 'node:crypto';
import {createMockupData} from './mockup-fixture.mjs';

const root=fileURLToPath(new URL('../../../../',import.meta.url)),args=process.argv.slice(2);
if(![2,3].includes(args.length)||args[0]!=='--output'||args.length===3&&args[2]!=='--long-names')throw Error('Use --output dist/necromance-verification/UNIQUE');
const output=resolve(root,args[1]),subpath=relative(join(root,'dist/necromance-verification'),output);
if(!subpath||subpath.startsWith('..'))throw Error('Use a fresh verification directory');
const base=join(root,'docs/design/necromance-reframe/ui-renewal');
const files=['mockup-study.html','mockup-foundation.css','mockup-theme.css','mockup-scenarios.json','mockup-fixture.mjs','mockup-journey-panels.js','mockup-battle-panels.js','mockup-preparation-panels.js','render-mockup-study.mjs','assets/ur05/generation-record.json'];
const inputs=Object.fromEntries(await Promise.all(files.map(async p=>[p,await readFile(join(base,p))])));
const scenarios=JSON.parse(inputs['mockup-scenarios.json']),manifest=JSON.parse(inputs['assets/ur05/generation-record.json']);
if(scenarios.rulesetVersion!==null||scenarios.normalSaveInjectionAllowed!==false||scenarios.screens.length!==16)throw Error('Invalid display scope');
const sha=b=>createHash('sha256').update(b).digest('hex'),assets={},assetHashes={};
for(const entry of manifest.entries){const bytes=await readFile(join(root,entry.output));if(sha(bytes)!==entry.outputSha256)throw Error('Asset hash mismatch: '+entry.id);assets[entry.id]='data:image/png;base64,'+bytes.toString('base64');assetHashes[entry.output]=sha(bytes);}
if(!['hero','form','wolf','outpost','road','forge'].every(k=>assets[k]))throw Error('Missing composition asset');
const fixture=await createMockupData(root,{longNames:args[2]==='--long-names'}),safeJson=v=>JSON.stringify(v).replaceAll('<','\\u003c');
let html=inputs['mockup-study.html'].toString().replace('{{foundation}}',inputs['mockup-foundation.css']).replace('{{theme}}',inputs['mockup-theme.css']).replace('{{journeyPanels}}',inputs['mockup-journey-panels.js']).replace('{{battlePanels}}',inputs['mockup-battle-panels.js']).replace('{{preparationPanels}}',inputs['mockup-preparation-panels.js']).replace('{{scenarios}}',safeJson(scenarios)).replace('{{fixture}}',safeJson(fixture)).replace('{{assets}}',safeJson(assets));
if(fixture.displayVariant.id==='LONG_NAMES')html=html.replace('UR-05 制作中。','長い名称の表示境界見本（到達済みのゲーム進行ではありません）。UR-05 制作中。');
if(html.includes('{{fixture}}'))throw Error('Unresolved template');
const sourcePaths=['packages/cardinal-engine/src/execution/NecromanceEquipmentRules.ts','packages/cardinal-engine/src/execution/NecromanceOpeningRules.ts','packages/core-runtime/src/narrative/NecromanceOpeningRuntime.ts','packages/ui-client/src/necromance/OpeningChoices.ts','packages/core-runtime/src/necromance/NecromanceRuntime.ts','packages/core-runtime/src/necromance/NecromanceResults.ts','packages/core-runtime/src/necromance/NecromanceCombat.ts','packages/core-runtime/src/necromance/NecromanceForm.ts','packages/cardinal-engine/src/execution/NecromanceCombatRules.ts','packages/ui-client/src/renderer/BlackIronArt.ts','packages/ui-client/public/pixel-studio/catalog.json','docs/specs/necromance_story_intent.json'];
const sourceHashes=Object.fromEntries(await Promise.all(sourcePaths.map(async p=>[p,sha(await readFile(join(root,p)))])));
await mkdir(output);await writeFile(join(output,'mockup-study.html'),html);await writeFile(join(output,'fixture.json'),JSON.stringify(fixture,null,2)+'\n');
await writeFile(join(output,'inputs.json'),JSON.stringify({scope:scenarios.scope,rulesetVersion:null,gameRuntimeExecuted:false,normalSaveCreated:false,inputSha256:Object.fromEntries(Object.entries(inputs).map(([p,b])=>[p,sha(b)])),sourceHashes,assetHashes,htmlSha256:sha(html),screenRoles:scenarios.screens.map(s=>s.id),states:scenarios.states,viewports:scenarios.viewports,numericSources:fixture.numericSources,displayVariant:fixture.displayVariant},null,2)+'\n');
console.log(JSON.stringify({output:relative(root,output),screenRoles:scenarios.screens.length,assets:Object.keys(assets).length,scope:scenarios.scope}));
