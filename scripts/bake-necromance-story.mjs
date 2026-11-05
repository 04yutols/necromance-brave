import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { NecromanceStoryPackage, canonicalJson } from '../packages/cardinal-engine/dist/index.js';
import { claimOutput } from './lib/necromance-verification.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const args = process.argv.slice(2);
  if (args.length !== 2 || !['--output', '--check'].includes(args[0])) throw new Error('Use --output FRESH_DIRECTORY or --check DIRECTORY');
  const c = NecromanceStoryPackage.compile(NecromanceStoryPackage.source()), p = NecromanceStoryPackage.bake(c);
  const directory = args[0] === '--check' ? resolve(root, args[1]) : await claimOutput(root, args[1]);
  for (const [name, value] of [['compiled.json', c], ['package.json', p]]) {
    const path = resolve(directory, name);
    if (args[0] === '--check') { if (canonicalJson(JSON.parse(await readFile(path, 'utf8'))) !== canonicalJson(value)) throw new Error('Story export differs from canonical regeneration'); }
    else await writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  }
  console.log(JSON.stringify({ passed: true, scope: 'REGISTERED_STORY_BAKE_NOT_GAMEPLAY_OR_SAVE', packageDigest: p.digest, scenes: p.definition.length, directory }));
} catch (e) { console.error(JSON.stringify({ passed: false, code: 'STORY_EXPORT_FAILED', message: e.message })); process.exitCode = 1; }
