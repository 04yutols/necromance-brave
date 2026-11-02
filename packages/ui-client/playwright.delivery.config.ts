import {defineConfig} from '@playwright/test';
const root=process.env.DEVICE_SITE_ROOT;if(!root)throw new Error('DEVICE_SITE_ROOT must select the prepared static Site');
export default defineConfig({testDir:'./tests',testMatch:['device-delivery.spec.ts','device-cache-upgrade.spec.ts'],workers:1,outputDir:'.cache/device-delivery',expect:{timeout:20000},use:{browserName:'webkit',baseURL:'http://127.0.0.1:4191',viewport:{width:390,height:844}},webServer:{command:'node ../../scripts/serve-device-site.mjs',url:'http://127.0.0.1:4191',reuseExistingServer:false},reporter:'list'});
