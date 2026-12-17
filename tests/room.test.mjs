// api/room.js: oda sahibine özel işlemler anahtar ister; kapanan oda eşzamanlı sorguyla dirilmez.
import assert from 'node:assert/strict';
const m = await import('../api/room.js');
const mk = () => { const mem = new Map(); return { mem, get: async k => mem.get(k), set: async (k, v) => mem.set(k, JSON.parse(JSON.stringify(v))), delete: async k => mem.delete(k) }; };
const call = async (b, c) => { const r = await m.handle(b, c); return { s: r.status, j: await r.json() }; };
const offer = { type: 'offer', sdp: 'v=0' };
let c = mk();
const { j: { code, key } } = await call({ op: 'create', name: 'Ali' }, c);
assert.match(key, /^[a-f0-9]{32}$/);
await call({ op: 'join', code, cid: 'abcdef12', name: 'Ayşe', offer }, c);
for (const op of ['close', 'poll', 'answer', 'free', 'take']) {
  const r = await call({ op, code, cid: 'abcdef12', slot: 1, answer: { type: 'answer', sdp: 'x' } }, c);
  assert.equal(r.s, 403, op + ' anahtarsız reddedilmeli');
  const r2 = await call({ op, code, key: 'f'.repeat(32), cid: 'abcdef12', slot: 1, answer: { type: 'answer', sdp: 'x' } }, c);
  assert.equal(r2.s, 403, op + ' yanlış anahtarla reddedilmeli');
}
assert.ok(c.mem.has('room:' + code), 'oda yabancı kapatmadan sağ çıkmalı');
const p = await call({ op: 'poll', code, key }, c); assert.equal(p.s, 200); assert.equal(p.j.slots.length, 1);
assert.ok(!JSON.stringify(p.j).includes(key), 'anahtar yanıtta sızmamalı');
// Eşzamanlı sorgu + kapatma: sorgu odayı okuduktan sonra kapatma gelirse oda dirilmemeli
c = mk(); const R = await call({ op: 'create', name: 'Ali' }, c); const code2 = R.j.code, key2 = R.j.key;
const origSet = c.set; let once = true;
c.set = async (k, v, o) => { if (once && k === 'room:' + code2 && v.seen) { once = false; await m.handle({ op: 'close', code: code2, key: key2 }, { ...c, set: origSet }); } return origSet(k, v, o); };
const pr = await call({ op: 'poll', code: code2, key: key2 }, c);
assert.equal(pr.s, 404); assert.ok(!c.mem.has('room:' + code2), 'kapanan oda diriltilmemeli');
// Aynı anda iki katılımcı aynı yuvayı aldıysa, ezilen taraf getAnswer'da "lost" görür
c = mk(); const R3 = await call({ op: 'create', name: 'Ali' }, c); const code3 = R3.j.code;
const ja = await call({ op: 'join', code: code3, cid: 'aaaaaa11', name: 'A', offer }, c);
await c.set('room:' + code3 + ':slot:' + ja.j.slot, { cid: 'bbbbbb22', name: 'B', offer, t: Date.now() }); // B'nin geç yazması
const ga = await call({ op: 'getAnswer', code: code3, cid: 'aaaaaa11', slot: ja.j.slot }, c);
assert.equal(ga.j.lost, true, 'ezilen katılımcı bunu öğrenmeli');
const gb = await call({ op: 'getAnswer', code: code3, cid: 'bbbbbb22', slot: ja.j.slot }, c);
assert.equal(gb.j.lost, false);
// Vercel'in çağırdığı varsayılan dışa aktarma (Web standardı fetch işleyicisi) uçtan uca çalışır
const res = await m.default.fetch(new Request('https://x/api/room', { method: 'POST', body: JSON.stringify({ op: 'getAnswer', code: 'ZZZZ', cid: 'abcdef12' }) }));
assert.equal(res.status, 404); assert.equal((await res.json()).error, 'Oda kapandı');
const opt = await m.default.fetch(new Request('https://x/api/room', { method: 'OPTIONS' })); assert.equal(opt.status, 204);
console.log('room.js yetki/yarış testleri: TAMAM');
