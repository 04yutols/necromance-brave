import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
const browser=process.env.COMMAND_PROFILE_BROWSER??'chromium';
if(!['chromium','webkit'].includes(browser))throw new Error('COMMAND_PROFILE_BROWSER must be chromium or webkit');
const webkit=browser==='webkit',port=webkit?4180:4179,url=`http://127.0.0.1:${port}`;
export default defineConfig({...base,testMatch:['command-profile.spec.ts'],outputDir:`.cache/command-profile-${browser}`,use:{...base.use,browserName:webkit?'webkit':'chromium',channel:webkit?undefined:base.use?.channel,baseURL:url,reducedMotion:'no-preference',serviceWorkers:'block'},webServer:{command:`npm run preview -- --port ${port}`,url,reuseExistingServer:false}});
