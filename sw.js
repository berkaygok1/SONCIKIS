/* SON ÇIKIŞ — çevrimdışı oynanabilmesi için servis çalışanı.
   Sayfa: önce ağ (güncellemeler hemen gelsin), ağ yoksa önbellek. Diğer dosyalar: önce önbellek.
   Yalnızca başarılı (res.ok) yanıtlar önbelleğe yazılır; yalnızca bu oyunun önbellekleri temizlenir. */
const PREFIX = 'soncikis-';
const CACHE = PREFIX + 'v4';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'];

/** Önbelleğe yazar; hata yanıtlarını ve yazma hatalarını yutar (oyunu asla bozmaz). */
function store(key, res) {
  if (!res || !res.ok) return Promise.resolve();
  return caches.open(CACHE).then(c => c.put(key, res)).catch(() => {});
}

self.addEventListener('install', e => {
  // Dosyalar tek tek önbelleğe alınır: biri eksik olsa bile kurulum ve güncelleme sürer.
  e.waitUntil(Promise.allSettled(ASSETS.map(url => fetch(url, { cache: 'reload' }).then(res => store(url, res))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // Aynı alan adındaki (ör. kullanıcı.github.io) diğer uygulamaların önbelleklerine dokunma.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      e.waitUntil(store('./index.html', res.clone()));
      return res;
    }).catch(() => caches.match('./index.html').then(hit => hit || Response.error())));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    e.waitUntil(store(req, res.clone()));
    return res;
  })));
});
