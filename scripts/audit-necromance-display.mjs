import { open, readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { claimOutput } from './lib/necromance-verification.mjs';
import { sha } from './lib/necromance-provenance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const ui = resolve(root, 'packages/ui-client');
const playwright = createRequire(resolve(ui, 'package.json')).resolve('@playwright/test/cli');
const suites = {
  legacy: { files: ['game.spec.ts', 'battle-language.spec.ts', 'world.spec.ts', '--grep-invert', 'authenticated HTTP sync'], tests: 49, scope: 'LEGACY_UI_COMPATIBILITY' },
  opening: { files: ['necromance-opening.spec.ts'], tests: 3, scope: 'NORMAL_OPENING_UI_AND_CHROME_INDEXEDDB' },
  tactics: { files: ['necromance-tactics.spec.ts'], tests: 3, scope: 'REGISTERED_TACTICAL_UI_AND_ISOLATED_FORM' },
  presentation: { files: ['necromance-presentation.spec.ts'], tests: 3, scope: 'COMMITTED_COMBAT_PRESENTATION_AND_MEDIA_CONTROLS' },
  baselines: { files: ['necromance-display.spec.ts'], tests: 24, scope: 'REGISTERED_RUNTIME_DISPLAY_BASELINES' },
};
const openingScreens = ['home', 'roster', 'preparation', 'quests', 'exploration'];
const cases = ['normal', 'insufficient', 'waiting', 'downed', 'resumed'];
const sizes = ['320x568', '390x645', '390x844', '430x932'];

try {
  const args = process.argv.slice(2), step = process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
  const [flag, suite, outputFlag, output] = args;
  if (flag !== '--suite' || !Object.hasOwn(suites, suite) || !(step ? args.length === 2 : args.length === 4 && outputFlag === '--output' && output)) {
    throw new Error('Use --suite legacy|baselines|opening|tactics|presentation --output FRESH_DIRECTORY');
  }
  const settings = suites[suite];
  const directory = await claimOutput(root, step ? resolve(step, 'browser-artifacts') : output);
  const reportFile = resolve(directory, 'playwright.json');
  const log = await open(resolve(directory, 'console.txt'), 'wx');
  let child;
  try {
    child = spawnSync(process.execPath, [playwright, 'test', ...settings.files,
      '--output', resolve(directory, 'tests'), '--reporter=json'], {
      cwd: ui, stdio: ['ignore', log.fd, log.fd], timeout: suite === 'legacy' ? 420000 : 240000, killSignal: 'SIGINT',
      env: { ...process.env, CI: '1', PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile },
    });
  } finally { await log.close(); }
  if (child.error) throw child.error;
  const report = JSON.parse(await readFile(reportFile, 'utf8'));
  const specs = suite => [...(suite.specs ?? []), ...(suite.suites ?? []).flatMap(specs)];
  const tests = report.suites.flatMap(specs).flatMap(spec => spec.tests);
  const passed = child.status === 0 && report.errors.length === 0 && tests.length === settings.tests &&
    report.stats.expected === settings.tests && report.stats.unexpected === 0 && report.stats.skipped === 0 && report.stats.flaky === 0 &&
    tests.every(test => test.status === 'expected' && test.results.length === 1 && test.results[0].status === 'passed');
  const files = (await readdir(directory, { recursive: true })).sort();
  const artifacts = [];
  for (const path of files.filter(file => /(?:\.png|\.json|\.txt|error-context\.md)$/.test(file))) {
    const raw = await readFile(resolve(directory, path));
    artifacts.push({ path, sha256: sha(raw), bytes: raw.length });
  }
  if (suite === 'opening') {
    const layouts = files.filter(file => file.endsWith('-layout.json'));
    const frames = (await Promise.all(layouts.map(async file => {
      const screen = file.split('/').at(-1).replace('-layout.json', '');
      const geometry = JSON.parse(await readFile(resolve(directory, file), 'utf8'));
      return geometry.map(frame => ({ ...frame, screen }));
    }))).flat();
    const checkpoint = artifacts.find(artifact => artifact.path.endsWith('/redeployed-checkpoint.json'));
    const completeFrames = frames.length === 20 && openingScreens.every(screen => sizes.every(size => {
      const name = `${screen}-${size}`;
      return frames.filter(frame => frame.screen === screen && `${frame.viewportWidth}x${frame.viewportHeight}` === size &&
        frame.noHorizontalOverflow && frame.navTargets === 5 && frame.documentHeight === frame.viewportHeight && frame.minimumControlWidth >= 44 && frame.minimumControlHeight >= 44 && frame.contentHeight <= frame.stageHeight + 1).length === 1 &&
        artifacts.filter(artifact => artifact.path.endsWith(`/${name}.png`) && artifact.bytes > 0).length === 1;
    }));
    const complete = passed && completeFrames && Boolean(checkpoint);
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames, checkpoint, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Human natural-play review', 'Physical device and non-Chrome browsers'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'tactics') {
    const byName = name => artifacts.find(artifact => artifact.path.endsWith('/' + name));
    const geometry = byName('tactical-frames.json'), form = byName('audit-form-resume.json');
    const frames = geometry ? JSON.parse(await readFile(resolve(directory, geometry.path), 'utf8')) : [];
    const resume = form ? JSON.parse(await readFile(resolve(directory, form.path), 'utf8')) : null;
    const completeFrames = frames.length === 16 && ['actions', 'directive', 'status', 'form'].every(panel => sizes.every(size =>
      frames.filter(frame => frame.panel === panel && `${frame.width}x${frame.height}` === size && frame.noHorizontalOverflow &&
        frame.minWidth >= 44 && frame.minHeight >= 44 && frame.contentHeight <= frame.stageHeight + 1).length === 1 &&
      byName(`${panel}-${size}.png`)?.bytes > 0));
    const complete = passed && completeFrames && resume?.rulesetVersion === 'NB-FORM-1.0.0' &&
      resume.identicalCodecResume === true && resume.recoveryObserved === true && resume.databases.length === 0 && resume.pageErrors.length === 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames, form, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Story acquisition of form', 'Human natural-play review', 'Physical devices'] }));
    if (!complete) process.exitCode = 1;
  } else if (suite === 'presentation') {
    const byName = name => artifacts.find(artifact => artifact.path.endsWith('/' + name));
    const geometry = byName('presentation-frames.json'), receipt = byName('committed-cue.json');
    const visual = geometry ? JSON.parse(await readFile(resolve(directory, geometry.path), 'utf8')) : { frames: [], pageErrors: [] };
    const cue = receipt ? JSON.parse(await readFile(resolve(directory, receipt.path), 'utf8')) : null;
    const completeFrames = visual.frames.length === 8 && ['rescue', 'demon'].every(scenario => sizes.every(size =>
      visual.frames.filter(frame => frame.scenario === scenario && `${frame.width}x${frame.height}` === size &&
        frame.artHeights.length === (scenario === 'rescue' ? 6 : 5) && frame.artHeights.every(height => height >= 44) &&
        frame.contentWidth === frame.stageWidth && frame.contentHeight <= frame.stageHeight + 1).length === 1 &&
      byName(`${scenario}-${size}.png`)?.bytes > 0));
    const complete = passed && completeFrames && visual.pageErrors.length === 0 && cue?.version === 'nb-opening-presentation-1.0.0' &&
      cue.optInAudioCalls === 1 && cue.optInVibrationCalls === 1 && cue.reducedMotionCalls === 0 && cue.replayedCalls === 0 && cue.motionCalls > 0;
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete, tests: tests.length, statistics: report.stats,
      frames: visual.frames, receipt, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Physical audio and vibration', 'Human play and presentation review', 'Normal story access to form and rescue'] }));
    if (!complete) process.exitCode = 1;
  } else {
    const frames = [], checkpoints = [];
    for (const path of files.filter(file => file.endsWith('/metrics.json'))) {
      const frame = JSON.parse(await readFile(resolve(directory, path), 'utf8'));
      frames.push(frame);
      if (frame.width !== 320) continue;
      const checkpoint = `${dirname(path)}/checkpoint.json`;
      const encoded = await readFile(resolve(directory, checkpoint), 'utf8');
      const save = JSON.parse(encoded);
      if (sha(encoded.trimEnd()) !== frame.digest || save.receipts.initial.purpose || save.receipts.commands.some(command => command.operation.kind.startsWith('AUDIT_'))) {
        throw new Error(`Display checkpoint differs from the observed frame: ${frame.name}`);
      }
      checkpoints.push({ kind: frame.kind, path: checkpoint, digest: frame.digest });
    }
    const completeFrames = suite === 'legacy' || frames.length === 20 && cases.every(kind => sizes.every(size => {
      const name = `${kind}-${size}`;
      return frames.filter(frame => frame.name === name && frame.rulesetVersion === 'NB-NARRATIVE-1.0.0' && frame.pageErrors.length === 0).length === 1 &&
        artifacts.filter(artifact => artifact.path.endsWith(`/${name}.png`) && artifact.bytes > 0).length === 1;
    }));
    const complete = passed && completeFrames && (suite === 'legacy' || checkpoints.length === 5);
    console.log(JSON.stringify({ scope: settings.scope, suite, passed: complete,
      tests: tests.length, statistics: report.stats, frames, checkpoints, artifacts, output: step ? 'browser-artifacts' : directory,
      notExecuted: ['Physical device and human review', 'Normal new-mode UI journey and IndexedDB save'] }));
    if (!complete) process.exitCode = 1;
  }
} catch (error) {
  console.error(JSON.stringify({ passed: false, code: 'DISPLAY_AUDIT_FAILED', message: error.message }));
  process.exitCode = 1;
}
