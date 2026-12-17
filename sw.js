/* SON ÇIKIŞ — çevrimdışı oynanabilmesi için servis çalışanı.
   - Sayfa: önce ağ (güncellemeler hemen gelsin), ağ yoksa önbellek.
   - Oyun dosyaları (ASSETS): önce önbellekten anında, arka planda ağdan tazelenir.
   - Diğer istekler önbelleğe alınmaz (önbellek sınırsız büyümez).
   Yalnızca başarılı (res.ok) yanıtlar saklanır; yalnızca bu oyunun eski önbellekleri silinir. */
const PREFIX = 'soncikis-';
const CACHE = PREFIX + 'v8';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];
const CORE = './index.html';
const ASSET_PATHS = new Set(ASSETS.map(a => new URL(a, self.registration.scope).pathname));

/** Yalnızca bu oyunun önbelleğinde arar (aynı alan adındaki diğer uygulamaların önbelleklerinde değil). */
function lookup(key) { return caches.open(CACHE).then(c => c.match(key)).catch(() => undefined); }
/** Dosya anahtarı sorgu dizesi olmadan saklanır: aynı dosyanın varyantları tek kayıt olur. */
function assetKey(url) { return url.origin + url.pathname; }

/** Önbelleğe yazar; hata yanıtlarını ve yazma hatalarını yutar (oyunu asla bozmaz). */
function store(key, res) {
  if (!res || !res.ok) return Promise.resolve(false);
  return caches.open(CACHE).then(c => c.put(key, res)).then(() => true).catch(() => false);
}

/** Yeni sürümde indirilemeyen dosyayı önceki sürümün önbelleğinden taşır (çevrimdışı kaybolmasın). */
function carryOver(url) {
  return caches.keys().then(keys => {
    const old = keys.filter(k => k.startsWith(PREFIX) && k !== CACHE);
    // her eski önbellek ayrı denenir: biri okunamazsa arama diğerleriyle sürer
    return old.reduce((p, k) => p.then(found => found || caches.open(k).then(c => c.match(url)).catch(() => undefined)), Promise.resolve(undefined));
  }).then(hit => hit ? store(url, hit) : false).catch(() => false);
}

self.addEventListener('install', e => {
  // Dosyalar tek tek alınır; inemeyen dosya önceki sürümün önbelleğinden taşınır.
  // Oyunun kendisi (index.html) yine de yoksa kurulum başarısız olur ve eski sürüm çalışmaya devam eder.
  e.waitUntil(Promise.all(ASSETS.map(url => fetch(url, { cache: 'reload' })
      .then(res => store(url, res)).catch(() => false)
      .then(ok => ok || carryOver(url))
      .then(ok => [url, ok])))
    .then(results => {
      if (!results.some(([url, ok]) => url === CORE && ok)) {
        // yarım dolmuş yeni önbelleği temizle; eski sürüm olduğu gibi çalışmaya devam eder
        return caches.delete(CACHE).catch(() => {}).then(() => { throw new Error('Oyun dosyası indirilemedi; güncelleme ertelendi.'); });
      }
      return self.skipWaiting();
    }));
});

self.addEventListener('activate', e => {
  // Aynı alan adındaki (ör. kullanıcı.github.io) diğer uygulamaların önbelleklerine dokunma.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.status >= 500) return lookup(CORE).then(hit => hit || res); // sunucu hatasında oyunu önbellekten aç
      e.waitUntil(store(CORE, res.clone()));
      return res;
    }).catch(() => lookup(CORE).then(hit => hit || Response.error())));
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
