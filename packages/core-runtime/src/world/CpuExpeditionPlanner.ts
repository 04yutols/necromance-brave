import {CardinalWorldRules as Rules,CardinalCpuPlanner,CardinalEconomyRules as Economy,SPOTS,weaponAttack,type CpuCandidate} from '@necromance/cardinal-engine';
import type {GameRuntime} from '../GameRuntime.js';
import {BlacksmithAndSoulLabEngine as Forge} from '../town/BlacksmithAndSoulLabEngine.js';
import {AssetTransaction as Assets} from '../town/AssetTransaction.js';
import type{WorldCommand,WorldParty,WorldSaveV3} from './WorldTypes.js';

export class CpuExpeditionPlanner {
  public static choose(world:WorldSaveV3,p:WorldParty,g:GameRuntime):WorldCommand{
    const policy=Rules.rules.policies[p.policyId],player=g.save.inventory.player,c=g.combat;
    if(c){
      if(p.battleDriver?.boss&&p.battleDriver.operationCount>=Rules.rules.world.cpuBossRetreatOperations&&c.nextActor()?.role==='PLAYER'&&(player.hp/player.maxHp*10000<policy.minimumLeaderHpBps||player.sp<10&&player.potions.hp===0))return{kind:'RETREAT_BOSS'};
      const outgoing=c.party.find(a=>c.formation.isFront(a)&&a.activePostDelay>0&&a.hp>0);
      if(outgoing&&c.formation.switchCooldown===0&&c.formation.responder(outgoing,c.enemy)&&(p.policyId==='EXPLORER'||g.quests.views().some(q=>!q.claimed&&q.objectives.some(o=>o.kind==='COUNTER'&&o.key==='QUEST_TACTICS'))))return{kind:'SWITCH'};
      return{kind:'COMBAT_OPERATION'};
    }
    const views=g.quests.views().sort((a,b)=>Number(b.requiredForBoss)-Number(a.requiredForBoss)||a.id.localeCompare(b.id));
    const hp=g.party.reduce((n,a)=>n+a.hp,0)/g.party.reduce((n,a)=>n+a.maxHp,0)*10000;
    if(!g.atTown&&!g.save.run.isAntiCrystalLocked&&(player.hp/player.maxHp*10000<policy.minimumLeaderHpBps||hp<policy.minimumPartyHpBps||views.some(q=>q.ready)))return{kind:'RETURN_TOWN'};
    if(g.atTown){
      const ready=views.find(q=>q.ready);if(ready)return{kind:'CLAIM_QUEST',id:ready.id};
      if(p.lastProcessedTownVisitSeq!==p.townVisitSeq)return{kind:'TOWN_BATCH'};
      if(g.save.profile.unallocatedStatPoints>0)return{kind:'ALLOCATE_STAT',stat:policy.allocationOrder[p.planner.allocationCursor%policy.allocationOrder.length] as 'STR'|'VIT'|'AGI'|'DEX'};
      const active=Object.values(p.quests.instances).filter(q=>q.status==='ACCEPTED').length;
      const offer=views.find(q=>q.unlocked&&!('accepted' in q&&q.accepted));
      if(active<Rules.rules.world.maxActiveQuests&&offer)return{kind:'ACCEPT_QUEST',id:offer.id};
      const best=[...g.save.inventory.playerWeaponArsenal].filter(w=>w.weaponType===player.weaponType).sort((a,b)=>weaponAttack(b)-weaponAttack(a)||a.id.localeCompare(b.id))[0];
      if(best&&weaponAttack(best)>weaponAttack(g.save.inventory.playerEquippedWeapon))return{kind:'EQUIP_WEAPON',id:best.id};
      const spare=g.save.inventory.playerWeaponArsenal.find(w=>!w.sockets.some(Boolean)&&w.id!==best?.id);
      if(spare)return{kind:'SELL_WEAPON',id:spare.id};
      if(player.potions.hp<policy.desiredHpPotions&&g.save.inventory.playerWallet.col>=Economy.col(g.floor,Economy.rules.potions.hp))return{kind:'BUY_POTION',potion:'hp'};
      const upgrade=views.filter(q=>!q.claimed&&'accepted'in q&&q.accepted).flatMap(q=>q.objectives).filter(o=>o.kind==='WEAPON').reduce((n,o)=>Math.max(n,o.kind==='WEAPON'?o.required:0),0);
      const w=g.save.inventory.playerEquippedWeapon;
      if(w.plusLevel<upgrade&&w.plusLevel<w.maxPlusLevel){const cost=Forge.getUpgradeRequirement(w.floor,w.plusLevel);if(Assets.afford(g.save.inventory.playerWallet,{col:cost.col,[cost.oreType]:cost.oreCount})&&(w.plusLevel<5||p.planner.riskyForgeAttempts<Economy.rules.allyRiskyAttemptCap))return{kind:'FORGE',id:w.id};}
      const newer=g.market.stock.filter(w=>w.rarity==='COMMON'&&w.weaponType===player.weaponType&&w.floor>g.save.inventory.playerEquippedWeapon.floor&&Assets.afford(g.save.inventory.playerWallet,{col:w.price})).sort((a,b)=>weaponAttack(b)-weaponAttack(a))[0];
      if(newer&&weaponAttack(newer)>weaponAttack(w))return{kind:'BUY_WEAPON',id:newer.id};
    }
    if(g.save.run.pendingChest)return{kind:'RESOLVE_CHEST',choice:'DISARM'};
    if(g.save.run.pendingCamp){
      const food=g.save.inventory.playerIngredients??Economy.emptyIngredients();
      const grade=(['PREMIUM','MID','BASIC'] as const).find(grade=>Object.entries(Economy.meal(grade).cost).every(([k,v])=>food[k as keyof typeof food]>=v))!;
      return{kind:'COOK',grade};
    }
    if(!(g.state.milestoneFlags&1)&&g.state.spotExplorePct[1]>=50){
      return g.atTown?{kind:'START_SPOT',spot:2}:g.save.run.activeSpotId===SPOTS[2]?this.node(g):{kind:'RETURN_TOWN'};
    }
    const mandatory=g.quests.missingForBoss(),door=!!(g.state.milestoneFlags&256),boss=world.world.bosses[g.floor];
    if(!mandatory.length&&door){
      if(boss.state==='AVAILABLE')return{kind:'BEGIN_BOSS'};
      if(boss.state==='DEFEATED'&&g.floor<100){if(!g.atTown)return{kind:'RETURN_TOWN'};return{kind:'MOVE_FLOOR',floor:g.floor+1};}
    }
    const needed=new Set<number>();
    for(const q of views.filter(q=>!q.claimed&&'accepted'in q&&q.accepted))for(let i=0;i<q.objectives.length;i++){
      if(q.progress[i].value>=q.progress[i].required)continue;const o=q.objectives[i];
      if(o.kind==='EXPLORE')needed.add(o.spot);
      else if(o.kind==='COUNTER'){
        if(o.key==='QUEST_TACTICS')needed.add(4);
        else if(o.key==='monoliths')needed.add(5);
        else if(o.key==='QUEST_MEALS'||o.key==='vipSurvived')needed.add(1);
        else if(o.key.startsWith('QUEST_KILL_')){const slot=g.ecosystem.monsters.findIndex(m=>m.id===o.key.slice(11));needed.add(slot===2?3:slot===3||slot===5?5:1);}
        else needed.add(1);
      }else needed.add(1);
    }
    if(!(g.state.milestoneFlags&1))needed.add(g.state.spotExplorePct[1]>=50?2:1);
    if(!door&&mandatory.length===0)needed.add(5);
    if(!boss.sealed&&p.policyId==='CAUTIOUS')needed.add(3);
    if(!needed.size)needed.add(g.state.spotExplorePct[1]<100?1:5);
    for(const spot of [...needed])if(!g.progression.unlocked(SPOTS[spot])){needed.delete(spot);needed.add(g.progression.unlocked(SPOTS[2])&&!(g.state.milestoneFlags&1)?2:1);}
    const resourceGap=views.filter(q=>!q.claimed&&'accepted'in q&&q.accepted).some(q=>q.objectives.some((o,i)=>['WEAPON','DELIVERY'].includes(o.kind)&&q.progress[i].value<q.progress[i].required));
    const intents=new Map<string,WorldCommand>(),features:CpuCandidate[]=[];
    for(const spot of needed){
      const key=`SPOT/${spot}`,observation=p.knowledge.monsterObservations[`${g.floor}/${spot}`]??{wins:0,losses:0};
      const next:WorldCommand=g.atTown?{kind:'START_SPOT',spot}:g.save.run.activeSpotId!==SPOTS[spot]?{kind:'RETURN_TOWN'}:this.node(g);
      intents.set(key,next);features.push({key,quest:10000,growth:spot===1&&resourceGap?5000:0,discovery:g.state.spotExplorePct[spot]===0?10000:g.state.spotExplorePct[spot]<100?5000:0,cooperation:0,risk:10000*(1-(observation.wins+2)/(observation.wins+observation.losses+4)),time:10000,cost:0});
    }
    const selected=CardinalCpuPlanner.select(p.policyId,features,p.planner.goalKey).selectedKey;
    p.planner.goalKey=selected??undefined;
    return selected?intents.get(selected)!:{kind:'WAIT',ticks:Rules.rules.world.decisionTicks};
  }
  private static node(g:GameRuntime):WorldCommand{
    const cards=g.routeCards();
    const objectives=g.quests.views().filter(q=>!q.claimed&&'accepted'in q&&q.accepted).flatMap(q=>q.objectives.filter((_,i)=>q.progress[i].value<q.progress[i].required));
    const wanted=new Set<string>();
    for(const o of objectives)if(o.kind==='COUNTER'){
      if(o.key==='monoliths')wanted.add('NODE_08_MONOLITH');
      if(o.key==='QUEST_MEALS')wanted.add('NODE_05_SAFE_CAMP');
      if(o.key==='vipSurvived')wanted.add('NODE_06_VIP_RESCUE');
      if(o.key.startsWith('QUEST_KILL_')&&g.ecosystem.monsters.findIndex(m=>m.id===o.key.slice(11))>=4)wanted.add('NODE_02_ELITE');
    }
    const knownTarget=(c:typeof cards[number])=>(c.revealed||g.state.resolvedNodes.includes(c.node.id))&&wanted.has(c.node.type);
    const first=cards.sort((a,b)=>Number(knownTarget(b))-Number(knownTarget(a))||Number(g.state.resolvedNodes.includes(a.node.id))-Number(g.state.resolvedNodes.includes(b.node.id))||a.node.lane-b.node.lane)[0];
    return first?{kind:'SELECT_NODE',nodeId:first.node.id}:{kind:'RETURN_TOWN'};
  }
}
