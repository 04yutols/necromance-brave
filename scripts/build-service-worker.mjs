import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const base = new URL('../packages/ui-client/dist/', import.meta.url);
const entries = ['/','/index.html', ... (await readdir(new URL('assets/', base))).map(f => `/assets/${f}`)];
const hash = createHash('sha256').update(await readFile(new URL('index.html', base))).digest('hex').slice(0, 12);
const source = `const CACHE = 'necromance-${hash}';
const ASSETS = ${JSON.stringify(entries)};
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('necromance-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(event.request, { ignoreVary: true })) || (event.request.mode === 'navigate' && await cache.match('/index.html')) || fetch(event.request)));
});
`;
await writeFile(new URL('sw.js', base), source);
