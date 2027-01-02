/* Run-local feedback and choices. Recorded losses are HP+shield, not overkill DPS. */
(() => {
  let run=null,overlay=null,overlayCleanup=null,suppressedUntil=0;
  const causes={contact:'近身碰撞',projectile:'敵方飛彈',hazard:'地面危險',other:'其他／持續傷害'};
  const alive=a=>a&&!a.dead&&a.hp>0;
  const controlled=a=>a===G.Game.player||G.SelfClones?.isActor(a);
  function closeOverlay(){overlayCleanup?.();overlayCleanup=null;overlay?.remove();overlay=null;}
  function reset(){closeOverlay();suppressedUntil=0;run={owner:G.Game.player,damage:{},received:{},casts:{},waits:{},fifthBossDefeated:false,fifthEnemy:null,fifthProcessed:false,milestoneShown:false};}
  function current(){if(!run||run.owner!==G.Game.player)reset();return run;}
  function snapshot(){const s=current();return {damage:{...s.damage},received:{...s.received},casts:{...s.casts},waits:{...s.waits},fifthBossDefeated:s.fifthBossDefeated,milestoneShown:s.milestoneShown};}
  const start=G.Game.startRun;
  G.Game.startRun=function(...args){const result=start.apply(this,args);if(result?.then)return result.then(value=>{reset();return value;});reset();return result;};
  const enemyHurt=G.Enemy.prototype.hurt;
  G.Enemy.prototype.hurt=function(amount,color,dx,dy,knock,eff,owner,moveId){
    const before=Math.max(0,this.hp)+Math.max(0,this.shield||0),result=enemyHurt.apply(this,arguments);
    if(controlled(owner)&&moveId){const lost=Math.max(0,before-Math.max(0,this.hp)-Math.max(0,this.shield||0));
      if(lost){const s=current(),category=G.DamageSplash?.isSecondary()?'擴散':owner!==G.Game.player?'分身':moveId==='jjk-yuta-rika'?'里香':moveId==='jjk-uro-screen'?'反射':'直接';
        const key=category+'・'+(G.Moves.BY_ID[moveId]?.name||moveId);s.damage[key]=(s.damage[key]||0)+lost;}}
    return result;
  };
  const playerHurt=G.Player.prototype.hurt;
  G.Player.prototype.hurt=function(amount,type,pure,meta){const hp=this.hp,result=playerHurt.apply(this,arguments);
    if(this===G.Game.player&&hp>this.hp){const cause=causes[meta?.cause]||causes.other,s=current();s.received[cause]=(s.received[cause]||0)+hp-this.hp;}return result;};
  const cast=G.Player.prototype.cast;
  G.Player.prototype.cast=function(move,...args){if(controlled(this)&&move?.id){const s=current(),key=(this===G.Game.player?'本體':'分身')+'・'+move.name;s.casts[key]=(s.casts[key]||0)+1;}return cast.call(this,move,...args);};
  const die=G.Enemy.prototype.die;
  G.Enemy.prototype.die=function(...args){const wasDead=this.dead,result=die.apply(this,args);if(!wasDead&&this.dead&&this.mainBossSlot===4&&!this.remote&&!this.judge){const s=current();s.fifthBossDefeated=true;s.fifthEnemy=this;}return result;};
  const enemyUpdate=G.EnemyMgr.update;
  G.EnemyMgr.update=function(...args){const result=enemyUpdate.apply(this,args),s=current();if(s.fifthEnemy&&!G.EnemyMgr.all().includes(s.fifthEnemy))s.fifthProcessed=true;return result;};
  function showChoice(title,description,choices){
    if(overlay)return false;
    return G.Game.openChoice(finish=>{
      overlay=document.createElement('div');overlay.id='council-choice';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label',title);
      overlay.style.cssText='position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:#08111dd9;padding:16px';
      const box=document.createElement('section');box.className='box';box.style.cssText='max-width:620px;width:100%;max-height:85vh;overflow:auto;padding:20px';
      const h=document.createElement('h2');h.textContent=title;const p=document.createElement('p');p.textContent=description;box.append(h,p);
      for(const choice of choices){const button=document.createElement('button');button.className='btn';button.style.cssText='width:100%;min-height:48px;margin-top:10px;white-space:normal;text-align:left';
        button.textContent=choice.title+(choice.desc?' — '+choice.desc:'');button.onclick=()=>{if(choice.apply?.()===false)return;overlay?.remove();overlay=null;finish();choice.after?.();};box.append(button);}
      overlay.append(box);document.body.append(overlay);box.querySelector('button')?.focus();
    });
  }
  function showMasteryChoice(player,options){
    if(overlay)return false;
    return G.Game.openChoice(finish=>{
      overlay=document.createElement('div');overlay.id='council-choice';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','黃金羈絆精通');
      overlay.style.cssText='position:fixed;inset:0;z-index:1000;display:grid;place-items:center;background:rgba(5,9,20,0.88);padding:12px;backdrop-filter:blur(3px)';
      const box=document.createElement('section');box.className='box';
      box.style.cssText='width:min(520px,100%);max-height:90vh;overflow:auto;padding:16px 16px 14px;border:2px solid #ffd24d;border-radius:14px;background:linear-gradient(180deg,#161d38 0%,#0e1428 100%);box-shadow:0 0 32px rgba(255,210,77,0.28),0 18px 40px rgba(0,0,0,0.6)';
      const countBadge=(player.bonds||0)>1?` <span style="display:inline-block;padding:1px 8px;border-radius:99px;background:#ffd24d;color:#1a1300;font-size:13px;font-weight:800;vertical-align:middle">×${player.bonds}</span>`:'';
      const head=document.createElement('div');head.style.cssText='text-align:center;margin-bottom:10px';
      head.innerHTML=`<h2 style="margin:0 0 4px;color:#ffd24d;font-size:20px;letter-spacing:0.6px;text-shadow:0 0 12px rgba(255,210,77,0.45)">✦ 黃金羈絆精通 ✦${countBadge}</h2>`+
        `<p style="margin:0;font-size:12px;color:#cbd6f5;line-height:1.5;text-shadow:none">單次雙重強化・必贈<b style="color:#6ef0a5">回血 30%</b>＋<b style="color:#ffd24d">換牌 +1</b><br><span style="color:#9eb0de">不升級、少打斷</span> · <span style="white-space:nowrap">按 1-${options.length} 快選</span></p>`;
      box.append(head);
      const list=document.createElement('div');list.style.cssText='display:grid;gap:8px';
      const buttons=[];
      const chooseAndClose=(applyFn,afterFn)=>{
        if(applyFn?.()===false)return;
        closeOverlay();finish();afterFn?.();
      };
      options.forEach((card,idx)=>{
        const btn=document.createElement('button');btn.type='button';btn.className='btn mastery-card';
        const tint=card.color||'#ffd24d';
        btn.style.cssText='width:100%;min-height:62px;padding:9px 11px;display:flex;align-items:center;gap:10px;text-align:left;white-space:normal;border:1px solid rgba(255,210,77,0.45);border-radius:11px;background:linear-gradient(90deg,rgba(255,210,77,0.10),rgba(23,33,66,0.92));box-shadow:0 2px 0 rgba(0,0,0,0.38);color:#f3f6ff;text-shadow:none;font-family:system-ui,-apple-system,"Microsoft JhengHei",sans-serif;cursor:pointer;line-height:1.38';
        const badge=escaped(card.masteryBadge||'雙重精通');
        const descHtml=escaped(card.desc||'').replace(/\n/g,'<br>');
        const iconHtml=G.Icons?.html?G.Icons.html(card.icon,32):'';
        btn.innerHTML=
          `<span style="flex:0 0 42px;width:42px;height:42px;border-radius:10px;display:grid;place-items:center;background:${escaped(tint)}33;border:1px solid ${escaped(tint)}88">${iconHtml}</span>`+
          `<span style="flex:1 1 auto;min-width:0">`+
            `<span style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:3px">`+
              `<strong style="font-size:14.5px;color:#fff;font-weight:700">${escaped(card.title)}</strong>`+
              `<span style="display:inline-block;padding:2px 7px;border-radius:99px;background:#ffd24d;color:#201600;font-size:11px;font-weight:800;line-height:1.15;text-shadow:none">${badge}</span>`+
            `</span>`+
            `<span style="display:block;font-size:12px;color:#c9d4f2;font-weight:400">${descHtml}</span>`+
          `</span>`+
          `<span style="flex:0 0 24px;width:24px;height:24px;border-radius:6px;display:grid;place-items:center;background:rgba(255,210,77,0.18);border:1px solid rgba(255,210,77,0.5);color:#ffd24d;font-size:12px;font-weight:800;text-shadow:none">${idx+1}</span>`;
        btn.onclick=()=>chooseAndClose(()=>G.JujutsuGrowth.applyBondCard(player,card));
        list.append(btn);buttons.push(btn);
      });
      box.append(list);
      const defer=document.createElement('button');defer.type='button';defer.className='btn ghost';
      defer.style.cssText='width:100%;min-height:40px;margin-top:10px;border-radius:9px;font-size:12.5px;color:#b8c4e4;border:1px solid rgba(184,196,228,0.28);background:rgba(15,22,44,0.75);box-shadow:none;text-shadow:none;font-family:system-ui,-apple-system,"Microsoft JhengHei",sans-serif;cursor:pointer';
      defer.textContent='暫存羈絆（30 秒後再提醒）';
      defer.onclick=()=>chooseAndClose(()=>{suppressedUntil=G.Game.st.time+30;});
      box.append(defer);
      const onKey=ev=>{
        if(ev.repeat||ev.ctrlKey||ev.metaKey||ev.altKey)return;
        const n=Number(ev.key);
        if(n>=1&&n<=buttons.length){ev.preventDefault();buttons[n-1].click();}
      };
      window.addEventListener('keydown',onKey);
      overlayCleanup=()=>window.removeEventListener('keydown',onKey);
      overlay.append(box);document.body.append(overlay);buttons[0]?.focus();
    });
  }
  function offerMastery(player){
    if(player!==G.Game.player||!alive(player)||G.Game.st.time<suppressedUntil)return false;
    const state=G.JujutsuGrowth?.bondState(player);if(state?.mode!=='growth'||!state.options?.length)return false;
    return showMasteryChoice(player,state.options.slice(0,4));
  }
  const update=G.Combat.updateFields;
  G.Combat.updateFields=function(dt){const result=update.call(this,dt),s=current();
    if(G.Game.state==='playing'&&dt>0&&alive(G.Game.player))for(const move of G.Game.player.moves){
      const api=G.Game.player.dex===30013?G.JujutsuYuta:G.Game.player.dex===30014?G.JjkRyu:G.JjkUro;
      if(move.jujutsuSkill&&api?.statusFor?.(G.Game.player,move).state==='queued')s.waits[move.name]=(s.waits[move.name]||0)+dt;
    }
    if(s.fifthBossDefeated&&s.fifthProcessed&&!s.milestoneShown&&G.Game.state==='playing'&&alive(G.Game.player)){
      if(showChoice('五首領里程碑','已擊敗第五個既定主線首領（完成 10 分鐘主線挑戰）。可現在結算，或繼續無盡與 12 分鐘阿爾宙斯審判；現在離開不會自動拾取地上戰利品。',[
        {title:'繼續挑戰',apply:()=>{s.milestoneShown=true;}},
        {title:'現在結算',apply:()=>{s.milestoneShown=true;},after:()=>G.Game.quit()}
      ]))s.milestoneShown=true;
    }return result;
  };
  const escaped=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function summary(){const s=snapshot(),list=(data,limit)=>Object.entries(data).sort((a,b)=>b[1]-a[1]).slice(0,limit).map(([name,value])=>`<li>${escaped(name)}：${Math.round(value*10)/10}</li>`).join('')||'<li>尚無紀錄</li>';
    return `<section class="box" id="run-insights" style="grid-column:1/-1;min-width:0"><h3>本局回顧</h3><p>傷害按實際生命與護盾減少記錄，不含過量傷害。</p><h4>主要承傷來源</h4><ul>${list(s.received,3)}</ul><h4>輸出貢獻</h4><ul>${list(s.damage,10)}</ul><h4>實際施放次數</h4><ul>${list(s.casts,10)}</ul><h4>就緒時動作等待（遊戲秒）</h4><ul>${list(s.waits,6)}</ul></section>`;}
  const over=G.RunUI.showOver;
  G.RunUI.showOver=function(...args){const result=over.apply(this,args);document.getElementById('over-stats')?.insertAdjacentHTML('beforeend',summary());return result;};
  function skillState(player,move){
    if(player?.dex===30022&&G.NarutoDeidara?.supports(move))return G.NarutoDeidara.statusFor?.(player,move)||{label:'起爆黏土',fraction:0};
    if(player?.dex===30023&&G.NarutoNeji?.supports(move))return G.NarutoNeji.statusFor?.(player,move)||{label:'柔拳',fraction:0};
    if(player?.dex===30024&&G.NarutoKonan?.supports(move))return G.NarutoKonan.statusFor?.(player,move)||{label:'式紙',fraction:0};
    if(player?.dex===30025&&G.NarutoNewton?.supports(move))return G.NarutoNewton.statusFor?.(player,move)||{label:'萬有引力',fraction:0};
    if(player?.dex===30026&&G.NarutoEinstein?.supports(move))return G.NarutoEinstein.statusFor?.(player,move)||{label:'相對論',fraction:0};
    if(player?.dex===30027&&G.NarutoChoji?.supports(move))return G.NarutoChoji.statusFor?.(player,move)||{label:'倍化術',fraction:0};
    if(player?.dex===30028&&G.NarutoHaku?.supports(move))return G.NarutoHaku.statusFor?.(player,move)||{label:'冰遁',fraction:0};
    if(player?.dex===30029&&G.NarutoZabuza?.supports(move))return G.NarutoZabuza.statusFor?.(player,move)||{label:'血鐵',fraction:0};
    if(player?.dex===30017&&G.NarutoShikamaru?.supports(move))return G.NarutoShikamaru.statusFor?.(player,move)||{label:'戰術連動',fraction:0};
    if(!move?.id?.startsWith('jjk-'))return null;
    const api=player.dex===30013?G.JujutsuYuta:player.dex===30014?G.JjkRyu:G.JjkUro;
    if(player.dex===30013){
      const s=api?.stateFor?.(player);
      if(s?.release?.m.id===move.id){
        const f=s.release,label=f.phase==='approach'?'放出就位':f.phase==='charge'?'共同蓄力':f.pulseIndex<f.count?'純愛砲 '+f.pulseIndex+'/'+f.count:'放出收勢';
        return {label,fraction:f.phase==='charge'?Math.max(0,1-f.phaseAge/G.Jujutsu.power.yuta.releaseCharge):1-f.pulseIndex/f.count};
      }
      if(move.id==='jjk-yuta-manifest'&&s&&s.manifestUntil>s.clock){const left=s.manifestUntil-s.clock;return {label:'顯現 '+left.toFixed(1)+'s',fraction:left/G.Jujutsu.power.yuta.manifestDuration};}
      if(move.id==='jjk-yuta-rika'&&s?.rika){const r=s.rika;return {label:r.phase==='strike'?(r.full?'雙人 ':'協擊 ')+r.strikeIndex+'/'+r.strikeCount:r.phase==='return'?'回身中':'追擊中',fraction:r.phase==='strike'?1-r.strikeIndex/r.strikeCount:0};}
      if(move.id==='jjk-yuta-resonance')return {label:s?.action?.kind==='resonance'?'共鳴終擊':s?.pendingResonance?.length?'待共鳴':'終擊連動',fraction:0};
    }
    if(player.dex===30015){
      const field=api?.effects?.findLast(b=>b.owner===player&&b.id===move.id);
      if(field&&move.id!=='jjk-uro')return {label:(field.mode==='uro-counter'?'反擊 ':field.mode==='uro-echo'?'殘響 ':'裂波 ')+Math.max(0,field.pulseIndex+1)+'/'+field.pulseCount,fraction:1-Math.max(0,field.pulseIndex+1)/field.pulseCount};
      if(move.id==='jjk-uro-screen'){const screen=api?.stateFor?.(player)?.screen;if(screen)return {label:'反射 '+screen.budget,fraction:Math.min(1,screen.budget/Math.max(1,screen.initialBudget??api.fractureProfile(player,move).budget))};}
      if(move.id==='jjk-uro-echo')return {label:'殘響連動',fraction:0};
    }
    if(move.id==='jjk-ryu-spread'){
      const status=api?.statusFor?.(player,move);
      if(status?.state==='active')return {label:({rise:'升空 ',orbit:'索敵 ',seek:'追擊 '}[status.phase]||'砲彈 ')+status.count,
        fraction:Math.max(0,Math.min(1,status.remaining/Math.max(.01,status.duration)))};
    }
    if(move.id==='jjk-ryu-ring'){
      const status=api?.statusFor?.(player,move);
      if(status?.state==='active')return {label:'圓環 '+Math.min(status.count,(status.lapIndex??0)+1)+'/'+status.count,
        fraction:Math.max(0,Math.min(1,status.remaining/Math.max(.01,status.duration)))};
      const ringCast=api?.pose?.(player);
      if(ringCast?.mode==='jjk-ryu-ring')return {label:'繞身蓄力',fraction:Math.max(0,1-ringCast.age/ringCast.charge)};
    }
    if(move.id==='jjk-ryu-maximum'){
      const barrage=api?.pose?.(player);
      if(barrage?.mode==='jjk-ryu-maximum')return barrage.released?
        {label:'連轟 '+(barrage.volleyIndex+1)+'/'+barrage.volleyCount,fraction:1-(barrage.volleyIndex+1)/barrage.volleyCount}:
        {label:'巨砲蓄力',fraction:Math.max(0,1-barrage.age/barrage.charge)};
    }
    const status=api?.statusFor?.(player,move);
    if(status){const remaining=Math.max(0,(status.state==='recovering'?status.recoveryRemaining:status.remaining)||0),labels={casting:'施放中',queued:'待出手',ready:'就緒'},waiting={pressure:'等近敵',encounter:'等敵群',projectile:'等敵彈',threat:'等來襲'};
      const label=status.state==='active'?(move.id==='jjk-yuta-manifest'?'顯現 ':'作用 ')+remaining.toFixed(1)+'s':
        ['recovery','recovering'].includes(status.state)?'恢復 '+remaining.toFixed(1)+'s':status.state==='charging'?'蓄能 '+(status.coreCharge||0)+'/'+(status.chargeRequired||3):
        status.state==='waiting'?(waiting[status.reason]||'等待時機'):status.state==='cooldown'?remaining.toFixed(1)+'s':
        status.reason==='riposte'?(status.state==='queued'?'待反擊':'反擊就緒'):labels[status.state]||'就緒';
      return {label,fraction:status.state==='charging'?1-(status.coreCharge||0)/(status.chargeRequired||3):status.state==='active'?remaining/(move.duration||6):Math.min(1,remaining/Math.max(.05,(move.recovery||move.cd)*player.cdMul))};}
    const s=api?.stateFor(player),action=api?.pose?.(player)||api?.poseFor?.(player)||s?.action;
    const manifest=player.dex===30013?G.JujutsuYuta.inspect(player)?.manifestRemaining||0:0;
    if(move.id==='jjk-yuta-manifest'&&manifest>0)return {label:'顯現 '+manifest.toFixed(1)+'s',fraction:manifest/8};
    if(move.id==='jjk-yuta-rika'&&s?.rika)return {label:'協擊中',fraction:0};
    if(action&&(action.m?.id||action.id)===move.id)return {label:'施放中',fraction:0};
    if(move.t>0)return {label:(move.id==='jjk-yuta-manifest'?'恢復 ':'')+move.t.toFixed(1)+'s',fraction:Math.min(1,move.t/Math.max(.05,move.cd*player.cdMul))};
    return {label:action?'待出手':'就緒',fraction:0};
  }
  G.RunInsights={snapshot,skillState,offerMastery,summary};
})();
