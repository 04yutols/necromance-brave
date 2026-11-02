import {defineConfig} from '@playwright/test';
import base from './playwright.config.js';
export default defineConfig({...base,testMatch:'battle-device*.spec.ts',outputDir:'.cache/playwright-webkit',use:{...base.use,baseURL:'http://127.0.0.1:4174',browserName:'webkit',channel:undefined},webServer:{command:'npm run preview -- --port 4174',url:'http://127.0.0.1:4174',reuseExistingServer:false},reporter:'list'});
