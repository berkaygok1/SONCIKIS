# SON ÇIKIŞ

45 saniyelik, yatay oynanan, izometrik 2.5D refleks ve risk-ödül (extraction) odaklı mobil web oyunu.
Kristal topla, rakiplere dash at, son 15 saniyede açılan daralan portala yetiş — dışarıda kalanın ganimeti yanar.
Harici kütüphane ya da ses dosyası yoktur: çizim Canvas 2D (zemin, kart ve ikon görselleri `art/` klasöründe), tüm ses efektleri ve müzik Web Audio API ile kodla üretilir.

## Bölümler
| # | Arena | Tehlike | Ganimet | Kilit |
|---|-------|---------|---------|-------|
| 1 | Neon Kasa | Dönen lazer bariyeri | ×1 | Açık |
| 2 | Dökümhane | Sırayla patlayan lav ızgaraları + yürüyen bantlar | ×1.25 | Neon Kasa'dan $150+ ile kaç |
| 3 | Buz Deposu | Kaygan buz zemin + iki çapraz lazer | ×1.5 | Dökümhane'den $180+ ile kaç |
| 4 | Kara Çekirdek | Çeken kara delikler + hızlı lazer, dar portal | ×1.8 | Buz Deposu'ndan $220+ ile kaç |
| 5 | Langırt Salonu | Değeni fırlatan tamponlar + iki çift ışınlanma pedi | ×2 | Kara Çekirdek'ten $250+ ile kaç |
| 6 | Pres Fabrikası | İleri geri kayan pres blokları + inen hidrolik damgalar | ×2.2 | Langırt Salonu'ndan $280+ ile kaç |
| 7 | Kum Fırtınası | Yavaşlatan bataklık kumu + arenada gezen iki kum hortumu | ×2.4 | Pres Fabrikası'ndan $300+ ile kaç |
| 8 | Elektrik Santrali | Sırayla elektriklenen dört şerit | ×2.6 | Kum Fırtınası'ndan $320+ ile kaç |

## Oynanış derinliği
- **Seri (kombo):** Kristalleri 2,2 sn içinde art arda topla; her ek kristal %10 daha değerli (×6'da +%50). Vurulunca seri sıfırlanır. Sol üstte SERİ göstergesi.
- **İntikam:** Seni vuran oyuncunun üstünde 8 sn boyunca **İNTİKAM** etiketi çıkar. O süre içinde onu vurursan normalden %15 fazla ganimet saçar. İntikama karşı intikam yoktur (zincir oluşmaz).
- **Hedef (lider):** $150+ taşıyan en zengin oyuncunun başında nişangâh belirir. Hedefi vurmak %10 fazla saçtırır; hedef sen olunca herkes peşine düşer.
- **Çifte vuruş** (tek dash'ta iki kurban) ve **son saniye kaçışı** (son 2,5 sn) duyurulur.
- **Olay akışı:** Sağ üstte kim kimi vurdu, kim kaçtı; önemli anlar büyük duyuru yazısıyla ve kısa müzikal vurgularla gelir.
- Botlar yeni kuralları bilir: avcı hedefi kovalar, vurulan botlar fırsat bulursa intikam peşine düşer.
- Sonuç ekranında turun öne çıkanları (en uzun seri, intikam, hedef, BAM, son saniye, tertemiz kaçış). Yeni görevler ve 4 yeni başarım.

## Müzik
Kodla çalınan dinamik müzik: menüde sakin synthwave; maçta davul + bas, portal açılınca arpej ve clap katmanı, son 10 saniyede tempo 124 → 138 BPM ve gerilim akorları. Tur sonunda kazanınca/kaybedince kısa kapanış.

## Ayarlar, duraklatma, eğitim
- **Ayarlar** (menüde dişli simgesi): müzik ve efekt seviyesi, titreşim, ekran sarsıntısı, grafik kalitesi (otomatik/yüksek/düşük), bot zorluğu (kolay/normal/zor), joystick tarafı (sol el modu), eğitimi tekrar oynama. Günün meydan okuması herkes için NORMAL zorluktadır.
- **Duraklatma:** Oyun içinde sağ üstteki ⏸ ya da Esc/P. Tek başına oyunda zaman durur; uygulama arka plana alınınca otomatik duraklar. Online'da menü açılır ama maç sürer. Meydan okumadan çıkmak deneme hakkını yakar.
- **Eğitim:** İlk kez OYNA'ya basan oyuncu 4 adımlık etkileşimli eğitimle başlar (koş → kristal ve seri → kuklaya dash → portal). Atlanabilir; bitirene $100. Daha önce oynamış oyunculara gösterilmez.

## Açılış ve logo
Oyun açılırken amblem (`icons/emblem.webp`) dönerek büyür, arkasında ışık halkaları patlar ve üzerinden parıltı geçer. Amblem menüde de yer alır. Ardından logo gelir; **dokununca** (ses de açılır) menüye geçilir. Uygulama ikonları aynı amblemden üretilir.

## Oyun modları
Menüdeki **MOD** düğmesinden seçilir; online odada odayı kuranın modu oynanır.

| Mod | Süre | Kural |
|-----|------|-------|
| Klasik | 45 sn | Topla, çarp, son 15 sn'de açılan portaldan kaç; dışarıda kalanın parası yanar. |
| Kaos | 45 sn | Klasik + güç kutuları: **Kalkan** (bir darbeyi emer), **Mıknatıs** (ganimeti çeker), **Turbo** (hız ×1.35, DASH iki kat hızlı dolar), **Şok** (çevredekileri savurur, %20 saçtırır). |
| Blitz | 30 sn | Kristaller iki kat hızlı doğar, DASH 1 sn'de dolar, portal son 10 sn. Güç kutuları açık. |
| Altın Taç | 60 sn | Portal ve yanma yok. Tacı taşıyan her saniye $12 × çarpan kazanır; taşıyana çarpan tacı düşürür. Süre sonunda herkes elindekini kasaya koyar, taçlıya bonus. |
| Düello 1v1 | 45 sn | Sen ve tek rakip (tek başına: en sert botlardan biri; online: odaya ilk katılan). Portaldan daha çok ganimet kaçıran kazanır, kazanana +%50. Güç kutuları açık. |
| Takım 3v3 | 45 sn | MAVİ ve KIRMIZI takım; takım arkadaşına çarpılmaz. Portaldan kaçırılan toplam ganimeti yüksek olan takım kazanır, kazanan takımdaki kaçanlara +%50. |

## İlerleme: her gün dönmek için sebepler
Hepsi cihazda saklanır (sunucu gerekmez).
- **Günlük giriş serisi:** 7 günlük ödül takvimi ($50 → $300); 7. gün **Seri Ustası** kostümü. Bir gün kaçırılırsa seri baştan başlar.
- **Günlük görevler:** Her gün 3 yeni görev (tarihten türetildiği için o gün herkesin görevleri aynı). Üçü de alınınca bonus sandık. Ayrıca bir **haftalık görev**.
- **Sezon Yolu:** Her tur XP kazandırır (katılım, kaçış, ganimet, BAM, galibiyet). 30 seviye; ödüller para, 6 özel kostüm (Siber Kurt, Lav Avcısı, Buz Hayaleti, Taç Prensi, Langırt Yıldızı, Son Çıkış Efsanesi) ve 6 özel iz. Bu öğeler mağazada satılmaz, kazanılır.
- **Başarımlar:** 23 rozet (ilk kaçış, 150 BAM, tek turda $1.500, tüm bölümler, 7 gün seri, 30. seviye…), her biri para ödüllü.
- Menüde seviye rozeti ve günlük görev paneli; alınmayı bekleyen ödül varsa **ÖDÜL** düğmesinde kırmızı nokta. Sonuç ekranında kazanılan XP, seviye atlama ve tamamlanan görevler görünür.

## Günün Meydan Okuması
Menüdeki **⚔ GÜNÜN MEYDAN OKUMASI** çubuğundan girilir. Her gün tarihten türetilen aynı arena, mod ve başlangıç (kristal yerleşimi, lazerler, portal yeri) herkese gelir; kilitli bir bölüm de çıkabilir.
- **Tek deneme** puanlanır; sonrası antrenman turudur.
- **Yıldızlar:** o günün turu cihazda botlarla, tohumlu rastgelelikle bir kez simüle edilir (her cihazda aynı hedef). Kaçış ⭐, hedefin yarısı ⭐⭐, hedef ⭐⭐⭐.
- **Paylaşım:** turun her 5 sn'si bir kare (🟨 topladım, 🟧 BAM yaptım, 🟥 vuruldum, 🟦 kaçtım). Telefonda paylaş menüsü, masaüstünde panoya kopyalama.
- Ödül: $100 + yıldız başına $60, XP; meydan okuma serisi ve son 7 gün geçmişi; 2 yeni başarım.

## Online odalar
Menüden **ONLİNE** → **ODA KUR** ile 4 harfli bir kod al ve arkadaşlarına gönder; onlar aynı ekrandan kodu girip **KATIL**'a basar. En fazla 6 oyuncu; boş yerleri botlar doldurur.

- Oyunu odayı kuran oyuncunun cihazı yönetir (oda sahibi otoriter). Katılımcılar girdilerini gönderir, saniyede 20 anlık görüntü alıp ara değerleyerek çizer.
- Oyun trafiği oyuncular arasında doğrudan (WebRTC) akar. Sunucu yalnızca tanıştırma (sinyalleşme) yapar: `api/room.js`, Vercel Runtime Cache'te oda kodunu ve bağlantı tekliflerini birkaç dakika saklar. Ek veritabanı gerekmez.
- Katılan oyuncu her aşamayı görür (istek gönderildi → oda sahibi kabul etti → bağlanıyor). Oda sahibi oyunu arka plana alırsa (ör. kodu WhatsApp'tan paylaşırken) katılım bekler; oyun bunu iki tarafa da yazar. Oda sahibi oyuna dönünce bağlantı kendiliğinden kurulur.
- Mobil veri (operatör) ağları doğrudan bağlantıyı sık engeller. Bunun için bir **TURN** (aktarma) sunucusu tanımlanabilir: Vercel projesinin *Settings → Environment Variables* bölümüne
  - Cloudflare Realtime TURN için `CF_TURN_KEY_ID` ve `CF_TURN_API_TOKEN` (Cloudflare panelinde *Realtime → TURN Server* altında ücretsiz anahtar oluşturulur), **ya da**
  - herhangi bir TURN sunucusu için `TURN_URLS` (virgülle ayrılmış `turn:`/`turns:` adresleri), `TURN_USERNAME`, `TURN_CREDENTIAL`

  eklenip yeniden yayınlanır. `api/room.js` geçici kimlik bilgilerini oyunculara dağıtır; tanımlı değilse yalnızca STUN ile denenir.
- GitHub Pages'ten açılan kopya da online oynayabilir: sinyal isteklerini `https://soncikis.vercel.app/api/room` adresine gönderir (CORS açık).

## Grafik
- **Yapay zekâyla üretilmiş görseller (`art/`)**: logo yazısı, uygulama amblemi, 8 arena zemini ve bölüm kartı, 6 mod ikonu, 4 güç ikonu, 5 bot avatarı ve kazanma/kaybetme arka planları ChatGPT'nin (Codex) görsel üretimiyle çizildi ve webp'ye çevrildi. Oyun bunları arka planda yükler; bir görsel yüklenmezse kodla çizilen eski hâline döner. Service worker görselleri ayrı bir önbellekte tutar, ikinci açılışta internet gerekmez.
- Işık haritası: sahne karanlık, neon şeritler, kristaller, portal, lazerler, lav ve oyuncular gerçek ışık kaynağı gibi aydınlatır
- Parlak zeminlerde (özellikle Buz Deposu) yansımalar, yerel oyuncuyu izleyen ve vuruşlarda tepki veren kamera
- Hacimli gölgelendirilmiş karakterler, diz/dirsek hareketli koşu döngüsü, nefes alma, dash'te uzama, vuruşta parlama
- Kristal kırıntıları, duman, ışık parlamaları
- Otomatik kalite: cihaz yetişemezse önce yansımalar, sonra ışıklandırma kapanır

## Oynama
- **Mobil:** Telefonu yatay tut (dikey tutulursa sahne kendini 90° döndürür). Sol yarıda dinamik joystick, sağ altta DASH butonu veya sağ yarıda hızlı kaydırma.
- **Masaüstü:** WASD / Yön tuşları, Space / Shift = Dash, Enter = Oyna, M = Ses aç/kapa.
- **Yükleme (PWA):** GitHub Pages adresinde menüdeki **⬇ YÜKLE** butonu (Android/Chrome) ya da Safari'de *Paylaş → Ana Ekrana Ekle* (iPhone). Yüklenince tam ekran, yatay ve çevrimdışı çalışır.

## Canlı adres
**https://soncikis.vercel.app** (Vercel'de yayında; tarayıcıdan oyna ya da menüdeki ⬇ YÜKLE ile telefona kur)

## GitHub Pages ile yayınlama
Adres: `https://berkaygok1.github.io/SONCIKIS/`

1. Depo **herkese açık** olmalı (ücretsiz planda Pages yalnızca açık depolarda çalışır; GitHub Pro ile özel depoda da çalışır).
   *Settings → General → Danger Zone → Change visibility → Public*
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**
3. Bu dalı `main`'e birleştir: `.github/workflows/pages.yml` her `main` push'unda siteyi yayınlar
   (ya da *Actions → GitHub Pages'e yayınla → Run workflow*).

Alternatif: *Source: Deploy from a branch* seçip bu dalı ve `/ (root)` klasörünü seçmek de çalışır (iş akışı gerekmez).

## Mimari (çok oyunculuya hazır)
- `InputSource` → `{ moveX, moveY, dash, aimX?, aimY? }` üreten ortak arayüz
  - `LocalInput` (klavye + dokunmatik, ekran yönünü izometrik dünya yönüne çevirir), `BotBrain` (5 kişilikli yapay zeka), `RemoteInput` (ileride WebSocket için)
- `GameEngine` → sabit 1/60 sn adımlı, tohumlu RNG ile deterministik simülasyon; `ARENAS` tanımından yerleşim, lazer, lav ızgarası, bant, kara delik ve buz fiziği yükler; olayları (`events`) yayar
- `Renderer` → yalnızca okur ve çizer: kare dünya düzlemini 2:1 izometrik elmas olarak, arena temasıyla çizer (statik katmanlar önbellekli)
- `AudioFX` → Web Audio API ile prosedürel sesler
- `UI` / `Game` → menü, bölümler, mağaza, sonuç ekranı ve durum makinesi; ilerleme `localStorage`'da
- `NetHost` / `NetClient` → WebRTC veri kanalları; `RemoteInput` uzak oyuncunun girdisini motora verir
- `api/room.js` → Vercel Function: oda kodu ve WebRTC sinyalleşmesi (Runtime Cache)
- `manifest.webmanifest` + `sw.js` → yüklenebilir, çevrimdışı çalışan PWA
