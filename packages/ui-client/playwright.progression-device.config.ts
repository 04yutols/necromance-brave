import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
const browser=process.env.REAL_PROGRESS_BROWSER??'chromium';
if(!['chromium','webkit'].includes(browser))throw new Error('REAL_PROGRESS_BROWSER must be chromium or webkit');
const webkit=browser==='webkit',port=webkit?4178:4177,url=`http://127.0.0.1:${port}`;
export default defineConfig({...base,testMatch:['progression-device.spec.ts'],outputDir:`.cache/progression-device-${browser}${process.env.PROGRESSION_BASE_URL?'-packaged':''}`,use:{...base.use,browserName:webkit?'webkit':'chromium',channel:webkit?undefined:base.use?.channel,baseURL:process.env.PROGRESSION_BASE_URL??url,reducedMotion:'reduce'},webServer:process.env.PROGRESSION_BASE_URL?undefined:{command:`npm run preview -- --port ${port}`,url,reuseExistingServer:false}});
