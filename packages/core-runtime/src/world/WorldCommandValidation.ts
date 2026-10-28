import {WorldRuntimeError,worldInteger,type WorldCommand} from './WorldTypes.js';
const reject:(code:string)=>never=code=>{throw new WorldRuntimeError(code);};
const fields:Record<WorldCommand['kind'],string[]>={ACCEPT_QUEST:['id'],CLAIM_QUEST:['id'],START_SPOT:['spot','depth'],SELECT_NODE:['nodeId'],BEGIN_BOSS:[],RETURN_TOWN:[],TOWN_BATCH:[],SWITCH:[],RETREAT_BOSS:[],COMBAT_OPERATION:['action'],MOVE_FLOOR:['floor'],WAIT:['ticks'],BUY_POTION:['potion'],BUY_WEAPON:['id'],EQUIP_WEAPON:['id'],SELL_WEAPON:['id'],FORGE:['id'],COOK:['grade'],RESOLVE_CHEST:['choice'],ALLOCATE_STAT:['stat']};
export function validateWorldCommand(input:unknown):asserts input is WorldCommand{
  if(!input||typeof input!=='object'||Array.isArray(input))reject('INVALID_COMMAND');
  const c=input as WorldCommand;if(!Object.hasOwn(fields,c.kind)||Object.keys(c).some(k=>k!=='kind'&&!fields[c.kind].includes(k)))reject('INVALID_COMMAND');
  for(const key of ['id','nodeId'] as const)if(key in c){const value=Reflect.get(c,key);if(typeof value!=='string'||!value||value.length>256)reject('INVALID_COMMAND');}
  if(fields[c.kind].includes('id')&&(!('id'in c)||!c.id)||fields[c.kind].includes('nodeId')&&(!('nodeId'in c)||!c.nodeId))reject('INVALID_COMMAND');
  switch(c.kind){
    case 'START_SPOT':worldInteger(c.spot,1,5);if(c.depth!==undefined)worldInteger(c.depth,1,15);break;
    case 'MOVE_FLOOR':worldInteger(c.floor,1,100);break;
    case 'WAIT':worldInteger(c.ticks,1,60);break;
    case 'BUY_POTION':if(!['hp','cleanse'].includes(c.potion))reject('INVALID_COMMAND');break;
    case 'COOK':if(!['BASIC','MID','PREMIUM'].includes(c.grade))reject('INVALID_COMMAND');break;
    case 'RESOLVE_CHEST':if(!['DISARM','OPEN'].includes(c.choice))reject('INVALID_COMMAND');break;
    case 'ALLOCATE_STAT':if(!['STR','VIT','AGI','DEX'].includes(c.stat))reject('INVALID_COMMAND');break;
    case 'COMBAT_OPERATION':if(c.action!==undefined){if(!c.action||typeof c.action!=='object'||!['ULTIMATE','SKILL','SOUL','NORMAL','LIGHT','MID','HEAVY','PARRY','GUARD','PROVOKE','BUFF','HEAL','POTION','CLEANSE'].includes(c.action.kind)||Object.keys(c.action).some(k=>!['kind','targetId','skillId','targetRow'].includes(k)))reject('INVALID_COMMAND');for(const key of ['targetId','skillId','targetRow'] as const)if(c.action[key]!==undefined&&(typeof c.action[key]!=='string'||c.action[key]!.length>256))reject('INVALID_COMMAND');if(c.action.kind==='SKILL'&&!c.action.skillId||c.action.targetRow!==undefined&&!['FRONT','BACK'].includes(c.action.targetRow))reject('INVALID_COMMAND');}break;
  }
}
