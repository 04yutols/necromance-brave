import type {FloorEcosystemBundle} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import {config} from '../data/masters.js';
import {CardinalFloorScaler as Scale} from '../scaling/CardinalFloorScaler.js';
import {CardinalMonsterAndSoulGenerator as Ecosystem} from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
export type CampaignFloorKind='NORMAL'|'BOUNDARY'|'CHAPTER';
export type FloorQuestObjective={kind:'COUNTER';key:string;required:number;label?:string}|{kind:'EXPLORE';spot:number;required:number}|{kind:'WEAPON';required:number}|{kind:'DELIVERY';col:number;lowOre:number;midOre:number}|{kind:'BOSS';required:number};
export interface FloorQuestDef {id:string;floor:number;chain:string;step:number;title:string;briefing:string;completion:string;prerequisite?:string;requiredForBoss:boolean;objectives:FloorQuestObjective[];reward:{col:number;lowOre:number;midOre:number;soulDust:number}}
const scenery=[['崩れた坑道','防毒幕'],['沈んだ街道','水位計'],['根に覆われた渡し場','胞子避けの帆'],['放棄された運搬橋','冷却塔'],['雪に埋もれた避難路','風雪観測器'],['浮島を結ぶ桟橋','避雷導線'],['漂流する連絡船','鎮魂灯'],['結晶に閉ざされた通路','屈折鏡'],['宙に浮いた架橋','重力錘'],['紅玉に覆われた回廊','終幕の階梯']];
export class CardinalFloorQuestGenerator {
 private static readonly cache=new Map<string,FloorQuestDef[]>();
 public static readonly rules=config.campaignQuestRules;
 public static readonly version=this.rules.version;
 public static floorKind(floor:number):CampaignFloorKind{Scale.assertFloor(floor);return floor%25===0?'CHAPTER':floor%5===0?'BOUNDARY':'NORMAL';}
 public static durationPlan(){let low=0,high=0;const floors=[];for(let floor=1;floor<=100;floor++){const kind=this.floorKind(floor),minutes=this.rules.floorMinutes[kind];low+=minutes[0];high+=minutes[1];floors.push({floor,kind,minutes});}return{targetHours:this.rules.targetHours,plannedHours:[low/60,high/60],scope:'DESIGN_BUDGET_NOT_MEASURED_PLAY_TIME',floors};}
 public static generate(floor:number,seed:number,suppliedEcosystem?:FloorEcosystemBundle):FloorQuestDef[]{
  Scale.assertFloor(floor);const cacheKey=`${floor}/${seed}/${this.version}`,cached=this.cache.get(cacheKey);if(cached&&!suppliedEcosystem)return structuredClone(cached);if(suppliedEcosystem&&suppliedEcosystem.floor!==floor)throw new Error('Campaign ecosystem floor mismatch');const e=suppliedEcosystem??Ecosystem.generateFloorEcosystem(floor,seed),kind=this.floorKind(floor),r=this.rules.groups[kind],tier=Scale.getTier(floor),[place,device]=scenery[tier-1],col=Scale.getBaseCol(floor),q:FloorQuestDef[]=[];
  const counter=(key:string,required:number):FloorQuestObjective=>({kind:'COUNTER',key,required,...(key.startsWith('QUEST_KILL_')?{label:e.monsters.find(m=>m.id===key.slice('QUEST_KILL_'.length))?.name}: {})}),explore=(spot:number,required:number):FloorQuestObjective=>({kind:'EXPLORE',spot,required});
  const add=(chain:string,step:number,title:string,briefing:string,completion:string,objectives:FloorQuestObjective[],requiredForBoss=true)=>{
   const story=this.rules.floorIncidents[floor-1];if(chain==='SUPPLY'&&step===1){title=story.title+'：'+title;briefing=story.incident+'\n'+briefing;}if(chain==='ARCHIVE'&&step===3)completion+='\n'+story.resolution;
   const id=`Q_F${String(floor).padStart(3,'0')}_${chain}_${step}`,previous=q.find(x=>x.chain===chain&&x.step===step-1),index=q.length;
   q.push({id,floor,chain,step,title:`第${floor}層 ${title}`,briefing,completion,prerequisite:previous?.id,requiredForBoss,objectives,reward:{col:Math.floor(col*this.rules.rewardColMultipliers[index]),lowOre:requiredForBoss?2:3,midOre:step===3?1:0,soulDust:step===3?2:0}});
  };
  add('SUPPLY',1,'巡回路に残された印',`${e.context.spots.field}から補給隊の標識が消えた。${place}へ通じる道を調べ、行き交う脅威を減らしてほしい。`,`巡回図に安全な道と危険な道を書き分けた。補給係は${device}の修復へ人手を回せる。`,[explore(1,80),counter('QUEST_NORMAL_WINS',Math.floor(r.patrol*.25))]);
  add('SUPPLY',2,'工房へ渡す修復材',`${device}の修復に使う鉱石と運搬費を、街の補給係へ届ける。仲間それぞれの財布には手を付けず、私の持ち分から用意する。`,`${device}の修復が始まった。{ally_tank}は搬送役と前線の交代手順を決め、私は次の巡回へ向かう。`,[{kind:'DELIVERY',col:col*r.deliveryColMult,lowOre:r.deliveryLowOre,midOre:0}]);
  add('SUPPLY',3,'前線へ届く足音',`${e.context.spots.outpost}に物資を届け切るため、周囲の道を確保し、現地で通用する武器を点検する。`,`補給係から前線へ到着の報告が届いた。{ally_heal}は各自の薬袋を確かめ、四人で次の出発日を決めた。`,[explore(2,100),{kind:'WEAPON',required:r.weaponPlus}]);
  add('ECOLOGY',1,'群れの移動を追う',`${e.monsters[0].name}と${e.monsters[1].name}の活動が${place}で重なっている。両方の群れを調べ、移動の変化を記録する。`,`二つの群れの動きに、${e.context.gimmick.name}の影響が見えた。{ally_dps}は危険種の通り道を地図へ記した。`,[counter(`QUEST_KILL_${e.monsters[0].id}`,r.speciesKills),counter(`QUEST_KILL_${e.monsters[1].id}`,r.speciesKills)]);
  add('ECOLOGY',2,'危険種の巣を断つ',`${e.context.spots.field}で${e.monsters[4].name}の脅威を減らす。討伐のたび、逃げ道と補給路を確かめながら記録を重ねる。`,`前線と外縁の間を行き来できるようになった。次は迷宮側から流れ込む脅威を止める。`,[counter(`QUEST_KILL_${e.monsters[4].id}`,r.eliteKills)]);
  add('ECOLOGY',3,'迷宮側の脅威を除く',`${e.monsters[5].name}が迷宮の出入口を脅かす。${e.context.spots.subDungeon}の外縁も調べ、封印へ向かう道と主へ直行する道を比較する。`,`迷宮の出入口を確保した。封印へ向かうか、そのまま主へ挑むかは、四人の判断に委ねられる。`,[counter(`QUEST_KILL_${e.monsters[5].id}`,r.eliteKills),explore(3,80)]);
  add('ARCHIVE',1,'欠けた碑文の写し',`${place}に残された碑文を写し、今の地図と照らし合わせる。古い地名と新しい道の食い違いを見つけたい。`,`一枚の写しでは結論は出ない。私は調べた場所を書き足し、記録係へ手渡した。`,[explore(1,100),counter('monoliths',1)]);
  add('ARCHIVE',2,'四人で確かめる手順',`${e.context.spots.shrine}を調べながら、受け流し、交代、弱点への体幹攻撃を実戦で試す。四人それぞれの判断で立て直せる手順を探す。`,`{ally_tank}が受け止め、{ally_dps}が交代を提案し、{ally_heal}が次の一手を支える。私は試した手順を記録した。`,[explore(4,80),counter('QUEST_TACTICS',20+tier*2)]);
  add('ARCHIVE',3,'決戦路の照合',`${e.context.spots.labyrinth}の道筋と巡回記録を照らし合わせる。大扉を見つけるだけでなく、出撃と帰還を支える記録を揃えてほしい。`,`巡回と補給、生態調査と碑文が一枚の攻略図にまとまった。私は{boss_name}へ向かう最後の道を確かめる。`,[explore(5,100),counter('monoliths',2),counter('QUEST_NORMAL_WINS',r.patrol)]);
  add('COMPANION',1,'野営の食卓',`${place}を歩く日の合間に、手に入れた食材で野営食を作る。急ぐ日にも、四人で準備を話す時間を取ろう。`,`温かな食事を囲み、それぞれが今日見つけたことを話した。明日は違う進路も試せそうだ。`,[counter('QUEST_MEALS',2)],false);
  add('COMPANION',2,'帰らなかった調査員',`先行調査隊の帰還が遅れている。救援信号を見つけたら、護衛対象を生かしたまま危険地帯を抜けてほしい。`,`救出した調査員から、まだ地図にない道の話を聞いた。四人の次の調査に役立てよう。`,[counter('vipSurvived',1)],false);
  add('COMPANION',3,'次の一歩のために',`{boss_name}との戦いを終えたら、四人でこの層の記録を読み返す。残した依頼と次の層へ持っていく準備を確かめよう。`,`{ally_dps}、{ally_tank}、{ally_heal}と、私たち四人の仕事を振り返った。この層で結んだ道は、後から来る者にも残る。`,[{kind:'BOSS',required:2}],false);
  if(kind!=='NORMAL'){
   add('BOUNDARY',1,'異変の残響を集める',`五層ごとの境界で${device}の記録に異常が現れた。周辺の群れを再調査し、通常の層との違いを確かめる。`,`境界の異常は局地的なものではない。補給係と記録係が共同で対抗策を練り始めた。`,[counter('QUEST_NORMAL_WINS',r.patrol),counter(`QUEST_KILL_${e.monsters[2].id}`,r.speciesKills)]);
   add('BOUNDARY',2,'対抗装備の点検',`境界の主への備えとして、武器の整備と薬の確保を行う。${device}の補強にも素材が必要だ。`,`工房から点検が終わった武器を受け取った。私は自分の戦い方に合わせて持ち出す一本を選ぶ。`,[{kind:'WEAPON',required:r.weaponPlus},{kind:'DELIVERY',col:col*2,lowOre:r.deliveryLowOre,midOre:2}]);
   add('BOUNDARY',3,'第二の前線を確保する',`${e.context.spots.outpost}と${e.context.spots.labyrinth}の二か所で対抗手順を試し、危険種の動きも追い続ける。`,`前線側と迷宮側から同じ報告が届いた。四人で役割を確認すれば、この境界を越えられる。`,[explore(2,100),explore(5,100),counter(`QUEST_KILL_${e.monsters[5].id}`,r.eliteKills)]);
   add('BOUNDARY',4,'出撃前の作戦会議',`巡回図と調査記録を広げ、境界の主にどう挑むかを相談する。封印を使う場合も、使わない場合も、予兆と交代の手順を揃えておこう。`,`{ally_tank}は前線を守る手順を提案した。{ally_dps}は別の進路を調べ、{ally_heal}は帰還までの薬を確かめる。私は四人の報告を地図に書き足した。`,[counter('QUEST_TACTICS',40+tier*3)]);
  }
  if(kind==='CHAPTER'){
   add('CHAPTER',1,'途絶した救援信号',`二十五層ごとの大きな境界で連絡が途切れた。調査の範囲を広げ、${e.monsters[3].name}の活動域から手掛かりを集める。`,`持ち帰った印をつなぐと、主の影響が複数の道に及んでいると分かった。`,[counter(`QUEST_KILL_${e.monsters[3].id}`,r.speciesKills),explore(1,100)]);
   add('CHAPTER',2,'封鎖区への補給',`長い決戦に備え、補給線をもう一本通す。主街の工房へ鉱石を届け、前線と祠へ物資を行き渡らせる。`,`物資を受け取った者たちから返事が届いた。私たちだけの攻略ではなく、この層全体の出撃になった。`,[{kind:'DELIVERY',col:col*4,lowOre:r.deliveryLowOre,midOre:4+tier},explore(4,100)]);
   add('CHAPTER',3,'記録を一つに結ぶ',`四つの生態調査と碑文を照合し、主が守り続けたものを推測する。まだ結論の出ない断片も、欠けたまま記録へ残そう。`,`記録係は、答えの出なかった箇所も消さずに残した。後から歩く誰かが、その続きへ辿り着けるように。`,[counter('monoliths',2),counter('QUEST_NORMAL_WINS',r.patrol)]);
   add('CHAPTER',4,'決戦前夜の誓い',`{boss_name}へ挑む前に、巡回、補給、実戦の手順を最後に確かめる。四人はそれぞれの判断を持ったまま、同じ門の前へ集まる。`,`私は{player_weapon}を確かめた。{ally_dps}、{ally_tank}、{ally_heal}も準備を終える。ここまでの道のりを背負って、四人で扉へ向かう。`,[{kind:'WEAPON',required:r.weaponPlus},counter('QUEST_TACTICS',60+tier*4)]);
  }
  if(!suppliedEcosystem){if(this.cache.size>=512)this.cache.delete(this.cache.keys().next().value!);this.cache.set(cacheKey,structuredClone(q));}return q;
 }
 public static validate(){const r=this.rules;if(r.floorIncidents.length!==100||new Set(r.floorIncidents.map(s=>s.title)).size!==100||r.floorIncidents.some((s,i)=>s.floor!==i+1||!s.incident||!s.resolution))throw new Error('Invalid floor incidents');if(r.version!=='1.0.0'||r.rewardColMultipliers.length!==20||r.rewardColMultipliers.some(v=>!Number.isSafeInteger(v)||v<0))throw new Error('Invalid campaign quest rules');for(const group of Object.values(r.groups))if(Object.values(group).some(v=>!Number.isSafeInteger(v)||v<1))throw new Error('Invalid campaign requirement');}
}
