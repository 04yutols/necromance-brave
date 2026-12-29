import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {execFileSync} from 'node:child_process';
const git=(args:string[])=>{try{return execFileSync('git',args,{encoding:'utf8',cwd:fileURLToPath(new URL('../../',import.meta.url))}).trim();}catch{return'UNKNOWN';}};
// Keep the region generator, source snapshots, dev server and Node consumers inline.
// Production catalogs stay synchronous, but each image is fetched only when used.
function stagedMapArt(): Plugin {
  const emitted = new Set<string>();
  const catalogs = /\/necromance\/art\/(?:registeredRegionArt\/[^/]+\.json|(?:(?:adopted|depth\d*)MapArtData|depth6EquipmentIconData)\.ts)$/;
  let base = '/';
  return {
    name: 'necromance-staged-map-art',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) { base = config.base; },
    buildStart() { emitted.clear(); },
    transform(code, id) {
      if (!catalogs.test(id.replaceAll('\\', '/'))) return;
      const transformed = code.replace(/data:image\/webp;base64,([A-Za-z0-9+/]+=*)/g, (_, encoded: string) => {
        const source = Buffer.from(encoded, 'base64');
        if (source.toString('base64') !== encoded || source.toString('ascii', 0, 4) !== 'RIFF'
          || source.toString('ascii', 8, 12) !== 'WEBP') this.error(`Invalid WebP in ${id}`);
        const digest = createHash('sha256').update(source).digest('hex').slice(0, 32);
        const fileName = `assets/nb-map-${digest}.webp`;
        if (!emitted.has(fileName)) {
          this.emitFile({ type: 'asset', fileName, source });
          emitted.add(fileName);
        }
        return base + fileName;
      });
      return { code: transformed, map: null };
    },
  };
}

export default defineConfig(({mode})=>({
  plugins: process.env.NB_INLINE_MAP_ART === '1' ? [] : [stagedMapArt()],
  define:{__BUILD_COMMIT__:JSON.stringify(git(['rev-parse','HEAD'])),__BUILD_DIRTY__:JSON.stringify(git(['status','--porcelain','--','packages','scripts','package.json','package-lock.json','tsconfig.base.json','docs/specs'])!=='')},build: { rollupOptions: { input: {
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
