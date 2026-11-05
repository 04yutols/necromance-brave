import { readFile, writeFile, mkdir, realpath, stat, link, unlink } from 'node:fs/promises';
import { resolve, dirname, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { NecromanceAuthoring, NecromanceContractError } from '../packages/cardinal-engine/dist/index.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const within = (file, directory) => { const r = relative(directory, file); return r !== '' && !r.startsWith('..') && !r.startsWith('/'); };
async function main() {
  const args = process.argv.slice(2), options = {};
  for (let i = 0; i < args.length; i++) {
    const k = args[i];
    if (!['--input', '--output', '--check'].includes(k) || Object.hasOwn(options, k)) throw new Error('Use --input FILE --output FILE [--check]');
    options[k] = k === '--check' ? true : args[++i];
    if (!options[k] || options[k] !== true && options[k].startsWith('--')) throw new Error('Missing option value');
  }
  if (!options['--input'] || !options['--output']) throw new Error('Explicit input and output files are required');
  const inputPath = resolve(options['--input']), outputPath = resolve(options['--output']);
  const allowed = [resolve(root, 'dist/necromance-authoring'), resolve(tmpdir()), resolve('/tmp'), await realpath(tmpdir()), await realpath('/tmp')];
  if (outputPath === inputPath || !outputPath.endsWith('.json') || !allowed.some(base => within(outputPath, base))) throw new Error('Output must be a separate JSON file under dist/necromance-authoring or a temporary directory');
  if ((await stat(inputPath)).size > 512 * 1024) throw new Error('Input exceeds the authoring byte budget');
  const input = JSON.parse(await readFile(inputPath, 'utf8'));
  const pack = NecromanceAuthoring.bake(NecromanceAuthoring.compile(input));
  const text = JSON.stringify(pack, null, 2) + '\n'; let wrote = false;
  if (options['--check']) {
    if (await readFile(outputPath, 'utf8') !== text) throw new Error('Stale or modified authoring artifact');
  } else {
    await mkdir(dirname(outputPath), { recursive: true });
    const parent = await realpath(dirname(outputPath));
    if (!allowed.some(base => parent === base || within(parent, base))) throw new Error('Output parent escapes its authoring directory');
    const temporary = join(parent, '.authoring-' + randomUUID() + '.tmp');
    let created = false;
    try {
      await writeFile(temporary, text, { flag: 'wx' });
      created = true;
      try { await link(temporary, outputPath); wrote = true; }
      catch (error) { if (error.code !== 'EEXIST') throw error; if (await readFile(outputPath, 'utf8') !== text) throw new Error('Different output already exists; choose a new versioned output path'); }
    } finally { if (created) await unlink(temporary).catch(() => {}); }
  }
  console.log(JSON.stringify({ scope: 'ISOLATED_AUTHORING_EXPORT_NOT_SAVE_OR_PUBLIC_ASSET', authoringVersion: pack.authoringVersion, digest: pack.digest, outputPath, wrote, checked: Boolean(options['--check']) }));
}
main().catch(error => { console.error(error instanceof NecromanceContractError ? error.message : JSON.stringify({ code: 'AUTHORING_EXPORT_FAILED', severity: 'ERROR', path: '$', ruleId: 'GOV-04', relatedIds: [], message: error.message, repairHint: 'Use valid semantic input and a fresh isolated authoring output path.' })); process.exitCode = 1; });
