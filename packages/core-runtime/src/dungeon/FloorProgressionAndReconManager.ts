import { CardinalFloorScaler, CardinalQuestAndTrialGenerator, CardinalMonsterAndSoulGenerator, CardinalDungeonDAGGenerator, SeededPRNG, DungeonNode, SpotType, SPOTS, SPOT_DEPTHS } from '@necromance/cardinal-engine';
import { GameSave } from '../store/GameSaveStore.js';
import { DropRateManager } from '../loot/CardinalLootResolver.js';
import { GlobalEventBus } from '../events/GlobalEventBus.js';
export class FloorProgressionAndReconManager {
  constructor(public readonly save: GameSave, private readonly events = new GlobalEventBus()) {}
  public get state() { return this.save.floors[this.save.profile.currentActiveFloor - 1]; }
  public unlocked(spot: SpotType): boolean {
    const f = this.state;
    return spot === SPOTS[0] || spot === SPOTS[1] || spot === SPOTS[2] && f.spotExplorePct[1] >= 50 || (spot === SPOTS[3] || spot === SPOTS[5]) && !!(f.milestoneFlags & 1) || spot === SPOTS[4] && (f.spotExplorePct[1] >= 80 || !!(f.purchasedIntelFlags & 4));
  }
  public start(spot: SpotType, depth = 1): void {
    const max = SPOT_DEPTHS[SPOTS.indexOf(spot)];
    if (!this.unlocked(spot) || !Number.isInteger(depth) || depth < 1 || depth > max) throw new Error('Spot or depth unavailable');
    if (depth !== 1 && !(spot === SPOTS[5] && (depth === 8 && !!(this.state.milestoneFlags & 128) || depth === 15 && !!(this.state.milestoneFlags & 256)))) throw new Error('Shortcut unavailable');
    this.save.run.activeSpotId = spot; this.save.run.currentDepth = depth;
  }
  public clearMilestone(index: number): boolean {
    if (index === 9 && (this.state.exploreProgressPct < 100 || (this.state.milestoneFlags & 0x1ff) !== 0x1ff)) return false;
    if (!DropRateManager.onMilestoneCleared(this.state, index)) return false;
    const ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(this.state.floorNumber, this.save.profile.masterSeed);
    const quest = CardinalQuestAndTrialGenerator.generateFloorMilestones(this.state.floorNumber, ecosystem)[index];
    this.save.run.collectedCol += quest.rewardCol;
    this.events.emit('ON_MILESTONE_UPDATED', { floor: this.state.floorNumber, milestoneIdx: index });
    if (index !== 9 && this.state.exploreProgressPct === 100 && (this.state.milestoneFlags & 0x1ff) === 0x1ff) this.clearMilestone(9);
    return true;
  }
  public resolve(node: DungeonNode): void {
    const run = this.save.run;
    if (node.depth !== run.currentDepth || !node.id.startsWith(run.activeSpotId)) throw new Error('Node is not in the current route');
    const s = SPOTS.indexOf(run.activeSpotId);
    // Repeated farming remains possible; map credit belongs to each depth and lane once.
    const firstVisit = !this.state.resolvedNodes.includes(node.id);
    if (firstVisit) {
      this.state.resolvedNodes.push(node.id); this.state.spotExplorePct[s] = Math.min(100, this.state.spotExplorePct[s] + node.progress);
    }
    this.state.exploreProgressPct = Math.floor(this.state.spotExplorePct.slice(1).reduce((sum, pct, i) => sum + pct * [20, 10, 25, 10, 35][i], 0) / 100);
    if (s === 5 && this.state.spotExplorePct[5] >= 50) this.clearMilestone(7);
    if (s === 5 && this.state.spotExplorePct[5] >= 80 && node.depth === 15) this.clearMilestone(8);
    if (firstVisit && node.type === 'NODE_08_MONOLITH') { this.state.counters.monoliths = (this.state.counters.monoliths ?? 0) + 1; if (this.state.counters.monoliths >= 2) this.clearMilestone(6); }
    this.clearMilestone(9);
    run.currentDepth++;
    this.events.emit('ON_NODE_RESOLVED', { floor: this.state.floorNumber, spotId: run.activeSpotId, nodeType: node.type });
  }
  public scout(node: DungeonNode, rng: SeededPRNG): boolean { return rng.nextFloat() < CardinalDungeonDAGGenerator.scoutChance(this.state.floorNumber, this.save.inventory.player.stats.DEX, !!(this.state.purchasedIntelFlags & 4)); }
  public sellMap(): number {
    const thresholds = [25, 50, 80, 100], rewards = [0.5, 1, 1.5, 2.5]; let col = 0;
    thresholds.forEach((threshold, i) => { if (this.state.exploreProgressPct >= threshold && this.state.soldMapMilestonePct < threshold) { col += Math.floor(CardinalFloorScaler.getBaseMapReward(this.state.floorNumber) * rewards[i]); this.state.soldMapMilestonePct = threshold; } });
    this.save.inventory.playerWallet.col += col; return col;
  }
  public beginBoss(): void {
    if (!(this.state.milestoneFlags & 256) || this.state.bossRoomState === 2) throw new Error('Boss room is unavailable');
    this.state.bossRoomState = 1; this.events.emit('ON_BOSS_BATTLE_INIT', { floor: this.state.floorNumber });
  }
  public bossVictory(): void {
    if (this.state.bossRoomState !== 1) throw new Error('Boss is not being challenged');
    this.state.bossRoomState = 2;
    this.save.profile.highestFloorReached = Math.max(this.save.profile.highestFloorReached, Math.min(100, this.state.floorNumber + 1));
    this.events.emit('ON_FLOOR_BOSS_VICTORY', { floor: this.state.floorNumber });
  }
}
