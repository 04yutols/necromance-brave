import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {loadPersonContract,selectStoryPerson,loadPersonAsset,renderPersonPage,renderDeveloperPeople,personRoot} from './story-person-art.mjs';
const root=fileURLToPath(new URL('../../../../',import.meta.url)),args=process.argv.slice(2);
const valid=args.length===2||args.length===3&&args[2]==='--developer-review'||args.length===4&&args[2]==='--observed-role';
if(!valid||args[0]!=='--output')throw Error('Use --output FRESH [--developer-review | --observed-role ROLE]');
const out=resolve(root,args[1]),sub=relative(join(root,'dist/necromance-verification'),out);if(!sub||sub.startsWith('..'))throw Error('Use fresh dist/necromance-verification output');
const contract=await loadPersonContract(root),load=id=>loadPersonAsset(root,id),dev=args[2]==='--developer-review';
let result,scope;if(dev){result=await renderDeveloperPeople(contract,load);scope='DEVELOPER_ONLY_STORY_SPOILERS';}else{let context=null;if(args[2]==='--observed-role'){const p=contract.people.find(p=>p.role===args[3]);if(!p)throw Error('Unknown declared role');context={phase:'CURRENT_CONFRONTATION',observed:true,storyActor:{origin:p.origin}};}result=await renderPersonPage(selectStoryPerson(context,contract),load);scope=context?'DECLARED_OBSERVED_CONFRONTATION_NOT_REACHED_SAVE':'CONCEALED_NO_PERSON_DISCLOSURE';}
const files=['story-person-art.mjs','render-story-person-study.mjs','story-person-art-contract.json','assets/story-person-v1/generation-record.json'],sha=b=>createHash('sha256').update(b).digest('hex');
const inputSha256=Object.fromEntries(await Promise.all(files.map(async p=>[p,sha(await readFile(root+'/'+personRoot+p))])));
await mkdir(out);await writeFile(join(out,'people-study.html'),result.html);await writeFile(join(out,'inputs.json'),JSON.stringify({scope,rulesetVersion:null,gameRuntimeExecuted:false,normalSaveCreated:false,inputSha256,disclosedAssets:result.assets,htmlSha256:sha(result.html)},null,2)+'\n');console.log(JSON.stringify({output:relative(root,out),scope,disclosedAssets:result.assets.length}));
