/* Repeatable run-local size and health growth with movement and attack tradeoffs. */
(() => {
  if (G.Giant) return;
  const size = 1.25, health = 1.25, speed = .9, attackSpeed = .9;
  const interval = owner => attackSpeed ** -(owner?.giantPicks || 0);
  G.LevelUp.STATS.push({
    id: 'giant', icon: 'giant', title: '倍化之術',
    desc: '體積 ×1.25、生命 ×1.25 並補血，移速與攻速 ×0.9。',
    apply: owner => {
      owner.giantPicks = (owner.giantPicks || 0) + 1;
      owner.anim.scale *= size;
      owner.r *= size;
      owner.bodyH *= size;
      owner.addMaxHp(owner.maxHp * (health - 1));
      owner.spdMul *= speed;
      owner.cdMul /= attackSpeed;
    }
  });
  G.Giant = { size, health, speed, attackSpeed, interval };
})();
