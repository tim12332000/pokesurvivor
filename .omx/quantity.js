/* Run-local quantity passive. Balance settings live here; learned moves stay immutable. */
(() => {
  if (G.Quantity) return;
  const config = Object.freeze({ perPick: 1, maxPicks: 20 });
  // quantityBonus remains readable for old run fixtures and linear pierce growth.
  const bonus = owner => Math.max(0,Math.floor(owner?.quantityPicks ?? owner?.quantityBonus ?? 0));
  const multiplier = owner => 1 + bonus(owner);
  const scaled = (base, minimum, addBonus = 0) =>
    Math.max(minimum, Math.floor(Math.max(minimum, Number(base) || 0)) + Math.max(0, Math.floor(addBonus || 0)));
  const count = (owner,base,minimum=1) => scaled(base, minimum, bonus(owner));
  const countAtCast = (owner,move,base,minimum=1) => move.quantityBonusAtCast != null
    ? scaled(base, minimum, move.quantityBonusAtCast) : count(owner,base,minimum);
  function snapshot(owner,move) {
    if (move.quantityBonusAtCast != null) return {...move};
    const sharinganProjectilesAtCast=G.NarutoSharingan?.projectileBonus(owner,move)||0;
    return {...move,quantityBaseCount:Math.max(1,move.count|0),quantityBonusAtCast:bonus(owner),
      quantityMultiplierAtCast:1,quantityLegacyBonusAtCast:bonus(owner),sharinganProjectilesAtCast,
      count:count(owner,move.count)+sharinganProjectilesAtCast,
      ...(Number.isFinite(move.pierce)?{pierce:Math.max(0,move.pierce)+bonus(owner)}:{})};
  }
  G.Quantity={config,bonus,multiplier,count,countAtCast,snapshot};
  G.LevelUp.STATS.push({id:'quantity',icon:'quantityPlus',title:`數量 +${config.perPick}`,
    desc:`每張使投射物、分身、護衛、環繞物與連擊等數量直接 +${config.perPick}（既有上限不變）；穿透每張 +1。最多選 ${config.maxPicks} 次。`,
    max:config.maxPicks,
    apply:owner=>{
      owner.quantityPicks=bonus(owner)+1;
      owner.quantityBonus=owner.quantityPicks;
      const clones=owner.moves.find(m=>m.id==='naruto-shadow-clones');
      if(clones&&!G.NarutoRework)G.NarutoClones.cast(owner,clones);
    }});
})();
