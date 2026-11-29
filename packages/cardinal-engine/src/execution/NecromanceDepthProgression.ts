/** Progression contract for the isolated exploration trial. Area order and combat scaling are independent. */
export const standardAreaBossOrder = ['AREA', 'AREA', 'AREA', 'MID', 'AREA', 'AREA', 'REGION'] as const;
export type ProgressionArea = { id: string; label: string; bossRole: typeof standardAreaBossOrder[number] };

export type DepthRegionPlan = { id: string; label: string; areas: readonly ProgressionArea[] };
export type DepthProgressionPlan = {
  depth: number;
  regions: readonly DepthRegionPlan[];
  mainQuest: { id: string; label: string };
  boss: { id: string; label: string };
  nextDepth: number | null;
};
export type DepthProgress = { clearedAreas: readonly string[]; completedQuests: readonly string[]; defeatedDepthBosses: readonly string[] };
export type DepthMilestone =
  | { kind: 'AREA_VICTORY'; id: string }
  | { kind: 'MAIN_QUEST_COMPLETED'; id: string }
  | { kind: 'DEPTH_BOSS_VICTORY'; id: string };

export function projectDepthProgression(plan: DepthProgressionPlan, progress: DepthProgress) {
  const cleared = new Set(progress.clearedAreas);
  let available = true;
  const regions = plan.regions.map(region => {
    const regionAvailable = available;
    let areaAvailable = regionAvailable;
    const areas = region.areas.map(definition => {
      const complete = areaAvailable && cleared.has(definition.id);
      const area = { ...definition, available: areaAvailable, complete };
      areaAvailable = complete;
      return area;
    });
    available = areas.length > 0 && areaAvailable;
    return { ...region, available: regionAvailable, complete: available, areas };
  });
  const regionsComplete = regions.length > 0 && available;
  const questAvailable = Boolean(regions[0]?.areas[0]?.complete);
  const questComplete = questAvailable && progress.completedQuests.includes(plan.mainQuest.id);
  const bossAvailable = regionsComplete && questComplete;
  const bossComplete = bossAvailable && progress.defeatedDepthBosses.includes(plan.boss.id);
  return { regions, regionsComplete, questAvailable, questComplete, bossAvailable, bossComplete,
    nextDepth: bossComplete ? plan.nextDepth : null };
}

export function recordDepthMilestone(plan: DepthProgressionPlan, progress: DepthProgress, milestone: DepthMilestone): DepthProgress {
  const view = projectDepthProgression(plan, progress);
  switch (milestone.kind) {
    case 'AREA_VICTORY': {
      const area = view.regions.flatMap(region => region.areas).find(candidate => candidate.id === milestone.id);
      if (!area?.available) throw new Error('AREA_LOCKED');
      return area.complete ? progress : { ...progress, clearedAreas: [...progress.clearedAreas, area.id] };
    }
    case 'MAIN_QUEST_COMPLETED':
      if (milestone.id !== plan.mainQuest.id || !view.questAvailable) throw new Error('MAIN_QUEST_LOCKED');
      return view.questComplete ? progress : { ...progress, completedQuests: [...progress.completedQuests, milestone.id] };
    case 'DEPTH_BOSS_VICTORY':
      if (milestone.id !== plan.boss.id || !view.bossAvailable) throw new Error('DEPTH_BOSS_LOCKED');
      return view.bossComplete ? progress : { ...progress, defeatedDepthBosses: [...progress.defeatedDepthBosses, milestone.id] };
  }
}
