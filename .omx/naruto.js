// Naruto crossover registration. Original sheet provenance lives in naruto/sources.json.
(() => {
  // Public beta roster order: 14 free Naruto heroes first, 9 purchasable crossover heroes last.
  const narutoFreeDexes=new Set([30001,30002,30006,30007,30009,30010,30011,30012,30016,30017,30022,30023,30024,30027,30028,30029]);
  const availableDexes=Object.freeze([30001,30002,30006,30007,30009,30010,30011,30012,30016,30017,30022,30023,30024,30027,30028,30029,30013,30014,30015,30018,30019,30020,30021,30025,30026]);
  const available=G.Catalog.isPlayable;
  const trialUnlocked=new Set();
  const fmtCoins=n=>Number(n||0).toLocaleString('en-US');
  const formatMsg=(tpl,...vals)=>{let i=0;return tpl.replace(/\{x\}/g,()=>vals[i++]??'');};
  const t=text=>G.I18n.t(text);
  const version=t('火影 beta 0.01');
  const roster = [
    ['naruto','Naruto Uzumaki','漩渦鳴人','第七班',['fighting','flying'],3,132,122],
    ['sasuke','Sasuke Uchiha','宇智波佐助','第七班',['electric','fire'],4,108,123],
    ['sakura','Sakura Haruno','春野櫻','第七班',['fighting'],2,146,108],
    ['kakashi','Kakashi Hatake','旗木卡卡西','第七班導師',['electric'],5,112,119],
    ['hinata','Hinata Hyuga','日向雛田','第八班',['fighting','psychic'],2,118,115],
    ['lee','Rock Lee','洛克李','第三班',['fighting'],1,180,132],
    ['gaara','Gaara','我愛羅','砂隱村',['ground'],4,136,104],
    ['itachi','Itachi Uchiha','宇智波鼬','曉',['psychic','fire'],5,110,117],
    ['tenten','Tenten','天天','第三班',['steel'],3,150,144],
    ['pain','Pain — Six Paths','沛恩六道','曉',['psychic'],5,120,108],
    ['temari','Temari','手鞠','砂隱村',['flying'],3,125,118],
    ['kimimaro','Kimimaro','君麻呂','音隱村',['fighting','steel'],4,160,122],
    ['jjk-yuta','Yuta Okkotsu','乙骨憂太','咒術迴戰・里香協戰',['fighting','psychic'],5,150,120],
    ['jjk-ryu','Ryu Ishigori','石流龍','咒術迴戰・咒力砲擊',['psychic'],5,165,108],
    ['jjk-uro','Takako Uro','烏鷺亨子','咒術迴戰・天空操術',['psychic','flying'],5,125,132],
    ['madara','Madara Uchiha','宇智波斑','穢土轉生・須佐軍團',['fire','psychic'],5,180,118],
    ['shikamaru','Shikamaru Nara','奈良鹿丸','疾風傳・影子戰術',['psychic'],4,155,124],
    ['freeze','Freeze','Freeze','經典 LF2 2.0a・冰之鬥士',['ice'],4,160,122],
    ['firzen','Firzen','Firzen','經典 LF2 2.0a・冰火合體',['ice','fire'],5,180,124],
    ['julian','Julian','Julian','經典 LF2 2.0a・邪鬼',['psychic'],5,200,112],
    ['firen','Firen','Firen','經典 LF2 2.0a・火之鬥士',['fire'],4,160,124],
    ['deidara','Deidara','迪達拉','曉・爆遁藝術',['fire'],5,148,124],
    ['neji','Neji Hyuga','日向寧次','第三班・白眼八卦',['fighting','psychic'],5,146,126],
    ['konan','Konan','小南','曉・式紙天使',['flying','fire'],5,142,128],
    ['newton','Isaac Newton','牛頓','經典物理・萬有引力',['psychic','fire'],5,152,126],
    ['einstein','Albert Einstein','愛因斯坦','現代物理・相對論',['psychic','electric'],5,118,118],
    ['choji','Choji Akimichi','秋道丁次','第十班・倍化蝶化',['fighting','fire'],5,230,120],
    ['haku','Haku','白','霧隱村・冰遁血繼',['ice','water'],5,138,134],
    ['zabuza','Zabuza Momochi','桃地再不斬','霧隱鬼人・斬首大刀',['water','dark'],5,195,128]
  ];
  const records = new Map(), dictionary = {};
  for (const [index,[slug,name,chinese,team,types,rarity,hp,spd]] of roster.entries()) {
    const dex = 30001 + index, start = slug==='firen'?'lf2-firen-ball':slug==='firzen'?'lf2-firzen-cannon':slug==='julian'?'lf2-julian-skull':slug==='freeze'?'lf2-iceball':slug==='naruto'?'naruto-shadow-clones':slug.startsWith('jjk-')?slug:'naruto-' + slug;
    const mon = {dex,name,types,hp,spd,atk:1.32,rarity,bst:400+rarity*38,starter:true,gen:11,naruto:true,start};
    G.DEX.push(mon);G.DEX_BY[dex]=mon;
    const starter={dex,start,traits:['valiente','leal']};
    G.STARTERS.push(starter);G.STARTER_BY[dex]=starter;
    // Temari has her own on-demand atlas; no legacy pixel sheet is required.
    const basePixel=(slug.startsWith('jjk-')||['naruto','temari','kimimaro','madara','shikamaru','freeze','firzen','julian','firen','deidara','neji','konan','newton','einstein','choji','haku','zabuza'].includes(slug))?{frames:{down:[[0,0,32,36]]},animations:{},mirror:[]}:window.PS_NARUTO_SPRITES[slug==='lee'?'rock-lee':slug];
    const pixel=(slug.startsWith('jjk-')||['naruto','sasuke','pain','temari','kimimaro','deidara','neji','konan','newton','einstein','choji','haku','zabuza'].includes(slug))?{...basePixel,preview:{source:'.omx/naruto/portraits/'+slug+'.png'+(slug==='kimimaro'?'?v=full-body-1':slug==='naruto'?'?v=naruto20261222v4':slug==='sasuke'?'?v=sasuke20270101v2':slug==='neji'?'?v=neji20261220v5':slug==='konan'?'?v=konan20261219v2':slug==='newton'?'?v=newton20261223v1':slug==='einstein'?'?v=einstein20261223v1':slug==='choji'?'?v=choji20261226v13':slug==='haku'?'?v=haku20270101v2':slug==='zabuza'?'?v=zabuza20270102v2':''),w:96,h:112,ax:48,ay:110}}:basePixel,image=new Image();
    const geometry={w:32,h:36,ax:16,ay:36,n:1,r:1,d:[24]};
    G.SPRITE_META[dex]={s:1,sh:false,a:Object.fromEntries(G.Sprites.ANIMS.map(anim=>{
      const action=pixel.animations?.[anim];
      const authored=slug.startsWith('jjk-')||['naruto','temari','kimimaro','madara','shikamaru','freeze','firzen','julian','firen','deidara','neji','konan','newton','einstein','choji','haku','zabuza'].includes(slug);
      const count=slug==='kimimaro'?({Idle:2,Walk:3,Hurt:2,Faint:2}[anim]||4):authored?4:anim==='Walk'?4:action?Math.max(...Object.values(action.frames).map(frames=>frames.length)):1;
      const duration=slug==='kimimaro'?({Idle:12,Walk:7,Hurt:6,Faint:9}[anim]||6):authored?(anim==='Idle'?12:anim==='Faint'?9:6):anim==='Walk'?8:action?(action.duration||7):24;
      return [anim,{...geometry,n:count,d:action?.durations||Array(count).fill(duration)}];
    }))};
    const record={...mon,chinese,team,slug,pixel,image,ready:false,attack:''};
    let loading;
    Object.defineProperty(record,'loaded',{get(){
      if(record.ready)return Promise.resolve(true);
      if(slug==='naruto')return G.NarutoArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='sasuke')return G.SasukeArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='firzen'||slug==='julian'||slug==='firen')return G.LF2BossArt.load(dex).then(()=>{record.ready=true;return true;});
      if(slug==='freeze')return G.LF2Art.load().then(()=>{record.ready=true;return true;});
      if(slug==='deidara')return G.DeidaraArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='neji')return G.NejiArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='konan')return G.KonanArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='newton')return G.NewtonArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='einstein')return G.EinsteinArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='choji')return G.ChojiArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='haku')return G.HakuArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='zabuza')return G.ZabuzaArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='shikamaru')return G.ShikamaruArt.load().then(()=>{record.ready=true;return true;});
      if(slug==='madara')return G.MadaraArt.ready.then(()=>{record.ready=true;return true;});
      if(slug.startsWith('jjk-'))return G.JujutsuArt.load(dex).then(()=>{record.ready=true;return true;});
      if(['pain','temari','kimimaro'].includes(slug))return (slug==='pain'?G.PainArt:slug==='temari'?G.TemariArt:G.KimimaroArt).ready.then(()=>{record.ready=true;return true;});
      if(loading)return loading;
      loading=new Promise(resolve=>{
      image.onload=()=>{
        if(pixel.background){
          const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
          const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
          const rgba=ctx.getImageData(0,0,canvas.width,canvas.height),key=pixel.background;
          for(let p=0;p<rgba.data.length;p+=4)if(key.every((v,i)=>rgba.data[p+i]===v))rgba.data[p+3]=0;
          ctx.putImageData(rgba,0,0);record.image=canvas;
        }
        record.ready=true;resolve(true);
      };
      image.onerror=()=>{loading=null;resolve(false);};
      image.src=pixel.source||'.omx/naruto/pixel/'+pixel.file;
      });return loading;
    }});
    records.set(dex,record);dictionary[name]=chinese;
  }
  G.I18n.add(dictionary,'zh-TW');
  G.MenuUI.GEN_NAMES.push('Naruto');
  G.Gacha.BANNERS.push({gen:11,name:'Naruto',color:['#57321b','#94431e','#252f56']});
  const featured=G.Gacha.featured;
  G.Gacha.featured=gen=>gen===11?[...availableDexes]:gen===10&&!G.Digimon.enabled?[]:featured(gen);

  // Selection policy never removes combat records or legacy collection entries.
  G.Catalog.restrictTo(availableDexes);
  for(let gen=0;gen<10;gen++)delete G.MenuUI.GEN_NAMES[gen];
  // Gacha is temporarily closed; keep balances and collection data for later.
  G.Gacha.pull=()=>null;
  G.GachaUI.open=()=>false;
  const show=G.UI.show;
  G.UI.show=function(id,...args){
    if(id==='scr-dex'||id==='scr-gacha')return false;
    return show.call(this,id,...args);
  };
  const isPaidHero=dex=>records.has(+dex)&&!narutoFreeDexes.has(+dex);
  const isUnlocked=dex=>!isPaidHero(dex)||Boolean(G.DB.save?.shopHeroes?.[+dex])||trialUnlocked.has(+dex);
  const purchasedCount=()=>availableDexes.filter(d=>isPaidHero(d)&&Boolean(G.DB.save?.shopHeroes?.[d])).length;
  const nextUnlockPrice=()=>(purchasedCount()+1)*1000;
  let inspectDex=null,justUnlockedDex=null,previewLocked=null;
  const upgradePicker=document.getElementById('upg-mon');
  new MutationObserver(()=>{
    for(const option of [...upgradePicker.options])if(!available(option.value)||!isUnlocked(option.value))option.remove();
  }).observe(upgradePicker,{childList:true});
  const restoreAvailablePartner=()=>{
    const save=G.DB.save;
    save.shopHeroes=save.shopHeroes&&typeof save.shopHeroes==='object'?save.shopHeroes:{};
    if(save.partner&&(!available(save.partner)||!isUnlocked(save.partner))){
      save.partner=save.starter=30001;save.partnerShiny=false;
    }else if(save.starter&&(!available(save.starter)||!isUnlocked(save.starter)))save.starter=save.partner||30001;
  };

  const previews=new WeakSet(),Animator=G.Sprites.Animator;
  const frameFor=(record,anim,dir,index=0)=>{
    const pixel=record.pixel;
    const direction=['down','right','right','right','up','left','left','left'][dir];
    const action=pixel.animations?.[anim];
    const frames=action?.frames||pixel.frames;
    const group=frames[direction]||frames.default||frames.down;
    const phase=anim==='Walk'&&!action?[0,1,0,2][index%4]:index;
    return {rect:group[phase%group.length],direction,mirror:(action?.mirror||pixel.mirror||[]).includes(direction),action:!!action};
  };
  G.Sprites.Animator=class extends Animator {
    draw(ctx,x,y,opts={}) {
      const record=records.get(this.dex);
      if(!record)return super.draw(ctx,x,y,opts);
      const pixel=record.pixel;
      const ui=previews.has(ctx.canvas);
      if(this.dex===30019||this.dex===30020||this.dex===30021){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const module=this.dex===30019?G.LF2Firzen:this.dex===30020?G.LF2Julian:G.LF2Firen,pose=actor?module?.pose?.(actor):null;
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':pose?'cast':this.cur==='Walk'?'walk':'idle';
        G.LF2BossArt.draw(ctx,actor||{},{dex:this.dex,x,y,height:ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):(this.dex===30020?84:64)*this.scale,state,time:pose?.age??(this.frame*6+this.t)/60,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30018){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const pose=actor?G.LF2Freeze?.pose(actor):null;
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':pose?'cast':this.cur==='Walk'?'walk':'idle';
        G.LF2Art.draw(ctx,actor||{},{x,y,height:ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):64*this.scale,state,time:pose?.age??(this.frame*6+this.t)/60,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30001&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const ns=actor?G.NarutoRework?.stateFor?.(actor):null;
        if(ns?.sexy)return;
        const pose=actor?G.NarutoRework?.activeFor?.(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||ns?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(ns?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.NarutoArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30002&&!ui&&G.SasukeArt){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const labPose=G.AnimationLab?.stateFor?.(this)||null;
        const chidori=actor&&G.NarutoChidori?.activeFor?.(actor);
        const fire=actor&&G.NarutoFireball?.activeFor?.(actor);
        const walking=!!(actor?.walking||this.cur==='Walk');
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':(chidori||fire||labPose?.state==='skill')?'cast':'idle';
        const sampleTime=(labPose&&Number.isFinite(labPose.age))?labPose.age:((this.frame*6+this.t)/60);
        G.SasukeArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,labPose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30022&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const ds=actor?G.NarutoDeidara?.stateFor?.(actor):null;
        if(ds?.dragons?.length)return;
        const pose=actor?G.NarutoDeidara?.activeFor(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||ds?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(ds?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.DeidaraArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30023&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const ns=actor?G.NarutoNeji?.stateFor?.(actor):null;
        const pose=actor?G.NarutoNeji?.activeFor?.(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||ns?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(ns?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.NejiArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30024&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const ks=actor?G.NarutoKonan?.stateFor?.(actor):null;
        const pose=actor?G.NarutoKonan?.activeFor?.(actor):null;
        const angel=!!(actor&&G.NarutoKonan?.isAngel?.(actor));
        const walking=!!(actor?.walking||this.cur==='Walk'||ks?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=(angel||state==='walk')?(ks?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.KonanArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,angel,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30025&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const ns=actor?G.NarutoNewton?.stateFor?.(actor):null;
        const pose=actor?G.NarutoNewton?.activeFor?.(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||ns?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(ns?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.NewtonArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30026&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const es=actor?G.NarutoEinstein?.stateFor?.(actor):null;
        const pose=actor?G.NarutoEinstein?.activeFor?.(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||es?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(es?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.EinsteinArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30027&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const cs=actor?G.NarutoChoji?.stateFor?.(actor):null;
        const pose=actor?G.NarutoChoji?.activeFor?.(actor):null;
        const walking=!!(actor?.walking||this.cur==='Walk'||cs?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=state==='walk'?(cs?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.ChojiArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30028&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const hs=actor?G.NarutoHaku?.stateFor?.(actor):null;
        const pose=actor?G.NarutoHaku?.activeFor?.(actor):null;
        const mask=!!(actor&&G.NarutoHaku?.isMaskActive?.(actor));
        const walking=!!(actor?.walking||this.cur==='Walk'||hs?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=(mask||state==='walk')?(hs?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        G.HakuArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,mask,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30029&&!ui){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const zs=actor?G.NarutoZabuza?.stateFor?.(actor):null;
        const pose=actor?G.NarutoZabuza?.activeFor?.(actor):null;
        const demon=!!(actor&&G.NarutoZabuza?.isDemonActive?.(actor));
        const walking=!!(actor?.walking||this.cur==='Walk'||zs?.moving);
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':walking?'walk':pose?'cast':'idle';
        const sampleTime=(demon||state==='walk')?(zs?.clock??(this.frame*6+this.t)/60):(pose?.age??(this.frame*6+this.t)/60);
        const lastSlash=zs?.slashes?.length?[...zs.slashes].reverse().find(sl=>sl.primary)||zs.slashes[zs.slashes.length-1]:null;
        const swing=lastSlash?{progress:Math.min(1,lastSlash.age/Math.max(0.05,lastSlash.life)),aim:lastSlash.aim,arcRad:lastSlash.arcRad,radius:lastSlash.radius,demon:!!lastSlash.demon,tier:lastSlash.tier||0,spinFull:!!lastSlash.spinFull,reverse:!!lastSlash.reverse,comboHit:lastSlash.comboHit||1}:null;
        G.ZabuzaArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time:sampleTime,dir:this.dir,pose,demon,bloodTier:zs?.bloodTier||0,swing,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30017){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const pose=actor?G.NarutoShikamaru?.activeFor(actor):null;
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':pose?'cast':this.cur==='Walk'?'walk':'idle';
        G.ShikamaruArt.draw(ctx,actor||{},{x,y,height:ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):64*this.scale,state,time:pose?.age??(this.frame*6+this.t)/60,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(this.dex===30016){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const pose=actor?G.NarutoMadara?.pose(actor):null;
        const state=actor?.dead||this.cur==='Faint'?'faint':actor?.flash>0||this.cur==='Hurt'?'hurt':pose?'cast':this.cur==='Walk'?'walk':'idle';
        G.MadaraArt.draw(ctx,actor||{},{x,y,height:ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):64*this.scale,state,time:pose?.age??(this.frame*6+this.t)/60,dir:this.dir,pose,flash:opts.flash,alpha:opts.alpha??1});return;
      }
      if(ui&&this.dex===30015&&!opts.silhouette){
        if(!record.ready){void record.loaded;return;}
        const frame=G.JujutsuArt?.sample(this.dex,'idle',0,this.dir);if(!frame)return;
        const height=Math.min(ctx.canvas.height*.78*frame.bodyHeight/frame.rect[3],ctx.canvas.width*.88*frame.bodyHeight/frame.rect[2]);
        G.JujutsuArt.drawPreviewBackground?.(ctx);
        G.JujutsuArt.draw(ctx,{}, {dex:this.dex,x,y,height,state:'idle',time:0,dir:this.dir,alpha:opts.alpha??1});
        return;
      }
      if(ui&&pixel.preview){
        if(!record.previewImage){
          if(Date.now()<(record.previewRetryAt||0))return;
          record.previewImage=new Image();
          record.previewImage.onerror=()=>{record.previewImage=null;record.previewRetryAt=Date.now()+1000;};
          record.previewImage.src=pixel.preview.source;
        }
        const image=record.previewImage;
        if(!image.complete||!image.naturalWidth)return;
        const frame=record.slug.startsWith('jjk-')?{w:image.naturalWidth,h:image.naturalHeight,ax:image.naturalWidth/2,ay:image.naturalHeight-1}:pixel.preview;
        const target=Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75),k=Math.min(target/frame.h,ctx.canvas.width*.88/frame.w);
        ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.imageSmoothingEnabled=false;ctx.globalAlpha*=opts.alpha??1;
        ctx.drawImage(image,-Math.round(frame.ax*k),-Math.round(frame.ay*k),Math.round(frame.w*k),Math.round(frame.h*k));ctx.restore();return;
      }
      if(this.dex>=30013&&this.dex<=30015){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const module=this.dex===30013?G.JujutsuYuta:this.dex===30014?G.JjkRyu:G.JjkUro;
        const pose=actor?(module?.pose?.(actor)||module?.poseFor?.(actor)):null;
        const dead=actor?.dead||this.cur==='Faint',hurt=actor?.flash>0||this.cur==='Hurt';
        const state=dead?'faint':hurt?'hurt':pose?'cast':this.cur==='Walk'?'walk':'idle';
        const time=pose?.age??(this.frame*6+this.t)/60;
        G.JujutsuArt.draw(ctx,actor||{},{dex:this.dex,x,y,height:ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):64*this.scale,state,time,dir:this.dir,pose,flash:!dead&&opts.flash,alpha:opts.alpha??1});
        return;
      }
      if(this.dex===30012){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors?.()||[]),...(G.Coop?.puppets?.()||[])].find(a=>a.anim===this);
        const pose=actor?(G.NarutoKimimaro?.activeFor?.(actor)||G.NarutoKimimaro?.boomerangPoseFor?.(actor)):null;
        const dead=actor?.dead||this.cur==='Faint',hurt=actor?.flash>0||this.cur==='Hurt';
        const state=dead?'death':hurt?'hurt':pose?.kind||pose?.state||(this.cur==='Walk'?'move':'idle');
        const time=dead?(this.frame*9+this.t)/60:hurt?(this.cur==='Hurt'?(this.frame*6+this.t)/60:Math.max(0,.14-(actor?.flash||0))):pose?.age??(this.frame*(this.cur==='Idle'?12:this.cur==='Walk'?7:6)+this.t)/60;
        G.KimimaroArt.draw(ctx,actor||{},{x,y,height:64*this.scale,state,time,dir:this.dir,
          facing:pose?.aim!=null?(Math.cos(pose.aim)<0?-1:1):this.dir>=5?-1:1,
          form:G.NarutoKimimaro?.formFor?.(actor)||'normal',flash:!dead&&opts.flash,alpha:opts.alpha??1});
        return;
      }
      if(this.dex===30011){
        if(!record.ready){void record.loaded;return;}
        const actor=G.Game.player?.anim===this?G.Game.player:[...(G.SelfClones?.actors()||[]),...(G.Coop?.puppets?.()||[]),...(G.TemariCoop?.remoteActors?.()||[])].find(a=>a.anim===this);
        const actionPose=actor?G.NarutoTemari?.activeFor(actor):null;
        const reflectWall=actor?G.NarutoTemariReflect?.activeFor(actor):null;
        const pose=actionPose||(reflectWall&&!reflectWall.permanent?{kind:'reflect',age:reflectWall.age}:null);
        const dead=actor?.dead||this.cur==='Faint',hurt=actor?.flash>0||this.cur==='Hurt';
        const state=dead?'death':hurt?'hurt':pose?.kind||(this.cur==='Walk'?'move':'idle');
        const time=dead?(this.cur==='Faint'?(this.frame*9+this.t)/60:0):
          actor?.flash>0?Math.max(0,.14-actor.flash):
          this.cur==='Hurt'?(this.frame*6+this.t)/60:
          pose?.age??(this.frame*(state==='idle'?12:6)+this.t)/60;
        if(ui)G.TemariArt.draw(ctx,{x,y,height:Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75),state:'idle',time,dir:this.dir,facing:this.dir>=5?-1:1,alpha:opts.alpha??1});
        else {
          const stars=actor?.moves?.some(move=>move.digiMode==='temari-mastery')?(pose?.empowered?3:pose?.stars||1):1;
          G.TemariArt.draw(ctx,actor||{},{x,y,height:72*this.scale,state,time,stars,dir:this.dir,facing:this.dir>=5?-1:1,flash:!dead&&opts.flash,alpha:opts.alpha??1});
        }
        return;
      }
      if(this.dex===30010){
        const actor=G.Game.player?.anim===this?G.Game.player:(G.SelfClones?.actors()||[]).find(a=>a.anim===this);
        const pose=actor?G.NarutoPain?.activeFor(actor):null;
        const dead=actor?.dead||this.cur==='Faint';
        const hurt=this.cur==='Hurt';
        const gravityPose=!ui&&!dead&&!hurt&&actor?G.NarutoPain?.gravityPoseFor?.(actor):null;
        const casting=!dead&&!hurt&&pose&&['gravity','planet'].includes(pose.kind);
        const state=dead?'death':hurt?'hurt':gravityPose?.state||(casting?'special':this.cur==='Walk'?'move':['Attack','Shoot','Charge'].includes(this.cur)?'strike':'idle');
        const fps=G.PainArt?.metadata?.bodies.tendo.animations[state]?.fps||2;
        const time=gravityPose?.time??(casting?pose.age:this.frame/fps);
        if(ui)G.PainArt?.draw(ctx,{path:'tendo',x,y,height:Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75),state:'idle',time,facing:this.dir>=5?-1:1,alpha:opts.alpha??1});
        else {
          const height=G.NarutoPain?.visualHeight('tendo',actor||{anim:this})??80*this.scale;
          G.PainArt?.draw(ctx,{path:'tendo',x:x+(gravityPose?.offsetX||0),y:y+(gravityPose?.offsetY||0),height,state,time,facing:this.dir>=5?-1:1,alpha:opts.alpha??1});
        }
        return;
      }
      if(!record.ready){void record.loaded;return;}
      const pose=G.NarutoChidori?.poseFor(this)||frameFor(record,this.cur,this.dir,this.frame);
      const [sx,sy,sw,sh]=pose.rect;
      const target=ui?Math.min(ctx.canvas.height*.78,ctx.canvas.width*.75):64*this.scale;
      const stand=pixel.frames.down[0];
      const k=ui?Math.min(target/stand[3],ctx.canvas.width*.88/Math.max(sw,stand[2])):target/stand[3];
      ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.imageSmoothingEnabled=false;
      ctx.globalAlpha*=opts.alpha==null?1:opts.alpha;
      if(pose.mirror)ctx.scale(-1,1);
      if(this.cur==='Faint'&&!pose.action)ctx.scale(1,.45);
      ctx.drawImage(opts.flash?G.Sprites.white(record.image):record.image,sx,sy,sw,sh,
        -Math.round((pose.anchor?.[0]??sw/2)*k),-Math.round((pose.anchor?.[1]??sh)*k),Math.round(sw*k),Math.round(sh*k));
      ctx.restore();
    }
  };
  const preload=G.Sprites.preload;
  G.Sprites.preload=(dexes,timeout,shiny)=>Promise.all([
    preload(dexes.filter(d=>!records.has(d)),timeout,shiny),
    ...dexes.filter(d=>records.has(d)).map(d=>Promise.all([records.get(d).loaded,G.NarutoAssets?.ensure(d)?.catch(()=>false)]))
  ]);
  const sprite=G.UI.sprite,spriteCanvas=G.UI.spriteCanvas;
  G.UI.sprite=(canvas,dex,opts)=>{if(records.has(dex))previews.add(canvas);return sprite(canvas,dex,opts);};
  G.UI.spriteCanvas=(dex,w,h,opts)=>{const canvas=spriteCanvas(dex,w,h,opts);if(records.has(dex))previews.add(canvas);return canvas;};

  const picker=document.createElement('section');picker.id='scr-naruto';picker.className='scr dim hidden';picker.translate=true;
  picker.innerHTML=`<div class="box"><div class="naruto-heading"><div><h2>跨界角色</h2><p class="naruto-version">${version}</p><p class="sub">選擇角色，展開生存挑戰。</p></div><button id="naruto-close" class="btn small ghost">返回</button></div>
    <div class="naruto-actions"><button id="naruto-to-digimon" class="btn small">數碼寶貝</button></div>
    <div class="naruto-grid"></div><p class="note">${availableDexes.length} 位忍者・招式為生存玩法改編・存檔保存在此瀏覽器</p>
    <p class="note">火影／咒術角色使用本專案重繪素材；LF2 角色使用經典 2.0a 像素素材。動作研究參考 <a href="https://spritedatabase.net/game/55" target="_blank" rel="noopener noreferrer">Ninja Council 3</a>／<a href="https://lf2.net/" target="_blank" rel="noopener noreferrer">Little Fighter 2</a>。角色權利屬原權利人。</p></div>`;
  document.body.append(picker);
  const grid=picker.querySelector('.naruto-grid');
  const hideOverlays=()=>['scr-naruto','scr-naruto-skills','scr-digimon','scr-digimon-skills'].forEach(id=>document.getElementById(id)?.classList.add('hidden'));
  const applyCardSprite=(canvas,dex,locked)=>{
    if(!canvas)return;
    const key=String(locked);
    if(canvas.dataset.silhouette===key)return;
    canvas.dataset.silhouette=key;
    G.UI.sprite(canvas,dex,{dir:0,shadow:!locked,silhouette:locked,silhouetteAlpha:0.92});
  };
  const choose=dex=>{
    dex=+dex;
    if(!records.has(dex))throw Error('Unknown Naruto character');
    if(!available(dex))return false;
    if(!isUnlocked(dex)){
      inspectDex=dex;hideOverlays();
      const menuEl=document.getElementById('scr-menu');
      if(!menuEl||menuEl.classList.contains('hidden'))G.Flow.goMenu();
      else syncQuickPick();
      return false;
    }
    inspectDex=null;
    const save=G.DB.save;save.partner=save.starter=dex;save.partnerShiny=false;
    G.DB.grant(dex,isPaidHero(dex)?'shop':'starter');G.DB.commit(true);hideOverlays();G.Flow.goMenu();
    void G.NarutoAssets?.download?.(dex);
  };
  const buyHero=dex=>{
    dex=+dex;
    if(!records.has(dex)||!available(dex)||isUnlocked(dex))return false;
    const save=G.DB.save,price=nextUnlockPrice(),coins=save.coins||0;
    if(coins<price){
      G.Audio.sfx('error');
      G.UI.toast(formatMsg(t('金幣不足！解鎖需要 {x} 金幣，還差 {x} 金幣'),fmtCoins(price),fmtCoins(price-coins)));
      return false;
    }
    save.shopHeroes=save.shopHeroes&&typeof save.shopHeroes==='object'?save.shopHeroes:{};
    save.coins=coins-price;
    save.shopHeroes[dex]={at:Date.now(),price};
    G.DB.grant(dex,'shop');
    save.partner=save.starter=dex;save.partnerShiny=false;
    inspectDex=null;justUnlockedDex=dex;
    G.DB.commit(true);
    G.UI.refreshCoins();
    G.Audio.sfx('legend');
    G.UI.toast(formatMsg(t('已解鎖神秘角色：{x}！'),t(records.get(dex).chinese)));
    syncQuickPick();
    void G.NarutoAssets?.download?.(dex);
    return true;
  };
  const openPicker=()=>{
    hideOverlays();G.UI.show('scr-menu');G.UI.chrome(!!G.DB.save.partner);
    if(!G.DB.save.partner)document.getElementById('scr-menu').classList.add('hidden');
    picker.classList.remove('hidden');document.getElementById('naruto-close').hidden=!G.DB.save.partner;
    syncQuickPick();
  };
  for(const dex of availableDexes) {
    const record=records.get(dex);
    if(!record||!available(record.dex))continue;
    const button=document.createElement('button');button.className='naruto-card';button.dataset.naruto=record.dex;
    button.append(G.UI.spriteCanvas(record.dex,128,112,{dir:0,shadow:true}));
    button.insertAdjacentHTML('beforeend',`<b>${record.chinese}</b><small>${record.team}</small><span data-naruto-attack="${record.dex}"></span>`);
    button.onclick=()=>choose(record.dex);grid.append(button);
  }
  // Keep available beta characters visible beside the play button.
  const quickPick=document.createElement('section');quickPick.id='naruto-quick-pick';quickPick.translate=true;
  quickPick.setAttribute('aria-label','選擇出戰角色');
  quickPick.innerHTML='<div class="launch-roster-heading"><div><span class="launch-eyebrow">跨界集結</span><h2>選擇出戰角色</h2></div><span class="launch-roster-count"></span></div><p>選一位夥伴，展開這次冒險。</p><div class="naruto-grid"></div>';
  quickPick.querySelector('.launch-roster-count').textContent=`${availableDexes.length} 位角色`;
  for(const dex of availableDexes){
    const record=records.get(dex),button=document.createElement('button');
    button.type='button';button.className='naruto-card';button.dataset.quickNaruto=dex;
    button.append(G.UI.spriteCanvas(dex,128,112,{dir:0,shadow:true}));
    const identity={30001:'影分身・螺旋丸',30002:'千鳥・豪火球',30007:'砂術・砂縛柩・砂瀑大葬',30006:'體術・木葉旋風・蓮華',30009:'忍具連投・雙昇龍',30010:'六道協戰・神羅天征・地爆天星',30011:'風遁・大鐮鼬・斬斬舞'}[dex]||record.team;
    button.insertAdjacentHTML('beforeend',`<b>${record.chinese}</b><small>${identity}</small><span class="naruto-selection"></span>`);
    button.onclick=()=>choose(dex);quickPick.querySelector('.naruto-grid').append(button);
  }
  const menu=document.getElementById('scr-menu'),partnerCard=menu.querySelector('.partner-card');
  menu.classList.add('launch-menu');
  const shell=document.createElement('div');shell.className='launch-shell';
  const heading=menu.querySelector('.logo');heading.classList.add('launch-brand');
  const content=document.createElement('div');content.className='launch-content';
  const detail=document.createElement('section');detail.className='launch-detail';
  detail.setAttribute('aria-label','目前出戰角色');
  detail.innerHTML='<div class="launch-selected"><span class="launch-eyebrow">本次出戰</span><span class="launch-selected-badge">已選擇</span></div><div class="launch-portrait"></div><h2 class="launch-name"></h2><p class="launch-role"></p><p class="launch-description"></p>';
  const play=menu.querySelector('[data-go="play"]');
  const buyBtn=document.createElement('button');buyBtn.type='button';buyBtn.id='naruto-buy-btn';
  buyBtn.className='menu-item buy-hero hidden';buyBtn.dataset.sfx='none';buyBtn.hidden=true;buyBtn.style.display='none';
  buyBtn.onclick=()=>{if(inspectDex!=null)buyHero(inspectDex);};
  const action=document.createElement('div');action.className='launch-action';action.append(play,buyBtn);
  detail.append(partnerCard,action);content.append(quickPick,detail);
  const secondary=menu.querySelector('.menu-right');secondary.className='menu-right launch-secondary';
  shell.append(heading,content,secondary);menu.replaceChildren(shell);
  const roles={
    30001:['分身協戰','召喚影分身並肩作戰，以螺旋丸突破包圍。'],
    30002:['雷遁突進','千鳥穿梭連擊，搭配火遁壓制成群敵人。'],
    30006:['近身體術','旋風掃開敵群，以繃帶拉近敵人、蓮華重摔。'],
    30007:['砂術防守','砂盾護身、砂兵協戰，掌控周圍戰場。'],
    30009:['忍具遠攻','連投忍具、鋪設陷阱，以卷軸展開大範圍攻勢。'],
    30010:['六道協同','天道引斥控場，五道分工護衛，以通靈、飛彈與地爆天星壓制敵群。'],
    30011:['三星扇風遁','鐮鼬連斬切開敵群，召喚遊走小龍捲與斬斬舞橫掃戰場，並以返風壁震退來襲彈幕。'],
    30012:['屍骨脈五舞','柳之舞與椿之舞近戰連刺、十指穿彈遠距連鎖，開啟地之咒印二並以早蕨之舞骨林清場。'],
    30013:['雙人連打・里香共鳴','里香常駐追擊，顯現巨大化接雙人連打；十二級可學協戰共鳴終擊。'],
    30014:['升空索敵・蓄能爆發','普通砲命中蓄能，接續全力砲；散射砲升空迴旋後遠距追敵，圓環砲繞身迎擊，固定爆破對付敵群。'],
    30017:['多重捕捉・苦無連投','腳下常駐微流動的人形影底，出手時直接伸展影面捕捉敵群，收回後仍在原處備戰；捕捉後連投苦無，影縫再沿接影穿身。'],
    30021:['經典 LF2・火之鬥士','完整火球、烈焰衝刺、噴火與爆炸；移動留下真實地火，嘴前連續火焰壓制敵潮，爆炸消耗生命並大範圍清場。'],
    30019:['經典 LF2・冰火合體','以冰火砲開路，冰火追擊壓制敵群，再放出冰火大爆發。採用經典 LF2 2.0a 的原版像素動作，自動施放。'],
    30020:['經典 LF2・邪鬼','骷髏彈追擊、衝拳和上勾拳近戰，以幻影移形閃避誘敵，再以巨大能量球和大爆炸清場。採用經典 LF2 2.0a 的原版像素動作，自動施放。'],
    30018:['經典 LF2・冰之鬥士','冰波凍住前方敵人，召出冰劍近戰；三連冰柱沿路升起，再以冰旋風捲走敵潮。採用舊版 LF2 2.0a 的像素動作，招式自動施放。'],
    30016:['穢土斑・須佐軍團','開局兩名常駐木分身，升階擴軍、全軍披上須佐；本體蓄勢展開完全體，雙隕石壓境。'],
    30015:['巨幅裂面・反擊連鎖','連續碎面與巨型裂區壓制敵潮，真反射接獨立反擊；十二級可學裂面殘響。'],
    30022:['漫步蜘蛛・蹦跳小兔・騎鳥核爆','無手丟技！Lv.1 召小蜘蛛漫步撞怪爆、Lv.2 召蹦跳小兔隨機三跳自爆、Lv.3 召外圍白鳥繞飛空投炸彈；中後期解鎖 30 秒純白黏土分身、騎巨型白鳥沿路留雷、藝術昇華追加連爆，壓軸 C3 十八番核爆清場！'],
    30023:['柔拳封穴・火雷回天・六十四掌','疾風傳日向天才上忍！近身柔拳連打疊加經絡封穴、八卦空掌近距三連擊移動不中斷，坐擁八卦掌回天與接彈固定齊反機制、常駐白眼 360° 透視破防與六十四掌（Lv.5 進化一百二十八掌）；後期更解鎖回天膨脹、回天延續、火雷回天與感應護體的自動回天系統！'],
    30028:['冰遁血繼・魔鏡冰晶','波之國篇霧隱村追忍・水無月白！全員全自動冰遁連招：急所千本疊寒霜引爆碎冰、單手結印千殺水翔穿刺齊射、玄冰鏡盾攔彈反射、霧隱寒域緩速增爆、千本冰棘凍封敵群，壓軸「秘術・魔鏡冰晶」展開環形冰鏡陣高速穿鏡斬擊並以碎鏡總爆吸滿寶石！'],
    30029:['2.5D重刀格擋・水遁空間控場','零投射物、原作七技完全還原！30kg 斬首大刀 2.5D 橫掃可實體劈碎敵方飛彈並飲血鍛刃（三階刀長 +58%）；霧隱濃霧疊無聲背刺、水分身代持結印讓本體親手劈爆水牢、躍空水龍彈壓制貫穿、大瀑布立體海嘯推擠敵群，血鐵滿格覺醒「霧隱鬼人・修羅一文字」！']
  };
  const learning=document.createElement('div');learning.className='launch-kit';learning.hidden=true;
  learning.setAttribute('aria-label','特色技能學習進程');detail.querySelector('.launch-description').after(learning);
  const kitHint=document.createElement('div');kitHint.className='launch-kit-hint';kitHint.hidden=true;
  kitHint.setAttribute('role','region');kitHint.setAttribute('aria-live','polite');
  learning.after(kitHint);
  let activeKitCell=null;
  const clearKitHint=()=>{
    if(activeKitCell){activeKitCell.classList.remove('on');activeKitCell.setAttribute('aria-pressed','false');activeKitCell=null;}
    kitHint.hidden=true;kitHint.replaceChildren();
  };
  const showKitHint=(cell,id,level)=>{
    if(activeKitCell===cell&&!kitHint.hidden){clearKitHint();return;}
    clearKitHint();
    const move=G.Moves.BY_ID[id];if(!move)return;
    activeKitCell=cell;cell.classList.add('on');cell.setAttribute('aria-pressed','true');
    const head=document.createElement('div');head.className='launch-kit-hint-head';
    const icon=document.createElement('span');icon.className='launch-kit-hint-icon';icon.innerHTML=G.Icons.html('move:'+id,24);
    const meta=document.createElement('div');meta.className='launch-kit-hint-meta';
    const title=document.createElement('b');title.textContent=t(move.name);
    const tags=document.createElement('span');tags.className='launch-kit-hint-tags';
    const pills=[`Lv.${level}`];
    if(move.passive)pills.push(t('全自動'));
    if(move.cd>0)pills.push(`CD ${Number(move.cd.toFixed(1))}s`);
    tags.textContent=pills.join(' · ');
    meta.append(title,tags);
    const close=document.createElement('button');close.type='button';close.className='launch-kit-hint-close';
    close.setAttribute('aria-label',t('關閉技能說明'));close.textContent='✕';close.onclick=clearKitHint;
    head.append(icon,meta,close);
    const body=document.createElement('p');body.className='launch-kit-hint-desc';
    body.textContent=move.desc?t(move.desc):t('點擊技能可查看能力說明。');
    kitHint.replaceChildren(head,body);
    kitHint.hidden=false;
  };
  const kitLabels={30023:['柔拳連打','八卦空掌','回天彈反','火遁回天','雷遁回天','白眼透視','破山擊','回天膨脹','回天延續','六十四掌','空壁掌','自動回天'],30022:['漫步蜘蛛','蹦跳小兔','外圍白鳥','黏土分身','巨鳥坐騎','藝術昇華','C3十八番'],30021:['火球','烈焰衝刺','噴火','爆炸'],30019:['冰火砲','冰火追擊','冰火大爆發'],30020:['骷髏彈','衝拳','上勾拳','幻影移形','能量球','大爆炸'],30018:['冰波','冰劍','冰柱','冰旋風'],30016:['體術','火幕','須佐','隕石','木分身'],30013:['刀斬','里香','咒言','純愛砲','顯現','共鳴'],30014:['額砲','散射','圓環','爆破','全力砲'],30015:['抓空面','宇守羅彈','天空幕','震落','殘響']};
  const kitShortById={
    'naruto-neji-kaiten-expand':'回天膨脹',
    'naruto-neji-kaiten-extend':'回天延續',
    'naruto-neji-auto-kaiten':'自動回天',
    'naruto-shadow-clones':'影分身','naruto-rasenshuriken':'手裏劍分身','naruto-naruto':'螺旋丸','naruto-sexy-jutsu':'色誘之術','naruto-toad-summon':'蛤蟆文太','naruto-nine-tails-cloak':'九尾三階','naruto-bijuu-rasengan':'尾獸手裏劍',
    'naruto-sasuke':'千鳥','naruto-kusanagi':'草薙劍','naruto-fireball':'豪火球','naruto-sharingan':'寫輪眼','naruto-fuma-shuriken':'風魔手裏劍',
    'naruto-lee':'木葉旋風','naruto-lee-pursuit':'疾速追身','naruto-lotus':'表蓮華','naruto-lee-drunken':'醉拳','naruto-gates':'八門遁甲','naruto-reverse-lotus':'裏蓮華',
    'naruto-gaara':'砂時雨','naruto-sand-shield':'砂之盾','naruto-sand-coffin':'砂縛柩','naruto-sand-tsunami':'流砂瀑流','naruto-sand-prison':'流砂牢',
    'naruto-tenten':'忍具連投','naruto-tenten-bounce':'忍具連彈','naruto-tenten-fuma':'風魔迴刃','naruto-tenten-guard':'護身陣','naruto-tenten-mastery':'忍具精通','naruto-tenten-tags':'起爆卷','naruto-tenten-twin':'雙昇龍',
    'naruto-pain':'黑棒連射','naruto-pain-gravity':'神羅天征','naruto-pain-missiles':'修羅飛彈','naruto-pain-absorb':'封術吸印','naruto-pain-summon':'畜生通靈','naruto-pain-soul':'魂魄牽引','naruto-pain-repair':'閻王修復','naruto-pain-planet':'地爆天星',
    'naruto-temari':'鐮鼬之術','naruto-temari-three-stars':'三星扇','naruto-temari-roaming':'小龍捲','naruto-temari-great-scythe':'大鐮鼬','naruto-temari-blade-dance':'斬斬舞','naruto-temari-typhoon':'颱風迴旋','naruto-temari-reflect':'返風壁',
    'naruto-kimimaro':'柳之舞','naruto-kimimaro-camellia':'椿之舞','naruto-kimimaro-bullets':'十指穿彈','naruto-kimimaro-curse':'地之咒印','naruto-kimimaro-larch':'唐松之舞','naruto-kimimaro-vine':'鐵線花・蔓','naruto-kimimaro-flower':'鐵線花・花','naruto-kimimaro-lily':'鬼百合','naruto-kimimaro-bracken':'早蕨之舞',
    'naruto-shikamaru':'影模仿','naruto-shikamaru-sewing':'影縫','naruto-shikamaru-decoy':'留影誘敵','naruto-shikamaru-orbs':t('影子黑球'),'naruto-shikamaru-trap':'起爆札','naruto-shikamaru-tactics':'影術精修','naruto-shikamaru-strangle':'影首縛','naruto-shikamaru-mass':'大捕縛','naruto-shikamaru-black-hole':t('影蝕黑洞'),
    'naruto-haku':'急所千本','naruto-haku-suisho':'千殺水翔','naruto-haku-ice-wall':'玄冰鏡盾','naruto-haku-mist':'霧隱寒域','naruto-haku-ice-spikes':'千本冰棘','naruto-haku-mirrors':'魔鏡冰晶',
    'naruto-zabuza':'斬首格擋','naruto-zabuza-mist':'霧隱暗殺','naruto-zabuza-prison':'水分身水牢','naruto-zabuza-dragon':'水龍彈','naruto-zabuza-waterfall':'大瀑布','naruto-zabuza-demon':'霧隱鬼人','naruto-zabuza-triple':'三連斬'
  };
  const catalogKitFor=dex=>{
    const sig=G.NarutoSkillCatalog?.byDex?.get(dex);
    const extras=G.NarutoSkillCatalog?.extraPools?.get(dex)||[];
    const ids=[...new Set([sig?.id,...extras].filter(id=>id&&G.Moves.BY_ID[id]))];
    if(!ids.length)return null;
    const entries=ids.map((id,idx)=>{const d=G.Moves.BY_ID[id];return {idx,row:[id,d?.digiMode,d?.name,d?.type,d?.learnLevel||1]};});
    entries.sort((a,b)=>(a.row[4]-b.row[4])||(a.idx-b.idx));
    return [dex,entries.map(e=>e.row)];
  };
  let learningDex;
  let previewDex;
  let unlockTimer;
  const identities={30001:'影分身・螺旋丸',30002:'千鳥・豪火球',30007:'砂術・砂縛柩・砂瀑大葬',30006:'體術・木葉旋風・蓮華',30009:'忍具連投・雙昇龍',30010:'六道協戰・神羅天征・地爆天星',30011:'風遁・大鐮鼬・斬斬舞',30028:'冰遁・千殺水翔・魔鏡冰晶',30029:'斬首格擋・水分身水牢・水龍大瀑布'};
  const syncQuickPick=()=>{
    const selected=+G.DB.save.partner;
    if(inspectDex!=null&&isUnlocked(inspectDex))inspectDex=null;
    const viewDex=(inspectDex!=null&&!isUnlocked(inspectDex))?inspectDex:selected;
    const viewLocked=!isUnlocked(viewDex);
    const price=nextUnlockPrice();
    const coins=G.DB.save.coins||0;
    const affordable=coins>=price;
    const pricePillHtml=`<span class="naruto-price-pill ${affordable?'can-afford':'cant-afford'}"><span class="coin"></span> ${fmtCoins(price)}</span>`;
    const record=records.get(viewDex),isValid=!!record&&available(viewDex);
    partnerCard.classList.toggle('hidden',isValid);
    detail.dataset.selectedHero=String(viewDex);
    detail.dataset.locked=String(viewLocked);
    detail.classList.toggle('is-locked',viewLocked);
    detail.classList.toggle('launch-fallback',!isValid);
    if(previewDex!==viewDex||previewLocked!==viewLocked){
      const portrait=detail.querySelector('.launch-portrait');portrait.replaceChildren();
      if(isValid)portrait.append(G.UI.spriteCanvas(viewDex,220,174,{dir:0,shadow:!viewLocked,silhouette:viewLocked,silhouetteAlpha:0.92,scale:4,hero:true}));
      previewDex=viewDex;previewLocked=viewLocked;
    }
    const eyebrow=detail.querySelector('.launch-eyebrow');
    const badgeEl=detail.querySelector('.launch-selected-badge');
    if(viewLocked){
      if(eyebrow)eyebrow.textContent=t('神秘角色商店');
      if(badgeEl)badgeEl.textContent=t('未解鎖');
      detail.querySelector('.launch-name').textContent='???';
      detail.querySelector('.launch-role').textContent=t('神秘跨界角色');
      detail.querySelector('.launch-description').textContent=formatMsg(t('花費 {x} 金幣解鎖這位神秘角色，揭曉真面目與專屬招式！'),fmtCoins(price));
      learning.hidden=true;clearKitHint();
      play.hidden=true;play.style.display='none';
      buyBtn.hidden=false;buyBtn.style.display='';buyBtn.classList.remove('hidden');
      buyBtn.classList.toggle('cant-afford',!affordable);
      buyBtn.setAttribute('aria-disabled',String(!affordable));
      buyBtn.innerHTML=affordable
        ? `<span class="mi-ico"><span class="coin"></span></span><span>${t('購買解鎖')} · ${fmtCoins(price)}<small>${formatMsg(t('解鎖後剩餘 {x} 金幣'),fmtCoins(coins-price))}</small></span>`
        : `<span class="mi-ico"><span class="coin"></span></span><span>${t('金幣不足')} · ${fmtCoins(price)}<small>${formatMsg(t('還差 {x} 金幣，對戰可賺取'),fmtCoins(price-coins))}</small></span>`;
      action.dataset.heroName=t('神秘角色');
      action.dataset.locked='true';
    }else{
      if(eyebrow)eyebrow.textContent=t('本次出戰');
      if(badgeEl)badgeEl.textContent=t('已選擇');
      detail.querySelector('.launch-name').textContent=isValid?record.chinese:'';
      detail.querySelector('.launch-role').textContent=isValid?roles[viewDex]?.[0]||record.team:'';
      detail.querySelector('.launch-description').textContent=isValid?roles[viewDex]?.[1]||'選好角色，準備出發。':'';
      play.hidden=false;play.style.display='';
      buyBtn.hidden=true;buyBtn.style.display='none';buyBtn.classList.add('hidden');
      delete action.dataset.locked;
      action.dataset.heroName=isValid?t(record.chinese):G.I18n.t(G.DEX_BY[viewDex]?.name||'');
      const kit=G.LF2Bosses?.kits.find(([dex])=>dex===viewDex)||(viewDex===30018?G.LF2?.kit:viewDex===30016?G.NarutoMadara?.kit:G.Jujutsu?.kits.find(([dex])=>dex===viewDex))||catalogKitFor(viewDex);
      learning.hidden=!kit;
      if(!kit)clearKitHint();
      if(kit&&learningDex!==viewDex){
        clearKitHint();
        learning.dataset.skillCount=String(kit[1].length);learning.style.setProperty('--kit-columns',String(kit[1].length));
        learning.replaceChildren(...kit[1].map(([id,,,,level],index)=>{
          const cell=document.createElement('span'),label=document.createElement('b'),stage=document.createElement('small');
          const move=G.Moves.BY_ID[id];cell.title=`Lv.${level} ${move.name}${move.desc?'：'+move.desc:''}`;cell.innerHTML=G.Icons.html('move:'+id,22);
          cell.setAttribute('role','button');cell.tabIndex=0;cell.setAttribute('aria-pressed','false');
          cell.onclick=()=>showKitHint(cell,id,level);
          cell.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showKitHint(cell,id,level);}};
          label.textContent=kitShortById[id]||kitLabels[viewDex]?.[index]||move.name;stage.textContent=`Lv.${level}`;cell.append(label,stage);return cell;
        }));
        learningDex=viewDex;
      }
      if(justUnlockedDex===viewDex){
        detail.classList.remove('just-unlocked');
        void detail.offsetWidth;
        detail.classList.add('just-unlocked');
        clearTimeout(unlockTimer);
        unlockTimer=setTimeout(()=>detail.classList.remove('just-unlocked'),900);
        justUnlockedDex=null;
      }
    }
    for(const button of quickPick.querySelectorAll('[data-quick-naruto]')){
      const dex=+button.dataset.quickNaruto,rec=records.get(dex),locked=!isUnlocked(dex);
      const on=!locked&&dex===selected,inspecting=locked&&dex===inspectDex;
      button.classList.toggle('locked',locked);
      button.dataset.locked=String(locked);
      button.classList.toggle('inspecting',inspecting);
      button.classList.toggle('on',on);
      button.setAttribute('aria-pressed',String(on||inspecting));
      applyCardSprite(button.querySelector('canvas'),dex,locked);
      button.querySelector('b').textContent=locked?'???':t(rec.chinese);
      button.querySelector('small').textContent=locked?t('神秘角色'):(identities[dex]||rec.team);
      const loaded=!!G.NarutoAssets?.ready(dex),pending=!!G.NarutoAssets?.loading(dex);
      button.dataset.assetState=locked?'locked':(loaded?'ready':pending?'loading':'idle');
      const sel=button.querySelector('.naruto-selection');
      if(locked)sel.innerHTML=pricePillHtml;
      else sel.textContent=on?(loaded?'✓ 已下載':pending?'下載中…':'下載素材'):'點選使用';
    }
    for(const button of grid.querySelectorAll('[data-naruto]')){
      const dex=+button.dataset.naruto,rec=records.get(dex),locked=!isUnlocked(dex);
      const on=!locked&&dex===selected,inspecting=locked&&dex===inspectDex;
      button.classList.toggle('locked',locked);
      button.dataset.locked=String(locked);
      button.classList.toggle('inspecting',inspecting);
      button.classList.toggle('on',on);
      applyCardSprite(button.querySelector('canvas'),dex,locked);
      button.querySelector('b').textContent=locked?'???':t(rec.chinese);
      button.querySelector('small').textContent=locked?t('神秘角色'):rec.team;
      const atk=button.querySelector(`[data-naruto-attack="${dex}"]`);
      if(atk){
        if(locked)atk.innerHTML=pricePillHtml;
        else atk.textContent=rec.attack||'';
      }
    }
    const unlockedNames=availableDexes.filter(d=>isUnlocked(d)).map(d=>t(records.get(d).chinese));
    const lockedCount=availableDexes.filter(d=>!isUnlocked(d)).length;
    const noteEl=picker.querySelector('.naruto-grid + .note');
    if(noteEl){
      noteEl.textContent=lockedCount>0
        ? formatMsg(t('已解鎖 {x} 位角色：{x}；另有 {x} 位神秘角色待解鎖。'),unlockedNames.length,unlockedNames.join('、'),lockedCount)
        : formatMsg(t('已解鎖全部 {x} 位角色：{x}。'),unlockedNames.length,unlockedNames.join('、'));
    }
  };
  const menuOpen=G.MenuUI.open;
  G.MenuUI.open=function(...args){const result=menuOpen.apply(this,args);syncQuickPick();menu.scrollTop=0;return result;};
  const digimonOpen=G.Digimon.openPicker;
  G.Digimon.openPicker=()=>{hideOverlays();digimonOpen();};
  document.getElementById('btn-digimon').onclick=G.Digimon.openPicker;
  document.getElementById('naruto-to-digimon').onclick=G.Digimon.openPicker;
  document.getElementById('naruto-to-digimon').hidden=!G.Digimon.enabled;
  picker.querySelector('.naruto-grid + .note').textContent=`${availableDexes.length} 位角色：鳴人、佐助、小李、我愛羅、天天、沛恩六道、手鞠、君麻呂、宇智波斑、奈良鹿丸、迪達拉、日向寧次、小南、乙骨憂太、石流龍、烏鷺亨子、Freeze 冰人、Firzen 冰火人、Julian 邪鬼、Firen 火人。`;
  document.getElementById('naruto-close').onclick=()=>{hideOverlays();G.Flow.goMenu();};
  const nav=document.createElement('button');nav.id='btn-naruto';nav.className='btn small gold';nav.textContent='跨界角色';nav.translate=true;nav.onclick=openPicker;
  document.getElementById('btn-settings').before(nav);
  const shortcut=document.createElement('button');shortcut.id='digimon-to-naruto';shortcut.className='btn small';shortcut.textContent='跨界角色 →';shortcut.onclick=openPicker;
  document.querySelector('#scr-digimon .digimon-heading').after(shortcut);

  const ready=G.DB.ready;
  const searchParams=new URLSearchParams(location.search);
  const requestedHero=searchParams.get('hero')?.trim().toLowerCase();
  const isTestMode=searchParams.has('test');
  const linkedHero=availableDexes.find(dex=>{
    const record=records.get(dex);
    return [record.slug,record.chinese,String(dex)].includes(requestedHero);
  });
  let linkApplied=false;
  G.DB.ready=async()=>{
    const restored=await ready(),save=G.DB.save;
    save.shopHeroes=save.shopHeroes&&typeof save.shopHeroes==='object'?save.shopHeroes:{};
    if(!linkApplied){
      linkApplied=true;
      if(isTestMode){
        for(const dex of availableDexes)if(isPaidHero(dex))trialUnlocked.add(dex);
      }
      if(linkedHero){
        if(isPaidHero(linkedHero))trialUnlocked.add(linkedHero);
        save.partner=save.starter=linkedHero;save.partnerShiny=false;
      }
    }
    if(!save.crossoverShopMigrated){
      const hasUpgrades=Object.keys(save.pupg||{}).some(k=>Object.values(save.pupg[k]||{}).some(v=>v>0));
      if(save.coins===500&&!(save.stats?.runs>0)&&!hasUpgrades&&!Object.keys(save.shopHeroes).length){
        save.coins=G.DB.START_COINS;
      }
      save.crossoverShopMigrated=true;
    }
    for(const dex of records.keys()){
      if(!isPaidHero(dex))G.DB.grant(dex,'starter');
      else if(save.shopHeroes[dex])G.DB.grant(dex,'shop');
      else if(save.owned[dex]?.from==='starter')delete save.owned[dex];
    }
    restoreAvailablePartner();
    if(!save.partner&&!(save.stats?.runs>0)){
      save.partner=save.starter=30001;save.partnerShiny=false;
    }
    G.DB.commit();return restored;
  };
  const starterGrid=document.getElementById('starter-grid');
  new MutationObserver(()=>{
    const cells=starterGrid.querySelectorAll('.cell');
    if(cells.length!==G.Catalog.starters().length||starterGrid.querySelector('.naruto-group-label'))return;
    const heading=document.createElement('h3');heading.className='naruto-group-label digimon-group-label';heading.textContent='火影忍者';
    starterGrid.insertBefore(heading,cells[G.Catalog.starters().findIndex(s=>s.dex===30001)]);
  }).observe(starterGrid,{childList:true});
  new MutationObserver(()=>{
    const tab=document.querySelector('#gacha-gens [data-gen="11"]');if(!tab)return;
    const small=tab.querySelector('small');if(small&&small.textContent!==t('忍者'))small.textContent=t('忍者');
    if(!tab.classList.contains('on'))return;
    const description=document.getElementById('banner-desc'),copy=t(`木葉與砂隱的忍者集結・${availableDexes.length} 位角色・招牌忍術`);
    if(description.textContent!==copy)description.textContent=copy;
    const rates=document.getElementById('gacha-rates');
    const shinyRow=rates.querySelectorAll(':scope > div')[5];if(shinyRow)shinyRow.remove();
    const note=rates.querySelector('.note'),noteText=t('十連抽至少獲得一位史詩忍者。 同一轉蛋池連續 70 抽未獲得傳說，下次必定獲得。 重複角色會轉換成金幣，本分類沒有異色版本。');
    if(note&&note.textContent!==noteText){note.translate=true;note.textContent=noteText;note.style.whiteSpace='pre-line';}
  }).observe(document.getElementById('scr-gacha'),{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  document.querySelector('#scr-menu .logo .t2').textContent='寶可夢 × 數碼寶貝 × 火影忍者';
  document.querySelector('#scr-menu [data-go="gacha"] small').textContent='9 大世代＋數碼寶貝＋火影忍者';
  document.title='Naruto Survivor · '+version;
  const badge=document.querySelector('body>div[style*="pointer-events: none"]');
  if(badge)badge.remove();
  const style=document.createElement('style');style.textContent=`
    #scr-naruto{z-index:150;padding:20px;background:#08152bef}#scr-naruto>.box{width:min(680px,100%);max-height:92vh;overflow:auto;border-color:#e4a653}
    .naruto-heading{display:flex;justify-content:space-between;align-items:center;gap:12px}.naruto-heading h2{margin-bottom:4px;color:#ffd23f}.naruto-heading>button{flex-shrink:0;white-space:nowrap}
    .naruto-version{margin:0 0 4px;color:#ffcf7c;font-size:13px}
    .naruto-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.naruto-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .naruto-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px;color:white;background:#173564;border:2px solid #597fae;border-radius:12px;font:inherit;cursor:pointer}
    .naruto-card:hover,.naruto-card:focus-visible,.naruto-card.on{border-color:#ffc468;background:#244b80}.naruto-card b{font-size:19px;color:#ffd23f}.naruto-card small{color:#c9d8ef}
    .naruto-card.locked{border:2px dashed #7b7352;background:radial-gradient(ellipse at 50% 40%,#2a3128 0%,#121a20 100%)}.naruto-card.locked::after{content:'?';position:absolute;top:6px;right:7px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;color:#ffe28a;background:#0e1511dd;border:1px solid #8c7a49}.naruto-card.locked canvas{filter:drop-shadow(0 0 4px rgba(217,186,108,0.42))}.naruto-card.locked b{color:#dfd9c2;letter-spacing:2px}.naruto-card.locked.inspecting{border:2px solid #ffd23f}
    .naruto-card canvas{display:block;width:128px;height:112px;max-width:100%;image-rendering:pixelated}.naruto-card span{font-size:14px}
    #naruto-quick-pick{width:min(420px,100%);margin:12px auto;text-align:center}#naruto-quick-pick h2{margin:0;color:#ffd23f;font-size:22px}#naruto-quick-pick>p{margin:6px 0 12px;color:#c9d8ef;font-size:14px}
    #naruto-quick-pick .naruto-card.on{box-shadow:0 0 0 2px #ffc468}#naruto-quick-pick .naruto-selection{color:#ffcf7c}
    @media(max-width:650px){#naruto-quick-pick{margin:6px auto}#naruto-quick-pick .naruto-card{gap:3px;padding:8px 6px}#naruto-quick-pick .naruto-card canvas{width:96px;height:84px}#naruto-quick-pick h2{font-size:19px}#naruto-quick-pick>p{margin:4px 0 8px}body:has(#scr-menu.hidden)>.naruto-credit{bottom:calc(env(safe-area-inset-bottom,0px) + 130px)!important;font-size:10px!important}}
    @media(max-width:650px){.naruto-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.topbar{gap:4px;max-width:calc(100vw - 12px);flex-wrap:wrap;justify-content:flex-end}.topbar .btn.small{padding:4px 6px;font-size:12px}#scr-naruto{padding:10px}}
  `;document.head.append(style);
  if(!G.Digimon.enabled){
    document.querySelector('#scr-menu .logo .t2').textContent='寶可夢 × 火影忍者';
    document.querySelector('#scr-menu [data-go="gacha"] small').textContent=`9 大世代與 ${availableDexes.length} 位火影忍者`;
  }
  for(const go of ['dex','gacha']){
    const button=document.querySelector(`#scr-menu [data-go="${go}"]`);
    button.hidden=true;button.disabled=true;button.style.display='none';
  }
  document.getElementById('tickets-pill').hidden=true;
  document.getElementById('tickets-pill').style.display='none';
  document.querySelector('#scr-menu .logo .t2').textContent='火影忍者';
  for(const logo of document.querySelectorAll('.logo .t1')){
    logo.textContent='Naruto Survivor';logo.setAttribute('translate','no');
  }
  G.TestUI.start=openPicker;
  const startRun=G.Game.startRun;
  G.Game.startRun=function(...args){restoreAvailablePartner();return startRun.apply(this,args);};
  G.Naruto={version,records,availableDexes,narutoFreeDexes,isPaidHero,isUnlocked,purchasedCount,nextUnlockPrice,buyHero,choose,openPicker,frameFor,refreshSelection:syncQuickPick,isPreview:canvas=>previews.has(canvas)};
})();
