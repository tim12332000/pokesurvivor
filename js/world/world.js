/* ============ world.js — arena abierta infinita con obstáculos ============
 *
 * Terreno por tile, determinista (ruido de valor con semilla):
 *   floor   suelo (con manchas de tierra)
 *   wall    formaciones rocosas: bloquean a quien camina y a los proyectiles
 *   liquid  agua (ralentiza) o lava en el volcán (quema)
 *
 * Objetos del escenario (props), dibujados ordenados por Y con las entidades:
 *   tree    bloquea, indestructible (cobertura)
 *   rock    bloquea, se rompe; puede soltar experiencia, monedas o bayas
 *   chest   bloquea, se rompe; suelta un buen botín
 *   grass   hierba alta, no bloquea; se corta con cualquier ataque
 *   altar   altar de poder: al tocarlo da un poder temporal (una vez)
 *   spring  manantial: cura mientras estás encima; se agota y se recarga
 *   bigchest cofre con candado: se abre quedándote al lado unos segundos
 *   trap    trampa (veneno, pegajosa, explosiva): salta al pisarla, también
 *           con los enemigos
 *   (la lógica de los interactivos está en systems/interact.js)
 *
 * Grieta: setArena() convierte una zona lejana del mapa en una arena redonda
 * cerrada por paredes, donde se lucha contra un legendario (systems/rift.js).
 *
 * Los Pokémon voladores, los fantasma y los jefes ignoran el terreno.
 *
 * Coordenadas: (x, y) de una entidad = sus PIES, en el plano del suelo.
 * Los chunks se separan en DATOS (baratos, siempre) e IMAGEN (horneada a
 * resolución de arte y sólo para los visibles).
 */
G.World = (() => {
  const T = G.Tiles.T;                     // px de arte por tile
  const N = 16;                            // tiles por chunk
  const TS = T * G.Sprites.PX;             // tamaño de tile en mundo (32)
  const CW = N * TS;                       // tamaño de chunk en mundo (512)
  const FLOOR = 0, WALL = 1, LIQUID = 2;
  const KIND = ['floor', 'wall', 'liquid'];

  let seed = 1, biome = 0;
  let arena = null;                        // { tx, ty, r } en tiles
  let safeCenter = null;                   // { tx, ty, r } 臨時安全空地（debugStage 用）
  const data = new Map();                  // "cx,cy" -> datos del chunk
  let images = new Map();                  // "cx,cy" -> canvas horneado
  // Cambio de bioma: durante FADE segundos se funde la paleta vieja con la nueva.
  const FADE = 2.6;
  let fade = null;                         // { from, images, t }
  const MAX_IMAGES = 48, MAX_DATA = 400;
  const broken = new Set();                // props destruidos: "tx,ty"
  let nextPropId = 1;

  // ---------------- ruido ----------------

  const H = (x, y, s) => G.U.hash(x, y, s);

  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = H(xi, yi, s), b = H(xi + 1, yi, s), c = H(xi, yi + 1, s), d = H(xi + 1, yi + 1, s);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  const fbm = (x, y, s) => vnoise(x, y, s) * 0.65 + vnoise(x * 2.13 + 17, y * 2.13 - 9, s + 1) * 0.35;

  /** Terreno "puro" de un tile (sin caché). */
  function arenaDist(tx, ty) { return arena ? Math.hypot(tx - arena.tx, ty - arena.ty) : Infinity; }

  /**
   * Pasillo libre de la arena: donde aparecéis (sur) y el legendario (norte).
   * Con `clear` en el tema, además un claro donde aterriza Arceus (5 al norte).
   */
  function arenaSafe(tx, ty) {
    const lx = tx - arena.tx, ly = ty - arena.ty;
    return (Math.abs(lx) <= 2 && ly >= -6 && ly <= 5) || Math.hypot(lx, ly) < 2.5 ||
           (arena.th.clear > 0 && Math.hypot(lx, ly + 5) < arena.th.clear);
  }

  /**
   * 5 大火影場地專屬地形格局（爽感優先、無死胡同、貼合直式走位）。
   * 裂隙與審判場地（biome >= NORMAL）維持原版規則。
   */
  const STAGE_LAYOUTS = [
    // 0: 木葉演習場 — 開闊好走位，稀疏岩壁與小溪
    {
      safeR: 8, groveTh: 0.68, treeGrove: 0.032, treeOpen: 0.005, rockP: 0.013, grassTh: 0.67,
      terrain(tx, ty, ramp) {
        if (fbm(tx / 15, ty / 15, seed + 101) < 0.02 + 0.14 * ramp) return LIQUID;
        if (fbm(tx / 11, ty / 11, seed + 202) > 1 - 0.13 * ramp) return WALL;
        return FLOOR;
      }
    },
    // 1: 砂隱村 — 開闊大沙漠＋風蝕巨岩島＋環形流沙池
    {
      safeR: 8, groveTh: 0.74, treeGrove: 0.022, treeOpen: 0.004, rockP: 0.012, grassTh: 0.72,
      terrain(tx, ty, ramp) {
        if (fbm(tx / 12, ty / 12, seed + 111) < 0.03 + 0.18 * ramp) return LIQUID;
        if (fbm(tx / 13, ty / 13, seed + 211) > 1 - 0.12 * ramp) return WALL;
        return FLOOR;
      }
    },
    // 2: 霧隱村 — 碼頭石棧道格局＋成片淺潮池（寬敞好過）
    {
      safeR: 7, groveTh: 0.70, treeGrove: 0.028, treeOpen: 0.005, rockP: 0.011, grassTh: 0.66,
      terrain(tx, ty, ramp) {
        const dock = Math.abs(((tx + seed) % 16 + 16) % 16 - 8) < 2.6 || Math.abs(((ty + seed) % 16 + 16) % 16 - 8) < 2.4;
        if (!dock && ramp > 0.25 && fbm(tx / 9, ty / 9, seed + 121) < 0.34) return LIQUID;
        if (!dock && fbm(tx / 13, ty / 13, seed + 221) > 1 - 0.12 * ramp) return WALL;
        return FLOOR;
      }
    },
    // 3: 雲隱村 — 高空石台＋大片順風湧雲加速帶
    {
      safeR: 8, groveTh: 0.75, treeGrove: 0.020, treeOpen: 0.003, rockP: 0.011, grassTh: 0.69,
      terrain(tx, ty, ramp) {
        if (fbm(tx / 10, ty / 10, seed + 141) < 0.08 + 0.24 * ramp) return LIQUID;
        if (fbm(tx / 13, ty / 13, seed + 241) > 1 - 0.11 * ramp) return WALL;
        return FLOOR;
      }
    },
    // 4: 岩隱村 — 赤岩峽谷石階與寬敞赤土大道＋少量地脈熔溝
    {
      safeR: 7, groveTh: 0.72, treeGrove: 0.026, treeOpen: 0.004, rockP: 0.013, grassTh: 0.71,
      terrain(tx, ty, ramp) {
        const bx = Math.floor(tx / 4), by = Math.floor(ty / 3);
        const road = (((tx % 14) + 14) % 14) < 5 || (((ty % 14) + 14) % 14) < 5;
        if (!road && ramp > 0.3 && H(bx, by, seed + 251) < 0.14) return WALL;
        if (fbm(tx / 11, ty / 11, seed + 151) < 0.03 + 0.16 * ramp && road) return LIQUID;
        return FLOOR;
      }
    },
    // 5: 雨隱村高塔群 — 方正鋼骨牆塊與寬敞通道、散落導電積水
    {
      safeR: 7, groveTh: 0.72, treeGrove: 0.025, treeOpen: 0.004, rockP: 0.011, grassTh: 0.73,
      terrain(tx, ty, ramp) {
        const bx = Math.floor(tx / 3), by = Math.floor(ty / 3);
        const gx = ((tx % 12) + 12) % 12, gy = ((ty % 12) + 12) % 12;
        const corridor = gx < 4 || gy < 4;
        if (!corridor && ramp > 0.3 && H(bx, by, seed + 291) < 0.13) return WALL;
        if (fbm(tx / 9, ty / 9, seed + 191) < 0.04 + 0.19 * ramp && corridor) return LIQUID;
        return FLOOR;
      }
    },
    // 6: 音隱村基地 — 寬敞地底神殿廳廊＋對稱柱列與毒液槽
    {
      safeR: 7, groveTh: 0.74, treeGrove: 0.022, treeOpen: 0.004, rockP: 0.012, grassTh: 0.72,
      terrain(tx, ty, ramp) {
        const gx = ((tx % 10) + 10) % 10, gy = ((ty % 10) + 10) % 10;
        if (ramp > 0.28 && gx >= 4 && gx <= 5 && gy >= 4 && gy <= 5 && H(Math.floor(tx / 10), Math.floor(ty / 10), seed + 281) < 0.52) return WALL;
        if (fbm(tx / 10, ty / 10, seed + 181) < 0.04 + 0.18 * ramp) return LIQUID;
        return FLOOR;
      }
    },
    // 7: 死亡森林 — 巨樹掩體多、大片緩速微毒沼澤、高草茂密
    {
      safeR: 7, groveTh: 0.56, treeGrove: 0.055, treeOpen: 0.008, rockP: 0.009, grassTh: 0.60,
      terrain(tx, ty, ramp) {
        if (fbm(tx / 11, ty / 11, seed + 131) < 0.06 + 0.25 * ramp) return LIQUID;
        if (fbm(tx / 9, ty / 9, seed + 231) > 1 - 0.17 * ramp) return WALL;
        return FLOOR;
      }
    },
    // 8: 終結之谷 — 縱向 sin 波寬河道＋巨石踏腳島，超貼直式上下走位
    {
      safeR: 7, groveTh: 0.66, treeGrove: 0.035, treeOpen: 0.004, rockP: 0.010, grassTh: 0.66,
      terrain(tx, ty, ramp) {
        const riverX = Math.sin(ty * 0.085 + seed * 0.13) * 9 + 14;
        const dx = Math.abs(((tx - riverX + 24) % 48 + 48) % 48 - 24);
        const bridge = Math.abs(((ty + seed * 3) % 22 + 22) % 22 - 11) < 2.2;
        if (dx < 2.8 && !bridge && ramp > 0.25) return LIQUID;
        if (fbm(tx / 12, ty / 12, seed + 261) > 1 - 0.16 * ramp && dx > 4.2) return WALL;
        return FLOOR;
      }
    },
    // 9: 忍界大戰荒原 — 終局大開闊割草戰場，稀疏裂谷巨岩與查克拉裂縫
    {
      safeR: 9, groveTh: 0.76, treeGrove: 0.018, treeOpen: 0.003, rockP: 0.012, grassTh: 0.71,
      terrain(tx, ty, ramp) {
        if (fbm(tx / 14, ty / 14, seed + 171) < 0.03 + 0.16 * ramp) return LIQUID;
        if (fbm(tx / 12, ty / 12, seed + 271) > 1 - 0.11 * ramp) return WALL;
        return FLOOR;
      }
    }
  ];

  function terrainRaw(tx, ty) {
    const ad = arenaDist(tx, ty);
    if (ad < arena_outer()) {
      if (ad >= arena.r) return WALL;
      if (arenaSafe(tx, ty)) return FLOOR;
      const th = arena.th;
      // Columnas de 2×2 (cobertura) y charcos según el tipo de la arena.
      if (th.pillars && ad < arena.r - 2 && H(tx >> 1, ty >> 1, seed + 31 + arena.tx) < th.pillars) return WALL;
      if (th.pools && ad < arena.r - 1.5 && fbm(tx / 3.2, ty / 3.2, seed + 37 + arena.tx) < th.pools) return LIQUID;
      return FLOOR;
    }
    if (safeCenter && Math.hypot(tx - safeCenter.tx, ty - safeCenter.ty) < safeCenter.r) return FLOOR;
    const layout = !arena && biome < G.Tiles.NORMAL ? STAGE_LAYOUTS[biome] : null;
    const d = Math.hypot(tx, ty);
    const safeR = layout ? layout.safeR : 9;
    if (d < safeR) return FLOOR;                          // claro inicial
    const ramp = G.U.clamp((d - safeR) / 8, 0, 1);        // aparición suave
    if (layout) return layout.terrain(tx, ty, ramp);
    if (fbm(tx / 13, ty / 13, seed + 101) < 0.04 + 0.23 * ramp) return LIQUID;
    if (fbm(tx / 8, ty / 8, seed + 202) > 1 - 0.27 * ramp) return WALL;
    return FLOOR;
  }

  // ---------------- datos de chunk ----------------

  function chunkData(cx, cy) {
    const k = cx + ',' + cy;
    let c = data.get(k);
    if (c) return c;

    c = { cx, cy, terr: new Uint8Array(N * N),
          props: [], propAt: new Map(), liquids: [] };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const tx = cx * N + i, ty = cy * N + j;
      const t = terrainRaw(tx, ty);
      c.terr[j * N + i] = t;
      if (t === LIQUID) c.liquids.push(tx, ty);
    }
    if (data.size > MAX_DATA) data.delete(data.keys().next().value);
    data.set(k, c);
    placeProps(c);
    return c;
  }

  function terrainAt(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    const c = data.get(cx + ',' + cy) || chunkData(cx, cy);
    return c.terr[(ty - cy * N) * N + (tx - cx * N)];
  }

  const arena_outer = () => (arena ? arena.r + 7 : 0);

  function placeProps(c) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (c.terr[j * N + i] !== FLOOR) continue;
      const tx = c.cx * N + i, ty = c.cy * N + j;
      if (Math.hypot(tx, ty) < 7) continue;
      if (broken.has(tx + ',' + ty)) continue;

      // Necesita suelo alrededor para no pegarse a paredes / agua.
      let open = true;
      for (let b = -1; b <= 1 && open; b++) for (let a = -1; a <= 1; a++)
        if (terrainRaw(tx + a, ty + b) !== FLOOR) { open = false; break; }

      // Dentro de la arena: la decoración de su tipo (y nada en el pasillo).
      const ad = arenaDist(tx, ty);
      if (ad < arena_outer() + 2) {
        if (!arena || ad >= arena.r - 1.2 || arenaSafe(tx, ty)) continue;
        const pr = arena.th.props, hh = H(tx, ty, seed + 777);
        let at = null;
        if (open && hh < (pr.tree || 0)) at = 'tree';
        else if (open && hh < (pr.tree || 0) + (pr.rock || 0)) at = 'rock';
        else if (hh > 1 - (pr.grass || 0)) at = 'grass';
        if (at) { const p = makeProp(at, tx, ty); c.props.push(p); if (p.solid) c.propAt.set(tx + ',' + ty, p); }
        continue;
      }

      const h = H(tx, ty, seed + 404);
      const layout = !arena && biome < G.Tiles.NORMAL ? STAGE_LAYOUTS[biome] : null;
      const grove = fbm(tx / 10, ty / 10, seed + 505) > (layout ? layout.groveTh : 0.6);
      const rockFloor = 1 - (layout ? layout.rockP : 0.008);
      let type = null, kind = 0;
      // Interactivos (raros), lejos del claro del principio.
      const hs = H(tx, ty, seed + 909);
      if (open && Math.hypot(tx, ty) > 12 && hs < 0.0035) {
        // Add a second equally sized chest interval; preserve other interactives.
        type = hs < 0.0004 ? 'altar' : hs < 0.0008 ? 'spring' : hs < 0.0011 || hs >= 0.0032 ? 'bigchest' : 'trap';
        kind = Math.floor(H(tx, ty, seed + 910) * (type === 'altar' ? 4 : 3));
      }
      if (type) { /* ya elegido */ }
      else if (open && h < (grove ? (layout ? layout.treeGrove : 0.07) : (layout ? layout.treeOpen : 0.006))) type = 'tree';
      else if (open && h > rockFloor) type = 'rock';
      else if (open && h > rockFloor - 0.007 && h <= rockFloor && H(tx, ty, seed + 606) < 0.14) type = 'bigchest';
      else if (fbm(tx / 5, ty / 5, seed + 707) > (layout ? layout.grassTh : 0.66) && H(tx, ty, seed + 808) < 0.75) type = 'grass';
      if (!type) continue;

      const p = makeProp(type, tx, ty, kind);
      c.props.push(p);
      if (p.solid) c.propAt.set(tx + ',' + ty, p);
    }
  }

  const PROP = {
    tree:  { solid: true,  hp: Infinity, r: 13 },
    rock:  { solid: true,  hp: 34,       r: 12 },
    chest: { solid: true,  hp: 22,       r: 12 },
    grass: { solid: false, hp: 1,        r: 14 },
    altar:    { solid: true,  hp: Infinity, r: 9 },
    spring:   { solid: false, hp: Infinity, r: 22, flat: true },
    bigchest: { solid: true,  hp: Infinity, r: 14 },
    trap:     { solid: false, hp: Infinity, r: 9, flat: true }
  };
  const SPECIAL = new Set(['altar', 'spring', 'bigchest', 'trap']);

  function makeProp(type, tx, ty, kind = 0) {
    const d = PROP[type];
    return {
      id: nextPropId++, type, tx, ty, kind,
      x: tx * TS + TS / 2, y: ty * TS + TS - 4,
      r: d.r, hp: d.hp, maxHp: d.hp, solid: d.solid, flat: !!d.flat,
      destructible: d.hp !== Infinity, flash: 0,
      wiggle: H(tx, ty, 9) * 6.28,
      used: false, charge: 1, open: 0          // altar / manantial / cofre con candado
    };
  }

  // ---------------- consultas ----------------

  const tileOf = v => Math.floor(v / TS);

  function kindAt(x, y) { return KIND[terrainAt(tileOf(x), tileOf(y))]; }
  function isWall(x, y) { return terrainAt(tileOf(x), tileOf(y)) === WALL; }
  function isLiquid(x, y) { return terrainAt(tileOf(x), tileOf(y)) === LIQUID; }
  function liquidKind() { return G.Tiles.BIOMES[biome].liquid; }

  /**
   * Efecto del charco actual sobre un Pokémon de estos tipos:
   *   { slow, dmg, every, color, slide }  (dmg en % de vida máxima)
   * Los de su tipo no sufren el suyo (Fuego en lava, Veneno en veneno...).
   */
  const LIQ = {
    water: { slow: 0.6, immune: ['water'] },     // los de tipo agua nadan sin frenarse
    swamp: { slow: 0.45, immune: ['water'] },
    swamp_poison: { slow: 0.68, dmg: 0.014, flat: 1, every: 0.9, enemyDmg: 0.04, enemyFlat: 6, color: '#b876e8', nonLethal: true, immune: ['poison'] },
    quicksand: { slow: 0.72, dmg: 0.012, flat: 1, every: 1.0, enemyDmg: 0.038, enemyFlat: 5, color: '#e6c278', nonLethal: true, immune: ['ground'] },
    mist_tide: { slow: 0.80, splash: true, color: '#8ad8e8', immune: ['water'] },
    cloud_stream: { speedBoost: 1.25, splash: true, color: '#eef8ff', immune: [] },
    earth_magma: { slow: 0.82, dmg: 0.016, flat: 1, every: 0.95, enemyDmg: 0.048, enemyFlat: 8, color: '#ff8a48', nonLethal: true, immune: ['fire', 'rock'] },
    snake_venom: { slow: 0.76, dmg: 0.015, flat: 1, every: 0.95, enemyDmg: 0.045, enemyFlat: 7, color: '#b064e8', nonLethal: true, immune: ['poison'] },
    valley_water: { slow: 0.78, splash: true, color: '#9fe6ff', immune: ['water'] },
    spark_puddle: { slow: 0.82, dmg: 0.016, flat: 1, every: 1.0, enemyDmg: 0.045, enemyFlat: 8, color: '#7ee6ff', nonLethal: true, immune: ['electric', 'ground'] },
    chakra_rift: { slow: 0.85, dmg: 0.018, flat: 2, every: 0.85, enemyDmg: 0.05, enemyFlat: 9, color: '#ff78b8', nonLethal: true, immune: ['fire'] },
    lava:   { dmg: 0.06, flat: 5, every: 0.5, color: '#ff8a3d', immune: ['fire'] },
    poison: { dmg: 0.035, flat: 3, every: 0.5, color: '#c86bdc', immune: ['poison', 'steel'] },
    spark:  { dmg: 0.045, flat: 4, every: 0.7, color: '#ffe14d', immune: ['electric', 'ground'] },
    ice:    { slide: true, immune: ['ice'] }
  };
  function liquidEffect(types) {
    const e = LIQ[liquidKind()] || LIQ.water;
    if (e.immune && types && types.some(t => e.immune.includes(t))) return {};
    return e;
  }

  function propAtTile(tx, ty) {
    const cx = Math.floor(tx / N), cy = Math.floor(ty / N);
    const c = data.get(cx + ',' + cy) || chunkData(cx, cy);
    return c.propAt.get(tx + ',' + ty) || null;
  }

  /** ¿Se puede pasar por esta casilla andando? (pathing.js) */
  function walkable(tx, ty) {
    const t = terrainAt(tx, ty);
    if (t === WALL) return false;
    if (t === LIQUID && (LIQ[liquidKind()] || {}).dmg) return false;   // lava, veneno, descarga
    const p = propAtTile(tx, ty);
    return !(p && p.solid);
  }

  /** ¿Hay sitio para que algo de radio r esté aquí? */
  function isFree(x, y, r = 12, allowLiquid = false) {
    const t0x = tileOf(x - r), t1x = tileOf(x + r), t0y = tileOf(y - r), t1y = tileOf(y + r);
    for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
      const t = terrainAt(tx, ty);
      if (t === WALL || (!allowLiquid && t === LIQUID)) return false;
      const p = propAtTile(tx, ty);
      if (p && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return false;
    }
    return true;
  }

  /** Objetos destructibles (incluida la hierba) que tocan un círculo. */
  function propsInCircle(x, y, r) {
    const out = [];
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      const c = chunkData(cx, cy);
      for (const p of c.props) {
        if (!p.destructible || p.hp <= 0) continue;
        if (G.U.dist2(x, y, p.x, p.y) <= (r + p.r) ** 2) out.push(p);
      }
    }
    return out;
  }

  /** Objetos interactivos (altares, manantiales, cofres con candado, trampas) cerca. */
  function specialsNear(x, y, r) {
    const out = [];
    const c0x = Math.floor((x - r) / CW), c1x = Math.floor((x + r) / CW);
    const c0y = Math.floor((y - r) / CW), c1y = Math.floor((y + r) / CW);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      for (const p of chunkData(cx, cy).props) {
        if (SPECIAL.has(p.type) && G.U.dist2(x, y, p.x, p.y) <= (r + p.r) ** 2) out.push(p);
      }
    }
    return out;
  }

  /** Roca o cofre más cercano (para apuntar cuando no hay enemigos). */
  function nearestBreakable(x, y, r) {
    let best = null, bd = r * r;
    for (const p of propsInCircle(x, y, r)) {
      if (!p.solid) continue;
      const d = G.U.dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /**
   * Empuja un círculo fuera de paredes y objetos sólidos (deslizando).
   * Devuelve true si ha chocado con algo.
   */
  function collide(e) {
    const r = e.r;
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      const t0x = tileOf(e.x - r), t1x = tileOf(e.x + r), t0y = tileOf(e.y - r), t1y = tileOf(e.y + r);
      for (let ty = t0y; ty <= t1y; ty++) for (let tx = t0x; tx <= t1x; tx++) {
        if (terrainAt(tx, ty) === WALL) {
          // Punto más cercano de la caja del tile al centro del círculo.
          const bx0 = tx * TS, by0 = ty * TS, bx1 = bx0 + TS, by1 = by0 + TS;
          const qx = G.U.clamp(e.x, bx0, bx1), qy = G.U.clamp(e.y, by0, by1);
          let dx = e.x - qx, dy = e.y - qy;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          hit = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2);
            e.x += dx / d * (r - d); e.y += dy / d * (r - d);
          } else {
            // Centro dentro de la caja: sal por el lado más cercano.
            const l = e.x - bx0, rr = bx1 - e.x, u = e.y - by0, b = by1 - e.y;
            const m = Math.min(l, rr, u, b);
            if (m === l) e.x = bx0 - r; else if (m === rr) e.x = bx1 + r;
            else if (m === u) e.y = by0 - r; else e.y = by1 + r;
          }
        }
        const p = propAtTile(tx, ty);
        if (p && p.solid) {
          const dx = e.x - p.x, dy = e.y - p.y;
          const min = r + p.r, d2 = dx * dx + dy * dy;
          if (d2 < min * min) {
            hit = true;
            const d = Math.sqrt(d2) || 0.01;
            e.x = p.x + dx / d * min; e.y = p.y + dy / d * min;
          }
        }
      }
    }
    return hit;
  }

  /** ¿Choca un proyectil aquí? Devuelve 'wall', el prop sólido, o null. */
  function projectileBlock(x, y, r) {
    const tx = tileOf(x), ty = tileOf(y);
    if (terrainAt(tx, ty) === WALL) return 'wall';
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const p = propAtTile(tx + a, ty + b);
      if (p && p.solid && G.U.dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return p;
    }
    return null;
  }

  // Cache native terrain/prop lookup within a tile, keeping each exact sample.
  // An explicit options object uses projectileBlock as the sole blocker source,
  // matching wind paths; legacy callers retain their isWall-first contract.
  function projectilePathClear(ax, ay, bx, by, target = null, options = null) {
    const { radius = 1, spacing = 4, includeStart = true } = options || {};
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / spacing));
    const world = G.World;
    const native = world.isWall === isWall && world.projectileBlock === projectileBlock;
    let lastX, lastY, wall = false;
    const props = [];
    for (let i = includeStart ? 0 : 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n;
      if (!native) {
        if (!options && world.isWall(x, y)) return false;
        if (world.projectileBlock) {
          const p = world.projectileBlock(x, y, radius);
          if (p && p !== target) return false;
        } else if (world.isWall?.(x, y)) return false;
        continue;
      }
      const tx = tileOf(x), ty = tileOf(y);
      if (tx !== lastX || ty !== lastY) {
        lastX = tx; lastY = ty;
        wall = terrainAt(tx, ty) === WALL;
        if (wall && (!options || target !== 'wall')) return false;
        props.length = 0;
        if (!wall) {
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
            const p = propAtTile(tx + a, ty + b);
            if (p && p.solid) props.push(p);
          }
        }
      }
      if (wall) continue;
      // Preserve projectileBlock's first matching prop, including target props
      // in front of a different overlapping blocker.
      for (const p of props) {
        if (G.U.dist2(x, y, p.x, p.y) < (radius + p.r) ** 2) {
          if (p !== target) return false;
          break;
        }
      }
    }
    return true;
  }

  // ---------------- daño a objetos ----------------

  function damageProp(p, amount, color = '#fff') {
    if (!p.destructible || p.hp <= 0) return false;
    p.hp -= amount;
    p.flash = 0.08;
    if (p.type !== 'grass') G.FX.spark(p.x, p.y - 10, color, 0, -1, 3);
    if (p.hp <= 0) { destroyProp(p); return true; }
    return false;
  }

  /** Rompe el objeto de esa casilla (llega por la red en cooperativo). */
  function breakAt(tx, ty, directLevelReward = false) {
    const k = tx + ',' + ty;
    if (broken.has(k)) return;
    const c = data.get(Math.floor(tx / N) + ',' + Math.floor(ty / N));
    const p = c && c.props.find(o => o.tx === tx && o.ty === ty);
    if (p) {
      if (p.type === 'bigchest') p.directLevelReward = directLevelReward;
      destroyProp(p, true);
    } else broken.add(k);
  }

  function destroyProp(p, fromNet = false) {
    broken.add(p.tx + ',' + p.ty);
    if (G.Coop.active && !fromNet) G.Coop.propBroken(p);
    const cx = Math.floor(p.tx / N), cy = Math.floor(p.ty / N);
    const c = data.get(cx + ',' + cy);
    if (c) {
      c.props.splice(c.props.indexOf(p), 1);
      c.propAt.delete(p.tx + ',' + p.ty);
    }
    const B = G.Tiles.BIOMES[biome];
    G.Audio.sfx(p.type === 'grass' ? 'grass' : p.type === 'chest' ? 'chest' : 'break');
    if (p.type === 'grass') {
      G.FX.burst(p.x, p.y - 6, B.grass[1], 6, 70);
      const r = Math.random();
      if (r < 0.05) G.Pickups.drop('heal', p.x, p.y);
      else if (r < 0.11) G.Pickups.drop('coin', p.x, p.y, 1);
      return;
    }
    if (p.type === 'rock') {
      G.FX.burst(p.x, p.y - 10, B.rock[1], 14, 140);
      G.FX.ring(p.x, p.y - 8, 4, 26, B.rock[2], 0.3, 3);
      if (biome === 0) G.Pickups.dropXp(p.x, p.y, 4);
      const r = Math.random();
      if (r < 0.40) G.Pickups.dropXp(p.x, p.y, 6);
      if (r > 0.75) G.Pickups.drop('coin', p.x, p.y, 2);
      if (r > 0.94) G.Pickups.drop('heal', p.x + 8, p.y);
      return;
    }
    if (p.type === 'chest') {
      G.FX.burst(p.x, p.y - 10, '#f2c443', 22, 180);
      G.FX.ring(p.x, p.y - 8, 6, 46, '#f2c443', 0.45, 4);
      G.Camera.kick(0.25);
      const n = G.U.randInt(4, 7);
      for (let i = 0; i < n; i++) G.Pickups.drop('coin', p.x + G.U.rand(-14, 14), p.y + G.U.rand(-10, 10), 3);
      G.Pickups.drop(Math.random() < 0.5 ? 'heal' : 'magnet', p.x, p.y);
      G.Pickups.dropXp(p.x, p.y, 20);
      if (Math.random() < 0.08) G.Pickups.drop('item', p.x, p.y - 12, G.Items.roll());
      return;
    }
    if (p.type === 'bigchest') {
      // Botín grande: monedas, tickets y experiencia para subir un nivel.
      G.FX.burst(p.x, p.y - 12, '#f2c443', 34, 220);
      G.FX.ring(p.x, p.y - 8, 6, 80, '#f2c443', 0.6, 5);
      G.Camera.kick(0.4);
      for (let i = 0; i < 9; i++) G.Pickups.drop('coin', p.x + G.U.rand(-22, 22), p.y + G.U.rand(-14, 14), 4);
      const tk = G.U.randInt(1, 3);
      for (let i = 0; i < tk; i++) G.Pickups.drop('ticket', p.x + G.U.rand(-16, 16), p.y + G.U.rand(-10, 10), 1);
      if (Math.random() < 0.15) G.Pickups.drop('ticket10', p.x, p.y - 10, 1);
      if (Math.random() < 0.5) G.Pickups.drop('item', p.x + 14, p.y - 14, G.Items.roll());
      if (p.directLevelReward) G.Game.rewardChestLevel();
      else G.Pickups.dropXp(p.x, p.y, G.Game.levelXp());
      G.Progress.event('chest');
      return;
    }
    if (p.type === 'trap') G.Interact.trapEffect(p);
  }

  // ---------------- dibujo ----------------

  function chunkImage(cx, cy, bi = biome, cache = images) {
    const k = cx + ',' + cy;
    let img = cache.get(k);
    if (img) return img;
    const at = (tx, ty) => KIND[terrainAt(tx, ty)];
    // Campo continuo de "tierra"; tiles.js lo muestrea en rejilla y lo
    // interpola por píxel para que las manchas tengan bordes orgánicos.
    const S = 6 * G.Tiles.T;
    const dirtField = (gx, gy) => fbm(gx / S, gy / S, seed + 303);
    img = G.Tiles.paintChunk(cx, cy, N, at, dirtField, bi, seed);
    if (cache.size > MAX_IMAGES) cache.delete(cache.keys().next().value);
    cache.set(k, img);
    return img;
  }

  /** 0..1 del fundido de bioma (suavizado), o null si no hay. */
  function fadeK() { if (!fade) return null; const x = Math.min(1, fade.t / FADE); return x * x * (3 - 2 * x); }

  function visibleChunks(cam, pad = 0) {
    const out = [];
    const x0 = Math.floor((cam.left() - pad) / CW), x1 = Math.floor((cam.left() + cam.w + pad) / CW);
    const y0 = Math.floor((cam.top() - pad) / CW), y1 = Math.floor((cam.top() + cam.h + pad) / CW);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) out.push([cx, cy]);
    return out;
  }

  function drawGround(ctx, cam) {
    ctx.imageSmoothingEnabled = false;
    const k = fadeK();
    for (const [cx, cy] of visibleChunks(cam)) {
      // +1 de solape: con escalas no enteras evita juntas entre chunks.
      if (k == null) { ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1); continue; }
      // Fundido: el bioma viejo debajo y el nuevo apareciendo encima.
      ctx.drawImage(chunkImage(cx, cy, fade.from, fade.images), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = k;
      ctx.drawImage(chunkImage(cx, cy), cx * CW, cy * CW, CW + 1, CW + 1);
      ctx.globalAlpha = 1;
    }
  }

  /** Brillos animados sobre el agua / burbujas de la lava (y del veneno y la electricidad). */
  function drawLiquid(ctx, cam, t) {
    const B = G.Tiles.BIOMES[biome];
    const lava = B.liquid === 'lava' || B.liquid === 'poison' || B.liquid === 'spark';
    ctx.fillStyle = B.foam;
    const P = G.Sprites.PX;
    for (const [cx, cy] of visibleChunks(cam)) {
      const c = chunkData(cx, cy);
      for (let i = 0; i < c.liquids.length; i += 2) {
        const tx = c.liquids[i], ty = c.liquids[i + 1];
        const x = tx * TS, y = ty * TS;
        if (!cam.sees(x + TS / 2, y + TS / 2, TS)) continue;
        const ph = H(tx, ty, 77) * 6.28;
        const k = (Math.sin(t * (lava ? 2.2 : 1.6) + ph) + 1) / 2;
        ctx.globalAlpha = lava ? 0.35 + k * 0.5 : k * 0.7;
        const sx = x + Math.floor(H(tx, ty, 78) * 12 + 2) * P;
        const sy = y + Math.floor(H(tx, ty, 79) * 12 + 2) * P;
        ctx.fillRect(sx + Math.round(k * 2) * P, sy, P * (lava ? 2 : 3), P);
        if (lava && k > 0.8) ctx.fillRect(sx, sy - P * 2, P, P);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Props visibles, para mezclarlos en el orden por Y con las entidades. */
  function visibleProps(cam) {
    const out = [];
    for (const [cx, cy] of visibleChunks(cam, 60)) {
      for (const p of chunkData(cx, cy).props) if (cam.sees(p.x, p.y, 70)) out.push(p);
    }
    return out;
  }

  function drawProp(ctx, p, t, opening = 0) {
    const chest = p.type === 'chest' || p.type === 'bigchest';
    const P = G.Sprites.PX * (chest ? 1.25 : 1);
    const variant = p.type === 'grass' ? (Math.sin(t * 2.4 + p.wiggle) > 0.55 ? 1 : 0)
                  : p.type === 'rock' ? (p.hp < p.maxHp * 0.5 ? 1 : 0)
                  : p.type === 'altar' ? p.kind * 2 + (p.used ? 1 : 0)
                  : p.type === 'spring' ? (p.charge < 0.15 ? 1 : 0)
                  : p.type === 'trap' ? p.kind : 0;
    const img = G.Tiles.propSprite(biome, p.type, variant);
    const w = img.width * P, h = img.height * P;
    if (p.flat) {
      // Planos (manantial, trampa): pegados al suelo, centrados en su casilla.
      ctx.drawImage(img, Math.round(p.x - w / 2), Math.round(p.y - 8 - h / 2), w, h);
      if (p.type === 'spring' && p.charge >= 0.15 && Math.sin(t * 3 + p.wiggle) > 0.92) {
        G.FX.twinkle(p.x + G.U.rand(-20, 20), p.y - 8 + G.U.rand(-6, 6));
      }
      return;
    }
    if (p.type === 'altar' && !p.used) {
      // Halo del orbe, latiendo.
      const col = ['#ff5f6d', '#5fd4ff', '#ff8ad8', '#ffd23f'][p.kind];
      ctx.save();
      ctx.globalAlpha = 0.22 + Math.sin(t * 3 + p.wiggle) * 0.1;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y - h + 11 * P, 13, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    if (chest) {
      const calm = G.Settings.get('calm');
      const phase = t * 2 + p.x * .03 + p.y * .02;
      const bob = Math.sin(phase), pulse = (bob + 1) / 2;
      const lift = 13 + bob * (calm ? 2 : 5);
      ctx.save();
      // The shadow stays on the ground while the scroll floats above it.
      ctx.fillStyle = `rgba(0,0,0,${.24 - pulse * .06})`;
      ctx.beginPath();ctx.ellipse(p.x, p.y, p.r * (1.25 - pulse * .12), 5, 0, 0, Math.PI * 2);ctx.fill();
      ctx.strokeStyle = `rgba(255,226,128,${.35 + pulse * .18})`;
      ctx.lineWidth = 2;
      ctx.beginPath();ctx.ellipse(p.x, p.y - 1, w * .44, 7, 0, 0, Math.PI * 2);ctx.stroke();
      ctx.translate(p.x, p.y - h / 2 - lift);
      ctx.rotate(-.14 + (calm ? 0 : Math.sin(phase * .7) * .045));
      const glow = ctx.createRadialGradient(0, 0, w * .15, 0, 0, h * .7);
      glow.addColorStop(0, `rgba(255,225,132,${.2 + opening * .18})`);
      glow.addColorStop(1, 'rgba(255,225,132,0)');
      ctx.fillStyle = glow;ctx.fillRect(-h * .7, -h * .7, h * 1.4, h * 1.4);
      // Unseal into a parchment sheet rather than opening a wooden lid.
      if (opening > 0) {
        const length = w * 1.15 * opening;
        ctx.save();ctx.beginPath();ctx.rect(0, -h * .32, length, h * .64);ctx.clip();
        ctx.fillStyle = '#e8d9b2';ctx.fillRect(0, -h * .32, length, h * .64);
        ctx.strokeStyle = '#74654b';ctx.lineWidth = 2;
        ctx.strokeRect(3, -h * .28, w * 1.05, h * .56);
        ctx.fillStyle = '#38342a';ctx.textAlign = 'center';ctx.textBaseline = 'middle';
        ctx.font = `bold ${Math.round(h * .34)}px "DFKai-SB", "KaiTi", "BiauKai", serif`;
        ctx.fillText('禁', w * .67, 0);
        ctx.restore();
      }
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      // Keep brush strokes crisp at gameplay size instead of enlarging a 13px glyph.
      ctx.fillStyle = '#e5dac5';ctx.fillRect(-5 * P, -7 * P, 10 * P, 15 * P);
      ctx.fillStyle = '#211e19';ctx.textAlign = 'center';ctx.textBaseline = 'middle';
      ctx.font = `bold ${13 * P}px "DFKai-SB", "KaiTi", "BiauKai", serif`;
      ctx.fillText('禁', 0, .5 * P, 11 * P);
      // Bounded glints: no particle allocation or effects left after pickup.
      ctx.fillStyle = '#fff3b0';
      for (let i = 0; i < (calm || G.Settings.fx === 0 ? 2 : 4); i++) {
        const glint = phase + i * 1.57;
        const sx = Math.round(Math.sin(glint) * w * .65);
        const sy = Math.round(Math.cos(glint * .8) * h * .5);
        ctx.globalAlpha = .3 + .6 * Math.sin(glint) ** 2;
        ctx.fillRect(sx - 3, sy, 8, 2);ctx.fillRect(sx, sy - 3, 2, 8);
      }
      ctx.restore();
      return;
    }
    if (p.type !== 'grass') {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.1, p.r * 0.38, 0, 0, 6.2832); ctx.fill();
    }
    ctx.save();
    const x = Math.round(p.x - w / 2), y = Math.round(p.y - h + (p.type === 'grass' ? 4 : 2));
    const k = fadeK();
    if (k != null) {
      // El objeto viejo se desvanece mientras aparece el nuevo.
      const old = G.Tiles.propSprite(fade.from, p.type, variant);
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(old, Math.round(p.x - old.width * P / 2), Math.round(p.y - old.height * P + (p.type === 'grass' ? 4 : 2)), old.width * P, old.height * P);
      ctx.globalAlpha = k;
    }
    ctx.drawImage(img, x, y, w, h);
    if (p.flash > 0) { ctx.globalAlpha = 0.6; ctx.drawImage(G.Sprites.white(img), x, y, w, h); }
    ctx.restore();
  }

  function update(dt, cam) {
    if (fade && (fade.t += dt) >= FADE) fade = null;
    for (const [cx, cy] of visibleChunks(cam, 60)) {
      for (const p of chunkData(cx, cy).props) if (p.flash > 0) p.flash -= dt;
    }
  }

  // ---------------- control ----------------

  function reset(s) {
    seed = (s | 0) || 1;
    data.clear(); images.clear(); broken.clear();
    fade = null; arena = null; safeCenter = null;
  }

  function purgeFarChunks(px, py) {
    const pcx = Math.floor(px / CW), pcy = Math.floor(py / CW);
    const actors = G.Coop?.active ? G.Coop.players() : null;
    for (const k of [...data.keys()]) {
      const [cx, cy] = k.split(',').map(Number);
      let keep = Math.abs(cx - pcx) <= 2 && Math.abs(cy - pcy) <= 2;
      if (!keep && actors) {
        for (const a of actors) {
          if (Math.abs(cx - Math.floor(a.x / CW)) <= 2 && Math.abs(cy - Math.floor(a.y / CW)) <= 2) { keep = true; break; }
        }
      }
      if (!keep) { data.delete(k); images.delete(k); }
    }
  }

  /**
   * @param i           bioma (G.Tiles.ARENA y siguientes son las arenas de la grieta)
   * @param instant     sin fundido (al empezar una run)
   * @param rebuildNear 僅供開局或 debugStage 使用：重建所有 chunk 並保護玩家周圍空地
   */
  function setBiome(i, instant = false, rebuildNear = false) {
    const n = G.Tiles.BIOMES.length;
    const b = ((i % n) + n) % n;
    if (b === biome && !rebuildNear) return;
    // 換場防卡牆：一般切換保留可視區 chunk 碰撞只做貼圖漸變，清除遠距 chunk 展開新格局
    fade = instant ? null : { from: biome, images, t: 0 };
    biome = b;
    images = new Map();
    if (rebuildNear) {
      const pl = G.Game?.player;
      safeCenter = pl ? { tx: tileOf(pl.x), ty: tileOf(pl.y), r: 7 } : null;
      data.clear();
    } else if (!instant && !arena && b < G.Tiles.NORMAL) {
      const pl = G.Game?.player;
      purgeFarChunks(pl ? pl.x : 0, pl ? pl.y : 0);
    }
  }

  function stageIndex() { return !arena && biome < G.Tiles.NORMAL ? biome : -1; }

  function biomeName() { return G.Tiles.BIOMES[biome].name; }

  /** Viñeta en coordenadas de pantalla. */
  function drawVignette(ctx, w, h) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  return {
    TS, CW, reset, setBiome, biomeName, stageIndex, purgeFarChunks,
    clearGrassInCircle(x, y, r) {
      for (const p of propsInCircle(x, y, r)) {
        if (p.type !== 'grass') continue;
        broken.add(p.tx + ',' + p.ty);
        const c = data.get(Math.floor(p.tx / N) + ',' + Math.floor(p.ty / N));
        if (c) { const idx = c.props.indexOf(p); if (idx >= 0) c.props.splice(idx, 1); }
      }
    },
    liquidKind, liquidEffect, walkable,
    kindAt, isWall, isLiquid, isFree, collide, projectileBlock, projectilePathClear, propsInCircle, nearestBreakable,
    damageProp, breakAt, specialsNear, update,
    breakProp(p) { if (!broken.has(p.tx + ',' + p.ty)) destroyProp(p); },
    /** Arena de la grieta: { tx, ty, r } (en tiles) o null. */
    setArena(a) {
      arena = a;
      if (!a) return;
      a.th = G.Tiles.ARENA_THEMES[a.type] || G.Tiles.ARENA_THEMES.normal;
      // Olvida los chunks de esa zona (si se hubieran generado antes).
      const R = a.r + 9;
      for (const k of [...data.keys(), ...images.keys()]) {
        const [cx, cy] = k.split(',').map(Number);
        if (Math.abs(cx * N + N / 2 - a.tx) < R + N && Math.abs(cy * N + N / 2 - a.ty) < R + N) { data.delete(k); images.delete(k); }
      }
    },
    get arena() { return arena; }, drawGround, drawLiquid, visibleProps, drawProp, drawVignette,
    get biome() { return biome; }
  };
})();
