import { fieldGrowth, growthFrame, journeyGrowth, masteryStep } from '../src/necromance/ResultGrowthPresentation.js';
import { initialJobProgression, jobThresholds, necromanceJobs } from '@necromance/core-runtime';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  NECROMANCE_EQUIPMENT_BOSS_BREAK_VERSION,
  NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_CYCLE_VERSION,
  NecromanceEquipmentRules,
  regionEditionForVersion,
} from '@necromance/cardinal-engine';
import type { NecromanceEquipmentItem } from '@necromance/cardinal-engine';
import {
  applyNecromanceCommand,
  createNecromanceGame,
  encodeNecromanceSave,
  projectNecromanceResults,
} from '@necromance/core-runtime';
import type { NecromanceJourneyResult, NecromanceSave, Operation } from '@necromance/core-runtime';
import { openFacility, restoreRecord, state, tab } from './cycle-test-driver.js';
import { chooseOpeningAuditInput } from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import { openingView } from '../src/necromance/OpeningView.js';
import {
  ADOPTED_RETOUCH_EQUIPMENT_ICON_KEYS,
  equipmentDisplayName,
  resolveAdoptedEquipmentIconByKey,
  type AdoptedEquipmentIconKey,
  type AdoptedEquipmentIconKind,
  type AdoptedEquipmentIconRarity,
} from '../src/necromance/EquipmentIconCatalog.js';
import { equipmentNameWithType } from '../src/necromance/EquipmentPresentation.js';

test('equipment names follow icon kind and rarity while preserving saved names', () => {
  const cases = [
    ['WEAPON', 'BASTION', '番所の剣', '鎖縛の剣', '深淵を裂く墓守剣'],
    ['WEAPON', 'WARDEN', '鐘鳴りの杖', '魂結びの杖', '死者の灯を喰らう墓灯杖'],
    ['WEAPON', 'GALE', '水門の弓', '亡霊狩りの弓', '敗軍の凱旋を射る弓'],
    ['WEAPON', 'EXECUTIONER', '納骨路の斧', '軍旗斬り', '重殻を砕き魂を割る斧'],
    ['WEAPON', 'AEGIS', '番所の槍', '凱旋路の槍', '深淵の底を突く槍'],
    ['WEAPON', 'ASSASSIN', '墓荒らしの短剣', '鍵開けの短剣', '影を縫い命を断つ短剣'],
    ['HEAD', 'BASTION', '番所の兜', '鐘鳴りの兜', '深淵を覗く墓守兜'],
    ['BODY', 'BASTION', '兵舎の鎧', '鎖縛の鎧', '死者の魂を纏う墓守鎧'],
    ['ARM', 'BASTION', '水門の籠手', '魂結びの籠手', '影を掴む墓守籠手'],
    ['ACCESSORY', 'BASTION', '凱旋路の護符', '亡霊狩りの護符', '深淵を守る墓守護符'],
    ['WEAPON', 'HEXBINDER', '鐘鳴りの杖', '魂結びの杖', '死者の灯を喰らう墓灯杖'],
  ] as const;
  for (const [slot, archetype, rare, epic, unique] of cases) {
    const item = { slot, archetype, name: '保存済みの装備名' };
    expect(equipmentDisplayName({ ...item, rarity: 'COMMON' })).toBe(item.name);
    expect(equipmentDisplayName({ ...item, rarity: 'MAGIC' })).toBe(item.name);
    expect(equipmentDisplayName({ ...item, rarity: 'RARE' })).toBe(rare);
    expect(equipmentDisplayName({ ...item, rarity: 'EPIC' })).toBe(epic);
    expect(equipmentDisplayName({ ...item, rarity: 'FLOOR_UNIQUE' })).toBe(unique);
    const fullCommon = NecromanceEquipmentRules.buildItem({
      id: `T_${slot}_${archetype}_C`, slot, archetype, rarity: 'COMMON', depth: 1, plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    });
    const fullMagic = NecromanceEquipmentRules.buildItem({
      id: `T_${slot}_${archetype}_M`, slot, archetype, rarity: 'MAGIC', depth: 1, plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    });
    const fullUnique = NecromanceEquipmentRules.buildItem({
      id: `T_${slot}_${archetype}_U`, slot, archetype, rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
      rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
    });
    expect(equipmentNameWithType(fullCommon)).toBe(fullCommon.name);
    expect(equipmentNameWithType(fullMagic)).toBe(fullMagic.name);
    expect(equipmentNameWithType(fullUnique)).toContain(unique);
    expect(equipmentNameWithType(fullUnique)).toContain(NecromanceEquipmentRules.archetypeLabel(archetype));
  }
  const wardenStaff = NecromanceEquipmentRules.buildItem({
    id: 'T_WARDEN_STAFF', slot: 'WEAPON', archetype: 'WARDEN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  const hexbinderStaff = NecromanceEquipmentRules.buildItem({
    id: 'T_HEXBINDER_STAFF', slot: 'WEAPON', archetype: 'HEXBINDER', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  expect(equipmentDisplayName(wardenStaff)).toBe('死者の灯を喰らう墓灯杖');
  expect(equipmentDisplayName(hexbinderStaff)).toBe('死者の灯を喰らう墓灯杖');
  expect(equipmentNameWithType(wardenStaff)).toBe('死者の灯を喰らう墓灯杖（破呪・武器）');
  expect(equipmentNameWithType(hexbinderStaff)).toBe('死者の灯を喰らう墓灯杖（冥術・武器）');
  const accUnique = NecromanceEquipmentRules.buildItem({
    id: 'T_ACC_UNIQUE', slot: 'ACCESSORY', archetype: 'ASSASSIN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 0,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  expect(equipmentNameWithType(accUnique)).toBe('深淵を守る墓守護符（会心・装飾品）');
});

const FORBIDDEN_PATTERN = /前衛|後衛|連携効果|霊力|再使用|18\/40|1,280 G|灯油|崩落王道|王都大門前|所持品\s+\d+\s*\/\s*\d+\s*枠/;
const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function applyOp(save: NecromanceSave, operation: Operation): NecromanceSave {
  const seq = (save.receipts.byProducer.STAGE3_TEST?.highWater ?? 0) + 1;
  return applyNecromanceCommand(save, {
    producerId: 'STAGE3_TEST',
    actionSeq: seq,
    commandId: 'STAGE3_TEST_' + seq,
    expectedRevision: save.revision,
    operation,
  }).save;
}

function winCurrentBattle(save: NecromanceSave, acquireChoice: 'ACQUIRE' | 'MATERIAL' = 'MATERIAL'): NecromanceSave {
  let s = save;
  for (let i = 0; i < 600 && s.combat && s.combat.phase !== 'SETTLED'; i++) {
    if (s.combat.phase === 'AUTO_PENDING') {
      s = applyOp(s, { kind: 'ADVANCE' });
    } else {
      const enemy = s.combat.participants.find(p => p.role === 'ENEMY')!;
      const heroRes = s.inventory.resourcesByOwner[s.identity.protagonistId];
      const loadout = s.progression.training?.loadout;
      const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
      const abilityId = s.combat.control?.enemyIntent && equipped.includes('NRA_HERO_BREAK') && heroRes.sp >= 15
        ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK';
      s = applyOp(s, { kind: 'ACT_TACTICAL', abilityId, targetId: enemy.id, directive: null, policyChanges: {} });
    }
  }
  for (const opp of s.ownership.opportunities.filter(o => o.choice === null)) {
    s = applyOp(s, { kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: acquireChoice });
  }
  return s;
}

function buildCanonicalClearedRoadSave(seed = 42): NecromanceSave {
  let s = createNecromanceGame({
    worldId: 'STAGE3_CANONICAL',
    seed,
    rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION,
  });

  // Sortie 1: acquire wolf + cistern
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winCurrentBattle(s, 'ACQUIRE');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  const wolfId = s.ownership.ownedIds[0];
  s = applyOp(s, { kind: 'PREPARE', deployedIds: [wolfId], core: 'DOMINION' });

  // Sortie 2: barracks + bridge
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  // Sortie 3: canal clue; Sorties 4-5: barracks combat to grow & collect col/remnants
  for (let i = 0; i < 3; i++) {
    s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    s = winCurrentBattle(s, 'MATERIAL');
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    if (i === 0) {
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
      s = winCurrentBattle(s, 'MATERIAL');
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    } else {
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
      s = winCurrentBattle(s, 'MATERIAL');
      s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
    }
    s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }

  // Sortie 6: clear deepest guardian
  s = applyOp(s, { kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  s = winCurrentBattle(s, 'MATERIAL');
  s = applyOp(s, { kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  return s;
}

function buildEquipmentUnlockedSave(seed = 42): NecromanceSave {
  const cleared = buildCanonicalClearedRoadSave(seed);
  const { versions } = regionEditionForVersion(NECROMANCE_LATEST_EXECUTION_VERSION)!.edition;
  expect(cleared.rules.rulesetVersion).toBe(versions.campaign);
  return applyOp(cleared, { kind: 'UPGRADE_EXECUTION', rulesetVersion: versions.equipment });
}

function buildMultiRarityDemoItems(rulesetVersion: string): NecromanceEquipmentItem[] {
  return [
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_WEAPON_MAGIC', slot: 'WEAPON', archetype: 'GALE', rarity: 'MAGIC', depth: 1, plusLevel: 1, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_WEAPON_RARE', slot: 'WEAPON', archetype: 'BASTION', rarity: 'RARE', depth: 1, plusLevel: 2, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_WEAPON_EPIC', slot: 'WEAPON', archetype: 'EXECUTIONER', rarity: 'EPIC', depth: 1, plusLevel: 3, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_WEAPON_UNIQUE', slot: 'WEAPON', archetype: 'GALE', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 4, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_HEAD_UNIQUE', slot: 'HEAD', archetype: 'WARDEN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_ARM_RARE', slot: 'ARM', archetype: 'AEGIS', rarity: 'RARE', depth: 1, plusLevel: 1, rulesetVersion,
    }),
    NecromanceEquipmentRules.buildItem({
      id: 'DEMO_ACC_UNIQUE', slot: 'ACCESSORY', archetype: 'ASSASSIN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion,
    }),
  ];
}

async function injectSave(page: Page, save: NecromanceSave) {
  await page.goto('/necromance-opening.html');
  await restoreRecord(page, { current: encodeNecromanceSave(save), generation: 1, backups: [], archives: [] });
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
}

async function assertCleanLayout(page: Page, label: string) {
  const check = await page.locator('#nb-opening').evaluate(root => {
    const stage = root.querySelector<HTMLElement>('[data-opening-stage]')!;
    const text = root.innerText;
    return {
      overflow: stage.scrollWidth > stage.clientWidth + 1,
      scrollWidth: stage.scrollWidth,
      clientWidth: stage.clientWidth,
      text,
    };
  });
  expect(check.overflow, `${label}: horizontal overflow ${check.scrollWidth} > ${check.clientWidth}`).toBe(false);
  expect(check.text, `${label}: forbidden sample/legacy wording`).not.toMatch(FORBIDDEN_PATTERN);
  expect(check.text, `${label}: zero emojis`).not.toMatch(EMOJI_PATTERN);
}

async function saveShot(page: Page, name: string, outputDir?: string) {
  if (!outputDir) return;
  await mkdir(outputDir, { recursive: true });
  await page.screenshot({ path: join(outputDir, name), animations: 'disabled', caret: 'hide' });
}

test('adopted 12 retouched icons and all 50 equipment icons resolve cleanly as transparent WebP', () => {
  const kinds: readonly AdoptedEquipmentIconKind[] = [
    'sword', 'staff', 'bow', 'axe', 'spear', 'dagger', 'head', 'body', 'arm', 'leg',
  ];
  const rarities: readonly AdoptedEquipmentIconRarity[] = [
    'COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE',
  ];

  expect(ADOPTED_RETOUCH_EQUIPMENT_ICON_KEYS).toHaveLength(12);
  let retouchCount = 0;
  for (const kind of kinds) {
    for (const rarity of rarities) {
      const key: AdoptedEquipmentIconKey = `${kind}:${rarity}`;
      const asset = resolveAdoptedEquipmentIconByKey(key);
      expect(asset.key).toBe(key);
      expect(asset.url.startsWith('data:image/webp;base64,')).toBe(true);
      expect(asset.width).toBe(128);
      expect(asset.height).toBe(128);
      if (asset.adoptedRetouch) retouchCount++;
    }
  }
  expect(retouchCount).toBe(12);
  for (const key of ADOPTED_RETOUCH_EQUIPMENT_ICON_KEYS) {
    expect(resolveAdoptedEquipmentIconByKey(key).adoptedRetouch).toBe(true);
  }
});

test('all 7 screens enforce current rules: common-only shop, starter sword atk 11, unique-only purple, inventory count 500, auto-dismantle reason, and quest rewards', () => {
  const save = buildEquipmentUnlockedSave(42);
  // Starter sword attack value remains 11 (initial WORN common sword at depth 1)
  const starterWeapon = save.inventory.equipment!.items.find(i => i.id === save.inventory.equipment!.equipped.WEAPON)!;
  expect(starterWeapon.stats.patk).toBe(11);
  expect(starterWeapon.rarity).toBe('COMMON');

  // Synthesize rich view state with all 5 rarities, unique drop, and completed quest
  const demoSave = structuredClone(save);
  const demoItems = buildMultiRarityDemoItems(demoSave.rules.rulesetVersion);
  demoSave.inventory.equipment!.items.push(...demoItems);
  demoSave.inventory.equipment!.equipped.HEAD = 'DEMO_HEAD_UNIQUE';
  demoSave.inventory.equipment!.equipped.ARM = 'DEMO_ARM_RARE';
  demoSave.inventory.equipment!.equipped.ACCESSORY = 'DEMO_ACC_UNIQUE';

  const baseResults = projectNecromanceResults(demoSave);
  const lastJourney = baseResults.journeys.at(-1)!;
  const uniqueWeapon = demoItems.find(i => i.id === 'DEMO_WEAPON_UNIQUE')!;
  const richJourney: NecromanceJourneyResult = {
    ...lastJourney,
    completedRequests: ['水路の救援'],
    battles: lastJourney.battles.map((b, idx) =>
      idx === 0
        ? {
            ...b,
            drops: [
              ...b.drops,
              { item: uniqueWeapon, autoDismantled: false, colGained: 0, remnantsGained: 0 },
              { item: { ...uniqueWeapon, id: 'DEMO_WEAPON_COMMON_AUTO', rarity: 'COMMON' as const }, autoDismantled: true, colGained: 5, remnantsGained: 1 },
            ],
          }
        : b,
    ),
  };
  const richResults = {
    ...baseResults,
    journeys: [...baseResults.journeys.slice(0, -1), richJourney],
  };

  const upgradedBefore = structuredClone(demoSave);
  const upgradedAfter = applyOp(demoSave, { kind: 'UPGRADE_ITEM', itemId: starterWeapon.id });

  const views = [
    ['09-gear', openingView(demoSave, 'prep', { prepCategory: 'equipment', gearView: 'overview' }, '').html],
    ['08-inventory', openingView(demoSave, 'prep', { prepCategory: 'equipment', gearView: 'inventory', inventoryFilter: 'WEAPON', gearSelectedItem: 'DEMO_WEAPON_UNIQUE' }, '').html],
    ['09-compare', openingView(demoSave, 'prep', { prepCategory: 'equipment', gearView: 'compare', gearSelectedItem: 'DEMO_WEAPON_UNIQUE' }, '').html],
    ['10-enhance', openingView(demoSave, 'prep', { prepCategory: 'equipment', gearView: 'enhance', gearSelectedItem: starterWeapon.id }, '').html],
    ['11-enhance-result', openingView(upgradedAfter, 'prep', { prepCategory: 'equipment', gearView: 'enhance-result', gearSelectedItem: starterWeapon.id }, '', undefined, false, undefined, undefined, { before: upgradedBefore, after: upgradedAfter, itemId: starterWeapon.id, rebuilt: false }).html],
    ['12-shop', openingView(demoSave, 'prep', { prepCategory: 'shop', shopSlot: 'WEAPON' }, '').html],
    ['11-results', openingView(demoSave, 'quests', { questCategory: 'results', journeyResult: richJourney.id }, '', richResults).html],
  ] as const;

  for (const [name, html] of views) {
    expect(html, `${name}: forbidden wording`).not.toMatch(FORBIDDEN_PATTERN);
    expect(html, `${name}: zero emojis`).not.toMatch(EMOJI_PATTERN);
  }

  // Shop must contain ONLY COMMON equipment items (no MAGIC/RARE/EPIC/FLOOR_UNIQUE)
  const shopHtml = views[5][1];
  expect(shopHtml).toContain('data-s3-screen="shop"');
  expect(shopHtml).toContain('通常品のみ');
  expect(shopHtml).not.toContain('data-rarity="MAGIC"');
  expect(shopHtml).not.toContain('data-rarity="RARE"');
  expect(shopHtml).not.toContain('data-rarity="EPIC"');
  expect(shopHtml).not.toContain('data-rarity="FLOOR_UNIQUE"');

  // Results combines reward detail in collapsed <details>, shows unique loot with FLOOR_UNIQUE, and shows quest reward
  const resultsHtml = views[6][1];
  expect(resultsHtml).toContain('data-s3-screen="results"');
  expect(resultsHtml).toContain('data-journey-detail');
  expect(resultsHtml).toContain('data-result-loot-item="DEMO_WEAPON_UNIQUE" data-rarity="FLOOR_UNIQUE"');
  expect(resultsHtml).toContain('依頼完了「水路の救援」');
  expect(resultsHtml).toContain('報酬明細');
  expect(resultsHtml).toContain('所持上限のため自動分解');
  expect(resultsHtml).toContain('data-auto-dismantled="DEMO_WEAPON_COMMON_AUTO"');
  expect(views[0][1]).toContain('data-equipment-inventory-count');
  expect(views[0][1]).toContain('/ 500');
  expect(views[1][1]).toContain('data-equipment-inventory-count');
  expect(views[1][1]).toContain('/ 500');

  // Also test no-drop results state and insufficient resources state
  const emptyJourney: NecromanceJourneyResult = {
    ...lastJourney,
    colGained: 0,
    remnantsGained: 0,
    medicineFound: 0,
    battles: [],
    completedRequests: [],
  };
  const emptyResultsHtml = openingView(demoSave, 'quests', { questCategory: 'results', journeyResult: emptyJourney.id }, '', {
    ...baseResults,
    journeys: [emptyJourney],
  }).html;
  expect(emptyResultsHtml).toContain('持ち帰った獲得品はありません。');
  expect(emptyResultsHtml).not.toMatch(FORBIDDEN_PATTERN);

  const brokeSave = structuredClone(demoSave);
  brokeSave.inventory.wallet.col = 0;
  brokeSave.inventory.wallet.researchRemnants = 0;
  const brokeEnhanceHtml = openingView(brokeSave, 'prep', { prepCategory: 'equipment', gearView: 'enhance', gearSelectedItem: starterWeapon.id }, '').html;
  expect(brokeEnhanceHtml).toContain('不足');
  expect(brokeEnhanceHtml).toContain('disabled');
  const brokeShopHtml = openingView(brokeSave, 'prep', { prepCategory: 'shop', shopSlot: 'WEAPON' }, '').html;
  expect(brokeShopHtml).toContain('不足');
  expect(brokeShopHtml).toContain('disabled');
});

test('interactive flow, state matrix, legacy save compatibility, purple-only-unique CSS, and 390x844/320x568 screenshots', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const shotDir = process.env.STAGE3_SHOT_DIR;

  // 1. Legacy save compatibility (pre-equipment cycle version & Stage2 equipment version)
  const legacyPreEquip = createNecromanceGame({
    worldId: 'STAGE3_LEGACY_PRE',
    seed: 19,
    rulesetVersion: NECROMANCE_OPENING_CYCLE_VERSION,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await injectSave(page, legacyPreEquip);
  await expect(page.locator('[data-home-tile="gear"]')).toBeDisabled();
  await openFacility(page, 'recovery');
  await expect(page.locator('.nc-camp-tabs [data-prep-category="shop"]')).toBeDisabled();
  await page.locator('nav [data-tab="home"]').click();
  await assertCleanLayout(page, 'legacy-pre-equip-home-390');

  const legacyStage2 = createNecromanceGame({
    worldId: 'STAGE3_LEGACY_S2',
    seed: 21,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  await injectSave(page, legacyStage2);
  await openFacility(page, 'equipment');
  await expect(page.locator('[data-s3-screen="gear"]')).toBeVisible();
  await assertCleanLayout(page, 'legacy-stage2-gear-390');
  await openFacility(page, 'shop');
  await expect(page.locator('[data-s3-screen="shop"]')).toBeVisible();
  await assertCleanLayout(page, 'legacy-stage2-shop-390');

  // 2. Canonical latest save: unlock equipment -> shop -> buy -> compare -> equip -> enhance -> result -> continue
  const clearedRoad = buildCanonicalClearedRoadSave(42);
  await injectSave(page, clearedRoad);

  // The campaign return initializes the inventory. Confirm the same-edition
  // equipment upgrade through the UI before using the shop.
  await openFacility(page, 'equipment');
  const { versions } = regionEditionForVersion(NECROMANCE_LATEST_EXECUTION_VERSION)!.edition;
  await expect(page.locator('[data-run="enable-equipment"]')).toBeVisible();
  await page.locator('[data-run="enable-equipment"]').click();
  await expect.poll(async () => (await state(page)).rules.rulesetVersion).toBe(versions.equipment);
  await expect(page.locator('[data-s3-screen="gear"]')).toBeVisible();

  // Verify adopted equipment icons rendered with naturalWidth > 0
  const iconCheck = await page.locator('[data-s3-screen="gear"] img[data-equipment-icon]').evaluateAll(imgs =>
    imgs.map(img => ({
      key: (img as HTMLImageElement).dataset.equipmentIcon,
      ok: (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
    })),
  );
  expect(iconCheck.length).toBe(5);
  for (const ic of iconCheck) expect(ic.ok, `icon ${ic.key} loaded`).toBe(true);

  // Shop buy -> inline banner -> compare -> equip -> enhance -> result -> continue
  await openFacility(page, 'shop');
  await expect(page.locator('[data-s3-screen="shop"]')).toBeVisible();
  await expect(page.locator('[data-s3-screen="shop"] [data-rarity="COMMON"]').first()).toBeVisible();
  await expect(page.locator('[data-s3-screen="shop"] [data-rarity="MAGIC"]')).toHaveCount(0);
  await expect(page.locator('[data-s3-screen="shop"] [data-rarity="RARE"]')).toHaveCount(0);
  await expect(page.locator('[data-s3-screen="shop"] [data-rarity="EPIC"]')).toHaveCount(0);
  await expect(page.locator('[data-s3-screen="shop"] [data-rarity="FLOOR_UNIQUE"]')).toHaveCount(0);

  await page.locator('[data-shop-select-archetype="EXECUTIONER"]').click();
  const beforeBuy = await state(page);
  await page.locator('[data-run="buy-item-EXECUTIONER"]').click();
  await expect.poll(async () => (await state(page)).revision).toBeGreaterThan(beforeBuy.revision);
  const afterBuy = await state(page);
  const bought = afterBuy.inventory.equipment!.items.at(-1)!;
  expect(afterBuy.inventory.wallet.col).toBeLessThan(beforeBuy.inventory.wallet.col);
  await expect(page.locator('[data-shop-bought]')).toContainText(bought.name);
  await saveShot(page, 'state-shop-just-bought-390.png', shotDir);
  await assertCleanLayout(page, 'shop-just-bought-390');

  // Jump from shop to compare and equip
  await page.locator(`[data-gear-goto-equip="${bought.id}"]`).click();
  await expect(page.locator('[data-s3-screen="compare"]')).toBeVisible();
  await assertCleanLayout(page, 'compare-bought-390');
  const beforeEquip = await state(page);
  await page.locator('[data-run="equip-item"]').click();
  await expect.poll(async () => (await state(page)).revision).toBeGreaterThan(beforeEquip.revision);
  expect((await state(page)).inventory.equipment!.equipped.WEAPON).toBe(bought.id);
  await expect(page.locator('[data-s3-screen="gear"]')).toBeVisible();

  // Enhance confirm -> result -> continue (verifying updated cost & remaining)
  await page.locator(`[data-gear-open-enhance="${bought.id}"]`).click();
  await expect(page.locator('[data-s3-screen="enhance"]')).toBeVisible();
  const beforeEnh = await state(page);
  await page.locator('[data-run="forge-upgrade"]').click();
  await expect.poll(async () => (await state(page)).revision).toBeGreaterThan(beforeEnh.revision);
  await expect(page.locator('[data-s3-screen="enhance-result"]')).toBeVisible();
  const afterEnh = await state(page);
  expect(afterEnh.inventory.equipment!.items.find(i => i.id === bought.id)!.plusLevel).toBe(1);
  // Continue -> returns to enhance confirm with updated +1 -> +2 and remaining resources
  await page.locator(`[data-gear-open-enhance="${bought.id}"]`).click();
  await expect(page.locator('[data-s3-screen="enhance"]')).toBeVisible();
  await expect(page.locator('[data-enhance-stage]')).toContainText('+1 → +2');

  // 3. Verify CSS rarity colors in real browser: ONLY FLOOR_UNIQUE uses purple hue; EPIC is gold/amber
  const rarityColors = await page.evaluate(() => {
    const root = document.querySelector('#nb-opening')!;
    const probe = document.createElement('div');
    probe.className = 'nc-s3-screen';
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    const out: Record<string, { color: string; border: string }> = {};
    for (const r of ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE']) {
      const el = document.createElement('span');
      el.className = 'nc-s3-rarity-badge nc-rarity-badge';
      el.dataset.rarity = r;
      el.textContent = r;
      probe.appendChild(el);
    }
    root.appendChild(probe);
    for (const r of ['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE']) {
      const el = probe.querySelector<HTMLElement>(`[data-rarity="${r}"]`)!;
      const cs = getComputedStyle(el);
      out[r] = { color: cs.color, border: cs.borderColor };
    }
    probe.remove();
    return out;
  });
  const isPurple = (rgbStr: string) => {
    const m = rgbStr.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
    if (!m) return false;
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return r > g + 25 && b > g + 25;
  };
  expect(isPurple(rarityColors.COMMON.border)).toBe(false);
  expect(isPurple(rarityColors.MAGIC.border)).toBe(false);
  expect(isPurple(rarityColors.RARE.border)).toBe(false);
  expect(isPurple(rarityColors.EPIC.border)).toBe(false);
  expect(isPurple(rarityColors.EPIC.color)).toBe(false);
  expect(isPurple(rarityColors.FLOOR_UNIQUE.border)).toBe(true);

  // 4. Canonical save with real FLOOR_UNIQUE drop & multiple items for all-7-screen captures at 390x844 and 320x568
  const richSave = buildEquipmentUnlockedSave(42);
  // Also buy a second weapon & head/body items legitimately so inventory & compare are rich
  let populated = applyOp(richSave, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'EXECUTIONER' });
  populated = applyOp(populated, { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'GALE' });
  await injectSave(page, populated);
  const boughtExecId = populated.inventory.equipment!.items.at(-2)!.id;

  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    const tag = `${width}x${height}`;
    await page.setViewportSize({ width, height });

    // 09 Gear
    await openFacility(page, 'equipment');
    await expect(page.locator('[data-s3-screen="gear"]')).toBeVisible();
    await assertCleanLayout(page, `09-gear-${tag}`);
    await saveShot(page, `09-gear-${tag}.png`, shotDir);

    // 08 Inventory
    await page.locator('[data-gear-open-inventory="WEAPON"]').click();
    await expect(page.locator('[data-s3-screen="inventory"]')).toBeVisible();
    await page.locator(`[data-gear-select-item="${boughtExecId}"]`).click();
    await assertCleanLayout(page, `08-inventory-${tag}`);
    await saveShot(page, `08-inventory-${tag}.png`, shotDir);

    // 09 Compare
    await page.locator(`[data-gear-open-compare="${boughtExecId}"]`).click();
    await expect(page.locator('[data-s3-screen="compare"]')).toBeVisible();
    await assertCleanLayout(page, `09-compare-${tag}`);
    await saveShot(page, `09-compare-${tag}.png`, shotDir);

    // 10 Enhance Confirm
    await page.locator('[data-gear-view="inventory"]').first().click();
    await page.locator('[data-gear-view="overview"]').first().click();
    const eqWepId = (await state(page)).inventory.equipment!.equipped.WEAPON;
    await page.locator(`[data-gear-open-enhance="${eqWepId}"]`).click();
    await expect(page.locator('[data-s3-screen="enhance"]')).toBeVisible();
    await assertCleanLayout(page, `10-enhance-${tag}`);
    await saveShot(page, `10-enhance-${tag}.png`, shotDir);

    // 11 Enhance Result
    const beforeUp = await state(page);
    await page.locator('[data-run="forge-upgrade"]').click();
    await expect.poll(async () => (await state(page)).revision).toBeGreaterThan(beforeUp.revision);
    await expect(page.locator('[data-s3-screen="enhance-result"]')).toBeVisible();
    await assertCleanLayout(page, `11-enhance-result-${tag}`);
    await saveShot(page, `11-enhance-result-${tag}.png`, shotDir);

    // 12 Shop
    await openFacility(page, 'shop');
    await expect(page.locator('[data-s3-screen="shop"]')).toBeVisible();
    await assertCleanLayout(page, `12-shop-${tag}`);
    await saveShot(page, `12-shop-${tag}.png`, shotDir);

    // 11 Adventure Results (collapsed + expanded detail check)
    await tab(page, 'home').click();
    await page.locator('[data-result-open]').first().click();
    await expect(page.locator('[data-s3-screen="results"]')).toBeVisible();
    await assertCleanLayout(page, `11-results-${tag}`);
    await saveShot(page, `11-results-${tag}.png`, shotDir);
  }

  // 5. Real canonical FLOOR_UNIQUE drop capture (worldId STAGE2_UNIQUE_UI_46707 drops unique ARM item in Stage2)
  let uniqueSave = createNecromanceGame({
    worldId: 'STAGE2_UNIQUE_UI_46707',
    seed: 42,
    rulesetVersion: NECROMANCE_EQUIPMENT_STAGE2_VERSION,
  });
  const sendU = (operation: Operation) => {
    const seq = (uniqueSave.receipts.byProducer.STAGE3_UI_FIXTURE?.highWater ?? 0) + 1;
    uniqueSave = applyNecromanceCommand(uniqueSave, {
      producerId: 'STAGE3_UI_FIXTURE',
      actionSeq: seq,
      commandId: 'STAGE3_UI_FIXTURE_' + seq,
      expectedRevision: uniqueSave.revision,
      operation,
    }).save;
  };
  const fightU = (definitionId: string) => {
    sendU({ kind: 'OPENING_ENCOUNTER', definitionId });
    for (let i = 0; i < 300 && uniqueSave.combat && uniqueSave.combat.phase !== 'SETTLED'; i++) {
      sendU(uniqueSave.combat.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : chooseOpeningAuditInput(uniqueSave));
    }
    expect(uniqueSave.combat?.outcome).toBe('VICTORY');
  };
  sendU({ kind: 'OPENING_BEGIN' });
  sendU({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  fightU('NBO_ENCOUNTER_FIRST');
  sendU({ kind: 'ACQUIRE', opportunityId: uniqueSave.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'ACQUIRE' });
  sendU({ kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  sendU({ kind: 'RECOVER' });
  sendU({ kind: 'TRAIN', lessonId: 'HERO' });
  sendU({ kind: 'PREPARE_TACTICS', policies: {}, loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null } });
  sendU({ kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  sendU({ kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  sendU({ kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  fightU('NBO_ENCOUNTER_GUARDIAN');
  for (const id of ['OBSERVE_REMAINS', 'LOOK_AROUND', 'CONFIRM_PASSAGE']) {
    sendU({ kind: 'OPENING_INVESTIGATE', investigationId: id });
  }
  sendU({ kind: 'RETURN' });
  for (let i = 0; i < 6; i++) {
    sendU({ kind: 'RECOVER' });
    sendU({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    fightU('NBO_ENCOUNTER_WOLF_REVISIT');
    sendU({ kind: 'ACQUIRE', opportunityId: uniqueSave.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'MATERIAL' });
    sendU({ kind: 'RETURN' });
  }
  const realUnique = uniqueSave.inventory.equipment!.items.find(i => i.rarity === 'FLOOR_UNIQUE');
  expect(realUnique).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });
  await injectSave(page, uniqueSave);
  await openFacility(page, 'equipment');
  await page.locator(`[data-gear-select-slot="${realUnique!.slot}"]`).click();
  await page.locator(`[data-gear-open-inventory="${realUnique!.slot}"]`).click();
  await page.locator(`[data-gear-select-item="${realUnique!.id}"]`).click();
  await assertCleanLayout(page, 'state-unique-inventory-390');
  await saveShot(page, 'state-unique-inventory-390.png', shotDir);
  await page.locator(`[data-gear-open-compare="${realUnique!.id}"]`).click();
  await assertCleanLayout(page, 'state-unique-compare-390');
  await saveShot(page, 'state-unique-compare-390.png', shotDir);

  // Also capture results screen containing the real FLOOR_UNIQUE drop
  const uniqueJourney = projectNecromanceResults(uniqueSave).journeys.find(j =>
    j.battles.some(b => b.drops.some(d => d.item.rarity === 'FLOOR_UNIQUE')),
  );
  if (uniqueJourney) {
    await tab(page, 'home').click();
    await page.locator('[data-result-open]').first().click();
    const pastBtn = page.locator(`[data-result-open="${uniqueJourney.id}"]`);
    if (await pastBtn.count()) {
      await page.locator('details:has([data-result-open]) > summary').first().click();
      await pastBtn.click();
    }
    await expect(page.locator(`[data-result-loot-item="${realUnique!.id}"][data-rarity="FLOOR_UNIQUE"]`)).toBeVisible();
    await assertCleanLayout(page, 'state-results-unique-390');
    await saveShot(page, 'state-results-unique-390.png', shotDir);
  }

  expect(errors).toEqual([]);
});

test('proper equipment names render without clipping at 390x844 and 320x568 including longest unique staff', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const shotDir = process.env.EQUIPMENT_NAMES_SHOT_DIR;

  const base = buildEquipmentUnlockedSave(42);
  const rv = base.rules.rulesetVersion;
  const wardenStaff = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_STAFF_WARDEN', slot: 'WEAPON', archetype: 'WARDEN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 3, rulesetVersion: rv,
  });
  const hexbinderStaff = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_STAFF_HEXBINDER', slot: 'WEAPON', archetype: 'HEXBINDER', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion: rv,
  });
  const uniqueAxe = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_AXE_UNIQUE', slot: 'WEAPON', archetype: 'EXECUTIONER', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 1, rulesetVersion: rv,
  });
  const rareBow = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_BOW_RARE', slot: 'WEAPON', archetype: 'GALE', rarity: 'RARE', depth: 1, plusLevel: 1, rulesetVersion: rv,
  });
  const magicSword = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_SWORD_MAGIC', slot: 'WEAPON', archetype: 'BASTION', rarity: 'MAGIC', depth: 1, plusLevel: 1, rulesetVersion: rv,
  });
  const uniqueHead = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_HEAD_UNIQUE', slot: 'HEAD', archetype: 'BASTION', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion: rv,
  });
  const uniqueBody = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_BODY_UNIQUE', slot: 'BODY', archetype: 'AEGIS', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion: rv,
  });
  const epicArm = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_ARM_EPIC', slot: 'ARM', archetype: 'EXECUTIONER', rarity: 'EPIC', depth: 1, plusLevel: 2, rulesetVersion: rv,
  });
  const uniqueAcc = NecromanceEquipmentRules.buildItem({
    id: 'EQ_NAME_ACC_UNIQUE', slot: 'ACCESSORY', archetype: 'ASSASSIN', rarity: 'FLOOR_UNIQUE', depth: 1, plusLevel: 2, rulesetVersion: rv,
  });

  const demoSave: NecromanceSave = {
    ...base,
    inventory: {
      ...base.inventory,
      equipment: {
        ...base.inventory.equipment!,
        equipped: {
          WEAPON: wardenStaff.id,
          HEAD: uniqueHead.id,
          BODY: uniqueBody.id,
          ARM: epicArm.id,
          ACCESSORY: uniqueAcc.id,
        },
        items: [
          wardenStaff,
          hexbinderStaff,
          uniqueAxe,
          rareBow,
          magicSword,
          uniqueHead,
          uniqueBody,
          epicArm,
          uniqueAcc,
          ...base.inventory.equipment!.items,
        ],
      },
    },
  };

  const assertNoTextClipping = async (selector: string, label: string) => {
    const checks = await page.locator(selector).evaluateAll(els =>
      els.map(el => {
        const cs = getComputedStyle(el);
        return {
          text: (el.textContent ?? '').trim(),
          overflowX: el.scrollWidth - el.clientWidth,
          textOverflow: cs.textOverflow,
          whiteSpace: cs.whiteSpace,
        };
      }),
    );
    expect(checks.length, `${label} matched elements`).toBeGreaterThan(0);
    for (const c of checks) {
      expect(c.textOverflow, `${label} "${c.text}" should not ellipsis`).not.toBe('ellipsis');
      expect(c.overflowX, `${label} "${c.text}" horizontal overflow`).toBeLessThanOrEqual(1);
    }
  };

  await injectSave(page, base);
  await openFacility(page, 'equipment');
  await expect(page.locator('#nb-opening [data-opening-stage]')).toBeVisible();

  const renderView = async (html: string) => {
    await page.evaluate((markup) => {
      const stage = document.querySelector('#nb-opening [data-opening-stage]');
      if (stage) stage.innerHTML = markup;
    }, html);
    await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('#nb-opening img')) as HTMLImageElement[];
      await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise<void>(res => {
        img.onload = () => res();
        img.onerror = () => res();
      })));
    });
  };

  for (const [width, height] of [[390, 844], [320, 568]] as const) {
    const w = String(width);
    await page.setViewportSize({ width, height });

    // 1. Gear overview (5 equipped slots + detail preview)
    await renderView(openingView(demoSave, 'prep', { prepCategory: 'equipment', gearView: 'overview', equipmentSlot: 'WEAPON' }, '').html);
    await expect(page.locator('[data-s3-screen="gear"]')).toBeVisible();
    await expect(page.locator('.nc-s3-slot-name').first()).toHaveText('死者の灯を喰らう墓灯杖');
    await expect(page.locator('.nc-s3-preview-name')).toHaveText('死者の灯を喰らう墓灯杖');
    await expect(page.locator('.nc-s3-preview-sub')).toContainText('破呪');
    await expect(page.locator('[data-s3-screen="gear"]')).toContainText('死者の魂を纏う墓守鎧');
    await expect(page.locator('[data-s3-screen="gear"]')).toContainText('深淵を守る墓守護符');
    await assertCleanLayout(page, `equip-names-gear-${w}`);
    await assertNoTextClipping('.nc-s3-slot-name, .nc-s3-preview-name', `gear-${w}`);
    await saveShot(page, `gear-overview-${w}.png`, shotDir);

    // 2. Inventory list (shows both WARDEN and HEXBINDER staffs with distinct archetype meta + MAGIC saved name)
    await renderView(openingView(demoSave, 'prep', {
      prepCategory: 'equipment', gearView: 'inventory', inventoryFilter: 'WEAPON', gearSelectedItem: hexbinderStaff.id,
    }, '').html);
    await expect(page.locator('[data-s3-screen="inventory"]')).toBeVisible();
    await expect(page.locator(`[data-gear-select-item="${wardenStaff.id}"]`)).toContainText('破呪');
    await expect(page.locator(`[data-gear-select-item="${wardenStaff.id}"]`)).toContainText('死者の灯を喰らう墓灯杖');
    await expect(page.locator(`[data-gear-select-item="${hexbinderStaff.id}"]`)).toContainText('冥術');
    await expect(page.locator(`[data-gear-select-item="${hexbinderStaff.id}"]`)).toContainText('死者の灯を喰らう墓灯杖');
    await expect(page.locator(`[data-gear-select-item="${magicSword.id}"]`)).toContainText(magicSword.name);
    await expect(page.locator('[data-inventory-compare-bar]')).toContainText('死者の灯を喰らう墓灯杖（破呪・武器）');
    await expect(page.locator('[data-inventory-compare-bar]')).toContainText('死者の灯を喰らう墓灯杖（冥術・武器）');
    await assertCleanLayout(page, `equip-names-inventory-${w}`);
    await assertNoTextClipping('.nc-s3-inv-name', `inventory-${w}`);
    await saveShot(page, `inventory-weapon-${w}.png`, shotDir);

    // 3. Compare screen (WARDEN vs HEXBINDER staff)
    await renderView(openingView(demoSave, 'prep', {
      prepCategory: 'equipment', gearView: 'compare', gearSelectedItem: hexbinderStaff.id,
    }, '').html);
    await expect(page.locator('[data-s3-screen="compare"]')).toBeVisible();
    await expect(page.locator('[data-s3-screen="compare"]')).toContainText('死者の灯を喰らう墓灯杖');
    await expect(page.locator('[data-s3-screen="compare"]')).toContainText('破呪');
    await expect(page.locator('[data-s3-screen="compare"]')).toContainText('冥術');
    await assertCleanLayout(page, `equip-names-compare-${w}`);
    await assertNoTextClipping('.nc-s3-compare-name', `compare-${w}`);
    await saveShot(page, `compare-staff-${w}.png`, shotDir);

    // 4. Enhance confirm screen (longest unique staff detail)
    await renderView(openingView(demoSave, 'prep', {
      prepCategory: 'equipment', gearView: 'enhance', gearSelectedItem: wardenStaff.id,
    }, '').html);
    await expect(page.locator('[data-s3-screen="enhance"]')).toBeVisible();
    await expect(page.locator('.nc-s3-enhance-name')).toHaveText('死者の灯を喰らう墓灯杖');
    await expect(page.locator('.nc-s3-enhance-meta')).toContainText('破呪');
    await assertCleanLayout(page, `equip-names-enhance-${w}`);
    await assertNoTextClipping('.nc-s3-enhance-name', `enhance-${w}`);
    await saveShot(page, `enhance-detail-${w}.png`, shotDir);
  }

  expect(errors).toEqual([]);
});

test('growth uses canonical tier steps, including unlocked first jobs, and collapses rank transitions', () => {
  const save = createNecromanceGame({worldId: 'GROWTH_VIEW', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION});
  const jobs = save.progression.jobs = initialJobProgression();
  expect(fieldGrowth(save)).toHaveLength(1);
  jobs.gate = 3;
  for (const current of ['WARRIOR', 'SOUL_MARSHAL', 'GHOST_GENERAL'] as const) {
    jobs.current = current;
    const steps = jobThresholds[necromanceJobs[current].tier];
    for (const [i, pt] of steps.entries()) {
      jobs.points[current] = pt;
      const step = masteryStep(jobs);
      expect(step).toEqual({rank: i + 1, value: 0, need: (steps[i + 1] ?? pt) - pt});
      expect(fieldGrowth(save)[1].after).toEqual(step);
    }
  }
  const gauge = {label: 'EXP', before: {rank: 1, need: 100, value: 50}, after: {rank: 4, need: 400, value: 30}, gain: 580};
  expect(growthFrame(gauge, .5)).toEqual({...gauge.before, value: 100});
  expect(growthFrame(gauge, .55)).toEqual({...gauge.after, value: 0});
  expect(growthFrame(gauge, 1)).toEqual(gauge.after);
});

test('journey uses historical HERO receipts, separates discarded XP and keeps each job independent', () => {
  const save = buildEquipmentUnlockedSave();
  const report = projectNecromanceResults(save);
  const journey = report.journeys.find(j => j.battles.some(b => b.grants.some(g => g.track === 'HERO')))!;
  const battle = journey.battles.find(b => b.grants.some(g => g.track === 'HERO'))!;
  const hero = battle.grants.find(g => g.track === 'HERO')!;
  const view = journeyGrowth(journey);
  expect(view.xp!.gain).toBe(journey.battles.reduce((n,b) => n + b.grants.filter(g => g.track === 'HERO').reduce((sum,g) => sum + b.xp - g.discardedXp, 0), 0));
  const old = {...journey, growth: undefined, additionalGrowth: undefined, battles: [battle]};
  const quest = {...hero, before: {level: 1, xp: 0}, after: {level: 1, xp: 7}, discardedXp: 0};
  const stacked = journeyGrowth({...old, additionalGrowth: [{afterBattles: 1, grants: [quest]}]});
  expect(stacked.xp!.gain).toBe(journeyGrowth(old).xp!.gain + 7);
  expect(journeyGrowth(old).xp!.before.rank).toBe(hero.before.level);
  expect(journeyGrowth({...old,battles: []}).xp).toBeUndefined();
  expect(journeyGrowth({...journey,battles: []}).xp!.gain).toBe(0);
  const capped = {...battle, grants: [{...hero, cap: hero.after.level, discardedXp: battle.xp}]};
  const mixed = journeyGrowth({...old, battles: [
    {...capped, mastery: {jobId: 'SOUL_MARSHAL', before: 11, after: 14, points: 3, stars: 2}},
    {...capped, mastery: {jobId: 'WARRIOR', before: 6, after: 50, points: 44, stars: 5}},
    {...capped, mastery: {points: 1, stars: 1}},
  ]});
  expect(mixed.xp!.after.need).toBe(0);
  expect(mixed.xp!.gain).toBe(0);
  expect(mixed.xp!.discarded).toBe(battle.xp * 3);
  expect(mixed.jobs.map(g => g.gain)).toEqual([3,44]);
  expect(mixed.jobs[0].effect).toContain('魔防 +2%');
  expect(mixed.jobs[0].after).toEqual({rank: 2, value: 2, need: 14});
  expect(mixed.jobs[1].after.rank).toBe(5);
  expect(mixed.unknown).toBe(1);
  const render = () => openingView(save, 'quests', {questCategory: 'results', journeyResult: journey.id}, '', report).html
    .match(/<article class="nc-s2-card nc-s3-xp-card[^]*?<\/article>/)![0];
  const original = render();
  save.progression.hero.level++;
  expect(render()).toBe(original);
});

test('mobile equipment keeps actions visible, previews safely and equips the chosen ID', async ({ page }) => {
  test.setTimeout(240000);
  const save = applyOp(buildEquipmentUnlockedSave(), { kind: 'BUY_ITEM', slot: 'WEAPON', archetype: 'EXECUTIONER' });
  const item = save.inventory.equipment!.items.at(-1)!;
  const selected = page.locator(`[data-gear-select-item="${item.id}"]`);
  const fitsStage = async () => {
    const bounds = await page.locator('[data-opening-stage]').evaluate(stage => ({
      x: stage.scrollWidth - stage.clientWidth,
      y: stage.scrollHeight - stage.clientHeight,
    }));
    expect(bounds.x).toBeLessThanOrEqual(1);
    expect(bounds.y).toBeLessThanOrEqual(1);
    await expect(page.locator('.eq-mobile .nc-s2-footer-actions')).toBeInViewport({ ratio: 0.99 });
  };
  await injectSave(page, save);
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await openFacility(page, 'equipment');
    await fitsStage();
    await page.locator('[data-gear-open-inventory="WEAPON"]').click();
    await page.locator('[data-select="inventorySort"]').selectOption('plus');
    await page.locator('[data-select="inventoryRarity"]').selectOption('COMMON');
    await selected.click();
    await fitsStage();
    await page.locator('[data-gear-open-compare]').click();
    await fitsStage();
    await page.locator('[data-gear-view="inventory"]').first().click();
    await page.locator('[data-gear-open-enhance]').click();
    await fitsStage();
    await page.locator('[data-gear-back]').click();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-forge-action="DISMANTLE_ITEM"]').click();
    await expect(page.locator('[data-forge-gain]')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: '閉じる' }).click();
    expect((await state(page)).revision).toBe(save.revision);
    if (width === 320) await page.locator('[data-gear-back]').click();
  }
  await page.locator('[data-run="equip-item"]').click();
  await expect.poll(async () => (await state(page)).inventory.equipment!.equipped.WEAPON).toBe(item.id);
  await fitsStage();
  await page.locator('[data-gear-open-inventory="WEAPON"]').click();
  await selected.click();
  await expect(page.locator('[data-forge-action="DISMANTLE_ITEM"]')).toHaveCount(0);
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  expect((await state(page)).inventory.equipment!.equipped.WEAPON).toBe(item.id);
});
