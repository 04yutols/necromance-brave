import {defineConfig} from '@playwright/test';
import base from './playwright.boss-observation.config.js';
export default defineConfig({...base,testMatch:['boss-rehearsal.spec.ts'],outputDir:`.cache/boss-rehearsal-${process.env.OBSERVATION_BROWSER??'chromium'}`});
