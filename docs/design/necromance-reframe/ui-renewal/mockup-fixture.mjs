import {NecromanceEquipmentRules as Equipment,NecromanceRules,NecromanceOpeningRules,NecromanceExecutionRules as Execution,NecromanceAuthoring,CardinalVisualGenerator,SeededPRNG,SyllableNameGenerator,CardinalPixelStudio,renderEnemyFrame,executionTuning,necromanceCombatTuning,chooseNecromanceAutonomy,NecromanceSupplyRules} from '../../../../packages/cardinal-engine/dist/index.js';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {encodePixelApng} from '../../../../scripts/lib/pixel-apng.mjs';
import {recoveryDisplayFixture} from './recovery-display-fixture.mjs';

// Display-only fixtures. No Runtime command, SaveStore, codec or authoring pack is created.
export async function createMockupData(root,{longNames=false}={}){
  const nameSamples=longNames?Array.from({length:4096},(_,seed)=>({seed,name:SyllableNameGenerator.generateCharacterName(new SeededPRNG(seed))})):[];
  const longestNames=[...new Map(nameSamples.map(n=>[n.name,n])).values()].filter(n=>/^[\p{Script=Katakana}]+$/u.test(n.name)).sort((a,b)=>b.name.length-a.name.length||a.seed-b.seed).slice(0,13);
  if(longNames&&longestNames.length<13)throw Error('Missing legal name samples');
  const growth={hero:{level:3,xp:0},necromancy:{level:2,xp:0}};
  const starter=Equipment.starterSet('WF05_DISPLAY_ONLY',1),current=starter.items.find(i=>i.slot==='WEAPON');
  const candidate=Equipment.buildItem({id:'WF05_CANDIDATE',slot:'WEAPON',archetype:'WARDEN',rarity:longNames?'FLOOR_UNIQUE':'RARE',depth:longNames?100:2,plusLevel:1});
  const hero=Equipment.heroStats18(growth,starter.items);
  const compared=Equipment.heroStats18(growth,starter.items.map(i=>i.slot==='WEAPON'?candidate:i));
  const upgraded=Equipment.buildItem({...candidate,plusLevel:Equipment.upgradeCost(candidate).nextPlusLevel});
  const upgradedHero=Equipment.heroStats18(growth,starter.items.map(i=>i.slot==='WEAPON'?upgraded:i));
  const enemy=Execution.encounter(1,'NRS_WOLF','NORMAL');
  const damage=Execution.damage(enemy.atk,hero.pdef,10000);
  const abilities=NecromanceAuthoring.resources().abilities.entries;
  const skills=['NRA_HERO_ATTACK','NRA_HERO_DEFEND','NRA_HERO_BREAK','NRA_BIND','NRA_PURSUIT','NRA_RESONANCE'].map(id=>{
    const rule=NecromanceRules.ability(id),entry=abilities.find(e=>e.abilityId===id);
    return {id,name:entry.name,description:entry.description,sp:rule.spCost,wait:Execution.wait(rule.nextWait,hero.agi),source:rule.source};
  });
  const owned=Array.from({length:12},(_,i)=>{
    const speciesId=['NRS_WOLF','NRS_SHELL','NRS_WISP'][i%3],id='WF05_INDIVIDUAL_'+String(i+1).padStart(2,'0');
    const stats=Equipment.undeadStats18(speciesId,2,2,hero);
    return {id,coreId:'WF05_CORE_'+i,speciesId,name:longNames?longestNames[i].name:SyllableNameGenerator.generateCharacterName(new SeededPRNG(7300+i)),species:NecromanceRules.species(speciesId).skeletonDefinition.nameJa,level:2,stats:stats.stats18,state:i===4?'DISPERSED':i===0?'DEPLOYED':'RESERVE'};
  });
  const artSource=await readFile(root+'/packages/ui-client/src/renderer/BlackIronArt.ts','utf8');
  const art=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(artSource)).toString('base64'));
  const weaponSvg=item=>{const id='w'+item.id.replace(/[^A-Za-z0-9]/g,''),recipe=CardinalVisualGenerator.weapon('SWORD_1H',item.depth,7,item.id,item.rarity);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 280" role="img" aria-label="${item.name}">${art.ironDefs(id,recipe.aura,recipe.cloth)}${art.ironWeapon(recipe,id)}</svg>`;};
  const catalog=JSON.parse(await readFile(root+'/packages/ui-client/public/pixel-studio/catalog.json','utf8')),studio=new CardinalPixelStudio(catalog);
  const scene=studio.recipe({seed:7,actor:'PLAYER',weapon:'SWORD_1H',enemy:'WOLF',subjectId:'WF05_DISPLAY_HERO',itemId:current.id,enemyId:'WF05_DISPLAY_ENEMY'});
  const trim=(pixels,width=256,height=224)=>{
    let l=width,t=height,r=-1,b=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}
    if(r<l)throw Error('Empty native render');
    const w=r-l+1,h=b-t+1,crop=new Uint8Array(w*h*4);
    for(let y=0;y<h;y++)crop.set(pixels.subarray(((t+y)*width+l)*4,((t+y)*width+r+1)*4),y*w*4);
    return 'data:image/png;base64,'+encodePixelApng(w,h,[crop]).toString('base64');
  };
  const shell=renderEnemyFrame('INSECT','IDLE',200,2),wisp=renderEnemyFrame('WRAITH','IDLE',200,0);
  const narrative=JSON.parse(await readFile(root+'/docs/specs/necromance_story_intent.json','utf8'));
  const text=narrative.scenes.find(s=>s.id==='NBO_TEXT_BEGIN');
  // These are declared knowledge examples for visual review, not Runtime projections or saves.
  const opening=NecromanceOpeningRules.snapshot();
  const mapExamples={
    ENTRY_REVISIT:{current:'D1_ENTRY',visited:['B0','D1_ENTRY','D1_SAFE'],facts:['NBO_PURPOSE','NBO_BODY_DECIDED','NBO_SAFE_REGISTERED']},
    HUB:{current:'B0',visited:['B0'],facts:['NBO_PURPOSE']},
    FIELD_UNSURVEYED:{current:'D1_STREET',visited:['B0','D1_ENTRY','D1_SAFE','D1_STREET'],facts:['NBO_PURPOSE','NBO_BODY_DECIDED','NBO_SAFE_REGISTERED']},
    FIELD_SURVEYED:{current:'D1_STREET',visited:['B0','D1_ENTRY','D1_SAFE','D1_STREET'],facts:['NBO_PURPOSE','NBO_BODY_DECIDED','NBO_SAFE_REGISTERED','NBO_STREET_SURVEYED']},
  };
  const maps=Object.fromEntries(Object.entries(mapExamples).map(([id,e])=>{
    const edges=opening.edges.filter(edge=>e.facts.includes(edge.requiresFact));
    const visible=new Set([e.current,...edges.flatMap(edge=>[edge.a,edge.b])]);
    return [id,{...e,nodes:opening.sites.filter(site=>visible.has(site.id)),edges,source:opening.version,scope:'DECLARED_DISPLAY_KNOWLEDGE_EXAMPLE_NOT_SAVE_OR_RUNTIME_PROJECTION'}];
  }));
  const dropInput={worldId:'WF05_DISPLAY_ONLY',encounterId:'WF05_DISPLAY_ENCOUNTER',depth:1,rank:'NORMAL',rngState:7,lottery:{unlockedDepth:1,cachedBaseUniqueRate:0,uniquePityPoints:0}};
  const drop=Equipment.rollBattleDrop(dropInput);
  const growthAfter={hero:NecromanceRules.grantGrowth(growth.hero,enemy.xp,1).growth,necromancy:NecromanceRules.grantGrowth(growth.necromancy,enemy.xp,1).growth};
  const heroAfter=Equipment.heroStats18(growthAfter,starter.items);
  const beforeIds=owned.slice(0,3).map(u=>u.id);
  const acquired={id:'WF05_ACQUIRED_WOLF',coreId:'WF05_ACQUIRED_CORE',speciesId:'NRS_WOLF',species:NecromanceRules.species('NRS_WOLF').skeletonDefinition.nameJa,name:longNames?longestNames[12].name:SyllableNameGenerator.generateCharacterName(new SeededPRNG(8301)),level:1,xp:0,state:'RESERVE',stats:Equipment.undeadStats18('NRS_WOLF',1,growthAfter.necromancy.level,heroAfter).stats18};
  const dropCost=Equipment.upgradeCost(drop.item);
  const journey={scope:'DECLARED_CYCLE_DISPLAY_EXAMPLE_NOT_RUNTIME_RECEIPTS',location:NecromanceOpeningRules.site('D1_ENTRY'),encounter:NecromanceOpeningRules.encounter('NBO_ENCOUNTER_WOLF_REVISIT'),
    dropInput,drop:drop.item,dropArt:weaponSvg(drop.item),growthBefore:growth,growthAfter,heroAfter,
    resourcesBefore:{hp:hero.maxHp,sp:hero.maxSp},resourcesAfter:{hp:hero.maxHp-damage,sp:hero.maxSp-NecromanceRules.ability('NRA_BIND').spCost},
    walletBefore:{col:0,remnants:0},walletAfter:{col:enemy.col,remnants:0},colGained:enemy.col,remnantsIfMaterial:executionTuning.materialPerBody,
    fullRosterDisplay:{scope:'INDEPENDENT_OWNED_12_BOUNDARY',levelsAfter:Object.fromEntries(owned.map(u=>[u.id,NecromanceRules.grantGrowth({level:2,xp:0},enemy.xp,1).growth.level]))},
    preAcquisitionOwnedIds:beforeIds,individualGrants:owned.slice(0,3).map(u=>({individualId:u.id,before:{level:2,xp:0},after:NecromanceRules.grantGrowth({level:2,xp:0},enemy.xp,1).growth})),acquired,
    equipmentComparison:{before:heroAfter,after:Equipment.heroStats18(growthAfter,starter.items.map(i=>i.slot===drop.item.slot?drop.item:i))},dropCost,
    growthXp:enemy.xp,bodyChoices:['ACQUIRE','MATERIAL','PASS'],newIndividualGrowthIncludesThisVictory:false,
  };
  const routePurposes={D1_SAFE:{kind:'安全点',note:'傷の回復と編成を整える。回復は別に選びます。'},D1_SIDE_SHELL:{kind:'寄り道',note:'殻の跡が続く横道。まだ見ていない場所を探る。'},D1_SIDE_WISP:{kind:'寄り道',note:'淡い灯の浮かぶ回廊。まだ見ていない場所を探る。'},D1_GATE:{kind:'本筋',note:'街道の奥へ進み、旅を進める。'}};
  const knownSpecies=Object.fromEntries(['NRS_WOLF','NRS_SHELL','NRS_WISP'].map(id=>{const species=NecromanceRules.species(id);return [id,{name:species.skeletonDefinition.nameJa,ability:abilities.find(a=>a.abilityId===species.abilityId)}];}));
  const battleAbilities=Object.fromEntries(['NRA_HERO_ATTACK','NRA_HERO_DEFEND','NRA_HERO_BREAK','NRA_HERO_GUARD','NRA_BIND','NRA_RESONANCE','NRA_UNDEAD_ATTACK','NRA_UNDEAD_GUARD','NRA_PURSUIT','NRA_CARAPACE','NRA_DISRUPT','NRA_DEMON_STRIKE','NRA_DEMON_GUARD','NRA_DEMON_SUPPORT'].map(id=>{
    const rule=NecromanceRules.ability(id),label=abilities.find(a=>a.abilityId===id);
    return [id,{...rule,name:label.name,description:label.description,heroWait:Execution.wait(rule.nextWait,hero.agi)}];
  }));
  const battleActors=owned.slice(0,3).map((u,i)=>{
    const ability=NecromanceRules.species(u.speciesId).abilityId,policy=['ASSAULT','GUARD','DISRUPT'][i];
    const autonomyInput={actorId:u.id,speciesAbility:ability,policy,sp:u.stats.maxSp,abilityCost:battleAbilities[ability].spCost,enemyId:'WF05_BATTLE_ENEMY',intentTargetId:Execution.wait(NecromanceRules.ability('NRA_UNDEAD_ATTACK').nextWait,u.stats.agi)>=necromanceCombatTuning.windupCounts?'WF05_BATTLE_HERO':null,interruptible:true,targetAlreadyGuarded:false};
    return {...u,policy,abilityId:ability,resources:{hp:u.stats.maxHp,sp:u.stats.maxSp},nextAt:Execution.wait(NecromanceRules.ability('NRA_UNDEAD_ATTACK').nextWait,u.stats.agi),autonomyInput,autonomy:chooseNecromanceAutonomy(autonomyInput),autonomyLow:chooseNecromanceAutonomy({...autonomyInput,sp:battleAbilities[ability].spCost-1}),waitByAbility:Object.fromEntries(['NRA_UNDEAD_ATTACK','NRA_UNDEAD_GUARD',ability].map(id=>[id,Execution.wait(battleAbilities[id].nextWait,u.stats.agi)])),abilityWait:Execution.wait(battleAbilities[ability].nextWait,u.stats.agi)};
  });
  const battle={scope:'DECLARED_TACTICAL_DISPLAY_NOT_RUNTIME_PROJECTION_OR_SAVE',heroId:'WF05_BATTLE_HERO',enemyId:'WF05_BATTLE_ENEMY',abilities:battleAbilities,actors:battleActors,
    equipped:['NRA_HERO_BREAK','NRA_HERO_GUARD','NRA_BIND','NRA_RESONANCE'],formTuning:NecromanceRules.snapshot().tuning.form,
    formCostByAbility:Object.fromEntries(Object.values(battleAbilities).filter(a=>a.user==='PROTAGONIST').map(a=>[a.id,a.spCost+NecromanceRules.snapshot().tuning.form.activationSp])),
    intent:{label:'強撃の構え',targetId:'WF05_BATTLE_HERO',resolveAt:necromanceCombatTuning.windupCounts},
    enemyNextAt:necromanceCombatTuning.windupCounts,pending:{actorId:battleActors[0].id,abilityId:'NRA_PURSUIT',targetId:'WF05_BATTLE_ENEMY'},
    assumptions:['習得/装着・手番・公開予兆・資源・待ち位置を宣言した表示例','自律候補は正規chooseNecromanceAutonomyへの明示入力。Runtimeの防護機会/予測は未実行','対象/資格/費用の表示境界例であり通常Runtimeの可否判定ではない']};
  const preparationItems=Object.fromEntries([['DROP',drop.item,{col:journey.walletAfter.col,remnants:executionTuning.materialPerBody}],['CANDIDATE',candidate,{col:Equipment.upgradeCost(candidate).col+enemy.col,remnants:3}],['EQUIPPED',current,{col:journey.walletAfter.col,remnants:0}]].map(([key,item,wallet])=>{
    const upgradeCost=Equipment.upgradeCost(item),upgradeItem=Equipment.buildItem({...item,plusLevel:upgradeCost.nextPlusLevel}),dismantle=Equipment.dismantleValue(item);
    const replace=target=>starter.items.map(i=>i.slot===target.slot?target:i);
    const nextCost=Equipment.upgradeCost(upgradeItem),nextItem=Equipment.buildItem({...upgradeItem,plusLevel:nextCost.nextPlusLevel});
    return [key,{walletByChoice:Object.fromEntries(['ACQUIRE','MATERIAL','PASS'].map(choice=>[choice,key==='DROP'?{col:wallet.col,remnants:choice==='MATERIAL'?executionTuning.materialPerBody:0}:wallet])),dismantledWalletByChoice:Object.fromEntries(['ACQUIRE','MATERIAL','PASS'].map(choice=>[choice,{col:wallet.col+dismantle.col,remnants:(key==='DROP'&&choice!=='MATERIAL'?0:wallet.remnants)+dismantle.remnants}])),before:item,after:upgradeItem,nextItem,nextCost,dismantleAfterUpgrade:Equipment.dismantleValue(upgradeItem),wallet,upgradeCost,dismantle,art:weaponSvg(item),comparisonAfter:{before:Equipment.heroStats18(growthAfter,replace(upgradeItem)),after:Equipment.heroStats18(growthAfter,replace(nextItem))},comparison:{before:Equipment.heroStats18(growthAfter,replace(item)),after:Equipment.heroStats18(growthAfter,replace(upgradeItem))},walletAfterUpgrade:{col:wallet.col-upgradeCost.col,remnants:wallet.remnants-upgradeCost.remnants},walletAfterDismantle:{col:wallet.col+dismantle.col,remnants:wallet.remnants+dismantle.remnants}}];
  }));
  const preparationIndividual=owned[1],preparationGrowth=journey.individualGrants.find(g=>g.individualId===preparationIndividual.id).after;
  const reconstructedStats=Equipment.undeadStats18(preparationIndividual.speciesId,preparationGrowth.level,growthAfter.necromancy.level,heroAfter).stats18;
  const preparation={core:'DOMINION',scope:'DECLARED_PREPARATION_DISPLAY_NOT_RUNTIME_RECEIPT_OR_SAVE',items:preparationItems,
    destination:NecromanceOpeningRules.site('D1_ENTRY'),safeLocation:NecromanceOpeningRules.site('B0'),
    individual:{id:preparationIndividual.id,coreId:preparationIndividual.coreId,name:preparationIndividual.name,species:preparationIndividual.species,speciesId:preparationIndividual.speciesId,growth:preparationGrowth,stats:reconstructedStats,before:{hp:0,sp:reconstructedStats.maxSp-NecromanceRules.ability('NRA_CARAPACE').spCost},after:{hp:reconstructedStats.maxHp,sp:reconstructedStats.maxSp},reconstructionCost:{col:0,remnants:0}},
    deployedIds:[owned[0].id,preparationIndividual.id],beforeHero:journey.resourcesAfter,afterRecovery:{hp:heroAfter.maxHp,sp:heroAfter.maxSp},
    assumptions:['安全点の再構成/回復と遠征中の不可は独立した表示仮定','完了面は明示した比較例。確認ボタンで正規処理や完了面への遷移を発生させない','強化・分解は同じ品IDを保持し、失敗面は最後に確認した状態を表示する']};
  return {
    scope:'STATIC_UI_DISPLAY_FIXTURE_NOT_SAVE_OR_REACHED_GAME_PROGRESS',rulesetVersion:null,normalSaveCreated:false,commandExecution:false,
    displayVariant:{id:longNames?'LONG_NAMES':'NORMAL',scope:'DECLARED_DISPLAY_BOUNDARY_NOT_REACHED_GAME_PROGRESS',nameGenerator:'SyllableNameGenerator.generateCharacterName',samples:longNames?longestNames:[],sampleCount:nameSamples.length,characterNameLimit:6,equipmentSource:'NecromanceEquipmentRules.buildItem',candidateDepth:candidate.depth},
    numericSources:{equipment:Equipment.version,foundation:NecromanceRules.version,encounter:'NecromanceExecutionRules.encounter',wait:'NecromanceExecutionRules.wait',damage:'NecromanceExecutionRules.damage'},
    assumptions:['成長/所持/習得/装着/資源を想定した独立の表示スナップショット','画像の武器は静止造形案。実装備との部品接続は未制作','戦闘/報酬/到達/事件を実行・認証しない'],
    supplyDisplay:{scope:'DECLARED_KNOWN_CREW_NOT_RUNTIME_CONTACT',crew:NecromanceSupplyRules.generate(7,'WF05_DISPLAY_ONLY').crew.map(({role,name})=>({role,name}))},
    maps,routePurposes,knownSpecies,journey,battle,preparation,recovery:recoveryDisplayFixture({journey,preparation,resources:{hp:hero.maxHp-damage,sp:hero.maxSp-NecromanceRules.ability('NRA_BIND').spCost}}),openingInvestigation:NecromanceOpeningRules.investigation('SURVEY_STREET'),
    growth,hero,resources:{hp:hero.maxHp-damage,sp:hero.maxSp-NecromanceRules.ability('NRA_BIND').spCost},enemy:{...enemy,hp:enemy.maxHp,damageSample:damage},
    owned,current,candidate,comparison:{before:hero,after:compared,upgraded:upgradedHero},upgrade:Equipment.upgradeCost(candidate),dismantle:Equipment.dismantleValue(candidate),
    wallet:{col:Equipment.upgradeCost(candidate).col+enemy.col,remnants:3},rewardSample:{xp:enemy.xp,col:enemy.col,acquiredSpeciesId:'NRS_WOLF',materialAlternative:executionTuning.materialPerBody},
    skills,weaponArt:{current:weaponSvg(current),candidate:weaponSvg(candidate)},nativeArt:{enemy:trim(studio.renderEnemy(scene,'IDLE')),shell:trim(shell.pixels,shell.width,shell.height),wisp:trim(wisp.pixels,wisp.width,wisp.height)},
    story:{sceneId:text.id,title:text.title,lines:text.lines.filter(l=>['PROTAGONIST','COMPANION_SOUL'].includes(l.speaker))},
  };
}
