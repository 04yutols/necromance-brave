import {defineConfig} from '@playwright/test';
const root=process.env.DEVICE_SITE_ROOT;if(!root)throw new Error('DEVICE_SITE_ROOT must select the prepared static Site');
const quote=(s:string)=>"'"+s.replaceAll("'","'\\''")+"'";
export default defineConfig({testDir:'./tests',testMatch:'device-delivery.spec.ts',workers:1,outputDir:'.cache/device-delivery',expect:{timeout:20000},use:{browserName:'webkit',baseURL:'http://127.0.0.1:4191',viewport:{width:390,height:844}},webServer:{command:`python3 -m http.server 4191 --bind 127.0.0.1 --directory ${quote(root+'/dist')}`,url:'http://127.0.0.1:4191',reuseExistingServer:true},reporter:'list'});
