import { isNecromanceWorldVersion, sha256 } from '@necromance/cardinal-engine';
import type { Command, CommandResult, NecromanceSave, NewNecromanceGame } from './NecromanceState.js';
import { canCheckpoint, createNecromanceGame, applyNecromanceCommand } from './NecromanceRuntime.js';
import { decodeNecromanceSave } from './NecromanceSaveCodec.js';
import { fail, strictJson } from './NecromanceValidation.js';
export const NECROMANCE_DATABASE = 'necromance-brave-necromance-v1';
export interface StoredNecromance { current: string | null; generation: number; backups: string[]; archives: { reason: string; raw: string; sha256: string; generation: number; backups: string[] }[] }
const emptyRecord = (): StoredNecromance => ({ current: null, generation: 0, backups: [], archives: [] });
export interface NecromanceSaveAdapter {
  read(): Promise<StoredNecromance>;
  compareAndSwap(expected: StoredNecromance, next: StoredNecromance | null): Promise<void>;
}
export class MemoryNecromanceAdapter implements NecromanceSaveAdapter {
  constructor(public backend: { record: StoredNecromance } = { record: emptyRecord() }) {}
  async read() { return structuredClone(this.backend.record); }
  async compareAndSwap(expected: StoredNecromance, next: StoredNecromance | null) {
    if (!equalStoredJson(this.backend.record, expected)) fail('STORAGE_CONFLICT');
    this.backend.record = next === null ? emptyRecord() : structuredClone(next);
  }
}

// IndexedDB returns structured clones of the record. The large save strings
// and archived copies can be compared directly without serializing and hashing them.
function equalStoredJson(current: unknown, expected: unknown): boolean {
  if (current === expected) return true;
  if (!current || !expected || typeof current !== 'object' || typeof expected !== 'object') return false;
  const prototype = Object.getPrototypeOf(current);
  if (prototype !== Object.getPrototypeOf(expected) || (prototype !== Object.prototype && prototype !== Array.prototype)) return false;
  if (Array.isArray(current) && current.length !== (expected as unknown[]).length) return false;
  const left = current as Record<string, unknown>, right = expected as Record<string, unknown>;
  const keys = Object.keys(right);
  return Object.keys(left).length === keys.length &&
    keys.every(key => Object.hasOwn(left, key) && equalStoredJson(left[key], right[key]));
}

export class IndexedDbNecromanceAdapter implements NecromanceSaveAdapter {
  constructor(private readonly factory: any) {}
  private async database() {
    return new Promise<any>((resolve, reject) => {
      const r = this.factory.open(NECROMANCE_DATABASE, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('save'); };
      r.onerror = () => reject(r.error); r.onsuccess = () => resolve(r.result); r.onblocked = () => reject(new Error('STORAGE_BLOCKED'));
    });
  }
  async read(): Promise<StoredNecromance> {
    const db = await this.database();
    try { return await new Promise((resolve, reject) => {
      const tx = db.transaction('save', 'readonly'), request = tx.objectStore('save').get('current');
      tx.oncomplete = () => resolve(request.result ?? emptyRecord());
      tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
    }); } finally { db.close(); }
  }
  async compareAndSwap(expected: StoredNecromance, next: StoredNecromance | null) {
    const db = await this.database();
    try { await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('save', 'readwrite'), store = tx.objectStore('save'), request = store.get('current');
      let failure: unknown;
      request.onsuccess = () => {
        const current = request.result ?? emptyRecord();
        try {
          if (!equalStoredJson(current, expected)) fail('STORAGE_CONFLICT');
          if (next === null) store.delete('current');
          else store.put(next, 'current');
        }
        catch (e) { failure = e; tx.abort(); }
      };
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(failure ?? new Error(tx.error?.message ?? 'STORAGE_ABORTED'));
      tx.onerror = () => reject(tx.error);
    }); } finally { db.close(); }
  }
}
/** Publishes a candidate and its outbox only after the CAS transaction completes. */
function isDetachedTrial(purpose?: NewNecromanceGame['purpose']) {
  return purpose === 'TRIAL' || purpose === 'JOB_PILOT' || purpose === 'JOB_PROGRESSION_TRIAL' || purpose === 'DEMON_FORM_TRIAL';
}
export class NecromanceSaveStore {
  private record?: StoredNecromance;
  private state?: NecromanceSave;
  private busy = false;
  private deferredMigration?: { worldId: string; sortie: number };
  private stopped = false;
  private hidden = false;
  private stopReason: 'SAVE_FAILED' | 'SAVE_CONFLICT' | 'SIMULATION_FAULT' | null = null;
  setWorldHidden(hidden: boolean) { this.hidden = hidden; }
  worldSessionStops() { return [...(this.hidden ? ['HIDDEN'] : []), ...(this.stopReason ? [this.stopReason] : [])]; }
  constructor(private readonly adapter: NecromanceSaveAdapter, private readonly observe?: (save: Readonly<NecromanceSave>) => void, private readonly purpose: 'NORMAL' | 'AUDIT' = 'NORMAL') {
    if (purpose === 'AUDIT' && !(adapter instanceof MemoryNecromanceAdapter)) fail('AUDIT_MEMORY_ONLY');
  }
  snapshot() { if (!this.state) fail('NO_SAVE'); return structuredClone(this.state); }
  hasStoredSave() { return this.record != null && this.record.current !== null; }
  async deleteSave() {
    if (this.busy) fail('STORE_BUSY');
    const previous = this.record;
    if (!previous || previous.current === null) fail('NO_SAVE');
    this.busy = true;
    try {
      await this.adapter.compareAndSwap(previous, null);
      this.record = emptyRecord();
      this.deferredMigration = undefined;
      this.state = undefined;
      this.stopped = false;
      this.stopReason = null;
    } finally {
      this.busy = false;
    }
  }
  async load() {
    if (this.busy) fail('STORE_BUSY');
    this.busy = true;
    this.stopped = true;
    this.record = undefined;
    this.state = undefined;
    try {
      const record = await this.adapter.read();
      this.record = record;
      const state = record.current === null ? undefined : decodeNecromanceSave(record.current);
      if (state?.receipts.initial.purpose === 'AUDIT' && this.purpose !== 'AUDIT') fail('AUDIT_NOT_NORMAL_SAVE');
      if (isDetachedTrial(state?.receipts.initial.purpose)) fail('TRIAL_NOT_NORMAL_SAVE');
      this.state = state; this.stopped = false; this.stopReason = null;
      return state ? structuredClone(state) : undefined;
    } catch (error) {
      this.stopReason = 'SAVE_FAILED';
      throw error;
    } finally {
      this.busy = false;
    }
  }
  async start(input: NewNecromanceGame) {
    if (!this.record) await this.load();
    if (this.record!.current !== null) fail('EXPLICIT_REPLACEMENT_REQUIRED');
    await this.commit(createNecromanceGame(input)); return this.snapshot();
  }
  async dispatch(command: Command): Promise<CommandResult> {
    if (this.busy || this.stopped) fail(this.busy ? 'STORE_BUSY' : 'STORE_STOPPED');
    if (!this.state) fail('NO_SAVE');
    if (this.state.world && this.hidden) fail('WORLD_HIDDEN_PAUSED');
    let candidate: ReturnType<typeof applyNecromanceCommand>;
    try { candidate = applyNecromanceCommand(this.state, command); }
    catch (error) {
      if (this.state.world && (error as { diagnostic?: { code?: string } })?.diagnostic?.code === 'SUPPLY_SIMULATION_FAULT') {
        this.stopped = true;
        this.stopReason = 'SIMULATION_FAULT';
      }
      throw error;
    }
    if (candidate.save !== this.state) {
      const explicitWorldUpgrade = command.operation.kind === 'UPGRADE_EXECUTION' && isNecromanceWorldVersion(command.operation.rulesetVersion);
      const campaignConnected = !this.state.campaign && Boolean(candidate.save.campaign);
      const recovered = candidate.save.events.outbox.slice(this.state.events.outbox.length).some(e => e.kind === 'BASE_RECOVERED');
      const finishedReading = this.state.presentation?.narrative?.cursor && !candidate.save.presentation?.narrative?.cursor;
      if (explicitWorldUpgrade && !this.state.openingProgress && canCheckpoint(candidate.save)) {
        if (!await this.tryCheckpoint(candidate.save, true)) fail('CHECKPOINT_MIGRATION_FAILED');
        return candidate.result;
      }
      await this.commit(candidate.save, explicitWorldUpgrade || campaignConnected ? 'UPGRADE_WORLD_EXECUTION' : undefined);
      if ((recovered || finishedReading) && canCheckpoint(candidate.save)) await this.tryCheckpoint(candidate.save, false);
    }
    return candidate.result;
  }
  /** With a resume check, stage the entire UI route, including any legacy checkpoint, in one CAS. */
  async migrateAtBase(next: (state: NecromanceSave) => Command | undefined,
    checkResume?: (state: NecromanceSave) => void) {
    if (this.busy || this.stopped || !this.state) fail('STORE_STOPPED');
    const original = this.state;
    const legacyReturn = !original.openingProgress && !original.receipts.base &&
      original.events.outbox.some(event => event.kind === 'BASE_RECOVERED');
    if (original.receipts.initial.purpose || (!checkResume && !legacyReturn)) return false;
    const deferred = this.deferredMigration;
    if (deferred?.worldId === original.worldId && deferred.sortie === original.expedition.serial) return true;
    let candidate = original;
    const visited = new Set<string>();
    try {
      while (checkResume || !candidate.openingProgress) {
        const command = next(candidate);
        if (!command) break;
        if (command.operation.kind !== 'UPGRADE_EXECUTION' || visited.has(candidate.rules.rulesetVersion)) fail('UNSUPPORTED_UPGRADE');
        if (candidate.world && this.hidden) fail('WORLD_HIDDEN_PAUSED');
        visited.add(candidate.rules.rulesetVersion);
        candidate = applyNecromanceCommand(candidate, command).save;
      }
      if (candidate === original) return false;
      const fold = legacyReturn && canCheckpoint(candidate);
      if (!checkResume && !fold) return false;
      if (fold) candidate = this.foldReturn(candidate);
      const verified = decodeNecromanceSave(strictJson(candidate));
      checkResume?.(structuredClone(verified));
      await this.commit(verified, fold ? 'CHECKPOINT_MIGRATION' : 'UPGRADE_WORLD_EXECUTION');
      return true;
    } catch (error) {
      if (this.stopReason === 'SAVE_CONFLICT') throw error;
      this.stopped = false;
      this.stopReason = null;
      this.deferredMigration = { worldId: original.worldId, sortie: original.expedition.serial };
      if (checkResume) throw error;
      return true;
    }
  }

  private foldReturn(state: NecromanceSave) {
    const producerId = 'CHECKPOINT';
    const epoch = state.receipts.base?.epoch ?? 0;
    const actionSeq = (state.receipts.byProducer[producerId]?.highWater ?? 0) + 1;
    return applyNecromanceCommand(state, {
      producerId, actionSeq, commandId: 'E' + epoch + '_CHECKPOINT_' + actionSeq,
      expectedRevision: state.revision, operation: { kind: 'CHECKPOINT' },
    }).save;
  }

  private async tryCheckpoint(state: NecromanceSave, migration: boolean) {
    try {
      await this.commit(this.foldReturn(state), migration ? 'CHECKPOINT_MIGRATION' : undefined);
      return true;
    } catch (error) {
      if (this.stopReason === 'SAVE_CONFLICT') throw error;
      // The prior CAS (including the return) remains durable. Retry on the next return.
      this.stopped = false;
      this.stopReason = null;
      return false;
    }
  }
  backupCandidates(): { index: number; save: NecromanceSave }[] {
    const backups = this.record?.backups;
    if (!Array.isArray(backups)) return [];
    return backups.flatMap((raw, index) => {
      try {
        const save = decodeNecromanceSave(raw);
        return (save.receipts.initial.purpose === 'AUDIT' && this.purpose !== 'AUDIT') || isDetachedTrial(save.receipts.initial.purpose) ? [] : [{ index, save }];
      } catch {
        return [];
      }
    });
  }
  async restoreBackup(index: number) {
    if (!this.record || !Number.isSafeInteger(index) || index < 0 || !this.record.backups[index]) fail('NO_BACKUP');
    const candidate = decodeNecromanceSave(this.record.backups[index]); this.stopped = false; await this.commit(candidate, 'RESTORE_BACKUP'); return this.snapshot();
  }
  async import(raw: string) { if (!this.record) await this.load(); const candidate = decodeNecromanceSave(raw); this.stopped = false; await this.commit(candidate, 'EXPLICIT_IMPORT'); return this.snapshot(); }
  exportOriginal() { if (!this.record?.current) fail('NO_ORIGINAL'); return this.record.current; }
  private async commit(candidate: NecromanceSave, reason?: string) {
    if (this.busy || this.stopped || !this.record) fail('STORE_STOPPED');
    if (candidate.receipts.initial.purpose === 'AUDIT' && this.purpose !== 'AUDIT') fail('AUDIT_NOT_NORMAL_SAVE');
    if (isDetachedTrial(candidate.receipts.initial.purpose)) fail('TRIAL_NOT_NORMAL_SAVE');
    // Candidates come from the runtime or have already passed replay on import or restore.
    const raw = strictJson(candidate), previous = this.record;
    const next: StoredNecromance = { current: raw, generation: previous.generation + 1,
      backups: previous.current === null ? previous.backups : [previous.current, ...previous.backups].slice(0, 3),
      archives: reason && previous.current !== null ? [...previous.archives, { reason, raw: previous.current, sha256: sha256(previous.current), generation: previous.generation, backups: [...previous.backups] }] : previous.archives };
    if (reason === 'CHECKPOINT_MIGRATION') next.archives.at(-1)!.backups = [];
    if (this.state?.receipts.base && !reason && candidate.events.outbox.slice(this.state.events.outbox.length)
        .some(event => event.kind === 'BASE_RECOVERED')) {
      next.archives = next.archives.map(a => a.reason === 'CHECKPOINT_MIGRATION' ? { ...a, raw: '', backups: [] } : a);
    }
    this.busy = true;
    try { await this.adapter.compareAndSwap(previous, next); this.record = next; this.state = candidate; this.stopReason = null; }
    catch (e) {
      this.stopped = true;
      this.stopReason = (e as { diagnostic?: { code?: string } })?.diagnostic?.code === 'STORAGE_CONFLICT' ? 'SAVE_CONFLICT' : 'SAVE_FAILED';
      throw e;
    }
    finally { this.busy = false; }
    try { this.observe?.(Object.freeze(structuredClone(candidate))); } catch { /* Observers cannot roll back a committed transaction. */ }
  }
}
