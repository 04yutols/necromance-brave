import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { decodeLocalSave } from '../packages/core-runtime/dist/store/LocalSaveCodec.js';
import { decodeWorldSave } from '../packages/core-runtime/dist/world/WorldSaveCodec.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const path = 'docs/specs/necromance_save_event_contract.json';
const read = p => readFileSync(resolve(root, p));
const hash = v => createHash('sha256').update(v).digest('hex');
const c = JSON.parse(read(path));
const checks = [], check = (id, passed, detail) => checks.push({ id, passed: Boolean(passed), detail });
const unique = values => new Set(values).size === values.length;
check('design-only-no-runtime-claim', c.designContractVersion === 'NB-SAVE-EVENT-CONTRACT-1.0.0' && c.scope === 'DESIGN_CONTRACT_NOT_EXECUTABLE_CODEC' && Object.values(c.availability).every(v => v === false || v === null) && c.availability.publishedRulesetVersion === null, c.availability);
const local = c.modes.filter(m => m.id.startsWith('LEGACY_LOCAL')), world = c.modes.find(m => m.id === 'LEGACY_WORLD_V3'), next = c.modes.find(m => m.id === 'NECROMANCE_DESIGN');
check('legacy-and-new-namespaces-distinct', local.length === 2 && local.every(m => m.database === 'necromance-brave' && m.reader === 'decodeLocalSave' && m.retained) && world.database === 'necromance-brave-world' && world.reader === 'decodeWorldSave' && world.retained && next.reader === null && next.database === c.storage.databaseName && ![world.database, local[0].database].includes(next.database), c.modes);
check('new-schema-and-execution-version-separated', c.versions.plannedSaveKind === 'NECROMANCE' && c.versions.plannedSaveSchemaVersion === '1.0.0' && c.versions.foundation === '1.0.0' && c.versions.runtimeRulesetPolicy === 'REQUIRE_EXPLICIT_PUBLISHED_RULESET_REGISTRY' && c.rootFields.some(f => f.name === 'rules' && f.type === 'PublishedRulesBinding'), c.versions);
const sections = ['identity', 'actors', 'ownership', 'inventory', 'progression', 'expedition', 'combat', 'clock', 'world', 'story', 'knowledge', 'events', 'receipts', 'presentation'];
check('fourteen-state-sections-and-closed-field-lists', JSON.stringify(c.sections.map(s => s.name)) === JSON.stringify(sections) && c.sections.every(s => unique(s.fields.map(f => f.name)) && s.fields.every(f => f.type && f.meaning)) && c.sections.reduce((n,s)=>n+s.fields.length,0) === 58 && unique(c.rootFields.map(f=>f.name)), c.sections.map(s=>({section:s.name,fields:s.fields.length})));
const missingOwnerPaths = Object.values(c.canonicalOwners).filter(p => { const [section, field] = p.split('.'); const owner = c.sections.find(s=>s.name===section); return !owner || field !== undefined && !owner.fields.some(f=>f.name===field); });
check('single-canonical-owner-for-live-state', !missingOwnerPaths.length && c.canonicalOwners.currentResources === 'inventory.resourcesByOwner' && c.canonicalOwners.prng === 'identity.prngStates' && c.canonicalOwners.worldSchedule === 'clock.pendingActions', missingOwnerPaths);
check('identity-and-actor-boundaries', c.identityPolicy.heroSoulIsActor === false && c.identityPolicy.displayNameIsId === false && c.identityPolicy.reconstructionKeepsIndividualId && !c.identityPolicy.releasedIdsReused && c.identityPolicy.oneBodyOneOpportunityOneIndividual, c.identityPolicy);
const invariantIds = ['SAVE-VERSION', 'SAVE-IDENTITY', 'SAVE-OWNERSHIP', 'SAVE-GROWTH', 'SAVE-EXPEDITION', 'SAVE-COMBAT', 'SAVE-FORM', 'SAVE-EFFECT', 'SAVE-CLOCK', 'SAVE-WORLD', 'SAVE-STORY', 'SAVE-KNOWLEDGE', 'SAVE-RECEIPT', 'SAVE-ATOMIC', 'SAVE-RECOVERY', 'SAVE-PRESENTATION'];
check('required-state-invariant-registry', JSON.stringify(c.invariants.map(i=>i.id)) === JSON.stringify(invariantIds) && c.invariants.every(i=>i.rule && [...sections,'rules','storage'].includes(i.section)), c.invariants.length);
const eventKinds = ['ACQUISITION_RESOLVED','PARTY_PREPARED','GROWTH_GRANTED','ABILITY_LEARNED','FORM_CHANGED','ACTION_RESOLVED','COMBAT_SETTLED','CLOCK_ADVANCED','WORLD_ACTION_SETTLED','STORY_RESULT_COMMITTED','KNOWLEDGE_RECORDED','NOTICE_ACKNOWLEDGED'];
check('event-envelope-kind-payload-and-observer-boundaries', JSON.stringify(c.events.kinds.map(e=>e.kind)) === JSON.stringify(eventKinds) && c.events.kinds.every(e=>e.available===false&&unique(e.payloadFields)&&e.payloadFields.length>0) && c.events.kinds.find(e=>e.kind==='NOTICE_ACKNOWLEDGED').channel==='PRESENTATION' && c.events.publication==='AFTER_DURABLE_ATOMIC_COMMIT' && !c.events.listenerFailureChangesSettlement && !c.events.historyDeliveryCreatesCommands && unique(c.events.envelopeFields), c.events.kinds.length);
check('receipts-survive-cache-compaction', c.receipts.sameIdSameContent==='RETURN_STORED_RESULT'&&c.receipts.sameIdDifferentContent==='ID_CONFLICT'&&c.receipts.evictedResult==='RESULT_EVICTED_NO_REEXECUTION'&&c.receipts.highWaterNeverPruned&&c.receipts.irreversibleResultTombstonesNeverPruned&&c.receipts.fullCheckpointIncludesOutbox===false&&c.receipts.cacheRetention==='SINCE_CHECKPOINT_OR_FULL_HISTORY'&&c.receipts.checkpoint==='STATE_SHA256_CHAIN_AND_RECENT_OUTBOX_ONLY', c.receipts);
check('checkpoint-schema-and-migration', c.receipts.checkpointSchema === '1.7.0' &&
  c.receipts.checkpointOperation === 'CHECKPOINT' && c.receipts.checkpointBoundary === 'NORMAL_B0_AFTER_BASE_RECOVERED' &&
  c.receipts.migrationArchive === 'CHECKPOINT_MIGRATION_UNTIL_NEXT_RETURN', c.receipts);
const optionalName = c.migrations.filter(m=>m.policy==='EXPLICIT_NEW_GAME_PREFERENCE_ONLY');
check('migration-whitelist-and-no-progress-conversion', optionalName.length===2&&optionalName.every(m=>m.copyFields.length===1&&m.copyFields[0].endsWith('playerName -> identity.displayName')&&m.preconditions.length>=3)&&c.migrations.some(m=>m.source==='NECROMANCE_FOUNDATION_1'&&m.policy==='REJECT_AS_SAVE'&&m.copyFields.length===0)&&c.migrations.some(m=>m.source==='UNKNOWN_OR_FUTURE'&&m.policy==='PRESERVE_AND_REFUSE')&&c.neverCopyToNewMode.length===8, c.migrations);
check('atomic-storage-and-recovery-procedures', c.storage.status==='RESERVED_NOT_OPENED'&&!c.storage.automaticLegacyWrites&&c.storage.backupGenerations===3&&c.storage.currentSlotCount===1&&c.storage.maxSerializedStateBytes===c.storage.initialImportMaxBytes&&c.storage.rawArchive==='PRESERVE_ORIGINAL_BYTES_AND_SHA256'&&JSON.stringify(c.recoveryProcedures.map(p=>p.id))===JSON.stringify(['EXPORT_ORIGINAL','RESTORE_BACKUP','START_NEW_MODE','RECOVER_CONFLICT_OR_FAILURE'])&&c.recoveryProcedures.every(p=>p.steps.length>=3), c.storage);
check('paper-cases-are-not-claimed-as-runtime-results', c.paperCases.length===12&&unique(c.paperCases.map(p=>p.id))&&c.paperCases.every(p=>p.input&&p.expected&&p.observationKind==='DESIGN_CASE_NOT_EXECUTED'&&p.runtimeResult===null), c.paperCases.map(p=>p.id));
const badReferences=[];
for(const [key,r]of Object.entries(c.sourceReferences)){const data=read(r.path);if(hash(data)!==r.sha256||!data.toString().split('\n')[r.line-1]?.includes(r.symbol))badReferences.push(key);}
check('actual-source-reference-symbols-lines-and-hashes',!badReferences.length,badReferences);
const plan=JSON.parse(read('docs/design/necromance-reframe/agent-tasks.json'));
check('existing-followup-gates', c.implementationGates.length===10&&unique(c.implementationGates.map(g=>g.task))&&c.implementationGates.every(g=>plan.tasks.some(t=>t.id===g.task)&&g.requires),c.implementationGates.map(g=>g.task));
// These execute only existing readers and assert rejection. They are not new-save round trips.
const existingReaderObservations=[];
for(const [reader,decode]of [['decodeLocalSave',decodeLocalSave],['decodeWorldSave',decodeWorldSave]])for(const kind of ['NECROMANCE','NECROMANCE_FOUNDATION']){
 const input={kind,schemaVersion:'1.0.0',rulesetVersion:null};const before=JSON.stringify(input);let rejected=false,code=null;
 try{decode(input);}catch(error){rejected=true;code=error.code??error.name;}
 existingReaderObservations.push({reader,inputKind:kind,rejected,unchanged:JSON.stringify(input)===before,code});
}
check('existing-readers-refuse-new-design-and-foundation-kinds',existingReaderObservations.every(o=>o.rejected&&o.unchanged),existingReaderObservations);
const output={scope:'SAVE_EVENT_DESIGN_AND_EXISTING_READER_REJECTION_ONLY',passed:checks.every(c=>c.passed),checks,
 inputSha256:Object.fromEntries([path,'docs/specs/necromance_save_event_contract_spec.md',...Object.values(c.sourceReferences).map(r=>r.path)].map(p=>[p,hash(read(p))])),
 notExecuted:['New save codec/DB writer and restoration','New event bus emission and receipt transactions','New combat/form/world checkpoints','Cross-mode progress migration','Device/large-save/updated-client/cloud validation']};
console.log(JSON.stringify(output,null,2));if(!output.passed)process.exitCode=1;
