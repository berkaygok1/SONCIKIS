/* SON ÇIKIŞ — gerçek 3D sahne (Three.js).
   Oyun motoru, botlar, online ve arayüz index.html'de aynen çalışır; bu modül yalnızca dünyayı çizer.
   2D tuval üstte kalır: parçacıklar, isimler, HUD ve kontroller orada çizilir. WebGL yoksa ya da
   cihaz yavaşsa oyun kendiliğinden 2D çizime döner.
   Modeller: models/char.glb ve models/props.glb (Sculta ile modellendi, kaynakları models/*.sculta).
   Derleme: npm run build:3d  →  r3d.js */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const GLOW = /^(neon|goldE|laser_red|lens|accent|white|glyph|lava|pu_core|ice_core|neonG)/;

let SC = null; // index.html'deki oyun hazır olunca doldurulur
const U = 40;                 // 1 metre (Sculta) = 40 oyun birimi
const CHAR = 1.65;            // karakter ölçeği
const S = 860;                // arena kenarı
const RIM = 60;               // zemin dokusunun arena dışına taşan kenarı
const WALL_H = 90, WALL_T = 18, RAIL_H = 22;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const col = c => new THREE.Color(c);

/** Tema → 3D sütun modeli (Sculta parça önekleri). */
const PILLAR = { vault: 'pv_', foundry: 'pf_', ice: 'pi_', core: 'pc_', desert: 'pd_', press: 'pp_', power: 'pg_', pinball: 'pv_' };
const ROUGH = { vault: 0.42, foundry: 0.75, ice: 0.34, core: 0.38, pinball: 0.35, press: 0.6, desert: 0.95, power: 0.45 };

function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

class Renderer3D {
  constructor(game) {
    this.game = game; this.active = false; this.t = 0;
    // telefonlarda bloom kapalı başla (otomatik kalite gerekirse daha da düşürür)
    this.level = game.isTouch ? 1 : 2;
    this.canvas = document.createElement('canvas'); this.canvas.id = 'game3d';
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 0.95;
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 20, 9000);
    const pm = new THREE.PMREMGenerator(this.gl);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;
    this.fill = new THREE.DirectionalLight(0xbfd8ff, 0.75); this.fill.position.set(S + 900, 700, S + 900); this.fill.target.position.set(S / 2, 0, S / 2); this.scene.add(this.fill, this.fill.target);
    // ışıklar
    this.hemi = new THREE.HemisphereLight(0x8fa8ff, 0x1a1020, 0.55); this.scene.add(this.hemi);
    this.key = new THREE.DirectionalLight(0xfff2e0, 1.5);
    this.key.position.set(-420, 1100, -380); this.key.target.position.set(S / 2, 0, S / 2);
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048);
    const sc = this.key.shadow.camera; sc.left = -720; sc.right = 720; sc.top = 720; sc.bottom = -720; sc.near = 200; sc.far = 2600;
    this.key.shadow.bias = -0.0008; this.key.shadow.normalBias = 1.5;
    this.scene.add(this.key, this.key.target);
    this.rim = new THREE.DirectionalLight(0x2ef2ff, 0.9); this.rim.position.set(S + 600, 500, S + 700); this.scene.add(this.rim);
    this.portalLight = new THREE.PointLight(0x7ff6ff, 0, 520, 1.6); this.scene.add(this.portalLight);
    this.meLight = new THREE.PointLight(0x2ef2ff, 0, 260, 1.8); this.scene.add(this.meLight);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.players = new Map(); this.crystals = new Map(); this.coins = new Map(); this.pus = new Map();
    this.vecs = { v: new THREE.Vector3() };
    // dinamik zemin efektleri (mevcut 2D çizimden doku olarak)
    this.fxCv = document.createElement('canvas'); this.fxCv.width = this.fxCv.height = 1024;
    this.fxTex = new THREE.CanvasTexture(this.fxCv); this.fxTex.colorSpace = THREE.SRGBColorSpace;
    this.fxPlane = new THREE.Mesh(new THREE.PlaneGeometry(S + RIM * 2, S + RIM * 2),
      new THREE.MeshBasicMaterial({ map: this.fxTex, transparent: true, depthWrite: false, toneMapped: false }));
    this.fxPlane.rotation.x = -Math.PI / 2; this.fxPlane.position.set(S / 2, 0.6, S / 2); this.fxPlane.renderOrder = 1;
    this.scene.add(this.fxPlane);
    this.composer = new EffectComposer(this.gl);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.82); this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.proj = (x, y) => this.project(x, y);
  }
  /** Modelleri yükler; hazır olunca 3D'yi açar. */
  async load() {
    const loader = new GLTFLoader();
    const get = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
    const [ch, pr] = await Promise.all([get('models/char.glb'), get('models/props.glb')]);
    this.parts = {};
    for (const g of [ch, pr]) g.scene.traverse(o => { if (o.isMesh) { this.parts[o.name] = o; o.castShadow = true; o.receiveShadow = true; } });
    for (const m of Object.values(this.parts)) {
      const mt = m.material;
      if (/neon|goldE|laser|lens|accent|white|glyph|lava|pu_core|ice_core/.test(mt.name) && mt.emissive) mt.emissiveIntensity = /goldE/.test(mt.name) ? 0.8 : /neon/.test(mt.name) ? 1.3 : 1.8;
      if (mt.name === 'ice') { mt.transparent = true; mt.opacity = 0.78; }
    }
  }
  start(r2d) {
    this.r2d = r2d; this.active = true; this.canvas.style.display = '';
    this.builtFor = null; this.applyLevel(); this.resize(r2d); SC.setProj(this.proj);
  }
  stop() { this.active = false; this.canvas.style.display = 'none'; SC.setProj(null); }
  /** Performans düşükse: 2 → 1 (bloom yok, gölge küçük) → 0 (gölge yok) → 2D çizime dönüş. */
  lower(r2d) {
    this.level--;
    if (this.level < 0) { this.stop(); r2d.quality = 1; return; }
    this.applyLevel(); this.resize(r2d);
  }
  applyLevel() {
    this.gl.shadowMap.enabled = this.level >= 1;
    this.key.castShadow = this.level >= 1;
    if (this.level === 1) this.key.shadow.mapSize.set(1024, 1024);
    if (this.key.shadow.map) { this.key.shadow.map.dispose(); this.key.shadow.map = null; }
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  }
  resize(r2d) {
    const c = r2d.c, cw = Math.max(1, c.clientWidth), ch = Math.max(1, c.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.level >= 2 ? 2 : this.level === 1 ? 1.5 : 1);
    this.gl.setPixelRatio(dpr); this.gl.setSize(cw, ch, false);
    this.composer.setPixelRatio(dpr); this.composer.setSize(cw, ch);
    this.bloom.resolution.set(cw * dpr / 2, ch * dpr / 2);
    this.camera.aspect = cw / ch; this.camera.updateProjectionMatrix();
    this.cw = cw; this.ch = ch;
  }
  /** Dünya (x, y) → 2D katmanın düzen koordinatları. */
  project(x, y, h = 0) {
    const v = this.vecs.v.set(x, h, y).project(this.camera), r = this.r2d;
    return { x: ((v.x + 1) / 2 * this.cw - r.ox) / r.s, y: ((1 - v.y) / 2 * this.ch - r.oy) / r.s };
  }
  clonePart(name, mats) {
    const src = this.parts[name]; if (!src) return new THREE.Group();
    const m = src.clone(); if (mats && mats[src.material.name]) m.material = mats[src.material.name];
    return m;
  }
  group(prefix, colorOf, mats) { return this.bake(this.names(prefix), colorOf, mats); }

  /** Parçaları renk gruplarına göre tek modelde birleştirir (çizim çağrısı azaltma):
      mat = mat yüzeyler, metal = metal yüzeyler, glow = ışık saçan yüzeyler (bloom ile parlar).
      colorOf(materialName, material) → THREE.Color (renk değiştirme: kostümler, güç kutusu). */
  bake(names, colorOf, mats) {
    const sets = { matte: [], metal: [], glow: [] };
    for (const n of names) {
      const src = this.parts[n]; if (!src) continue;
      const mt = src.material, c = (colorOf && colorOf(mt.name, mt)) || mt.color;
      let g = src.geometry.index ? src.geometry.toNonIndexed() : src.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      const cnt = g.attributes.position.count, arr = new Float32Array(cnt * 3);
      const glow = GLOW.test(mt.name), k2 = glow ? 1.0 : 1;
      for (let i = 0; i < cnt; i++) { arr[i * 3] = c.r * k2; arr[i * 3 + 1] = c.g * k2; arr[i * 3 + 2] = c.b * k2; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      (glow ? sets.glow : mt.metalness > 0.5 ? sets.metal : sets.matte).push(g);
    }
    const grp = new THREE.Group();
    const M = mats || this.sharedMats();
    for (const key of ['matte', 'metal', 'glow']) {
      if (!sets[key].length) continue;
      const m = new THREE.Mesh(mergeGeometries(sets[key]), M[key]);
      m.castShadow = key !== 'glow'; m.receiveShadow = key !== 'glow'; m.userData.bakeKind = key;
      grp.add(m);
    }
    grp.scale.setScalar(U); return grp;
  }
  sharedMats() {
    return this._shared || (this._shared = {
      matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 }),
      metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.7, envMapIntensity: 2.2 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    });
  }
  names(prefix) { return Object.keys(this.parts).filter(n => n.startsWith(prefix)); }

  /* ---------------- Arena ---------------- */
  buildArena(e) {
    const A = e.arena, th = A.theme, r2d = this.r2d;
    this.builtFor = A.id + ':' + e.mode.id;
    for (const o of [...this.world.children]) { this.world.remove(o); o.traverse(x => { if (x.geometry && !x.userData.shared) x.geometry.dispose?.(); }); }
    this.players.forEach(p => this.dyn.remove(p.root)); this.players.clear();
    for (const m of [this.crystals, this.coins, this.pus]) { m.forEach(o => this.dyn.remove(o)); m.clear(); }
    if (this.crownObj) { this.dyn.remove(this.crownObj); this.crownObj = null; }
    // arka plan ve sis
    this.scene.background = col(th.bg[2]);
    this.scene.fog = new THREE.Fog(col(th.bg[1]), 1700, 4200);
    this.hemi.color = col(th.ambient).lerp(col('#ffffff'), 0.35); this.hemi.groundColor = col(th.bg[1]);
    this.rim.color = col(th.neonA);
    // zemin dokusu: 2D renderer'ın arena çizimi, dünya koordinatlarında
    const N = 2048, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), k = N / (S + RIM * 2);
    g.setTransform(k, 0, 0, k, RIM * k, RIM * k);
    r2d.drawFloorWorld(g, S, mulberry32(1337 + A.no * 101), th, A, e);
    // iç neon çerçeve
    g.lineCap = 'round';
    for (const [x1, y1, x2, y2, c] of [[46, 46, S - 46, 46, th.neonA], [46, 46, 46, S - 46, th.neonA], [S - 46, 46, S - 46, S - 46, th.neonB], [46, S - 46, S - 46, S - 46, th.neonB]]) {
      g.shadowColor = c; g.shadowBlur = 14 * k; g.strokeStyle = c; g.globalAlpha = 0.55; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = this.gl.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(S + RIM * 2, S + RIM * 2),
      new THREE.MeshStandardMaterial({ map: tex, color: 0xb8c0d8, roughness: ROUGH[th.deco] || 0.5, metalness: th.deco === 'ice' ? 0.1 : 0.3, envMapIntensity: th.deco === 'ice' ? 1.0 : 0.45 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(S / 2, 0, S / 2); floor.receiveShadow = true;
    this.world.add(floor);
    // alt kaide (arena platformu)
    const base = new THREE.Mesh(new THREE.BoxGeometry(S + RIM * 2 + 40, 60, S + RIM * 2 + 40), new THREE.MeshStandardMaterial({ color: col(th.rim), roughness: 0.8 }));
    base.position.set(S / 2, -30.5, S / 2); this.world.add(base);
    // duvarlar (arka iki kenar) ve korkuluklar (ön iki kenar)
    const wallMat = new THREE.MeshStandardMaterial({ color: col(th.wallR[0]), roughness: 0.55, metalness: 0.35 });
    const capMat = new THREE.MeshStandardMaterial({ color: col(th.cap), roughness: 0.45, metalness: 0.4 });
    const neonA = new THREE.MeshBasicMaterial({ color: col(th.neonA), toneMapped: false });
    const neonB = new THREE.MeshBasicMaterial({ color: col(th.neonB), toneMapped: false });
    const box = (w, h, d, x, y, z, m, shadow = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = shadow; b.receiveShadow = true; this.world.add(b); return b; };
    const L = S + RIM;
    box(WALL_T, WALL_H, L + WALL_T, -RIM / 2 - WALL_T / 2 - 4, WALL_H / 2, S / 2 - RIM / 4, wallMat);
    box(L + WALL_T, WALL_H, WALL_T, S / 2 - RIM / 4, WALL_H / 2, -RIM / 2 - WALL_T / 2 - 4, wallMat);
    box(WALL_T + 6, 8, L + WALL_T + 6, -RIM / 2 - WALL_T / 2 - 4, WALL_H + 4, S / 2 - RIM / 4, capMat);
    box(L + WALL_T + 6, 8, WALL_T + 6, S / 2 - RIM / 4, WALL_H + 4, -RIM / 2 - WALL_T / 2 - 4, capMat);
    box(3, 4, L, -RIM / 2 + 6, WALL_H - 10, S / 2 - RIM / 4, neonA, false);
    box(L, 4, 3, S / 2 - RIM / 4, WALL_H - 10, -RIM / 2 + 6, neonA, false);
    box(3, 3, L, -RIM / 2 + 6, 6, S / 2 - RIM / 4, neonB, false);
    box(L, 3, 3, S / 2 - RIM / 4, 6, -RIM / 2 + 6, neonB, false);
    // duvar lambaları
    for (let t = 43; t < S; t += 172) {
      box(2, 26, 30, -RIM / 2 + 1, WALL_H * 0.55, t, neonA, false);
      box(30, 26, 2, t, WALL_H * 0.55, -RIM / 2 + 1, neonA, false);
    }
    const railMat = new THREE.MeshStandardMaterial({ color: col(th.rail[0]), roughness: 0.5, metalness: 0.5 });
    box(10, RAIL_H, L, S + RIM / 2 + 4, RAIL_H / 2, S / 2 + RIM / 4, railMat);
    box(L, RAIL_H, 10, S / 2 + RIM / 4, RAIL_H / 2, S + RIM / 2 + 4, railMat);
    box(4, 3, L, S + RIM / 2 + 4, RAIL_H + 1.5, S / 2 + RIM / 4, neonA, false);
    box(L, 3, 4, S / 2 + RIM / 4, RAIL_H + 1.5, S + RIM / 2 + 4, neonA, false);
    // sütunlar (hareketli presler dahil)
    this.pillarObjs = [];
    for (const r of e.pillars) {
      const pref = r.move ? 'pp_' : (PILLAR[th.deco] || 'pv_');
      const o = this.group(pref); o.scale.set(U * r.w / 60, U * (r.move ? 0.9 : 1), U * r.h / 60);
      o.traverse(x => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } });
      o.position.set(r.x + r.w / 2, 0, r.y + r.h / 2); this.world.add(o); this.pillarObjs.push({ r, o });
    }
    // lazer yuvaları ve ışınları
    this.laserObjs = e.lasers.map(Lz => {
      const g2 = new THREE.Group(); g2.position.set(Lz.cx, 0, Lz.cy);
      { const m = this.bake(['le_base', 'le_dome']); m.scale.setScalar(U * 0.75); g2.add(m); }
      const head = new THREE.Group(); head.position.y = 15;
      { const m = this.bake(['le_head', 'le_tip']); m.scale.setScalar(U * 0.75); head.add(m); }
      g2.add(head);
      const beam = new THREE.Group(); beam.position.y = 15;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, Lz.len * 2, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, Lz.len * 2, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xff2d4a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      for (const m of [core, glow]) { m.rotation.z = Math.PI / 2; beam.add(m); }
      g2.add(beam); this.world.add(g2);
      return { Lz, head, beam, glow };
    });
    // lav ızgaraları: alev konileri; presler: hidrolik damga
    this.ventObjs = e.vents.map(v => {
      if (v.style === 'press') {
        const o = this.group('ps_'); o.scale.setScalar(U * v.r / 40); o.position.set(v.x, 140, v.y);
        o.traverse(x => { if (x.isMesh) x.castShadow = true; }); this.world.add(o); return { v, o };
      }
      const fl = new THREE.Group(); fl.position.set(v.x, 0, v.y);
      [['#ff8a1f', 1, 0.7], ['#ffd23f', 0.62, 0.55], ['#fff6d0', 0.3, 0.8]].forEach(([c, s, a]) => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(v.r * s, 1, 18, 1, true), new THREE.MeshBasicMaterial({ color: col(c), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
        m.position.y = 0.5; fl.add(m);
      });
      fl.visible = false; this.world.add(fl); return { v, fl };
    });
    // kara delikler
    this.wellObjs = e.wells.map(w => {
      const g2 = new THREE.Group(); g2.position.set(w.x, 32, w.y);
      const core = new THREE.Mesh(new THREE.SphereGeometry(w.core * 0.8, 32, 16), new THREE.MeshStandardMaterial({ color: 0x050008, roughness: 0.15, metalness: 0.9, emissive: 0x1a0030 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(w.core * 1.5, 3, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff7cf5, toneMapped: false }));
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(w.core * 1.9, 2, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false }));
      ring.rotation.x = Math.PI / 2.3; ring2.rotation.x = Math.PI / 1.8;
      g2.add(core, ring, ring2); this.world.add(g2); return { w, g2, ring, ring2 };
    });
    // tamponlar, pedler
    this.bumperObjs = e.bumpers.map(b => { const o = this.group('bp_'); o.scale.setScalar(U * b.r / 30); o.position.set(b.x, 0, b.y); o.traverse(x => { if (x.isMesh) x.castShadow = true; }); this.world.add(o); return { b, o }; });
    for (const pd of e.pads) for (const q of [pd.a, pd.b]) {
      const o = this.group('pad_', n => (n === 'white' ? col(pd.color) : null)); o.scale.setScalar(U * 0.95); o.position.set(q.x, 0.5, q.y);
      this.world.add(o);
    }
    // yürüyen bant kenarları
    for (const cv2 of e.conveyors) {
      const m = new THREE.MeshStandardMaterial({ color: 0xffb11f, roughness: 0.5, metalness: 0.4 });
      box(cv2.w + 12, 8, 6, cv2.x + cv2.w / 2, 4, cv2.y - 3, m); box(cv2.w + 12, 8, 6, cv2.x + cv2.w / 2, 4, cv2.y + cv2.h + 3, m);
    }
    // elektrikli şerit rayları ve kıvılcım katmanı
    this.zapObjs = e.zaps.map(z => {
      const m = new THREE.MeshStandardMaterial({ color: 0xb8662a, metalness: 0.9, roughness: 0.35 });
      box(z.w, 6, 5, z.x + z.w / 2, 3, z.y + 2, m); box(z.w, 6, 5, z.x + z.w / 2, 3, z.y + z.h - 2, m);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(z.w, 26, z.h), new THREE.MeshBasicMaterial({ color: 0x5affc8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.position.set(z.x + z.w / 2, 13, z.y + z.h / 2); this.world.add(glow); return { z, glow };
    });
    // kum hortumları: dönen halka yığını
    this.twObjs = e.twisters.map(tw => {
      const g2 = new THREE.Group(), rings = [];
      for (let i = 0; i < 9; i++) {
        const k2 = i / 8, R = tw.r * (0.45 + 1.25 * k2 * k2);
        const m = new THREE.Mesh(new THREE.TorusGeometry(R, 3 + 3 * (1 - k2), 6, 28, Math.PI * 1.6), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffe2b0 : 0xc8945a, roughness: 0.9, transparent: true, opacity: 0.85 - 0.4 * k2 }));
        m.rotation.x = Math.PI / 2; m.position.y = 6 + k2 * 170; g2.add(m); rings.push(m);
      }
      this.world.add(g2); return { tw, g2, rings };
    });
    // portal
    this.portal = this.group('portal_'); this.portal.visible = false; this.world.add(this.portal);
    const beamGeo = new THREE.CylinderGeometry(1, 1.25, 1, 40, 1, true);
    const bc = document.createElement('canvas'); bc.width = 4; bc.height = 128; const bg = bc.getContext('2d');
    const gr = bg.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(120,240,255,0)'); gr.addColorStop(0.6, 'rgba(255,210,100,0.16)'); gr.addColorStop(1, 'rgba(120,240,255,0.55)');
    bg.fillStyle = gr; bg.fillRect(0, 0, 4, 128);
    this.portalBeam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.portalBeam.visible = false; this.world.add(this.portalBeam);
  }

  /* ---------------- Karakter ---------------- */
  makeCharacter(p) {
    const look = p.look || {};
    const C = {
      body: look.body || '#2f6bff', body2: look.body2 || '#1b3fb8', accent: look.accent || '#2ef2ff', pants: look.pants || '#202848',
      skin: look.skin || '#f1c6a4', hair: look.hair || '#1a1f4d', shoe: look.shoe || '#ff4fd8', pack: look.pack || '#25305a',
    };
    const colorOf = n => (C[n] ? col(C[n]) : null);
    const shared = this.sharedMats();
    const mats = { matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.06 }), metal: shared.metal, glow: shared.glow };
    const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), neck = new THREE.Group();
    const add = (parent, names) => { parent.add(this.bake(names, colorOf, mats)); };
    root.add(hips); hips.position.y = 0.86 * U; hips.add(torso);
    add(torso, ['torso_main', 'torso_side', 'torso_zip', 'torso_collar', 'torso_belt', 'torso_buckle', 'pack_main', 'pack_flap', 'pack_pocket', 'pack_strap']);
    const loot = new THREE.Group(); add(loot, ['pack_loot']); torso.add(loot);
    neck.position.y = 0.5 * U; torso.add(neck);
    add(neck, ['head_neck', 'head_main', 'head_nose', 'head_band', 'head_lensL', 'head_lensR', 'head_rim']);
    add(neck, look.hood ? ['head_hood'] : ['head_hair', 'head_spikes']);
    const limb = (parent, x, y, z, a, b, lenA, extra) => {
      const j1 = new THREE.Group(); j1.position.set(x, y, z); parent.add(j1); add(j1, a);
      const j2 = new THREE.Group(); j2.position.y = -lenA; j1.add(j2); add(j2, b);
      if (extra) { const j3 = new THREE.Group(); j3.position.y = -extra.len; j2.add(j3); add(j3, extra.parts); return [j1, j2, j3]; }
      return [j1, j2];
    };
    const armL = limb(torso, 0.235 * U, 0.43 * U, 0, ['armU_main', 'armU_band'], ['armF_main', 'armF_cuff', 'armF_hand'], 0.26 * U);
    const armR = limb(torso, -0.235 * U, 0.43 * U, 0, ['armU_main', 'armU_band'], ['armF_main', 'armF_cuff', 'armF_hand'], 0.26 * U);
    const legL = limb(hips, 0.095 * U, 0, 0, ['legU_main'], ['legL_main', 'legL_sock'], 0.4 * U, { len: 0.38 * U, parts: ['shoe_main', 'shoe_sole', 'shoe_lace'] });
    const legR = limb(hips, -0.095 * U, 0, 0, ['legU_main'], ['legL_main', 'legL_sock'], 0.4 * U, { len: 0.38 * U, parts: ['shoe_main', 'shoe_sole', 'shoe_lace'] });
    root.scale.setScalar(CHAR);
    // ayak altı halkası (yerel oyuncu: camgöbeği; takım: takım rengi)
    const ring = new THREE.Mesh(new THREE.RingGeometry(20, 24, 40), new THREE.MeshBasicMaterial({ color: col(p.isLocal ? '#2ef2ff' : p.tagColor), transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 1.2;
    const shield = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5ff6ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    shield.position.y = 46; shield.visible = false;
    const outer = new THREE.Group(); outer.add(root, ring, shield);
    const all = []; root.traverse(o => { if (o.isMesh) all.push(o); });
    const ch = { root: outer, body: root, hips, torso, neck, loot, armL, armR, legL, legR, ring, shield, mats, all, look, face: 0, crown: null };
    this.dyn.add(outer);
    return ch;
  }
  poseCharacter(ch, p, dt, t) {
    const mv = clamp(p.moving || 0, 0, 1), ph = p.anim || 0, dash = p.dashT > 0, stun = p.stun || 0;
    const sw = Math.sin(ph), cw = Math.cos(ph), idle = 1 - mv;
    // yön: hareket yönüne dön (yumuşak)
    const vx = dash ? p.dashX : p.vx, vy = dash ? p.dashY : p.vy;
    if (Math.hypot(vx, vy) > (dash ? 0.05 : 25)) {
      const target = Math.atan2(-vx, -vy); let d = target - ch.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      ch.face += d * Math.min(1, dt * (dash ? 30 : 12));
    }
    ch.body.rotation.y = ch.face;
    const bob = dash ? 0 : (Math.abs(cw) * 3.2 * mv + Math.sin(t * 3.2) * 0.7 * idle);
    ch.hips.position.y = 0.86 * U + bob * 0.6;
    let lean = dash ? 0.55 : 0.18 * mv;
    ch.torso.rotation.set(-lean, 0, stun > 0 ? Math.sin(t * 22) * 0.18 : 0);
    let fl, bl, fa, ba;
    if (dash) { fl = 1.1; bl = -1.0; fa = -1.4; ba = 1.2; }
    else { fl = sw * 0.95 * mv; bl = -sw * 0.95 * mv; fa = -sw * 0.85 * mv; ba = sw * 0.85 * mv; }
    if (stun > 0) { fa = 2.4 + Math.sin(t * 20) * 0.3; ba = 2.2 + Math.cos(t * 20) * 0.3; }
    ch.legL[0].rotation.x = fl; ch.legR[0].rotation.x = bl;
    ch.legL[1].rotation.x = -Math.max(0, dash ? 0.2 : -cw * 1.1 * mv) - 0.05;
    ch.legR[1].rotation.x = -Math.max(0, dash ? 1.3 : cw * 1.1 * mv) - 0.05;
    ch.legL[2].rotation.x = dash ? -0.3 : 0; ch.legR[2].rotation.x = dash ? 0.6 : 0;
    ch.armL[0].rotation.set(fa, 0, 0.12 + (stun > 0 ? 0.4 : 0)); ch.armR[0].rotation.set(ba, 0, -0.12 - (stun > 0 ? 0.4 : 0));
    ch.armL[1].rotation.x = 0.35 + 0.6 * mv + (dash ? 0.3 : 0); ch.armR[1].rotation.x = 0.35 + 0.6 * mv + (dash ? 0.3 : 0);
    ch.neck.rotation.x = lean * 0.5;
    // ganimet çantası dolulukla büyür
    const loot = clamp(p.carried / 600, 0, 1); ch.loot.visible = loot > 0.02; ch.loot.scale.setScalar(0.6 + loot * 0.9);
    // darbe parlaması ve dokunulmazlık yanıp sönmesi
    const fl2 = p._flash || 0;
    ch.mats.matte.emissive.setRGB(fl2 * 0.8, fl2 * 0.8, fl2 * 0.8);
    ch.body.visible = !(p.invuln > 0 && stun <= 0 && Math.floor(t * 20) % 2);
    ch.shield.visible = p.shield > 0 && !(p.shield < 1.5 && Math.floor(t * 10) % 2);
    if (ch.shield.visible) ch.shield.scale.setScalar(1 + Math.sin(t * 6) * 0.03);
    if (p.team != null) ch.ring.material.color.set(SC.TEAM_COLORS[p.team]);
    ch.ring.rotation.z = t * (p.isLocal ? 1.5 : 0);
  }

  /* ---------------- Kare ---------------- */
  render(r2d, mode, shx, shy) {
    const e = this.game.engine, dt = Math.min(0.05, r2d.t - (this._lt || r2d.t)); this._lt = r2d.t; this.t = r2d.t;
    if (this.builtFor !== e.arena.id + ':' + e.mode.id) this.buildArena(e);
    this.updateCamera(r2d, e, dt, shx, shy);
    this.updateWorld(e, dt);
    this.updateFloorFx(r2d);
    if (this.level >= 2) this.composer.render(); else this.gl.render(this.scene, this.camera);
  }
  updateCamera(r2d, e, dt, shx, shy) {
    const st = this.game.state, me = e.players && e.players.find(p => p.isLocal);
    const cam = this.cam || (this.cam = { z: 1, fx: S / 2, fy: S / 2 });
    let tz = 1, fx = S / 2, fy = S / 2;
    if ((st === 'playing' || st === 'countdown' || st === 'ending') && me) {
      const k = st === 'countdown' ? clamp(1 - this.game.countdown / 3, 0, 1) : 1;
      const tx = me.escaped ? e.portal.x : me.x, ty = me.escaped ? e.portal.y : me.y;
      tz = lerp(1, me.escaped || st === 'ending' ? 1.08 : 1.28, k);
      fx = lerp(S / 2, tx, 0.55 * k); fy = lerp(S / 2, ty, 0.55 * k);
    }
    const a = Math.min(1, dt * 3.5), b = Math.min(1, dt * 5);
    cam.z += (tz - cam.z) * a; cam.fx += (fx - cam.fx) * b; cam.fy += (fy - cam.fy) * b;
    const kick = r2d.cam ? r2d.cam.kick : 0, z = cam.z * (1 + kick * 2);
    const D = 1500 / z, el = 0.56, az = Math.PI / 4;
    const tx = cam.fx + 40, ty = -10, tz2 = cam.fy + 40;
    this.camera.position.set(tx + Math.cos(el) * Math.cos(az) * D + shx * 1.4, ty + Math.sin(el) * D + shy * 1.4, tz2 + Math.cos(el) * Math.sin(az) * D - shx * 1.4);
    this.camera.lookAt(tx, ty, tz2);
    this.camera.updateMatrixWorld();
  }
  updateWorld(e, dt) {
    const t = this.t;
    for (const { r, o } of this.pillarObjs) if (r.move) o.position.set(r.x + r.w / 2, 0, r.y + r.h / 2);
    for (const L of this.laserObjs) {
      const Lz = L.Lz; L.head.rotation.y = -Lz.angle; L.beam.rotation.y = -Lz.angle;
      L.beam.visible = Lz.phase === 'active'; L.glow.material.opacity = 0.4 + 0.15 * Math.sin(t * 60);
    }
    for (const V of this.ventObjs) {
      const v = V.v;
      if (V.o) { // pres
        let y = 140;
        if (v.phase === 'warn') y = 140 - (1 - v.t / 0.9) * 50 + Math.sin(t * 40) * 1.5;
        else if (v.phase === 'active') { const k = clamp(v.t / 0.55, 0, 1); y = k > 0.75 ? (1 - (k - 0.75) / 0.25) * 0 + 0 : 0; if (k < 0.3) y = (0.3 - k) / 0.3 * 40; }
        V.o.position.y += (y - V.o.position.y) * Math.min(1, dt * (v.phase === 'active' ? 40 : 6));
      } else {
        V.fl.visible = v.phase === 'active';
        if (V.fl.visible) {
          const k = clamp(v.t / 1.0, 0, 1), rise = Math.sin(Math.min(1, (1 - k) * 4) * Math.PI / 2), h = (90 + v.r * 1.4) * rise * (0.75 + 0.25 * k);
          V.fl.children.forEach((m, i) => { m.scale.set(1 + Math.sin(t * 18 + i) * 0.06, h * (1 - i * 0.18), 1 + Math.cos(t * 16 + i) * 0.06); m.position.y = m.scale.y / 2; m.rotation.x = Math.PI; });
        }
      }
    }
    for (const W of this.wellObjs) {
      const pull = W.w.phase === 'pull'; W.ring.rotation.z += dt * (pull ? 4 : 1.2); W.ring2.rotation.z -= dt * (pull ? 3 : 0.8);
      W.g2.position.y = 32 + Math.sin(t * 2) * 3; const s = pull ? 1.1 + 0.06 * Math.sin(t * 12) : 1; W.g2.scale.setScalar(s);
    }
    for (const B of this.bumperObjs) { const h = clamp(B.b.hitT / 0.25, 0, 1); const s = U * B.b.r / 30 * (1 + 0.14 * h); B.o.scale.set(s, U * B.b.r / 30 * (1 - 0.12 * h), s); }
    for (const Z of this.zapObjs) {
      const z = Z.z; Z.glow.material.opacity = z.phase === 'active' ? 0.25 + 0.2 * Math.random() : (z.phase === 'warn' ? 0.06 + 0.05 * Math.abs(Math.sin(t * 14)) : 0);
    }
    for (const T of this.twObjs) {
      T.g2.position.set(T.tw.x, 0, T.tw.y);
      T.rings.forEach((m, i) => { m.rotation.z = t * 6 + i; m.position.x = Math.sin(t * 5 + i * 0.8) * (4 + i * 1.6); });
    }
    // portal
    const P = e.portal, R = P.open ? P.r * easeOutBack(clamp(P.openT / 0.6, 0, 1)) : 0;
    this.portal.visible = P.open && R > 1; this.portalBeam.visible = this.portal.visible;
    if (this.portal.visible) {
      const s = U * Math.max(0.05, R) / 74; this.portal.scale.setScalar(s); this.portal.position.set(P.x, 1, P.y); this.portal.rotation.y = t * 0.5;
      this.portalBeam.scale.set(R * 0.95, 320, R * 0.95); this.portalBeam.position.set(P.x, 160, P.y);
      this.portalLight.position.set(P.x, 80, P.y); this.portalLight.intensity = 3.2e4;
    } else this.portalLight.intensity = 0;
    // kristaller
    this.syncPool(this.crystals, e.crystals, c => { const m = this.clonePart(c.big ? 'cr_big' : 'cr_small'); m.castShadow = false; m.scale.setScalar(U * (c.big ? 1.45 : 1.6)); return m; }, (m, c) => {
      m.position.set(c.x, 6 + Math.sin(t * 3 + c.phase) * 4, c.y); m.rotation.y = t * 1.4 + c.phase;
    });
    // paralar
    this.syncPool(this.coins, e.coins, () => { const m = this.clonePart('coin'); m.castShadow = false; m.scale.setScalar(U * 0.85); return m; }, (m, c) => {
      m.position.set(c.x, 8 + (c.z || 0), c.y); m.rotation.y = c.spin || 0; m.visible = !(c.life < 2 && Math.floor(t * 10) % 2);
    });
    // güç kutuları
    this.syncPool(this.pus, e.powerups, b => {
      const P2 = SC.POWERUPS[b.kind], g2 = this.group('pu_', n => (n === 'pu_core' ? col(P2.color) : null));
      g2.scale.setScalar(U * 0.85); return g2;
    }, (m, b) => { const pop = easeOutBack(clamp(b.t / 0.4, 0, 1)); m.scale.setScalar(U * 0.85 * Math.max(0.01, pop)); m.position.set(b.x, 30 + Math.sin(t * 3 + b.id) * 5, b.y); m.rotation.set(t * 0.8, t * 1.3, 0); });
    // oyuncular
    const seen = new Set();
    for (const p of e.players) {
      let ch = this.players.get(p);
      if (!ch) { ch = this.makeCharacter(p); this.players.set(p, ch); }
      seen.add(p);
      if (p.escaped) {
        const k = clamp(p.escapeT / 0.7, 0, 1); ch.root.visible = k < 1;
        ch.root.position.set(lerp(p.ex, P.x, k), k * 40, lerp(p.ey, P.y, k)); ch.body.scale.setScalar(CHAR * (1 - k * 0.85)); ch.body.rotation.y += dt * 14;
        continue;
      }
      ch.root.visible = true; ch.body.scale.setScalar(CHAR);
      ch.root.position.set(p.x, 0, p.y);
      this.poseCharacter(ch, p, dt, t);
      // taç
      if (p.hasCrown) {
        if (!ch.crown) { ch.crown = this.group('crown_'); ch.crown.scale.setScalar(U * 0.75); ch.root.add(ch.crown); }
        ch.crown.visible = true; ch.crown.position.set(0, 1.5 * U * CHAR + Math.sin(t * 5) * 2, 0); ch.crown.rotation.y = t * 1.5;
      } else if (ch.crown) ch.crown.visible = false;
    }
    for (const [p, ch] of this.players) if (!seen.has(p)) { this.dyn.remove(ch.root); this.players.delete(p); }
    // yerdeki taç
    const C = e.crown;
    if (C && C.holder < 0 && !(e.elapsed < 1.5 && this.game.state === 'playing')) {
      if (!this.crownObj) { this.crownObj = this.group('crown_'); this.crownObj.scale.setScalar(U * 0.9); this.dyn.add(this.crownObj); }
      this.crownObj.visible = true; this.crownObj.position.set(C.x, 26 + Math.sin(t * 3) * 6, C.y); this.crownObj.rotation.y = t * 1.2;
    } else if (this.crownObj) this.crownObj.visible = false;
    // yerel oyuncu ışığı
    const me = e.players.find(q => q.isLocal && !q.escaped);
    if (me && this.game.state !== 'menu') { this.meLight.position.set(me.x + 30, 130, me.y + 30); this.meLight.intensity = 2.2e3; } else this.meLight.intensity = 0;
  }
  syncPool(map, list, make, upd) {
    const ids = new Set();
    for (const it of list) {
      ids.add(it.id); let m = map.get(it.id);
      if (!m) { m = make(it); map.set(it.id, m); this.dyn.add(m); }
      upd(m, it);
    }
    for (const [id, m] of map) if (!ids.has(id)) { this.dyn.remove(m); map.delete(id); }
  }
  /** Mevcut 2D zemin efektlerini (uyarılar, portal girdabı, bantlar, ışık havuzları) dokuya çizer. */
  updateFloorFx(r2d) {
    this._fxSkip = (this._fxSkip || 0) + 1;
    if (this.level === 0 && this._fxSkip % 2) return;
    const g = this.fxCv.getContext('2d'), N = this.fxCv.width, k = N / (S + RIM * 2);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N);
    g.setTransform(k, 0, 0, k, RIM * k, RIM * k);
    const saved = SC.isoP; void saved;
    r2d.drawFloorFx(g, false);
    this.fxTex.needsUpdate = true;
  }
}
function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

/* ---------------- Başlatma ---------------- */
(async () => {
  try {
    if (/[?&]3d=0/.test(location.search)) return;
    await new Promise(r => { const ck = () => (window.SonCikis && window.SonCikis.game ? r() : setTimeout(ck, 40)); ck(); });
    SC = window.SonCikis;
    const game = SC.game, r2d = game.renderer;
    const test = document.createElement('canvas');
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) return;
    const r3d = new Renderer3D(game);
    await r3d.load();
    r2d.attach3D(r3d);
    r3d.start(r2d);
    window.SonCikis.r3d = r3d;
  } catch (err) {
    console.warn('3D başlatılamadı, 2D ile devam:', err);
    const c = document.getElementById('game3d'); if (c) c.style.display = 'none';
    if (window.SonCikis) window.SonCikis.setProj(null);
  }
})();
