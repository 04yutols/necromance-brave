import { NecromanceOpeningRules, NecromanceRules, necromanceCombatTuning } from '@necromance/cardinal-engine';
import { applyNecromanceCommand, canClaimOpeningSalvage, getNecromanceOpeningProgress } from '@necromance/core-runtime';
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
  milestones.find(([id]) => !save.story!.results[id])?.[1] ?? '序盤の調査を終えた。拠点から再出撃できます。';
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
    label: '選んだ場所へ移動', operation: { kind: 'OPENING_MOVE', destinationId: site.id } } as const));
  if (view.location.id !== 'B0') moves.sort((a, b) => Number(b.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(b.id)) - Number(a.id !== 'B0' && !save.expedition.visitedSiteIds!.includes(a.id)));
  const optional: Choice[] = canClaimOpeningSalvage(save) ? [{ id: 'shared-salvage', title: '共有の回収場',
    description: '任意の回収。補給隊と到着が重なると、一組だけが物資を回収できます。',
    label: '共有の回収場へ向かう', operation: { kind: 'WORLD_CLAIM_SALVAGE' } }] : [];
  return [...investigations, ...encounters, ...moves, ...optional];
}
