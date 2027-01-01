/* ============ tiles.js — pixel art del mundo, pintado en código ============
 * Todo se pinta a resolución de ARTE (16 px por tile) escribiendo en un
 * ImageData, y luego se dibuja escalado ×G.Sprites.PX sin suavizado. Así los
 * tiles comparten tamaño de píxel con los sprites de Mundo Misterioso.
 *
 * Autotiling: cada tile mira a sus 8 vecinos al pintarse (bordes de pared,
 * cara frontal, esquinas redondeadas, espuma de la orilla...).
 */
G.Tiles = (() => {
  const T = 16;                       // píxeles de arte por tile

  const BIOMES = [
    // 0: 火之國 · 木葉演習場
    { name: '木葉演習場', style: 'konoha', liquid: 'water',
      floor: ['#3f7339', '#457b3e', '#396933'], dirt: ['#8c744e', '#806946', '#967d56'],
      speck: '#2d5728', light: '#609951', flowers: ['#f2d25c', '#f2a4b8', '#eef2e2'],
      wallTop: ['#655b46', '#70654d', '#5c523e'], wallLight: '#968768', wallEdge: '#262118',
      wallFace: ['#463d2d', '#3c3426'], wallFaceDark: '#211c14',
      liq: '#3b84c8', liqDeep: '#28649e', foam: '#bde4fc', shore: '#2e582c',
      prop: 'tree', rockStyle: 'posts', grassStyle: 'leafy',
      leaf: ['#255c2b', '#327837', '#489640', '#69b555'], trunk: ['#5e3c23', '#7e5331'],
      rock: ['#6b4c30', '#8d6640', '#b08456'], grass: ['#2f682b', '#4d963e', '#7ec05a'] },
    // 1: 風之國 · 砂隱村
    { name: '砂隱村', style: 'suna', liquid: 'quicksand',
      floor: ['#b38d52', '#be985a', '#a68148'], dirt: ['#94713e', '#9f7b44', '#866536'],
      speck: '#7e5f34', light: '#d4b274', flowers: ['#f0d696', '#d97852', '#e8c47a'],
      wallTop: ['#8c6c46', '#9a784e', '#7c5e3c'], wallLight: '#c4a06c', wallEdge: '#362614',
      wallFace: ['#634a2e', '#553e26'], wallFaceDark: '#2e2012',
      liq: '#c89b48', liqDeep: '#9e742e', foam: '#f4df9e', shore: '#6e5128',
      prop: 'sand_pillar', rockStyle: 'sand_urn', grassStyle: 'desert_thorn',
      leaf: ['#a8804a', '#c4985a', '#dab476', '#f0d29c'], trunk: ['#735432', '#946e42'],
      rock: ['#8a663c', '#b08652', '#d4a870'], grass: ['#786332', '#997c3e', '#bea058'] },
    // 2: 水之國 · 霧隱村
    { name: '霧隱村', style: 'kiri', liquid: 'mist_tide',
      floor: ['#38505c', '#405a68', '#314651'], dirt: ['#4f463c', '#594f44', '#463d34'],
      speck: '#22333c', light: '#648494', flowers: ['#9ee8f0', '#6ab8c8', '#d4e8ee'],
      wallTop: ['#2d404a', '#354b57', '#26363f'], wallLight: '#688a9c', wallEdge: '#10181d',
      wallFace: ['#1e2d36', '#18242b'], wallFaceDark: '#0d1418',
      liq: '#266c80', liqDeep: '#194d5e', foam: '#bceef8', shore: '#20323a',
      prop: 'mist_lantern', rockStyle: 'dock_crate', grassStyle: 'sea_reed',
      leaf: ['#2a5864', '#3b7382', '#5290a0', '#86c2d0'], trunk: ['#423a32', '#5e5042'],
      rock: ['#524132', '#735b44', '#9a7b5c'], grass: ['#254f50', '#397370', '#62a09a'] },
    // 3: 雷之國 · 雲隱村
    { name: '雲隱村', style: 'kumo', liquid: 'cloud_stream',
      floor: ['#546273', '#5c6c7f', '#4b5868'], dirt: ['#6f7d8f', '#78889c', '#647182'],
      speck: '#36414f', light: '#8ca0b5', flowers: ['#ffe070', '#a8e4ff', '#f0f8ff'],
      wallTop: ['#3a485e', '#44546e', '#323e52'], wallLight: '#8ea8cc', wallEdge: '#141a24',
      wallFace: ['#273142', '#202836'], wallFaceDark: '#121822',
      liq: '#a8cbe6', liqDeep: '#7ba6cc', foam: '#ffffff', shore: '#465870',
      prop: 'cloud_monolith', rockStyle: 'thunder_block', grassStyle: 'alpine_grass',
      leaf: ['#4a6380', '#6482a3', '#8caad0', '#d0e6ff'], trunk: ['#3a4a62', '#526888'],
      rock: ['#445468', '#60748f', '#8aa2c0'], grass: ['#3b6358', '#528776', '#7eb5a2'] },
    // 4: 土之國 · 岩隱村
    { name: '岩隱村', style: 'iwa', liquid: 'earth_magma',
      floor: ['#845843', '#8f6049', '#774e3b'], dirt: ['#694436', '#734b3c', '#5c3b2e'],
      speck: '#523428', light: '#b58064', flowers: ['#f0a85c', '#ffd078', '#d6744c'],
      wallTop: ['#5f362c', '#6e4034', '#522e26'], wallLight: '#a66250', wallEdge: '#24120e',
      wallFace: ['#42241d', '#361d17'], wallFaceDark: '#1c0f0b',
      liq: '#cf5224', liqDeep: '#993314', foam: '#ffd478', shore: '#47251d',
      prop: 'earth_pillar', rockStyle: 'clay_ore', grassStyle: 'red_scrub',
      leaf: ['#6b3e30', '#8a503e', '#ad6a54', '#d48e74'], trunk: ['#54332a', '#75483a'],
      rock: ['#5f4c44', '#856b60', '#b89686'], grass: ['#664830', '#8a6242', '#b58458'] },
    // 5: 雨之國 · 雨隱村高塔群
    { name: '雨隱村高塔群', style: 'ame', liquid: 'spark_puddle',
      floor: ['#454e5a', '#4c5664', '#3e4651'], dirt: ['#363e49', '#3c4551', '#303741'],
      speck: '#293039', light: '#687687', flowers: ['#6eb8e8', '#90d4ff', '#d06262'],
      wallTop: ['#2c3542', '#343f4f', '#242c37'], wallLight: '#748ea8', wallEdge: '#11161d',
      wallFace: ['#1e2530', '#181f29'], wallFaceDark: '#0d1118',
      liq: '#2b5d8a', liqDeep: '#1d4166', foam: '#9fe6ff', shore: '#252f3a',
      prop: 'steel_tower', rockStyle: 'junction_box', grassStyle: 'cables',
      leaf: ['#3e4e62', '#52667e', '#6d85a0', '#9ab4cf'], trunk: ['#252e3a', '#3a485a'],
      rock: ['#3d4856', '#566478', '#7e8fa6'], grass: ['#384352', '#526278', '#7b92ad'] },
    // 6: 田之國 · 音隱村基地
    { name: '音隱村基地', style: 'oto', liquid: 'snake_venom',
      floor: ['#3d334a', '#463a54', '#352c40'], dirt: ['#2e2638', '#352c40', '#272030'],
      speck: '#201829', light: '#6c5a82', flowers: ['#c278f0', '#86e09e', '#e0a8ff'],
      wallTop: ['#261e30', '#30263d', '#1e1726'], wallLight: '#765e94', wallEdge: '#0f0a14',
      wallFace: ['#1a1321', '#140e1a'], wallFaceDark: '#0a070d',
      liq: '#6f3694', liqDeep: '#4c2069', foam: '#d296ff', shore: '#251a30',
      prop: 'snake_pillar', rockStyle: 'seal_jar', grassStyle: 'curse_vine',
      leaf: ['#422d57', '#5c3f78', '#7b589e', '#ad86d4'], trunk: ['#2c2236', '#423352'],
      rock: ['#3b3246', '#544663', '#7d6994'], grass: ['#322b44', '#4d3f68', '#7c64a6'] },
    // 7: 死亡森林（第 44 演習場）
    { name: '死亡森林', style: 'forest44', liquid: 'swamp_poison',
      floor: ['#2d5733', '#336039', '#274c2d'], dirt: ['#49543c', '#404a34', '#525e43'],
      speck: '#1f3e24', light: '#477a4d', flowers: ['#b37ce0', '#d6c65a', '#7cd6a8'],
      wallTop: ['#3d4536', '#464f3e', '#343b2e'], wallLight: '#68785a', wallEdge: '#171c14',
      wallFace: ['#2a3025', '#23281e'], wallFaceDark: '#12150f',
      liq: '#684086', liqDeep: '#4a2a64', foam: '#b884e0', shore: '#243528',
      prop: 'giant_tree', rockStyle: 'moss_rock', grassStyle: 'thorn',
      leaf: ['#183c20', '#24522d', '#346e3c', '#4f8f52'], trunk: ['#3a291d', '#543c29'],
      rock: ['#4a5248', '#626d60', '#82907e'], grass: ['#204628', '#336a3c', '#589458'] },
    // 8: 終結之谷
    { name: '終結之谷', style: 'valley', liquid: 'valley_water',
      floor: ['#52626d', '#5a6b77', '#495863'], dirt: ['#3e4c56', '#455460', '#37444d'],
      speck: '#36434c', light: '#768996', flowers: ['#c8e4f0', '#96c8e0', '#b4d68c'],
      wallTop: ['#4c5661', '#56616d', '#434c56'], wallLight: '#7f8e9e', wallEdge: '#1d2228',
      wallFace: ['#323942', '#2b313a'], wallFaceDark: '#181c22',
      liq: '#2564a8', liqDeep: '#1b4a82', foam: '#c8ecff', shore: '#2f3d47',
      prop: 'cliff_pillar', rockStyle: 'ruin_pillar', grassStyle: 'reed',
      leaf: ['#35584a', '#48735e', '#5e8e74', '#86b596'], trunk: ['#434c56', '#5e6a78'],
      rock: ['#4e5864', '#697685', '#8e9cad'], grass: ['#3b5a4d', '#57826e', '#86b09a'] },
    // 9: 忍界大戰荒原
    { name: '忍界大戰荒原', style: 'war', liquid: 'chakra_rift',
      floor: ['#664c3d', '#6f5342', '#5c4436'], dirt: ['#473832', '#4f3f38', '#3f312c'],
      speck: '#3d2c23', light: '#8b6a55', flowers: ['#e68854', '#c95c8c', '#b89678'],
      wallTop: ['#452e2d', '#503635', '#3b2626'], wallLight: '#8c544b', wallEdge: '#191010',
      wallFace: ['#2e1d1d', '#261717'], wallFaceDark: '#120b0b',
      liq: '#9e3268', liqDeep: '#631c44', foam: '#ff9ad0', shore: '#382226',
      prop: 'shinju_root', rockStyle: 'blade_rock', grassStyle: 'ash_banner',
      leaf: ['#4e3c4c', '#6b5368', '#8c7288', '#b59cb0'], trunk: ['#4e4542', '#706560'],
      rock: ['#4e4342', '#6e5e5c', '#988580'], grass: ['#5e453b', '#87624f', '#b58464'] },
  ];
  const NORMAL = 10;                  // 10 大火影忍村與名場景巡迴數量
  const ARENA = 10;                   // 裂隙與審判場地從索引 10 起算

  // ---------------- arenas de la grieta ----------------
  /*
   * Cada tipo tiene su arena: paleta, terreno y clima.
   *   liquid   charcos: water (frena) · swamp (frena más) · lava (quema) ·
   *            poison (envenena) · spark (descarga) · ice (resbala)
   *   pools    cuánto terreno es charco (0 = ninguno)
   *   pillars  probabilidad de una columna 2×2 (cobertura) por bloque
   *   props    densidad de árboles / rocas / hierba
   *   weather  clima que trae (ver systems/weather.js) o null
   */
  const ARENA_THEMES = {
    normal:   { name: 'Pradera Eterna', floor: '#6f8a4f', wall: '#8a7f6a', liquid: 'water', liq: '#4f8fd0', prop: 'tree',
                leaf: '#5aa04a', trunk: '#6b4a2a', flowers: ['#f4d65c', '#ffffff', '#f39ac0'], grass: '#5a9a40', rock: '#8a8a8a',
                pools: 0, pillars: 0.035, props: { tree: 0.025, grass: 0.05 }, weather: null },
    fire:     { name: 'Volcán Ígneo', floor: '#5b3a2e', wall: '#3a2826', liquid: 'lava', liq: '#e45a1f', foam: '#ffd46a', prop: 'dead',
                leaf: '#5e4a3c', trunk: '#3a2e27', flowers: ['#ff8d3d', '#ffc45e', '#e06a4a'], grass: '#94693a', rock: '#6a605b',
                pools: 0.31, pillars: 0.03, props: { tree: 0.01 }, weather: 'sun' },
    water:    { name: 'Gruta Marina', floor: '#3c6a80', wall: '#2a4660', liquid: 'water', liq: '#2f86d6', foam: '#bfeaff', prop: 'crystal',
                leaf: '#5fd0e8', trunk: '#2a4a78', flowers: ['#ff9ec4', '#7ef0d0', '#ffffff'], grass: '#3f8a9a', rock: '#5d7a90',
                pools: 0.33, pillars: 0.02, props: { tree: 0.015 }, weather: 'rain' },
    grass:    { name: 'Selva Esmeralda', floor: '#3a7a32', wall: '#4a6a36', liquid: 'swamp', liq: '#4f6b2a', foam: '#9ac25a', prop: 'tree',
                leaf: '#3f9a3a', trunk: '#5b3b22', flowers: ['#f4d65c', '#ff8ad8', '#ffffff'], grass: '#4caa3f', rock: '#6a7a5a',
                pools: 0.22, pillars: 0, props: { tree: 0.05, grass: 0.12 }, weather: null },
    electric: { name: 'Central Voltio', floor: '#4a4840', wall: '#3a3a48', liquid: 'spark', liq: '#e8c020', foam: '#fff6c0', prop: 'crystal',
                leaf: '#ffd23f', trunk: '#5a5030', flowers: ['#ffe14d', '#ffffff', '#7fd0ff'], grass: '#8a8a40', rock: '#70707a',
                pools: 0.28, pillars: 0.04, props: { tree: 0.01 }, weather: 'rain' },
    ice:      { name: 'Glaciar Eterno', floor: '#b8cfe0', wall: '#7f9fc0', liquid: 'ice', liq: '#9fd8f0', foam: '#ffffff', prop: 'crystal',
                leaf: '#bfe8ff', trunk: '#6f8fb0', flowers: ['#ffffff', '#9fe0ff', '#d8f1ff'], grass: '#9fc0d8', rock: '#8fa8c0',
                pools: 0.36, pillars: 0.02, props: { tree: 0.02 }, weather: 'snow' },
    fighting: { name: 'Dojo Ancestral', floor: '#8a6a46', wall: '#5e4232', liquid: 'water', liq: '#4f8fd0', prop: 'tree',
                leaf: '#4f8a3a', trunk: '#5b3b22', flowers: ['#ff5f6d', '#f4d65c', '#ffffff'], grass: '#6a8a40', rock: '#8a7a6a',
                pools: 0, pillars: 0.075, props: { tree: 0.008 }, weather: null },
    poison:   { name: 'Ciénaga Tóxica', floor: '#46384f', wall: '#33263f', liquid: 'poison', liq: '#9a4fc0', foam: '#e0a6ff', prop: 'dead',
                leaf: '#5a4a6a', trunk: '#3a2f45', flowers: ['#c86bdc', '#8bd94a', '#e0a6ff'], grass: '#6a5a8a', rock: '#5a4f6a',
                pools: 0.31, pillars: 0.015, props: { tree: 0.02 }, weather: null },
    ground:   { name: 'Desierto Rojo', floor: '#b08a52', wall: '#8a5e34', liquid: 'swamp', liq: '#9a7a48', foam: '#d6b98a', prop: 'dead',
                leaf: '#8a6a40', trunk: '#6a4a2a', flowers: ['#e06a4a', '#f4d65c', '#ffffff'], grass: '#b0904a', rock: '#9a7a5a',
                pools: 0.25, pillars: 0.04, props: { tree: 0.01, rock: 0.015 }, weather: 'sand' },
    flying:   { name: 'Pico Celeste', floor: '#9fb8d8', wall: '#dfe8f4', liquid: 'water', liq: '#7fb8ff', prop: 'tree',
                leaf: '#e8f2ff', trunk: '#9aa8c0', flowers: ['#ffffff', '#ffe14d', '#bfe0ff'], grass: '#b8d0e8', rock: '#c0ccdc',
                pools: 0, pillars: 0.02, props: { tree: 0.025 }, weather: null },
    psychic:  { name: 'Templo Mental', floor: '#5e4470', wall: '#3e2a55', liquid: 'water', liq: '#8a5ad0', prop: 'crystal',
                leaf: '#ff8ad8', trunk: '#5a3a7a', flowers: ['#ff8ad8', '#c9a6ff', '#ffffff'], grass: '#8a5a9a', rock: '#7a6a8a',
                pools: 0, pillars: 0.045, props: { tree: 0.02 }, weather: null },
    bug:      { name: 'Bosque Colmena', floor: '#5a6a2a', wall: '#5e4a26', liquid: 'swamp', liq: '#6a7a2a', foam: '#c4d65a', prop: 'tree',
                leaf: '#8aaa30', trunk: '#5b3b22', flowers: ['#f4d65c', '#ffffff', '#c4d65a'], grass: '#8aaa30', rock: '#7a7a5a',
                pools: 0.2, pillars: 0, props: { tree: 0.04, grass: 0.12 }, weather: null },
    rock:     { name: 'Cantera Antigua', floor: '#7a6a58', wall: '#55473a', liquid: 'water', liq: '#4f8fd0', prop: 'dead',
                leaf: '#6a5a4a', trunk: '#4a3e32', flowers: ['#c9b28a', '#ffffff', '#a89070'], grass: '#8a7a5a', rock: '#8a7a6a',
                pools: 0, pillars: 0.08, props: { rock: 0.03 }, weather: 'sand' },
    ghost:    { name: 'Cementerio Sombrío', floor: '#383447', wall: '#24202e', liquid: 'water', liq: '#3a3a6a', prop: 'dead',
                leaf: '#4a4060', trunk: '#2e2838', flowers: ['#9a8ad0', '#5fe0c0', '#c9cfdc'], grass: '#4a4a60', rock: '#5a5670',
                pools: 0, pillars: 0.03, props: { tree: 0.03 }, weather: 'fog' },
    dragon:   { name: 'Santuario Dragón', floor: '#363a5e', wall: '#24264a', liquid: 'lava', liq: '#7b5cff', foam: '#c9a6ff', prop: 'crystal',
                leaf: '#7b5cff', trunk: '#2a2a5a', flowers: ['#7b5cff', '#ffd23f', '#ffffff'], grass: '#4a4a8a', rock: '#5a5a8a',
                pools: 0.22, pillars: 0.04, props: { tree: 0.015 }, weather: null },
    dark:     { name: 'Callejón Oscuro', floor: '#2c282e', wall: '#1c181f', liquid: 'water', liq: '#2a2a3a', prop: 'dead',
                leaf: '#3a3040', trunk: '#241e28', flowers: ['#ff5f6d', '#6b5c52', '#9a8a9a'], grass: '#3a343a', rock: '#4a444a',
                pools: 0, pillars: 0.05, props: { tree: 0.02 }, weather: null },
    steel:    { name: 'Fortaleza de Acero', floor: '#6d7888', wall: '#465060', liquid: 'water', liq: '#4f8fd0', prop: 'crystal',
                leaf: '#c9d2de', trunk: '#5d6773', flowers: ['#c9d2de', '#ffd23f', '#ffffff'], grass: '#8a96a6', rock: '#9aa6b5',
                pools: 0, pillars: 0.08, props: { tree: 0.01 }, weather: null },
    fairy:    { name: 'Bosque Encantado', floor: '#4f7f5a', wall: '#7a5a8a', liquid: 'water', liq: '#8fd8ff', foam: '#ffe0f4', prop: 'tree',
                leaf: '#e08ad0', trunk: '#6b4a5a', flowers: ['#ff8ad8', '#ffffff', '#c9a6ff'], grass: '#c48ad8', rock: '#9a8aa8',
                pools: 0.16, pillars: 0, props: { tree: 0.05, grass: 0.1 }, weather: null },
    // La arena de Arceus al minuto 30 (systems/judgment.js): ceniza, ruinas y
    // árboles muertos, con un claro donde aterriza (clear). No es de ninguna grieta.
    judgment: { name: 'Ruinas del Juicio', floor: '#4a4240', wall: '#2e2829', liquid: 'lava', liq: '#e8a82a', foam: '#fff1b8', prop: 'dead',
                leaf: '#3e3633', trunk: '#2a2321', flowers: ['#8a7f76', '#e8a82a', '#5a514c'], grass: '#5e544c', rock: '#6a625c',
                pools: 0, pillars: 0.03, props: { tree: 0.012, rock: 0.02 }, weather: null, clear: 4.5 }
  };
  const ARENA_TYPES = Object.keys(ARENA_THEMES);

  /** Aclara (k>0) u oscurece (k<0) un color. */
  function shade(hex, k) {
    const c = rgb(hex).map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
    return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  /** Paleta completa de bioma a partir de los pocos colores de una arena. */
  function arenaBiome(th) {
    const f = th.floor, w = th.wall, L = th.liq;
    return {
      name: 'Grieta · ' + th.name, liquid: th.liquid,
      floor: [f, shade(f, 0.05), shade(f, -0.06)], dirt: [shade(f, -0.16), shade(f, -0.12), shade(f, -0.2)],
      speck: shade(f, -0.25), light: shade(f, 0.22), flowers: th.flowers,
      wallTop: [w, shade(w, 0.07), shade(w, -0.07)], wallLight: shade(w, 0.32), wallEdge: shade(w, -0.7),
      wallFace: [shade(w, -0.3), shade(w, -0.38)], wallFaceDark: shade(w, -0.55),
      liq: L, liqDeep: shade(L, -0.22), foam: th.foam || shade(L, 0.55), shore: shade(f, -0.32),
      prop: th.prop, leaf: [shade(th.leaf, -0.35), shade(th.leaf, -0.15), th.leaf, shade(th.leaf, 0.3)],
      trunk: [shade(th.trunk, -0.2), th.trunk],
      rock: [shade(th.rock, -0.2), th.rock, shade(th.rock, 0.22)],
      grass: [shade(th.grass, -0.28), th.grass, shade(th.grass, 0.28)]
    };
  }
  for (const t of ARENA_TYPES) BIOMES.push(arenaBiome(ARENA_THEMES[t]));
  BIOMES[ARENA + ARENA_TYPES.indexOf('judgment')].name = ARENA_THEMES.judgment.name;

  // ---------------- utilidades de color / píxel ----------------

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // Empaquetado ABGR (little-endian) para escribir de golpe en un Uint32Array.
  function pack(hex, a = 255) {
    const [r, g, b] = rgb(hex);
    return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  /** Mezcla dos colores hex y devuelve el empaquetado. */
  function mixPack(h1, h2, t) {
    const a = rgb(h1), b = rgb(h2);
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  }

  /** Lienzo de píxeles: set(x,y,color) y canvas() al final. */
  function Pix(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    const img = c.createImageData(w, h);
    const buf = new Uint32Array(img.data.buffer);
    return {
      w, h,
      set(x, y, col) { if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = col; },
      get(x, y) { return buf[y * w + x]; },
      canvas() { c.putImageData(img, 0, 0); return cv; }
    };
  }

  const H = (x, y, s) => G.U.hash(x, y, s);

  // ---------------- chunk de suelo ----------------

  /**
   * Pinta un chunk de n×n tiles. `at(tx,ty)` devuelve el tipo de terreno
   * global ('floor' | 'wall' | 'liquid'), así el autotiling ve más allá del
   * borde del chunk.
   */
  /**
   * Máscara de tierra del chunk a resolución de píxel (más una fila por
   * arriba para detectar bordes). El ruido se evalúa cada 4 px y se interpola:
   * ~30 veces menos llamadas que evaluarlo píxel a píxel.
   */
  function dirtMask(gx0, gy0, W, field, seed) {
    const S = 4, gw = W / S + 3;
    const grid = new Float32Array(gw * gw);
    for (let j = 0; j < gw; j++) for (let i = 0; i < gw; i++)
      grid[j * gw + i] = field(gx0 + (i - 1) * S, gy0 + (j - 1) * S);
    const mask = new Uint8Array(W * (W + 1));
    for (let y = -1; y < W; y++) {
      const fy = (y + S) / S, j = Math.floor(fy), v = fy - j;
      for (let x = 0; x < W; x++) {
        const fx = (x + S) / S, i = Math.floor(fx), u = fx - i;
        const a = grid[j * gw + i], b = grid[j * gw + i + 1];
        const c = grid[(j + 1) * gw + i], d = grid[(j + 1) * gw + i + 1];
        let val = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
        val += (H((gx0 + x) >> 1, (gy0 + y) >> 1, seed + 9) - 0.5) * 0.05;
        mask[(y + 1) * W + x] = val > 0.64 ? 1 : 0;
      }
    }
    // dirtAt(x, y) en coordenadas locales del chunk (y puede ser -1).
    return (x, y) => mask[(y + 1) * W + x] === 1;
  }

  function paintChunk(cx, cy, n, at, dirtField, bi, seed = 0) {
    const B = BIOMES[bi];
    const P = Pix(n * T, n * T);
    const C = {};
    for (const k of ['floor', 'dirt', 'wallTop', 'wallFace', 'flowers', 'grass'])
      C[k] = B[k].map(h => pack(h));
    for (const k of ['speck', 'light', 'wallLight', 'wallEdge', 'wallFaceDark', 'liq', 'liqDeep', 'foam', 'shore'])
      C[k] = pack(B[k]);
    C.liqLight = mixPack(B.liq, B.foam, 0.28);

    const tx0 = cx * n, ty0 = cy * n;
    const dirtAt = dirtMask(tx0 * T, ty0 * T, n * T, dirtField, seed);

    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const tx = tx0 + i, ty = ty0 + j;
        const ox = i * T, oy = j * T;
        const kind = at(tx, ty);

        // 1) Suelo bajo todo (las esquinas redondeadas de las paredes lo dejan ver).
        paintFloor(P, C, ox, oy, tx, ty, dirtAt, at, B.style);

        if (kind === 'wall') paintWall(P, C, ox, oy, tx, ty, at, B.style);
        else if (kind === 'liquid') paintLiquid(P, C, ox, oy, tx, ty, at);
      }
    }
    return P.canvas();
  }

  function paintFloor(P, C, ox, oy, tx, ty, dirtAt, at, style) {
    let dirtCount = 0;
    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        const gx = tx * T + x, gy = ty * T + y;
        const lx = ox + x, ly = oy + y;           // coordenadas locales del chunk
        const dirt = dirtAt(lx, ly);
        if (dirt) dirtCount++;
        const pal = dirt ? C.dirt : C.floor;
        // Tono por ruido suave + tramado por píxel.
        const band = H(gx >> 3, gy >> 3, 11) * 0.7 + H(gx, gy, 12) * 0.5;
        let col = pal[Math.min(pal.length - 1, Math.floor(band * pal.length / 1.2))];
        const r = H(gx, gy, 13);
        if (r < 0.035) col = C.speck;
        else if (r > 0.985) col = C.light;
        // Borde de la tierra: labio oscuro arriba, hierba que la invade abajo.
        if (dirt && !dirtAt(lx, ly - 1)) col = C.speck;
        else if (!dirt && dirtAt(lx, ly - 1) && r < 0.5) col = C.light;

        // 專屬場地地磚微紋理（保持低對比，不搶角色與忍術可讀性）
        if (style === 'ame') {
          if (x === 0 || y === 0) col = H(gx, gy, 19) < 0.75 ? C.speck : col;
          else if ((x === 2 && y === 2) || (x === T - 3 && y === 2) || (x === 2 && y === T - 3) || (x === T - 3 && y === T - 3)) col = C.light;
          else if (dirt && (x % 4 === 0) && (y % 2 === 0)) col = C.speck;
        } else if (style === 'valley') {
          if (y % 5 === 0 && H(gx >> 2, gy, 27) < 0.35) col = C.speck;
          else if (y % 7 === 3 && H(gx >> 2, gy, 28) > 0.8) col = C.light;
        } else if (style === 'konoha' && dirt) {
          if (((x + y + (tx * 3)) % 6 === 0) && H(gx >> 1, gy >> 1, 29) < 0.45) col = C.light;
        } else if (style === 'forest44' && !dirt) {
          if (H(gx >> 1, gy >> 1, 30) < 0.04) col = C.speck;
        } else if (style === 'suna') {
          const wave = Math.sin(gy * 0.14 + Math.sin(gx * 0.06) * 2.2);
          if (wave > 0.90 && H(gx >> 1, gy, 32) < 0.55) col = C.light;
          else if (wave < -0.92 && H(gx >> 1, gy, 33) < 0.45) col = C.speck;
        } else if (style === 'kiri') {
          if (dirt && (y % 4 === 0)) col = C.speck;
          else if (!dirt && (x === 0 || y === 0) && H(gx, gy, 33) < 0.55) col = C.speck;
        } else if (style === 'kumo') {
          if ((y === 0 || (x === 0 && (ty % 2 === 0)) || (x === 8 && (ty % 2 === 1))) && H(gx, gy, 34) < 0.65) col = C.speck;
        } else if (style === 'iwa') {
          if (y % 6 === 0 && H(gx >> 2, gy, 36) < 0.45) col = C.speck;
          else if (y % 6 === 2 && H(gx >> 2, gy, 37) > 0.82) col = C.light;
        } else if (style === 'oto') {
          if (x === 0 || y === 0) col = H(gx, gy, 38) < 0.72 ? C.speck : col;
          else if ((x === 7 || x === 8) && (y === 7 || y === 8) && H(tx, ty, 39) < 0.28) col = C.light;
        }

        P.set(ox + x, oy + y, col);
      }
    }
    const dirt = dirtCount > T * T / 2;
    // Sombra de contacto bajo las paredes que hay justo al norte.
    if (at(tx, ty - 1) === 'wall') {
      for (let x = 0; x < T; x++) { P.set(ox + x, oy, C.wallFaceDark); if ((x + ty) % 2) P.set(ox + x, oy + 1, C.speck); }
    }

    // 忍界大戰荒原：稀疏低對比龜裂紋
    if (style === 'war' && H(tx, ty, 35) < 0.32) {
      let cx = ox + 3 + Math.floor(H(tx, ty, 36) * 8);
      let cy = oy + 2 + Math.floor(H(tx, ty, 37) * 5);
      const steps = 6 + Math.floor(H(tx, ty, 38) * 5);
      for (let s = 0; s < steps; s++) {
        if (cx >= ox + 1 && cx < ox + T - 1 && cy >= oy + 1 && cy < oy + T - 1) {
          P.set(cx, cy, C.speck);
          if (s === 3 && H(tx, ty, 39) < 0.5) P.set(cx + 1, cy - 1, C.speck);
        }
        cx += H(tx + s, ty, 40) < 0.5 ? 1 : -1;
        cy += H(tx, ty + s, 41) < 0.72 ? 1 : 0;
      }
    }

    // Detalles: matojo, piedrecita o flor.
    const d = H(tx, ty, 14);
    const dx = ox + 3 + Math.floor(H(tx, ty, 15) * 10), dy = oy + 4 + Math.floor(H(tx, ty, 16) * 9);
    if (style === 'ame') {
      if (d < 0.14) {
        P.set(dx, dy, C.light); P.set(dx + 1, dy, C.light);
        P.set(dx, dy + 1, C.speck); P.set(dx + 1, dy + 1, C.speck);
      } else if (d < 0.19) {
        const fc = C.flowers[Math.floor(H(tx, ty, 17) * C.flowers.length)];
        P.set(dx, dy, fc); P.set(dx + 1, dy, C.speck);
      }
      return;
    }
    if (dirt) {
      if (style === 'konoha' && d < 0.16) {
        P.set(dx, dy, C.flowers[0]); P.set(dx + 1, dy, C.light);
      } else if (style === 'war' && d < 0.12) {
        P.set(dx, dy, C.flowers[0]); P.set(dx, dy + 1, C.speck);
      } else if (d < 0.22) {
        P.set(dx, dy, C.light); P.set(dx + 1, dy, C.light); P.set(dx, dy + 1, C.speck); P.set(dx + 1, dy + 1, C.speck);
      }
      return;
    }
    if (d < 0.18) {                         // matojo
      P.set(dx, dy, C.light); P.set(dx - 1, dy - 1, C.light); P.set(dx + 1, dy - 1, C.light);
      P.set(dx, dy - 2, C.light); P.set(dx, dy + 1, C.speck);
    } else if (d < 0.26) {                  // flor / 蘑菇 / 餘燼
      const fc = C.flowers[Math.floor(H(tx, ty, 17) * C.flowers.length)];
      P.set(dx, dy - 1, fc); P.set(dx - 1, dy, fc); P.set(dx + 1, dy, fc); P.set(dx, dy + 1, fc);
      P.set(dx, dy, C.light);
    } else if (d < 0.32) {                  // piedrecita
      P.set(dx, dy, C.light); P.set(dx + 1, dy, C.light); P.set(dx, dy + 1, C.speck); P.set(dx + 1, dy + 1, C.speck);
    }
  }

  function paintWall(P, C, ox, oy, tx, ty, at, style) {
    const W = (x, y) => at(x, y) === 'wall';
    const n = W(tx, ty - 1), s = W(tx, ty + 1), w = W(tx - 1, ty), e = W(tx + 1, ty);
    const FACE = s ? 0 : 6;                 // filas de cara frontal visibles

    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        // 雨隱村與音隱基地採用方正建築牆角，其他場地維持自然圓角
        if (style !== 'ame' && style !== 'oto' && style !== 'iwa') {
          if (!n && !w && x + y < 3) continue;
          if (!n && !e && (T - 1 - x) + y < 3) continue;
          if (!s && !w && x + (T - 1 - y) < 2) continue;
          if (!s && !e && (T - 1 - x) + (T - 1 - y) < 2) continue;
        }

        const gx = tx * T + x, gy = ty * T + y;
        let col;
        if (y >= T - FACE) {
          // Cara frontal: vetas verticales y base oscura.
          const fy = y - (T - FACE);
          col = C.wallFace[(x + (H(gx, 0, 21) < 0.5 ? 0 : 1)) % 3 === 0 ? 1 : 0];
          if (style === 'ame' && (x % 4 === 0)) col = C.wallFaceDark;
          if (fy === 0) col = C.wallEdge;
          else if (y === T - 1) col = C.wallFaceDark;
          else if (H(gx, gy, 22) < 0.08) col = C.wallFaceDark;
        } else {
          // Cara superior con tramado.
          col = C.wallTop[Math.floor(H(gx >> 1, gy >> 1, 23) * 2.2 + H(gx, gy, 24) * 0.8) % C.wallTop.length];
          if (style === 'ame' && (x % 8 === 0 || y % 8 === 0)) col = C.wallFaceDark;
          else if (H(gx, gy, 25) < 0.05) col = C.wallLight;
          // Bordes: luz al norte, contorno oscuro a los lados.
          if (!n && y === 0) col = C.wallEdge;
          else if (!n && y === 1) col = C.wallLight;
          if (!w && x === 0) col = C.wallEdge;
          if (!e && x === T - 1) col = C.wallEdge;
        }
        P.set(ox + x, oy + y, col);
      }
    }
  }

  function paintLiquid(P, C, ox, oy, tx, ty, at) {
    const L = (x, y) => at(x, y) === 'liquid';
    const n = L(tx, ty - 1), s = L(tx, ty + 1), w = L(tx - 1, ty), e = L(tx + 1, ty);
    const nw = L(tx - 1, ty - 1), ne = L(tx + 1, ty - 1), sw = L(tx - 1, ty + 1), se = L(tx + 1, ty + 1);
    const BIG = 99;

    for (let y = 0; y < T; y++) {
      for (let x = 0; x < T; x++) {
        // Esquinas exteriores redondeadas: dejan ver el suelo de debajo.
        if (!n && !w && x + y < 3) continue;
        if (!n && !e && (T - 1 - x) + y < 3) continue;
        if (!s && !w && x + (T - 1 - y) < 3) continue;
        if (!s && !e && (T - 1 - x) + (T - 1 - y) < 3) continue;

        // Distancia a la orilla dentro del tile (incluye esquinas interiores).
        let d = Math.min(n ? BIG : y, s ? BIG : T - 1 - y, w ? BIG : x, e ? BIG : T - 1 - x);
        if (n && w && !nw) d = Math.min(d, Math.hypot(x, y) - 0.5);
        if (n && e && !ne) d = Math.min(d, Math.hypot(T - 1 - x, y) - 0.5);
        if (s && w && !sw) d = Math.min(d, Math.hypot(x, T - 1 - y) - 0.5);
        if (s && e && !se) d = Math.min(d, Math.hypot(T - 1 - x, T - 1 - y) - 0.5);

        const gx = tx * T + x, gy = ty * T + y;
        const r = H(gx, gy, 31);
        let col;
        if (d < 1) col = C.shore;                       // labio de tierra
        else if (d < 2) col = C.foam;                   // espuma
        else if (d < 4) col = C.liqLight;               // agua somera
        else if (d < 6) col = r < 0.5 ? C.liq : C.liqLight;
        else col = d < 8 && r < 0.5 ? C.liq : C.liqDeep;
        if (d >= 6 && d < BIG && r < 0.08) col = C.liq;

        // Olas sueltas: rayitas horizontales de 3 px, pocas.
        if (d >= 3 && H(gx >> 2, gy, 33) < 0.045 && (gx & 3) !== 3) col = C.liqLight;
        if (d >= 3 && H(gx, gy, 34) < 0.004) col = C.foam;
        P.set(ox + x, oy + y, col);
      }
    }
  }

  // ---------------- sprites de objetos del escenario ----------------

  const propCache = new Map();          // "bioma/tipo/variante" -> canvas

  function propSprite(bi, type, variant = 0) {
    const k = bi + '/' + type + '/' + variant;
    let cv = propCache.get(k);
    if (!cv) { cv = PAINT[type](BIOMES[bi], variant); propCache.set(k, cv); }
    return cv;
  }

  function disc(P, cx, cy, r, colFn) {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d <= r) { const c = colFn(x, y, d / r); if (c != null) P.set(x, y, c); }
      }
  }

  function outline(P, col) {
    // Contorno de 1 px alrededor de todo lo opaco.
    const marks = [];
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      if (P.get(x, y) >>> 24) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => {
        const xx = x + a, yy = y + b;
        return xx >= 0 && yy >= 0 && xx < P.w && yy < P.h && (P.get(xx, yy) >>> 24);
      });
      if (near) marks.push([x, y]);
    }
    for (const [x, y] of marks) P.set(x, y, col);
  }

  const PAINT = {
    tree(B) {
      if (B.prop === 'crystal') return PAINT.crystal(B);
      if (B.prop === 'dead') return PAINT.deadtree(B);
      if (B.prop === 'giant_tree') return PAINT.giantTree(B);
      if (B.prop === 'cliff_pillar') return PAINT.cliffPillar(B);
      if (B.prop === 'steel_tower') return PAINT.steelTower(B);
      if (B.prop === 'shinju_root') return PAINT.shinjuRoot(B);
      if (B.prop === 'sand_pillar') return PAINT.sandPillar(B);
      if (B.prop === 'mist_lantern') return PAINT.mistLantern(B);
      if (B.prop === 'cloud_monolith') return PAINT.cloudMonolith(B);
      if (B.prop === 'earth_pillar') return PAINT.earthPillar(B);
      if (B.prop === 'snake_pillar') return PAINT.snakePillar(B);
      const P = Pix(30, 40);
      const L = B.leaf.map(h => pack(h)), Tr = B.trunk.map(h => pack(h));
      const edge = pack('#14200f');
      for (let y = 26; y < 38; y++) for (let x = 13; x < 18; x++) P.set(x, y, Tr[x === 13 || x === 17 ? 0 : 1]);
      P.set(12, 37, Tr[0]); P.set(18, 37, Tr[0]); P.set(11, 38, Tr[0]); P.set(19, 38, Tr[0]);
      const blobs = [[15, 20, 10], [9, 16, 7], [21, 16, 7], [15, 10, 8], [10, 23, 6], [20, 23, 6]];
      for (const [bx, by, br] of blobs) {
        disc(P, bx, by, br, (x, y, d) => {
          // Luz desde arriba a la izquierda.
          const lit = ((x - bx) * -0.6 + (y - by) * -0.8) / br;
          const idx = lit > 0.45 ? 3 : lit > 0.05 ? 2 : lit > -0.45 ? 1 : 0;
          return (H(x, y, 41) < 0.12 && idx > 0) ? L[idx - 1] : L[idx];
        });
      }
      outline(P, edge);
      return P.canvas();
    },

    giantTree(B) {
      const P = Pix(34, 46);
      const L = B.leaf.map(h => pack(h)), Tr = B.trunk.map(h => pack(h));
      // 粗大樹幹與盤根
      for (let y = 22; y < 42; y++) for (let x = 12; x < 22; x++) {
        const edge = x === 12 || x === 21;
        P.set(x, y, edge ? Tr[0] : (H(x, y, 42) < 0.25 ? Tr[0] : Tr[1]));
      }
      for (let i = 0; i < 6; i++) {
        P.set(11 - i, 38 + (i >> 1), Tr[0]); P.set(12 - i, 39 + (i >> 1), Tr[1]);
        P.set(22 + i, 38 + (i >> 1), Tr[0]); P.set(21 + i, 39 + (i >> 1), Tr[1]);
      }
      // 濃密暗綠樹冠
      const blobs = [[17, 16, 12], [9, 17, 8], [25, 17, 8], [17, 9, 9], [11, 22, 7], [23, 22, 7]];
      for (const [bx, by, br] of blobs) {
        disc(P, bx, by, br, (x, y) => {
          const lit = ((x - bx) * -0.55 + (y - by) * -0.8) / br;
          const idx = lit > 0.5 ? 3 : lit > 0.08 ? 2 : lit > -0.4 ? 1 : 0;
          return (H(x, y, 43) < 0.16 && idx > 0) ? L[idx - 1] : L[idx];
        });
      }
      outline(P, pack('#0e1a10'));
      return P.canvas();
    },

    cliffPillar(B) {
      const P = Pix(28, 42);
      const R = B.rock.map(h => pack(h)), L = B.leaf.map(h => pack(h));
      for (let y = 7; y < 39; y++) {
        const taper = Math.max(0, Math.floor((14 - y) * 0.25));
        for (let x = 5 + taper; x <= 22 - taper; x++) {
          let c = x < 9 ? R[2] : x > 18 ? R[0] : R[1];
          if (y < 14 && H(x, y, 44) < 0.55) c = L[y < 10 ? 3 : 2];
          else if (H(x, y, 45) < 0.12) c = R[0];
          P.set(x, y, c);
        }
      }
      // 頂端苔蘚草帽
      disc(P, 14, 9, 7, (x, y) => (y <= 11 ? L[x < 14 ? 3 : 2] : null));
      outline(P, pack('#151a1f'));
      return P.canvas();
    },

    steelTower(B) {
      const P = Pix(26, 46);
      const M = B.rock.map(h => pack(h)), D = B.trunk.map(h => pack(h));
      const red = pack('#ff5252'), cyan = pack('#7ad6ff');
      // 避雷針
      for (let y = 1; y < 12; y++) P.set(13, y, y < 3 ? red : M[2]);
      P.set(12, 3, red); P.set(14, 3, red);
      // 鋼骨塔身
      for (let y = 11; y < 42; y++) {
        const hw = Math.floor(3 + (y - 11) * 0.16);
        for (let x = 13 - hw; x <= 13 + hw; x++) {
          const border = x === 13 - hw || x === 13 + hw;
          const ring = y % 7 === 0;
          P.set(x, y, ring ? D[1] : border ? M[2] : x < 13 ? M[1] : M[0]);
        }
      }
      // 交叉桁架與藍光燈
      P.set(13, 18, cyan); P.set(13, 25, cyan);
      for (let x = 7; x <= 19; x++) P.set(x, 42, D[0]);
      outline(P, pack('#0c1016'));
      return P.canvas();
    },

    sandPillar(B) {
      const P = Pix(28, 42);
      const R = B.rock.map(h => pack(h)), L = B.leaf.map(h => pack(h));
      for (let y = 6; y < 39; y++) {
        const hw = y < 12 ? 5 : y > 32 ? 8 : (6 + Math.round(Math.sin(y * 0.35)));
        for (let x = 14 - hw; x <= 14 + hw; x++) {
          let c = x < 14 - 1 ? L[2] : x > 14 + 2 ? R[0] : L[1];
          if (y % 7 === 0) c = R[0];
          P.set(x, y, c);
        }
      }
      outline(P, pack('#2c1f10'));
      return P.canvas();
    },

    mistLantern(B) {
      const P = Pix(26, 44);
      const R = B.rock.map(h => pack(h)), glow = pack('#9eeef8'), wood = B.trunk.map(h => pack(h));
      for (let y = 18; y < 41; y++) for (let x = 11; x <= 14; x++) P.set(x, y, x === 11 ? wood[1] : wood[0]);
      for (let x = 8; x <= 17; x++) P.set(x, 40, R[0]);
      // 日式燈籠屋頂與青光
      for (let y = 7; y <= 12; y++) {
        const hw = y - 4;
        for (let x = 13 - hw; x <= 13 + hw; x++) P.set(x, y, y < 9 ? R[2] : R[1]);
      }
      for (let y = 12; y <= 18; y++) for (let x = 9; x <= 16; x++) {
        P.set(x, y, x === 9 || x === 16 ? R[0] : glow);
      }
      outline(P, pack('#0e181e'));
      return P.canvas();
    },

    cloudMonolith(B) {
      const P = Pix(28, 44);
      const R = B.rock.map(h => pack(h)), bolt = pack('#ffe066'), cloud = pack('#eef8ff');
      for (let y = 6; y < 39; y++) {
        const hw = y < 12 ? 4 + ((y - 6) >> 1) : 7;
        for (let x = 14 - hw; x <= 14 + hw; x++) P.set(x, y, x < 13 ? R[2] : x > 16 ? R[0] : R[1]);
      }
      [[14, 12], [13, 14], [14, 16], [15, 18], [13, 21], [14, 24], [14, 27]].forEach(([x, y]) => P.set(x, y, bolt));
      disc(P, 9, 36, 4, () => cloud); disc(P, 19, 37, 4, () => cloud);
      outline(P, pack('#121a26'));
      return P.canvas();
    },

    earthPillar(B) {
      const P = Pix(30, 44);
      const R = B.rock.map(h => pack(h)), L = B.leaf.map(h => pack(h));
      for (let y = 5; y < 40; y++) {
        const hw = 7 + (y > 32 ? 3 : 0) - (y < 10 ? 2 : 0);
        for (let x = 15 - hw; x <= 15 + hw; x++) {
          let c = x < 12 ? L[3] : x > 19 ? R[0] : L[2];
          if (y % 6 === 0 || y % 6 === 1) c = R[0];
          P.set(x, y, c);
        }
      }
      outline(P, pack('#20100c'));
      return P.canvas();
    },

    snakePillar(B) {
      const P = Pix(28, 44);
      const R = B.rock.map(h => pack(h)), L = B.leaf.map(h => pack(h)), eye = pack('#e8ff78');
      for (let y = 10; y < 40; y++) for (let x = 9; x <= 18; x++) P.set(x, y, x < 12 ? R[2] : x > 16 ? R[0] : R[1]);
      // 蛇首浮雕
      disc(P, 14, 12, 6, (x, y) => y < 12 ? L[2] : L[1]);
      P.set(11, 11, eye); P.set(16, 11, eye);
      for (let y = 18; y < 38; y++) {
        const sx = 14 + Math.round(Math.sin(y * 0.45) * 4);
        P.set(sx, y, L[3]); P.set(sx + 1, y, L[2]);
      }
      outline(P, pack('#0c0812'));
      return P.canvas();
    },

    shinjuRoot(B) {
      const P = Pix(32, 44);
      const Tcol = B.trunk.map(h => pack(h)), L = B.leaf.map(h => pack(h)), glow = pack('#c84f8f');
      // 扭曲蒼白神樹枯根
      for (let y = 6; y < 41; y++) {
        const wave = Math.round(Math.sin(y * 0.22) * 3.5);
        const hw = y > 30 ? 5 : y > 18 ? 4 : 3;
        for (let x = 16 + wave - hw; x <= 16 + wave + hw; x++) {
          P.set(x, y, x < 16 + wave ? Tcol[1] : Tcol[0]);
        }
        if (y % 6 === 0) P.set(16 + wave, y, glow);
      }
      // 側枝與紫苞
      for (let i = 0; i < 8; i++) {
        P.set(12 - i, 20 - (i >> 1), L[1]); P.set(20 + i, 15 - (i >> 1), L[2]);
      }
      disc(P, 19, 8, 5, (x, y) => L[y < 8 ? 3 : 2]);
      disc(P, 19, 8, 2, () => glow);
      outline(P, pack('#160d12'));
      return P.canvas();
    },

    crystal(B) {
      const P = Pix(26, 40);
      const L = B.leaf.map(h => pack(h)), D = B.trunk.map(h => pack(h));
      const spires = [[13, 2, 5, 38], [7, 14, 4, 38], [19, 12, 4, 38]];
      for (const [cx, top, half, bot] of spires) {
        for (let y = top; y <= bot; y++) {
          const t = Math.min(1, (y - top) / 8);
          const hw = Math.round(half * t);
          for (let x = cx - hw; x <= cx + hw; x++) {
            const side = x < cx ? (x === cx - hw ? 3 : 2) : x === cx ? 1 : 0;
            P.set(x, y, side >= 2 ? L[side] : y > bot - 4 ? D[1] : L[side]);
          }
        }
      }
      outline(P, D[0]);
      return P.canvas();
    },

    deadtree(B) {
      const P = Pix(28, 40);
      const Tr = B.trunk.map(h => pack(h)), L = B.leaf.map(h => pack(h));
      for (let y = 12; y < 38; y++) for (let x = 12; x < 16; x++) P.set(x, y, Tr[x < 14 ? 0 : 1]);
      const branch = (x0, y0, dx, len) => {
        for (let i = 0; i < len; i++) { P.set(x0 + dx * i, y0 - i, L[1]); P.set(x0 + dx * i, y0 - i + 1, L[0]); }
      };
      branch(12, 20, -1, 9); branch(15, 17, 1, 10); branch(13, 13, -1, 7); branch(14, 12, 1, 6);
      outline(P, pack('#0f0b09'));
      return P.canvas();
    },

    rock(B, variant) {
      if (B.rockStyle === 'posts') {
        // 木葉三根修煉木樁
        const P = Pix(24, 24);
        const W = B.rock.map(h => pack(h)), rope = pack('#e2cc94'), dark = pack('#2a1d12');
        const posts = [[5, 6, 21], [11, 2, 22], [17, 7, 21]];
        for (const [px, top, bot] of posts) {
          for (let y = top; y <= bot; y++) {
            for (let x = px; x <= px + 3; x++) {
              let c = x === px ? W[2] : x === px + 3 ? W[0] : W[1];
              if (y === top) c = W[2];
              if (y === bot - 5 || y === bot - 4) c = rope;
              P.set(x, y, c);
            }
          }
        }
        if (variant === 1) {
          [[6, 10], [12, 7], [13, 8], [14, 9], [18, 12], [19, 13]].forEach(([x, y]) => P.set(x, y, dark));
        }
        outline(P, pack('#1a120b'));
        return P.canvas();
      }
      if (B.rockStyle === 'moss_rock') {
        const P = Pix(22, 18);
        const R = B.rock.map(h => pack(h)), M = B.grass.map(h => pack(h)), paper = pack('#ece2c4'), ink = pack('#b83c3c');
        for (let y = 2; y <= 16; y++) for (let x = 1; x <= 20; x++) {
          const nx = (x - 10.5) / 9.5, ny = (y - 9.5) / 7;
          if (nx * nx + ny * ny + (H(x, y, 61) - 0.5) * 0.08 > 1) continue;
          P.set(x, y, y < 7 && H(x, y, 63) < 0.7 ? M[2] : -nx * 0.5 - ny * 0.8 > 0.2 ? R[2] : R[1]);
        }
        for (let y = 7; y <= 13; y++) for (let x = 9; x <= 12; x++) P.set(x, y, (x === 10 || x === 11) && y % 2 === 0 ? ink : paper);
        if (variant === 1) [[6, 9], [7, 10], [15, 11], [16, 12]].forEach(([x, y]) => P.set(x, y, pack('#17191d')));
        outline(P, pack('#111612'));
        return P.canvas();
      }
      if (B.rockStyle === 'ruin_pillar') {
        const P = Pix(22, 20);
        const R = B.rock.map(h => pack(h));
        for (let y = 4; y <= 17; y++) for (let x = 4; x <= 17; x++) {
          if (y < 7 && x > 12) continue;
          let c = x < 9 ? R[2] : x > 14 ? R[0] : R[1];
          if (y === 4 || y === 17) c = R[0];
          if (x === 9 && y > 8 && y < 15) c = R[0];
          P.set(x, y, c);
        }
        if (variant === 1) [[7, 9], [8, 10], [13, 12], [14, 13]].forEach(([x, y]) => P.set(x, y, pack('#181c22')));
        outline(P, pack('#151a20'));
        return P.canvas();
      }
      if (B.rockStyle === 'junction_box') {
        const P = Pix(22, 20);
        const R = B.rock.map(h => pack(h)), spark = pack('#7ee6ff'), warn = pack('#ffd24a');
        for (let y = 4; y <= 17; y++) for (let x = 4; x <= 17; x++) {
          let c = x === 4 || y === 4 ? R[2] : x === 17 || y === 17 ? R[0] : R[1];
          if (x >= 7 && x <= 14 && y >= 7 && y <= 9) c = warn;
          P.set(x, y, c);
        }
        if (variant === 1) [[8, 12], [9, 13], [12, 11], [13, 12]].forEach(([x, y]) => P.set(x, y, spark));
        else { P.set(15, 6, spark); P.set(15, 7, spark); }
        outline(P, pack('#0e131a'));
        return P.canvas();
      }
      if (B.rockStyle === 'sand_urn') {
        const P = Pix(22, 22);
        const R = B.rock.map(h => pack(h)), band = pack('#8a2c2c'), gold = pack('#f0c858');
        for (let y = 5; y <= 19; y++) {
          const hw = y < 8 ? 3 : y < 15 ? 6 : 4;
          for (let x = 11 - hw; x <= 11 + hw; x++) P.set(x, y, y === 11 || y === 12 ? band : x < 10 ? R[2] : x > 13 ? R[0] : R[1]);
        }
        P.set(11, 11, gold); P.set(11, 12, gold);
        if (variant === 1) [[8, 9], [9, 10], [14, 14], [15, 15]].forEach(([x, y]) => P.set(x, y, pack('#2a1c0e')));
        outline(P, pack('#26180a'));
        return P.canvas();
      }
      if (B.rockStyle === 'dock_crate') {
        const P = Pix(22, 20);
        const R = B.rock.map(h => pack(h)), dark = pack('#241c14');
        for (let y = 4; y <= 17; y++) for (let x = 3; x <= 18; x++) {
          const border = x === 3 || x === 18 || y === 4 || y === 17;
          const diag = Math.abs((x - 3) - (y - 4)) <= 1;
          P.set(x, y, border || diag ? R[0] : x < 10 ? R[2] : R[1]);
        }
        if (variant === 1) [[6, 8], [7, 9], [14, 12], [15, 13]].forEach(([x, y]) => P.set(x, y, dark));
        outline(P, pack('#12181c'));
        return P.canvas();
      }
      if (B.rockStyle === 'thunder_block') {
        const P = Pix(22, 20);
        const R = B.rock.map(h => pack(h)), bolt = pack('#ffe066');
        for (let y = 4; y <= 17; y++) for (let x = 4; x <= 17; x++) {
          const border = x === 4 || x === 17 || y === 4 || y === 17;
          P.set(x, y, border ? R[0] : y < 9 ? R[2] : R[1]);
        }
        [[11, 6], [10, 8], [12, 8], [10, 11], [11, 13]].forEach(([x, y]) => P.set(x, y, bolt));
        if (variant === 1) [[7, 13], [8, 14], [14, 9]].forEach(([x, y]) => P.set(x, y, pack('#eef8ff')));
        outline(P, pack('#121a26'));
        return P.canvas();
      }
      if (B.rockStyle === 'clay_ore') {
        const P = Pix(22, 20);
        const R = B.rock.map(h => pack(h)), clay = pack('#f0ead8');
        for (let y = 5; y <= 17; y++) for (let x = 2; x <= 19; x++) {
          const nx = (x - 10.5) / 8.5, ny = (y - 11.5) / 6.5;
          if (nx * nx + ny * ny > 1) continue;
          P.set(x, y, H(x, y, 71) < 0.25 ? clay : y < 10 ? R[2] : R[1]);
        }
        if (variant === 1) [[7, 10], [8, 11], [13, 12]].forEach(([x, y]) => P.set(x, y, pack('#20120c')));
        outline(P, pack('#1c0e0a'));
        return P.canvas();
      }
      if (B.rockStyle === 'seal_jar') {
        const P = Pix(20, 22);
        const glass = pack('#6fe8a8'), dark = pack('#245444'), cap = pack('#3a2e4a');
        for (let y = 6; y <= 18; y++) for (let x = 5; x <= 14; x++) P.set(x, y, x === 6 ? pack('#b8ffdc') : (y > 14 ? dark : glass));
        for (let x = 4; x <= 15; x++) { P.set(x, 4, cap); P.set(x, 5, cap); P.set(x, 19, cap); }
        if (variant === 1) [[8, 9], [9, 10], [11, 12]].forEach(([x, y]) => P.set(x, y, pack('#e8ff78')));
        outline(P, pack('#120c18'));
        return P.canvas();
      }
      if (B.rockStyle === 'blade_rock') {
        const P = Pix(24, 22);
        const R = B.rock.map(h => pack(h)), steel = pack('#cbd4de'), hilt = pack('#5c3430');
        for (let y = 8; y <= 19; y++) for (let x = 2; x <= 21; x++) {
          const nx = (x - 11.5) / 9.5, ny = (y - 14) / 6;
          if (nx * nx + ny * ny > 1) continue;
          P.set(x, y, y < 12 ? R[2] : y > 17 ? R[0] : R[1]);
        }
        // 插地的破損忍刀
        for (let i = 0; i < 9; i++) P.set(12 + (i >> 2), 3 + i, i < 3 ? hilt : steel);
        P.set(11, 5, hilt); P.set(13, 5, hilt);
        if (variant === 1) [[7, 13], [8, 14], [16, 15]].forEach(([x, y]) => P.set(x, y, pack('#1c1012')));
        outline(P, pack('#140d0e'));
        return P.canvas();
      }

      const P = Pix(22, 17);
      const R = B.rock.map(h => pack(h));
      const shine = pack('#ffffff');
      // Peñasco achatado: elipse más ancha que alta, base plana.
      for (let y = 2; y <= 15; y++) for (let x = 1; x <= 20; x++) {
        const nx = (x - 10.5) / 9.5, ny = (y - 9.5) / 7;
        const d = nx * nx + ny * ny + (H(x, y, 61) - 0.5) * 0.08;
        if (d > 1) continue;
        const lit = -nx * 0.55 - ny * 0.85 + (H(x, y, 62) - 0.5) * 0.25;
        let c = R[lit > 0.4 ? 2 : lit > -0.15 ? 1 : 0];
        if (y >= 14) c = R[0];
        P.set(x, y, c);
      }
      // Brillo y textura.
      [[6, 5], [7, 5], [6, 6], [8, 4]].forEach(([x, y]) => P.set(x, y, shine));
      [[13, 8], [14, 9], [9, 11], [16, 11], [11, 7]].forEach(([x, y]) => P.set(x, y, R[0]));
      // Grietas en la variante dañada.
      if (variant === 1) {
        const dark = pack('#1b1d22');
        [[9, 4], [10, 5], [10, 6], [11, 7], [10, 8], [12, 8], [13, 9], [8, 9], [7, 10]].forEach(([x, y]) => P.set(x, y, dark));
      }
      outline(P, pack('#17191d'));
      return P.canvas();
    },

    grass(B, variant) {
      if (B.grassStyle === 'cables') {
        const P = Pix(20, 14);
        const M = B.grass.map(h => pack(h)), spark = pack('#7ee6ff'), sway = variant === 1 ? 1 : 0;
        for (let i = 0; i < 16; i++) {
          const y1 = 10 + Math.round(Math.sin(i * 0.45 + sway) * 2);
          P.set(2 + i, y1, i % 3 === 0 ? M[2] : M[1]);
          P.set(2 + i, y1 + 1, M[0]);
        }
        P.set(6, 8, M[2]); P.set(7, 7, spark); P.set(13, 9, M[2]);
        outline(P, pack('#0e1218'));
        return P.canvas();
      }
      if (B.grassStyle === 'ash_banner') {
        const P = Pix(20, 18);
        const Gc = B.grass.map(h => pack(h)), red = pack('#9c3c44'), pole = pack('#5c4a3e');
        const sway = variant === 1 ? 1 : 0;
        for (let y = 4; y <= 16; y++) P.set(8, y, pole);
        for (let y = 5; y <= 10; y++) for (let x = 9; x <= 14 - (y > 8 ? 1 : 0); x++) P.set(x + sway, y, y === 7 ? Gc[2] : red);
        for (let i = 0; i < 5; i++) {
          P.set(3 + i * 3, 16 - (i % 2), Gc[1]); P.set(3 + i * 3, 14, Gc[2]);
        }
        outline(P, pack('#160d0e'));
        return P.canvas();
      }
      if (B.grassStyle === 'desert_thorn') {
        const P = Pix(20, 16);
        const Gc = B.grass.map(h => pack(h)), sway = variant === 1 ? 1 : 0;
        for (let i = 0; i < 6; i++) {
          const x = 4 + i * 2 + sway, hgt = 4 + (i % 3) * 2;
          for (let j = 0; j < hgt; j++) P.set(x + (j % 2 ? (i % 2 ? 1 : -1) : 0), 14 - j, j === hgt - 1 ? Gc[2] : Gc[1]);
        }
        outline(P, pack('#2a1e10'));
        return P.canvas();
      }
      if (B.grassStyle === 'sea_reed') {
        const P = Pix(20, 18);
        const Gc = B.grass.map(h => pack(h)), sway = variant === 1 ? 1 : 0;
        for (let b = 0; b < 6; b++) {
          const x0 = 4 + b * 2, hgt = 8 + (b % 3) * 3;
          for (let i = 0; i <= hgt; i++) P.set(Math.round(x0 + sway * (i / hgt)), 17 - i, i > hgt - 3 ? Gc[2] : Gc[1]);
        }
        outline(P, pack('#0e1c22'));
        return P.canvas();
      }
      if (B.grassStyle === 'alpine_grass') {
        const P = Pix(20, 15);
        const Gc = B.grass.map(h => pack(h)), spark = pack('#ffe066'), sway = variant === 1 ? 1 : 0;
        for (let b = 0; b < 8; b++) {
          const x0 = 3 + b * 2, hgt = 6 + (b % 3) * 2;
          for (let i = 0; i <= hgt; i++) P.set(x0 + (i > 4 ? sway : 0), 14 - i, i === hgt ? Gc[2] : Gc[1]);
        }
        P.set(10, 7, spark);
        outline(P, pack('#121e20'));
        return P.canvas();
      }
      if (B.grassStyle === 'red_scrub') {
        const P = Pix(20, 15);
        const Gc = B.grass.map(h => pack(h)), sway = variant === 1 ? 1 : 0;
        for (let i = 0; i < 7; i++) {
          const x = 3 + i * 2 + sway, hgt = 5 + (i % 3) * 2;
          for (let j = 0; j < hgt; j++) P.set(x, 14 - j, j === hgt - 1 ? Gc[2] : j === 0 ? Gc[0] : Gc[1]);
        }
        outline(P, pack('#24120c'));
        return P.canvas();
      }
      if (B.grassStyle === 'curse_vine') {
        const P = Pix(20, 17);
        const Gc = B.grass.map(h => pack(h)), glow = pack('#d486ff'), sway = variant === 1 ? 1 : 0;
        for (let b = 0; b < 5; b++) {
          const x0 = 4 + b * 3;
          for (let i = 0; i < 11; i++) P.set(x0 + Math.round(Math.sin(i * 0.6 + b) * 1.4) + sway, 16 - i, i > 8 ? glow : Gc[1]);
        }
        outline(P, pack('#120a1c'));
        return P.canvas();
      }
      if (B.grassStyle === 'reed') {
        const P = Pix(20, 19);
        const Gc = B.grass.map(h => pack(h)), tip = pack('#9c8462'), sway = variant === 1 ? 1.2 : 0;
        for (let b = 0; b < 7; b++) {
          const x0 = 4 + b * 2, hgt = 9 + (b % 3) * 3;
          for (let i = 0; i <= hgt; i++) {
            const k = i / hgt, x = Math.round(x0 + sway * k * k), y = 18 - i;
            P.set(x, y, i >= hgt - 2 && b % 2 === 0 ? tip : k > 0.7 ? Gc[2] : k > 0.3 ? Gc[1] : Gc[0]);
          }
        }
        outline(P, pack('#111c1a'));
        return P.canvas();
      }
      // Matojo de hojas en abanico (leafy / thorn)
      const P = Pix(20, 17);
      const Gc = B.grass.map(h => pack(h));
      const dark = pack(B.speck);
      const sway = variant === 1 ? 1.2 : 0;
      const blades = B.grassStyle === 'thorn' ? 9 : 11;
      // Primero las de atrás (más oscuras), luego las de delante.
      for (let pass = 0; pass < 2; pass++) {
        for (let b = pass; b < blades; b += 2) {
          const t = b / (blades - 1);                     // 0 izquierda .. 1 derecha
          const x0 = 3 + t * 13 + (H(b, 7, 52) - 0.5) * 2;
          const hgt = 8 + Math.floor(H(b, 3, 51) * 6) + (Math.abs(t - 0.5) < 0.25 ? 3 : 0);
          const lean = (t - 0.5) * (B.grassStyle === 'thorn' ? 9 : 7) + sway * (0.6 + H(b, 1, 53));
          for (let i = 0; i <= hgt; i++) {
            const k = i / hgt;
            const x = Math.round(x0 + lean * k * k);
            const y = 16 - i;
            let c = k > 0.78 ? Gc[2] : k > 0.25 ? Gc[1] : Gc[0];
            if (pass === 0 && k <= 0.78) c = Gc[0];
            P.set(x, y, c);
            if (i < hgt * 0.45) P.set(x + 1, y, k < 0.15 ? dark : Gc[0]);
          }
        }
      }
      if (B.grassStyle === 'thorn') {
        [[6, 11], [10, 8], [14, 12]].forEach(([x, y]) => P.set(x, y, pack('#b37ce0')));
      }
      outline(P, pack('#0e1d0c'));
      return P.canvas();
    },

    // ---------- objetos interactivos ----------

    /** 查克拉結界碑（火／雷／風／陽四印）. variante = efecto*2 + (usado ? 1 : 0). */
    altar(B, variant) {
      const P = Pix(20, 29);
      const R = B.rock.map(h => pack(h));
      const eff = variant >> 1, used = variant & 1;
      const SEAL = [['#ff5f6d', '#b82c3a', '#ffd3d8'], ['#5fd4ff', '#227fb8', '#d8f6ff'],
                    ['#ff8ad8', '#a43a82', '#ffe0f4'], ['#ffd23f', '#b88210', '#fff3b0']][eff];
      const O = (used ? ['#6b7380', '#4a505c', '#9aa2ae'] : SEAL).map(h => pack(h));
      // 日式石碑基座與圓頂碑身
      for (let y = 23; y <= 27; y++) for (let x = 2; x <= 17; x++) P.set(x, y, R[y === 23 ? 2 : y >= 26 ? 0 : 1]);
      for (let y = 8; y <= 22; y++) {
        const inset = y === 8 ? 2 : y === 9 ? 1 : 0;
        for (let x = 4 + inset; x <= 15 - inset; x++) P.set(x, y, R[x <= 5 + inset ? 2 : x >= 14 - inset ? 0 : 1]);
      }
      // 碑面結界印記
      for (let y = 11; y <= 20; y++) P.set(9, y, O[1]);
      [[7, 13], [11, 13], [7, 16], [11, 16], [8, 12], [10, 12], [8, 18], [10, 18]].forEach(([x, y]) => P.set(x, y, O[0]));
      // 頂部查克拉光球
      disc(P, 9.5, 4.5, 3.6, (x, y, d) => {
        const lit = (9.5 - x) * 0.5 + (4.5 - y) * 0.7;
        return lit > 1.2 ? O[2] : d > 0.72 ? O[1] : O[0];
      });
      outline(P, pack('#120e1a'));
      return P.canvas();
    },

    /** 醫療忍術陣／木葉溫泉. variante 1 = 充能中. */
    spring(B, variant) {
      const P = Pix(36, 18);
      const R = B.rock.map(h => pack(h));
      const W = (variant ? ['#2e4d46', '#3d665c', '#588278'] : ['#1f9e6e', '#52e0a8', '#c8ffe8']).map(h => pack(h));
      for (let y = 0; y < 18; y++) for (let x = 0; x < 36; x++) {
        const nx = (x - 17.5) / 16.5, ny = (y - 8.5) / 7.5;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        if (d > 0.72) { P.set(x, y, d > 0.88 ? W[0] : R[ny < -0.1 ? 2 : 1]); continue; }
        const ring = Math.abs(d - 0.52) < 0.08;
        const cross = (Math.abs(x - 17.5) < 1.3 && Math.abs(y - 8.5) < 4.5) || (Math.abs(y - 8.5) < 1.3 && Math.abs(x - 17.5) < 7);
        P.set(x, y, cross || ring ? W[2] : d < 0.25 ? W[1] : W[0]);
      }
      outline(P, pack('#0e1c16'));
      return P.canvas();
    },

    /** Forbidden scroll: cream paper, dark green caps and an ink seal label. */
    bigchest() {
      const P = Pix(24, 36);
      const paper = ['#a99c78', '#d1c399', '#e8d9b2', '#f4e8c8'].map(h => pack(h));
      const green = ['#28382f', '#435346', '#61715a'].map(h => pack(h));
      const ink = pack('#38342a'), label = pack('#e5dac5');
      for (let y = 2; y < 34; y++) for (let x = 4; x < 20; x++) {
        let c = paper[x < 7 ? 0 : x < 11 ? 1 : x < 17 ? 2 : 1];
        if (x === 15 && y > 6 && y < 29) c = paper[3];
        if (y < 5 || y >= 31) c = green[x < 9 ? 0 : x < 17 ? 1 : 2];
        if (y === 7 || y === 28) c = ink;
        P.set(x, y, c);
      }
      for (let y = 10; y <= 26; y++) for (let x = 6; x <= 17; x++) {
        P.set(x, y, x === 6 || x === 17 || y === 10 || y === 26 ? ink : label);
      }
      outline(P, pack('#20271f'));
      const cv = P.canvas(), ctx = cv.getContext('2d');
      ctx.fillStyle = '#211e19';
      ctx.font = 'bold 13px "DFKai-SB", "KaiTi", "BiauKai", serif';
      ctx.textAlign = 'center';ctx.textBaseline = 'middle';
      ctx.fillText('禁', 12, 18.5, 11);
      return cv;
    },

    /** 忍具陷阱：0 毒煙玉 · 1 水飴拿原 · 2 起爆符. */
    trap(B, variant) {
      const P = Pix(16, 18);
      if (variant === 2) {
        // 經典起爆符：白底紅邊黑印
        const paper = pack('#f5efe0'), red = pack('#d93838'), ink = pack('#1c1816');
        for (let y = 1; y <= 16; y++) for (let x = 3; x <= 12; x++) {
          const border = x === 3 || x === 12 || y === 1 || y === 16;
          P.set(x, y, border ? red : paper);
        }
        [[6, 4], [7, 4], [8, 4], [9, 4], [5, 6], [7, 6], [9, 6], [6, 8], [7, 8], [8, 8],
         [5, 10], [7, 10], [9, 10], [6, 12], [7, 12], [8, 12], [7, 5], [7, 7], [7, 9], [7, 11], [7, 13]]
          .forEach(([x, y]) => P.set(x, y, ink));
        outline(P, pack('#1b0d0d'));
        return P.canvas();
      }
      const COL = variant === 0 ? ['#9a4fc0', '#e0a6ff'] : ['#7ec848', '#d2ff9a'];
      const c = pack(COL[0]), l = pack(COL[1]);
      const base = pack('#24202c'), baseL = pack('#363042');
      for (let y = 2; y < 16; y++) for (let x = 2; x < 14; x++) {
        const edge = x === 2 || y === 2 || x === 13 || y === 15;
        P.set(x, y, edge ? c : (x + y) % 2 ? base : baseL);
      }
      if (variant === 0) {
        // 毒煙玉圓球紋
        disc(P, 7.5, 8.5, 3.5, (x, y, d) => d < 0.45 ? l : c);
      } else {
        // 水飴拿原捲軸符滴紋
        [[5, 6], [6, 5], [7, 7], [8, 9], [9, 6], [10, 8], [6, 11], [7, 12], [9, 11]].forEach(([x, y]) => P.set(x, y, l));
      }
      outline(P, pack('#0e0a12'));
      return P.canvas();
    },

    /** Grieta hacia la arena del legendario. variante = fotograma 0..3. */
    rift(B, variant) {
      const P = Pix(30, 46);
      const glow = pack('#7b3cff'), mid = pack('#b48aff'), core = pack('#140a26'), white = pack('#f2e6ff');
      for (let y = 2; y < 44; y++) {
        const t = (y - 2) / 42;
        const w = Math.sin(t * Math.PI) * 9 + 1;
        const off = Math.round(Math.sin(t * 9 + variant * 1.6) * 2.2 + (H(y, variant, 91) - 0.5) * 2);
        for (let x = -Math.ceil(w) - 2; x <= Math.ceil(w) + 2; x++) {
          const ax = Math.abs(x) / w;
          const px = 15 + x + off;
          if (ax <= 0.45) P.set(px, y, core);
          else if (ax <= 0.75) P.set(px, y, H(px, y, 92 + variant) < 0.15 ? white : mid);
          else if (ax <= 1.15 || H(px, y, 93 + variant) < 0.3) P.set(px, y, glow);
        }
      }
      // Chispas en el centro.
      for (let i = 0; i < 6; i++) P.set(13 + Math.floor(H(i, variant, 94) * 5), 8 + Math.floor(H(i, variant, 95) * 30), white);
      return P.canvas();
    },

    chest() {
      return PAINT.bigchest();
    }
  };

  function clearProps() { propCache.clear(); }

  return { T, BIOMES, NORMAL, ARENA, ARENA_THEMES, ARENA_TYPES, paintChunk, propSprite, clearProps,
           /** Índice de bioma de la arena de un tipo. */
           arenaBiome: type => ARENA + Math.max(0, ARENA_TYPES.indexOf(type)) };
})();
