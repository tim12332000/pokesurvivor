"""Exercise Shadow-Eclipse Black Hole on the normal Digimon entry.

Uses real level-up cards, combat dispatch, enemy hits, atlas drawing, and
browser input with controlled encounters. It does not measure natural run pacing.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
from threading import Thread

from playwright.sync_api import sync_playwright

import test_shikamaru as base


OUT = base.ROOT / 'output' / 'shikamaru-black-hole-qa'

SETUP = r'''() => {
  const A=Acceptance,p=A.p(),H=G.NarutoShikamaruBlackHole,D=G.NarutoShikamaruDecoy;
  const hole='naruto-shikamaru-black-hole',lure='naruto-shikamaru-decoy';
  const apply=key=>{
    const card=G.LevelUp.offer(p,1000).find(c=>c.key===key);
    A.assert(card&&card.apply(p)!==false,'actual level-up card missing: '+key);
    return card;
  };
  const playing=fn=>{A.resume();try{return fn()}finally{A.pause()}};
  A.holeBuild=(quantity=false,withDecoy=true,level=7,rank=1)=>{
    A.reset();p.statsTaken={};p.level=level;p.moves=[G.Moves.instance('naruto-shikamaru')];
    apply('new:'+hole);
    if(withDecoy)apply('new:'+lure);
    for(let i=1;i<rank;i++)apply('up:'+hole);
    if(quantity)apply('stat:quantity');
    p.moves=p.moves.filter(m=>m.id===hole||m.id===lure);
    return p.moves.find(m=>m.id===hole);
  };
  A.holeStep=dt=>playing(()=>{G.Combat.updateFields(dt);p.anim.update(dt)});
  A.holeAdvance=(seconds)=>{for(let i=0;i<Math.ceil(seconds/.01);i++)A.holeStep(.01)};
  A.holeWait=(condition,message,seconds=16)=>{
    for(let i=0;i<Math.ceil(seconds/.01)&&!condition();i++)A.holeStep(.01);
    A.assert(condition(),message);
  };
  A.holeCast=()=>{
    playing(()=>G.Combat.tick(.01,p,0));
    const b=H.casts.find(b=>b.owner===p);
    A.assert(b,'normal Combat.tick did not auto-cast the learned black hole');
    return b;
  };
  A.holeDecoy=(owner=p)=>{
    const move=owner.moves.find(m=>m.id===lure);
    playing(()=>A.assert(D.cast(owner,move),'native decoy setup failed'));
    const d=D.decoys().find(d=>d.owner===owner);
    A.assert(d,'native decoy missing');
    return d;
  };
  A.holeWatch=(enemy,owner=p)=>{
    const hits=[],hurt=enemy.hurt;
    enemy.hurt=function(...args){
      const hp=this.hp,result=hurt.apply(this,args);
      if(args[7]===hole)hits.push({raw:args[0],loss:hp-this.hp,owner:args[6]===owner});
      return result;
    };
    return hits;
  };
  A.holeAt=(enemy,anchor)=>Math.hypot(enemy.x-anchor.x,enemy.y-anchor.y);
}'''

PROGRESSION = r'''() => {
  const A=Acceptance,p=A.p(),H=G.NarutoShikamaruBlackHole,ID='naruto-shikamaru-black-hole';
  const before=()=>G.LevelUp.offer(p,1000).some(c=>c.key==='new:'+ID);
  A.reset();p.level=6;p.moves=[G.Moves.instance('naruto-shikamaru')];
  A.assert(!before(),'black hole offered before Lv7');
  p.level=7;A.assert(before(),'black hole missing from actual Lv7 skill pool');
  const mon=p.mon; p.mon=G.DEX.find(m=>m.dex===30006);
  try{A.assert(!G.Moves.poolFor(p.mon).includes(ID),'black hole was offered to a different character')}
  finally{p.mon=mon}

  const runs=[];
  for(const quantity of [false,true]){
    const m=A.holeBuild(quantity),profile=H.profile(p,m);
    A.assert(profile.pulses===(quantity?4:3),'actual quantity card did not add one pull pulse');
    A.assert(Math.abs(profile.duration-(quantity?10.8:9.0))<1e-6,'unexpected 5x duration: '+profile.duration);
    A.assert(Math.abs(profile.pulseScale-.036)<1e-6&&Math.abs(profile.collapseScale-.13)<1e-6,'unexpected 1/5 damage scale');
    A.assert(Math.abs(profile.cd-18)<1e-6,'unexpected base cooldown');
    const centerEnemy=A.spawn(25,0),left=A.spawn(-105,-20),right=A.spawn(90,30);
    const hits=A.holeWatch(centerEnemy),d=A.holeDecoy(),b=A.holeCast();
    A.assert(b.center.x===d.x&&b.center.y===d.y,'same-owner decoy was not selected');
    A.assert(!hits.length,'cast dealt immediate damage before pull');
    const starts=[A.holeAt(left,d),A.holeAt(right,d)];
    p.x=48;p.y=20;
    A.holeWait(()=>b.collapsed,'closing hit did not resolve',profile.duration+1);
    const ends=[A.holeAt(left,d),A.holeAt(right,d)];
    A.assert(ends.every((n,i)=>n+10<starts[i]),'dispersed ground enemies were not pulled inward');
    A.assert(d.x===b.center.x&&d.y===b.center.y&&p.x===48&&p.y===20,'field or its caster drifted');
    A.assert(hits.length===profile.pulses+1&&hits.every(h=>h.loss>0&&h.owner),'missing real per-pulse or collapse damage / ownership');
    A.assert(hits.at(-1).loss>hits[0].loss,'closing hit did not exceed a pull beat');
    A.holeWait(()=>!H.casts.includes(b),'finished field remained active',profile.duration+1);
    runs.push({quantity,profile,starts,ends,hits,fixedCenter:{x:b.center.x,y:b.center.y}});
  }
  return runs;
}'''

LEVEL_GROWTH = r'''() => {
  const A=Acceptance,p=A.p(),H=G.NarutoShikamaruBlackHole,runs=[];
  const target=(x,y,boss=false)=>{
    const e=A.spawn(x,y,boss);
    if(e.x)e.x+=Math.sign(x)*e.r;
    if(e.y)e.y+=Math.sign(y)*e.r;
    return e;
  };
  const cases=[
    {level:7, rank:1, radius:180, collapse:80, pull:[0,0,0], close:[0,0]},
    {level:8, rank:1, radius:184, collapse:82, pull:[3,0,0], close:[0,0]},
    {level:17,rank:1, radius:220, collapse:100,pull:[3,0,0], close:[1,0]},
    {level:27,rank:1, radius:260, collapse:120,pull:[3,3,0], close:[1,0]},
    {level:47,rank:1, radius:260, collapse:120,pull:[3,3,0], close:[1,0]},
    {level:27,rank:5, radius:300, collapse:140,pull:[3,3,0], close:[1,1]},
  ];
  for(const {level,rank,radius,collapse,pull,close} of cases){
    const move=A.holeBuild(false,true,level,rank),profile=H.profile(p,move);
    A.assert(move.lvl===rank&&p.level===level,'fixture did not set requested character level and learn actual rank cards');
    A.assert(profile.radius===radius&&profile.collapseRadius===collapse,'wrong pull or closing radius at Lv.'+level+' R'+rank);
    A.spawn(35,0);
    const targets=[target(182,0),target(-230,0),target(305,0),target(0,90,true),target(0,-130,true)];
    const hits=targets.map(e=>A.holeWatch(e));
    G.EnemyMgr.rebuildGrid();
    const decoy=A.holeDecoy(),cast=A.holeCast(),before=targets.map(e=>A.holeAt(e,decoy));
    A.assert(cast.center.decoy===decoy&&cast.spec.radius===radius,'actual cast used a different radius or center');
    A.holeWait(()=>cast.age>=.85,'black hole did not reach the representative visual frame');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),widths=[];
    const drawImage=ctx.drawImage.bind(ctx);
    ctx.drawImage=(image,...rect)=>{
      if(typeof image.src==='string'&&image.src.includes('/shikamaru-black-hole.png'))widths.push(rect[6]);
      return drawImage(image,...rect);
    };
    G.Combat.drawGroundFields(ctx);
    A.assert(widths.length===1&&widths[0]>0,'actual atlas was not drawn after leveling');
    A.holeWait(()=>cast.pulsesDone===profile.pulses,'level growth fixture missed a pull beat');
    const pulled=hits.map(h=>h.length);
    A.holeWait(()=>cast.collapsed,'level growth fixture did not resolve closing hit');
    const after=targets.map(e=>A.holeAt(e,decoy));
    const closed=hits.map((h,i)=>h.length-pulled[i]);
    const draws=pulled.slice(0,3),bossCloses=closed.slice(3);
    A.assert(draws.every((n,i)=>n===pull[i]),'pull range boundary changed: '+level+' R'+rank+' '+JSON.stringify(draws));
    A.assert(bossCloses.every((n,i)=>n===close[i]),'closing range boundary changed: '+level+' R'+rank+' '+JSON.stringify(bossCloses));
    A.assert(pull.every((n,i)=>n>0?after[i]<before[i]:after[i]===before[i]),'boundary enemy did not obey pull radius');
    A.assert(after.slice(2).every((n,i)=>n===before[i+2]),'out-of-range enemy or stationary boss was drawn toward center');
    const baseline=runs[0];
    if(baseline){
      const actualScale=widths[0]/baseline.visualWidth;
      A.assert(Math.abs(actualScale-radius/baseline.radius)<.02,'drawn field did not grow with gameplay range');
    }
    runs.push({level,rank,radius,collapse,pulled,closed,before,after,visualWidth:widths[0]});
  }
  return runs;
}'''

GEOMETRY = r'''() => {
  const A=Acceptance,p=A.p(),H=G.NarutoShikamaruBlackHole,S=G.NarutoShikamaru;
  A.holeBuild();
  const boss=A.spawn(35,-30,true),open=A.spawn(98,-18),extra=A.spawn(-42,5),blocked=A.spawn(40,95),outside=A.spawn(700,20);
  const d=A.holeDecoy();
  const watch=[boss,open,extra,blocked,outside].map(e=>A.holeWatch(e));
  const originalPositions=[boss,open,extra,blocked,outside].map(e=>[e.x,e.y]);
  G.World.projectilePathClear=(ax,ay,bx,by)=>(ay<60)===(by<60);
  const b=A.holeCast();A.holeWait(()=>b.collapsed,'wall fixture never closed');
  const finalPositions=[boss,open,extra,blocked,outside].map(e=>[e.x,e.y]);
  A.assert(watch[0].some(hit=>hit.loss>0)&&JSON.stringify(finalPositions[0])===JSON.stringify(originalPositions[0]),'boss was moved or ignored by the field');
  A.assert(watch[1].some(hit=>hit.loss>0)&&A.holeAt(open,d)<Math.hypot(...originalPositions[1]),'visible enemy was not pulled and damaged');
  A.assert(watch[2].some(hit=>hit.loss>0),'third visible target was missed');
  A.assert(!watch[3].length&&!watch[4].length&&JSON.stringify(finalPositions.slice(3))===JSON.stringify(originalPositions.slice(3)),'wall or distance did not block traction or damage');

  const move=A.holeBuild();
  const captive=A.spawn(56,0);A.holeDecoy();
  const starter=G.Moves.instance('naruto-shikamaru');p.moves.push(starter);p.target=captive;
  A.resume();try{A.assert(S.cast(p,starter),'borrowed real shadow cast rejected')}finally{A.pause()}
  A.holeWait(()=>S.held(captive),'existing possession did not bind fixture');
  const heldAt=[captive.x,captive.y];A.spawn(-68,32);A.spawn(85,-27);
  const heldHits=A.holeWatch(captive),heldCast=A.holeCast();
  A.holeWait(()=>heldCast.pulsesDone>0,'held target test had no real pulse');
  A.assert(S.held(captive)&&captive.x===heldAt[0]&&captive.y===heldAt[1],'black hole moved an already-held enemy');
  A.assert(H.profile(p,move).pulses===3,'completed build leaked the previous quantity card');
  return {originalPositions,finalPositions,damageCounts:watch.map(h=>h.length),heldAt,heldDamage:heldHits};
}'''

LIFECYCLE = r'''() => {
  const A=Acceptance,p=A.p(),H=G.NarutoShikamaruBlackHole,out=[];
  for(const reason of ['pause','clear','death','world','unlearn','epoch']){
    A.holeBuild();
    const enemies=[A.spawn(35,0),A.spawn(-70,-10),A.spawn(95,30)],hits=enemies.map(e=>A.holeWatch(e));
    A.holeDecoy();const b=A.holeCast(),age=b.age,world=G.World;
    if(reason==='pause'){
      G.Combat.updateFields(3);
      A.assert(b.age===age&&hits.every(h=>!h.length),'paused field advanced or hit');
      out.push(reason);continue;
    }
    if(reason==='clear')G.Combat.clearFields(p);
    if(reason==='death')p.dead=true;
    if(reason==='world')G.World={...world};
    if(reason==='unlearn')p.moves=[];
    if(reason==='epoch')G.CombatPulse.beginRun();
    try{
      A.holeAdvance(2.5);
      A.assert(!H.casts.includes(b)&&hits.every(h=>!h.length),'cancelled field remained or hit: '+reason);
    }finally{G.World=world;p.dead=false}
    out.push(reason);
  }

  A.holeBuild();
  const enemies=[A.spawn(40,0),A.spawn(72,12),A.spawn(-91,20)],hits=enemies.map(e=>A.holeWatch(e));
  A.holeDecoy();const b=A.holeCast();
  for(const e of enemies){const hurt=e.hurt;e.hurt=function(...args){
    const result=hurt.apply(this,args);
    if(args[7]==='naruto-shikamaru-black-hole')G.Combat.clearFields(p);
    return result;
  }}
  A.holeAdvance(2.5);
  A.assert(hits.flat().length===1&&!H.casts.includes(b),'first hurt callback did not cancel remaining same-wave and later contacts');
  return {reasons:out,callbackHits:hits.map(h=>h.length)};
}'''

NATIVE = r'''(level) => {
  const A=Acceptance,p=A.p();A.holeBuild(false,true,level);
  const enemies=[A.spawn(35,5),A.spawn(-106,-35),A.spawn(110,30)];
  A.holeDecoy();p.x=-60;p.y=30;
  const ctx=document.getElementById('game').getContext('2d'),drawImage=ctx.drawImage.bind(ctx);
  const evidence=window.BlackHoleEvidence={level,startX:p.x,atlasDraws:0,rects:[],hits:enemies.map(e=>A.holeWatch(e))};
  ctx.drawImage=function(image,...rect){
    if(typeof image.src==='string'&&image.src.includes('/shikamaru-black-hole.png')){
      evidence.atlasDraws++;
      const frame=rect.slice(0,4).join(',');
      if(!evidence.rects.includes(frame))evidence.rects.push(frame);
    }
    return drawImage(image,...rect);
  };
  A.resume();
}'''


class QuietHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def log_message(self, format, *args):
        pass


class TestServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        # Chromium may abort source navigation when it redirects into portrait.
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


@contextmanager
def site_url(url, site_root):
    if url:
        yield url
        return
    handler = partial(QuietHandler, directory=str(site_root))
    with TestServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/.omx/digimon.html?lang=zh-TW'
        finally:
            server.shutdown()
            thread.join()


def boot(page, url, screenshot):
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function('''() => {
      const game=document.querySelector('#portrait-game')?.contentWindow||window;
      return game.PS_REDRAWN_READY&&game.G?.NarutoShikamaruBlackHole&&
        game.document.querySelector('#boot')?.classList.contains('hidden');
    }''')
    wrapper = page.query_selector('#portrait-game')
    game = wrapper.content_frame() if wrapper else page.main_frame
    if game.locator('#tap-start').is_visible():
        game.locator('#tap-start').click()
    game.locator('[data-quick-naruto="30017"]').click()
    card = game.locator('.launch-kit span[title*="影蝕黑洞"]')
    card.scroll_into_view_if_needed()
    assert 'Lv.7' in card.inner_text() and card.locator('svg, img, canvas').count() > 0
    assert card.evaluate('''e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth+1&&r.y>=0&&r.bottom<=innerHeight+1}''')
    page.screenshot(path=str(screenshot))
    game.locator('#scr-menu [data-go="play"]').click()
    game.wait_for_function('G.Game.player?.dex===30017&&G.Game.state==="playing"')
    game.evaluate(base.HARNESS)
    game.evaluate(base.SETUP)
    game.evaluate('window.BlackHoleWarmEnemy=Acceptance.spawn(1000,1000)')
    game.wait_for_function('!!G.ShikamaruReferenceGeometry.bodyFor(BlackHoleWarmEnemy)')
    game.evaluate('''async () => {
      const script = document.querySelector('script[src*="naruto-shikamaru-black-hole.js"]');
      const version = new URL(script.src).searchParams.get('data');
      const url = new URL('assets/naruto/shikamaru-black-hole.png', document.baseURI);
      if(version)url.searchParams.set('v',version);
      const atlas=new Image();atlas.src=url.href;await atlas.decode();
    }''')
    game.evaluate(SETUP)
    return game


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', help='Test an already hosted normal entry instead of serving local files.')
    parser.add_argument('--site-root', type=Path, default=base.ROOT)
    parser.add_argument('--out', type=Path, default=OUT)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    report = {'controlled': True, 'checks': {}, 'native': {}, 'errors': []}
    try:
        with site_url(args.url, args.site_root) as url, sync_playwright() as pw:
            report['url'] = url
            browser = pw.chromium.launch(executable_path=base.CHROME, headless=True)
            for label, width, height in [('desktop', 1100, 850), ('mobile390', 390, 844)]:
                page = browser.new_page(viewport={'width': width, 'height': height},
                                        is_mobile=width < 600, has_touch=width < 600,
                                        service_workers='block')
                page.on('pageerror', lambda error: report['errors'].append(str(error)))
                page.on('console', lambda msg: report['errors'].append(msg.text)
                        if msg.type == 'error' and '[Game]' in msg.text else None)
                game = boot(page, url, args.out/f'{label}-skill.png')
                if label == 'desktop':
                    for name, check in [('progression', PROGRESSION), ('levelGrowth', LEVEL_GROWTH), ('geometry', GEOMETRY),
                                        ('lifecycle', LIFECYCLE)]:
                        report['checks'][name] = game.evaluate(check)
                        print(f'{name} PASS', flush=True)

                level=7 if label == 'desktop' else 27
                game.evaluate(NATIVE, level)
                if label == 'desktop':
                    game.evaluate('window.focus()')
                    page.keyboard.down('KeyA')
                    try:
                        game.wait_for_function('''G.Game.player.x<BlackHoleEvidence.startX-12&&
                          G.NarutoShikamaruBlackHole.casts.length''', timeout=2500)
                    finally:
                        page.keyboard.up('KeyA')
                game.wait_for_function('''BlackHoleEvidence.atlasDraws>0&&
                  G.NarutoShikamaruBlackHole.casts.some(c=>c.age>.65&&c.age<1.35)''')
                page.screenshot(path=str(args.out/f'{label}-battle.png'))
                game.wait_for_function('''BlackHoleEvidence.rects.length>=8&&
                  BlackHoleEvidence.hits.every(h=>h.length>0)&&!G.NarutoShikamaruBlackHole.casts.length''', timeout=20000)
                report['native'][label] = game.evaluate('BlackHoleEvidence')
                page.close()
                print(f'{label} entry, cast and draw PASS', flush=True)
            browser.close()
        assert not report['errors'], report['errors']
        report['ok'] = True
    except Exception as error:
        report['failure'] = str(error)
        raise
    finally:
        (args.out/'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
