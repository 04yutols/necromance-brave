export function renderSoulTables(config, tier1) {
  return {
    coefficients: ['| 骨格 | 一般魂の効果: BaseBonus / FloorGrowth | 精鋭魂で追加する効果: BaseBonus / FloorGrowth |', '| --- | --- | --- |', ...Object.entries(config.soulRules.effects).map(([code, entries]) => `| ${code} | ${entries[0].stat}: ${entries[0].base} / ${entries[0].growth} | ${entries[1].stat}: ${entries[1].base} / ${entries[1].growth} |`)],
    bosses: ['| 層 | Rank 1の構造化効果 | 解放技の構造化定義 |', '| --- | --- | --- |', ...tier1.floors.map(row => { const s = row.floorBoss.bossUniqueSoul; return `| ${row.floor} | ${s.effects.map(e => `${e.stat}: ${e.base}`).join(' / ')} | \`${JSON.stringify(s.burstSpec)}\` |`; })],
    caps: ['| 効果 | 装備ソウル合計の上限（bps） |', '| --- | --- |', ...Object.entries(config.soulRules.caps).map(([key, value]) => `| ${key} | ${value} |`)]
  };
}
export function assertSoulTables(spec, config, tier1) {
  for (const [name, lines] of Object.entries(renderSoulTables(config, tier1))) {
    const block = `<!-- BEGIN CARDINAL SOUL ${name} -->\n${lines.join('\n')}\n<!-- END CARDINAL SOUL ${name} -->`;
    if (spec.split(`<!-- BEGIN CARDINAL SOUL ${name} -->`).length !== 2 || spec.split(`<!-- END CARDINAL SOUL ${name} -->`).length !== 2 || !spec.includes(block)) throw new Error(`Soul reference table is stale or ambiguous: ${name}`);
  }
}
