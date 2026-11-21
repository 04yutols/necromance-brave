import {NECROMANCE_EQUIPMENT_VERSION, NecromanceOpeningRules as Opening, NecromanceRules as Rules, NecromanceExecutionRules as Execution, NecromanceEquipmentRules as Equipment, NecromanceAuthoring,NecromanceWorldRules} from '../../../../packages/cardinal-engine/dist/index.js';
import {createNecromanceGame,applyNecromanceCommand,actorStats,actorStats18,getNecromanceOpeningProgress,abilityUnavailable,predictNecromanceUndeadAction,NecromanceResultsProjector,projectNecromanceWorld,canClaimOpeningSalvage,projectNecromanceStory} from '../../../../packages/core-runtime/dist/index.js';
import {createPrototypeNavigation} from './prototype-navigation.mjs';
import {projectPrototypeProgression,changePrototypeLoadout} from './prototype-progression.mjs';

const titleByAbility=new Map(NecromanceAuthoring.resources().abilities.entries.map(a=>[a.abilityId,a]));
export const prototypeScope='ISOLATED_MEMORY_RUNTIME_UI_PROTOTYPE_NOT_NORMAL_SAVE_OR_RELEASE';
const diagnostic=e=>e?.diagnostic?.code||e?.message||'PROTOTYPE_INPUT_REJECTED';

export function createCyclePrototype({seed=7,rosterSize=0,startAtTitle=false,openingStyle='pages',departureStyle='preparation',explorationStyle='menus',directFieldBattle=false,autoRecoverAtBase=false}={}) {
  if(![0,1,3,12].includes(rosterSize))throw Error('UNSUPPORTED_PROTOTYPE_CASE');
  if (!['scene','pages'].includes(openingStyle)) throw Error('UNSUPPORTED_OPENING_STYLE');
  if (!['map','preparation'].includes(departureStyle)) throw Error('UNSUPPORTED_DEPARTURE_STYLE');
  if (!['walk','scene','menus'].includes(explorationStyle)) throw Error('UNSUPPORTED_EXPLORATION_STYLE');
  const initialInput={worldId:'UR06_CYCLE_'+seed+'_'+rosterSize,seed,rulesetVersion:NECROMANCE_EQUIPMENT_VERSION};
  let game=createNecromanceGame(initialInput);
  const results=new NecromanceResultsProjector(),trace=[];
  results.read(game);
  let battleStartEventSeq=1;
  let inspectedSkillId=null;
  let mapFromJourney=false;
  let baseRecovery = null;
  let seq=0,initializing=true,navigation,view=null,selectedSiteId=null,returnView=null,comparisonReturn=null,notice='',error='',selection={abilityId:null,targetId:null,directive:null},formation=[],auxiliaryStack=[],loadoutDraft=null,battleReturnView='BATTLE',growthTab='OVERVIEW';
  function resolveCommand(before, operation, actionSeq) {
    const input = {producerId:'UR06_MEMORY',actionSeq,commandId:'UR06_MEMORY_'+actionSeq,expectedRevision:before.revision,operation};
    return {before,input,after:applyNecromanceCommand(before,input).save};
  }
  function publishCommand({before,input,after}, source) {
    if (input.operation.kind === 'OPENING_ENCOUNTER') battleStartEventSeq = before.events.nextSeq;
    game = after;
    seq = input.actionSeq;
    results.observe(before,after);
    trace.push({seq,source:initializing?'INITIALIZATION':source,input,resultRevision:after.revision,events:after.events.outbox.filter(e=>e.seq>=before.events.nextSeq)});
  }
  function command(operation,source='USER') {
    const action = resolveCommand(game, operation, seq+1);
    const arrived = action.before.expedition.siteId !== 'B0' && action.after.expedition.siteId === 'B0';
    const recoverable = arrived && autoRecoverAtBase && !initializing ? [action.after.identity.protagonistId,
      ...action.after.ownership.ownedIds.filter(id=>action.after.actors.undeadById[id].dispersedExpeditionId===null)] : [];
    const depleted = recoverable.filter(id => {
      const {hp,sp} = action.after.inventory.resourcesByOwner[id];
      const {maxHp,maxSp} = actorStats(action.after,id);
      return hp < maxHp || sp < maxSp;
    });
    // Resolve both commands before publishing so a rejection cannot leave a half-finished arrival.
    const recovery = depleted.length ? resolveCommand(action.after,{kind:'RECOVER'},seq+2) : null;
    publishCommand(action,source);
    if (arrived || action.after.expedition.siteId !== 'B0') baseRecovery = null;
    if (recovery) {
      publishCommand(recovery,'AUTOMATIC');
      const protagonist = game.identity.protagonistId;
      baseRecovery = depleted.map(id=>({
        name:id===protagonist?'主人公':game.actors.undeadById[id].name,
        before:recovery.before.inventory.resourcesByOwner[id],
        after:recovery.after.inventory.resourcesByOwner[id],
      }));
    }
  }
  const auto=source=>{let n=0;while(game.combat?.phase==='AUTO_PENDING'){if(n++>=512)throw Error('PROTOTYPE_AUTOMATIC_LIMIT');command({kind:'ADVANCE'},source);}};
  const showOpening = startAtTitle && rosterSize === 0;
  if (!showOpening) command({kind:'OPENING_BEGIN'});
  // Development presets are built only by canonical commands, never by editing stats/ownership.
  for(let i=0;i<rosterSize;i++){
    command({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});
    command({kind:'OPENING_ENCOUNTER',definitionId:i?'NBO_ENCOUNTER_WOLF_REVISIT':'NBO_ENCOUNTER_FIRST'});
    for(let n=0;game.combat.phase!=='SETTLED';n++){
      if(n>=512)throw Error('PROTOTYPE_PRESET_LIMIT');auto('INITIALIZATION');
      if(game.combat.phase==='WAITING_INPUT')command({kind:'ACT_TACTICAL',abilityId:'NRA_HERO_ATTACK',targetId:game.combat.participants.find(p=>p.role==='ENEMY').id,directive:null,policyChanges:{}});
    }
    if(game.combat.outcome!=='VICTORY')throw Error('PROTOTYPE_PRESET_DEFEATED');
    command({kind:'ACQUIRE',opportunityId:game.ownership.opportunities.find(o=>o.choice===null).opportunityId,choice:'ACQUIRE'});
    command({kind:'RETURN'});command({kind:'RECOVER'});
    command({kind:'PREPARE',deployedIds:game.ownership.ownedIds.slice(0,3),core:game.progression.core});
  }
  initializing=false;
  const hero=()=>game.identity.protagonistId;
  const progress=()=>getNecromanceOpeningProgress(game);
  const currentItem=()=>game.inventory.equipment.items.find(i=>i.id===game.inventory.equipment.equipped.WEAPON);
  function mapProjection(){
    const facts=game.knowledge.factsByViewer[hero()],edges=Opening.snapshot().edges.filter(e=>facts[e.requiresFact]);
    const visible=new Set([game.expedition.siteId,...edges.flatMap(e=>[e.a,e.b])]);
    return {current:game.expedition.siteId,nodes:Opening.snapshot().sites.filter(s=>visible.has(s.id)),edges};
  }
  function navigationData(){return {scope:'STATIC_UI_DISPLAY_FIXTURE_NOT_SAVE_OR_REACHED_GAME_PROGRESS',rulesetVersion:null,normalSaveCreated:false,maps:{HUB:mapProjection()},owned:game.ownership.ownedIds.map(id=>({id})),current:currentItem(),candidate:currentItem(),availableItemIds:game.inventory.equipment.items.map(i=>i.id),resources:game.inventory.resourcesByOwner[hero()],wallet:game.inventory.wallet};}
  function resetNavigation(){navigation=createPrototypeNavigation(navigationData());view=null;}
  resetNavigation();
  if (showOpening) view = 'TITLE';
  function moveTo(destinationId) {
    command({kind:'OPENING_MOVE',destinationId});
    view=game.expedition.location==='SAFE'?'SAFE':'FIELD';
    if(game.expedition.siteId==='B0'){
      resetNavigation();
      if(baseRecovery)notice='拠点でHP・SPが回復しました。';
    }
  }
  function enterBattle(definitionId) {
    command({kind:'OPENING_ENCOUNTER',definitionId});
    selection={abilityId:null,targetId:null,directive:null};
    view='BATTLE';
  }
  const currentView = () => view || navigation.snapshot().view;
  const displayedView = () => game.world.manualPause ? 'SUSPENDED' : currentView();
  const openingParent = () => auxiliaryStack.at(-1) === 'TITLE';
  function available(operation){try{applyNecromanceCommand(game,{producerId:'UR06_CHECK',actionSeq:1,commandId:'UR06_CHECK_'+game.revision,expectedRevision:game.revision,operation});return null;}catch(e){return diagnostic(e);}}
  function selectedItem(){return game.inventory.equipment.items.find(i=>i.id===navigation.snapshot().selectedItemId)||null;}
  function comparison(item){
    const eq=game.inventory.equipment,items=Object.values(eq.equipped).map(id=>eq.items.find(i=>i.id===id));
    return {before:actorStats18(game,hero()),after:Equipment.heroStats18({hero:game.progression.hero,necromancy:game.progression.necromancy},items.map(i=>i.slot===item.slot?item:i),game.progression.linkAllocation)};
  }
  const encounterLabel=definition=>definition.origin==='UNKNOWN'?'番獣':Rules.species(definition.speciesId).skeletonDefinition.nameJa;
  const pending=()=>game.ownership.opportunities.find(o=>o.choice===null);
  const alive=p=>game.inventory.resourcesByOwner[p.id]?.hp>0;
  const label=id=>id===hero()?'主人公':game.actors.undeadById[id]?.name||'敵';
  function battleProjection(){
    const b=game.combat;if(!b||b.phase==='SETTLED')return null;
    const actor=b.participants.find(p=>p.id===hero()),enemy=b.participants.find(p=>p.role==='ENEMY');
    const targets=(abilityId,actorId=hero())=>b.participants.filter(alive).filter(p=>!abilityUnavailable(game,actorId,abilityId,p.id,false)).map(p=>({id:p.id,label:label(p.id),role:p.role}));
    const abilities=game.progression.training.learned.map(id=>{
      const rules=Rules.ability(id);
      const legalTargets=targets(id);
      const reason=abilityUnavailable(game,actor.id,id,legalTargets[0]?.id??actor.id);
      return {id,name:titleByAbility.get(id)?.name||id,description:titleByAbility.get(id)?.description||'',
        sp:rules.spCost,wait:Execution.wait(rules.nextWait,actor.stats.agi),targetType:rules.target,effect:rules.effect,
        targets:legalTargets,blockedReason:legalTargets.length?reason:reason&&reason!=='INVALID_TARGET'?reason:'TARGET_UNAVAILABLE'};
    });
    const encounters=game.story.encounters[b.encounterId],origin=encounters&&Opening.encounter(encounters.definitionId).origin;
    return {phase:b.phase,activeId:b.activeId,heroId:hero(),enemyId:enemy.id,enemyLabel:origin==='UNKNOWN'?'番獣':Rules.species(b.definition.speciesId).skeletonDefinition.nameJa,enemySpeciesId:origin==='UNKNOWN'?null:b.definition.speciesId,
      participants:b.participants.map(p=>({id:p.id,role:p.role,label:label(p.id),stats:p.stats,resource:game.inventory.resourcesByOwner[p.id],alive:alive(p),nextAt:p.nextAt,tieKey:p.tieKey})),
      telegraph:b.control.enemyIntent?{...b.control.enemyIntent,targetLabel:label(b.control.enemyIntent.targetId)}:null,count:b.count,abilities,inspectedSkillId,selection:structuredClone(selection),pendingDirective:b.control.pendingDirective,
      selectedActionReason:selection.abilityId&&selection.targetId?abilityUnavailable(game,hero(),selection.abilityId,selection.targetId):null,
      recentActions:game.events.outbox.filter(e=>e.kind==='ACTION_RESOLVED'&&e.seq>=battleStartEventSeq).slice(-4).map(e=>({actor:label(e.payload.actorId),ability:titleByAbility.get(e.payload.abilityId)?.name||({SKIP:'行動できない',HEAVY:'強撃',HEX:'呪詛',ENEMY_ATTACK:'攻撃'})[e.payload.abilityId]||'行動',damage:e.payload.damage??0})),
      directives:b.participants.filter(p=>p.role==='UNDEAD'&&alive(p)).map(p=>({id:p.id,name:label(p.id),prediction:predictNecromanceUndeadAction(game,p.id),abilities:[Rules.species(game.actors.undeadById[p.id].origin.speciesId).abilityId].map(id=>({id,name:titleByAbility.get(id)?.name||id,sp:Rules.ability(id).spCost,targets:targets(id,p.id)}))})),
      actionCount:b.actionCount,retreatReason:available({kind:'RETREAT'}),actorStats:actor.stats};
  }
  function act(abilityId,targetId,directive=null) {
    command({kind:'ACT_TACTICAL',abilityId,targetId,directive,policyChanges:{}});
    selection={abilityId:null,targetId:null,directive:null};
    inspectedSkillId=null;
    view=game.combat.phase==='SETTLED'?'RESULT':'BATTLE';
  }
  function snapshot(){
    navigation.replaceDisplayData(navigationData());const p=progress(),nav=navigation.snapshot(),item=selectedItem(),projection=results.read(game),safe=game.expedition.location==='SAFE';
    const world=projectNecromanceWorld(game),worldChecks=['WORLD_OBSERVE_SUPPLY','WORLD_CONTACT_SUPPLY','WORLD_BUY_MEDICINE','WORLD_USE_MEDICINE','WORLD_CLAIM_SALVAGE','WORLD_WAIT'];
    const worldReasons=Object.fromEntries(worldChecks.map(kind=>[kind,available(kind==='WORLD_WAIT'?{kind,ticks:NecromanceWorldRules.snapshot().movementTicks}:{kind})]));
    worldReasons.CONFIRM_MEDICINE_BUY=worldReasons.WORLD_BUY_MEDICINE;worldReasons.CONFIRM_MEDICINE_TREAT=worldReasons.WORLD_USE_MEDICINE;worldReasons.CONFIRM_SALVAGE=worldReasons.WORLD_CLAIM_SALVAGE;
    const progression=projectPrototypeProgression(game,view==='GROWTH'||view==='LOADOUT_CONFIRM'?loadoutDraft:null,available);
    const knownThreats = departureStyle==='map' && ['MAP','PREPARATION'].includes(currentView())
      ? [...new Set(Object.values(game.story.encounters)
        .filter(e=>e.siteId===nav.selectedSiteId)
        .map(e=>encounterLabel(Opening.encounter(e.definitionId))))] : [];
    return {scope:prototypeScope,rulesetVersion:null,runtimeVersion:game.rules.rulesetVersion,runtimeStateCreated:true,gameRuntimeExecuted:true,normalSaveCreated:false,persisted:false,revision:game.revision,
      view:displayedView(),suspendedFrom:game.world.manualPause?currentView():null,openingReading:openingParent(),nav,selectedSiteId:view==='FIELD_MAP'||view==='MOVE_CONFIRM'?selectedSiteId:nav.selectedSiteId,site:p.location,map:mapProjection(),moves:p.moves,investigations:p.investigations,encounters:p.encounters.map(e=>{
        const definition=Opening.encounter(e.id);
        return {...e,label:encounterLabel(definition),visibleSpeciesId:definition.origin==='UNKNOWN'?null:definition.speciesId};
      }),encounterId:view==='ENCOUNTER_CONFIRM'?selectedSiteId:null,
      worldPanel:{...world,canClaim:canClaimOpeningSalvage(game),reasons:worldReasons},
      journal:progression.journal,reading:progression.reading,growthPanel:{...progression.growth,tab:growthTab,stats18:view==='GROWTH'?actorStats18(game,hero()):null},simulation:{prngStates:structuredClone(game.identity.prngStates),worldTick:game.world?.tick??null,combatCount:game.combat?.count??null,combatActionCount:game.combat?.actionCount??null},
      departureStyle,explorationStyle,directFieldBattle,knownThreats,autoRecoverAtBase,baseRecovery:structuredClone(baseRecovery),
      safe,hero:{name:game.identity.name,resource:structuredClone(game.inventory.resourcesByOwner[hero()]),stats:actorStats(game,hero()),growth:structuredClone({hero:game.progression.hero,necromancy:game.progression.necromancy})},wallet:structuredClone(game.inventory.wallet),
      expedition:structuredClone(game.expedition),battleSite:projection.lastBattle?Opening.site(game.story.encounters[projection.lastBattle.encounterId].siteId):null,
      moveReasons:Object.fromEntries(p.moves.map(site=>[site.id,available({kind:'OPENING_MOVE',destinationId:site.id})])),formationReason:view==='ROSTER'?available({kind:'PREPARE',deployedIds:formation,core:game.progression.core}):null,
      owned:game.ownership.ownedIds.map(id=>({...structuredClone(game.actors.undeadById[id]),reconstructReason:view==='ROSTER'?available({kind:'RECONSTRUCT',individualId:id}):null,resource:structuredClone(game.inventory.resourcesByOwner[id]),stats:actorStats(game,id),deployed:game.ownership.deployedIds.includes(id)})),
      deployedIds:[...game.ownership.deployedIds],formation:[...formation],core:game.progression.core,
      items:game.inventory.equipment.items.map(i=>({...i,equipped:game.inventory.equipment.equipped[i.slot]===i.id})),equippedWeapon:currentItem(),selectedItem:item?{...item,comparison:comparison(item),upgradeComparison:{before:comparison(item).after,after:comparison(Equipment.buildItem({...item,plusLevel:Equipment.upgradeCost(item).nextPlusLevel})).after},upgrade:Equipment.upgradeCost(item),upgradeReason:available({kind:'UPGRADE_ITEM',itemId:item.id}),equipReason:available({kind:'EQUIP_ITEM',itemId:item.id})}:null,
      pendingBody:pending()?{...structuredClone(pending()),label:Rules.species(pending().speciesId).skeletonDefinition.nameJa,full:game.ownership.ownedIds.length>=12}:null,
      battle:battleProjection(),lastBattle:projection.lastBattle,lastJourney:projection.journeys.at(-1)||null,
      recoverReason:available({kind:'RECOVER'}),returnReason:available({kind:'RETURN'}),notice,error,traceCount:trace.length,canBegin:p.canBegin};
  }
  function dispatch(input){
    error='';notice='';
    try{
      const stage = displayedView();
      if (input.kind === 'RESUME_SESSION' && stage === 'SUSPENDED') {
        command({kind:'WORLD_SET_PAUSE',paused:false});
      } else if (stage === 'SUSPENDED') {
        throw Error('WORLD_MANUALLY_PAUSED');
      } else if (input.kind === 'SUSPEND_SESSION') {
        command({kind:'WORLD_SET_PAUSE',paused:true});
      } else if (game.combat?.phase === 'AUTO_PENDING') {
        throw Error('AUTOMATIC_IN_PROGRESS');
      } else if (input.kind === 'OPEN_PROLOGUE' && stage === 'TITLE') {
        if (openingStyle === 'scene') {
          view = 'OPENING_SCENE';
        } else {
          const prologue = projectNecromanceStory(game, 'HISTORY').entries.find(entry => entry.sceneId === 'NBO_TEXT_BEGIN');
          command({kind:'STORY_OPEN',entryId:prologue.entryId,pageIndex:prologue.read?0:null});
          auxiliaryStack.push('TITLE');
          view = 'STORY';
        }
      } else if (input.kind === 'CONFIRM_PURPOSE' && ['OPENING_SCENE','OPENING_OBJECTIVE'].includes(stage)) {
        command({kind:'OPENING_BEGIN'});
        resetNavigation();
        if (stage === 'OPENING_SCENE') navigation.dispatch({kind:'OPEN_MAP'});
      } else if(['OPEN_MAP','SELECT_SITE','OPEN_PREPARATION','OPEN_ITEM_COMPARE'].includes(input.kind)&&!view){navigation.dispatch(input);}
      else if(input.kind==='OPEN_MAP'&&stage==='JOURNEY_RESULT'){
        navigation.dispatch(input);
        mapFromJourney=true;
        view=null;
      }
      else if(input.kind==='OPEN_MAP'&&['FIELD','SAFE'].includes(stage)){view='FIELD_MAP';selectedSiteId=null;}
      else if(input.kind==='SELECT_SITE'&&stage==='FIELD_MAP'){if(!mapProjection().nodes.some(s=>s.id===input.siteId))throw Error('SITE_NOT_VISIBLE');selectedSiteId=input.siteId;}
      else if(input.kind==='CONFIRM_MOVE'&&stage==='FIELD_MAP'){if(!progress().moves.some(s=>s.id===selectedSiteId))throw Error('DESTINATION_NOT_CONNECTED');view='MOVE_CONFIRM';}
      else if(input.kind==='MOVE'&&stage==='MOVE_CONFIRM'){moveTo(selectedSiteId);}
      else if(input.kind==='FIELD_WALK'&&explorationStyle!=='menus'&&['FIELD','SAFE'].includes(stage)){
        const {from,siteId}=input;
        if(from!==game.expedition.siteId||siteId==='B0'||!progress().moves.some(site=>site.id===siteId))throw Error('DESTINATION_NOT_CONNECTED');
        moveTo(siteId);
      }
      else if(input.kind==='DEPART'&&stage===(departureStyle==='map'?'MAP':'PREPARATION')){
        const {selectedSiteId:destinationId} = navigation.snapshot();
        if(!progress().moves.some(site=>site.id===destinationId))throw Error('DESTINATION_NOT_CONNECTED');
        moveTo(destinationId);
        mapFromJourney=false;
      }
      else if(input.kind==='INVESTIGATE'&&['FIELD','SAFE'].includes(stage)){
        command({kind:'OPENING_INVESTIGATE',investigationId:input.id});
        notice=explorationStyle==='menus'?'調査した内容を記録しました。マップで通れる道を確認できます。':
          input.id==='SURVEY_STREET'?'通れる道が見えた。':'調べたことを旅の記録に残した。';
      }
      else if(input.kind==='ENCOUNTER'&&stage==='FIELD'){
        if(!progress().encounters.some(e=>e.id===input.id))throw Error('ENCOUNTER_UNAVAILABLE');
        if(directFieldBattle)enterBattle(input.id);
        else {returnView='FIELD';selectedSiteId=input.id;view='ENCOUNTER_CONFIRM';}
      }
      else if(input.kind==='START_BATTLE'&&stage==='ENCOUNTER_CONFIRM'){enterBattle(selectedSiteId);}
      else if(input.kind==='BATTLE_PANEL'&&['BATTLE','SKILLS','TARGET','DIRECTIVE','BATTLE_STATUS'].includes(stage)){if(input.panel==='BATTLE_STATUS')battleReturnView=stage;if(!['BATTLE','SKILLS','TARGET','DIRECTIVE','BATTLE_STATUS'].includes(input.panel))throw Error('WRONG_VIEW');view=input.panel;}
      else if(input.kind==='CLOSE_COMBAT_PANEL'&&['SKILLS','SKILL_DETAIL','TARGET','DIRECTIVE','BATTLE_STATUS','RETREAT_CONFIRM'].includes(stage)){
        selection={abilityId:null,targetId:null,directive:null};
        inspectedSkillId=null;
        view='BATTLE';
      }
      else if(input.kind==='INSPECT_SKILL'&&stage==='SKILLS'){
        if(!battleProjection().abilities.some(ability=>ability.id===input.id))throw Error('ABILITY_UNAVAILABLE');
        inspectedSkillId=input.id;
        view='SKILL_DETAIL';
      }
      else if(input.kind==='USE_SKILL'&&stage==='SKILLS'){
        const ability=battleProjection().abilities.find(ability=>ability.id===input.id);
        if(!ability||ability.blockedReason)throw Error(ability?.blockedReason||'ABILITY_UNAVAILABLE');
        if(ability.targets.length!==1)throw Error('TARGET_SELECTION_REQUIRED');
        act(ability.id,ability.targets[0].id);
      }
      else if(input.kind==='SELECT_ABILITY'&&['SKILLS','SKILL_DETAIL','BATTLE'].includes(stage)){
        const ability=battleProjection().abilities.find(a=>a.id===input.id);
        if(!ability)throw Error('ABILITY_UNAVAILABLE');
        const currentTarget=selection.abilityId===ability.id&&ability.targets.find(target=>target.id===selection.targetId);
        // With several targets, require a fresh choice before confirming.
        const target=currentTarget||(ability.targets.length===1?ability.targets[0]:null);
        selection={...selection,abilityId:ability.id,targetId:target?.id||null};
        inspectedSkillId=null;
        view='TARGET';
      }
      else if(input.kind==='SELECT_TARGET'&&stage==='TARGET'){const a=battleProjection().abilities.find(a=>a.id===selection.abilityId);if(!a?.targets.some(t=>t.id===input.id))throw Error('TARGET_UNAVAILABLE');selection.targetId=input.id;}
      else if(input.kind==='ATTACH_DIRECTIVE'&&stage==='DIRECTIVE'){const b=battleProjection(),u=b.directives.find(u=>u.id===input.actorId),a=u?.abilities.find(a=>a.id===input.abilityId);if(!a?.targets.some(t=>t.id===input.targetId))throw Error('DIRECTIVE_UNAVAILABLE');selection.directive={actorId:u.id,abilityId:a.id,targetId:input.targetId};view='TARGET';}
      else if(input.kind==='CLEAR_DIRECTIVE'&&stage==='TARGET'){selection.directive=null;}
      else if(input.kind==='ACT'&&['BATTLE','TARGET'].includes(stage)){
        const abilityId=stage==='TARGET'?selection.abilityId:input.abilityId,targetId=stage==='TARGET'?selection.targetId:abilityId==='NRA_HERO_DEFEND'?hero():game.combat.participants.find(p=>p.role==='ENEMY').id;
        act(abilityId,targetId,stage==='TARGET'?selection.directive:null);
      }
      else if(input.kind==='RETREAT_CONFIRM'&&stage==='BATTLE_STATUS'){view='RETREAT_CONFIRM';}
      else if(input.kind==='RETREAT'&&stage==='RETREAT_CONFIRM'){command({kind:'RETREAT'});view='RESULT';selection={abilityId:null,targetId:null,directive:null};}
      else if(input.kind==='CHOOSE_BODY'&&stage==='RESULT'){
        const opportunityId=pending()?.opportunityId;
        command({kind:'ACQUIRE',opportunityId,choice:input.choice});
        const outcome=game.ownership.opportunities.find(o=>o.opportunityId===opportunityId);
        const individual=game.actors.undeadById[outcome.individualId];
        view='FIELD';
        notice=outcome.choice==='ACQUIRE'?(individual?individual.name+'が死霊になった。':'死霊化に失敗した。'):
          outcome.choice==='MATERIAL'?'研究のための素材を採った。':'身体を見送った。';
      }
      else if(input.kind==='CLOSE_RESULT'&&stage==='RESULT'&&!pending()){if(game.expedition.siteId==='B0')resetNavigation();else view=game.expedition.location==='SAFE'?'SAFE':'FIELD';}
      else if(input.kind==='RETURN_CONFIRM'&&['FIELD','SAFE'].includes(stage)){returnView=stage;view='RETURN_CONFIRM';}
      else if(input.kind==='RETURN'&&stage==='RETURN_CONFIRM'){command({kind:'RETURN'});resetNavigation();view='JOURNEY_RESULT';}
      else if(input.kind==='CLOSE_JOURNEY'&&stage==='JOURNEY_RESULT'){resetNavigation();}
      else if(input.kind==='OPEN_INVENTORY'&&['HUB','PREPARATION','JOURNEY_RESULT'].includes(stage)){returnView=stage;view='INVENTORY';}
      else if(input.kind==='OPEN_COMPARE'&&['INVENTORY','JOURNEY_RESULT'].includes(stage)){comparisonReturn=stage;navigation.dispatch({kind:'OPEN_ITEM_COMPARE',itemId:input.itemId});view=null;}
      else if(input.kind==='OPEN_ROSTER'&&(['HUB','PREPARATION','SAFE','JOURNEY_RESULT'].includes(stage)||
        (stage==='MAP'&&departureStyle==='map'&&navigation.snapshot().selectedSiteId))){
        returnView=stage;formation=[...game.ownership.deployedIds];view='ROSTER';
      }
      else if(input.kind==='TOGGLE_MEMBER'&&stage==='ROSTER'){
        if(!game.ownership.ownedIds.includes(input.id))throw Error('NOT_OWNED');const index=formation.indexOf(input.id);if(index>=0)formation.splice(index,1);else{if(formation.length>=3)throw Error('INVALID_FORMATION');formation.push(input.id);}
      }
      else if(input.kind==='SET_POLICY'&&stage==='ROSTER'){command({kind:'PREPARE_TACTICS',loadout:game.progression.training.loadout,policies:{[input.id]:input.policy}});notice='死霊の方針を変更しました。';}
      else if(input.kind==='PREPARE'&&stage==='ROSTER'){command({kind:'PREPARE',deployedIds:formation,core:game.progression.core});notice='編成を変更しました。';}
      else if(input.kind==='RECONSTRUCT'&&stage==='ROSTER'){command({kind:'RECONSTRUCT',individualId:input.id});notice='同じ核から身体を再構成しました。';}
      else if(input.kind==='RECOVER'&&['HUB','PREPARATION','SAFE','ROSTER','JOURNEY_RESULT'].includes(stage)&&(!autoRecoverAtBase||game.expedition.siteId!=='B0')){command({kind:'RECOVER'});notice='主人公と、身体のある死霊を回復しました。';}
      else if(input.kind==='EQUIP_ITEM'&&stage==='ITEM_COMPARE'){command({kind:'EQUIP_ITEM',itemId:selectedItem()?.id});notice='選んだ品を装備しました。';}
      else if(input.kind==='UPGRADE_CONFIRM'&&stage==='ITEM_COMPARE'){view='UPGRADE_CONFIRM';}
      else if(input.kind==='UPGRADE_ITEM'&&stage==='UPGRADE_CONFIRM'){command({kind:'UPGRADE_ITEM',itemId:selectedItem()?.id});view=null;notice='同じ品を強化しました。';}
      else if(input.kind==='OPEN_WORLD'&&['HUB','PREPARATION','FIELD','SAFE','JOURNEY_RESULT'].includes(stage)){auxiliaryStack.push(view);view='WORLD';}
      else if(['CONFIRM_MEDICINE_BUY','CONFIRM_MEDICINE_TREAT','CONFIRM_SALVAGE'].includes(input.kind)&&stage==='WORLD'){const kind=({CONFIRM_MEDICINE_BUY:'WORLD_BUY_MEDICINE',CONFIRM_MEDICINE_TREAT:'WORLD_USE_MEDICINE',CONFIRM_SALVAGE:'WORLD_CLAIM_SALVAGE'})[input.kind],reason=available({kind});if(reason)throw Error(reason);view=({CONFIRM_MEDICINE_BUY:'WORLD_BUY_CONFIRM',CONFIRM_MEDICINE_TREAT:'WORLD_TREAT_CONFIRM',CONFIRM_SALVAGE:'WORLD_SALVAGE_CONFIRM'})[input.kind];}
      else if(['WORLD_OBSERVE_SUPPLY','WORLD_CONTACT_SUPPLY','WORLD_WAIT'].includes(input.kind)&&stage==='WORLD'){command(input.kind==='WORLD_WAIT'?{kind:input.kind,ticks:NecromanceWorldRules.snapshot().movementTicks}:{kind:input.kind});notice=input.kind==='WORLD_WAIT'?'この場所でしばらく待ちました。':input.kind==='WORLD_OBSERVE_SUPPLY'?'届いた報告を確認しました。':'補給隊から現地の様子を聞きました。';}
      else if(input.kind==='WORLD_BUY_MEDICINE'&&stage==='WORLD_BUY_CONFIRM'){command({kind:'WORLD_BUY_MEDICINE'});view='WORLD';notice='携行薬を1個購入しました。HPは変わりません。';}
      else if(input.kind==='WORLD_USE_MEDICINE'&&stage==='WORLD_TREAT_CONFIRM'){command({kind:'WORLD_USE_MEDICINE'});view='WORLD';notice='携行薬を1個使い、主人公の傷を手当てしました。';}
      else if(input.kind==='WORLD_CLAIM_SALVAGE'&&stage==='WORLD_SALVAGE_CONFIRM'){command({kind:'WORLD_CLAIM_SALVAGE'});view='WORLD';notice='回収へ向かった結果を確認できます。';}
      else if(input.kind==='OPEN_JOURNAL'&&['HUB','PREPARATION','FIELD','SAFE','JOURNEY_RESULT','BATTLE_STATUS','TARGET','GROWTH'].includes(stage)){auxiliaryStack.push(view);view='JOURNAL';}
      else if(input.kind==='OPEN_STORY'&&stage==='JOURNAL'){const entry=projectPrototypeProgression(game,null,available).journal.story.entries.find(e=>e.entryId===input.entryId);if(!entry)throw Error('UNKNOWN_OBSERVED_STORY_ENTRY');command({kind:'STORY_OPEN',entryId:entry.entryId,pageIndex:null});auxiliaryStack.push(view);view='STORY';}
      else if(input.kind==='NEXT_STORY'&&stage==='STORY'){
        command({kind:'STORY_NEXT'});
        if (!game.presentation.narrative.cursor) {
          const previous = auxiliaryStack.pop();
          view = previous === 'TITLE' ? 'OPENING_OBJECTIVE' : previous;
        }
      }
      else if(input.kind==='CLOSE_STORY'&&stage==='STORY'){command({kind:'STORY_CLOSE'});view=auxiliaryStack.pop();}
      else if(input.kind==='SKIP_STORY'&&stage==='STORY'){
        command({kind:'STORY_SKIP',entryId:game.presentation.narrative.cursor.entryId});
        const previous = auxiliaryStack.pop();
        view = previous === 'TITLE' ? 'OPENING_OBJECTIVE' : previous;
      }
      else if(input.kind==='OPEN_GROWTH'&&['HUB','PREPARATION','FIELD','SAFE','JOURNEY_RESULT','JOURNAL'].includes(stage)){auxiliaryStack.push(view);loadoutDraft=structuredClone(game.progression.training.loadout);growthTab='OVERVIEW';view='GROWTH';}
      else if(input.kind==='GROWTH_TAB'&&stage==='GROWTH'){if(!['OVERVIEW','LEARN','LOADOUT'].includes(input.tab))throw Error('WRONG_VIEW');growthTab=input.tab;}
      else if(input.kind==='TRAIN'&&stage==='GROWTH'){command({kind:'TRAIN',lessonId:input.lessonId});notice='技を習得しました。使う技をセットできます。';}
      else if(input.kind==='CHOOSE_LOADOUT'&&stage==='GROWTH'){if(input.id!==null&&!game.progression.training.learned.includes(input.id))throw Error('NOT_LEARNED');loadoutDraft=changePrototypeLoadout(loadoutDraft,input.slot,input.id);}
      else if(input.kind==='CONFIRM_LOADOUT'&&stage==='GROWTH'){view='LOADOUT_CONFIRM';}
      else if(input.kind==='APPLY_LOADOUT'&&stage==='LOADOUT_CONFIRM'){command({kind:'PREPARE_TACTICS',loadout:loadoutDraft,policies:{}});view='GROWTH';notice='使う技をセットしました。';}
      else if(input.kind==='BACK'){
        if (['OPENING_SCENE','OPENING_OBJECTIVE'].includes(stage)) view = 'TITLE';
        else if(['WORLD_BUY_CONFIRM','WORLD_TREAT_CONFIRM','WORLD_SALVAGE_CONFIRM'].includes(stage))view='WORLD';
        else if(stage==='WORLD')view=auxiliaryStack.pop();
        else if(stage==='STORY'){command({kind:'STORY_CLOSE'});view=auxiliaryStack.pop();}
        else if(stage==='JOURNAL'||stage==='GROWTH'){view=auxiliaryStack.pop();if(stage==='GROWTH')loadoutDraft=null;}
        else if(stage==='LOADOUT_CONFIRM')view='GROWTH';
        else if(!view){
          const prior=navigation.snapshot().view;
          navigation.dispatch(input);
          if(prior==='ITEM_COMPARE'&&comparisonReturn){view=comparisonReturn;comparisonReturn=null;}
          else if(prior==='MAP'&&mapFromJourney){view='JOURNEY_RESULT';mapFromJourney=false;}
        }
        else if(stage==='INVENTORY')view=returnView==='HUB'||returnView==='PREPARATION'?null:returnView;
        else if(stage==='FIELD_MAP')view=game.expedition.location==='SAFE'?'SAFE':'FIELD';
        else if(stage==='MOVE_CONFIRM')view='FIELD_MAP';
        else if(stage==='ROSTER'){view=['HUB','MAP','PREPARATION'].includes(returnView)?null:returnView;formation=[...game.ownership.deployedIds];}
        else if(stage==='UPGRADE_CONFIRM')view=null;
        else if(stage==='RETURN_CONFIRM'||stage==='ENCOUNTER_CONFIRM')view=returnView;
        else if(stage==='SKILLS'){selection={abilityId:null,targetId:null,directive:null};inspectedSkillId=null;view='BATTLE';}
        else if(stage==='SKILL_DETAIL'){inspectedSkillId=null;view='SKILLS';}
        else if(['BATTLE_STATUS','RETREAT_CONFIRM'].includes(stage))view=stage==='RETREAT_CONFIRM'?'BATTLE_STATUS':battleReturnView;
        else if(stage==='TARGET')view='SKILLS';else if(stage==='DIRECTIVE')view='TARGET';else throw Error('NO_BACK_TARGET');
      }
      else throw Error('WRONG_VIEW');
      trace.push({source:'UI',input:structuredClone(input),view:displayedView(),revision:game.revision});
    }catch(e){error=diagnostic(e);trace.push({source:'UI_REJECTED',input:structuredClone(input),error,revision:game.revision});}
    return snapshot();
  }
  function advanceOne(){
    if(game.world.manualPause||game.combat?.phase!=='AUTO_PENDING')return snapshot();
    command({kind:'ADVANCE'},'AUTOMATIC');if(game.combat.phase==='SETTLED')view='RESULT';return snapshot();
  }
  return {snapshot,dispatch,advanceOne,trace:()=>structuredClone(trace),reproduction:()=>structuredClone({scope:prototypeScope,case:{seed,rosterSize,startAtTitle:showOpening,openingStyle,departureStyle,explorationStyle,directFieldBattle,autoRecoverAtBase},runtimeInitialInput:initialInput,normalSaveCreated:false,persisted:false,trace})};
}
