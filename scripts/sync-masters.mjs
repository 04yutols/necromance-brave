import { readdir, copyFile } from 'node:fs/promises';
for (const name of await readdir(new URL('../docs/specs/', import.meta.url))) if (name.endsWith('.json')) await copyFile(new URL(`../docs/specs/${name}`, import.meta.url), new URL(`../packages/cardinal-engine/src/data/${name}`, import.meta.url));
