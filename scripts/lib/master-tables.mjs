export function renderMasterTables(data, Scale, Unique) {
  const baseTable = ['| 層 | 初期Lv / 解放Lv | 熟練度上限 | 基準Col | 地図売却合計Col | 敵基礎ATK | 中ボスHP | ボスHP | 武器基準ATK |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'];
  const spotsTable = ['| 層 | 主街 | フィールド | 前線基地 | サブダンジョン / 中ボス | 古祠 | 迷宮 | 環境ギミック |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
  const bossesTable = ['| 層 | ボスID / 名称 | HP / ATK / DEF / BRK | 弱点 | Phase 1 | Phase 2 | 固有魂 |', '| --- | --- | --- | --- | --- | --- | --- |'];
  const uniqueTable = ['| 層 | 武器ID / 名称 | 武器種 / WT / ソケット | 物理 / 元素 | +0 ATK | +10 ATK | シグネチャー | 刀身ジオメトリ |', '| --- | --- | --- | --- | --- | --- | --- | --- |'];
  const crossoverTable = ['| 層 | 武器基準ATK | COMMON +5 | RARE +15 | UNIQUE +10 |', '| --- | --- | --- | --- | --- |'];
  const cell = value => String(value).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  for (const row of data.floors) {
    const s = Scale.computeFloorSnapshot(row.floor), u = Unique.getFloorUniqueManifest(row.floor);
    const boss = row.floorBoss, soul = boss.bossUniqueSoul, authored = row.uniqueWeapon;
    baseTable.push(`| ${row.floor} | ${s.levelCapInitial} / ${s.levelCapMax} | ${s.proficiencyCap.toFixed(1)} | ${s.baseCol} | ${s.totalMapRewardCol} | ${s.enemyBaseAtk} | ${s.subBossHp} | ${s.floorBossHp} | ${s.weaponBaseAtk} |`);
    spotsTable.push(`| ${row.floor} | ${cell(row.spots.town)} | ${cell(row.spots.field)} | ${cell(row.spots.outpost)} | ${cell(row.spots.subDungeon)} / ${cell(row.subBoss.name)} | ${cell(row.spots.shrine)} | ${cell(row.spots.labyrinth)} | ${cell(boss.gimmick.name)}<br>${cell(boss.gimmick.effect)} |`);
    bossesTable.push(`| ${row.floor} | ${boss.id}<br>${cell(boss.name)} | HP ${boss.hp} / ATK ${boss.atk} / DEF ${boss.def} / BRK ${boss.maxBreak} | ${boss.weakPhysical} / ${boss.weakElement} | ${boss.phase1Skills.map(cell).join('<br>')} | ${cell(boss.phase2Transition)}<br>${cell(boss.phase2Ultimate.name)} / ${boss.phase2Ultimate.telegraphCounts}c<br>${cell(boss.phase2Ultimate.effect)} | ${cell(soul.name)}<br>Lv1: ${cell(soul.passiveLv1)}<br>Lv5: ${cell(soul.passiveLv5)}<br>${cell(soul.burstSkill)} |`);
    uniqueTable.push(`| ${row.floor} | ${u.uniqueItemId}<br>${cell(u.displayName)} | ${u.weaponType} / ${u.weightWT} / ${u.socketCount} | ${u.physicalAttribute} / ${u.elementAttribute} | ${u.baseAtk} | ${u.maxPlus10Atk} | ${cell(authored.signaturePassive.name)}<br>${cell(authored.signaturePassive.hook)}<br>${cell(authored.signaturePassive.effect)} | ${cell(JSON.stringify(authored.bladeGeometry))} |`);
    crossoverTable.push(`| ${row.floor} | ${s.weaponBaseAtk} | ${s.commonMaxPlus5Atk} | ${s.lateBloomerMaxPlus15Atk} | ${s.floorUniqueMaxPlus10Atk} |`);
  }
  return { scaling: baseTable, spots: spotsTable, bosses: bossesTable, uniques: uniqueTable, crossovers: crossoverTable };
}

export function assertMasterTables(spec, data, Scale, Unique) {
  for (const [name, lines] of Object.entries(renderMasterTables(data, Scale, Unique))) {
    const block = `<!-- BEGIN CARDINAL ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL ${name} -->`;
    if (!spec.includes(block) || spec.split(`<!-- BEGIN CARDINAL ${name} -->`).length !== 2 || spec.split(`<!-- END CARDINAL ${name} -->`).length !== 2) throw new Error(`Tier 1 reference table is stale: ${name}`);
  }
}

export function renderProgressionTables(R, S) {
  return {
    growth: ['| ロール | STR / VIT / AGI / DEX 自動加算（1Lv） | 自由ポイント |', '| --- | --- | --- |', ...Object.entries(R.rules.levelGains).map(([role, gains]) => `| ${role} | ${['STR','VIT','AGI','DEX'].map(k => gains[k]).join(' / ')} | ${role === 'PLAYER' ? R.rules.playerPointsPerLevel : 0} |`)],
    levels: ['| Lv | 次Lv必要XP | 累積必要XP |', '| --- | --- | --- |', ...[1, 8, 10, 100, 750, 1000].map(l => `| ${l} | ${R.requiredXp(l)} | ${R.cumulativeXp(l)} |`)],
    floors: ['| 層 | 初期 / 解放Lv上限 | 熟練度上限 | 敵基準DEF / AGI | 通常 / 精鋭 / 中ボス / 主XP |', '| --- | --- | --- | --- | --- |', ...[1, 10, 25, 50, 75, 76, 100].map(f => { const s=S.computeFloorSnapshot(f); return `| ${f} | ${s.levelCapInitial} / ${s.levelCapMax} | ${s.proficiencyCap} | ${s.enemyBaseDef} / ${s.enemyBaseAgi} | ${['NORMAL','ELITE','SUB_BOSS','FLOOR_BOSS'].map(r=>R.enemyXp(f,r)).join(' / ')} |`; })]
  };
}
export function assertProgressionTables(spec, R, S) {
  for (const [name, lines] of Object.entries(renderProgressionTables(R,S))) {
    const block=`<!-- BEGIN CARDINAL PROGRESSION ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL PROGRESSION ${name} -->`;
    if (!spec.includes(block) || spec.split(`<!-- BEGIN CARDINAL PROGRESSION ${name} -->`).length !== 2 || spec.split(`<!-- END CARDINAL PROGRESSION ${name} -->`).length !== 2) throw new Error(`Progression reference table is stale: ${name}`);
  }
}

export function renderTrapTables(R) {
  return {
    settings: ['| 設定キー | 値 |', '| --- | --- |', ...Object.entries(R.rules).filter(([,v]) => typeof v === 'number').map(([k,v]) => `| ${k} | ${v} |`)],
    tiers: ['| Tier / 階層 | TrapDC範囲 | 次戦闘の罠効果 |', '| --- | --- | --- |', ...Array.from({length:10},(_,i)=>{const f=i*10+1;return `| ${i+1} / ${f}〜${f+9} | ${R.dc(f)}〜${R.dc(f+9)} | ${R.effect(f)} |`;})],
    mimics: ['| 層 | HP | ATK | DEF | AGI | 最大体幹 | XP |', '| --- | --- | --- | --- | --- | --- | --- |', ...[1,10,50,100].map(f=>{const m=R.generateMimic(f,42);return `| ${f} | ${m.hp} | ${m.atk} | ${m.def} | ${m.agi} | ${m.maxBreak} | ${m.xpReward} |`;})]
  };
}
export function assertTrapTables(spec, R) {
  for (const [name, lines] of Object.entries(renderTrapTables(R))) {
    const block=`<!-- BEGIN CARDINAL TRAP ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL TRAP ${name} -->`;
    if(!spec.includes(block)||spec.split(`<!-- BEGIN CARDINAL TRAP ${name} -->`).length!==2||spec.split(`<!-- END CARDINAL TRAP ${name} -->`).length!==2)throw new Error(`Trap reference table is stale: ${name}`);
  }
}
