/* Repeatable run-local health growth uses the maximum at the moment of selection. */
(() => {
  if (G.MaxHealthPercent) return;
  const perPick = .1;
  G.LevelUp.STATS.push({
    id: 'maxHealthPercent', icon: 'healthGrowth', title: '生命成長 +10%',
    desc: '最大生命 +10% 並補回新增血量（可疊加）。',
    apply: owner => owner.addMaxHp(owner.maxHp * perPick)
  });
  G.MaxHealthPercent = { perPick };
})();
