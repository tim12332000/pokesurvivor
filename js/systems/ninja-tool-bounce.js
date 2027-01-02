/* Run-local additive ricochets for physical, single-hit ninja tools. */
(() => {
  if (G.NinjaToolBounce) return;
  const range = 160;
  // Broad ninja-tool policy: all thrown physical / paper / bone / weapon projectiles qualify for ricochet!
  const tools = new Set([
    'naruto-pain',
    'naruto-kunai', 'naruto-shuriken', 'naruto-fuma-shuriken', 'naruto-rasenshuriken',
    'naruto-tenten', 'naruto-tenten-fuma', 'naruto-tenten-twin', 'naruto-tenten-tags',
    'naruto-kimimaro-bullets', 'naruto-kimimaro-boomerang',
    'naruto-konan', 'naruto-konan-shuriken', 'naruto-konan-spears',
    'naruto-newton', 'naruto-einstein',
    'naruto-haku', 'naruto-haku-suisho', 'naruto-haku-ice-wall',
    'naruto-shikamaru'
  ]);
  const trails = [], flashes = [];
  const alive = e => !!e && !e.dead && e.hp > 0 && !e.friendly;
  const count = owner => Math.max(0, Math.floor(owner?.ninjaToolBouncePicks || 0));
  const eligibleMove = id => tools.has(id);
  const eligible = owner => !!owner?.moves?.some(m => eligibleMove(m.id));
  function registerTool(id) {
    if (typeof id === 'string' && id) tools.add(id);
  }
  function clearVfx() {
    trails.length = 0;
    flashes.length = 0;
  }
  function recordBounce(fromX, fromY, toX, toY, color = '#a7ffeb') {
    if (![fromX, fromY, toX, toY].every(Number.isFinite)) return;
    const dx = toX - fromX, dy = toY - fromY, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const bend = Math.min(18, Math.max(6, len * 0.14)) * ((trails.length % 2 === 0) ? 1 : -1);
    const pts = [
      { x: fromX, y: fromY - 12 },
      { x: fromX + dx * 0.35 + nx * bend, y: fromY + dy * 0.35 + ny * bend - 12 },
      { x: fromX + dx * 0.68 - nx * bend * 0.65, y: fromY + dy * 0.68 - ny * bend * 0.65 - 12 },
      { x: toX, y: toY - 12 },
    ];
    if (trails.length >= 48) trails.shift();
    trails.push({ pts, color, age: 0, life: 0.30, world: G.World });
    if (flashes.length >= 48) flashes.shift();
    flashes.push({ x: fromX, y: fromY - 12, color, age: 0, life: 0.24, world: G.World });
  }
  function updateVfx(dt) {
    if (!(dt > 0)) return;
    for (let i = trails.length - 1; i >= 0; i--) {
      const tr = trails[i];
      tr.age += dt;
      if (tr.age >= tr.life || tr.world !== G.World) trails.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const fl = flashes[i];
      fl.age += dt;
      if (fl.age >= fl.life || fl.world !== G.World) flashes.splice(i, 1);
    }
  }
  function drawVfx(ctx) {
    if (!trails.length && !flashes.length) return;
    ctx.save();
    for (const tr of trails) {
      if (tr.world !== G.World || tr.pts.length < 2) continue;
      const alpha = Math.max(0, 1 - tr.age / tr.life);
      ctx.globalAlpha = alpha * 0.9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 5 * (0.55 + 0.45 * alpha);
      ctx.beginPath();
      ctx.moveTo(tr.pts[0].x, tr.pts[0].y);
      for (let i = 1; i < tr.pts.length; i++) ctx.lineTo(tr.pts[i].x, tr.pts[i].y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * (0.55 + 0.45 * alpha);
      ctx.stroke();
    }
    for (const fl of flashes) {
      if (fl.world !== G.World) continue;
      const u = Math.min(1, fl.age / fl.life);
      const alpha = 1 - u;
      const r = 6 + u * 16;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(fl.x, fl.y);
      // Expanding diamond flash
      ctx.fillStyle = fl.color;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      // White star cross
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, 0); ctx.lineTo(r * 1.15, 0);
      ctx.moveTo(0, -r * 1.15); ctx.lineTo(0, r * 1.15);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  function create(owner, id, picks = count(owner)) {
    return eligibleMove(id) && picks > 0 ? { remaining:picks, seen:new Set(), range, chaining:false, world:G.World } : null;
  }
  function nearest(origin, seen, radius = range) {
    return [...new Set(G.EnemyMgr.queryCircle(origin.x,origin.y,radius))]
      .filter(e => alive(e) && !seen.has(e) && Math.hypot(e.x-origin.x,e.y-origin.y)<=radius)
      .sort((a,b) => (a.x-origin.x)**2+(a.y-origin.y)**2-(b.x-origin.x)**2-(b.y-origin.y)**2)
      .find(e => G.World.projectilePathClear(origin.x,origin.y,e.x,e.y));
  }
  function finishProjectile(p) {
    const state=p.toolBounce;if(!state?.chaining)return;
    state.chaining=false;p.ninjaToolTarget=null;
    if(p.fumaReturn) {
      p.back=!!state.returning;p.boom=p.t||Number.EPSILON;
      if(state.returning)p.returnAt=p.t-(state.returnElapsed||0);
      p.life=p.t+Math.hypot(p.x-p.owner.x,p.y-p.owner.y)/(p.bsp||Math.hypot(p.vx,p.vy)||1)+.5;
    }
  }
  function redirectProjectile(p, victim, opts = null) {
    const state=p.toolBounce;if(!state)return false;
    state.seen.add(victim);
    const target=state.remaining>0&&!p.owner?.dead?nearest(victim,state.seen,state.range):null;
    if(!target){finishProjectile(p);return false;}
    if(!state.chaining){state.returning=!!p.back;state.returnElapsed=Math.max(0,p.t-(p.returnAt||0));}
    state.remaining--;state.chaining=true;p.ninjaToolTarget=target;
    if(!opts?.silentVfx)recordBounce(victim.x,victim.y,target.x,target.y,p.color||'#a7ffeb');
    const speed=Math.hypot(p.vx,p.vy)||1,angle=Math.atan2(target.y-victim.y,target.x-victim.x);
    p.x=p.px=victim.x;p.y=p.py=victim.y;p.vx=Math.cos(angle)*speed;p.vy=Math.sin(angle)*speed;
    p.t=0;p.life=state.range/speed+.2;
    if(p.fumaReturn){p.fumaCurve=null;p.fumaSweep=null;p.back=false;p.boom=Infinity;p.fumaSpent=false;}
    return true;
  }
  function aimProjectile(p) {
    const state=p.toolBounce;if(!state?.chaining)return;
    if(!alive(p.ninjaToolTarget))p.ninjaToolTarget=nearest(p,state.seen,state.range);
    const target=p.ninjaToolTarget;
    if(!target){finishProjectile(p);return;}
    const speed=Math.hypot(p.vx,p.vy),angle=Math.atan2(target.y-p.y,target.x-p.x);
    p.vx=Math.cos(angle)*speed;p.vy=Math.sin(angle)*speed;
  }
  function redirectRod(p, victim, opts = null) {
    const state=p.toolBounce;if(!state)return false;
    state.seen.add(victim);
    const target=state.remaining>0&&!p.owner.dead?nearest(victim,state.seen,state.range):null;
    if(!target)return false;
    state.remaining--;state.chaining=true;p.ninjaToolTarget=target;
    if(!opts?.silentVfx)recordBounce(victim.x,victim.y,target.x,target.y,'#a7ffeb');
    p.x=victim.x;p.y=victim.y;p.angle=Math.atan2(target.y-p.y,target.x-p.x);p.distance=0;p.range=state.range;
    return true;
  }
  function aimRod(p) {
    const state=p.toolBounce;if(!state?.chaining)return;
    if(!alive(p.ninjaToolTarget))p.ninjaToolTarget=nearest(p,state.seen,Math.max(0,p.range-p.distance));
    if(p.ninjaToolTarget)p.angle=Math.atan2(p.ninjaToolTarget.y-p.y,p.ninjaToolTarget.x-p.x);
  }
  if (G.Combat) {
    const oldUpdate = G.Combat.updateFields;
    const oldAir = G.Combat.drawAirFields;
    const oldClear = G.Combat.clearFields;
    G.Combat.updateFields = function(dt) { const r = oldUpdate.call(this, dt); updateVfx(dt); return r; };
    G.Combat.drawAirFields = function(ctx) { oldAir.call(this, ctx); drawVfx(ctx); };
    G.Combat.clearFields = function(owner) { if (!owner) clearVfx(); return oldClear.call(this, owner); };
  }
  G.NinjaToolBounce={count,eligibleMove,eligible,registerTool,tools,create,nearest,redirectProjectile,aimProjectile,redirectRod,aimRod,recordBounce,clearVfx,debugVfx:()=>({trails,flashes}),range};
  G.LevelUp.STATS.push({id:'ninjaToolBounce',icon:'tentenBounce',title:'忍具連彈 +1',eligible,
    desc:'投擲型忍具命中後額外彈跳 +1 次（可疊加）。',
    apply:owner=>{owner.ninjaToolBouncePicks=count(owner)+1;}});
})();
