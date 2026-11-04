import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
const browser=process.env.OBSERVATION_BROWSER??'chromium';
if(!['chromium','webkit'].includes(browser))throw new Error('OBSERVATION_BROWSER must be chromium or webkit');
const webkit=browser==='webkit',port=webkit?4182:4181,url=`http://127.0.0.1:${port}`;
export default defineConfig({...base,testMatch:process.env.BOSS_OBSERVATION_REGRESSION?['boss-presentation.spec.ts']:['boss-observation.spec.ts'],outputDir:`.cache/boss-observation-${browser}`,use:{...base.use,browserName:webkit?'webkit':'chromium',channel:webkit?undefined:base.use?.channel,baseURL:process.env.BOSS_OBSERVATION_BASE_URL??url,reducedMotion:'no-preference',serviceWorkers:process.env.BOSS_OBSERVATION_REGRESSION?'allow':'block'},webServer:process.env.BOSS_OBSERVATION_BASE_URL?undefined:{command:`npm run preview -- --port ${port}`,url,reuseExistingServer:false}});
