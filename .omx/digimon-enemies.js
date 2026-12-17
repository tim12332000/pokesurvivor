// Digimon Adventure Season 1 wild enemy roster (non-selectable; spawns alongside wild Pokémon).
(() => {
  const list = window.PS_DIGIMON_S1_ENEMIES;
  const api = G.Digimon;
  if (!Array.isArray(list) || !api || !api.records) return;
  const records = api.records;
  const wildDexes = new Set();
  const dictionary = {};

  function prepareAnchors(record) {
    if (!record.image.naturalWidth || record.pixel.frame_rects || record.footAnchors) return;
    const source = document.createElement('canvas');
    source.width = record.image.naturalWidth;
    source.height = record.image.naturalHeight;
    const ctx = source.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(record.image, 0, 0);
    const data = ctx.getImageData(0, 0, source.width, source.height).data;
    const pixel = record.pixel;
    record.footAnchors = Array.from({ length: pixel.frame_count }, (_, frame) => {
      for (let y = source.height - 1; y >= 0; y--) {
        for (let x = frame * pixel.cell_width; x < (frame + 1) * pixel.cell_width; x++) {
          if (data[(y * source.width + x) * 4 + 3]) return y + 1;
        }
      }
      return pixel.anchor[1];
    });
  }

  for (const entry of list) {
    const { dex, slug, name, chinese, types, stage, hp, spd, bst, rarity, pixel } = entry;
    const mon = {
      dex,
      name,
      types,
      hp,
      spd,
      atk: 1.0,
      rarity,
      bst,
      starter: false,
      gen: 10,
      digimon: true,
      wildDigimon: true
    };
    G.DEX.push(mon);
    G.DEX_BY[dex] = mon;
    dictionary[name] = chinese;
    const geometry = {
      w: pixel.cell_width * pixel.scale,
      h: pixel.cell_height * pixel.scale,
      ax: pixel.anchor[0] * pixel.scale,
      ay: pixel.anchor[1] * pixel.scale,
      n: 1,
      r: 1,
      d: [24]
    };
    G.SPRITE_META[dex] = {
      s: stage >= 4 ? 2 : 1,
      sh: false,
      a: Object.fromEntries(G.Sprites.ANIMS.map(a => [a, a === 'Walk'
        ? { ...geometry, n: 4, d: [7, 7, 7, 7] } : { ...geometry }]))
    };
    const image = new Image();
    const record = {
      ...mon,
      mon,
      chinese,
      slug,
      baseDex: dex,
      stage,
      pixel,
      image,
      ready: false,
      wild: true
    };
    image.addEventListener('load', () => prepareAnchors(record));
    api.lazyImage(record, `.omx/digimon/pixel/${slug}.png`);
    records.set(dex, record);
    wildDexes.add(dex);
  }

  G.I18n.add(dictionary, 'zh-TW');
  api.wildDexes = wildDexes;
  api.isWild = dex => wildDexes.has(+dex);
})();
