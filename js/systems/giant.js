/* Repeatable run-local size and health growth with movement and attack tradeoffs. */
(() => {
  if (G.Giant) return;
  const sizeStep = .2, size = 1 + sizeStep, health = 1.25, speed = .9, attackSpeed = .9;
  const scaleFor = picks => Math.round((1 + sizeStep * Math.max(0, picks || 0)) * 1000) / 1000;
  const scale = owner => scaleFor(owner?.giantPicks || 0);
  const interval = owner => attackSpeed ** -(owner?.giantPicks || 0);
  G.LevelUp.STATS.push({
    id: 'giant', icon: 'giant', title: '倍化之術',
    desc: '體型 +20%、生命 ×1.25 並補血，移速與攻速 ×0.9。',
    apply: owner => {
      const prevPicks = Math.max(0, owner.giantPicks || 0);
      const prevScale = scaleFor(prevPicks);
      owner.giantPicks = prevPicks + 1;
      const nextScale = scaleFor(owner.giantPicks);
      const ratio = nextScale / prevScale;
      owner.anim.scale *= ratio;
      owner.r *= ratio;
      owner.bodyH *= ratio;
      owner.addMaxHp(owner.maxHp * (health - 1));
      owner.spdMul *= speed;
      owner.cdMul /= attackSpeed;
    }
  });
  G.Giant = { size, sizeStep, health, speed, attackSpeed, scaleFor, scale, interval };
})();
