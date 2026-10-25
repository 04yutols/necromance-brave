export function renderEconomyTables(E, S, config) {
  const r = E.rules;
  return {
    souls: ['| 昇格前ランク | 同種魂素材 | 融合Col / B | ボス粉塵 | ボスCol / B |','| --- | --- | --- | --- | --- |', ...r.fusionColMultipliers.map((v,i)=>`| ${i+1} | 同種・同ランク1個 | ${v} | ${r.bossDust[i]} | ${r.bossColMultiplier} |`), `| 分解 | COMMON / ELITE | 粉塵 ${r.salvageDust.COMMON_SOUL} / ${r.salvageDust.ELITE_SOUL} | ボス分解禁止 | 抽出無料 |`],
    forge: ['| 現在強化値 | 成功率 | Col / B | 鉱石 / 個数 |','| --- | --- | --- | --- |', ...r.upgradeRates.map((v,i)=>`| +${i} | ${v} | ${r.upgradeColMultipliers[i]} | ${i<5?'lowOre':i<10?'midOre':'highOre'} / ${i%5+2} |`), ...r.socketExpansion.map((cost,i)=>`| ソケット${i+1}→${i+2} | 1 | 0 | ${Object.entries(cost).map(([k,v])=>`${k} ${v}`).join(' / ')} |`), `| 精錬 | 1 | 0 | 下位${r.oreRefineRatio}→上位1 |`],
    craft: ['| 刻印 | 魂数 | 鉱石 / 個数 | Col / B |','| --- | --- | --- | --- |', ...config.townEconomyGenerator.soulResonanceCraftRecipes.map(v=>`| ${v.craftId} | 1 | ${v.oreType} / ${v.oreCount} | ${v.colMult} |`)],
    intel: ['| 商品 / ビット値 | Col / B |','| --- | --- |', ...r.intel.map(v=>`| ${v.name} / ${v.flag} | ${v.colMultiplier} |`)],
    meals: ['| 料理 | 上肉 / ハーブ / 兎肉 | HP・SP回復率 | 最大HP / DEF / ATK / 全能力 / 会心（bps） | 毎ターンSP | 環境スリップ倍率 | 戦利品確率倍率 |','| --- | --- | --- | --- | --- | --- | --- |', ...Object.entries(r.meals).map(([k,v])=>`| ${k}: ${v.name} | ${v.cost.meat} / ${v.cost.herb} / ${v.cost.rabbit} | ${v.healPct} | ${v.maxHpBps} / ${v.defBps} / ${v.atkBps} / ${v.allStatsBps} / ${v.critRateBps} | ${v.turnSpRegen} | ${v.environmentSlipMultiplier} | ${v.lootMultiplier} |`)],
    drops: ['| 入手元 | 上肉（確率 / 最小 / 最大） | ハーブ | 兎肉 |','| --- | --- | --- | --- |', ...Object.entries(r.ingredientDrops).map(([k,v])=>`| ${k} | ${v.meat.join(' / ')} | ${v.herb.join(' / ')} | ${v.rabbit.join(' / ')} |`)],
    settings: ['| 設定 | 値 |','| --- | --- |', ...Object.entries({weaponShop:config.townEconomyGenerator.weaponShop, recovery:r.recovery, potions:r.potions, allyUpgradeReserves:r.allyUpgradeReserves, allyRiskyAttemptCap:r.allyRiskyAttemptCap, sellRarityMultipliers:r.sellRarityMultipliers, rareRabbitNodeChance:r.rareRabbitNodeChance}).map(([k,v])=>`| ${k} | ${JSON.stringify(v)} |`)],
    floors: ['| 層 | B | 融合R1 | ボス突破Col | 索敵手記 | 3点回収 | 回復薬1個 |','| --- | --- | --- | --- | --- | --- | --- |', ...[1,10,25,50,75,100].map(f=>`| ${f} | ${S.getBaseCol(f)} | ${E.col(f,r.fusionColMultipliers[0])} | ${E.col(f,r.bossColMultiplier)} | ${E.intel(f,'RECON').col} | ${E.recovery(f,3)} | ${E.col(f,r.potions.hp)} |`)]
  };
}
export function assertEconomyTables(spec, E, S, config) {
  for(const [name,lines] of Object.entries(renderEconomyTables(E,S,config))) {
    const begin=`<!-- BEGIN CARDINAL ECONOMY ${name} -->`, end=`<!-- END CARDINAL ECONOMY ${name} -->`;
    if(!spec.includes(`${begin}\n${lines.join('\n')}\n${end}`)||spec.split(begin).length!==2||spec.split(end).length!==2)throw new Error(`Economy reference table is stale: ${name}`);
  }
}
