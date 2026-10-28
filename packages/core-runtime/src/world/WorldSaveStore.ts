import type{SaveAdapter} from '../store/LocalSaveStorage.js';
import {LocalSaveError} from '../store/LocalSaveStorage.js';
import {decodeWorldSave} from './WorldSaveCodec.js';
import type{WorldSaveV3} from './WorldTypes.js';

/** Uses the same CAS, atomic write and three-generation backup implementation as legacy saves. */
export class WorldSaveStore {
  constructor(public readonly adapter:SaveAdapter<WorldSaveV3>){}
  public async load(){
    const inspected=await this.adapter.inspect?.();
    if(inspected?.issue)throw inspected.issue;
    if(inspected?.inconsistent)throw new LocalSaveError('CORRUPT','世界の保存と管理情報が一致しません。原本を退避して復元してください');
    const raw=inspected?inspected.data:await this.adapter.read();
    return raw===undefined?undefined:decodeWorldSave(raw).save;
  }
  public async persist(save:WorldSaveV3){await this.adapter.write(save);}
  public async backups(){return(await this.adapter.inspect?.(true))?.backups??[];}
  public async restoreBackup(id:number){const backup=(await this.backups()).find(b=>b.id===id);if(!backup)throw new Error('World backup unavailable');return this.replace(JSON.parse(backup.json),'WORLD_BACKUP_RESTORE');}
  public async replace(input:unknown,reason='WORLD_IMPORT'){
    const save=decodeWorldSave(input).save;if(!this.adapter.replaceWithArchive)throw new Error('World archive unavailable');
    await this.adapter.replaceWithArchive(save,reason);return save;
  }
}
