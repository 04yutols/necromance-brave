import { NecromanceOpeningRules, NecromanceRules, necromanceCombatTuning, NECROMANCE_SUPPLY_CONTACT_VERSION,
  NECROMANCE_CAMPAIGN_COMMANDER_VERSION, canUpgradeNecromanceCampaign } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, canClaimOpeningSalvage, getNecromanceOpeningProgress, projectNecromanceWorld,
  projectNecromanceCampaign } from '@necromance/core-runtime';
import type { NecromanceSave, Operation } from '@necromance/core-runtime';

const producerId = 'OPENING_UI';
export function openingCommand(save: NecromanceSave, operation: Operation) {
  const actionSeq = (save.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
  return { producerId, actionSeq, commandId: producerId + '_' + actionSeq, expectedRevision: save.revision, operation };
}

const errors: Record<string, string> = {
  SAFE_POINT_REQUIRED: '安全点で操作できます。',
  RECONSTRUCTION_REQUIRED: '離散した死霊を再構成するか、出撃から外してください。',
  RECOVERY_REQUIRED: '出発する前に主人公を回復してください。',
  GROWTH_REQUIRED: '勇者と死霊術の両方が Lv.' + necromanceCombatTuning.learnedMinimumLevel + ' に達すると学べます。',
  ACQUISITION_CHOICE_REQUIRED: '先に残された身体の扱いを選んでください。',
  INVALID_FORMATION: '出撃できる死霊は3体までです。',
  RETURN_ROUTE_UNKNOWN: '拠点へ続く帰還経路を確かめてください。',
  DUPLICATE_LOADOUT: '別の枠に装着されています。元の枠を先に空けてください。',
  WORLD_MANUALLY_PAUSED: '準備または戦闘の演出画面から世界時間を再開してください。',
  WORLD_READING_PAUSED: '読んでいる物語を閉じてください。',
  WORLD_HIDDEN_PAUSED: '画面を表示してから操作してください。',
  WORLD_UPGRADE_REQUIRES_B0: '縁辺の拠点へ帰還してから世界時計へ切り替えてください。',
  CAMPAIGN_OPENING_RETURN_REQUIRED: '序盤の調査を終え、縁辺の拠点に帰還してください。',
  CAMPAIGN_PASSAGE_UNCONFIRMED: '下り道を調べると進めます。',
  SUPPLY_CONTACT_UNAVAILABLE: 'いま聞ける報告はありません。',
  SUPPLY_TRADE_UNAVAILABLE: '補給隊の報告を読んだ後、縁辺の拠点で取引できます。',
  SUPPLY_MEDICINE_SOLD_OUT: '携行薬は売り切れです。',
  SUPPLY_INSUFFICIENT_COL: '所持金が足りません。',
  SUPPLY_TREATMENT_UNAVAILABLE: '携行薬は遠征中、戦闘の合間に傷を手当てできます。',
  STORAGE_CONFLICT: '別のタブで進行が更新されました。',
  STORE_STOPPED: '保存を読み直してください。',
  EQUIPMENT_SYSTEM_REQUIRED: '武具システムに対応していません。',
  EQUIPMENT_NOT_FOUND: '指定された装備が見つかりません。',
  EQUIPMENT_EQUIPPED_PROTECTED: '装着中の装備は分解できません。',
  EQUIPMENT_MAX_PLUS: '強化上限に達しています。',
  INSUFFICIENT_COL: '所持金が足りません。',
  INSUFFICIENT_REMNANTS: '研究残滓が足りません。',
  LINK_POINTS_MISMATCH: '連結補正の配分が正しくありません。',
  EQUIPMENT_SLOT_MISMATCH: '装備枠が一致しません。',
};
export const diagnostic = (error: unknown) => (error as { diagnostic?: { code?: string } })?.diagnostic?.code ?? '';
export const openingError = (error: unknown) => errors[diagnostic(error)] ?? '操作を確定できませんでした。状態を確認してください。';

export function unavailable(save: NecromanceSave, operation: Operation) {
  try {
    applyNecromanceCommand(save, openingCommand(save, operation));
    return '';
  } catch (error) {
    return openingError(error);
  }
}

const milestones = [
  ['NBO_BEGIN', '旅の目的を確かめる'],
  ['NBO_EDGE', '王都の入口へ向かう'],
  ['NBO_FIRST', '入口の魔狼を退ける'],
  ['NBO_DECIDE', '残された身体の扱いを決める'],
  ['NBO_PREPARE', '街道の退避場所を確保する'],
  ['NBO_SURVEY', '崩落した街道を調べる'],
  ['NBO_GUARDIAN', '街道の奥の番獣を退ける'],
  ['NBO_REMNANT', '亡骸を調べる'],
  ['NBO_BANDIT', '周囲を見渡す'],
  ['NBO_PASSAGE', '街道の先を確かめる'],
  ['NBO_RETURN', '縁辺の拠点へ帰る'],
] as const;
export const objective = (save: NecromanceSave) =>
  milestones.find(([id]) => !save.story!.results[id])?.[1] ??
  (save.expedition.siteId !== 'B0' ? '序盤の調査は完了。帰還して次の地域への準備を整えられます。' :
    save.campaign ? '確保した連絡路の深度 ' + save.campaign.connectedThrough + ' から探索を再開する。' : '幽霊都市への連絡路を開く。');
export const completedObjectives = (save: NecromanceSave) =>
  [...milestones, ['NBO_SHELL', '殻の跡が続く横道を調べた'], ['NBO_WISP', '灯の浮かぶ回廊を調べた']]
    .filter(([id]) => save.story!.results[id]).map(([id, title]) => ({ id, title }));

export interface Choice {
  id: string;
  title: string;
  description: string;
  label: string;
  operation: Operation;
}

export const atDepartureHub = (save: NecromanceSave) => save.expedition.siteId === 'B0' && !save.campaign?.active;

export const isDepartureDestination = (choice: Choice) =>
  choice.operation.kind === 'OPENING_MOVE' || choice.operation.kind === 'CAMPAIGN_ENTER';

export function departureDestinationTitle(save: NecromanceSave, choice: Choice) {
  return choice.operation.kind === 'CAMPAIGN_ENTER' && save.campaign ?
    '連絡路 深度 ' + save.campaign.connectedThrough : choice.title;
}
const routes: Record<string, string> = {
  B0: '出発した拠点。回復や編成の見直しができます。',
  D1_ENTRY: '王都へ続く入口。魔狼の縄張りです。',
  D1_SAFE: '街道の安全点。回復、編成、訓練ができます。',
  D1_STREET: '崩落した街道。調査して先へ進みます。',
  D1_SIDE_SHELL: '寄り道。殻の跡が残る横道を探ります。',
  D1_SIDE_WISP: '寄り道。淡い灯の浮かぶ回廊を探ります。',
  D1_GATE: '本筋。街道の奥で番獣に備えます。',
};
const labels = { ACQUIRE: '死霊にする', MATERIAL: '素材を採る', PASS: '見送る' } as const;
const choiceNotes = { ACQUIRE: '残滓から新しい個体を結びます。費用なし。', MATERIAL: '研究素材を採ります。個体は増えません。', PASS: '何も採らずに先へ進みます。' } as const;

export function explorationChoices(save: NecromanceSave): Choice[] {
  const view = getNecromanceOpeningProgress(save);
  if (view.pendingAcquisitions.length) {
    return view.pendingAcquisitions.flatMap(pending => {
      const body = save.ownership.opportunities.find(item => item.opportunityId === pending.opportunityId)!;
      return pending.choices.map(value => {
        const choice = value as keyof typeof labels;
        return { id: pending.opportunityId + '_' + choice, title: labels[choice],
          description: NecromanceRules.species(body.speciesId).skeletonDefinition.nameJa + 'の身体。' + choiceNotes[choice],
          label: labels[choice], operation: { kind: 'ACQUIRE', opportunityId: pending.opportunityId, choice } };
      });
    });
  }
  if (view.canBegin) return [{ id: 'begin', title: '旅に出る理由', description: '親友と結ばれた主人公が、旅の目的を確かめます。', label: '旅の目的を確かめる', operation: { kind: 'OPENING_BEGIN' } }];
  const investigations = view.investigations.map(i => ({ id: i.id, title: i.label, description: '現在地で調査します。結果は依頼の記録に残ります。', label: i.label, operation: { kind: 'OPENING_INVESTIGATE', investigationId: i.id } } as const));
  const encounters = view.encounters.map(e => {
    const definition = NecromanceOpeningRules.encounter(e.id);
    return { id: e.id, title: definition.origin === 'UNKNOWN' ? '番獣' : NecromanceRules.species(definition.speciesId).skeletonDefinition.nameJa,
      description: definition.origin === 'UNKNOWN' ? '強敵。事前に安全点で準備できます。' : '通常戦。勝利すると身体の扱いを選べます。',
      label: '戦闘を始める', operation: { kind: 'OPENING_ENCOUNTER', definitionId: e.id } } as const;
  });
  const moves = view.moves.map(site => ({ id: site.id, title: site.label, description: routes[site.id],
      label: site.label + 'へ進む', operation: { kind: 'OPENING_MOVE', destinationId: site.id } } as const));
  if (view.location.id !== 'B0') moves.sort((a, b) => Number(b.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(b.id)) - Number(a.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(a.id)));
  const optional: Choice[] = canClaimOpeningSalvage(save) ? [{ id: 'shared-salvage', title: '共有の回収場',
    description: '任意の回収。補給隊と到着が重なると、一組だけが物資を回収できます。',
    label: '共有の回収場へ向かう', operation: { kind: 'WORLD_CLAIM_SALVAGE' } }] : [];
  const context: Choice[] = [];
  if (view.location.id !== 'B0') context.push({id:'return',title:'拠点へ帰還',label:'拠点へ帰還する',
    description:'確かめた帰路を使って戻ります。帰還だけではHPとSPは回復しません。',operation:{kind:'RETURN'}});
  if (save.world) {
    const world = projectNecromanceWorld(save), contact = world.contact;
    if (save.world.manualPause) context.push({id:'world-resume',title:'世界時間を再開',label:'世界時間を再開する',
      description:'自分で停止した世界時間を再開します。',operation:{kind:'WORLD_SET_PAUSE',paused:false}});
    if (world.reportAvailable) context.push({id:'world-observe',title:'補給隊の報告',label:'補給隊の報告を読む',
      description:'届いた報告を確認します。読んだ情報だけが取引や案内に反映されます。',operation:{kind:'WORLD_OBSERVE_SUPPLY'}});
    if (contact?.canTalk) context.push({id:'world-talk',title:'補給隊との接触',label:'回収場の様子を聞く',
      description:'現地で行き会った補給隊に、回収場と脇道の様子を聞きます。',operation:{kind:'WORLD_CONTACT_SUPPLY'}});
    if (contact && contact.medicine > 0 && save.expedition.location === 'FIELD') context.push({id:'world-use-medicine',title:'携行薬で手当て',
      label:'携行薬を使う',description:'携行薬1個。現在の回復量 '+contact.treatment+' HP。戦闘の合間に主人公を手当てします。',operation:{kind:'WORLD_USE_MEDICINE'}});
    if (contact?.shop) context.push({id:'world-buy',title:'携行薬を補充',label:'携行薬を1個買う',
      description:'在庫 '+contact.shop.stock+' 個。1個 '+contact.shop.price+' Col。',operation:{kind:'WORLD_BUY_MEDICINE'}});
  }
  if (view.location.id === 'B0' && view.complete && save.rules.rulesetVersion === NECROMANCE_SUPPLY_CONTACT_VERSION) {
    context.push({id:'campaign-enable',title:'幽霊都市への連絡路',label:'幽霊都市への連絡路を開く',
      description:'序盤の調査記録と個体を保ち、次の地域への経路を開きます。',operation:{kind:'UPGRADE_EXECUTION',rulesetVersion:NECROMANCE_CAMPAIGN_COMMANDER_VERSION}});
  } else if (save.campaign && projectNecromanceCampaign(save).canEnter) {
    context.push({id:'campaign-enter',title:'前回の続きへ',label:'連絡路へ向かう',
      description:'接続済みの連絡路から冒険を再開します。',operation:{kind:'CAMPAIGN_ENTER'}});
    if (canUpgradeNecromanceCampaign(save.rules.rulesetVersion,NECROMANCE_CAMPAIGN_COMMANDER_VERSION)) context.push({id:'campaign-update',
      title:'接続済みの物語を更新',label:'物語の最新版へ切り替える',description:'保存を保管して、対応する物語の経路へ更新します。',
      operation:{kind:'UPGRADE_EXECUTION',rulesetVersion:NECROMANCE_CAMPAIGN_COMMANDER_VERSION}});
  }
  return [...investigations, ...encounters, ...moves, ...optional, ...context];
}

export function explorationKind(save: NecromanceSave, item: Choice) {
  const op=item.operation;
  if(op.kind==='OPENING_MOVE')return op.destinationId==='B0'?'帰路':op.destinationId.startsWith('D1_SIDE_')?'寄り道':'移動';
  if(op.kind==='OPENING_ENCOUNTER'){
    const e=NecromanceOpeningRules.encounter(op.definitionId);
    return e.eventId&&!save.story?.results[e.eventId]?'遭遇':'任意の再戦';
  }
  if(op.kind==='OPENING_INVESTIGATE')return '調査';
  if(op.kind==='ACQUIRE')return '身体の扱い';
  if(op.kind==='RETURN')return '帰還';
  if(op.kind==='OPENING_BEGIN')return '目的';
  if(op.kind==='WORLD_CLAIM_SALVAGE')return '任意の回収';
  if(op.kind==='WORLD_USE_MEDICINE'||op.kind==='WORLD_BUY_MEDICINE')return '手当て・補給';
  if(op.kind==='UPGRADE_EXECUTION'||op.kind==='CAMPAIGN_ENTER')return '次の地域';
  return '報告・接触';
}

export function recommendedExplorationChoice(save: NecromanceSave, items=explorationChoices(save)) {
  if(getNecromanceOpeningProgress(save).pendingAcquisitions.length)return undefined;
  const done=(id:string)=>Boolean(save.story?.results[id]);
  const nextId=!done('NBO_BEGIN')?'begin':!done('NBO_EDGE')?'D1_ENTRY':!done('NBO_FIRST')?'NBO_ENCOUNTER_FIRST':
    !done('NBO_PREPARE')?'D1_SAFE':!done('NBO_SURVEY')?(items.some(i=>i.id==='SURVEY_STREET')?'SURVEY_STREET':'D1_STREET'):
    !done('NBO_GUARDIAN')?'NBO_ENCOUNTER_GUARDIAN':!done('NBO_REMNANT')?'OBSERVE_REMAINS':
    !done('NBO_BANDIT')?'LOOK_AROUND':!done('NBO_PASSAGE')?'CONFIRM_PASSAGE':!done('NBO_RETURN')?'return':
    save.expedition.siteId!=='B0'?'return':save.campaign?'campaign-enter':'campaign-enable';
  const direct=items.find(i=>i.id===nextId);
  if(direct)return direct;
  if(['NBO_ENCOUNTER_GUARDIAN','OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'].includes(nextId)) {
    const forward=items.find(i=>i.id==='D1_GATE');if(forward)return forward;
  }
  return items.find(i=>i.operation.kind==='OPENING_MOVE'&&i.operation.destinationId!=='B0'&&!i.operation.destinationId.startsWith('D1_SIDE_'));
}

export function explorationPreview(save:NecromanceSave, operation:Operation) {
  try {
    const after=applyNecromanceCommand(save,openingCommand(save,operation)).save;
    return {reason:'',ticks:save.world&&after.world&&!['OPENING_ENCOUNTER','CAMPAIGN_HUNT','CAMPAIGN_CONFRONT'].includes(operation.kind)
      ?after.world.tick-save.world.tick:null};
  }catch(error){return {reason:openingError(error),ticks:null};}
}
