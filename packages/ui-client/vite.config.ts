import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import {execFileSync} from 'node:child_process';
const git=(args:string[])=>{try{return execFileSync('git',args,{encoding:'utf8',cwd:fileURLToPath(new URL('../../',import.meta.url))}).trim();}catch{return'UNKNOWN';}};
export default defineConfig(({mode})=>({define:{__BUILD_COMMIT__:JSON.stringify(git(['rev-parse','HEAD'])),__BUILD_DIRTY__:JSON.stringify(git(['status','--porcelain','--','packages','scripts','package.json','package-lock.json','tsconfig.base.json','docs/specs'])!=='')},build: { rollupOptions: { input: {
  game: fileURLToPath(new URL('./index.html', import.meta.url)),
  necromanceOpening: fileURLToPath(new URL('./necromance-opening.html', import.meta.url)),
  depthExplorationTrial: fileURLToPath(new URL('./depth-exploration-trial.html', import.meta.url)),
  bossRehearsal: fileURLToPath(new URL('./boss-rehearsal.html', import.meta.url)),
  progressionDevice: fileURLToPath(new URL('./progression-device.html', import.meta.url)),
  pixelLab: fileURLToPath(new URL('./pixel-lab.html', import.meta.url)),
  skillLab: fileURLToPath(new URL('./skill-lab.html', import.meta.url)),
  battleFlowLab: fileURLToPath(new URL('./battle-flow-lab.html', import.meta.url)),
  battleDeviceLab: fileURLToPath(new URL('./battle-device-lab.html', import.meta.url)),
  combatLab: fileURLToPath(new URL('./combat-lab.html', import.meta.url)),
  loadoutQualityLab: fileURLToPath(new URL('./loadout-quality-lab.html', import.meta.url)),
  necromanceDisplay: fileURLToPath(new URL('./necromance-display.html', import.meta.url)),
  necromanceTactics: fileURLToPath(new URL('./necromance-tactics.html', import.meta.url)),
  bellTowerMidbossTrial: fileURLToPath(new URL('./bell-tower-midboss-trial.html', import.meta.url)),
  demonFormTrial: fileURLToPath(new URL('./demon-form-trial.html', import.meta.url)),
} } } }));
