import { readFile, readdir, lstat, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, relative, extname } from 'node:path';
export const REGISTRY_PATH = 'docs/specs/necromance_provenance_registry.json';
export const GRAPH_DIRECTORY = 'packages/cardinal-engine/src/generated/necromance/governance';
export const BUILT_GRAPH_DIRECTORY = 'packages/cardinal-engine/dist/generated/necromance/governance';
export const sha = value => createHash('sha256').update(value).digest('hex');
export const stable = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : v);
export class ProvenanceError extends Error {
  constructor(code, path, message) { super(message); this.diagnostic = { code, severity: 'ERROR', path, ruleId: 'GOV-04', relatedIds: [], message, repairHint: 'Update the explicit source registry or regenerate from the matching authoritative sources; never allow a digest alone.' }; }
}
const fail = (code, path, message) => { throw new ProvenanceError(code, path, message); };
export function safePath(path) {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\') || path.split('/').some(p => !p || p === '.' || p === '..') || !/^[A-Za-z0-9_./-]+$/.test(path)) fail('UNSAFE_PROVENANCE_PATH', '$', 'Registry paths must be relative repository paths');
  return path;
}
async function file(root, path) {
  safePath(path);
  let part = root;
  for (const segment of path.split('/')) { part = resolve(part, segment); if ((await lstat(part)).isSymbolicLink()) fail('PROVENANCE_SYMLINK', path, 'Provenance inputs and outputs must not traverse symlinks'); }
  return readFile(resolve(root, path));
}
export async function filesUnder(root, directory, skip = [], extensions = null) {
  safePath(directory); const result = [];
  async function visit(path) {
    if ((await lstat(resolve(root, path))).isSymbolicLink()) fail('PROVENANCE_SYMLINK', path, 'Unregistered symlink in source or generated tree');
    for (const e of (await readdir(resolve(root, path), { withFileTypes: true })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const full = path + '/' + e.name, local = relative(directory, full).replaceAll('\\', '/');
      if (skip.some(s => local === s.slice(0, -1) || local.startsWith(s))) continue;
      if (e.isSymbolicLink()) fail('PROVENANCE_SYMLINK', full, 'Unregistered symlink in source or generated tree');
      if (e.isDirectory()) await visit(full); else if (e.isFile() && (!extensions || extensions.includes(extname(e.name)))) result.push(full);
    }
  }
  await visit(directory); return result.sort();
}
const uniquePaths = paths => {
  if (!Array.isArray(paths) || paths.some(p => typeof p !== 'string') || new Set(paths).size !== paths.length) fail('INVALID_PROVENANCE_REGISTRY', '$', 'Path lists must be unique arrays');
  return paths.map(safePath);
};
export function validateRegistry(r) {
  if (!r || !['1.0.0', '1.1.0'].includes(r.schemaVersion) || r.scope !== 'EXPLICIT_SOURCE_AND_COPY_OWNERSHIP_NOT_GAME_RULESET' || r.rulesetVersion !== null) fail('UNSUPPORTED_PROVENANCE_REGISTRY', '$', 'Unsupported source registry');
  const keys = ['schemaVersion', 'scope', 'rulesetVersion', 'inventories', 'documents', 'components', 'buildInputs', 'originals', 'compatibilityFixtures', 'copyGroups', 'canonicalDirectory'];
  if (Object.keys(r).sort().join(',') !== keys.sort().join(',')) fail('INVALID_PROVENANCE_REGISTRY', '$', 'Unknown or missing registry fields');
  uniquePaths(r.documents); uniquePaths(r.buildInputs);
  uniquePaths(r.originals.map(p => p.path)); uniquePaths(r.compatibilityFixtures.map(p => p.path));
  const exact = (v, keys) => { if (!v || typeof v !== 'object' || Object.keys(v).sort().join(',') !== [...keys].sort().join(',')) fail('INVALID_PROVENANCE_REGISTRY', '$', 'Unknown or missing nested registry fields'); };
  for (const i of r.inventories) exact(i, ['root', 'exclude', 'files', 'extensions']);
  for (const c of r.components) exact(c, ['id', 'provenancePath', 'sourceFiles', 'digestField']);
  for (const c of r.copyGroups) exact(c, ['id', 'sourceDirectory', 'builtDirectory', 'copies', 'provenanceFile']);
  for (const o of r.originals) exact(o, ['path', 'sha256']);
  for (const f of r.compatibilityFixtures) exact(f, ['kind', 'path', 'sha256']);
  exact(r.canonicalDirectory, ['root', 'prefix', 'files']);
  if (r.inventories.map(i => i.root).sort().join(',') !== '.agents/skills,packages/cardinal-engine/src,packages/cardinal-mcp/src,packages/core-runtime/src' || r.canonicalDirectory.root !== 'docs/specs' || r.canonicalDirectory.prefix !== 'necromance_') fail('INVALID_PROVENANCE_REGISTRY', '$', 'Required source and canonical document inventories cannot be omitted');
  const componentIds = r.schemaVersion === '1.1.0' ? 'authoring,foundation,mcp,narrative' : 'authoring,foundation,mcp';
  const groupIds = r.schemaVersion === '1.1.0' ? 'authoring,foundation,legacy,mcp,narrative' : 'authoring,foundation,legacy,mcp';
  if (r.components.map(c => c.id).sort().join(',') !== componentIds || r.copyGroups.map(c => c.id).sort().join(',') !== groupIds || r.originals.length !== 4 || r.compatibilityFixtures.map(f => f.kind).sort().join(',') !== 'AUTHORING_COMPILED_1_0,AUTHORING_PACKAGE_1_0,FOUNDATION_1_0') fail('INVALID_PROVENANCE_REGISTRY', '$', 'Required generation components, originals or replay fixtures are missing');
  if (r.documents.some(p => p !== 'AGENTS.md' && !p.startsWith('docs/') && !p.startsWith('.agents/skills/'))) fail('INVALID_PROVENANCE_REGISTRY', '$.documents', 'Governance mirrors must stay in registered document namespaces');
  for (const i of r.inventories) { safePath(i.root); uniquePaths(i.files); if (!Array.isArray(i.exclude) || i.exclude.some(p => typeof p !== 'string' || !p.endsWith('/') || p.includes('..')) || !Array.isArray(i.extensions) || i.extensions.some(x => !/^\.[a-z]+$/.test(x))) fail('INVALID_PROVENANCE_REGISTRY', i.root, 'Invalid inventory filters'); }
  for (const c of r.components) { uniquePaths(c.sourceFiles); safePath(c.provenancePath); if (c.digestField !== 'digest') fail('INVALID_PROVENANCE_REGISTRY', c.provenancePath, 'Unsupported component digest algorithm'); }
  for (const list of [r.originals, r.compatibilityFixtures]) for (const p of list) { safePath(p.path); if (!/^[a-f0-9]{64}$/.test(p.sha256)) fail('INVALID_PROVENANCE_REGISTRY', p.path, 'Expected a pinned SHA-256'); }
  for (const list of [r.components, r.copyGroups]) if (new Set(list.map(x => x.id)).size !== list.length) fail('INVALID_PROVENANCE_REGISTRY', '$', 'Duplicate component or ownership ID');
  const outputs = [];
  for (const group of r.copyGroups) {
    safePath(group.sourceDirectory); safePath(group.builtDirectory); safePath(group.provenanceFile);
    for (const [name, source] of Object.entries(group.copies)) { safePath(name); safePath(source); outputs.push(group.sourceDirectory + '/' + name, group.builtDirectory + '/' + name); }
    outputs.push(group.sourceDirectory + '/' + group.provenanceFile, group.builtDirectory + '/' + group.provenanceFile);
  }
  if (new Set(outputs).size !== outputs.length) fail('PROVENANCE_COPY_COLLISION', '$', 'Generated outputs have multiple owners');
  safePath(r.canonicalDirectory.root); uniquePaths(r.canonicalDirectory.files);
  return r;
}
export async function loadRegistry(root) { return validateRegistry(JSON.parse(await file(root, REGISTRY_PATH))); }
export async function preflight(root, registry = null) {
  const r = registry ?? await loadRegistry(root); validateRegistry(r);
  for (const i of r.inventories) {
    const actual = await filesUnder(root, i.root, i.exclude, i.extensions);
    if (stable(actual) !== stable([...i.files].sort())) fail('UNREGISTERED_SOURCE', i.root, 'Source inventory differs from its explicit allowlist');
  }
  const names = (await readdir(resolve(root, r.canonicalDirectory.root))).filter(n => n.startsWith(r.canonicalDirectory.prefix) && /\.(md|json)$/.test(n)).map(n => r.canonicalDirectory.root + '/' + n).sort();
  if (stable(names) !== stable([...r.canonicalDirectory.files].sort())) fail('UNREGISTERED_CANONICAL_DOCUMENT', r.canonicalDirectory.root, 'Canonical documents differ from the explicit allowlist');
  try {
    const scriptNames = (await readdir(resolve(root, 'scripts'))).filter(n => /^create-necromance-.*\.mjs$/.test(n)).map(n => 'scripts/' + n).sort();
    const buildInputSet = new Set(r.buildInputs);
    for (const scriptPath of scriptNames) {
      if (!buildInputSet.has(scriptPath)) fail('UNREGISTERED_BUILD_INPUT', scriptPath, 'Authoring CLI script must be registered in buildInputs');
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  for (const p of [...r.originals, ...r.compatibilityFixtures]) if (sha(await file(root, p.path)) !== p.sha256) fail('PINNED_INPUT_CHANGED', p.path, 'A preserved original or compatibility fixture changed');
  const paths = [...new Set([REGISTRY_PATH, ...r.documents, ...r.buildInputs, ...r.inventories.flatMap(i => i.files), ...r.components.flatMap(c => c.sourceFiles), ...r.copyGroups.flatMap(g => Object.values(g.copies))])].sort();
  // Generated parent provenance is verified after its producer runs, not during preflight.
  for (const path of paths.filter(p => !p.includes('/generated/'))) await file(root, path);
  return r;
}
export async function buildGraph(root, r = null) {
  r = await preflight(root, r);
  const paths = [...new Set([REGISTRY_PATH, ...r.documents, ...r.buildInputs, ...r.inventories.flatMap(i => i.files), ...r.components.flatMap(c => c.sourceFiles), ...r.copyGroups.flatMap(g => Object.values(g.copies))])].sort();
  const files = Object.fromEntries(await Promise.all(paths.map(async p => [p, sha(await file(root, p))])));
  const components = {};
  for (const c of r.components) {
    const declared = Object.fromEntries([...c.sourceFiles].sort().map(p => [p, files[p]]));
    components[c.id] = { algorithm: 'SHA256_JSON_STRINGIFY_SORTED_SOURCE_PATHS', digest: sha(JSON.stringify(declared)), files: declared };
  }
  const legacy = r.copyGroups.find(g => g.id === 'legacy');
  const legacyProvenance = JSON.parse(await file(root, legacy.sourceDirectory + '/' + legacy.provenanceFile));
  components.legacy = { masterDataDigest: legacyProvenance.masterDataDigest, preWorldMasterDataDigest: legacyProvenance.preWorldMasterDataDigest, foundationMasterDataDigest: legacyProvenance.foundationMasterDataDigest, provenanceSha256: sha(JSON.stringify(legacyProvenance)) };
  const subset = list => sha(stable(Object.fromEntries(list.map(p => [p, files[p]]))));
  const payload = { schemaVersion: '1.0.0', scope: 'SOURCE_PROVENANCE_GRAPH_NOT_GAME_RULESET', rulesetVersion: null, files, components,
    documentDigest: subset(r.documents), productionSourceDigest: subset(r.inventories.flatMap(i => i.files)), buildInputDigest: subset(r.buildInputs) };
  return { ...payload, digest: sha(stable(payload)) };
}
export async function graphOutputs(root, graph, r) {
  const outputs = { 'registry.json': JSON.stringify(r, null, 2) + '\n', 'provenance.json': JSON.stringify(graph, null, 2) + '\n' };
  for (const p of r.documents) outputs['files/' + p] = await file(root, p);
  return outputs;
}
export async function writeGraph(root, graph, r) {
  const outputs = await graphOutputs(root, graph, r);
  for (const directory of [GRAPH_DIRECTORY, BUILT_GRAPH_DIRECTORY]) for (const [name, content] of Object.entries(outputs)) {
    const target = resolve(root, directory, name);
    // Reject existing symlinks before writing a derived mirror.
    for (const prefix of [directory, directory + '/' + name]) { try { await file(root, prefix); } catch (e) { if (!['ENOENT', 'EISDIR'].includes(e.code)) throw e; } }
    await mkdir(resolve(target, '..'), { recursive: true });
    await writeFile(target, content);
  }
}
export async function verifyGenerated(root, graph, r, target = 'all') {
  const outputs = await graphOutputs(root, graph, r);
  const expected = new Map();
  for (const [name, bytes] of Object.entries(outputs)) for (const base of [GRAPH_DIRECTORY, BUILT_GRAPH_DIRECTORY]) expected.set(base + '/' + name, Buffer.from(bytes));
  for (const g of r.copyGroups.filter(g => target === 'all' || g.id !== 'mcp')) {
    for (const [name, source] of Object.entries(g.copies)) for (const dir of [g.sourceDirectory, g.builtDirectory]) expected.set(dir + '/' + name, await file(root, source));
    const source = g.sourceDirectory + '/' + g.provenanceFile, bytes = await file(root, source), value = JSON.parse(bytes);
    if (g.id === 'legacy') { for (const [name, hash] of Object.entries(value.files)) if (sha(await file(root, 'docs/specs/' + name)) !== hash) fail('PROVENANCE_SOURCE_DRIFT', source, 'Legacy canonical master changed'); }
    else if (stable(value.files) !== stable(graph.components[g.id].files) || value.digest !== graph.components[g.id].digest) fail('PROVENANCE_SOURCE_DRIFT', source, 'Component provenance does not match the registered source closure');
    for (const dir of [g.sourceDirectory, g.builtDirectory]) expected.set(dir + '/' + g.provenanceFile, bytes);
  }
  for (const [path, bytes] of expected) {
    const actual = await file(root, path);
    const matches = path.includes('/dist/') && path.endsWith('.json') && !path.includes('/governance/') ? stable(JSON.parse(actual)) === stable(JSON.parse(bytes)) : actual.equals(bytes);
    if (!matches) fail('GENERATED_COPY_DRIFT', path, 'Generated source or built copy differs from its authority');
  }
  const roots = ['packages/cardinal-engine/src/generated', 'packages/cardinal-engine/dist/generated', ...(target === 'all' ? ['packages/cardinal-mcp/src/generated', 'packages/cardinal-mcp/dist/generated'] : [])];
  for (const directory of roots) {
    const actual = await filesUnder(root, directory);
    const known = [...expected.keys()].filter(p => p.startsWith(directory + '/')).sort();
    if (stable(actual) !== stable(known)) fail('UNOWNED_GENERATED_FILE', directory, 'Generated tree contains missing or unowned files');
  }
  return { expectedCopies: expected.size, graphDigest: graph.digest };
}
export async function assertNoOrphanOutputs(root) {
  let checked = 0;
  for (const name of ['cardinal-engine', 'core-runtime', 'cardinal-mcp', 'sync-server']) {
    const directory = 'packages/' + name + '/dist';
    if (name === 'sync-server') { try { await lstat(resolve(root, directory)); } catch (e) { if (e.code === 'ENOENT') continue; throw e; } }
    for (const p of await filesUnder(root, directory)) {
      if (!/\.(?:js|d\.ts)(?:\.map)?$/.test(p)) continue;
      const stem = p.slice(directory.length + 1).replace(/(?:\.d\.ts|\.js)(?:\.map)?$/, '');
      try { await file(root, 'packages/' + name + '/src/' + stem + '.ts'); } catch (e) { if (e.code === 'ENOENT') fail('ORPHAN_BUILD_OUTPUT', p, 'Compiled code has no corresponding source'); throw e; }
      checked++;
    }
  }
  return checked;
}
