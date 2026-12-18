/* SON ÇIKIŞ — çevrimdışı oynanabilmesi için servis çalışanı.
   - Sayfa: önce ağ (güncellemeler hemen gelsin), ağ yoksa ya da sunucu 5xx dönerse önbellek.
   - Oyun dosyaları (ASSETS): önce önbellekten anında, arka planda ağdan tazelenir.
   - Diğer istekler önbelleğe alınmaz (önbellek sınırsız büyümez).
   - Yalnızca başarılı (res.ok) yanıtlar saklanır.
   - Önbellek adları bu kurulumun yoluna (scope) özeldir: aynı alan adındaki başka uygulamalara
     ya da oyunun başka bir yoldaki kopyasına dokunulmaz.
   - Kurulum önce ayrı bir hazırlık önbelleğine yazar; yalnızca başarılı olursa asıl önbelleğe aktarır,
     böylece başarısız bir güncelleme çalışan sürümün dosyalarını asla silmez. */
const VERSION = 'v20';
const SCOPE = new URL(self.registration.scope).pathname;          // ör. /SONCIKIS/
const PREFIX = 'soncikis:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
const STAGE = CACHE + ':kurulum';
const ART = PREFIX + 'gorseller';   // art/ görselleri: sürümden bağımsız, ilk kullanımda saklanır
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/emblem.webp'];
const CORE = './index.html';
const abs = a => new URL(a, self.registration.scope);
const ASSET_PATHS = new Set(ASSETS.map(a => abs(a).pathname));
const PAGE_PATHS = new Set([abs('./').pathname, abs(CORE).pathname]);  // yalnızca bunlar "oyun sayfası"

/** Yalnızca bu kurulumun önbelleğinde arar. */
function lookup(key) { return caches.open(CACHE).then(c => c.match(key)).catch(() => undefined); }
/** Dosya anahtarı sorgu dizesi olmadan saklanır: aynı dosyanın varyantları tek kayıt olur. */
function assetKey(url) { return url.origin + url.pathname; }

/** Önbelleğe yazar; hata yanıtlarını ve yazma hatalarını yutar (oyunu asla bozmaz). */
function store(key, res, name = CACHE) {
  if (!res || !res.ok) return Promise.resolve(false);
  return caches.open(name).then(c => c.put(key, res)).then(() => true).catch(() => false);
}

/** İndirilemeyen dosyayı bu kurulumun mevcut ya da eski önbelleklerinden bulur (biri okunamazsa diğerleri denenir). */
function carryOver(url) {
  return caches.keys().then(keys => {
    const own = keys.filter(k => k.startsWith(PREFIX) && k !== STAGE).sort((a, b) => (a === CACHE ? -1 : b === CACHE ? 1 : 0));
    return own.reduce((p, k) => p.then(found => found || caches.open(k).then(c => c.match(url)).catch(() => undefined)), Promise.resolve(undefined));
  }).then(hit => hit ? store(url, hit, STAGE) : false).catch(() => false);
}

/** Hazırlık önbelleğini asıl önbelleğe aktarır ve siler. Bir kopya başarısız olursa önceden
    yazılanlar eski hâline döndürülür: asıl önbellek yeni ve eski dosyaların karışımı olarak kalmaz. */
function promote() {
  return Promise.all([caches.open(STAGE), caches.open(CACHE)]).then(([s, c]) => s.keys().then(reqs =>
    Promise.all(reqs.map(r => c.match(r).then(old => ({ r, old })))).then(prev =>
      // Tüm yazmalar bitene kadar beklenir; geri alma ancak ondan sonra başlar (geç kalan bir yazma geri alınanı ezmesin).
      Promise.allSettled(reqs.map(r => s.match(r).then(res => { if (!res) throw new Error('Hazırlık önbelleği eksik'); return c.put(r, res); })))
        .then(results => {
          const bad = results.find(x => x.status === 'rejected'); if (!bad) return;
          return Promise.all(prev.map(({ r, old }) => (old ? c.put(r, old) : c.delete(r)).catch(() => {}))).then(() => { throw bad.reason; });
        }))))
    .then(() => caches.delete(STAGE));
}

self.addEventListener('install', e => {
  e.waitUntil(caches.delete(STAGE).catch(() => {})
    .then(() => Promise.all(ASSETS.map(url => fetch(url, { cache: 'reload' })
      .then(res => store(url, res, STAGE)).catch(() => false)
      .then(ok => ok || (url === CORE ? false : carryOver(url)))   // oyun sayfası taze inmek zorunda
      .then(ok => [url, ok]))))
    .then(results => {
      if (!results.some(([url, ok]) => url === CORE && ok)) {
        // yalnızca hazırlık önbelleği silinir; çalışan sürümün önbelleği olduğu gibi kalır
        return caches.delete(STAGE).catch(() => {}).then(() => { throw new Error('Oyun dosyası indirilemedi; güncelleme ertelendi.'); });
      }
      return promote().then(() => self.skipWaiting(),
        err => caches.delete(STAGE).catch(() => {}).then(() => { throw err; }));
    }));
});

self.addEventListener('activate', e => {
  // Yalnızca bu kurulumun (aynı scope) eski sürümleri silinir.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE && k !== STAGE && k !== ART).map(k => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const isPage = PAGE_PATHS.has(url.pathname);
    e.respondWith(fetch(req).then(res => {
      if (isPage && res.status >= 500) return lookup(CORE).then(hit => hit || res); // sunucu hatasında oyunu önbellekten aç
      if (isPage) e.waitUntil(store(CORE, res.clone()));                          // yalnızca oyun sayfası saklanır
      return res;
    }).catch(() => isPage ? lookup(CORE).then(hit => hit || Response.error()) : Response.error()));
    return;
  }
  // görseller: önce önbellek, yoksa ağdan indirip sakla (dosya adı değişmedikçe içerik değişmez)
  if (url.pathname.startsWith(abs('./art/').pathname) && /\.(webp|png)$/.test(url.pathname)) {
    const key = assetKey(url);
    e.respondWith(caches.open(ART).then(c => c.match(key)).catch(() => undefined).then(hit => hit || fetch(req).then(res => {
      if (res.ok) e.waitUntil(store(key, res.clone(), ART)); return res;
    })));
    return;
  }
  if (!ASSET_PATHS.has(url.pathname)) return; // bilinmeyen dosyalar doğrudan ağdan
  // stale-while-revalidate: önbellek anında yanıt verir, ağ kopyası sonraki açılış için saklanır
  const key = assetKey(url);
  const network = fetch(req).then(res => { e.waitUntil(store(key, res.clone())); return res; });
  e.respondWith(lookup(key).then(hit => {
    if (hit) { e.waitUntil(network.catch(() => {})); return hit; }
    return network;
  }));
});
