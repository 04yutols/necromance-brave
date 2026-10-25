import config from '../generated/masters/cardinal_procedural_generators_config.json' with { type: 'json' };
import rawTier1 from '../generated/masters/tier1_floor1_to_10_master_data.json' with { type: 'json' };
import type { BossAttackScale } from '../scaling/CardinalFloorScaler.js';
import skills from '../generated/masters/weapon_sword_skills_master.json' with { type: 'json' };
import manifest from '../generated/masters/cardinal_mcp_and_codex_skills_manifest.json' with { type: 'json' };
import MASTER_PROVENANCE from '../generated/masters/provenance.json' with { type: 'json' };
type RawTier1Floor = (typeof rawTier1)['floors'][number];
type MigratableFloor = Omit<RawTier1Floor, 'floorBoss'> & { floorBoss: Omit<RawTier1Floor['floorBoss'], 'attackScale'> & { attackScale?: BossAttackScale } };
// Accept legacy input during compilation so update:masters can migrate it before the build gate.
const tier1: Omit<typeof rawTier1, 'floors' | 'scalingRulesetVersion'> & { scalingRulesetVersion?: string; floors: MigratableFloor[] } = rawTier1;
export { config, tier1, skills, manifest, MASTER_PROVENANCE };
