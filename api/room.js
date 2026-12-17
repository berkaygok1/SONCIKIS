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
const sdpOk = d => d && typeof d === 'object' && (d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string' && d.sdp.length < MAX_SDP;

const k = {
  room: c => `room:${c}`,
  slot: (c, i) => `room:${c}:slot:${i}`,
  answer: (c, id) => `room:${c}:ans:${id}`,
};

export async function handle(body, cache = getCache()) {
  const op = body && body.op;
  const code = String((body && body.code) || '').toUpperCase();
  if (op !== 'create' && !CODE_RE.test(code)) return json({ error: 'Geçersiz oda kodu' }, 400);

  switch (op) {
    case 'create': {
      for (let i = 0; i < 12; i++) {
        let c = ''; for (let j = 0; j < 4; j++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        if (await cache.get(k.room(c))) continue;
        await cache.set(k.room(c), { created: Date.now(), open: true, host: cleanName(body.name) }, { ttl: ROOM_TTL, name: 'soncikis-room' });
        return json({ code: c });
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
        if (check && check.cid === body.cid) return json({ slot: i });
      }
      return json({ error: 'Oda dolu' }, 409);
    }
    case 'poll': { // oda sahibi: bekleyen katılma tekliflerini al ve odayı canlı tut
      const room = await cache.get(k.room(code));
      if (!room) return json({ error: 'Oda kapandı' }, 404);
      if (typeof body.open === 'boolean' && body.open !== room.open) room.open = body.open;
      await cache.set(k.room(code), room, { ttl: ROOM_TTL });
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
    case 'getAnswer': { // katılımcı: yanıt geldi mi?
      if (!ID_RE.test(body.cid || '')) return json({ error: 'Geçersiz istek' }, 400);
      const ans = await cache.get(k.answer(code, body.cid));
      return json({ answer: ans || null });
    }
    case 'free': { // oda sahibi: bağlanan/ayrılan katılımcının yuvasını boşalt
      const i = Number(body.slot);
      if (!(i >= 1 && i <= MAX_SLOTS)) return json({ error: 'Geçersiz yuva' }, 400);
      await cache.delete(k.slot(code, i));
      if (ID_RE.test(body.cid || '')) await cache.delete(k.answer(code, body.cid));
      return json({ ok: true });
    }
    case 'close': {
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
