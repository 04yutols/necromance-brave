import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
const output=process.argv[2];if(!output)throw Error('Provide an output HTML path');
const root=resolve('docs/design/battle-ui-directions');
const [template,image,data]=await Promise.all([readFile(resolve(root,'ui-directions.fragment.html'),'utf8'),readFile(resolve(root,'idle-stage.png')),readFile(resolve(root,'SCENE.json'),'utf8')]);
const html=template.replace('SCENE_IMAGE',`url(data:image/png;base64,${image.toString('base64')})`).replace('SCENE_JSON',data);
if(Buffer.byteLength(html)>1000000)throw Error('Inline prototype exceeds one megabyte');
await mkdir(dirname(resolve(output)),{recursive:true});await writeFile(output,html);console.log(resolve(output));
