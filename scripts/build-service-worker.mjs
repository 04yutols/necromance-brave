import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = new URL('../packages/ui-client/dist/', import.meta.url);
const pages = await readdir(base);
const displayStudy = ['necromance-display.html', 'necromance-tactics.html'].filter(page => pages.includes(page)).map(page => '/' + page);
const entries = ['/','/index.html','/necromance-opening.html','/pixel-lab.html','/skill-lab.html','/combat-lab.html','/battle-flow-lab.html','/battle-device-lab.html','/progression-device.html', ...displayStudy, '/pixel-pilot/catalog.json', ... (await readdir(new URL('assets/', base))).map(f => `/assets/${f}`), ...(await readdir(new URL('floors/',base))).filter(f=>f.endsWith('.json')).sort().map(f=>`/floors/${f}`)];
const optional = ['/pixel-studio/catalog.json','/pixel-studio/sword/rig.json','/pixel-studio/sword/combat-rig.json','/pixel-studio/sword/polish-rig.json'];
const hash = createHash('sha256').update(JSON.stringify(entries)).update(await readFile(new URL('index.html', base))).update(await Promise.all([...entries.filter(p=>p.startsWith('/floors/') || p.startsWith('/pixel-') || p === '/skill-lab.html' || p === '/combat-lab.html' || p === '/battle-flow-lab.html' || p === '/battle-device-lab.html' || p === '/progression-device.html'), '/necromance-opening.html', ...displayStudy, ...optional].map(async p=>createHash('sha256').update(await readFile(new URL('.'+p,base))).digest('hex'))).then(parts=>parts.join(''))).digest('hex').slice(0, 12);
const source = `const CACHE = 'necromance-${hash}';
const ASSETS = ${JSON.stringify(entries)};
const OPTIONAL = ${JSON.stringify(optional)};
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(async cache => {
  await cache.addAll(ASSETS);
  await Promise.allSettled(OPTIONAL.map(url => cache.add(url)));
})));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('necromance-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(event.request, { ignoreVary: true, ignoreSearch: event.request.mode === 'navigate' });
    if (cached) return cached;
    let response;
    try { response = await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate' && new URL(event.request.url).pathname === '/') {
        const fallback = await cache.match('/index.html');
        if (fallback) return fallback;
      }
      throw error;
    }
    if (response.ok && OPTIONAL.includes(new URL(event.request.url).pathname)) await cache.put(event.request, response.clone());
    return response;
  }));
});
`;
await writeFile(new URL('sw.js', base), source);
