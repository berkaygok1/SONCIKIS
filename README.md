# SON ÇIKIŞ

45 saniyelik, tek dosyalık (HTML5 Canvas 2D + Vanilla JS) refleks ve risk-ödül odaklı mobil web oyunu.
Kristal topla, rakiplere dash at, son 15 saniyede açılan daralan portala yetiş — dışarıda kalanın ganimeti yanar.

## Çalıştırma
`index.html` dosyasını herhangi bir tarayıcıda aç. Harici kütüphane, görsel ya da ses dosyası yoktur.

- **Mobil:** Sol yarıda dinamik joystick, sağ altta DASH butonu veya sağ yarıda hızlı kaydırma (swipe)
- **Masaüstü:** WASD / Yön tuşları, Space / Shift = Dash, Enter = Oyna, M = Ses aç/kapa

## Mimari (çok oyunculuya hazır)
- `InputSource` → `{ moveX, moveY, dash, aimX?, aimY? }` üreten ortak arayüz
  - `LocalInput` (klavye + dokunmatik), `BotBrain` (5 kişilikli yapay zeka), `RemoteInput` (ileride WebSocket için)
- `GameEngine` → sabit 1/60 sn adımlı, deterministik RNG tohumlu saf simülasyon; olayları (`events`) yayar
- `Renderer` → yalnızca okur ve çizer (DPR ölçekli, statik katman önbellekli)
- `AudioFX` → Web Audio API ile prosedürel sesler
- `UI` / `Game` → menü, mağaza, sonuç ekranı ve durum makinesi; ilerleme `localStorage`'da
