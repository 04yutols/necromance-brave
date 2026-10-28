import { HybridCardinalTextProvider, CardinalDungeonDAGGenerator as DAG, SPOTS, TIER1_STORIES, SeededPRNG, sha256, validateNarrative, WEAPON_ROTATION_TABLE, type WeaponItem, type ShieldItem } from '@necromance/cardinal-engine';
import type { GameSave } from '../store/GameSaveStore.js';
import { CardinalTextContextBuilder } from '../store/CardinalTextContextBuilder.js';
import { savedFloorDefinition } from '../store/ResolvedFloor.js';
type Kind = 'ARRIVAL' | 'OUTPOST' | 'SEAL' | 'BOSS' | 'PHASE_2' | 'AFTERMATH' | 'GAZETTE' | 'MONOLITH' | 'DIALOGUE';
export interface NarrativeEntry {
    id: string;
    floor: number;
    kind: Kind;
    text: string;
}
export interface NarrativeState {
    schemaVersion: '1.0.0';
    receipts: string[];
    entries: NarrativeEntry[];
    weaponLore: Record<string, {
        floor: number;
        name: string;
        text: string;
    }>;
}
type Item = WeaponItem | ShieldItem;
const kinds: Kind[] = ['ARRIVAL', 'OUTPOST', 'SEAL', 'BOSS', 'PHASE_2', 'AFTERMATH', 'GAZETTE', 'MONOLITH', 'DIALOGUE'];
export class NarrativeRuntime {
    public lastText = '';
    public lastError?: string;
    constructor(private readonly save: GameSave) { }
    public static validate(value: NarrativeState | undefined) {
        if (value === undefined)
            return;
        if (!value || value.schemaVersion !== '1.0.0')
            throw new Error('Unsupported narrative state');
        if (Object.keys(value).some(k => !['schemaVersion', 'receipts', 'entries', 'weaponLore'].includes(k)) || !Array.isArray(value.receipts) || value.receipts.length > 50000 || new Set(value.receipts).size !== value.receipts.length || value.receipts.some(id => typeof id !== 'string' || id.length > 1024) || !Array.isArray(value.entries) || value.entries.length > 50000 || !value.weaponLore || typeof value.weaponLore !== 'object' || Array.isArray(value.weaponLore) || Object.keys(value.weaponLore).length > 50000)
            throw new Error('Invalid narrative state');
        const receipts = new Set(value.receipts), ids = new Set<string>();
        for (const e of value.entries) {
            if (!e || !Number.isInteger(e.floor) || e.floor < 1 || e.floor > 100 || !kinds.includes(e.kind) || !receipts.has(e.id) || ids.has(e.id) || typeof e.text !== 'string' || e.text.length > 16000 || !validateNarrative(e.floor, e.text).valid)
                throw new Error('Invalid narrative entry');
            ids.add(e.id);
        }
        for (const [id, lore] of Object.entries(value.weaponLore))
            if (['__proto__', 'constructor', 'prototype'].includes(id) || !lore || !Number.isInteger(lore.floor) || lore.floor < 1 || lore.floor > 100 || typeof lore.name !== 'string' || typeof lore.text !== 'string' || lore.text.length > 16000 || !validateNarrative(lore.floor, lore.text).valid)
                throw new Error('Invalid weapon lore');
    }
    private key(floor: number, kind: Kind, token = '') { return `${floor}/${savedFloorDefinition(this.save, floor)?.definitionId ?? 'LEGACY_DEFAULT'}/${kind}/${token}`; }
    private provider(floor: number) { const p = new HybridCardinalTextProvider(), pack = savedFloorDefinition(this.save, floor)?.narrative ?? TIER1_STORIES.find(p => p.floor === floor); if (pack)
        p.register(pack); return p; }
    private context(floor = this.save.profile.currentActiveFloor) { return CardinalTextContextBuilder.buildSnapshot({ ...this.save, profile: { ...this.save.profile, currentActiveFloor: floor } }); }
    private rng(key: string) { return new SeededPRNG(parseInt(sha256(`${this.save.profile.masterSeed}/${key}`).slice(0, 8), 16)); }
    private owned() { const inv = this.save.inventory; return [{ item: inv.playerEquippedWeapon, owner: 'PLAYER' as const }, ...inv.playerWeaponArsenal.map(item => ({ item, owner: 'PLAYER' as const })), ...this.save.run.unappraisedLoot.map(item => ({ item, owner: 'PLAYER' as const })), ...(inv.playerOffHand ? [{ item: inv.playerOffHand, owner: 'PLAYER' as const }] : []), ...(inv.playerShieldArsenal ?? []).map(item => ({ item, owner: 'PLAYER' as const })), ...inv.allies.flatMap(a => [{ item: a.equippedWeapon, owner: a.actor.role }, ...a.pendingLoot.map(item => ({ item, owner: a.actor.role }))]), ...(inv.recoveryParcels ?? []).flatMap(p => p.items.map(item => ({ item, owner: 'PLAYER' as const })))]; }
    public prepare() {
        if (this.save.profile.narrative)
            return this.save.profile.narrative;
        const state: NarrativeState = { schemaVersion: '1.0.0', receipts: [], entries: [], weaponLore: {} };
        const add = (f: number, k: Kind, t = '') => state.receipts.push(this.key(f, k, t));
        for (const f of this.save.floors) {
            if (!f) continue;
            if (f.floorNumber < this.save.profile.highestFloorReached || f.floorNumber === this.save.profile.currentActiveFloor)
                add(f.floorNumber, 'ARRIVAL');
            if (f.milestoneFlags & 1)
                add(f.floorNumber, 'OUTPOST');
            if (f.milestoneFlags & 2)
                add(f.floorNumber, 'SEAL');
            if (f.milestoneFlags & 256)
                add(f.floorNumber, 'GAZETTE', 'DOOR');
            const resolved = new Set(f.resolvedNodes), decoded = f.decodedMonolithIds ?? (resolved.size ? SPOTS.slice(1).flatMap(spot => [...DAG.legacyGenerate(f.floorNumber, spot, this.save.profile.masterSeed).flat(), ...DAG.generate(f.floorNumber, spot, this.save.profile.masterSeed, !!this.save.profile.campaignRulesetVersion).flat()].filter(n => n.type === 'NODE_08_MONOLITH' && resolved.has(n.id)).map(n => n.id)) : []);
            for (const id of decoded)
                add(f.floorNumber, 'MONOLITH', id);
            if (f.bossRoomState === 2) {
                add(f.floorNumber, 'BOSS', 'sealed');
                add(f.floorNumber, 'BOSS', 'unsealed');
                add(f.floorNumber, 'PHASE_2');
                add(f.floorNumber, 'AFTERMATH');
                add(f.floorNumber, 'GAZETTE', f.floorNumber === 100 ? 'SURFACE' : 'VICTORY');
            }
        }
        for (const { item } of this.owned())
            if (item.rarity === 'FLOOR_UNIQUE')
                add(item.floor, 'GAZETTE', item.id);
        state.receipts = [...new Set(state.receipts)];
        this.save.profile.narrative = state;
        return state;
    }
    private record(floor: number, kind: Kind, token: string, text: string) {
        if (typeof text !== 'string' || text.length > 16000 || !validateNarrative(floor, text).valid)
            throw new Error('Narrative failed governance');
        const state = this.prepare(), id = this.key(floor, kind, token);
        this.lastText = text;
        if (!state.receipts.includes(id)) {
            state.receipts.push(id);
            state.entries.push({ id, floor, kind, text });
            this.save.journal.push(text);
        }
        return text;
    }
    /** Notifications must never interrupt reward settlement. Invalid authored text stays diagnosable. */
    public observe(run: () => unknown) { try {
        run();
    }
    catch (error) {
        this.lastError = error instanceof Error ? error.message : String(error);
    } }
    public get entries() { return this.save.profile.narrative?.entries ?? []; }
    public get lores() { return this.save.profile.narrative?.weaponLore ?? {}; }
    public arrival() { const f = this.save.profile.currentActiveFloor; return this.record(f, 'ARRIVAL', '', this.provider(f).anchor(f, 'ANC_01_ARRIVAL', this.context())); }
    public outpost() { const f = this.save.profile.currentActiveFloor; return this.record(f, 'OUTPOST', '', this.provider(f).anchor(f, 'ANC_02_OUTPOST_CRISIS', this.context())); }
    public sealed() { const f = this.save.profile.currentActiveFloor; return this.record(f, 'SEAL', '', this.provider(f).anchor(f, 'ANC_03_GIMMICK_SEAL', this.context())); }
    public bossOpening(sealedOverride?:boolean) { const f = this.save.profile.currentActiveFloor, sealed = sealedOverride??!!(this.save.floors[f - 1].milestoneFlags & 2); return this.record(f, 'BOSS', sealed ? 'sealed' : 'unsealed', this.provider(f).bossOpening(this.context(), sealed)); }
    public phase2(sealedOverride?:boolean) { const f = this.save.profile.currentActiveFloor; return this.record(f, 'PHASE_2', '', this.provider(f).bossEncounter(this.context(), sealedOverride??!!(this.save.floors[f - 1].milestoneFlags & 2), true)); }
    public gazette(event: 'DOOR' | 'VICTORY' | 'SURFACE') { const f = this.save.profile.currentActiveFloor, a = this.provider(f).generateGazette(event, this.context()); return this.record(f, 'GAZETTE', event, a.headline + '\n' + a.body); }
    public victory() { const f = this.save.profile.currentActiveFloor; this.record(f, 'AFTERMATH', '', this.provider(f).anchor(f, 'ANC_05_AFTERMATH_LORE', this.context())); return this.gazette(f === 100 ? 'SURFACE' : 'VICTORY'); }
    public monolith(id: string) { const f = this.save.profile.currentActiveFloor, index = parseInt(sha256(id).slice(0, 8), 16), text = this.provider(f).monolith(this.context(), index, this.rng('monolith/' + id), this.save.floors[f - 1].bossRoomState === 2); return this.record(f, 'MONOLITH', id, text); }
    public dialogue(role: 'DPS' | 'TANK' | 'HEAL') { if (!['DPS', 'TANK', 'HEAL'].includes(role))
        throw new Error('Invalid dialogue role'); const f = this.save.profile.currentActiveFloor, text = this.provider(f).allyDialogue(role, this.context(), this.rng(`dialogue/${f}/${role}`), this.save.floors[f - 1].bossRoomState === 2); return this.record(f, 'DIALOGUE', role, text); }
    public unique(item: WeaponItem, owner: 'PLAYER' | 'DPS' | 'TANK' | 'HEAL') {
        if (!['PLAYER', 'DPS', 'TANK', 'HEAL'].includes(owner))
            throw new Error('Invalid narrative owner');
        if (item.rarity !== 'FLOOR_UNIQUE')
            return;
        const ctx = this.context(item.floor), a = this.provider(item.floor).generateGazette('UNIQUE', { ...ctx, unique_weapon: item.name }, owner);
        return this.record(item.floor, 'GAZETTE', item.id, a.headline + '\n' + a.body);
    }
    public weaponLore(id: string) {
        const found = this.owned().find(x => x.item.id === id);
        if (!found || ['__proto__', 'constructor', 'prototype'].includes(id))
            throw new Error('所持している武具を選んでください');
        const state = this.prepare();
        if (Object.hasOwn(state.weaponLore, id))
            return state.weaponLore[id].text;
        const item: Item = found.item, ctx = this.context(item.floor), text = this.provider(item.floor).generateWeaponLore({ ...ctx, player_weapon: item.name, player_weapon_type: item.weaponType === 'SHIELD' ? '盾' : WEAPON_ROTATION_TABLE.find(w => w.code === item.weaponType)!.nameJp }, this.rng('item/' + id), this.save.floors[item.floor - 1].bossRoomState === 2, item.weaponType === 'SHIELD' ? [] : item.affixes);
        if (!validateNarrative(item.floor, text).valid)
            throw new Error('Invalid item narrative');
        state.weaponLore[id] = { floor: item.floor, name: item.name, text };
        return text;
    }
}
