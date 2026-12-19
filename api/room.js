// SON ÇIKIŞ — online odalar için sinyal (tanıştırma) fonksiyonu.
// Oyun trafiği bu sunucudan geçmez: oyuncular WebRTC ile doğrudan bağlanır.
// Bu fonksiyon yalnızca oda kodunu ve WebRTC teklif/yanıtlarını kısa süreli saklar
// (Vercel Runtime Cache, TTL'li). Yerelde bellek içi önbelleğe düşer.
import { getCache } from '@vercel/functions';

const ROOM_TTL = 60 * 30;   // oda kaydı 30 dk
const SLOT_TTL = 60 * 3;    // katılma teklifi 3 dk
const MAX_SLOTS = 5;        // oda sahibi + 5 oyuncu = 6
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-Z2-9]{4}$/;
const ID_RE = /^[a-z0-9]{6,24}$/;
const MAX_SDP = 20000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || 'Oyuncu';
const hostAge = room => (room && room.seen ? Math.round((Date.now() - room.seen) / 1000) : null);
const sdpOk = d => d && typeof d === 'object' && (d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string' && d.sdp.length < MAX_SDP;

const KEY_RE = /^[a-f0-9]{32}$/;
const newKey = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
// Oda sahibine özel işlemler: yalnızca odayı kurarken verilen gizli anahtarla yapılabilir.
const HOST_OPS = new Set(['poll', 'answer', 'take', 'free', 'close']);

const k = {
  room: c => `room:${c}`,
  closed: c => `room:${c}:closed`,
  slot: (c, i) => `room:${c}:slot:${i}`,
  answer: (c, id) => `room:${c}:ans:${id}`,
};

// ---- TURN (aktarma) sunucuları ----
// Mobil operatör ağları (CGNAT) çoğu zaman doğrudan WebRTC bağlantısını engeller.
// Vercel ortam değişkenleri ayarlıysa geçici TURN kimlik bilgileri dağıtılır:
//   CF_TURN_KEY_ID + CF_TURN_API_TOKEN  → Cloudflare Realtime TURN (ücretsiz kota)
//   ya da TURN_URLS (virgüllü) + TURN_USERNAME + TURN_CREDENTIAL → herhangi bir TURN sunucusu
// Hiçbiri yoksa boş liste döner; oyun yalnızca STUN ile dener.
let turnMemo = null;
export async function turnServers(env = process.env, fetchFn = fetch) {
  if (turnMemo && turnMemo.until > Date.now()) return turnMemo.list;
  let list = [];
  try {
    if (env.CF_TURN_KEY_ID && env.CF_TURN_API_TOKEN) {
      const r = await fetchFn(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CF_TURN_KEY_ID)}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CF_TURN_API_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: 86400 }),
      });
      if (r.ok) {
        const j = await r.json();
        const raw = Array.isArray(j.iceServers) ? j.iceServers : (j.iceServers ? [j.iceServers] : []);
        list = raw.map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
      }
    } else if (env.TURN_URLS) {
      const urls = env.TURN_URLS.split(',').map(u => u.trim()).filter(u => /^turns?:/.test(u));
      if (urls.length) list = [{ urls, username: env.TURN_USERNAME || '', credential: env.TURN_CREDENTIAL || '' }];
    }
  } catch (_) { list = []; }
  // Kimlik bilgileri 24 saat geçerli; 6 saatte bir yenile (başarısızsa 1 dk sonra tekrar dene).
  turnMemo = { list, until: Date.now() + (list.length ? 6 * 3600e3 : 60e3) };
  return list;
}

export async function handle(body, cache = getCache()) {
  const op = body && body.op;
  if (op === 'ice') return json({ iceServers: await turnServers() });
  const code = String((body && body.code) || '').toUpperCase();
  if (op !== 'create' && !CODE_RE.test(code)) return json({ error: 'Geçersiz oda kodu' }, 400);
  let hostRoom = null;
  if (HOST_OPS.has(op)) {
    hostRoom = await cache.get(k.room(code));
    if (!hostRoom) return json({ error: 'Oda kapandı' }, 404);
    if (!KEY_RE.test(body.key || '') || body.key !== hostRoom.key) return json({ error: 'Bu işlem yalnızca oda sahibine açık' }, 403);
  }

  switch (op) {
    case 'create': {
      for (let i = 0; i < 12; i++) {
        let c = ''; for (let j = 0; j < 4; j++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        if (await cache.get(k.room(c)) || await cache.get(k.closed(c))) continue;
        const key = newKey();
        await cache.set(k.room(c), { created: Date.now(), seen: Date.now(), open: true, host: cleanName(body.name), key }, { ttl: ROOM_TTL, name: 'soncikis-room' });
        return json({ code: c, key });
      }
      return json({ error: 'Oda kodu üretilemedi, tekrar dene' }, 503);
    }
    case 'join': {
      const room = await cache.get(k.room(code));
      if (!room) return json({ error: 'Böyle bir oda yok' }, 404);
      if (!room.open) return json({ error: 'Oyun başladı, oda kapalı' }, 409);
      if (!ID_RE.test(body.cid || '') || !sdpOk(body.offer)) return json({ error: 'Geçersiz istek' }, 400);
      // Boş bir yuvayı iyimser biçimde al, kısa bir süre sonra hâlâ bizde mi diye doğrula.
      for (let i = 1; i <= MAX_SLOTS; i++) {
        const cur = await cache.get(k.slot(code, i));
        if (cur && cur.cid !== body.cid) continue;
        await cache.set(k.slot(code, i), { cid: body.cid, name: cleanName(body.name), offer: body.offer, t: Date.now() }, { ttl: SLOT_TTL });
        await sleep(150);
        const check = await cache.get(k.slot(code, i));
        if (check && check.cid === body.cid) return json({ slot: i, host: room.host, hostAge: hostAge(room) });
      }
      return json({ error: 'Oda dolu' }, 409);
    }
    case 'poll': { // oda sahibi: bekleyen katılma tekliflerini al ve odayı canlı tut
      const room = hostRoom;
      if (typeof body.open === 'boolean' && body.open !== room.open) room.open = body.open;
      room.seen = Date.now();
      await cache.set(k.room(code), room, { ttl: ROOM_TTL });
      // Bu sorgu sürerken oda kapatıldıysa yukarıdaki yazma odayı geri getirmiş olabilir: geri al.
      if (await cache.get(k.closed(code))) { await cache.delete(k.room(code)); return json({ error: 'Oda kapandı' }, 404); }
      const slots = [];
      for (let i = 1; i <= MAX_SLOTS; i++) {
        const s = await cache.get(k.slot(code, i));
        if (s) slots.push({ slot: i, cid: s.cid, name: s.name, offer: s.offer });
      }
      return json({ slots });
    }
    case 'answer': { // oda sahibi: bir katılımcının teklifine yanıt
      if (!ID_RE.test(body.cid || '') || !sdpOk(body.answer)) return json({ error: 'Geçersiz istek' }, 400);
      await cache.set(k.answer(code, body.cid), body.answer, { ttl: SLOT_TTL });
      return json({ ok: true });
    }
    case 'take': { // oda sahibi: teklifi aldım, yanıt hazırlanıyor (katılımcıya bilgi)
      const i = Number(body.slot);
      if (!(i >= 1 && i <= MAX_SLOTS) || !ID_RE.test(body.cid || '')) return json({ error: 'Geçersiz istek' }, 400);
      const s = await cache.get(k.slot(code, i));
      if (s && s.cid === body.cid && !s.taken) { s.taken = Date.now(); await cache.set(k.slot(code, i), s, { ttl: SLOT_TTL }); }
      return json({ ok: true });
    }
    case 'getAnswer': { // katılımcı: yanıt geldi mi? Oda sahibi en son ne zaman göründü?
      if (!ID_RE.test(body.cid || '')) return json({ error: 'Geçersiz istek' }, 400);
      const [room, ans] = await Promise.all([cache.get(k.room(code)), cache.get(k.answer(code, body.cid))]);
      if (!room && !ans) return json({ error: 'Oda kapandı' }, 404);
      let taken = false, lost = false;
      const i = Number(body.slot);
      if (!ans && i >= 1 && i <= MAX_SLOTS) {
        const s = await cache.get(k.slot(code, i));
        taken = !!(s && s.cid === body.cid && s.taken);
        // Önbellekte karşılaştır-ve-yaz yok: aynı anda katılan biri yuvayı ezdiyse katılımcı yeniden katılır.
        lost = !!(s && s.cid !== body.cid);
      }
      return json({ answer: ans || null, taken, lost, hostAge: hostAge(room) });
    }
    case 'leave': { // katılımcı: vazgeçti, kendi yuvasını boşalt
      const i = Number(body.slot);
      if (!(i >= 1 && i <= MAX_SLOTS) || !ID_RE.test(body.cid || '')) return json({ error: 'Geçersiz istek' }, 400);
      const s = await cache.get(k.slot(code, i));
      if (s && s.cid === body.cid) await cache.delete(k.slot(code, i));
      await cache.delete(k.answer(code, body.cid));
      return json({ ok: true });
    }
    case 'free': { // oda sahibi: bağlanan/ayrılan katılımcının yuvasını boşalt
      const i = Number(body.slot);
      if (!(i >= 1 && i <= MAX_SLOTS)) return json({ error: 'Geçersiz yuva' }, 400);
      await cache.delete(k.slot(code, i));
      if (ID_RE.test(body.cid || '')) await cache.delete(k.answer(code, body.cid));
      return json({ ok: true });
    }
    case 'close': {
      await cache.set(k.closed(code), 1, { ttl: ROOM_TTL }); // önce işaret, sonra silme: eşzamanlı sorgu odayı diriltemez
      await cache.delete(k.room(code));
      for (let i = 1; i <= MAX_SLOTS; i++) await cache.delete(k.slot(code, i));
      return json({ ok: true });
    }
    default:
      return json({ error: 'Bilinmeyen işlem' }, 400);
  }
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'POST kullan' }, 405);
    let body;
    try { body = JSON.parse(await request.text()); } catch (_) { return json({ error: 'Geçersiz JSON' }, 400); }
    try { return await handle(body); }
    catch (_) { return json({ error: 'Sunucu hatası' }, 500); }
  },
};
