import { expect, test } from '@playwright/test';
import {
  canonicalJson,
  getRegisteredRegions,
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
  NecromanceEquipmentRules,
  regionEditionForVersion,
} from '@necromance/cardinal-engine';
import type { NecromanceEquipmentItem } from '@necromance/cardinal-engine';
import {
  actorStats,
  actorStats18,
  applyNecromanceCommand,
  createNecromanceGame,
  jobCurrentBps,
  necromanceJobStatLabels,
  necromanceJobs,
  type NecromanceSave,
  type Operation,
} from '@necromance/core-runtime';
import { BattlePlayback } from '../src/necromance/BattlePlayback.js';
import {
  buildPreparationIntentText,
  equipmentHeroComparison,
  gearPreparation,
  resolveComparisonOpponent,
  rosterPreparation,
  summarizePreparationJob,
  summarizePreparationUndead,
  undeadRoleLabel,
} from '../src/necromance/PreparationViews.js';
import {
  resolveBattleSkillValidityNote,
  tacticalBattle,
} from '../src/necromance/TacticalBattle.js';

const dummyButton = (id: string, label: string, _op: Operation, reason?: string) =>
  `<button type="button" data-run="${id}"${reason ? ' disabled' : ''}>${label}</button>`;

function buildPreparedSave(options?: {
  jobUnlocked?: boolean;
  jobId?: keyof typeof necromanceJobs;
  awakeningUnlocked?: boolean;
  withDefeatedOpponent?: boolean;
}): NecromanceSave {
  const latestEquipmentVersion = regionEditionForVersion(NECROMANCE_LATEST_EXECUTION_VERSION)!.edition.versions.equipment;
  const save = createNecromanceGame({
    worldId: 'IMPROVE_A_TEST',
    seed: 20270101,
    rulesetVersion: latestEquipmentVersion,
  });

  // Equip starter 5 slots + add a candidate weapon with clear positive AND negative trade-offs.
  const starter = NecromanceEquipmentRules.starterSet('IMPROVE_A_TEST', 3, false, 'SHOP', save.rules.rulesetVersion);
  const candidateWeapon: NecromanceEquipmentItem = NecromanceEquipmentRules.buildItem({
    id: 'CAND_WEAPON_HEAVY',
    slot: 'WEAPON',
    archetype: NECROMANCE_EQUIPMENT_ARCHETYPES[1],
    rarity: 'RARE',
    equipmentClass: 'DROP',
    depth: 3,
    plusLevel: 2,
    rulesetVersion: save.rules.rulesetVersion,
  });
  // Ensure guaranteed trade-off against equipped weapon (positive patk, negative agi or matk)
  const equippedWeapon = starter.items.find(i => i.id === starter.equipped.WEAPON)!;
  const candidateAdjusted: NecromanceEquipmentItem = {
    ...candidateWeapon,
    stats: {
      ...candidateWeapon.stats,
      patk: equippedWeapon.stats.patk + 12,
      agi: Math.max(0, equippedWeapon.stats.agi - 4),
      matk: Math.max(0, equippedWeapon.stats.matk - 3),
    },
  };
  // Also ensure equippedWeapon has positive agi & matk so candidateAdjusted creates genuine negative deltas
  const adjustedStarterItems = starter.items.map(item =>
    item.id === equippedWeapon.id
      ? { ...item, stats: { ...item.stats, agi: item.stats.agi + 6, matk: item.stats.matk + 5 } }
      : item,
  );
  save.inventory.equipment = {
    items: [...adjustedStarterItems, candidateAdjusted],
    equipped: { ...starter.equipped },
    lottery: { attempts: 0, uniqueWins: 0 },
  };
  save.progression.hero = { level: 12, xp: 0 };
  save.progression.necromancy = { level: 12, xp: 0 };

  // Jobs state
  if (options?.jobUnlocked) {
    const jobId = options.jobId ?? 'RIFT_KNIGHT';
    save.progression.jobs = {
      current: jobId,
      gate: 3,
      points: { [jobId]: 120 },
      firstGroups: [],
      recentReplay: {},
    };
  } else {
    save.progression.jobs = {
      current: 'WARRIOR',
      gate: 1,
      points: {},
      firstGroups: [],
      recentReplay: {},
    };
  }

  // Unlock all 3 deployment slots while preserving openingProgress.board structure
  save.progression.highestSafeDepth = 6;
  const boardRecord = (save.openingProgress?.board ?? {}) as { definitionAreas?: Record<string, Record<string, unknown>> };
  boardRecord.definitionAreas ??= {};
  for (const { region } of getRegisteredRegions()) {
    for (const unlock of region.deploymentUnlocks) {
      boardRecord.definitionAreas[unlock.afterAreaClear] = {
        ...(boardRecord.definitionAreas[unlock.afterAreaClear] ?? {}),
        returnedAfterClear: true,
      };
    }
  }

  // Add 3 real undead individuals: Wolf (追撃, awakened), Bone (強打, unawakened), Armor (庇う, dispersed)
  const makeUndead = (id: string, name: string, speciesId: string, dispersed: boolean) => ({
    individualId: id,
    coreId: `CORE_${id}`,
    name,
    origin: { kind: 'ECOLOGICAL_MONSTER' as const, speciesId, sourceDepth: 2 },
    growth: { level: 10, xp: 0 },
    policy: 'ASSAULT' as const,
    favorite: false,
    dispersedExpeditionId: dispersed ? 'EXP_1' : null,
  });
  save.actors.undeadById = {
    U_WOLF: makeUndead('U_WOLF', '影狼', 'NRS_WOLF', false),
    U_BONE: makeUndead('U_BONE', '朽骸骨', 'NRS_SKELETON', false),
    U_ARMOR: makeUndead('U_ARMOR', '古鎧兵', 'NRS_ARMOR', true),
  };
  save.ownership.ownedIds = ['U_WOLF', 'U_BONE', 'U_ARMOR'];
  save.ownership.deployedIds = ['U_WOLF', 'U_BONE', 'U_ARMOR'];

  // Populate resources for hero & undead
  const heroStats = actorStats(save, save.identity.protagonistId);
  save.inventory.resourcesByOwner[save.identity.protagonistId] = { hp: heroStats.maxHp, sp: heroStats.maxSp };
  for (const id of save.ownership.ownedIds) {
    const st = actorStats(save, id);
    save.inventory.resourcesByOwner[id] = {
      hp: save.actors.undeadById[id].dispersedExpeditionId ? 0 : st.maxHp,
      sp: st.maxSp,
    };
  }

  if (options?.awakeningUnlocked) {
    save.progression.awakening = {
      free: false,
      units: {
        U_WOLF: { points: 0, awakened: true },
        U_BONE: { points: 3, awakened: false },
        U_ARMOR: { points: 5, awakened: false },
      },
      bosses: [],
      ledger: [],
      pending: [],
    };
  }

  if (options?.withDefeatedOpponent) {
    save.combat = {
      encounterId: 'ENC_DEF_1',
      definition: {
        speciesId: 'NRS_ARMOR',
        rank: 'ELITE',
        depth: 4,
        level: 12,
        stats: { maxHp: 420, maxSp: 60, atk: 44, def: 28, agi: 16, dex: 18 },
        rewardXp: 120,
        rewardCol: 100,
      },
      depth: 4,
      count: 60,
      participants: [],
      phase: 'SETTLED',
      activeId: null,
      storyActor: { origin: { kind: 'PERSON', sourceId: 'TEST_BOSS' }, label: '廃門の守衛' },
      control: {
        objective: 'DEFEAT',
        hazard: 'POISON',
        pendingDirective: null,
        policies: {},
        enemyIntent: null,
        interruptImmuneUntil: 0,
        effects: [],
        statuses: [],
        skipActorId: null,
        metrics: {
          heroDamage: 180, undeadDamage: 90, enemyDamage: 240, prevented: 30,
          interrupts: 1, expiredDirectives: 0, heroOpportunities: 5, undeadOpportunities: 4,
          enemyOpportunities: 5, spSpent: 40, dispersed: 1,
        },
      },
      outcome: 'DEFEAT',
      actionCount: 14,
    };
  }

  return save;
}

function buildTrialBattleSave() {
  let save = createNecromanceGame({
    worldId: 'IMPROVE_A_BATTLE',
    seed: 20270101,
    rulesetVersion: NECROMANCE_OPENING_DEMON_FORM_ALL_JOBS_VERSION,
    purpose: 'DEMON_FORM_TRIAL',
  });
  const run = (operation: Operation) => applyNecromanceCommand(save, {
    producerId: 'IMPROVE_A',
    actionSeq: save.revision + 1,
    commandId: 'IA_' + save.revision,
    expectedRevision: save.revision,
    operation,
  }).save;
  save = run({ kind: 'JOB_TRIAL_BATTLE', encounter: 'C' });
  while (save.combat?.phase === 'AUTO_PENDING') save = run({ kind: 'ADVANCE' });
  return { save, run };
}

test('A: equipment comparison values match actorStats18 including negative deltas', () => {
  const save = buildPreparedSave({ jobUnlocked: true, jobId: 'RIFT_KNIGHT' });
  const beforeSnapshot = canonicalJson(save);
  const candidateId = 'CAND_WEAPON_HEAVY';
  const heroId = save.identity.protagonistId;

  const comparison = equipmentHeroComparison(save, candidateId)!;
  expect(comparison).toBeTruthy();

  const eq = save.inventory.equipment!;
  const expectedBefore = actorStats18(save, heroId);
  const equippedCandidateSave: NecromanceSave = {
    ...save,
    inventory: {
      ...save.inventory,
      equipment: {
        ...eq,
        equipped: { ...eq.equipped, [comparison.candidate.slot]: candidateId },
      },
    },
  };
  const expectedAfter = actorStats18(equippedCandidateSave, heroId);

  expect(comparison.before).toEqual(expectedBefore);
  expect(comparison.after).toEqual(expectedAfter);
  expect(comparison.rows.some(r => r.delta > 0)).toBe(true);
  expect(comparison.rows.some(r => r.delta < 0)).toBe(true);
  for (const row of comparison.rows) {
    expect(row.before).toBe(expectedBefore[row.key]);
    expect(row.after).toBe(expectedAfter[row.key]);
    expect(row.delta).toBe(expectedAfter[row.key] - expectedBefore[row.key]);
  }

  // Inventory bar shows current -> after and includes negative delta (highest-priority negative stat for slot)
  const firstNeg = comparison.rows.find(r => r.delta < 0)!;
  expect(firstNeg).toBeTruthy();
  const invHtml = gearPreparation(save, {
    gearView: 'inventory',
    equipmentSlot: 'WEAPON',
    gearSelectedItem: candidateId,
  }, dummyButton);
  expect(invHtml).toContain('data-inventory-compare-bar');
  expect(invHtml).toContain(`${expectedBefore.patk}→${expectedAfter.patk}`);
  expect(invHtml).toContain(`class="is-neg" data-inventory-delta-stat="${firstNeg.key}" data-before="${firstNeg.before}" data-after="${firstNeg.after}" data-delta="${firstNeg.delta}"`);
  expect(invHtml).toContain(`${firstNeg.before}→${firstNeg.after}`);

  // Compare screen preserves item delta table AND shows exact hero totals with negative deltas
  const compareHtml = gearPreparation(save, {
    gearView: 'compare',
    equipmentSlot: 'WEAPON',
    gearSelectedItem: candidateId,
  }, dummyButton);
  expect(compareHtml).toContain('data-gear-hero-compare');
  expect(compareHtml).toContain(`data-hero-compare-stat="patk" data-before="${expectedBefore.patk}" data-after="${expectedAfter.patk}" data-delta="${expectedAfter.patk - expectedBefore.patk}"`);
  expect(compareHtml).toContain(`data-hero-compare-stat="agi" data-before="${expectedBefore.agi}" data-after="${expectedAfter.agi}" data-delta="${expectedAfter.agi - expectedBefore.agi}"`);
  expect(compareHtml).toContain(`${expectedBefore.agi} → ${expectedAfter.agi}`);

  // Read-only guarantee
  expect(canonicalJson(save)).toBe(beforeSnapshot);
});

test('A: rosterPreparation renders cross-cut job, 3 undead slots with unawakened/awakened labels, opponent, and 1-2 sentence intent', () => {
  // 1. Unlocked job + awakened/unawakened/dispersed undead + unknown opponent
  const save = buildPreparedSave({ jobUnlocked: true, jobId: 'RIFT_KNIGHT', awakeningUnlocked: true });
  const beforeSnapshot = canonicalJson(save);

  const jobSummary = summarizePreparationJob(save);
  expect(jobSummary.unlocked).toBe(true);
  expect(jobSummary.label).toBe(necromanceJobs.RIFT_KNIGHT.label);
  const expectedBps = jobCurrentBps(save.progression.jobs!);
  for (const [stat, bps] of Object.entries(expectedBps)) {
    const label = necromanceJobStatLabels[stat as keyof typeof necromanceJobStatLabels];
    expect(jobSummary.bonusText).toContain(`${label} +${bps / 100}%`);
  }

  const undeadSlots = summarizePreparationUndead(save);
  expect(undeadSlots).toHaveLength(3);
  expect(undeadSlots[0].role).toBe(undeadRoleLabel('NRS_WOLF'));
  expect(undeadSlots[0].awakeningStatus).toBe('AWAKENED');
  expect(undeadSlots[0].awakeningLabel).toContain('覚醒済');
  expect(undeadSlots[0].awakeningEffectLine).not.toContain('未発動');

  expect(undeadSlots[1].role).toBe(undeadRoleLabel('NRS_SKELETON'));
  expect(undeadSlots[1].awakeningStatus).toBe('UNAWAKENED');
  expect(undeadSlots[1].awakeningLabel).toContain('未発動');
  expect(undeadSlots[1].awakeningEffectLine).toContain('覚醒後の効果');
  expect(undeadSlots[1].awakeningEffectLine).toContain('未発動');

  expect(undeadSlots[2].state).toBe('DISPERSED');

  const opponent = resolveComparisonOpponent(save);
  expect(opponent.known).toBe(false);
  expect(opponent.traitText).toBe('特徴未判明');

  const intentText = buildPreparationIntentText(save);
  const sentences = intentText.split('。').filter(Boolean);
  expect(sentences.length).toBeGreaterThanOrEqual(1);
  expect(sentences.length).toBeLessThanOrEqual(2);
  expect(intentText).toContain(necromanceJobs.RIFT_KNIGHT.label);
  expect(intentText).toContain(undeadRoleLabel('NRS_WOLF'));
  expect(intentText).toContain(undeadRoleLabel('NRS_SKELETON'));
  // Forbidden invented metrics
  for (const forbidden of ['勝率', '相性スコア', '最適スコア', '相乗倍率', '予兆:直撃']) {
    expect(intentText).not.toContain(forbidden);
  }

  // Render full roster HTML including inspecting unawakened unit U_BONE
  const html = rosterPreparation(save, { rosterId: 'U_BONE' }, dummyButton);
  expect(html).toContain('data-prep-comparison');
  expect(html).toContain('特徴未判明');
  expect(html).toContain(necromanceJobs.RIFT_KNIGHT.label);
  expect(html).toContain('覚醒後の効果（未発動）');
  expect(html).toContain('覚醒後の効果 · 未発動');
  expect(html).toContain('覚醒済');
  expect(html).toContain('この組み方の狙い');
  for (const slot of NECROMANCE_EQUIPMENT_SLOTS) {
    expect(html).toContain(`data-prep-gear-slot="${slot}"`);
  }

  // 2. Locked job state explicitly states un-unlocked
  const lockedSave = buildPreparedSave({ jobUnlocked: false, awakeningUnlocked: false });
  const lockedJob = summarizePreparationJob(lockedSave);
  expect(lockedJob.unlocked).toBe(false);
  expect(lockedJob.label).toContain('未解放');
  const lockedHtml = rosterPreparation(lockedSave, {}, dummyButton);
  expect(lockedHtml).toContain('data-prep-job-unlocked="false"');
  expect(lockedHtml).toContain('現職補正なし');

  // 3. Known defeated opponent displays factual observed traits only
  const rematchSave = buildPreparedSave({ jobUnlocked: true, jobId: 'TIME_WARDEN', awakeningUnlocked: true, withDefeatedOpponent: true });
  const rematchOpponent = resolveComparisonOpponent(rematchSave);
  expect(rematchOpponent.known).toBe(true);
  expect(rematchOpponent.label).toBe('廃門の守衛');
  expect(rematchOpponent.traitText).toContain('強敵');
  expect(rematchOpponent.traitText).toContain('毒あり');
  const rematchHtml = rosterPreparation(rematchSave, {}, dummyButton);
  expect(rematchHtml).toContain('data-prep-opponent-known="true"');
  expect(rematchHtml).toContain('廃門の守衛');

  expect(canonicalJson(save)).toBe(beforeSnapshot);
});

test('A: TacticalBattle skill validity 1-line notes match existing state without mutating combat or changing determinism', () => {
  const { save } = buildTrialBattleSave();
  const playback = new BattlePlayback();
  const enemy = save.combat!.participants.find(a => a.role === 'ENEMY')!;
  const heroId = save.identity.protagonistId;

  // Case 1: Direct attack (no enemyIntent) -> break skill shows '直撃はブレイク不可', guard skill does NOT
  const directSave = structuredClone(save);
  directSave.combat!.control!.enemyIntent = null;
  directSave.combat!.control!.breakWeakPoint = null;
  expect(resolveBattleSkillValidityNote(directSave, 'NRA_HERO_BREAK')).toEqual({
    kind: 'direct-no-break',
    text: '直撃はブレイク不可',
  });
  expect(resolveBattleSkillValidityNote(directSave, 'NRA_BIND')).toEqual({
    kind: 'direct-no-break',
    text: '直撃はブレイク不可',
  });
  expect(resolveBattleSkillValidityNote(directSave, 'NRA_HERO_GUARD')).toBeUndefined();
  const directList = tacticalBattle(directSave, { battlePanel: 'skills' }, false, playback, true);
  expect(directList.sheetHtml).toContain('直撃はブレイク不可');

  // Case 2: Shared disruption slot used on active omen -> bind/interrupt skill shows 'この予兆の妨害枠は使用済み'
  const disruptedSave = structuredClone(save);
  disruptedSave.combat!.control!.breakWeakPoint = null;
  disruptedSave.combat!.control!.enemyIntent = {
    kind: 'HEAVY',
    targetId: heroId,
    resolveAt: disruptedSave.combat!.count + 30,
    omenId: 'OMEN_TEST_1',
    breakGauge: 10,
    breakThreshold: 65,
    broken: false,
    disruptionUsed: true,
  };
  expect(resolveBattleSkillValidityNote(disruptedSave, 'NRA_BIND', 'OMEN_DISRUPTION_USED')).toEqual({
    kind: 'omen-disruption-used',
    text: 'この予兆の妨害枠は使用済み',
  });
  const disruptedList = tacticalBattle(disruptedSave, { battlePanel: 'skills' }, false, playback, true);
  expect(disruptedList.sheetHtml).toContain('この予兆の妨害枠は使用済み');
  expect(disruptedList.sheetHtml).toContain('この予兆は妨害済み');
  const disruptedDetail = tacticalBattle(disruptedSave, {
    battlePanel: 'skills',
    battleSkill: 'NRA_BIND',
    battleSkillPicked: '1',
  }, false, playback, true);
  expect(disruptedDetail.sheetHtml).toContain('この予兆の妨害枠は使用済み');

  // Case 3: Weak point active -> shows '弱点は次の味方行動1回で消費'
  const weakPointSave = structuredClone(save);
  weakPointSave.combat!.control!.enemyIntent = {
    kind: 'HEAVY',
    targetId: heroId,
    resolveAt: weakPointSave.combat!.count + 30,
    omenId: 'OMEN_TEST_2',
    breakGauge: 65,
    breakThreshold: 65,
    broken: true,
    disruptionUsed: false,
  };
  weakPointSave.combat!.control!.breakWeakPoint = {
    targetId: enemy.id,
    damageBonusBps: 50000,
    sourceActorId: heroId,
    sourceCommandId: 'CMD_BREAK',
  };
  expect(resolveBattleSkillValidityNote(weakPointSave, 'NRA_HERO_GUARD')).toEqual({
    kind: 'weak-point-consume',
    text: '弱点は次の味方行動1回で消費',
  });
  const weakPointDetail = tacticalBattle(weakPointSave, {
    battlePanel: 'skills',
    battleSkill: 'NRA_HERO_GUARD',
    battleSkillPicked: '1',
  }, false, playback, true);
  expect(weakPointDetail.sheetHtml).toContain('弱点は次の味方行動1回で消費');

  // Case 4: Normal charging omen (undisrupted, no weak point) -> no validity note
  const chargingSave = structuredClone(save);
  chargingSave.combat!.control!.breakWeakPoint = null;
  chargingSave.combat!.control!.enemyIntent = {
    kind: 'HEAVY',
    targetId: heroId,
    resolveAt: chargingSave.combat!.count + 30,
    omenId: 'OMEN_TEST_3',
    breakGauge: 0,
    breakThreshold: 65,
    broken: false,
    disruptionUsed: false,
  };
  expect(resolveBattleSkillValidityNote(chargingSave, 'NRA_BIND')).toBeUndefined();
  expect(resolveBattleSkillValidityNote(chargingSave, 'NRA_HERO_BREAK')).toBeUndefined();
  const chargingList = tacticalBattle(chargingSave, { battlePanel: 'skills' }, false, playback, true);
  expect(chargingList.sheetHtml).not.toContain('data-skill-validity-note');

  // Determinism: identical seed + action produces identical canonical save whether rendered or not
  const a = buildTrialBattleSave();
  const b = buildTrialBattleSave();
  tacticalBattle(a.save, { battlePanel: 'skills' }, false, playback, true);
  const nextA = a.run({
    kind: 'ACT_FORM',
    abilityId: 'NRA_HERO_ATTACK',
    targetId: enemy.id,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  });
  const nextB = b.run({
    kind: 'ACT_FORM',
    abilityId: 'NRA_HERO_ATTACK',
    targetId: enemy.id,
    mode: 'NONE',
    strikeBinding: 'KEEP',
    directive: null,
    policyChanges: {},
  });
  expect(canonicalJson(nextA)).toBe(canonicalJson(nextB));
});

for (const [width, height] of [[320, 568], [390, 844]] as const) {
  test(`A: preparation comparison and gear compare fit without horizontal overflow and keep 44px touch targets at ${width}x${height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/necromance-opening.html');

    const save = buildPreparedSave({ jobUnlocked: true, jobId: 'RIFT_KNIGHT', awakeningUnlocked: true, withDefeatedOpponent: true });
    const rosterHtml = rosterPreparation(save, { rosterId: 'U_BONE' }, dummyButton);
    const compareHtml = gearPreparation(save, { gearView: 'compare', equipmentSlot: 'WEAPON', gearSelectedItem: 'CAND_WEAPON_HEAVY' }, dummyButton);

    for (const [name, html] of [['roster', rosterHtml], ['compare', compareHtml]] as const) {
      await page.evaluate((markup) => {
        const root = document.getElementById('nb-opening')!;
        root.innerHTML = `<header class="nb-frame-header"><strong>支度確認</strong></header>
          <div data-opening-stage class="nb-zero-stage-container"><main class="no-stage nb-zero-stage">${markup}</main></div>
          <footer class="nb-frame-footer"></footer>`;
      }, html);

      const metrics = await page.evaluate(() => {
        const stage = document.querySelector<HTMLElement>('[data-opening-stage]')!;
        const jumpButtons = [...document.querySelectorAll<HTMLElement>('.nc-prep-compare-jump')];
        const minJumpHeight = jumpButtons.length ? Math.min(...jumpButtons.map(b => b.getBoundingClientRect().height)) : 44;
        return {
          noHorizontalOverflow: stage.scrollWidth <= stage.clientWidth + 1,
          scrollWidth: stage.scrollWidth,
          clientWidth: stage.clientWidth,
          minJumpHeight,
        };
      });
      expect(metrics.noHorizontalOverflow, `${name} overflow at ${width}x${height}: ${metrics.scrollWidth} > ${metrics.clientWidth}`).toBe(true);
      expect(metrics.minJumpHeight).toBeGreaterThanOrEqual(44);
    }

    expect(errors).toEqual([]);
  });
}
