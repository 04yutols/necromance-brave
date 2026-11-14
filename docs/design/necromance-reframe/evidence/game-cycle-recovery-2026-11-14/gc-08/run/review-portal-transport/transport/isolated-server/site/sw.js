const CACHE = 'necromance-efb256c1db99';
const ASSETS = ["/","/index.html","/necromance-opening.html","/pixel-lab.html","/skill-lab.html","/combat-lab.html","/battle-flow-lab.html","/battle-device-lab.html","/progression-device.html","/necromance-display.html","/necromance-tactics.html","/pixel-pilot/catalog.json","/assets/BattleStage-BJVuRReP.js","/assets/CombatMaterials-B0HoOCuF.js","/assets/DisplayStudy-O0JHxuIa.js","/assets/PreparationPortrait-CxpSjmBZ.js","/assets/ProceduralWeaponAndPaperDollRenderer-fen_FnZU.js","/assets/UIPrimitives-cb9ig8a_.js","/assets/battle-CemI2ZN9.css","/assets/battle-DrQmBTD0.js","/assets/battleDeviceLab-B5vgJDJZ.js","/assets/battleDeviceLab-BzkR8ojX.css","/assets/battleFlowLab--35yeapV.css","/assets/battleFlowLab-DRP0BTE7.js","/assets/combatLab-CbeMw73m.css","/assets/combatLab-KDK_36Sj.js","/assets/cycle-presentation-CtcscyT_.js","/assets/cycle-presentation-D7BbxSwn.css","/assets/display-D4CX6ZRI.css","/assets/dist-Bshg8IO3.js","/assets/loadoutQualityLab-DC5nS7cf.js","/assets/main-C5X5uNat.js","/assets/main-npLkc6RI.css","/assets/modulepreload-polyfill-P2Xu9kJm.js","/assets/necromanceDisplay-B-dPbeyu.js","/assets/necromanceOpening-ChH4B2G_.css","/assets/necromanceOpening-bVyaK2cP.js","/assets/necromanceTactics-D1Ux-wKU.js","/assets/normal-390x844-CevHO4Zd.png","/assets/pixelLab-Dbc5c8E-.js","/assets/skill-lab-D7G8VdQL.css","/assets/skillLab-VZXENT2k.js","/assets/ui-theme-Ct8Gf3Ga.js","/assets/ui-theme-vRVPFaHX.css","/floors/floor_001_manifest.json","/floors/floor_002_manifest.json","/floors/floor_003_manifest.json","/floors/floor_004_manifest.json","/floors/floor_005_manifest.json","/floors/floor_006_manifest.json","/floors/floor_007_manifest.json","/floors/floor_008_manifest.json","/floors/floor_009_manifest.json","/floors/floor_010_manifest.json"];
const OPTIONAL = ["/pixel-studio/catalog.json","/pixel-studio/sword/rig.json","/pixel-studio/sword/combat-rig.json","/pixel-studio/sword/polish-rig.json"];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))));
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
