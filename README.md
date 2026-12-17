# SON ÇIKIŞ

45 saniyelik, tek dosyalık (HTML5 Canvas 2D + Vanilla JS), yatay oynanan, izometrik 2.5D refleks ve risk-ödül odaklı mobil web oyunu.
Kristal topla, rakiplere dash at, son 15 saniyede açılan daralan portala yetiş — dışarıda kalanın ganimeti yanar.

## Çalıştırma
`index.html` dosyasını herhangi bir tarayıcıda aç. Harici kütüphane, görsel ya da ses dosyası yoktur.

- **Mobil:** Telefonu yatay tut (dikey tutulursa sahne kendini 90° döndürür). Sol yarıda dinamik joystick, sağ altta DASH butonu veya sağ yarıda hızlı kaydırma (swipe)
- **Masaüstü:** WASD / Yön tuşları, Space / Shift = Dash, Enter = Oyna, M = Ses aç/kapa

## Mimari (çok oyunculuya hazır)
- `InputSource` → `{ moveX, moveY, dash, aimX?, aimY? }` üreten ortak arayüz
  - `LocalInput` (klavye + dokunmatik), `BotBrain` (5 kişilikli yapay zeka), `RemoteInput` (ileride WebSocket için)
- `GameEngine` → sabit 1/60 sn adımlı, deterministik RNG tohumlu saf simülasyon; olayları (`events`) yayar
- `Renderer` → yalnızca okur ve çizer: kare dünya düzlemini 2:1 izometrik elmas olarak çizer (DPR ölçekli; zemin/duvar ve ön korkuluk katmanları önbellekli). `LocalInput` ekran yönünü dünya yönüne çevirir, motor projeksiyondan habersizdir.
- `AudioFX` → Web Audio API ile prosedürel sesler
- `UI` / `Game` → menü, mağaza, sonuç ekranı ve durum makinesi; ilerleme `localStorage`'da
