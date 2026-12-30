import test from 'node:test';
import assert from 'node:assert/strict';
import { NecromanceExecutionRules as Rules } from '@necromance/cardinal-engine';
import { createNecromanceGame, decodeNecromanceSave, encodeNecromanceSave,
  MemoryNecromanceAdapter, NecromanceSaveStore } from '../index.js';

const old = 'd8e9e8bdbe926335c688addc5a0f7bb1d1bc4233780cfd22da761a95b931ec59';
const six = 'dd4f236ace0c236fd842e53d504bfb0a1dcc447cb30c9c9c609007fff481671a';
const initial = { worldId:'PRE_DEPTH_SIX', seed:42, rulesetVersion:'NB-SUPPLY-CONTACT-1.93.0' };

test('published boundaries stay fixed across future foundation regeneration', () => {
  for (const [track,first,last] of [['SUPPLY-CONTACT',39,93],['CAMPAIGN-ENTRY',43,97],['EQUIPMENT',32,86]] as const) {
    const version = (n:number) => 'NB-' + track + '-1.' + n + '.0';
    assert.equal(Rules.depthSixReissue(version(first-1)),undefined);
    for (const n of [first,last]) {
      assert.equal(Rules.binding(version(n)).foundationDigest,old);
      assert.deepEqual(Rules.depthSixReissue(version(n)),{...Rules.binding(version(n)),foundationDigest:six});
    }
    for (const n of [last+1,last+7]) {
      assert.equal(Rules.binding(version(n)).foundationDigest,six);
      assert.equal(Rules.depthSixReissue(version(n)),undefined);
    }
  }
  assert.equal(Rules.binding(initial.rulesetVersion).rulesDigest,'536cdcb0482887ad1eaf83886f735cb89966299f4a7721fc26f3e95dbe3b37a4');
});

test('only the two full published serializations round-trip', () => {
  for (const stamp of [old,six]) {
    const s=createNecromanceGame(initial);
    s.rules.foundationDigest=stamp;
    assert.deepEqual(decodeNecromanceSave(encodeNecromanceSave(s)),s);
    for (const rules of [{...s.rules,foundationDigest:'0'.repeat(64)},{...s.rules,rulesDigest:'0'.repeat(64)}]) {
      assert.throws(()=>decodeNecromanceSave({...s,rules}),/SAVE_REPLAY_MISMATCH/);
    }
    s.inventory.wallet.col++;
    assert.throws(()=>decodeNecromanceSave(s),/SAVE_REPLAY_MISMATCH/);
  }
  const fresh=createNecromanceGame({...initial,rulesetVersion:'NB-SUPPLY-CONTACT-1.100.0'});
  fresh.rules.foundationDigest=old;
  assert.throws(()=>decodeNecromanceSave(fresh),/SAVE_REPLAY_MISMATCH/);
});

test('failed import, resume checks and corrupt loads preserve all stored bytes', async () => {
  const adapter=new MemoryNecromanceAdapter();
  const store=new NecromanceSaveStore(adapter);
  const s=await store.start(initial);
  const original=await adapter.read();
  const corrupt=JSON.stringify({...s,rules:{...s.rules,foundationDigest:six},revision:1});
  await assert.rejects(store.import(corrupt),/SAVE_REPLAY_MISMATCH/);
  await assert.rejects(store.migrateAtBase(t=>t.revision ? undefined : {
    commandId:'UPGRADE_TEST',producerId:'TEST',actionSeq:1,expectedRevision:0,
    operation:{kind:'UPGRADE_EXECUTION',rulesetVersion:'NB-SUPPLY-CONTACT-1.94.0'}
  },()=>{throw Error('RESUME_FAILED')}),/RESUME_FAILED/);
  assert.deepEqual(await adapter.read(),original);
  assert.deepEqual(store.snapshot(),s);
  adapter.backend.record.current=corrupt;
  await assert.rejects(store.load(),/SAVE_REPLAY_MISMATCH/);
  assert.deepEqual(await adapter.read(),{...original,current:corrupt});
});
