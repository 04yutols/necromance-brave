import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {stripTypeScriptTypes} from 'node:module';
import {CardinalVisualGenerator} from '../../../../packages/cardinal-engine/dist/index.js';

const sha=b=>createHash('sha256').update(b).digest('hex');
// Static composition of preserved raster bases and canonical code-native weapons.
export async function createArtworkAssets(root,fixture,assets){
 const manifestPath='docs/design/necromance-reframe/ui-renewal/assets/ur05-v2/generation-record.json';
 const bytes=await readFile(root+'/'+manifestPath),manifest=JSON.parse(bytes),files={[manifestPath]:sha(bytes)},byId={};
 for(const e of manifest.entries){const data=await readFile(root+'/'+e.output);if(sha(data)!==e.outputSha256||data[25]!==6)throw Error('Art source drift: '+e.id);files[e.output]=sha(data);byId[e.id]={...e,data:'data:image/png;base64,'+data.toString('base64')};}
 if(manifest.rulesetVersion!==null||manifest.normalSaveCreated!==false||manifest.entries.length!==5)throw Error('Invalid visual scope');
 const source=await readFile(root+'/packages/ui-client/src/renderer/BlackIronArt.ts','utf8');
 const iron=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(source)).toString('base64'));
 const bindings=[],compositions={};
 for(const [id,e]of Object.entries(byId))assets[id]=e.data;
 for(const [name,item]of [['current',fixture.current],['candidate',fixture.candidate],['drop',fixture.journey.drop]]){
  const recipe=CardinalVisualGenerator.weapon('SWORD_1H',item.depth,7,item.id,item.rarity),weaponId='visual'+name,recipeHash=sha(JSON.stringify(recipe));
  for(const mode of ['hero','form']){const e=byId[mode==='hero'?'hero-normal-base':'hero-form-base'],[w,h]=e.outputDimensions,s=e.weaponSocket,key=mode+'-'+name;
   if(!s||s.localGrip[0]!==60||s.localGrip[1]!==230)throw Error('Invalid sword socket');
   compositions[key]={sourceKey:e.id,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${iron.ironDefs(weaponId,recipe.aura,recipe.cloth)}<image href="__ART_SOURCE__" width="${w}" height="${h}"/><g data-item-id="${item.id}" transform="translate(${s.x} ${s.y}) rotate(${s.rotation}) scale(${s.scale}) translate(-60 -230)">${iron.ironWeapon(recipe,weaponId)}</g></svg>`};assets[key]='composition:'+key;
   bindings.push({assetKey:key,bodyAsset:e.id,role:'PROTAGONIST',sameBody:true,itemId:item.id,depth:item.depth,rarity:item.rarity,plusLevel:item.plusLevel,recipeHash,weaponSocket:s});
  }
 }
 assets.hero=assets['hero-current'];assets.form=assets['form-current'];
 for(const kind of ['shell','wisp']){const e=byId[kind+'-states'],[w,h]=e.outputDimensions;for(const state of ['live','bound']){const [x,y,rw,rh]=e.frames[state];if(x<0||y<0||x+rw>w||y+rh>h)throw Error('Invalid frame region');const key=kind+'-'+state;compositions[key]={sourceKey:e.id,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}" viewBox="${x} ${y} ${rw} ${rh}"><image href="__ART_SOURCE__" width="${w}" height="${h}"/></svg>`};assets[key]='composition:'+key;}assets[kind]=assets[kind+'-bound'];}
 assets['supply-crew']=byId['supply-crew'].data;
 fixture.visualStudy={scope:'STATIC_VISUAL_BINDINGS_NOT_RUNTIME_EQUIPMENT_OR_RECONSTRUCTION',rulesetVersion:null,normalSaveCreated:false,heroBindings:bindings,compositions,undeadStates:['WILD','DEPLOYED','RESERVE','DISPERSED','RESTORED'],unknownSpeciesFallback:'NO_SPECIES_BODY',storyPeopleIncluded:false,productionRigReady:false};
 return {files,manifest};
}
