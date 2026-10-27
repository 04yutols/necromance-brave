import {writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CardinalFloorQuestGenerator as Campaign,CardinalFloorScaler as Scale,CardinalProgressionRules as Growth,CardinalTownEconomyGenerator as Market,CardinalEconomyRules as Economy,CardinalSwordSkillRules as Skills,CardinalSkillMasteryRules as Mastery,MASTER_PROVENANCE,SPOTS,HybridCardinalTextProvider} from '../packages/cardinal-engine/dist/index.js';
import {createGameSave,GameRuntime,BlacksmithAndSoulLabEngine as Forge,MemorySaveAdapter,GameSaveStore,AuthorityTrialManager} from '../packages/core-runtime/dist/index.js';
import {requireMasterIntegrity} from './lib/require-master-integrity.mjs';
requireMasterIntegrity();
const campaign=process.env.GROWTH_CAMPAIGN==='1';
const account=Number(process.env.GROWTH_ACCOUNT??123),end=Number(process.env.GROWTH_FLOORS??100);
if(!Number.isSafeInteger(account)||account<0||!Number.isSafeInteger(end)||end<1||end>100)throw new Error('Invalid growth audit arguments');
const suffix=process.env.GROWTH_SUFFIX??'';if(suffix&&!/^[A-Za-z0-9_-]{1,40}$/.test(suffix))throw new Error('Invalid growth report suffix');
const writeCheckpoints=process.env.GROWTH_CHECKPOINTS!=='0';if(!writeCheckpoints&&!suffix)throw new Error('Checkpoint-free verification requires a suffix');
const adapter=new MemorySaveAdapter(),store=new GameSaveStore(adapter);let game=new GameRuntime(createGameSave(account,undefined,{campaign}),store);
const rows=[],checkpoints=[],battles=[],purchases=[],oreConversions=[],replays=[];let trips=0,nodes=0,actions=0,totalWins=0,totalDefeats=0,totalEscapes=0,operations=0;
const held=new WeakSet();let currentBranch='MAIN';const metrics={MAIN:{decisions:0,nodes:0,trips:0,questReports:0},PRE_SEAL_REFERENCE:{decisions:0,nodes:0,trips:0,questReports:0}};
function reportQuests(){if(campaign)for(let i=0;i<24;i++){const ready=game.quests.views().find(q=>q.ready);if(!ready)break;game.claimQuest(ready.id);metrics[currentBranch].questReports++;}}
function prepare(){
 const g=game,save=g.save,inv=save.inventory;if(!g.atTown||g.combat)throw new Error('Preparation requires town');
 while(save.profile.unallocatedStatPoints>0){const order=['AGI','STR','VIT','AGI','STR','VIT','DEX'];const key=order[(save.profile.unallocatedStatPoints-1)%order.length];g.allocateStat(key);}
 g.progression.sellMap();reportQuests();const already=inv.playerWallet.col;assertFiniteAssets();
 const reserve={col:0,lowOre:0,midOre:0};if(campaign)for(const q of g.quests.views())if(q.requiredForBoss&&!q.claimed)for(const o of q.objectives)if(o.kind==='DELIVERY')for(const k of Object.keys(reserve))reserve[k]+=o[k];
 const desiredPlus=campaign?g.quests.definitions().flatMap(q=>q.requiredForBoss?q.objectives:[]).filter(o=>o.kind==='WEAPON').reduce((n,o)=>Math.max(n,o.required),0):0;
 const contemporary=w=>w.floor>=Math.max(1,g.floor-(w.rarity==='FLOOR_UNIQUE'?Campaign.rules.weaponLife.unique:Campaign.rules.weaponLife.normal));
 const needsQuestWeapon=campaign&&g.quests.views().some(q=>q.requiredForBoss&&!q.claimed&&q.objectives.some(o=>o.kind==='WEAPON'&&g.quests.progress(o).value<o.required));
 const current=inv.playerEquippedWeapon;
 const goal=needsQuestWeapon?g.ownedPlayerWeapons().filter(w=>w.weaponType===current.weaponType&&contemporary(w)&&w.maxPlusLevel>=desiredPlus).sort((a,b)=>b.plusLevel-a.plusLevel||b.atk-a.atk)[0]:undefined;
 const owned=goal??inv.playerWeaponArsenal.filter(w=>w.weaponType===current.weaponType).sort((a,b)=>b.atk-a.atk)[0];
 if(owned&&owned.id!==current.id&&(needsQuestWeapon||owned.atk>current.atk))g.equip(owned.id);
 const stock=Market.generateTownMarketAndRecipes(g.floor,g.state.milestoneFlags,save.profile.masterSeed).stock,weapon=inv.playerEquippedWeapon;
 const offers=stock.filter(w=>w.weaponType===weapon.weaponType&&w.floor>weapon.floor&&w.price<=inv.playerWallet.col-reserve.col).sort((a,b)=>b.atk-a.atk);
 const next=needsQuestWeapon&&!goal?stock.filter(w=>w.weaponType===weapon.weaponType&&w.maxPlusLevel>=desiredPlus&&w.price<=inv.playerWallet.col-reserve.col).sort((a,b)=>b.atk-a.atk)[0]:needsQuestWeapon?undefined:offers.find(w=>w.atk>weapon.atk||g.floor-weapon.floor>=3);
 if(next){g.purchase(next);g.equip(inv.playerWeaponArsenal.at(-1).id);purchases.push({floor:g.floor,id:next.id,price:next.price,colBefore:already,questPreparation:needsQuestWeapon});}
 if(campaign){const best=new Map();for(const w of g.ownedPlayerWeapons())if(!best.has(w.weaponType)||w.atk>best.get(w.weaponType).atk)best.set(w.weaponType,w);for(const w of [...inv.playerWeaponArsenal])if(w.rarity!=='FLOOR_UNIQUE'&&best.get(w.weaponType)!==w&&!(contemporary(w)&&w.maxPlusLevel>=desiredPlus)&&!w.sockets.some(Boolean))g.sellWeapon(w.id);}
 const upgraded=inv.playerEquippedWeapon;let risky=0;
 while(upgraded.plusLevel<upgraded.maxPlusLevel){const cost=Forge.getUpgradeRequirement(upgraded.floor,upgraded.plusLevel);if(inv.playerWallet.col-reserve.col<cost.col*2||inv.playerWallet[cost.oreType]-(reserve[cost.oreType]??0)<cost.oreCount||upgraded.plusLevel>=5&&risky>=3)break;if(upgraded.plusLevel>=5)risky++;Forge.upgrade(upgraded,inv.playerWallet,g.random);}
 // Only actual owned souls can be mounted or fused. No injected ranks or currency.
 const equipped=inv.playerEquippedWeapon;
 for(const soul of [...inv.playerSoulInventory]){
  if(soul.grade==='BOSS_UNIQUE_SOUL'||soul.rank>=5||!inv.playerSoulInventory.includes(soul))continue;
  const donor=inv.playerSoulInventory.find(s=>s!==soul&&s.grade===soul.grade&&s.monsterId===soul.monsterId&&s.rank===soul.rank&&!g.ownedPlayerWeapons().some(w=>w.sockets.includes(s.id)));
  if(!donor||inv.playerWallet.col-reserve.col<(Economy.soulUpgrade(soul).col??0))continue;try{Forge.fuse(soul,donor,inv.playerSoulInventory,inv.playerWallet,g.ownedPlayerWeapons());}catch(error){if(!/Insufficient|Not enough/.test(String(error)))throw error;}
 }
 for(const soul of [...inv.playerSoulInventory].sort((a,b)=>b.rank-a.rank)){
  if(!equipped.sockets.includes(null))break;
  if(equipped.sockets.some(id=>inv.playerSoulInventory.find(s=>s.id===id)?.monsterId===soul.monsterId))continue;
  for(const w of g.ownedPlayerWeapons())if(w.id!==equipped.id&&w.sockets.includes(soul.id))Forge.extract(w,w.sockets.indexOf(soul.id));
  try{g.socketSoul(equipped.id,soul.id);}catch(error){if(!/slot|Socket|socket/.test(String(error)))throw error;}
 }
 for(const [kind,target] of [['hp',4],['cleanse',2]])while(inv.player.potions[kind]<target&&inv.playerWallet.col-reserve.col>=Economy.col(g.floor,Economy.rules.potions[kind]))g.purchasePotion(kind);
 g.refreshEquipment();
 reportQuests();
}
function assertFiniteAssets(){for(const w of [game.save.inventory.playerWallet,...game.save.inventory.allies.map(a=>a.wallet)])for(const v of Object.values(w))if(!Number.isSafeInteger(v)||v<0)throw new Error('Invalid earned wallet');}
async function fight(){
 let iterations=0;
 while(game.combat){
  if(++iterations>12000)throw new Error('Combat action budget exceeded');const s=game.combat;
  if(!held.has(s)){held.add(s);battles.push({branch:currentBranch,floor:game.floor,spot:game.save.run.activeSpotId,id:s.enemy.id,rank:s.enemy.definition.rank,rule:s.rules?.state.rule,playerLevel:s.party[0].level});}
  const latest=battles.at(-1);
  if(s.finished){latest.won=s.won;latest.actions=s.actions;latest.counts=s.timeline.count;latest.parries=s.parries;latest.tripleChains=s.telemetry.tripleChains;latest.damageTaken=s.party[0].damageTaken;latest.oneShot=s.oneShotRiskDetected;latest.escaped=!!s.rules?.state.escaped;actions+=s.actions;if(s.won)totalWins++;else if(s.rules?.state.escaped)totalEscapes++;else totalDefeats++;game.advance();continue;}
  if(s.rules?.state.rule==='RULE_A_SEAL_CORE')s.targetId='SEAL_CORE';
  metrics[currentBranch].decisions++;
  if(s.canPlayerParry||s.pauseAtCounterWindow())game.advance({kind:'PARRY'});
  else game.advance();
  // Switches use the same public action as the UI, including the three-stage chain.
  for(let chain=0;game.combat&&!game.combat.finished&&chain<3;chain++){
   const combat=game.combat,eligible=combat.party.some(a=>a.hp>0&&combat.formation.isFront(a)&&a.activePostDelay>0);
   if(!eligible)break;const before=combat.switchCount;game.switch();if(!game.combat||combat.switchCount===before)break;metrics[currentBranch].decisions++;
  }
  if(!game.combat||game.combat!==s){latest.won=s.won;latest.actions=s.actions;latest.counts=s.timeline.count;latest.parries=s.parries;latest.tripleChains=s.telemetry.tripleChains;latest.damageTaken=s.party[0].damageTaken;latest.oneShot=s.oneShotRiskDetected;latest.escaped=!!s.rules?.state.escaped;actions+=s.actions;if(s.won)totalWins++;else if(s.rules?.state.escaped)totalEscapes++;else totalDefeats++;}
  if(++operations>2000000)throw new Error('Progression operation budget exceeded');
 }
}
let targetMonsters=new Set(),targetSurvey=false;
function routeLane(){
 const g=game,cards=g.routeCards();
 return cards.map(c=>({c,score:(()=>{const known=c.revealed||g.state.resolvedNodes.includes(c.node.id);if(!known)return 0;if(targetSurvey&&c.node.type==='NODE_08_MONOLITH')return 200;if(targetMonsters.has(4)||targetMonsters.has(5))return c.node.type==='NODE_02_ELITE'?180:0;if(targetMonsters.size)return c.node.type==='NODE_01_NORMAL'?160:0;return 0;})()+(!(g.state.resolvedNodes.includes(c.node.id))?100:0)+c.node.progress+(c.revealed&&c.node.type==='NODE_08_MONOLITH'?20:0)+(c.revealed&&c.node.type==='NODE_05_SAFE_CAMP'&&g.party.some(a=>a.hp<a.maxHp*.8)?50:0)})).sort((a,b)=>b.score-a.score||a.c.node.lane-b.c.node.lane)[0]?.c.node.lane;
}
async function explore(spot){
 prepare();game.startSpot(spot);trips++;metrics[currentBranch].trips++;let steps=0;
 while(!game.atTown&&game.routeCards().length){
  if(++steps>30)throw new Error('Route did not terminate');if(currentBranch==='PRE_SEAL_REFERENCE'&&spot===SPOTS[3]&&game.save.run.currentDepth>=10)break;game.chooseNode(routeLane());nodes++;metrics[currentBranch].nodes++;
  if(game.chestOffer)game.resolveChest('DISARM');
  if(game.save.run.pendingCamp){const food=game.save.inventory.playerIngredients??Economy.emptyIngredients();const grade=['PREMIUM','MID','BASIC'].find(key=>Object.entries(Economy.meal(key).cost).every(([k,v])=>food[k]>=v));game.cook(grade);}
  await fight();
  if(!game.atTown&&!game.save.run.isAntiCrystalLocked&&game.party[0].hp<game.party[0].maxHp*.3)break;
 }
 if(!game.atTown)game.returnToTown();assertFiniteAssets();
}
async function until(label,condition,spot,limit=80){let attempts=0;while(!condition()){if(++attempts>limit)throw new Error(`${label} unreachable after ${limit} routes at floor ${game.floor}`);await explore(spot);}return attempts;}
async function ensureCampaignReady(){
 if(!campaign)return;let attempts=0;
 while(game.quests.missingForBoss().length){
  if(++attempts>300)throw new Error(`Campaign preparation stalled at floor ${game.floor}: ${JSON.stringify(game.quests.views().filter(q=>q.requiredForBoss&&!q.claimed).map(q=>({id:q.id,progress:q.progress})))}`);prepare();if(!game.quests.missingForBoss().length)break;
  const pending=game.quests.views().filter(q=>q.requiredForBoss&&!q.claimed&&q.unlocked),objectives=pending.flatMap(q=>q.objectives).filter(o=>{const p=game.quests.progress(o);return p.value<p.required;});
  if(!objectives.length)throw new Error('Campaign has no actionable objective');
  const o=objectives.find(o=>o.kind==='EXPLORE'&&game.progression.unlocked(SPOTS[o.spot]))??objectives[0];let spot=SPOTS[1];targetMonsters=new Set();targetSurvey=false;
  if(o.kind==='EXPLORE')spot=SPOTS[o.spot];
  if(o.kind==='COUNTER'){
   if(o.key==='monoliths'){targetSurvey=true;spot=SPOTS.slice(1).filter(s=>game.progression.unlocked(s)).sort((a,b)=>{const score=s=>game.state.resolvedNodes.filter(id=>id.startsWith(s+'_')).length/[0,8,5,10,5,15][SPOTS.indexOf(s)];return score(a)-score(b);})[0];}
   else if(o.key==='QUEST_TACTICS')spot=game.progression.unlocked(SPOTS[4])?SPOTS[4]:SPOTS[1];
   else if(o.key.startsWith('QUEST_KILL_')){const index=game.ecosystem.monsters.findIndex(m=>o.key==='QUEST_KILL_'+m.id);targetMonsters.add(index);spot=index===2?SPOTS[3]:index===3||index===5?SPOTS[5]:SPOTS[1];}
   else targetMonsters.add(0);
  }
  await explore(spot);
 }
 targetMonsters=new Set();targetSurvey=false;prepare();
}
async function preSealReference(){
 const main=game;if(main.state.milestoneFlags&2)throw new Error('Pre-seal reference requires an uncleared M2');
 prepare();await main.persist();const parent=structuredClone(main.save),parentSha256=createHash('sha256').update(JSON.stringify(parent)).digest('hex'),before=battles.length;
 game=new GameRuntime(structuredClone(parent));currentBranch='PRE_SEAL_REFERENCE';
 try{
  await until('pre-seal labyrinth',()=>!!(game.state.milestoneFlags&256),SPOTS[5]);await ensureCampaignReady();prepare();
  if(game.state.milestoneFlags&2)throw new Error('Pre-seal branch accidentally cleared M2');
  game.startBoss();const result={party:structuredClone(game.combat.party).map(a=>({...a,waitCount:0,activePostDelay:0})),profile:structuredClone(game.save.profile),weapon:structuredClone(game.save.inventory.playerEquippedWeapon),wallet:structuredClone(game.save.inventory.playerWallet),milestoneFlags:game.state.milestoneFlags,sourceBranch:'PRE_SEAL_REFERENCE',sourceParentSha256:parentSha256,sourceBranchBattles:battles.length-before,campaignQuests:structuredClone(game.state.questClaims??[])};
  if(result.party.some(a=>a.level>Growth.levelCap(game.floor,false)))throw new Error('Pre-seal party exceeds its locked XP cap');return result;
 }finally{game=main;currentBranch='MAIN';}
}
let failure,ending;
try{
 for(let floor=1;floor<=end;floor++){
  const beforeBattles=battles.length,beforeWins=totalWins,beforeDefeats=totalDefeats,beforeEscapes=totalEscapes;
  await until('field access',()=>game.state.spotExplorePct[1]>=50,SPOTS[1]);
  await until('outpost',()=>!!(game.state.milestoneFlags&1),SPOTS[2]);
  const unsealed=await preSealReference();
  await until('seal',()=>!!(game.state.milestoneFlags&2),SPOTS[3]);
  await until('labyrinth',()=>!!(game.state.milestoneFlags&256),SPOTS[5]);
  await ensureCampaignReady();prepare();game.startBoss();checkpoints.push({floor,accountId:account,masterSeed:game.save.profile.masterSeed,definition:structuredClone(game.ecosystem.monsters[7]),party:structuredClone(game.combat.party).map(a=>({...a,waitCount:0,activePostDelay:0})),unsealedParty:unsealed.party,unsealed,profile:structuredClone(game.save.profile),weapon:structuredClone(game.save.inventory.playerEquippedWeapon),wallet:structuredClone(game.save.inventory.playerWallet),campaignQuests:structuredClone(game.state.questClaims??[]),entryWaitNormalized:true,sourceBattles:battles.length});
  await fight();if(!game.atTown)game.returnToTown();
  let bossAttempts=1;while(game.state.bossRoomState!==2){if(++bossAttempts>60)throw new Error(`Boss progression stalled at ${floor}`);await explore(SPOTS[1]);prepare();game.startBoss();await fight();if(!game.atTown)game.returnToTown();}
  // Reload through the real save contract at Tier boundaries; no direct flag/stat changes.
  if(floor%10===0){await game.persist();const saved=await store.load();game=new GameRuntime(saved,store);replays.push({floor,level:game.save.profile.playerLevel,col:game.save.inventory.playerWallet.col});}
  if(floor%10===1&&floor>1){const high=game.floor,tier=game.save.inventory.oreTier;game.moveFloor(high-1);game.moveFloor(high);if(game.save.inventory.oreTier!==tier)throw new Error('Returning to old tier reconverted ores');}
  const oldCol=game.save.inventory.playerWallet.col;game.progression.sellMap();const afterSale=game.save.inventory.playerWallet.col;game.progression.sellMap();if(game.save.inventory.playerWallet.col!==afterSale)throw new Error('Duplicate map sale');
  rows.push({floor,campaignQuests:game.state.questClaims?.length??0,requiredCampaignQuests:game.quests.definitions().filter(q=>q.requiredForBoss).length,normalPatrolWins:game.state.counters.QUEST_NORMAL_WINS??0,level:game.save.profile.playerLevel,weaponFloor:game.save.inventory.playerEquippedWeapon.floor,weaponPlus:game.save.inventory.playerEquippedWeapon.plusLevel,proficiency:game.save.inventory.player.proficiency,skillMastery:structuredClone(game.save.inventory.player.skillMastery),wins:totalWins-beforeWins,defeats:totalDefeats-beforeDefeats,escapes:totalEscapes-beforeEscapes,battles:battles.length-beforeBattles,bossAttempts,col:game.save.inventory.playerWallet.col,mapSale:afterSale-oldCol,milestoneFlags:game.state.milestoneFlags,oreTier:game.save.inventory.oreTier});
  console.log(JSON.stringify(rows.at(-1)));
  if(floor<end){const before=structuredClone([game.save.inventory.playerWallet,...game.save.inventory.allies.map(a=>a.wallet)]),tier=game.save.inventory.oreTier;game.moveFloor(floor+1);if(tier!==game.save.inventory.oreTier){const after=[game.save.inventory.playerWallet,...game.save.inventory.allies.map(a=>a.wallet)],delta=game.save.inventory.oreTier-tier;for(let i=0;i<after.length;i++)for(const key of ['lowOre','midOre','highOre'])if(after[i][key]!==Math.floor(before[i][key]/2**delta))throw new Error('Tier ore conversion differs from the runtime rule');oreConversions.push({floor:floor+1,from:tier,to:game.save.inventory.oreTier,before,after:structuredClone([game.save.inventory.playerWallet,...game.save.inventory.allies.map(a=>a.wallet)])});}}
 }
 if(end===100){if(game.save.profile.highestFloorReached!==100||game.save.profile.playerLevel>1000)throw new Error('Final floor bounds violated');let blocked=false;try{game.moveFloor(101);}catch{blocked=true;}if(!blocked)throw new Error('Floor 101 unexpectedly available');blocked=false;try{game.startBoss();}catch{blocked=true;}if(!blocked)throw new Error('Defeated floor boss can be challenged again');ending=new HybridCardinalTextProvider().generateGazette('SURFACE',game.textContext());}
}catch(error){failure=String(error);console.error(failure);}
let finalSaveSha256;if(campaign&&!failure&&end===100){await game.persist();const raw=JSON.stringify({sourceMasterDataDigest:MASTER_PROVENANCE.masterDataDigest,sourceBattleTraceSha256:createHash('sha256').update(JSON.stringify(battles)).digest('hex'),save:game.save});await mkdir('.local/audit',{recursive:true});await writeFile(`.local/audit/campaign-final-${account}.json`,raw+'\n');finalSaveSha256=createHash('sha256').update(raw+'\n').digest('hex');}
const report={finalSaveSha256,date:new Date().toISOString(),masterDataDigest:MASTER_PROVENANCE.masterDataDigest,skillCatalogVersion:Skills.version,skillMasteryRulesetVersion:Mastery.version,metrics,modeledMainHours:campaign?[(metrics.MAIN.decisions*6+metrics.MAIN.nodes*3+metrics.MAIN.trips*30+metrics.MAIN.questReports*30)/3600,(metrics.MAIN.decisions*10+metrics.MAIN.nodes*6+metrics.MAIN.trips*60+metrics.MAIN.questReports*90)/3600]:undefined,playTimeScope:'DESIGN_MODEL_NOT_MEASURED_HUMAN_PLAY_TIME',profile:campaign?'LONG_CAMPAIGN_MAIN_AND_REAL_PRE_SEAL_BRANCHES':'NORMAL_GAME_RUNTIME_MAIN_AND_REAL_PRE_SEAL_BRANCHES',campaign,account,seed:game.save.profile.masterSeed,separatePreSealParties:true,requestedFloors:end,completedFloors:rows.length,trips,nodes,battles:battles.length,wins:totalWins,defeats:totalDefeats,escapes:totalEscapes,actions,mainBattles:battles.filter(b=>b.branch==='MAIN').length,preSealBranchBattles:battles.filter(b=>b.branch==='PRE_SEAL_REFERENCE').length,finalLevel:game.save.profile.playerLevel,lateWins:game.save.profile.flawlessLateWins??0,ending,authorityEligibility:AuthorityTrialManager.eligibility(game.save,'EMPTY').gates,failure,passed:!failure&&rows.length===end,rows,purchases,oreConversions,replays,battleTraceSha256:createHash('sha256').update(JSON.stringify(battles)).digest('hex'),battleLogScope:campaign?'BOSS_DEFEAT_AND_ESCAPE_SAMPLES_WITH_FULL_TRACE_HASH':'ALL',battleLog:campaign?battles.filter(b=>b.rank==='FLOOR_BOSS'||b.won===false):battles};
await writeFile(`docs/verification/reachable-growth-${account}${suffix}.json`,JSON.stringify(report,null,2)+'\n');if(writeCheckpoints)await writeFile(`docs/verification/reachable-party-checkpoints-${account}${suffix}.json`,JSON.stringify({masterDataDigest:MASTER_PROVENANCE.masterDataDigest,profile:report.profile,separatePreSealParties:true,account,checkpoints},null,2)+'\n');
console.log(JSON.stringify({passed:report.passed,floors:rows.length,battles:battles.length,wins:totalWins,defeats:totalDefeats,escapes:totalEscapes,finalLevel:report.finalLevel,failure}));if(!report.passed)process.exitCode=1;
