/* Shared run-card benefits and capability-based legendary rewards. */
(() => {
  'use strict';
  if (G.JujutsuGrowth) return;
  const MAX_Q=G.Quantity?.config.maxPicks||20, factor=G.Quantity?.config.perPick||1.25;
  const nativeOffer=G.LevelUp.offer, probeCache=new Map(), rewardOffers=new WeakMap(), customConsumers=new Map();
  const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
  const rank=m=>Math.max(1,Math.min(5,m.lvl||1));
  const fmt=n=>String(Math.round(finite(n)*100)/100);
  const picks=p=>Math.max(0,Math.floor(p.quantityPicks??p.quantityBonus??0));
  const count=(p,base,cap=Infinity)=>Math.min(cap,G.Quantity?.count(p,base)??Math.max(1,Math.floor(base*factor**picks(p))));
  function withQuantity(p,q){
    const copy=Object.create(p);Object.defineProperties(copy,{quantityPicks:{value:q},quantityBonus:{value:q}});return copy;
  }
  function vector(p,m){
    const mode=m.digiMode||'',i=rank(m)-1;
    if(mode==='shikamaru-decoy'&&G.NarutoShikamaruDecoy){const profile=G.NarutoShikamaruDecoy.profile(p,m);return {留影數:profile.count,留影秒數:profile.life,誘敵半徑:profile.range};}
    if(mode==='shikamaru-mass'&&G.NarutoShikamaruMass){const profile=G.NarutoShikamaruMass.profile(p,m);return {圓區半徑:profile.radius,拘束秒數:profile.bindDuration};}
    if(mode==='shikamaru-black-hole'){
      const profile=G.NarutoShikamaruBlackHole?.profile(p,m);
      return profile?{[G.I18n.t('黑洞牽引波次')]:profile.pulses}:null;
    }
    if(mode==='shikamaru-orbs'){
      const profile=G.NarutoShikamaruOrbs?.profile(p,m);
      return profile?{[G.I18n.t('影子黑球數')]:profile.count}:null;
    }
    if(mode.startsWith('shikamaru-')&&G.NarutoShikamaru){
      if(mode==='shikamaru-tactics')return null;
      const pfile=G.NarutoShikamaru.profile(p,m);
      if(mode==='shikamaru-trap')return {札位容量:pfile.traps,每札爆破輪次:pfile.blastRounds,爆破半徑:pfile.radius};
      if(mode==='shikamaru-sewing')return {高拱穿刺輪次:pfile.pulses};
      if(mode==='shikamaru-strangle')return {收緊目標:pfile.chainTargets,收緊波次:pfile.pulses};
      return {同時捕捉:pfile.branches,每目標苦無:pfile.kunaiRounds,捕捉射程:pfile.range};
    }
    if(customConsumers.has(mode))return customConsumers.get(mode)(p,m);
    if(mode==='jjk-ryu-spread')return {追蹤砲彈:count(p,G.Jujutsu.power.ryu.scatterBases[i],G.Jujutsu.power.ryu.scatterCap)};
    if(mode==='jjk-ryu-ring')return {圓環輪次:count(p,G.Jujutsu.power.ryu.ringBases[i],G.Jujutsu.power.ryu.ringCap)};
    if(mode==='jjk-ryu-maximum')return {追加重砲:count(p,m.barrageBase??[4,5,6,7,8][i],16)};
    if(mode==='yuta-rika'){
      const config=G.Jujutsu.power.yuta,base=config.rikaBases[i];
      return {協擊拳數:count(p,base,config.rikaCap),
        ...(p.moves?.some(move=>move.digiMode==='yuta-manifest')?{顯現拳數:count(p,base*2,config.fullCap)}:{})};
    }
    if(mode==='yuta-manifest'){
      const config=G.Jujutsu.power.yuta;
      return {放出射程:config.releaseRanges[i],每路半徑:config.releaseRadii[i],每路基傷:config.releaseDamage[i]};
    }
    if(mode==='yuta-love'){
      const config=G.Jujutsu.power.yuta;
      return {雙源脈衝:count(p,config.loveBases[i],config.loveCap)};
    }
    if(mode==='uro-thin-ice'||mode==='uro-collapse')return {裂面波次:count(p,G.Jujutsu.power.uro.waveBases[i],G.Jujutsu.power.uro.waveCap)};
    if(mode==='uro-screen'){
      const config=G.Jujutsu.power.uro;
      return {反射容量:count(p,config.screenBudgets[i],config.screenCap),反擊波次:count(p,config.waveBases[i],config.waveCap)};
    }
    if(mode==='uro-echo')return {殘響次數:count(p,G.Jujutsu.power.uro.echoBases[i],G.Jujutsu.power.uro.echoCap)};
    if(m.jujutsuSkill)return null;
    if(mode==='shadow-clones')return {影分身:count(p,G.NarutoClones?.config.counts[i]||[8,10,12,14,16][i])};
    if(mode==='chidori-chain')return {追擊:count(p,G.NarutoChidori?.config.counts[i]||[5,10,15,18,22][i])};
    if(mode==='lee-lotus')return {束縛目標:count(p,3,12)};
    if(mode==='lee-reverse-lotus')return {束縛目標:count(p,10,40),連擊:count(p,5+2*i)};
    if(mode==='gaara-sand-burst')return {砂彈:count(p,m.count||3)};
    if(mode==='gaara-coffin')return {束縛目標:count(p,Math.min(10,1+(p.level||1)),30)};
    if(m.id==='naruto-sand-shield'||mode==='gaara-shield'||mode==='gaara-sand-guard'){
      const c=G.NarutoSandGuard?.config;if(!c)return null;
      return {砂護衛:count(p,(c.capacities[i]||1)+Math.max(1,p.level||1),c.maxGuardians)};
    }
    if(mode==='kimimaro-willow')return {目標:count(p,4,8)};
    if(mode==='kimimaro-camellia')return {目標:count(p,4,12)};
    if(mode==='kimimaro-bullets')return {指骨:count(p,5,15)};
    if(mode==='kimimaro-boomerang')return {骨迴旋:count(p,m.count||1,16),穿透:(m.pierce||0)+picks(p)};
    if(mode==='temari-roaming')return {小龍捲:G.NarutoTemari.roamingProfile(p,m).count};
    if(mode==='temari-reflect')return {反射副本:1+picks(p)};
    if(G.NarutoTemari?.supports(mode)&&mode!=='temari-mastery'){
      if(mode==='temari-great-scythe'){
        const h=G.NarutoTemari.heavyFor(p,m),chain=G.NarutoTemari.windChainProfile?.(p,m);
        return {射程:h.range,推退:h.pushDistance,扇角:Math.round(h.arc*180/Math.PI),
          ...(chain?.enabled?{[G.I18n.t('引爆風結')]:chain.triggerLimit,[G.I18n.t('風爆連切')]:chain.cuts,[G.I18n.t('風爆半徑')]:chain.radius}:{})};
      }
      // snapshot() creates actor state; derive its public count formulas without
      // calling it for temporary quantity previews.
      const Q=picks(p),L=G.NarutoTemari.mastery(p).L,chain=G.NarutoTemari.windChainProfile?.(p);
      const seeds=chain?.enabled?{[G.I18n.t('殘風結')]:chain.seedLimit}:{};
      if(mode==='temari-wind')return {風刃:3+Q,切擊:L?1+L+Q:1,...(L?seeds:{})};
      if(mode==='temari-typhoon')return {颱風:1+Q,彈數:[3,4,5,6,8][i]+(L?L+Q:0),...seeds};
      return {協戰:1+Q,切擊:[4,4,5,5,6][i]+(L?L+Q:0)};
    }
    if(G.NarutoPain?.supports(mode)){
      const n=G.NarutoPain.projectileCount(p,m);return n>0?{投射物:n}:null;
    }
    if(mode.startsWith('tenten-')&&!['tenten-mastery','tenten-bounce','tenten-guard'].includes(mode))return {忍具:count(p,m.count||1)};
    if(mode==='kusanagi-orbit')return {草薙劍:count(p,m.count||1)};
    if(m.id==='naruto-lee')return {旋踢段數:count(p,m.count||1)};
    if(m.digimonSkill)return ['shot','nova','melee','dual'].includes(mode)?{數量:count(p,m.count||1)}:null;
    if(['projectile','nova','boomerang','chain','mine','meteor','turret','orbit','cone','trail','buff'].includes(m.kind))
      return {數量:count(p,m.kind==='trail'?18:m.count||m.stacks||1),...(['projectile','nova','cone'].includes(m.kind)?{穿透:(m.pierce||0)+picks(p)}:{})};
    return null;
  }
  const different=(a,b)=>Object.keys(a||{}).some(k=>a[k]!==b?.[k]);
  function quantityBenefit(p){
    const q=picks(p),after=withQuantity(p,Math.min(MAX_Q,q+1)),consumers=[];
    for(const m of p.moves||[]){
      const before=vector(p,m);if(!before)continue;
      const next=vector(after,m);let changeAt=null,changed=null;
      for(let n=q+1;n<=MAX_Q;n++){
        const v=vector(withQuantity(p,n),m);if(different(before,v)){changeAt=n;changed=v;break;}
      }
      if(changeAt!=null)consumers.push({id:m.id,name:m.name||m.id,before,after:next,nextChangeAt:changeAt,nextChanged:changed});
    }
    const eligible=q<MAX_Q&&consumers.length>0;
    const text=eligible?consumers.slice(0,3).map(c=>c.name+'：'+Object.keys(c.before).map(k=>`${k} ${fmt(c.before[k])}→${fmt(c.after[k])}`).join('、')+
      (!different(c.before,c.after)?`（累積；累計第${c.nextChangeAt}張達下一門檻）`:'')).join('；'):'沒有可增加數量的已學招式，或已達上限';
    return {id:'quantity',eligible,before:q,after:Math.min(MAX_Q,q+1),consumers,text};
  }
  function benefit(p,id){
    if(id==='quantity')return quantityBenefit(p);
    let before,after,label;
    if(id==='heal'){before=p.hp;after=Math.min(p.maxHp,p.hp+p.maxHp*.45);label='生命';}
    else if(id==='atk'){before=p.atk;after=before*1.1;label='攻擊';}
    else if(id==='spd'){before=p.spd;after=before*1.07;label='移速';}
    else if(id==='cd'){before=p.cdMul;after=before*.92;label='冷卻倍率';}
    else if(id==='mag'){before=p.magnet;after=before*1.3;label='拾取半徑';}
    else if(id==='xp'){before=p.xpMul;after=before*1.12;label='經驗倍率';}
    else if(id==='def'){before=p.dmgReduce||0;after=Math.min(.7,before+.06);label='基礎減傷';}
    else if(id==='lifesteal'){before=p.lifestealRate||0;after=before+.01;label='吸血比例';}
    else if(id==='damageSplash'){before=G.DamageSplash?.rate(p)||0;after=before+.1;label='擴散比例';}
    else if(id==='percentHealthDamage'){before=p.percentHealthDamage||0;after=before+.01;label='生命剝奪比例';}
    else if(id==='maxHealthPercent'){before=p.maxHp;after=before*1.1;label='最大生命';}
    else if(id==='selfClone'){before=G.SelfClones?.actors().filter(a=>a.sourceOwner===p).length||0;after=before+1;label='自身分身（非數量卡）';}
    else if(id==='giant'){before=p.anim?.scale||1;after=before*1.25;label='體積（另有生命、移速及攻速取捨）';}
    else if(id==='substitutionJutsu'){
      const n=Math.max(0,Math.floor(p.substitutionPicks||0)),cds=G.TriggerCards?.config.subCd||[24,18,13,9];
      if(n>=4)return {id,eligible:false,before:cds[3],after:cds[3],text:'已達上限（冷卻 9 秒）'};
      return {id,eligible:true,before:n>0?cds[n-1]:0,after:cds[n],text:n===0?`替身冷卻 啟用（${cds[0]} 秒）`:`替身冷卻 ${cds[n-1]}→${cds[n]} 秒`};
    }
    else if(id==='anbuExecute'){
      const n=Math.max(0,Math.floor(p.anbuExecutePicks||0));
      if(n>=4)return {id,eligible:false,before:32,after:32,text:'已達上限（一般敵人 32%）'};
      const b=n>0?8+6*n:0,a=8+6*(n+1);
      return {id,eligible:true,before:b,after:a,text:`斬殺線（小怪） ${b}%→${a}%`};
    }
    else if(id==='lightningResonance'){
      const n=Math.max(0,Math.floor(p.lightningResonancePicks||0)),reqs=G.TriggerCards?.config.lightningHits||[6,5,4,3,3];
      if(n>=5)return {id,eligible:false,before:7,after:7,text:'已達上限（7 跳／門檻 3 擊）'};
      const b=n>0?2+n:0,a=2+(n+1),req=reqs[n];
      return {id,eligible:true,before:b,after:a,text:`落雷彈跳目標 ${b}→${a}（門檻 ${req} 擊）`};
    }
    else if(id==='shadowMulticast'){
      const n=Math.max(0,Math.floor(p.shadowMulticastPicks||0));
      if(n>=4)return {id,eligible:false,before:72,after:72,text:'已達上限（72%）'};
      const b=n*18,a=(n+1)*18;
      return {id,eligible:true,before:b,after:a,text:`影連印機率 ${b}%→${a}%`};
    }
    else if(id==='ninjaBladeDouble'){
      const n=Math.max(0,Math.floor(p.ninjaBladeDoublePicks||0)),ch=[22,42,62,80];
      if(n>=4)return {id,eligible:false,before:80,after:80,text:'已達上限（80%）'};
      const b=n>0?ch[n-1]:0,a=ch[n];
      return {id,eligible:true,before:b,after:a,text:`連擊觸發機率 ${b}%→${a}%`};
    }
    else return {id,eligible:true,text:''};
    const eligible=Number.isFinite(before)&&Number.isFinite(after)&&after>before;
    // CD benefits are a reduction, not an increase.
    const extra=id==='cd'?'；就緒仍可能等待動作'+(p.moves?.some(m=>m.id==='jjk-yuta-manifest')?'；完全顯現僅縮恢復段，有效期仍8秒':''):'';
    return {id,eligible:id==='cd'?after<before:eligible,before,after,text:`${label} ${fmt(before)}→${fmt(after)}${extra}`};
  }
  function preview(p,card){
    if(card.type==='stat'){
      const b=benefit(p,card.key.slice(5));return b.text?{...card,desc:card.desc+'\n'+b.text,growthPreview:b}:card;
    }
    if(card.type==='up'){
      const id=card.key.slice(3),m=p.moves.find(m=>m.id===id);
      if(m?.digiMode?.startsWith('shikamaru-')&&G.NarutoShikamaru){
        const next=G.Moves.instance(id,m.lvl+1),metrics=(owner,move)=>{
          if(move.digiMode==='shikamaru-decoy')return vector(owner,move);
          if(move.digiMode==='shikamaru-mass'&&G.NarutoShikamaruMass){const profile=G.NarutoShikamaruMass.profile(owner,move);return {每輪電擊:profile.damage*profile.shockScale,電擊輪次:profile.shockPulses,爆破傷害:profile.damage*profile.bombScale,圓區半徑:profile.radius,拘束秒數:profile.bindDuration};}
          if(move.digiMode==='shikamaru-black-hole'){
            const profile=G.NarutoShikamaruBlackHole?.profile(owner,move);
            return profile?{
              [G.I18n.t('黑洞每波傷害')]:profile.damage*profile.pulseScale,
              [G.I18n.t('黑洞收束傷害')]:profile.damage*profile.collapseScale,
              [G.I18n.t('黑洞牽引半徑')]:profile.radius,
              [G.I18n.t('黑洞收束半徑')]:profile.collapseRadius
            }:{};
          }
          if(move.digiMode==='shikamaru-orbs'){
            const profile=G.NarutoShikamaruOrbs?.profile(owner,move);
            return profile?{
              [G.I18n.t('影子黑球數')]:profile.count,
              [G.I18n.t('黑球傷害')]:profile.damage
            }:{};
          }
          if(move.digiMode==='shikamaru-tactics'){
            const probe=Object.create(owner);probe.moves=owner.moves.map(x=>x.id===move.id?move:x);
            const shadow=probe.moves.find(x=>x.digiMode==='shikamaru-shadow')||G.Moves.instance('naruto-shikamaru');
            const profile=G.NarutoShikamaru.profile(probe,shadow);return {同時捕捉:profile.branches,束縛秒數:profile.bindDuration};
          }
          const profile=G.NarutoShikamaru.profile(owner,move);
          return {傷害:profile.damage,...vector(owner,move),...(profile.kind==='shadow'?{影舌寬度上限:2*(profile.shadowWidthMax??profile.radius)}:{}),...(profile.kind==='strangle'?{收緊射程:profile.range}:{}),...(profile.kind==='shadow'?{束縛秒數:profile.bindDuration}:{})};
        };
        const before=metrics(p,m),after=metrics(p,next),parts=[];
        for(const key of Object.keys(before))if(before[key]!==after[key])parts.push(`${key} ${fmt(before[key])}→${fmt(after[key])}`);
        return {...card,desc:parts.join('；'),growthMove:m};
      }
      if(m?.jujutsuSkill||m?.digiMode==='temari-great-scythe'){
        const next=G.Moves.instance(id,m.lvl+1),parts=[];
        if(m.dmg!==next.dmg)parts.push(`傷害 ${fmt(m.dmg)}→${fmt(next.dmg)}`);
        if(m.range!==next.range)parts.push(`射程 ${fmt(m.range)}→${fmt(next.range)}`);
        if(m.radius!==next.radius)parts.push(`半徑 ${fmt(m.radius)}→${fmt(next.radius)}`);
        const before=vector(p,m),after=vector(p,next);
        for(const key of Object.keys(before||{}))if(before[key]!==after?.[key])parts.push(`${key} ${fmt(before[key])}→${fmt(after[key])}`);
        for(const [key,label]of [['duration','持續秒數'],['recovery','恢復秒數']])
          if(Number.isFinite(m[key])&&Number.isFinite(next[key])&&m[key]!==next[key])parts.push(`${label} ${fmt(m[key])}→${fmt(next[key])}`);
        return {...card,desc:card.desc+(parts.length?'\n'+parts.join('；'):''),growthMove:m};
      }
    }
    return card;
  }
  for(const id of ['quantity','heal','def']){
    const stat=G.LevelUp.STATS.find(s=>s.id===id);if(!stat)continue;
    const eligible=stat.eligible;stat.eligible=p=>(!eligible||eligible(p))&&benefit(p,id).eligible;
  }
  function choose(pool){
    let r=Math.random()*pool.reduce((sum,c)=>sum+c.w,0),index=pool.length-1;
    for(let i=0;i<pool.length;i++){r-=pool[i].w;if(r<=0){index=i;break;}}
    return pool.splice(index,1)[0];
  }
  function legalOffers(p,n=3){
    const pool=nativeOffer(p,256).filter(c=>c.type!=='stat'||benefit(p,c.key.slice(5)).eligible).map(c=>preview(p,c));
    if(n>=pool.length)return pool;
    const result=[],evo=pool.findIndex(c=>c.type==='evo');if(evo>=0)result.push(pool.splice(evo,1)[0]);
    const stats=pool.filter(c=>c.type==='stat'),reserve=n>1&&stats.length>0?choose(stats):null;
    const limit=n-(reserve?1:0);
    for(let i=0;i<pool.length&&result.length<limit;){
      if(!pool[i].guaranteed){i++;continue;}result.push(pool.splice(i,1)[0]);
    }
    if(reserve){const index=pool.indexOf(reserve);if(index>=0)pool.splice(index,1);result.push(reserve);}
    while(result.length<n&&pool.length)result.push(choose(pool));
    return result;
  }
  G.LevelUp.offer=legalOffers;

  function fullPool(p){
    const c=G.NarutoSkillCatalog,signature=c?.byDex.get(p.mon.dex);
    const ids=signature?[signature.id,...(c.extraPools.get(p.mon.dex)||[])]:G.Moves.poolFor(p.mon);
    return [...new Set([...p.moves.map(m=>m.id),...ids])].filter(id=>G.Moves.BY_ID[id]&&(!p.banned?.has(id)||p.hasMove(id)));
  }
  function canFuseLater(p){
    const ids=fullPool(p),signature=[p.mon.dex,p.maxMoves,ids.join('|'),p.slots.map(g=>g.map(m=>m.id).join('+')).join('|'),p.moves.map(m=>`${m.id}:${!!m.passive}:${!!m.autoCast}`).join('|')].join('/');
    if(probeCache.has(signature))return probeCache.get(signature);
    const probe=new G.Player(p.mon,{}),byId=new Map();
    probe.level=Math.max(p.level,...ids.map(id=>G.Moves.BY_ID[id].learnLevel||1));probe.maxMoves=p.maxMoves;probe.bind={};probe.banned=new Set(p.banned||[]);
    probe.moves=p.moves.map(m=>{const copy={...m};byId.set(m.id,copy);return copy;});
    probe.slots=p.slots.map(g=>g.map(m=>byId.get(m.id)));probe.active=Math.min(p.active,Math.max(0,probe.slots.length-1));
    let possible=false;
    try{for(const id of ids)if(!probe.hasMove(id))probe.addMove(id);possible=!!probe.bondOptions();}
    finally{G.Combat?.clearFields?.(probe);}
    if(probeCache.size>128)probeCache.clear();probeCache.set(signature,possible);return possible;
  }
  function rewardSignature(p){return [p.level,p.bonds,p.hp,p.moves.map(m=>m.id+':'+m.lvl+':'+!!m.evolved).join('|'),JSON.stringify(p.statsTaken||{})].join('/');}
  function validCard(p,card){
    if(card.type==='stat'){
      const stat=G.LevelUp.STATS.find(s=>card.key==='stat:'+s.id);
      return !!stat&&(!stat.max||(p.statsTaken?.[stat.id]||0)<stat.max)&&(!stat.eligible||stat.eligible(p))&&benefit(p,stat.id).eligible;
    }
    if(card.type==='up'){
      const m=p.moves.find(m=>card.key==='up:'+m.id);return !!m&&m.lvl<m.def.maxLvl&&(!card.growthMove||card.growthMove===m);
    }
    if(card.type==='new')return !p.hasMove(card.key.slice(4))&&!p.banned?.has(card.key.slice(4))&&G.Moves.poolFor(p.mon).includes(card.key.slice(4));
    if(card.type==='evo'){
      const m=p.moves.find(m=>card.key==='evo:'+m.id);return !!m&&!!G.Moves.evoInfo(m,p.statsTaken)?.ready;
    }
    return false;
  }
  function enrichBondCard(p,card){
    const baseApply=card.apply;
    let badge='雙重精通 ×2',bonus='黃金精通：一次套用雙倍效果（達上限則補全傷 +12%）',applyFn=baseApply;
    if(card.type==='up'){
      const id=card.key.slice(3),m=p.moves.find(x=>x.id===id),maxLv=m?.def?.maxLvl||5,rem=maxLv-(m?.lvl||1);
      badge=rem>=2?'連升 +2 級':'升至滿級＋全傷 +12%';
      bonus=rem>=2?'黃金精通：單次直跳 2 級':'黃金精通：滿級並追加全傷 +12%';
      applyFn=owner=>{
        const target=owner.moves.find(x=>x.id===id);
        const res=baseApply(owner);if(res===false)return false;
        if(target&&target.lvl<(target.def?.maxLvl||5))G.Moves.levelUp(target);
        else owner.atkMul*=1.12;
        return res;
      };
    }else if(card.type==='new'){
      const id=card.key.slice(4),def=G.Moves.BY_ID[id],canDouble=(def?.maxLvl||5)>=2;
      badge=canDouble?'即學 Lv.2':'即學＋全傷 +12%';
      bonus=canDouble?'黃金精通：學會即達 Lv.2':'黃金精通：學會並追加全傷 +12%';
      applyFn=owner=>{
        const res=baseApply(owner);if(res===false)return false;
        const target=owner.moves.find(x=>x.id===id);
        if(target&&target.lvl<(target.def?.maxLvl||5))G.Moves.levelUp(target);
        else owner.atkMul*=1.12;
        return res;
      };
    }else if(card.type==='evo'){
      badge='進化覺醒';
      bonus='黃金精通：額外全傷 +15%・冷卻 -6%';
      applyFn=owner=>{
        const res=baseApply(owner);if(res===false)return false;
        owner.atkMul*=1.15;owner.cdMul*=0.94;
        return res;
      };
    }else if(card.type==='stat'){
      const statId=card.key.slice(5);
      if(statId==='heal'){
        badge='全回＋體魄';
        bonus='黃金精通：生命全滿並追加最大生命 +12%';
        applyFn=owner=>{
          owner.addMaxHp(Math.max(12,Math.round(owner.maxHp*0.12)));
          owner.heal(owner.maxHp);
          owner.statsTaken.heal=(owner.statsTaken.heal||0)+1;
          return true;
        };
      }else if(statId==='selfClone'||statId==='giant'){
        badge='強化＋全傷 +15%';
        bonus='黃金精通：套用本卡並追加全傷 +15%';
        applyFn=owner=>{
          const res=baseApply(owner);if(res===false)return false;
          owner.atkMul*=1.15;
          return res;
        };
      }else{
        const stat=G.LevelUp.STATS.find(s=>s.id===statId),taken=p.statsTaken?.[statId]||0,rem=stat?.max?stat.max-taken:Infinity;
        badge=rem<=1?'滿階＋全傷 +12%':'雙重精通 ×2';
        bonus=rem<=1?'黃金精通：升至上限並追加全傷 +12%':'黃金精通：一次套用雙倍效果（達上限則補全傷 +12%）';
        applyFn=owner=>{
          const res=baseApply(owner);if(res===false)return false;
          if(validCard(owner,card))baseApply(owner);
          else owner.atkMul*=1.12;
          return res;
        };
      }
    }
    return {...card,bondMastery:true,masteryBadge:badge,masteryBonus:bonus,desc:(card.desc?card.desc+'\n':'')+bonus,apply:applyFn};
  }
  function bondState(p){
    if(!p||p.dead||!(p.hp>0))return {mode:'bank',reason:'角色目前無法選擇獎勵',options:[]};
    if(p.bondOptions())return {mode:'fusion',reason:'有合法技能群組可融合',options:[]};
    if(canFuseLater(p))return {mode:'bank',reason:'尚可學會能融合的主動招式，羈絆保留',options:[]};
    const signature=rewardSignature(p);let entry=rewardOffers.get(p);
    if(!entry||entry.signature!==signature||entry.spent){
      const raw=legalOffers(p,4);
      entry={signature,options:raw.map(c=>enrichBondCard(p,c)),spent:false};
      rewardOffers.set(p,entry);
    }
    return entry.options.length?{mode:'growth',reason:'黃金羈絆精通：4 選 1 雙重強化＋回血 30%＋換牌 +1；不增加角色等級',options:entry.options}:
      {mode:'bank',reason:'目前沒有有效成長選項，羈絆保留',options:[]};
  }
  function applyBondCard(p,card){
    const entry=rewardOffers.get(p);
    if(!entry||entry.spent||!entry.options.includes(card)||entry.signature!==rewardSignature(p)||
      (G.Game.player&&G.Game.player!==p)||p.dead||!(p.hp>0)||!(p.bonds>0)||!validCard(p,card))return false;
    const result=card.apply(p);if(result===false)return false;
    p.heal(p.maxHp*0.30);
    p.rerollBonus=(p.rerollBonus||0)+1;
    G.Audio?.sfx?.('legend');
    G.FX?.ring?.(p.x,p.y,10,125,'#ffd24d',0.7,5);
    G.FX?.burst?.(p.x,p.y-(p.bodyH||16)*0.5,'#ffe57f',32,220);
    entry.spent=true;p.bonds--;return true;
  }
  G.JujutsuGrowth={benefit,quantityBenefit,preview,legalOffers,bondState,applyBondCard,
    registerQuantityConsumer:(mode,read)=>{customConsumers.set(mode,read);probeCache.clear();}};
})();
