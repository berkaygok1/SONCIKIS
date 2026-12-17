// sw.js: başarısız aktarım asıl önbelleği yarım bırakmamalı.
import assert from 'node:assert/strict'; import vm from 'node:vm'; import fs from 'node:fs';
const SRC = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), VER = SRC.match(/const VERSION = '([^']+)'/)[1];
const store = new Map(); let failOn = null;
const cacheObj = name => { if (!store.has(name)) store.set(name, new Map()); const m = store.get(name);
  return { keys: async () => [...m.keys()], match: async k => m.get(k), put: async (k, v) => { if (name.endsWith(VER) && failOn && k.includes(failOn)) throw new Error('kota'); m.set(k, v); }, delete: async k => m.delete(k) }; };
const caches = { open: async n => cacheObj(n), delete: async n => store.delete(n), keys: async () => [...store.keys()] };
const ctx = { self: { registration: { scope: 'https://x/' }, addEventListener() {} }, caches, URL, Promise, location: { origin: 'https://x' } };
vm.createContext(ctx); vm.runInContext(SRC, ctx);
const LIVE = 'soncikis:/:' + VER, ST = LIVE + ':kurulum';
store.set(LIVE, new Map([['a', 'eski-a'], ['b', 'eski-b']]));
store.set(ST, new Map([['a', 'yeni-a'], ['b', 'yeni-b'], ['c', 'yeni-c']]));
failOn = 'b';
await assert.rejects(ctx.promote());
assert.deepEqual([...store.get(LIVE).entries()].sort(), [['a', 'eski-a'], ['b', 'eski-b']], 'başarısız aktarım geri alınmalı');
failOn = null; await ctx.promote();
assert.deepEqual([...store.get(LIVE).entries()].sort(), [['a', 'yeni-a'], ['b', 'yeni-b'], ['c', 'yeni-c']]); assert.ok(!store.has(ST));
console.log('sw.js promote geri alma testi: TAMAM');
