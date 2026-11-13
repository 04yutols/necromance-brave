import {readFile,access} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const plan=JSON.parse(await readFile(resolve(root,'docs/design/necromance-reframe/game-cycle-recovery-tasks.json'),'utf8'));
const errors=[];
async function reference(p){
  if(typeof p!=='string'||isAbsolute(p)||p.includes('://')||relative(root,resolve(root,p)).startsWith('..')){errors.push('Invalid repository path: '+p);return;}
  try{await access(resolve(root,p));}catch{errors.push('Missing reference: '+p);}
}
if(plan.schemaVersion!=='1.0.0'||plan.scope!=='GAME_CYCLE_RECOVERY_NOT_GAME_RULESET'||plan.rulesetVersion!==null)errors.push('Invalid plan scope/schema');
const statuses=['NOT_STARTED','IN_PROGRESS','VERIFYING','DONE'];
if(JSON.stringify(plan.statusVocabulary)!==JSON.stringify(statuses))errors.push('Invalid statuses');
for(const k of ['entry','roadmap','nbPlan','assessment'])await reference(plan[k]);
const nb=JSON.parse(await readFile(resolve(root,plan.nbPlan),'utf8'));
const tasks=new Map(),issues=new Set();
for(const t of plan.tasks){
  if(!/^GC-\d{2}$/.test(t.id)||tasks.has(t.id))errors.push('Invalid/duplicate task: '+t.id);
  tasks.set(t.id,t);
  if(!statuses.includes(t.status))errors.push(t.id+': invalid status');
  for(const key of ['dependsOn','nbReferences','issueIds','readFirst','entryPoints','changeScope','deliverables','acceptanceCriteria','verificationCommands','evidence','remaining']){
    if(!Array.isArray(t[key])||t[key].some(v=>typeof v!=='string'||!v)||new Set(t[key]).size!==t[key].length)errors.push(t.id+': invalid '+key);
  }
  for(const key of ['readFirst','entryPoints','changeScope','deliverables','acceptanceCriteria','verificationCommands'])if(!t[key]?.length)errors.push(t.id+': empty '+key);
  for(const p of [...t.readFirst,...t.entryPoints,...t.evidence])await reference(p);
  for(const p of t.changeScope)if(isAbsolute(p)||p.includes('://')||relative(root,resolve(root,p)).startsWith('..'))errors.push(t.id+': invalid change scope');
  for(const id of t.nbReferences)if(!nb.tasks.some(n=>n.id===id))errors.push(t.id+': unknown NB reference '+id);
  for(const id of t.issueIds){if(!/^C(0[1-9]|1[0-9])$/.test(id))errors.push('Invalid issue: '+id);issues.add(id);}
  if(t.status==='DONE'&&(!t.evidence.length||t.remaining.length))errors.push(t.id+': DONE needs evidence and no remaining acceptance work');
}
const active=new Set(),visited=new Set();
function visit(t){
  if(active.has(t.id)){errors.push('Dependency cycle: '+t.id);return;}
  if(visited.has(t.id))return;active.add(t.id);
  for(const id of t.dependsOn){const dep=tasks.get(id);if(!dep)errors.push(t.id+': unknown dependency '+id);else{if(t.status!=='NOT_STARTED'&&dep.status!=='DONE')errors.push(t.id+': unfinished dependency '+id);visit(dep);}}
  active.delete(t.id);visited.add(t.id);
}
for(const t of tasks.values())visit(t);
for(let i=1;i<=19;i++)if(!issues.has('C'+String(i).padStart(2,'0')))errors.push('Unassigned assessment issue: C'+i);
const roadmap=await readFile(resolve(root,plan.roadmap),'utf8');
for(const t of tasks.values())if(!roadmap.includes('| '+t.id+' | '+t.title+' |'))errors.push(t.id+': roadmap title mismatch');
for(const p of ['AGENTS.md','README.md','docs/design/quality-improvement-roadmap.md','docs/design/necromance-reframe/ui-ux-revamp-roadmap.md','docs/design/necromance-reframe/ui-ux-zero-base-redesign-tracker.md'])if(!(await readFile(resolve(root,p),'utf8')).includes('CURRENT_WORK.md'))errors.push('Missing current-work pointer: '+p);
const current=plan.tasks.filter(t=>['IN_PROGRESS','VERIFYING'].includes(t.status)).map(t=>t.id);
if(current.length>1)errors.push('Multiple current recovery tasks');
const ready=plan.tasks.filter(t=>t.status==='NOT_STARTED'&&t.dependsOn.every(id=>tasks.get(id)?.status==='DONE')).map(t=>t.id);
console.log(JSON.stringify({scope:plan.scope,revision:plan.revision,passed:errors.length===0,current,ready,statusCounts:Object.fromEntries(statuses.map(s=>[s,plan.tasks.filter(t=>t.status===s).length])),issueCoverage:issues.size,errors},null,2));
if(errors.length)process.exitCode=1;
