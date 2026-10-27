import { cp, mkdir, mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { dependencies } from './dependency-notices.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir('dist/release',{recursive:true});const stage=await mkdtemp('dist/release/.preview-');
await cp('packages/ui-client/dist',stage,{recursive:true});
await cp('LICENSE.md',`${stage}/LICENSE.md`);for(const file of ['RELEASE_SCOPE.md','THIRD_PARTY_DEPENDENCIES.md','MOBILE_AND_OFFLINE.md','SYNC_SERVER.md'])await writeFile(`${stage}/${file}`,(await readFile(`docs/${file}`,'utf8')).replaceAll('(../LICENSE.md)','(LICENSE.md)'));
await writeFile(`${stage}/README.txt`,'Necromance Brave: local UI preview\nServe this directory at the URL root using HTTP localhost or HTTPS. Do not open index.html as a file.\nRights are reserved; see LICENSE.md. Third-party terms remain in THIRD_PARTY_LICENSES.txt.\nProduct scope: RELEASE_SCOPE.md. Device limitations: MOBILE_AND_OFFLINE.md.\nDetailed specification links in those documents refer to the source repository.\n');
let notices='Third-party license and notice files from installed locked dependencies.\nBuild tools are included for attribution; their executables are not included in this static UI archive.\n';const included=[],uninstalled=[],withoutFiles=[];
for(const dependency of dependencies){let files;try{files=await readdir(dependency.path);}catch(error){if(error.code!=='ENOENT')throw error;if(!dependency.optional)throw new Error(`Missing required dependency: ${dependency.name}`);uninstalled.push(dependency.name);continue;}
 const legal=files.filter(name=>/^(licen[cs]e|notice|copying)([._-].*)?$/i.test(name)).sort();
 if(!legal.length){if(!dependency.dev&&!dependency.optional)throw new Error(`Missing required license file: ${dependency.name}`);withoutFiles.push(dependency.name);continue;}
 for(const file of legal){const bytes=await readFile(`${dependency.path}/${file}`);notices+=`\n===== ${dependency.name}@${dependency.version} / ${file} =====\n${bytes.toString()}\n`;included.push({name:dependency.name,version:dependency.version,file,sha256:hash(bytes)});}
}
await writeFile(`${stage}/THIRD_PARTY_LICENSES.txt`,notices);
const git=args=>{const r=spawnSync('git',args,{encoding:'utf8'});if(r.status!==0)throw new Error(r.stderr);return r.stdout.trim();};
const evidence={schemaVersion:1,kind:'LOCAL_PREVIEW_NOT_DEPLOYED',node:process.version,commit:git(['rev-parse','HEAD']),dirty:!!git(['status','--porcelain']),lockSha256:hash(await readFile('package-lock.json')),masterDataDigest:JSON.parse(await readFile('packages/cardinal-engine/src/generated/masters/provenance.json')).masterDataDigest,rights:'UNLICENSED',licenseFiles:included,uninstalledOptionalDependencies:uninstalled,installedBuildOrOptionalPackagesWithoutNoticeFiles:withoutFiles};
await writeFile(`${stage}/BUILD.json`,JSON.stringify(evidence,null,2)+'\n');
const output=resolve('dist/release/necromance-brave-ui-preview.tar.gz'),tar=spawnSync('tar',['-czf',output,'-C',stage,'.'],{encoding:'utf8'});if(tar.status!==0)throw new Error(tar.stderr);
await rm(stage,{recursive:true,force:true});
console.log(JSON.stringify({output,sha256:hash(await readFile(output)),rights:evidence.rights,licenseFiles:included.length,dirty:evidence.dirty}));
