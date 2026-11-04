import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
const webkit=process.env.REACTIONS_BROWSER==='webkit',port=webkit?4184:4183,url=`http://127.0.0.1:${port}`;
export default defineConfig({...base,testMatch:['reactions-growth.spec.ts'],outputDir:`.cache/reactions-growth-${webkit?'webkit':'chromium'}`,use:{...base.use,browserName:webkit?'webkit':'chromium',channel:webkit?undefined:base.use?.channel,baseURL:process.env.REACTIONS_BASE_URL??url,reducedMotion:'reduce',serviceWorkers:'block'},webServer:process.env.REACTIONS_BASE_URL?undefined:{command:`npm run preview -- --port ${port}`,url,reuseExistingServer:false}});
