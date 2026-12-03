import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_PATH, preflight, stable } from './lib/necromance-provenance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const master = 'docs/design/necromance-reframe/development-area-boards/';
const registryPath = resolve(root, REGISTRY_PATH);
const lock = resolve(root, 'dist/create-necromance-area.lock');
const usage = 'Usage: node scripts/create-necromance-area.mjs <definition.json> <PROFILE> [--replace] | --audit [AREA_ID]';
const areaIdPattern = /^[A-Za-z0-9_-]{1,96}$/;

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: ['ignore', 2, 2] });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (${result.signal ?? result.status})`);
}

function buildEngine() {
  run('npm', ['run', 'build', '-w', '@necromance/cardinal-engine']);
}

function verifyBuild() {
  buildEngine();
  run(process.execPath, ['scripts/sync-necromance-provenance.mjs', '--check', '--engine']);
  run(process.execPath, ['packages/cardinal-engine/dist/__tests__/necromance-area-board.test.js']);
}

async function loadEngine() {
  return import('../packages/cardinal-engine/dist/index.js');
}

function readOptional(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function writeAtomic(path, contents) {
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, contents, { flag: 'wx' });
  try {
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function json(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function checkBoard(engine, board, profile) {
  if (!engine.NECROMANCE_AREA_BOARD_VALIDATION_PROFILES.includes(profile)) {
    throw new Error(`Unknown profile ${profile}. Available: ${engine.NECROMANCE_AREA_BOARD_VALIDATION_PROFILES.join(', ')}`);
  }
  return engine.validateNecromanceAreaBoard(board, profile);
}

function checkVocabulary(engine, value, path = '$') {
  if (typeof value === 'string') {
    if (engine.containsEmoji(value) || engine.forbiddenMatches(value).length > 0) {
      throw new Error(`Disallowed text at ${path}.`);
    }
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      checkVocabulary(engine, key, path);
      checkVocabulary(engine, child, `${path}.${key}`);
    }
  }
}

function checkAuthoringDefinition(engine, board) {
  const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;
  if (!nonEmpty(board.label) || !nonEmpty(board.boardVersion) || !nonEmpty(board.entrySiteId) ||
      !Number.isSafeInteger(board.depth) || board.depth < 1) {
    throw new Error('Provide a label, boardVersion, entrySiteId and positive integer depth.');
  }
  const events = ['BATTLE', 'SUPPLIES', 'RECOVERY', 'TALK', 'RECORD', 'QUIET'];
  for (const tile of board.tiles) {
    if (!nonEmpty(tile.label) || !nonEmpty(tile.siteId)) {
      throw new Error(`Tile ${tile.id} must have a label and siteId.`);
    }
    if (tile.event && !events.includes(tile.event.kind)) {
      throw new Error(`Tile ${tile.id} has an unknown event: ${tile.event.kind}.`);
    }
    if (tile.role === 'REQUEST' && tile.unlockCondition?.kind !== 'REQUEST') {
      throw new Error(`Tile ${tile.id} must specify a REQUEST unlock condition.`);
    }
  }
  checkVocabulary(engine, board);
}

function requireValid(report) {
  if (report.valid) return;
  const diagnostics = report.diagnostics.map(diagnostic =>
    `${diagnostic.code}: ${diagnostic.message}${diagnostic.tileIds ? ` [${diagnostic.tileIds.join(', ')}]` : ''}`);
  throw new Error(diagnostics.join('\n'));
}

async function audit(engine, id) {
  const registry = await preflight(root);
  const paths = registry.buildInputs.filter(path => path.startsWith(master));
  const selected = id ? paths.filter(path => path === `${master}${id}.json`) : paths;
  if (id && selected.length === 0) throw new Error(`No registered development area: ${id}`);
  return selected.map(path => {
    const { profile, board } = JSON.parse(readFileSync(resolve(root, path), 'utf8'));
    if (path !== `${master}${board.areaId}.json` || !areaIdPattern.test(board.areaId)) {
      throw new Error(`Area ID does not match master path: ${path}`);
    }
    const report = checkBoard(engine, board, profile);
    if (report.valid) checkAuthoringDefinition(engine, board);
    return report;
  });
}

async function create(input, profile, replace) {
  const board = JSON.parse(readFileSync(resolve(input), 'utf8'));
  if (typeof board?.areaId !== 'string' || !areaIdPattern.test(board.areaId)) {
    throw new Error('areaId must be 1–96 ASCII letters, digits, underscores or hyphens.');
  }

  // Compile the validator from the current checkout before accepting input.
  buildEngine();
  const engine = await loadEngine();
  const report = checkBoard(engine, board, profile);
  requireValid(report);
  checkAuthoringDefinition(engine, board);
  if (engine.getRegisteredAreaBoardDefinitions().some(existing => existing.areaId === board.areaId)) {
    throw new Error(`Area ${board.areaId} is a game board. Use a new development area ID.`);
  }

  const path = `${master}${board.areaId}.json`;
  const destination = resolve(root, path);
  const originalRegistry = readFileSync(registryPath, 'utf8');
  const registry = JSON.parse(originalRegistry);
  const originalBoard = readOptional(destination);
  const registered = registry.buildInputs.includes(path);
  const record = { profile, board };
  const sameBoard = originalBoard !== null && stable(JSON.parse(originalBoard)) === stable(record);
  if (sameBoard && registered) {
    console.log(json({ status: 'ALREADY_REGISTERED', path, report }));
    return;
  }
  if (!sameBoard && (originalBoard !== null || registered) && !replace) {
    throw new Error(`Area ${board.areaId} already exists. Use --replace to update that development area.`);
  }

  mkdirSync(dirname(destination), { recursive: true });
  try {
    if (!sameBoard) writeAtomic(destination, json(record));
    if (!registered) {
      registry.buildInputs.push(path);
      writeAtomic(registryPath, json(registry));
    }
    verifyBuild();
    const [registeredReport] = await audit(engine, board.areaId);
    requireValid(registeredReport);
    console.log(json({ status: registered ? 'UPDATED' : 'REGISTERED', path, report: registeredReport }));
  } catch (error) {
    if (!sameBoard) {
      if (originalBoard === null) rmSync(destination, { force: true });
      else writeAtomic(destination, originalBoard);
    }
    if (!registered) writeAtomic(registryPath, originalRegistry);
    try {
      buildEngine();
    } catch (rollbackError) {
      console.error(`Registration reverted. Rebuilding prior artifacts failed: ${rollbackError.message}`);
    }
    throw error;
  }
}

async function main() {
  const [input, profile, option, ...rest] = process.argv.slice(2);
  if (!input || rest.length || (input === '--audit' ? option : !profile || (option && option !== '--replace'))) {
    throw new Error(usage);
  }
  if (input === '--audit') {
    const reports = await audit(await loadEngine(), profile);
    console.log(json(reports));
    if (reports.some(report => !report.valid)) process.exitCode = 1;
    return;
  }

  mkdirSync(dirname(lock), { recursive: true });
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Registration lock exists: ${lock}`);
    throw error;
  }
  try {
    await create(input, profile, option === '--replace');
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
