import {NecromanceOpeningRules} from '../../../../packages/cardinal-engine/dist/index.js';

// Independent display assumptions; no Runtime, codec, store or saved game is created.
export function recoveryDisplayFixture(d) {
  const site = id => ({id, label: NecromanceOpeningRules.site(id).label});
  return {
    scope: 'DECLARED_FAILURE_DISPLAY_NOT_RUNTIME_OUTCOME_OR_VALIDATED_SAVE',
    rulesetVersion: null,
    outcomes: {
      DEFEAT_BASE: {outcome:'DEFEAT', cause:'PROTAGONIST', site:site('B0'), hp:0},
      DEFEAT_SAFE: {outcome:'DEFEAT', cause:'PROTAGONIST', site:site('D1_SAFE'), hp:0},
      RESCUE_FAILED: {outcome:'DEFEAT', cause:'RESCUE', site:site('D1_SAFE'), hp:d.journey.resourcesAfter.hp},
      RETREAT_FIELD: {outcome:'RETREAT', cause:'RETREAT', site:site('D1_ENTRY'), hp:d.journey.resourcesAfter.hp}
    },
    confirmed: {
      wallet:{...d.journey.walletAfter}, resources:{...d.journey.resourcesAfter},
      itemId:d.preparation.items.DROP.before.id,
      itemName:d.preparation.items.DROP.before.name,
      plusLevel:d.preparation.items.DROP.before.plusLevel,
      individualId:d.preparation.individual.id, coreId:d.preparation.individual.coreId,
      individualName:d.preparation.individual.name,
      growth:{...d.preparation.individual.growth}
    },
    backup: {
      index:0, status:'DECLARED_ACCEPTED_EXAMPLE_NOT_CODEC_VERIFIED',
      label:'直前のバックアップ', site:site('D1_ENTRY'),
      context:'戦闘の途中', hp:d.resources.hp, sp:d.resources.sp
    },
    assumptions:[
      '敗北後の安全点は登録状況で異なる。撤退先は保存された実際の場所を使う',
      '今回の戦闘報酬はない。過去の確定財布・品・個体・成長を消去も再付与もしない',
      '読込後/復旧候補/保存中の面は独立した表示例。クリックで成功を作らない',
      'バックアップ候補の受理は表示上の仮定。実装時は正規codecの検査を必須とする'
    ]
  };
}
