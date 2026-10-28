import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {GameRuntime,createGameSave,GameSaveStore,MemorySaveAdapter} from '../packages/core-runtime/dist/index.js';
import {CardinalTownEconomyGenerator,HybridCardinalTextProvider,SeededPRNG,MASTER_PROVENANCE} from '../packages/cardinal-engine/dist/index.js';
import {callCardinalTool} from '../packages/cardinal-mcp/dist/index.js';
let checkedTexts=0;const phases=[],largeSaves=[],sourceSha256={};
for(const path of ['packages/cardinal-engine/src/text/HybridCardinalTextProvider.ts','packages/core-runtime/src/narrative/NarrativeRuntime.ts','packages/core-runtime/src/GameRuntime.ts','packages/core-runtime/src/store/GameSaveStore.ts','packages/core-runtime/src/cloud/CloudCheckpoint.ts','packages/cardinal-mcp/src/toolDefinitions.ts','packages/ui-client/src/main.ts'])sourceSha256[path]=createHash('sha256').update(await readFile(path)).digest('hex');
for(let floor=1;floor<=100;floor++){
 const save=createGameSave(130000+floor);save.profile.currentActiveFloor=floor;save.profile.highestFloorReached=100;save.inventory.playerEquippedWeapon=CardinalTownEconomyGenerator.generateTownMarketAndRecipes(floor,0,42).stock[0];if(floor===100)save.floors[99].bossRoomState=2;
 const g=new GameRuntime(save),before=g.random.getState();
 const texts=[g.narrative.arrival(),g.narrative.outpost(),g.narrative.sealed(),g.narrative.bossOpening(),g.narrative.phase2(),g.narrative.monolith('AUDIT_NODE_'+floor),...['DPS','TANK','HEAL'].map(r=>g.narrative.dialogue(r)),g.narrative.weaponLore(g.save.inventory.playerEquippedWeapon.id),g.narrative.victory()];
 for(const text of texts){const result=await callCardinalTool('cardinal_validate_narrative_and_script',{floor,textPayload:text});if(!result.valid||/\{[a-z_]+\}/.test(text))throw new Error('Narrative validation failed at '+floor);checkedTexts++;}
 if(g.random.getState()!==before)throw new Error('Narrative consumed game RNG');
 const p=new HybridCardinalTextProvider(),rng=new SeededPRNG(floor);rng.nextFloat=()=>0;const dialogue=p.allyDialogue('DPS',g.textContext(),rng,floor===100),hasSpire=/天空の巨塔|青き天蓋|白き螺旋/.test(dialogue);if(floor<50&&hasSpire||floor>=50&&!hasSpire)throw new Error('Spire phase leakage');phases.push({floor,forcedLoreDialogue:hasSpire});
}
if(process.argv.includes('--include-private'))for(const account of [123,404,2026]){
 const raw=await readFile(`.local/audit/natural-authority-${account}.json`),save=JSON.parse(raw).save,original=JSON.stringify(save),store=new GameSaveStore(new MemorySaveAdapter({contents:{data:save,backups:[],cloud:{}},archives:[]}));
 const loaded=await store.load();if(JSON.stringify(loaded)!==original)throw new Error('Legacy load mutated the world');const game=new GameRuntime(loaded,store);await game.persist();if(JSON.stringify(await store.load())!==original)throw new Error('Legacy persistence changed the world');
 largeSaves.push({account,sourceSha256:createHash('sha256').update(raw).digest('hex'),bytes:Buffer.byteLength(original),exactRoundTrip:true,narrativeStateManufactured:game.save.profile.narrative!==undefined});if(game.save.profile.narrative!==undefined)throw new Error('Legacy story state manufactured at load');
}
await writeFile('docs/verification/int03-narrative-integration-audit.json',JSON.stringify({date:'2026-10-28',passed:true,masterDataDigest:MASTER_PROVENANCE.masterDataDigest,sourceSha256,scope:'Text generation/validation fixtures and optional legacy save round trips; not a natural-growth time study',checkedTexts,gameRngUnchanged:true,phases,largeSaves},null,2)+'\n');console.log(JSON.stringify({passed:true,checkedTexts,largeSaves:largeSaves.length}));
