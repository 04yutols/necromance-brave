import {readFile,writeFile,access} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const planPath='docs/design/necromance-reframe/ui-renewal-tasks.json';
const errors=[];
const args=process.argv.slice(2);
if(args.length>1||args.some(arg=>arg!=='--write-progress'))throw new Error('Use no arguments or --write-progress');
const progressPath='docs/design/necromance-reframe/ui-renewal-progress.md';
const read=async path=>readFile(resolve(root,path),'utf8');
const json=async path=>JSON.parse(await read(path));
const local=path=>typeof path==='string'&&path.length>0&&!isAbsolute(path)&&!path.includes('://')&&!relative(root,resolve(root,path)).startsWith('..');
async function reference(path){
  if(!local(path)){errors.push('Invalid local reference: '+path);return;}
  try{await access(resolve(root,path));}catch{errors.push('Missing reference: '+path);}
}
const plan=await json(planPath);
if(plan.schemaVersion!=='1.0.0'||plan.scope!=='WHOLE_GAME_UI_RENEWAL_NOT_GAME_RULESET_OR_RELEASE_GATE'||plan.rulesetVersion!==null)errors.push('Invalid plan schema/scope/ruleset');
const states=['NOT_STARTED','IN_PROGRESS','VERIFYING','DONE'];
if(JSON.stringify(plan.statusVocabulary)!==JSON.stringify(states))errors.push('Invalid status vocabulary');
for(const key of ['entry','roadmap','nbPlan','gcPlan','rubric','screenInventory','referenceCatalog'])await reference(plan[key]);
const expectedTasks=Array.from({length:16},(_,i)=>'UR-'+String(i).padStart(2,'0'));
const expectedScreens=Array.from({length:16},(_,i)=>'S'+String(i+1).padStart(2,'0'));
if(JSON.stringify(plan.tasks?.map(t=>t.id))!==JSON.stringify(expectedTasks))errors.push('Task IDs/order must cover UR-00 through UR-15');
if(JSON.stringify(plan.screens?.map(s=>s.id))!==JSON.stringify(expectedScreens))errors.push('Screen roles must cover S01 through S16');
const tasks=new Map((plan.tasks??[]).map(t=>[t.id,t]));
for(const task of tasks.values()){
  if(!task.title||!task.nextAction||!states.includes(task.status))errors.push(task.id+': missing title/action or invalid state');
  for(const key of ['dependsOn','screens','readFirst','entryPoints','changeScope','deliverables','acceptanceCriteria','verificationCommands','evidence','remaining']){
    const value=task[key];
    if(!Array.isArray(value)||value.some(v=>typeof v!=='string'||!v)||new Set(value).size!==value.length)errors.push(task.id+': invalid '+key);
  }
  for(const key of ['screens','readFirst','entryPoints','changeScope','deliverables','acceptanceCriteria','verificationCommands'])if(!task[key]?.length)errors.push(task.id+': empty '+key);
  for(const path of [...task.readFirst,...task.entryPoints,...task.evidence])await reference(path);
  for(const path of task.changeScope)if(!local(path))errors.push(task.id+': invalid scope '+path);
  for(const id of task.screens)if(!expectedScreens.includes(id))errors.push(task.id+': unknown screen '+id);
  if(task.status==='DONE'&&(!task.evidence.length||task.remaining.length))errors.push(task.id+': DONE requires evidence and no remaining work');
  if(task.status==='VERIFYING'&&(!task.evidence.length||!task.remaining.length))errors.push(task.id+': VERIFYING requires evidence and explicit pending verification');
  for(const id of task.dependsOn){
    const dep=tasks.get(id);
    if(!dep)errors.push(task.id+': unknown dependency '+id);
    else if(task.status!=='NOT_STARTED'&&dep.status!=='DONE')errors.push(task.id+': unfinished dependency '+id);
  }
}
const active=new Set(),visited=new Set();
function visit(id){
  if(active.has(id)){errors.push('Dependency cycle: '+id);return;}
  if(visited.has(id))return;
  active.add(id);for(const dep of tasks.get(id)?.dependsOn??[])visit(dep);active.delete(id);visited.add(id);
}
for(const id of tasks.keys())visit(id);
const inventory=await read(plan.screenInventory),roadmap=await read(plan.roadmap);
for(const screen of plan.screens){
  if(!screen.title||!screen.implementationTasks?.length)errors.push(screen.id+': missing title/implementation owner');
  if(!inventory.includes('| '+screen.id+' | '+screen.title+' |'))errors.push(screen.id+': screen inventory mismatch');
  for(const id of screen.implementationTasks??[])if(!tasks.has(id)||!tasks.get(id).screens.includes(screen.id))errors.push(screen.id+': invalid implementation owner '+id);
}
for(const t of tasks.values())if(!roadmap.includes('| '+t.id+' | '+t.title+' |'))errors.push(t.id+': roadmap mismatch');
const current=plan.tasks.filter(t=>['IN_PROGRESS','VERIFYING'].includes(t.status));
if(current.length>1)errors.push('Multiple active renewal tasks');
const ready=plan.tasks.filter(t=>t.status==='NOT_STARTED'&&t.dependsOn.every(id=>tasks.get(id)?.status==='DONE'));
if(!current.length&&ready.length)errors.push('Ready work exists but no active task');
const quality=plan.qualityEvaluation;
if(quality.targetScore!==100||quality.gameGate!=='NOT_READY'||!Array.isArray(quality.evidence))errors.push('Invalid quality target/game gate');
if(quality.status==='NOT_EVALUATED'&&quality.score!==null)errors.push('Unevaluated quality must keep null score');
if(quality.status!=='NOT_EVALUATED'){
  if(quality.status!=='EVALUATED'||!Number.isFinite(quality.score)||quality.score<0||quality.score>100||!quality.evidence.length)errors.push('Evaluated score needs bounded value and review evidence');
  for(const path of quality.evidence)await reference(path);
}
for(const path of ['CURRENT_WORK.md','AGENTS.md','README.md','docs/design/quality-improvement-roadmap.md']){
  const text=await read(path);
  if(!text.includes('ui-renewal-roadmap.md'))errors.push('Missing latest-roadmap pointer: '+path);
}
const entry=await read(plan.entry);
if(!entry.includes('ui-renewal-tasks.json')||!entry.includes('validate-ui-renewal-plan.mjs'))errors.push('Entry must point at current JSON and validator');
const gc=await json(plan.gcPlan);
if(gc.uiPriority!=='SUPPORTING_REPAIR_BASELINE'||gc.latestUiRoadmap!==plan.roadmap)errors.push('GC must identify supporting baseline and latest UI roadmap');
const catalog=await json(plan.referenceCatalog);
const sourceIds=new Set();
for(const source of catalog.sources??[]){
  if(sourceIds.has(source.id)||!/^https:\/\//.test(source.url)||!source.evidenceLevel||!source.checkedAt||!source.verifiedFacts?.length||!source.unverified?.length)errors.push('Incomplete reference: '+source.id);
  sourceIds.add(source.id);
}
if(sourceIds.size<3)errors.push('At least three reference candidates required');
if(tasks.get('UR-01')?.status==='DONE'){
  const observationsPath='docs/design/necromance-reframe/ui-renewal/reference-observations.json';
  const observations=await json(observationsPath);
  const index=new Map(observations.observations.map(o=>[o.id,o]));
  if(index.size!==observations.observations.length||observations.handsOnGameOperation!==false)errors.push('Research must keep unique observations and separate hands-on scope');
  const sampled=catalog.sources.filter(s=>s.evidenceLevel==='OFFICIAL_VIDEO_SAMPLES_OBSERVED');
  if(sampled.length<3)errors.push('Completed research requires at least three visually sampled official videos');
  for(const source of sampled){
    const market=source.marketSignal;
    if(!market||!['sourceUrl','checkedAt','period','region','platform','metric','notEquivalentTo'].every(k=>typeof market[k]==='string'&&market[k]))errors.push('Missing dated market signal: '+source.id);
    const sequence=observations.sequences.find(s=>s.referenceId===source.id);
    if(!sequence||sequence.observationIds.length<2){errors.push('Missing sampled sequence: '+source.id);continue;}
    let previous=-1;
    for(const id of sequence.observationIds){const item=index.get(id);if(!item||item.referenceId!==source.id||!Number.isFinite(item.observedTimeSeconds)||item.observedTimeSeconds<=previous||!item.versionScope||!item.observed||!item.designInference)errors.push('Incomplete/nonchronological visual observation: '+id);previous=item?.observedTimeSeconds??previous;}
  }
  if(JSON.stringify(observations.roleMapping.map(m=>m.screenId))!==JSON.stringify(expectedScreens))errors.push('Research mapping must cover all 16 roles');
  for(const map of observations.roleMapping){if(!map.reason||!['STRUCTURAL_ADAPTATION','INDEPENDENT_CANONICAL_CONTRACT'].includes(map.policy)||map.observationIds.some(id=>!index.has(id)))errors.push('Invalid reference role mapping: '+map.screenId);}
  for(const path of [observationsPath,'docs/design/necromance-reframe/ui-renewal/portrait-options.md'])await reference(path);
}
if(tasks.get('UR-02')?.evidence.includes('docs/design/necromance-reframe/ui-renewal/screen-contracts.json')){
  const contract=await json('docs/design/necromance-reframe/ui-renewal/screen-contracts.json');
  if(contract.rulesetVersion!==null||contract.normalSaveInjectionAllowed!==false||JSON.stringify(contract.screens.map(s=>s.id))!==JSON.stringify(expectedScreens))errors.push('Invalid screen design scope or coverage');
  const runtime=await read('packages/core-runtime/src/necromance/NecromanceRuntime.ts');
  const operations=new Set([...runtime.matchAll(/\b([A-Z][A-Z0-9_]+): \[/g)].map(m=>m[1]));
  for(const screen of contract.screens){
    for(const key of ['entryFrom','closeTo','persistence','states','sourcePaths'])if(!Array.isArray(screen[key])||!screen[key].length)errors.push(screen.id+': missing design '+key);
    for(const key of ['selection','commitBoundary','returnContext'])if(!screen[key])errors.push(screen.id+': missing '+key);
    for(const id of [...screen.entryFrom,...screen.closeTo])if(id!=='SYSTEM'&&!expectedScreens.includes(id))errors.push(screen.id+': unknown design destination '+id);
    for(const op of screen.runtimeOperations)if(!operations.has(op)||op.startsWith('AUDIT_'))errors.push(screen.id+': unknown/audit operation '+op);
    for(const path of screen.sourcePaths)await reference(path);
    if(screen.implementation!=='NOT_IMPLEMENTED_NEW_UI')errors.push(screen.id+': design cannot claim implemented UI');
  }
}
if(tasks.get('UR-04')?.status==='DONE'){
  const base='docs/design/necromance-reframe/ui-renewal/';
  const flows=await json(base+'wireframe-flows.json'),wires=await json(base+'wireframe-contracts.json');
  if(flows.rulesetVersion!==null||flows.normalSaveInjectionAllowed!==false||flows.commandExecution!==false)errors.push('Wireframe flows cannot issue a game version/save/command');
  if(JSON.stringify(wires.screens.map(s=>s.id))!==JSON.stringify(expectedScreens)||JSON.stringify(wires.viewports)!==JSON.stringify([{width:320,height:568},{width:390,height:844}]))errors.push('Wireframe roles or dimensions differ');
  const views=new Set(flows.views.map(v=>v.id));
  const special=new Set(['BASE','COMMIT','DEPARTURE','HISTORY','ORIGIN','NONE']);
  const runtime=await read('packages/core-runtime/src/necromance/NecromanceRuntime.ts');
  const operations=new Set([...runtime.matchAll(/\b([A-Z][A-Z0-9_]+): \[/g)].map(m=>m[1]));
  if(views.size!==flows.views.length||!flows.journeys?.length)errors.push('Duplicate wireframe view or missing journey');
  for(const view of flows.views){
    if(!expectedScreens.includes(view.role)||!view.title||!view.rows?.length||!view.actions?.length||!view.boundary)errors.push('Incomplete wireframe view: '+view.id);
    for(const op of view.commitOps??[])if(!operations.has(op)||op.startsWith('AUDIT_'))errors.push('Invalid wireframe operation: '+op);
    for(const action of view.actions??[]){
      if(!special.has(action.to)&&!views.has(action.to)&&!expectedScreens.some(s=>'ROLE:'+s===action.to))errors.push('Unknown wireframe destination: '+action.to);
      if(action.operation&&!(view.commitOps??[]).includes(action.operation))errors.push('Wireframe action outside declared boundary: '+view.id);
    }
  }
  for(const journey of flows.journeys??[])if(journey.views.some(id=>!views.has(id))||!operations.has(journey.commit)||!journey.invariant)errors.push('Invalid wireframe journey: '+journey.id);
  for(const screen of wires.screens)if(wires.states.some(state=>!screen.stateNotes[state]))errors.push('Incomplete wireframe states: '+screen.id);
  for(const path of ['wireframe-flows.json','wireframe-review.md','mockup-brief.md','mockup-foundation.css'])await reference(base+path);
}
const shortPath=path=>path.replace('docs/design/necromance-reframe/','');
const progress=[
  '# 全画面刷新の進捗（自動生成）','',
  '状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。',
  '', '計画版: `'+plan.revision+'`。品質点: '+(quality.score===null?'未採点':quality.score+'/100')+'。目標100点。gameゲート: '+quality.gameGate+'。',
  '', '[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)',
  '', '| ID | 作業 | 状態 | 依存 |','| --- | --- | --- | --- |',
  ...plan.tasks.map(t=>'| '+t.id+' | '+t.title+' | '+t.status+' | '+(t.dependsOn.join(', ')||'なし')+' |'),
  '', '## 現在の作業と次の行動', '',
  ...current.flatMap(t=>['**'+t.id+' '+t.title+'**','',t.nextAction,'','残件:','',...t.remaining.map(r=>'- '+r),'','成果・作業記録:','',...t.evidence.map(path=>'- ['+shortPath(path)+']('+shortPath(path)+')'),'']),
  '## 判定の範囲','',
  'DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。',''
].join('\n');
if(args.includes('--write-progress'))await writeFile(resolve(root,progressPath),progress);
try{if(await read(progressPath)!==progress)errors.push('Stale progress view: regenerate with --write-progress');}catch{errors.push('Missing generated progress view');}
const registry=await json('docs/specs/necromance_provenance_registry.json');
for(const path of ['docs/design/necromance-reframe/ui-renewal/reference-observations.json','docs/design/necromance-reframe/ui-renewal/portrait-options.md','docs/design/necromance-reframe/ui-renewal/interaction-architecture.md','docs/design/necromance-reframe/ui-renewal/screen-contracts.json',progressPath,planPath,plan.roadmap,plan.rubric,plan.screenInventory,plan.referenceCatalog,'docs/design/necromance-reframe/ui-renewal/decisions.md','docs/design/necromance-reframe/ui-renewal/reference-study.md'])if(!registry.documents.includes(path))errors.push('Unregistered design authority: '+path);
if(!registry.buildInputs.includes('docs/design/necromance-reframe/validate-ui-renewal-plan.mjs'))errors.push('Unregistered validator');
if(tasks.get('UR-04')?.status==='DONE')for(const path of ['wireframe-flows.json','wireframe-contracts.json','wireframe-study.html','wireframe-review.md','mockup-brief.md','mockup-foundation.css'])if(!registry.documents.includes('docs/design/necromance-reframe/ui-renewal/'+path))errors.push('Unregistered wireframe authority: '+path);
console.log(JSON.stringify({scope:plan.scope,revision:plan.revision,passed:!errors.length,taskCount:tasks.size,screenRoles:plan.screens.length,current:current.map(t=>({id:t.id,title:t.title,status:t.status,nextAction:t.nextAction})),ready:ready.map(t=>t.id),statusCounts:Object.fromEntries(states.map(s=>[s,plan.tasks.filter(t=>t.status===s).length])),quality:plan.qualityEvaluation,errors},null,2));
if(errors.length)process.exitCode=1;
