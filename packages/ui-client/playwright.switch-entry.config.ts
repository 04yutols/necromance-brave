import {defineConfig} from '@playwright/test';
import base from './playwright.reactions-growth.config.js';
export default defineConfig({...base,testMatch:['switch-entry.spec.ts'],outputDir:`.cache/switch-entry-${process.env.REACTIONS_BROWSER??'chromium'}`,use:{...base.use,reducedMotion:'no-preference'}});
