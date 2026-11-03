import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
const browser=process.env.REAL_PROGRESS_BROWSER??'chromium';
if(!['chromium','webkit'].includes(browser))throw new Error('REAL_PROGRESS_BROWSER must be chromium or webkit');
const webkit=browser==='webkit',port=webkit?4174:4173,url=`http://127.0.0.1:${port}`;
export default defineConfig({...base,testMatch:['journey-quality.spec.ts','save-quality.spec.ts'],outputDir:`.cache/real-progress-${browser}`,use:{...base.use,browserName:webkit?'webkit':'chromium',channel:webkit?undefined:base.use?.channel,baseURL:url},webServer:{command:`npm run preview -- --port ${port}`,url,reuseExistingServer:false}});
