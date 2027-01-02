/* Naruto signature identities; combat rules and balance are this edition's adaptation. */
(() => {
  if (!G.Naruto || !G.DigimonSkills) return;

  Object.assign(G.VFX.PAL, {
    'naruto-blue': ['#102851', '#1767aa', '#35bfff', '#9feaff', '#ffffff'],
    'naruto-red': ['#250b12', '#751626', '#d93443', '#ff8b83', '#ffe9d5'],
    'naruto-sand': ['#4d3014', '#91622b', '#c79a53', '#edd395', '#fff0ca'],
    'naruto-fireball': ['#601509', '#bf3010', '#f66b13', '#ffbd36', '#fff3b0'],
    'naruto-fuma-steel': ['#090c10', '#171b22', '#46515d', '#bdc7ce', '#eef3f5'],
    'naruto-pink': ['#5e1438', '#b8286b', '#ff5ca8', '#ffb3d9', '#fff5fa']
  });

  // Chapter 223's broad exhaled fire mass, drawn separately from small Ember flames.
  // 36-pixel body × PX 2 × base scale 1.6; flight growth scales art and collision together.
  G.VFX.SHAPES['naruto-great-fireball'] = {
    w:51,h:43,frames:3,dir:true,gen(P,frame) {
      P.fill((x,y)=>{
        const dx=x-29,dy=y-21,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
        const edge=17.5+1.1*Math.sin(a*7+frame*2)+.7*Math.cos(a*11-frame);
        // An irregular round front with flame tongues pointing back toward the caster.
        if(r>edge){
          const neck=6+3*Math.sin((x+frame*3)*.55);
          if(x>2&&x<24&&Math.abs(dy)<neck*(x/24))return Math.abs(dy)<2?'l':'d';
          return null;
        }
        const curl=Math.sin(a*3+r*.4-frame*1.6);
        if(r>edge-2.3)return 'd';
        if(r>13+curl*1.5)return 'm';
        if(Math.hypot(dx-3,dy+1)<7+curl)return 'w';
        return r<12+curl*2?'l':'m';
      });
      P.line(2,19+frame,16,17,'m',1,'d');
      P.line(6,28-frame,17,25,'l',1,'m');
      P.line(12,8+frame,20,12,'m',1,'d');
      P.outline();
    }
  };
  G.VFX.SHAPES['naruto-great-fireball-burst'] = {
    w:51,h:51,frames:3,gen(P,frame) {
      P.fill((x,y)=>{
        const dx=x-25,dy=y-25,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
        const edge=20+2*Math.sin(a*9+frame*2)+Math.cos(a*13);
        return r>edge?null:r>edge-3?'d':r>14?'m':r>7?'l':'w';
      });P.outline();
    }
  };

  // Reference prop: black recurved blades, narrow silver cutting edges, small central rivet.
  G.VFX.SHAPES['naruto-fuma-shuriken'] = {
    w:35,h:35,frames:1,spin:true,gen(P) {
      const blade=[[2,-1],[7,-3],[11,-6],[14,-11],[16,-7],[16,-2],[14,2],[10,4],[6,3],[3,1]];
      const inside=(x,y)=>{
        let yes=false;
        for(let i=0,j=blade.length-1;i<blade.length;j=i++){
          const [ax,ay]=blade[i],[bx,by]=blade[j];
          if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)yes=!yes;
        }
        return yes;
      };
      P.fill((x,y)=>{
        const dx=x-17,dy=y-17;
        if(Math.hypot(dx,dy)<2.8)return 'd';
        for(const [u,v] of [[dx,dy],[dy,-dx],[-dx,-dy],[-dy,dx]])
          if(inside(u,v))return 'd';
        return null;
      });
      for(let q=0;q<4;q++){
        const rotate=([x,y])=>q===0?[x,y]:q===1?[-y,x]:q===2?[-x,-y]:[y,-x];
        for(let i=4;i<8;i++){
          const [ax,ay]=rotate(blade[i]),[bx,by]=rotate(blade[i+1]);
          P.line(17+ax,17+ay,17+bx,17+by,'l',1,'m');
        }
        const [tx,ty]=rotate(blade[3]);P.set(17+tx,17+ty,'l');
      }
      P.outline();
      for(let y=16;y<=18;y++)for(let x=16;x<=18;x++)P.set(x,y,'m');
      P.set(17,16,'l');P.set(16,16,'w');P.set(17,17,'d');
    }
  };
  G.VFX.SHAPES['naruto-wind-shuriken'] = {
    w: 19, h: 19, frames: 3, spin: true, gen(P, frame) {
      for (let blade = 0; blade < 4; blade++) {
        const a = blade * Math.PI / 2 + frame * .18;
        P.line(9 + Math.cos(a) * 3, 9 + Math.sin(a) * 3,
          9 + Math.cos(a) * 8, 9 + Math.sin(a) * 8, 'l', 1, 'm');
        P.line(9 + Math.cos(a) * 7, 9 + Math.sin(a) * 7,
          9 + Math.cos(a + .6) * 4, 9 + Math.sin(a + .6) * 4, 'w');
      }
      P.fill((x, y) => { const r = Math.hypot(x - 9, y - 9); return r < 1.7 ? 'w' : r < 3 ? 'l' : r < 4 ? 'm' : null; });
      P.arc(9, 9, 2.4, frame, frame + Math.PI * 1.5, 'w');
      P.outline();
    }
  };
  // East-facing horned dragon: streaming neck, upper/lower jaw and open mouth.
  G.VFX.SHAPES['naruto-water-dragon'] = {
    w: 21, h: 17, frames: 2, dir: true, gen(P, frame) {
      P.line(1, 12 + frame, 7, 8, 'm', 1, 'd');
      P.line(7, 8, 10, 6, 'l', 1, 'm');
      for (let x = 9; x <= 15; x++) for (let y = 5; y <= 10; y++) P.set(x, y, y < 7 ? 'l' : 'm');
      P.line(11, 5, 8, 1, 'l');
      P.line(14, 5, 15, 1, 'w');
      P.line(14, 6, 19, 6, 'l', 1, 'm');
      P.line(13, 11, 18, 12, 'm', 1, 'd');
      P.set(17, 8, 'w'); P.set(15, 10, 'w');
      P.set(14, 5, 'w'); P.set(15, 5, 'o');
      P.line(10, 10, 7, 14, 'l');
      P.set(3 + frame, 5, 'l'); P.set(1, 8 - frame, 'w');
      P.outline();
    }
  };

  G.VFX.SHAPES['naruto-lion'] = {
    w:19,h:19,frames:2,dir:true,gen(P,frame){
      P.fill((x,y)=>{const r=Math.hypot(x-9,y-9);return r<5?'m':r<7+((x+y+frame)%3===0)?'l':null;});
      P.line(8,5,14,3,'w',1,'l'); P.line(8,13,14,15,'l',1,'m');
      P.line(12,7,17,8,'l',1,'m'); P.line(12,11,16,12,'m',1,'d');
      P.set(12,6,'w');P.set(13,6,'o');P.set(15,10,'w');P.outline();
    }
  };
  const clones=G.NarutoClones.config;
  const profiles = [
    [30001, 'naruto', '多重影分身之術', 'Multi Shadow Clone Jutsu', '01_1423', {
      mode: 'naruto-clone-squad', icon:'shadowClones', passive: true, autoCast: true, type: 'fighting', cd: 3.4, dmg: 18, range: 250,
      vis: { pal: 'naruto-blue' },
      desc:'自動召喚 3–7 隻影分身包抄連拳並吸寶石，同步模仿忍具與九尾形態。',
      ups:[
        {t:'影分身上限 +1（3 隻）；連拳傷害與攻速提升', m:{dmg:22/18}},
        {t:'影分身上限 +1（4 隻）；連拳傷害與攻速提升', m:{dmg:26/22}},
        {t:'影分身上限 +1（5 隻）；單次補召 2 隻、耐久提升', m:{dmg:31/26}},
        {t:'影分身上限 +1（6 隻）；連拳傷害大幅提升', m:{dmg:37/31}}
      ]
    }],
    [30002, 'sasuke', '千鳥', 'Chidori', '01_1296', {
      mode: 'chidori-chain', icon:'chidori', passive: true, autoCast: true, type: 'electric', cd: 1.05, dmg: 44, charge: .3,
      minCooldown: G.NarutoChidori.config.minCooldown,
      range: 170, radius: 170, width: 34, knock: 50,
      vis: { proj: 'bolt', melee: 'claw', pal: 'naruto-blue' },
      desc:`連續千鳥突進 ${G.NarutoChidori.config.counts.join('／')} 次追擊不同目標，連擊越快越痛且突進期間無敵。`,
      ups: G.NarutoChidori.config.counts.slice(1).map((count,index)=>({
        t: `基礎追擊次數 → ${count} 次；${['傷害 +20%','冷卻 -10%','攻擊範圍 +12%','傷害 +25%'][index]}`,
        m: [{dmg:1.2},{cd:.9},{radius:1.12,width:1.12,life:1.12,range:170*1.12},{dmg:1.25}][index]
      }))
    }],
    [30003, 'sakura', '櫻花衝', 'Cherry Blossom Impact', '01_1743', {
      mode: 'slam', type: 'fighting', cd: 1.3, dmg: 55,
      range: 115, radius: 105, knock: 145,
      vis: { melee: 'impact', pal: 'fairy' },
      desc:'重擊前方地面，造成圓形範圍傷害並擊退敵人。'
    }],
    [30004, 'kakashi', '雷切', 'Lightning Blade', '01_1327', {
      mode: 'dash', type: 'electric', cd: 1.3, dmg: 46, charge: .1,
      range: 95, radius: 95, width: 32,
      vis: { beam: 'bolt', proj: 'bolt', pal: 'naruto-blue' },
      desc:'短距離突進穿刺，傷害路徑上的敵人；遇牆停止。'
    }],
    [30005, 'hinata', '柔拳', 'Gentle Fist', '01_1668', {
      mode: 'melee', type: 'fighting', cd: .72, dmg: 30, count: 3, burstInterval: .08,
      range: 100, radius: 78, arc: 1.5, knock: 15,
      vis: { melee: 'impact', proj: 'fire', pal: 'naruto-blue' },
      desc:'向前連打三掌，總傷害由三掌分攤。'
    }],
    [30006, 'lee', '木葉旋風', 'Leaf Whirlwind', '01_1489', {
      mode: 'melee', type: 'fighting', cd: 2, icon:'leafWhirlwind', dmg: 37,
      range: 72.5, radius: 62, arc: 3.9, knock: 95,
      vis: { melee: 'claw', proj: 'wind', pal: 'grass' },
      desc:'短步前衝後起跳旋踢，橫掃前方與兩側敵人並擊退；起跳不提供無敵。'
    }],
    [30007, 'gaara', '砂時雨', 'Sand Shower (game adaptation)', '01_1695', {
      mode: 'gaara-sand-burst', icon:'sandShower', passive: true, type: 'ground', cd: 1.2, dmg: 28,
      range: 260, count: 3, knock: 12,
      ups:[{t:'整輪基礎傷害 34＋角色等級',m:{dmg:34/28}},
        {t:'砂彈 4 枚・距離 280',m:{count:1,range:280}},
        {t:'整輪基礎傷害 42＋角色等級',m:{dmg:42/34}},
        {t:'整輪基礎傷害 52＋角色等級・砂彈 5 枚・距離 300',m:{dmg:52/42,count:1,range:300}}],
      vis: { pal: 'naruto-sand' },
      desc:'連發追蹤砂流追擊目標，基礎傷害隨等級成長（CD 1.2 秒）。'
    }],
    [30008, 'itachi', '月讀', 'Tsukuyomi', '01_1316', {
      mode: 'single-illusion', type: 'psychic', cd: 3.6, dmg: 30, range: 260,
      fieldDuration: 1.5, slow: .9, bossSlow: .25,
      vis: { proj: 'ring', aura: 'ring', pal: 'naruto-red' },
      desc:'對一名可見敵人造成精神傷害並短暫減速；首領減速較弱。'
    }]
  ];
  const tentenSource='https://naruto-official.com/es/anime/naruto1/list/01_267';
  profiles.push([30009,'tenten','忍具連投','Ninja Tools (game adaptation)','tenten',{
    mode:'tenten-kunai',passive:true,icon:'tentenKunai',type:'steel',cd:1.1,dmg:8,
    range:300,count:3,speed:490,life:1,size:5,burstInterval:.07,
    ups:[{t:'單枚傷害 +20%',m:{dmg:1.2}},{t:'基礎苦無 4 枚',m:{count:1}},
      {t:'單枚傷害 +20%',m:{dmg:1.2}},{t:'基礎苦無 5 枚・單枚傷害 +25%',m:{count:1,dmg:1.25}}],
    desc:'連投 3–5 枚苦無優先鎖定不同敵人，穿過自己爆符可提前引爆並增傷 25%。'
  }]);
  const painSource='https://naruto-official.com/en/news/01_1321';
  const painUps=(counts=null)=>[1.2,1.4/1.2,1.7/1.4,2/1.7].map((ratio,i)=>({
    t:`傷害倍率 → ${[1.2,1.4,1.7,2][i]}${counts?`・基礎數量 ${counts[i+1]}`:''}`,
    m:{dmg:ratio,...(counts&&counts[i+1]!==counts[i]?{count:counts[i+1]-counts[i]}:{})}
  }));
  profiles.push([30010,'pain','黑棒連射','Six Paths of Pain','01_1321',{
    mode:'pain-basic',passive:true,icon:'painRod',type:'psychic',cd:1.2,dmg:10,
    count:5,range:280,speed:440,size:4,ups:painUps([5,5,6,7,8]),
    desc:'降下 5–8 根預判黑棒單體重擊，五具支援道獨立護衛並可自動復活。'
  }]);
  const temariSource='https://naruto-official.com/it/anime/naruto1/list/01_267';
  const temariDamageUps=(values,ranges=null)=>values.slice(1).map((damage,i)=>({
    t:`每次傷害 ${damage}${ranges?`・射程 ${ranges[i+1]}`:''}`,
    m:{dmg:damage/values[i],...(ranges?{range:ranges[i+1]}:{})}
  }));
  profiles.push([30011,'temari','鐮鼬之術','Temari — Wind Release','temari',{
    mode:'temari-wind',passive:true,icon:'temariFan',type:'flying',cd:1.6,dmg:8,
    count:3,range:240,speed:420,size:9,arc:Math.PI/4,contactRadius:30,
    ups:temariDamageUps([8,9.6,11.52,14.4,18],[240,250,270,290,310]).map((up,i)=>({...up,
      t:up.t+`・角度${[75,105,135,180][i]}°`,m:{...up.m,arc:[75/45,105/75,135/105,180/135][i]}})),source_url:temariSource,
    desc:'揮出 45°–180° 扇形風浪切割並吹起小怪，階級越高角度與射程越大。'
  }]);
  const kimimaroSource='https://naruto-official.com/en/news/01_2541';
  const kimimaroRanks=[1,1.2,1.4,1.7,2];
  const kimimaroUps=(damage,ranges=null,radii=null,widths=null)=>damage.slice(1).map((value,index)=>({
    t:`基礎傷害 ${value}${ranges?`・射程 ${ranges[index+1]}`:''}${radii?`・範圍 ${radii[index+1]}`:''}`,
    m:{dmg:value/damage[index],...(ranges?{range:ranges[index+1]}:{}),
      ...(radii?{radius:radii[index+1]/radii[index]}:{}),
      ...(widths?{width:widths[index+1]/widths[index],halfWidth:widths[index+1]/2}:{})}
  }));
  profiles.push([30012,'kimimaro','柳之舞','Kimimaro — Shikotsumyaku','01_2541',{
    mode:'kimimaro-willow',icon:'kimimaroWillow',passive:true,type:'fighting',cd:.9,dmg:30,
    radius:110,range:110,arc:80*Math.PI/180,count:4,baseCount:4,maxCount:8,castDuration:.64,
    ups:kimimaroUps([30,36,42,51,60],[110,120,130,140,150],[110,120,130,140,150]),
    desc:'近身骨刃快速 4 連斬（越斬越快），數量卡最多加至 8 擊。',
    source_url:kimimaroSource
  }]);
  const shared = [
    ['naruto-kunai', {
      name: '苦無投擲', mode: 'shot', type: 'steel', cd: .68, dmg: 17,
      speed: 530, life: 1.1, size: 5, pierce: 1, range: 500,
      vis: { proj: 'needle', pal: 'steel' }, desc:'快速投擲苦無，貫穿前方一名敵人。'
    }],
    ['naruto-shuriken', {
      name: '手裏劍散射', mode: 'nova', type: 'steel', cd: 1.4, dmg: 9,
      count: 8, speed: 325, life: .9, size: 5,
      vis: { proj: 'star', pal: 'steel' }, desc:'向八個方向投出手裏劍。'
    }]
  ];
  const extra = [
    ['naruto-rasenshuriken', [30001], {
      icon:'rasenshuriken', name: '手裏劍影分身之術', mode: 'naruto-shuriken-clone', passive:true, autoCast:true, learnLevel:2, type: 'steel', cd: 5.2, dmg: 78,
      range: 460, radius: 40, knock: 45,
      vis: { proj: 'naruto-fuma-shuriken', pal: 'naruto-fuma-steel' },
      ups:[
        {t:'空中分裂手裏劍 → 7 枚、刀刃傷害 +26%', m:{dmg:98/78}},
        {t:'空中分裂手裏劍 → 9 枚、冷卻縮短', m:{dmg:122/98, cd:.92}},
        {t:'空中分裂手裏劍 → 11 枚、貫穿傷害提升', m:{dmg:150/122}},
        {t:'空中分裂手裏劍 → 13 枚、影分身苦無齊射強化', m:{dmg:185/150}}
      ],
      desc:'擲出巨型風魔手裏劍，中途裂變成 5–13 枚貫穿手裏劍扇形掃射。',
      source_url: 'https://naruto-official.com/en/news/01_1423'
    }],
    ['naruto-naruto', [30001], {
      icon:'rasengan', name: '螺旋丸・行星連彈', mode: 'naruto-rasengan-rush', passive:true, autoCast:true, learnLevel:3, type: 'fighting', cd: 7.0, dmg: 140,
      range: 340, radius: 115, knock: 165,
      vis: { proj: 'wind', melee: 'impact', pal: 'naruto-blue' },
      ups:[
        {t:'進化「雙連螺旋丸」（2 連發）、衝撞半徑擴大', m:{dmg:172/140}},
        {t:'進化「大玉螺旋丸」、球體變大、傷害大幅提升', m:{dmg:215/172, cd:.94}},
        {t:'進化「超大玉連彈」（3 連發）、半徑 170', m:{dmg:265/215}},
        {t:'終極進化「行星螺旋丸」（主丸帶 3 顆衛星小丸旋轉橫掃！）', m:{dmg:330/265}}
      ],
      desc:'凝聚螺旋丸衝入敵群捲怪爆破，隨等級進化雙連、大玉、超大玉與行星螺旋丸。',
      source_url: 'https://naruto-official.com/en/news/01_1423'
    }],
    ['naruto-sexy-jutsu', [30001], {
      icon:'sexyJutsu', name:'色誘之術', mode:'naruto-sexy-harem', passive:true, autoCast:true, learnLevel:4, type:'fairy',
      cd:12.5, dmg:155, range:300, radius:175, knock:215,
      vis:{ pal:'naruto-pink' },
      ups:[
        {t:'魅惑半徑 198、易傷 +36%、鼻血爆發強化', m:{dmg:195/155}},
        {t:'魅惑半徑 222、易傷 +42%、冷卻縮短', m:{dmg:245/195, cd:.92}},
        {t:'魅惑半徑 246、易傷 +48%、持續時間延長', m:{dmg:305/245}},
        {t:'魅惑半徑 272、易傷 +56%、鼻血大噴發大幅強化', m:{dmg:380/305}}
      ],
      desc:'本尊變身鳴子讓周圍敵人緩速並易傷 30–56%，結束時雙柱鼻血爆發轟飛。',
      source_url:'https://naruto-official.com/en/anime/naruto1/list/01_225'
    }],
    ['naruto-toad-summon', [], {
      icon:'toadSummon', name:'通靈之術・蛤蟆文太', mode:'naruto-toad-gamabunta', passive:true, autoCast:true, type:'fire', learnLevel:99,
      cd:18.5, dmg:420, range:390, radius:145, windup:.52, duration:2.55, knock:120,
      vis:{pal:'naruto-fireball'},
      ups:[
        {t:'油炎彈傷害 +25%、射程 430、火海擴大', m:{dmg:525/420}},
        {t:'文太體型與火海 +12%、冷卻縮短、射程 470', m:{dmg:655/525, cd:.92}},
        {t:'油炎彈傷害 +24%、射程 510', m:{dmg:810/655}},
        {t:'超巨型文太油炎海、射程 550、傷害大幅強化', m:{dmg:995/810}}
      ],
      desc:'（暫時移除，不進入選卡池）',
      source_url:'https://naruto-official.com/en/news/01_1287'
    }],
    ['naruto-nine-tails-cloak', [30001], {
      icon:'nineTailsCloak', name:'九尾查克拉・三階進化', mode:'naruto-kyuubi-cloak', passive:true, autoCast:true, type:'fighting', cd:0, dmg:210, learnLevel:5,
      radius:220,
      vis:{pal:'naruto-red'},
      ups:[
        {t:'一尾強化：全傷 +42%、移速 +15%', m:{dmg:265/210}},
        {t:'進化金色九喇嘛：全傷 +56%、解鎖免死暴走', m:{dmg:340/265}},
        {t:'金色強化：全傷 +72%、移速 +23%、減傷 15%', m:{dmg:430/340}},
        {t:'進化六道仙人：懸浮＋自動射求道玉、全傷 +92%', m:{dmg:540/430}}
      ],
      desc:'永久換裝進化：一尾紅蓮 → 金色九喇嘛（含免死暴走）→ 六道仙人（自動射求道玉）。',
      source_url:'https://naruto-official.com/en/news/01_1296'
    }],
    ['naruto-bijuu-rasengan', [30001], {
      icon:'naruto-bijuu-rasengan', name:'終結奧義・尾獸玉螺旋手裏劍', mode:'naruto-bijuu-rasengan', passive:true, autoCast:true, type:'fighting', cd:25.5, dmg:920, learnLevel:6,
      range:450, radius:390, knock:280,
      vis:{pal:'naruto-blue'},
      ups:[
        {t:'吸怪與光柱核爆半徑擴大至 428、核心傷害 +30%', m:{dmg:1200/920}},
        {t:'核爆半徑 466、核心傷害 +29%、威力飆升', m:{dmg:1550/1200}},
        {t:'核爆半徑 504、核心傷害 +28%、冷卻縮短', m:{dmg:1980/1550, cd:.94}},
        {t:'毀天滅地光柱核爆半徑 545、清屏全場敵潮', m:{dmg:2520/1980}}
      ],
      desc:'擲出巨型螺旋手裏劍（九喇嘛進化尾獸玉），聚怪後引爆光柱清屏並吸寶石。',
      source_url:'https://naruto-official.com/en/news/01_1423'
    }],
    ['naruto-fireball', [30002, 30008], {
      icon:'greatFireball', name: '火遁・豪火球之術', mode: 'shot', passive: true, autoCast: true, type: 'fire', cd: 2.3, dmg: 49, learnLevel:3,
      speed: 300, life: 1.4, size: 52, range: 420, burn: .12,
      fireballAOE:true, fireballTick:.2,
      fireballGrowth: {startRatio:.2,endRatio:1.4,distance:300},
      vis: { proj: 'naruto-great-fireball', projScale: 1.6, trail: 'ember', pal: 'naruto-fireball' },
      desc:'邊移動邊吐出漸大的穿透火球，持續灼燒範圍內敵人。',
      source_url: 'https://naruto-official.com/en/anime/naruto1/list/01_354',
      owner_sources: { 30008: 'https://naruto-official.com/en/news/01_2332' }
    }],
    ['naruto-water-dragon', [30004], {
      name: '水遁・水龍彈之術', mode: 'shot', type: 'water', cd: 2.65, dmg: 56,
      speed: 320, life: 1.45, size: 18, range: 464, blastRadius: 95, knock: 90,
      vis: { proj: 'naruto-water-dragon', trail: 'bubble', pal: 'water' },
      desc:'水龍衝向目標，命中後爆發水浪，傷害並擊退周圍敵人。',
      source_url: 'https://naruto-official.com/en/news/01_2665'
    }]
  ];
  extra.push(
    ['naruto-tenten-guard',[30009],{
      name:'操具・護身陣',mode:'tenten-guard',icon:'tentenGuard',passive:true,type:'steel',learnLevel:4,
      cd:8,dmg:0,guardRadius:100,guardKnock:70,guardSpeedBonus:.15,
      ups:[{t:'護身半徑 110・擊退 80・疾退速度 +20%',m:{guardRadius:110,guardKnock:80,guardSpeedBonus:.20}},
        {t:'護身半徑 120・擊退 90・疾退速度 +25%',m:{guardRadius:120,guardKnock:90,guardSpeedBonus:.25}},
        {t:'護身半徑 130・擊退 100・疾退速度 +30%',m:{guardRadius:130,guardKnock:100,guardSpeedBonus:.30}},
        {t:'護身半徑 140・擊退 110・疾退速度 +35%',m:{guardRadius:140,guardKnock:110,guardSpeedBonus:.35}}],
      desc:'敵人靠近自動掃開小怪、擋子彈並加速 1.5 秒；另有常駐護身符攔彈。',source_url:tentenSource
    }],
    ['naruto-sharingan', [30002], {
      name:'寫輪眼・進化', mode:'sharingan-evolution', passive:true, type:'psychic', cd:0, dmg:0, learnLevel:5,
      range:320,
      vis:{pal:'naruto-red'},
      desc:'五階累加：閃避拾取、反擊手裏劍、彈道 +1、天照黑炎、須佐減傷 30% 與斬擊。',
      ups:[
        {t:'進化二勾玉：閃避成功發射 3 枚看破手裏劍',m:{}},
        {t:'進化三勾玉：殘影、所有遠程彈道 +1',m:{}},
        {t:'開啟天照：牽引渦流留下本局永久百分比黑炎',m:{}},
        {t:'開啟須佐能乎：護體減傷 30%、自動範圍斬擊',m:{}}
      ],
      source_url:'https://naruto-official.com/en/news/01_1296'
    }],
    ['naruto-medical-heal', [30003], {
      name:'醫療忍術', mode:'medical-heal', type:'fairy', cd:7, dmg:0, healFraction:.22,
      vis:{pal:'grass'}, desc:'恢復自身最大生命 22%；滿血不消耗冷卻，不能復活。',
      source_url:'https://naruto-official.com/en/news/01_1743'
    }],
    ['naruto-regeneration', [30003], {
      name:'創造再生', mode:'regeneration', type:'fairy', cd:18, dmg:0,
      fieldDuration:5, healFraction:.045,
      vis:{pal:'grass'}, desc:'每秒恢復最大生命 4.5%，持續 5 秒；不能復活。',
      source_url:'https://naruto-official.com/en/news/01_1743'
    }],
    ['naruto-earth-wall', [30004], {
      name:'土遁・土流壁', mode:'earth-wall', type:'ground', cd:9, dmg:0,
      fieldDuration:3, width:100, range:72,
      vis:{pal:'naruto-sand'}, desc:'升起短暫土牆，阻擋敵方接觸與飛行攻擊；玩家可穿過。',
      source_url:'https://naruto-official.com/en/news/01_2541'
    }],
    ['naruto-twin-lions', [30005], {
      name:'柔步雙獅拳', mode:'melee', type:'fighting', cd:1.25, dmg:52,
      count:2, burstInterval:.14, radius:100, range:125, arc:1.9, knock:35,
      vis:{melee:'naruto-lion',pal:'naruto-blue'},
      desc:'先後打出兩拳，總傷害由兩拳分攤。',
      source_url:'https://naruto-official.com/en/news/01_2199'
    }],
    ['naruto-byakugan', [30005], {
      name:'白眼偵察', mode:'byakugan', type:'psychic', cd:10, dmg:0,
      fieldDuration:5, radius:280, damageMul:1.2,
      vis:{pal:'naruto-blue'}, desc:'標記周圍敵人，強化柔拳與柔步雙獅拳的近身傷害。',
      source_url:'https://naruto-official.com/en/news/01_1668'
    }],
    ['naruto-lee-pursuit', [30006], {
      icon:'leePursuit',name:'疾速追身',mode:'lee-pursuit',passive:true,type:'fighting',learnLevel:2,
      cd:1.4,minCooldown:.5,dmg:18,count:3,range:180,radius:85,arc:2.8,vis:{pal:'grass',melee:'impact'},
      ups:[
        {t:'每擊傷害 22・冷卻 1.3 秒・追身 195・範圍 90',m:{dmg:11/9,cd:13/14,range:195,radius:18/17}},
        {t:'連打 4 次・冷卻 1.2 秒・追身 210・範圍 95',m:{count:1,cd:12/13,range:210,radius:19/18}},
        {t:'每擊傷害 28・冷卻 1.1 秒・追身 225・範圍 100',m:{dmg:14/11,cd:11/12,range:225,radius:20/19}},
        {t:'連打 5 次・每擊傷害 34・冷卻 1 秒・追身 240・範圍 110',m:{count:1,dmg:17/14,cd:10/11,range:240,radius:1.1}}
      ],
      desc:'自動對近敵快速連打 3–5 下並擊退末擊，停步時可短距追身。',
      source_url:'https://naruto-official.com/en/news/01_1652'
    }],
    ['naruto-lee-drunken', [30006], {
      icon:'leeDrunken',name:'醉拳',mode:'lee-drunken',passive:true,type:'fighting',learnLevel:4,
      cd:0,dmg:40,dodgeChance:.10,radius:120,knock:35,vis:{pal:'grass',melee:'impact'},
      ups:[{t:'閃避率15%・反擊傷害48',m:{dodgeChance:.15,dmg:1.2}},
        {t:'閃避率20%・反擊傷害60',m:{dodgeChance:.20,dmg:1.25}},
        {t:'閃避率25%・反擊傷害72',m:{dodgeChance:.25,dmg:1.2}},
        {t:'閃避率30%・反擊傷害90',m:{dodgeChance:.30,dmg:1.25}}],
      desc:'受擊有 10–30% 機率閃避並立即反擊近身敵人。',
      source_url:'https://naruto-official.com/en/anime/naruto1/list/01_348'
    }],
    ['naruto-lotus', [30006], {
      icon:'frontLotus', name:'表蓮華', mode:'lee-lotus', type:'fighting', learnLevel:3, cd:13, dmg:220,
      range:145, radius:60,
      ups:[
        {t:'傷害 +20%',m:{dmg:1.2}},
        {t:'基礎冷卻維持 13 秒，可用冷卻縮減卡縮短',m:{}},
        {t:'攻擊範圍與持續時間 +12%',m:{radius:1.12,width:1.12,life:1.12,range:162.4}},
        {t:'傷害 +25%',m:{dmg:1.25}}
      ],
      vis:{pal:'grass'}, desc:'繃帶拉近敵人倒栽重摔（對首領改貼身連打，CD 13 秒）。',
      source_url:'https://naruto-official.com/en/news/01_1652'
    }],
    ['naruto-gates', [30006], {
      icon:'eightGates', name:'八門遁甲・杜門', mode:'gates-passive', passive:true, type:'fighting', learnLevel:4, cd:25, dmg:0,
      vis:{pal:'grass'},
      desc:'每 30 秒自動開門 15 秒，大幅強化血量、回血、攻速與攻擊，5 秒時震傷周圍敵人。',
      ups:[
        {t:'景門：血量＋LV×3、回血 3%/秒、攻＋40%、移攻速＋30%',m:{}},
        {t:'死門：血量＋LV×5、回血 5%/秒、攻＋50%、移攻速＋50%',m:{}}
      ],
      source_url:'https://naruto-official.com/en/news/01_1652'
    }],
    ['naruto-reverse-lotus', [30006], {
      icon:'reverseLotus', name:'裏蓮華', mode:'lee-reverse-lotus', type:'fighting', learnLevel:9, cd:14, dmg:420,
      range:180, radius:100,
      ups:[
        {t:'空中連擊 +2（7 次）・傷害 +20%・落地範圍擴大至 120',m:{dmg:1.2,radius:1.2}},
        {t:'空中連擊 +2（9 次）・落地範圍擴大至 140',m:{radius:7/6}},
        {t:'空中連擊 +2（11 次）・繃帶射程 +12%・落地範圍擴大至 160',m:{range:201.6,radius:8/7}},
        {t:'空中連擊 +2（13 次）・傷害 +25%・落地範圍擴大至 180',m:{dmg:1.25,radius:9/8}}
      ],
      vis:{pal:'grass'}, desc:'繃帶拉最多 10 名敵人挑空連踢 5–13 次再重摔，空中無敵（數量最多 40 名）。',
      source_url:'https://naruto-official.com/en/anime/naruto1/list/01_273'
    }],
    ['naruto-sand-coffin', [30007], {
      icon:'sandCoffin', name:'砂縛柩・砂瀑送葬', mode:'gaara-coffin', type:'ground', learnLevel:3, cd:5, dmg:110,
      range:280, count:1, fieldDuration:1.1, slow:.95, bossSlow:.3,
      ups:[{t:'傷害 +20%',m:{dmg:1.2}},{t:'索敵距離提高至 310',m:{range:310}},
        {t:'傷害 +25%',m:{dmg:1.25}},{t:'傷害 +25%・索敵距離 340',m:{dmg:1.25,range:340}}],
      vis:{pal:'naruto-sand'}, desc:'鎖定附近敵人束縛 1.1 秒後壓縮爆破，優先鎖精英與首領。',
      source_url:'https://naruto-official.com/en/news/01_1555'
    }],
    ['naruto-sand-shield', [30007], {
      icon:'sandShield', name:'砂之盾', mode:'gaara-shield', passive:true, type:'ground', learnLevel:1, cd:12, dmg:0,
      shieldAmount:45, range:400, guardCount:2, guardSpeedBonus:200,
      ups:[{t:'盾量 120・護衛 2 團・砂鎧減傷 35%・反擊 85',m:{shieldAmount:60,guardCount:2}},
        {t:'盾量 150・護衛 3 團・反擊半徑 125',m:{shieldAmount:75,guardCount:3}},
        {t:'盾量 180・護衛 3 團・砂鎧減傷 40%・反擊 105',m:{shieldAmount:90,guardCount:3}},
        {t:'盾量 220・護衛 4 團・砂鎧減傷 45%・反擊 130',m:{shieldAmount:110,guardCount:4}}],
      vis:{pal:'naruto-sand'},
      desc:'盾量 ×2（每 12 秒補滿），護衛攔彈並追擊敵人，另每 10 秒附帶 3 秒砂鎧減傷與反擊。',
      descEn:'Always active; uses no active slot. Shield refills every 12s; all shield capacity is doubled, including level and maximum-HP growth bonuses. Assigned sand guardians intercept bullets while the others keep attacking; quantity bonuses add guardians, up to 100. Tier base contact damage is 10/12.5/15/17.5/20. Guardian hits cannot trigger percent-health damage against bosses, legends or judges. With enemies nearby, gain 3s of armor every 10s for 30%-45% damage reduction; counter after three HP-damaging hits or expiry. Persists when switching skills. Cooldown bonuses apply.',
      source_url:'https://naruto-official.com/en/news/01_1555'
    }],
    ['naruto-sand-tsunami', [30007], {
      icon:'sandTsunami', name:'流砂瀑流・砂瀑大葬', mode:'gaara-tsunami', type:'ground', learnLevel:9, cd:8, dmg:240,
      range:310, radius:310, width:240, knock:0, waveDuration:.65, bindDuration:.5,
      ups:[{t:'傷害 +20%',m:{dmg:1.2}},{t:'距離 345・寬 270',m:{range:345,radius:345/310,width:270/240}},
        {t:'傷害 +25%',m:{dmg:1.25}},{t:'傷害 +25%・距離 380・寬 300',m:{dmg:1.25,range:380,radius:380/345,width:300/270}}],
      vis:{pal:'naruto-sand'}, desc:'砂浪推進並大減速束縛，0.5 秒後下壓引爆大葬造成重傷。',
      source_url:'https://naruto-official.com/en/news/01_1695'
    }],
    ['naruto-sand-prison', [30007], {
      icon:'sandPrison', name:'流砂牢', mode:'gaara-sand-prison', type:'ground', learnLevel:12,
      cd:6, dmg:12, range:300, radius:90, fieldDuration:5, fieldTick:.5, bossSlow:.35,
      ups:[{t:'每次傷害提高至 15',m:{dmg:1.25}},
        {t:'砂地半徑提高至 105',m:{radius:105/90}},
        {t:'每次傷害提高至 18',m:{dmg:1.2}},
        {t:'每次傷害提高至 24・半徑 120',m:{dmg:24/18,radius:120/105}}],
      vis:{pal:'naruto-sand'},
      desc:'在敵腳下生成圓形流砂維持 5 秒，持續傷害並將地面怪捲向中心。',
      source_url:'https://naruto-official.com/en/news/01_1695'
    }],
    ['naruto-sand-armor', [], {
      name:'砂鎧・崩砂反擊', nameEn:'Sand Armor: Shattering Counter', mode:'gaara-sand-armor', type:'ground', learnLevel:15,
      cd:10, dmg:70, range:180, radius:110, armorReduction:.3, fieldDuration:3,
      ups:[{t:'減傷提高至 35%・崩砂傷害 85',m:{armorReduction:.35,dmg:85/70}},
        {t:'崩砂半徑提高至 125',m:{radius:125/110}},
        {t:'減傷提高至 40%・崩砂傷害 105',m:{armorReduction:.4,dmg:105/85}},
        {t:'減傷提高至 45%・崩砂傷害 130・半徑 140',m:{armorReduction:.45,dmg:130/105,radius:140/125}}],
      vis:{pal:'naruto-sand'},
      desc:'砂之盾附帶效果：凝聚砂鎧減傷 30–45% 持續 3 秒，受傷 3 次或結束時崩砂反擊。',
      descEn:'A permanent component of Sand Shield, not a separately learned or selected skill. With a nearby enemy, gain sand armor for 3 seconds and reduce damage by 30%–45%. After three damaging hits or expiry, shatter to damage nearby enemies and knock back ordinary foes. Switching skills preserves the armor and the 10-second cast cooldown. Quantity has no effect. Game adaptation.',
      source_url:'https://naruto-official.com/en/news/01_1555'
    }],
    ['naruto-black-flames', [30008], {
      name:'天照', mode:'black-flames', type:'fire', cd:4.8, dmg:12,
      range:280, radius:80, fieldDuration:3, fieldTick:.5, maxFields:2,
      vis:{pal:'naruto-red'}, desc:'在目標腳下留下持續 3 秒的黑炎，傷害區域內敵人；最多兩片。',
      source_url:'https://naruto-official.com/en/news/01_1316'
    }],
    ['naruto-kusanagi', [30002], {
      icon:'kusanagi', name:'草薙劍・環繞', mode:'kusanagi-orbit', passive: true, autoCast: true, type:'steel', learnLevel:2,
      cd:1,dmg:28,radius:58,count:1,knock:8,
      desc:'召喚飛行草薙劍自動環繞割敵，數量卡與三勾玉可增加劍數。',
      ups:[{t:'環繞劍 +1 把',m:{count:1}},
        {t:'劍刃傷害 +30%、環繞範圍 +10%',m:{dmg:1.3,radius:1.1}},
        {t:'環繞劍再 +1 把',m:{count:1}},
        {t:'劍刃傷害 +35%、環繞範圍 +10%',m:{dmg:1.35,radius:1.1}}],
      source_url:'https://naruto-official.com/en/news/01_1710'
    }],
    ['naruto-fuma-shuriken', [30002], {
      icon:'fumaShuriken', name:'風魔手裏劍', mode:'shot', passive: true, autoCast: true, type:'steel', learnLevel:6,
      cd:1.6,dmg:34,speed:460,life:4,range:552,size:32,count:1,pierce:3,arc:.24,charge:.2,knock:24,
      fumaReturn:true,boom:.65,fumaCurve:130,
      vis:{proj:'naruto-fuma-shuriken',pal:'naruto-fuma-steel',projScale:.9},
      desc:'擲出旋轉鋼刃沿弧線出擊並返回，來回各貫穿多名敵人。',
      ups:[{t:'手裏劍 +1 枚、穿透 +1',m:{count:1,pierce:1}},
        {t:'手裏劍傷害 +20%',m:{dmg:1.2}},
        {t:'冷卻 -15%',m:{cd:.85}},
        {t:'手裏劍 +1 枚、傷害 +25%',m:{count:1,dmg:1.25}}],
      source_url:'https://tamashiiweb.com/item/14256/?wovn=en'
    }]
  );
  const kinds = { 'gaara-sand-burst':'projectile', 'gaara-coffin':'meteor', 'gaara-tsunami':'cone', 'gaara-shield':'buff', 'gaara-sand-prison':'buff', 'gaara-sand-armor':'buff', 'chidori-chain': 'dash', dash: 'dash', melee: 'melee', slam: 'melee', beam: 'beam', shot: 'projectile', aura: 'aura', nova: 'nova', 'sand-wave': 'cone', 'shadow-clones': 'buff',
    sharingan:'buff', 'sharingan-evolution':'buff', 'medical-heal':'buff', regeneration:'buff', 'earth-wall':'buff', byakugan:'buff', gates:'buff', 'gates-passive':'buff', 'sand-shield':'buff', 'nine-tails-cloak':'buff',
    'lee-drunken':'buff', 'lee-lotus':'melee', 'lee-reverse-lotus':'melee', lotus:'melee', 'sand-coffin':'meteor', 'single-illusion':'meteor', 'black-flames':'meteor', 'kusanagi-orbit':'orbit' };
  extra.push(
    ['naruto-tenten-bounce',[30009],{
      name:'忍具連彈',mode:'tenten-bounce',icon:'tentenBounce',passive:true,type:'steel',learnLevel:2,
      cd:0,dmg:0,
      ups:[{t:'基礎連彈 2 次',m:{}},{t:'基礎連彈 3 次',m:{}},{t:'基礎連彈 4 次',m:{}},{t:'基礎連彈 5 次',m:{}}],
      desc:'忍具額外連彈 1–5 次，命中後彈向附近敵人（疊加數量與連彈卡）。',source_url:tentenSource
    }],
    ['naruto-tenten-fuma',[30009],{
      name:'風魔迴刃',mode:'tenten-fuma',icon:'tentenFuma',type:'steel',learnLevel:3,
      cd:3.2,dmg:12,count:2,range:260,speed:390,size:12,pierce:3,
      ups:[{t:'每程單枚傷害 +20%',m:{dmg:1.2}},{t:'飛行距離 380',m:{range:380}},
        {t:'飛行距離 500・傷害 +20%',m:{range:500,dmg:1.2}},{t:'每程單枚傷害 +25%',m:{dmg:1.25}}],
      desc:'擲出 2 枚大型手裏劍弧線往返切割，成功回收後下招傷害 +30%。',source_url:tentenSource
    }],
    ['naruto-tenten-mastery',[30009],{
      name:'忍具精通',mode:'tenten-mastery',icon:'tentenMastery',passive:true,type:'steel',learnLevel:6,
      cd:0,dmg:0,pierceBonus:2,speedMul:1.1,
      ups:[{t:'穿透 +3・速度 +20%・距離 +200',m:{pierceBonus:3,speedMul:1.2}},{t:'穿透 +4・速度 +40%・距離 +300',m:{pierceBonus:4,speedMul:1.4}},
        {t:'穿透 +5・速度 +80%・距離 +400',m:{pierceBonus:5,speedMul:1.8}},{t:'穿透 +6・速度 +100%・距離 +500',m:{pierceBonus:6,speedMul:2}}],
      desc:'苦無穿透 +2–6、忍具速度 +10–100%，並加長飛行與連彈距離。',source_url:tentenSource
    }],
    ['naruto-tenten-tags',[30009],{
      name:'起爆卷・散華',mode:'tenten-tags',icon:'tentenTags',type:'fire',learnLevel:9,
      cd:5.5,dmg:36,count:2,range:280,radius:60,fieldDuration:.65,speed:420,
      ups:[{t:'每枚爆炸傷害 +20%',m:{dmg:1.2}},{t:'爆炸半徑 66',m:{radius:1.1}},
        {t:'每枚爆炸傷害 +20%',m:{dmg:1.2}},{t:'每枚爆炸傷害 +25%・半徑 72',m:{dmg:1.25,radius:72/66}}],
      desc:'擲出附札苦無落地 0.65 秒後引爆；己方忍具穿過可提前引爆並增傷 25%。',source_url:tentenSource
    }],
    ['naruto-tenten-twin',[30009],{
      name:'雙昇龍',mode:'tenten-twin',icon:'tentenTwin',type:'steel',learnLevel:12,
      cd:7,dmg:8,count:24,range:680,speed:510,size:5,pierce:1,arc:Math.PI*110/180,burstInterval:.05,burstDuration:.6,
      ups:[{t:'基礎忍具 28 枚',m:{count:4}},{t:'基礎忍具 32 枚・單枚傷害 +20%',m:{count:4,dmg:1.2}},
        {t:'基礎忍具 36 枚',m:{count:4}},{t:'基礎忍具 40 枚・單枚傷害 +25%',m:{count:4,dmg:1.25}}],
      desc:'雙卷軸升空連射 24–40 枚忍具扇形掃射（數量卡最高 300 枚），可觸發連彈與引爆符。',source_url:tentenSource
    }]
  );
  extra.push(
    ['naruto-pain-gravity',[30010],{
      name:'萬象天引・神羅天征',mode:'pain-gravity',icon:'painGravity',type:'psychic',learnLevel:3,passive:true,
      cd:3,dmg:70,range:400,triggerRadius:400,pullRadius:100,radius:300,pushRadius:380,pushDuration:.24,ups:painUps(),
      desc:'先將周圍敵人拉近再強勢彈飛並造成大範圍群傷（CD 3 秒）。',source_url:painSource
    }],
    ['naruto-pain-missiles',[30010],{
      name:'修羅道・飛彈齊射',mode:'pain-missiles',icon:'painMissile',type:'steel',learnLevel:6,passive:true,
      cd:4,dmg:22,count:10,range:320,radius:48,speed:400,ups:painUps([10,10,12,14,16]),
      desc:'修羅道升空齊射 10–16 枚追蹤飛彈俯衝轟炸（數量最多 60 枚）。',source_url:painSource
    }],
    ['naruto-pain-absorb',[30010],{
      name:'餓鬼道・封術吸印',mode:'pain-absorb',icon:'painAbsorb',type:'psychic',learnLevel:6,
      passive:true,cd:0,dmg:0,absorbCooldown:2.5,
      ups:[2.3,2.1,1.9,1.7].map(value=>({t:`吸收恢復週期 ${value} 秒`,m:{absorbCooldown:value}})),
      desc:'餓鬼道自動吸收周圍來襲的忍術彈（CD 2.5→1.7 秒）。',source_url:'https://naruto-official.com/en/anime/naruto2/list/01_609'
    }],
    ['naruto-pain-summon',[30010],{
      name:'畜生道・通靈衝陣',mode:'pain-summon',icon:'painSummon',type:'ground',learnLevel:9,passive:true,
      cd:6,dmg:90,range:300,width:90,speed:500,ups:painUps(),
      desc:'畜生道召喚犀牛直線衝撞 300 距離，撞傷路徑上所有敵人。',source_url:painSource
    }],
    ['naruto-pain-soul',[30010],{
      name:'人間道・魂魄牽引',mode:'pain-soul',icon:'painSoul',type:'psychic',learnLevel:12,passive:true,
      cd:5,dmg:140,range:180,fieldDuration:.6,ups:painUps(),
      desc:'人間道瞬移至附近敵人身旁抓住 0.6 秒造成重傷並大幅減速。',source_url:painSource
    }],
    ['naruto-pain-repair',[30010],{
      name:'地獄道・閻王修復',mode:'pain-repair',icon:'painRepair',type:'psychic',learnLevel:12,
      passive:true,cd:0,dmg:0,repairCooldown:8,
      ups:[7,6,5,4].map(value=>({t:`修復等待週期 ${value} 秒`,m:{repairCooldown:value}})),
      desc:'每 8→4 秒以閻王復活陣亡支援道；天道倒下時優先滿血復活並無敵 3 秒。',source_url:painSource
    }],
    ['naruto-pain-planet',[30010],{
      name:'天道・地爆天星',mode:'pain-planet',icon:'painPlanet',type:'psychic',learnLevel:15,passive:true,
      cd:18,dmg:240,pulseDamage:30,normalImpactHealthRatio:.3,range:640,radius:640,impactRadius:960,visualScale:1.5,fieldDuration:1.5,ups:painUps(),
      desc:'凝成黑核巨月吸附敵群後砸地引爆震波，小怪額外吃 30% 最大生命傷害。',source_url:painSource
    }]
  );
  extra.push(
    ['naruto-temari-roaming',[30011],{
      name:'風遁・遊走小龍捲',mode:'temari-roaming',icon:'temariRoaming',type:'flying',passive:true,learnLevel:4,cd:6,dmg:12,
      count:1,range:360,radius:24,
      ups:[14.4,16.8,19.2,21.6].map((dmg,i)=>({t:`每次傷害 ${dmg}・龍捲風 ${i+2} 個・接觸半徑 ${27+i*3}`,m:{dmg:dmg/[12,14.4,16.8,19.2][i]}})),
      desc:'每 6 秒生成 1–5 個小龍捲風曲折遊走 5 秒，碰撞持續切割敵人。',source_url:temariSource
    }],
    ['naruto-temari-three-stars',[30011],{
      name:'三星扇精通',mode:'temari-mastery',icon:'temariMastery',type:'flying',passive:true,learnLevel:3,cd:0,dmg:0,
      masterySpeed:1.15,masteryReach:40,empowerMultiplier:1.15,deflectBase:1,
      ups:[1,2,3,4].map(i=>({t:`連切 ${i+2}＋數量・推距 +${18*(i+1)}・速 ×${[1.15,1.25,1.4,1.6,1.85][i]}・距 +${[40,70,110,160,220][i]}`,
        m:{masterySpeed:[1.15,1.25,1.4,1.6,1.85][i],masteryReach:[40,70,110,160,220][i],empowerMultiplier:[1.15,1.2,1.25,1.3,1.35][i],deflectBase:[1,1,2,2,3][i]}})),
      desc:'強化風浪速度、射程、普攻連切與推距，並掃開來襲飛彈及留下殘風結。',source_url:temariSource
    }],
    ['naruto-temari-great-scythe',[30011],{
      name:'風遁・大鐮鼬之術',mode:'temari-great-scythe',icon:'temariScythe',type:'flying',learnLevel:6,cd:5,dmg:56,
      count:1,range:300,speed:720,radius:160,width:90,arc:Math.PI*110/180,knock:0,damageIds:['naruto-temari-wind-chain'],
      ups:temariDamageUps([56,67.2,80.64,100.8,126],[300,330,360,390,420]).map((up,i)=>({...up,
        t:up.t+`・扇角${[120,130,140,150][i]}°・推距${[145,170,195,220][i]}`})),
      desc:'強力揮扇重擊並推遠怪群，掃過殘風結會引爆連環擴散風切。',source_url:temariSource
    }],
    ['naruto-temari-blade-dance',[30011],{
      name:'通靈・斬斬舞',mode:'temari-blade-dance',icon:'temariSummon',type:'flying',passive:true,learnLevel:9,cd:10,dmg:25.6,
      count:1,range:360,speed:480,radius:65,slashCount:4,
      ups:temariDamageUps([25.6,31.2,37.6,45.6,55.2]).map((up,i)=>({...up,m:{...up.m,slashCount:[4,4,5,5,6][i+1]}})),
      desc:'召喚鐮多利自主遊走追擊敵人，貼近後連斬 4–6 次。',source_url:temariSource
    }],
    ['naruto-temari-typhoon',[30011],{
      name:'風遁・颱風迴旋',mode:'temari-typhoon',icon:'temariTyphoon',type:'flying',learnLevel:12,cd:8,dmg:24,
      count:1,range:240,radius:240,pulseCount:3,sweepDuration:1.2,orbitDuration:1.2,
      ups:temariDamageUps([24,28.8,35.2,43.2,52.8],[240,270,300,330,360]).map((up,i)=>({...up,
        t:`每次傷害 ${[28.8,35.2,43.2,52.8][i]}・半徑 ${[270,300,330,360][i]}・基礎切割 ${[4,5,6,8][i]} 次`,
        m:{...up.m,radius:[270/240,300/270,330/300,360/330][i],pulseCount:[4,5,6,8][i]}})),
      desc:'以風眼掃出 360° 旋風捲繞小怪並連切 3–8 次，首次命中留下殘風結。',
      source_url:'https://naruto-official.com/en/news/01_1602'
    }],
    ['naruto-temari-reflect',[30011],{
      name:'風遁・返風壁',mode:'temari-reflect',icon:'temariReflect',type:'flying',passive:true,learnLevel:15,cd:0,dmg:0,
      radius:85,reflectMultiplier:0.8,
      ups:[1,2,3,4].map(i=>({t:`半徑 ${[85,95,110,125,140][i]}・反射倍率 ${[0.8,0.96,1.12,1.36,1.6][i]}`,
        m:{radius:[95/85,110/95,125/110,140/125][i-1],reflectMultiplier:[0.8,0.96,1.12,1.36,1.6][i]}})),
      desc:'常駐 360° 返風壁擋下並反彈敵方飛彈、光束與遠程攻擊。',
      source_url:temariSource
    }]
  );
  const kimimaroDesigns=[
    ['boomerang','屍骨脈・骨回力鏢',2,'fighting',1,[64,76.8,89.6,108.8,128],{
      icon:'kimimaroBoomerang',passive:true,radius:600,range:600,count:1,pierce:0,speed:450,returnSpeed:650,castDuration:0,
      ups:kimimaroUps([64,76.8,89.6,108.8,128],[600,650,700,750,800],[600,650,700,750,800])
        .map(up=>({...up,t:up.t+'・數量 +1・穿透 +1',m:{...up.m,count:1,pierce:1}})),
      desc:'擲出 1–5 枚骨回力鏢彎弧飛出後折返切割，穿透 0–4 次（CD 1 秒）。'}],
    ['bone-guard','屍骨脈・白骨壁',6,'ground',3,[0,0,0,0,0],{
      icon:'kimimaroBoneGuard',passive:true,radius:160,range:160,count:10,castDuration:0,fieldDuration:1.2,
      ups:[2,3,3,2].map((count,i)=>({t:`可用白骨 ${[12,15,18,20][i]} 根・每根獨立冷卻3秒`,m:{count}})),
      desc:'敵彈靠近時自動升起白骨排攔彈 1.2 秒，共有 10–20 份各自冷卻 3 秒。'}],
    ['camellia','椿之舞',3,'fighting',5,[120,144,168,204,240],{
      icon:'kimimaroCamellia',radius:220,range:220,width:80,halfWidth:40,count:4,castDuration:.74,
      ups:kimimaroUps([120,144,168,204,240],[220,240,260,280,300],[220,240,260,280,300],[80,88,96,104,112]),
      desc:'邊移動邊打出前方骨劍三連刺（最後一擊佔半數傷害，CD 5 秒）。'}],
    ['bullets','十指穿彈',3,'steel',2.4,[45,54,63,76.5,90],{
      icon:'kimimaroBullets',passive:true,radius:380,range:380,speed:600,count:5,baseCount:5,maxCount:15,size:3,castDuration:.60,chainCount:1,chainRadius:180,
      ups:kimimaroUps([45,54,63,76.5,90],[380,400,420,440,460],[380,400,420,440,460])
        .map((up,i)=>({...up,t:up.t+'・連鎖 +1次',m:{...up.m,chainCount:i+2}})),
      desc:'射出 5 枚指骨（數量最多 15 枚），命中自動連鎖 1–5 次（吃忍具連彈）。'}],
    ['larch','唐松之舞',6,'fighting',6,[96,115.2,134.4,163.2,192],{
      icon:'kimimaroLarch',passive:true,radius:125,range:125,count:1,castDuration:.70,guardReduction:.20,guardDuration:.70,knock:35,
      ups:kimimaroUps([96,115.2,134.4,163.2,192],[125,135,145,155,165],[125,135,145,155,165]),
      desc:'敵人接近時展骨兩輪橫掃並減傷 20%，第二輪擊退周圍普通怪。'}],
    ['vine','鐵線花・蔓',6,'fighting',8,[48,57.6,67.2,81.6,96],{
      icon:'kimimaroVine',passive:true,radius:320,range:320,count:1,castDuration:.70,
      ups:kimimaroUps([48,57.6,67.2,81.6,96],[320,340,360,380,400],[320,340,360,380,400]),
      desc:'以脊骨鞭將中距離小怪拉近接斬，搭配鐵線花・花可順接骨鑽重刺。'}],
    ['flower','鐵線花・花',9,'fighting',8,[192,230.4,268.8,326.4,384],{
      icon:'kimimaroFlower',radius:220,range:220,width:84,halfWidth:42,count:1,castDuration:.86,
      ups:kimimaroUps([192,230.4,268.8,326.4,384],[220,240,260,280,300],[220,240,260,280,300],[84,92,100,108,116]),
      desc:'骨鑽突刺造成主目標全傷並穿透最多 3 名敵人，可接蔓連動。'}],
    ['lily','鬼百合',9,'fighting',6,[100,120,140,170,200],{
      icon:'kimimaroLily',radius:200,range:200,count:1,castDuration:.90,
      ups:kimimaroUps([100,120,140,170,200],[200,220,240,260,280],[200,220,240,260,280]),
      desc:'手持骨鞭邊走位邊正反掃兩圈，範圍 200–280 無死角。',
      source_url:'https://wap.gamersky.com/sygl/Content-712909.html'}],
    ['bracken','早蕨之舞',12,'ground',17,[600,720,840,1020,1200],{
      icon:'kimimaroBracken',radius:400,range:400,count:1,castDuration:3.20,minMaxHpFraction:.30,burstCount:1,burstInterval:.5,
      ups:kimimaroUps([600,720,840,1020,1200],[400,450,500,550,600],[400,450,500,550,600])
        .map((up,i)=>({...up,t:up.t+'・連發 +1（間隔0.5秒）',m:{...up.m,burstCount:i+2,castDuration:3.2+(i+1)*.5}})),
      desc:'連發 1–5 輪擴張骨林轟炸，造成高額傷害或敵人 30% 最大生命傷害。'}],
    ['curse','地之咒印',4,'fighting',0,[0,0,0,0,0],{
      icon:'kimimaroCurse',passive:true,radius:220,range:220,count:1,castDuration:1,fieldDuration:0,permanent:true,
      damageBonus:.10,speedBonus:.10,
      ups:kimimaroRanks.slice(1).map((_,index)=>({t:`咒印二期間傷害 +${[12.5,15,17.5,20][index]}%`,m:{damageBonus:[.125,.15,.175,.20][index]}})),
      desc:'遇敵永久開啟咒印二，全傷 +10–20%、移速 +10%。'}]
  ];
  for(const [key,name,learnLevel,type,cd,damage,fields] of kimimaroDesigns){
    extra.push([`naruto-kimimaro-${key}`,[30012],{
      name,mode:`kimimaro-${key}`,learnLevel,type,cd,dmg:damage[0],
      source_url:kimimaroSource,...fields,passive:true,desc:fields.desc
    }]);
  }
  Object.assign(kinds,{'kimimaro-willow':'melee','kimimaro-camellia':'melee','kimimaro-bullets':'projectile',
    'kimimaro-larch':'melee','kimimaro-vine':'melee','kimimaro-flower':'melee','kimimaro-lily':'melee',
    'kimimaro-bracken':'aura','kimimaro-curse':'buff','kimimaro-bone-guard':'buff','kimimaro-boomerang':'projectile'});
  Object.assign(kinds,{'temari-roaming':'buff','temari-wind':'cone','temari-mastery':'buff','temari-great-scythe':'cone','temari-blade-dance':'dash','temari-typhoon':'meteor','temari-reflect':'buff'});
  kinds['lee-pursuit']='melee';
  Object.assign(kinds,{'pain-basic':'projectile','pain-gravity':'aura','pain-missiles':'projectile','pain-summon':'dash','pain-soul':'melee','pain-absorb':'buff','pain-repair':'buff','pain-planet':'meteor'});
  kinds['gaara-sand-guard'] = 'buff';
  kinds['toad-summon'] = 'meteor';
  Object.assign(kinds,{
    'naruto-clone-squad':'aura','naruto-shuriken-clone':'projectile','naruto-sexy-harem':'aura',
    'naruto-rasengan-rush':'dash','naruto-toad-gamabunta':'meteor',
    'naruto-kyuubi-cloak':'buff','naruto-bijuu-rasengan':'meteor'
  });
  G.Icons.UI['naruto-bijuu-rasengan']={pal:{k:'#0c1933',s:'#0284c7',w:'#e0f7ff',r:'#ff5722',y:'#fde047'},outline:true,rows:[
    '....ssss....','..sswwwwss..','.swwrrrrwws.','swrryyyyrrws','swrywwwwyrws','swrywwwwyrws',
    'swrryyyyrrws','.swwrrrrwws.','..sswwwwss..','....ssss....','..s......s..','............'
  ]};
  Object.assign(kinds,{'tenten-kunai':'projectile','tenten-fuma':'projectile','tenten-mastery':'buff','tenten-bounce':'buff','tenten-guard':'buff','tenten-tags':'meteor','tenten-twin':'projectile'});
  // Shikamaru's shadow geometry and quantity are consumed by NarutoShikamaru.profile.
  const shikamaruSource='https://naruto-official.com/en/news/01_1910';
  const shikamaruShadowStart={count:3,range:180};
  const shikamaruUps=Array.from({length:4},(_,i)=>({t:'影術傷害與實際覆蓋成長',m:{dmg:[1.2,1.4/1.2,1.7/1.4,2/1.7][i]}}));
  const shikamaruDesigns=[
    ['naruto-shikamaru','影真似之術','shadow',1,1.2,18,`地影伸出捕捉 ${shikamaruShadowStart.count} 個敵人並連投 3–5 枚苦無（最多捕捉 16 人）。`],
    ['naruto-shikamaru-sewing','影縫之術','sewing',2,4.2,34,'沿已接影處隆起多道高拱黑影刺穿敵人。'],
    ['naruto-shikamaru-decoy','奈良流・留影誘敵','decoy',2,8,0,'敵人靠近時留下固定影替身 3 秒吸引怪物追擊與瞄準（CD 8 秒）。'],
    ['naruto-shikamaru-trap','起爆札・誘敵陷阱','trap',3,6,62,'沿走過路徑自動埋設起爆札，停步可提前收網連爆。'],
    ['naruto-shikamaru-tactics','奈良流・影術精修','tactics',4,0,0,'延長影縛拘束時間，二、四階各增加 1 個同時捕捉目標。'],
    ['naruto-shikamaru-strangle','影首縛之術','strangle',5,7,54,'（舊招式保留相容，暫不進入選卡池）'],
    ['naruto-shikamaru-mass','影真似・大捕縛','mass',6,32,140,'大範圍定住所有敵人，六波紫金電流後引爆雙段核爆（捕人越多越痛）。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc]of shikamaruDesigns){
    const design={name,mode:'shikamaru-'+key,icon:id,type:key==='trap'||key==='mass'?'fire':'psychic',learnLevel,cd,dmg,range:key==='mass'?440:360,radius:key==='mass'?260:100,passive:true,autoCast:key!=='tactics',ups:shikamaruUps.map(u=>({...u,t:key==='mass'?'爆破傷害增加；圓區半徑 +20；拘束 +0.2 秒':key==='tactics'?'拘束時間 +0.12 秒；二、四階增加捕捉目標':key==='sewing'?'高拱穿刺傷害增加；三、五階追加真穿刺輪次':key==='trap'?'傷害與爆破半徑增加；三、五階增加札位及每札爆輪':key==='strangle'?'傷害、收緊射程及目標數增加；收緊波次 +1':'苦無傷害與捕捉射程增加；同時捕捉目標 +1；三、五階苦無 +1',m:key==='tactics'?{}:{...u.m}})),source_url:shikamaruSource,desc};
    if(key==='decoy')Object.assign(design,{range:280,radius:0,ups:Array.from({length:4},()=>({t:'留影時間 +0.35 秒；誘敵半徑 +20；三、五階留影 +1',m:{}}))});
    kinds[design.mode]=key==='tactics'||key==='decoy'?'buff':'melee';
    if(key==='shadow')profiles.push([30017,'shikamaru',name,'Shikamaru Nara','01_1910',{...design,...shikamaruShadowStart}]);else extra.push([id,key==='strangle'?[]:[30017],design]);
    const iconRows={
      shadow:['.ww.........','wwww........','.wws........','...ss.......','....ss......','.....sss....','.......ss...','........ss..','.........ss.','.........ww.','........wwww','.........ww.'],
      sewing:['..s..ss..s..','..k..kk..k..','..k..kk..k..','.sk.skk.ks..','.kk.skk.kk..','.kk.skk.kk..','..k..kk..k..','..ssskkss...','....skks....','.....kk.....','....kkkk....','...kkkkkk...'],
      trap:['....rrrr....','...rwwwwr...','...rwkkwr...','...rwkkwr...','...rwwwwr...','...rwkkwr...','...rwwwwr...','....rrrr....','.....rr.....','....r..r....','...r....r...','............'],
      tactics:['ssssssssssss','skkkksskkkks','skkkksskkkks','ssssssssssss','ssssssssssss','skkkksskkkks','skkkksskkkks','ssssssssssss','ssssssssssss','skkkksskkkks','skkkksskkkks','ssssssssssss'],
      decoy:['...ss.......','..skks......','...kk.......','..skks..ww..','.skkkks.ww..','..kkkk..ww..','..kkkk.wwww.','..k..k..ww..','.kk..kk.ww..','.kk..kk.w.w.','sskkkkssw.w.','.ssssss.....'],
      strangle:['....wwww....','...wwwwww...','...wkwwkw...','...wwwwww...','....wwww....','...ssssss...','..sskkkks...','..skkkkss...','...ssss.....','.....kk.....','....skks....','...sskkss...'],
      mass:['....ssss....','..ss....ss..','.s........s.','s....rr....s','s...rwwr...s','s...rwkr...s','s...rwwr...s','s....rr....s','.s...kk...s.','..ss.kk.ss..','....ssss....','.....kk.....']
    };
    G.Icons.UI[id]={pal:{k:'#111221',s:'#a58bd4',w:'#edd9b1',r:'#e6a14f'},outline:true,rows:iconRows[key]};
  }
  kinds['shikamaru-black-hole']='aura';
  extra.push(['naruto-shikamaru-black-hole',[30017],{
    name:'奈良流・影蝕黑洞',mode:'shikamaru-black-hole',icon:'naruto-shikamaru-black-hole',type:'psychic',
    learnLevel:7,cd:18,dmg:84,range:355,radius:180,passive:true,autoCast:true,source_url:shikamaruSource,
    ups:shikamaruUps.map(({m})=>({t:'每波與收束傷害提高；牽引半徑 +10；收束半徑 +5',m:{...m}})),
    desc:'開啟固定黑洞維持 9 秒，持續將小怪拉向中心並分波收束傷害（CD 18 秒）。'
  }]);
  kinds['shikamaru-orbs']='aura';
  extra.push(['naruto-shikamaru-orbs',[30017],{
    name:'奈良流・影子黑球',mode:'shikamaru-orbs',icon:'naruto-shikamaru-orbs',type:'psychic',
    learnLevel:2,cd:0,dmg:30,range:88,radius:15,passive:true,autoCast:true,source_url:shikamaruSource,
    ups:shikamaruUps.map(({m})=>({t:'常駐影子黑球數量 +1；球體傷害與轉速提高',m:{...m}})),
    desc:'召喚 2–6 顆紫黑影球常駐繞身撞擊敵人（數量最多 16 顆）。'
  }]);
  G.Icons.UI['naruto-shikamaru-black-hole']={pal:{k:'#181321',s:'#563268',w:'#bd89d8',r:'#8e57a4'},outline:true,rows:[
    '............','....ssss....','..sswwwws...','.srwwkkwws..','.swwkkkkwwr.','rwkkkkkkwwsr',
    'swkkkkkwrrs.','srwwwwwwrs..','.srrrwrss...','..ssssss....','...s..s.....','............'
  ]};
  G.Icons.UI['naruto-shikamaru-orbs']={pal:{k:'#0c0814',s:'#6b36a8',w:'#e2baff',r:'#a664eb'},outline:true,rows:[
    '............','....rrrr....','..rrw..wrr..','.rskk..kksr.','.skkk..kkks.','r..ss..ss..r',
    'r....rr....r','.r..rwwr..r.','..rrskksrr..','....skks....','.....ss.....','............'
  ]};
  const deidaraSource='https://naruto.fandom.com/wiki/Deidara';
  const deidaraUps=Array.from({length:4},(_,i)=>({t:'爆破傷害與覆蓋範圍成長',m:{dmg:[1.24,1.5/1.24,1.82/1.5,2.2/1.82][i]}}));
  const deidaraDesigns=[
    ['naruto-deidara','起爆黏土・漫步小蜘蛛','c1',1,2.4,86,'召喚白黏土蜘蛛漫步尋敵，碰怪即自爆並引爆骨牌連鎖（上限 9 隻）。'],
    ['naruto-deidara-rabbit','起爆黏土・蹦跳小兔','rabbit',2,7.0,160,'召喚黏土小兔隨機跳躍三下後原地自爆，點燃周圍地雷。'],
    ['naruto-deidara-bird','起爆黏土・外圍轟炸白鳥','bird',3,0,96,'召喚 1–6 隻白鳥在外圈繞飛空投黏土炸彈並順手吸寶石。'],
    ['naruto-deidara-clone','起爆黏土分身','clone',4,13.0,195,'原地放置純白黏土分身 20 秒，敵人一碰立即劇烈自爆。'],
    ['naruto-deidara-c2','起爆黏土・巨鳥坐騎','c2',5,22.0,165,'騎乘巨型白鳥飛行 5 秒，移速 +38% 並大幅減傷，沿路留下炸彈地雷。'],
    ['naruto-deidara-art','藝術就是爆炸！','art',6,0,230,'所有黏土爆炸後自動原地追加 1–3 次連爆；Lv.3 解鎖免死 C0 核爆。'],
    ['naruto-deidara-c3','C3・十八番引力震爆','c3',7,32.0,460,'巨型娃娃墜地前吸怪聚團，落地核爆震飛、引爆全場地雷並留灼燒餘燼。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of deidaraDesigns){
    const design={
      name,mode:'deidara-'+key,icon:id,type:'fire',learnLevel,cd,dmg,
      range:key==='c3'?420:key==='c2'?460:key==='bird'?180:360,
      radius:key==='c3'?335:key==='clone'?195:key==='rabbit'?138:key==='c2'?136:92,
      passive:true,autoCast:key!=='art'&&key!=='bird',
      ups:deidaraUps.map(u=>({...u,t:key==='art'?'額外連爆次數 +1；Lv.3 解鎖 C0 究極藝術':key==='c1'?'漫步蜘蛛上限 +1、自爆威力提升':key==='bird'?'白鳥編隊增加、空投威力提升':key==='clone'?'自爆傷害與半徑提升；Lv.4 追加分身':key==='c2'?'路徑地雷 +1、爆破威力提升':key==='rabbit'?'兔子隻數、範圍與威力提升，冷卻縮短':'核爆傷害與半徑提升；Lv.2/4 加子母彈',m:key==='art'?{}:{...u.m}})),
      source_url:deidaraSource,desc
    };
    kinds[design.mode]=key==='art'?'buff':'aura';
    if(key==='c1')profiles.push([30022,'deidara',name,'Deidara','01_1910',{...design,count:3}]);
    else extra.push([id,[30022],design]);
    const iconRows={
      c1:['....wwww....','..wwwwwwww..','.wwkwwwwkww.','.wwpwwwwpww.','..wwwwwwww..','.w.wwwwww.w.','w..w.ww.w..w','w.w..ww..w.w','..w......w..','............','............','............'],
      bird:['....www.....','..wwwwwww...','.wwkwwwkww..','.wwpwwwpww..','..wwwwwwwy..','...wwwww....','..wwwwwww...','.wwwwswwww..','..wwwswww...','...yy.yy....','............','............'],
      clone:['...wwwwww...','..wwwwwwww..','.wwkwwwwkww.','.wwpwwwwpww.','..wwwwwwww..','..wwswwsww..','.wwwswwswww.','.wwwwwwwwww.','..www..www..','..ww....ww..','............','............'],
      c2:['.ww......ww.','wwww....wwww','.wwwwwwwwww.','..wwkwwkww..','..wwpwwpww..','..wwwwwwww..','.ww.wwww.ww.','....wwww....','...ww..ww...','..yy....yy..','............','............'],
      art:['.....yy.....','..y..yy..y..','.pyy.yy.yyp.','..pyywwyyp..','...pywwyp...','yyppwwwwppyy','...pywwyp...','..pyywwyyp..','.pyy.yy.yyp.','..y..yy..y..','.....yy.....','............'],
      c3:['...wwwwww...','..wwwwwwww..','.wwkwwwwkww.','.wwpwwwwpww.','wwwwwwwwwwww','wwwwwwwwwwww','..wwwwwwww..','..wwwsswww..','.wwwwwwwwww.','..ww....ww..','............','............'],
      rabbit:['..ww....ww..','..wp....pw..','..wp....pw..','..wwwwwwww..','.wwwwwwwwww.','.wwkwwwwkww.','.wwpwwwwpww.','..wwwwwwww..','.wwwwwwwwww.','..ww....ww..','............','............']
    };
    G.Icons.UI[id]={pal:{k:'#1e293b',w:'#ffffff',s:'#bae6fd',p:'#fda4af',y:'#fbbf24'},outline:true,rows:iconRows[key]};
  }
  const nejiSource='https://naruto.fandom.com/wiki/Neji_Hy%C5%ABga';
  const nejiUps=Array.from({length:4},(_,i)=>({t:'柔拳傷害與點穴威力提升',m:{dmg:[1.26,1.58/1.26,1.98/1.58,2.48/1.98][i]}}));
  const nejiDesigns=[
    ['naruto-neji','柔拳・掌底連打','gentle-fist',1,2.25,25,'近身雙掌弧斬連打並減傷 18%；殘血敵人自動瞬身破穴處決並吸寶石。'],
    ['naruto-neji-air-palm','八卦空掌','air-palm',2,4.6,56,'邊移動邊打出近身三連空氣掌，第三掌擊退並封鎖 2 處穴道。'],
    ['naruto-neji-rotation','八卦掌・回天','rotation',3,23.0,26,'展開氣罩減傷 45% 並吸附敵彈旋轉，結束時全數反彈震飛敵群（CD 23 秒）。'],
    ['naruto-neji-fire-rotation','火遁・回天','fire-rotation',4,24.4,6,'耗 8% 血量展開烈焰回天，吸附敵彈附火反彈並留八卦炎陣持續灼燒。'],
    ['naruto-neji-thunder-rotation','雷遁・回天','thunder-rotation',5,26.0,4,'耗 6% 血量展開電漿回天，命中或反彈連鎖雷彈會定身麻痺敵人 3 秒。'],
    ['naruto-neji-byakugan','白眼・經絡透視','byakugan',6,0,0,'常駐開眼提升暴擊與封穴破防 +18–42%，3 層封穴連鎖爆裂；Lv.3 解鎖免死回天。'],
    ['naruto-neji-vacuum-wall','柔拳・破山突進','vacuum-wall',7,9.4,195,'高速突進穿過敵群雙掌連拍，轟出重掌震飛全場並引爆封穴。'],
    ['naruto-neji-kaiten-expand','回天膨脹','kaiten-expand',8,0,0,'所有回天與炎陣半徑永久擴大 +20–85%（吃數量卡額外 +7%）。'],
    ['naruto-neji-kaiten-extend','回天延續','kaiten-extend',9,0,0,'所有回天旋轉時間延長 +0.35–1.40 秒，並增加波次與炎陣持續。'],
    ['naruto-neji-64palms','八卦・六十四掌','64palms',10,21.5,1120,'展開八卦陣高速連點六十四掌（Lv.5 進化一百二十八掌），終結震飛全場並吸寶石。'],
    ['naruto-neji-air-wall','八卦・空壁掌','air-wall',11,12.8,260,'展開巨大雙側真空氣壁夾擊對撞，粉碎彈幕並引爆全員封穴。'],
    ['naruto-neji-auto-kaiten','自動回天系統','auto-kaiten',12,0,0,'最多存 5 張回天卡（每 10 秒補 1 張），遭敵彈命中前自動展開小回天反彈。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of nejiDesigns){
    const design={
      name,mode:'neji-'+key,icon:id,type:key==='byakugan'?'psychic':key==='fire-rotation'?'fire':key==='thunder-rotation'?'electric':'fighting',learnLevel,cd,dmg,
      range:key==='64palms'?252:key==='vacuum-wall'||key==='air-wall'?430:key==='air-palm'?170:270,
      radius:key==='64palms'?192:key==='air-wall'?155:key==='thunder-rotation'?92:key==='fire-rotation'?88:key==='rotation'?78:key==='vacuum-wall'?116:key==='air-palm'?155:92,
      passive:true,autoCast:key!=='byakugan'&&key!=='kaiten-expand'&&key!=='kaiten-extend'&&key!=='auto-kaiten',
      ups:nejiUps.map((u,idx)=>({...u,t:
        key==='gentle-fist'?'柔拳掌波 +1、點穴破脈傷害大幅提升':
        key==='air-palm'?'近身八卦空掌三連擊威力與擊退大幅強化':
        key==='rotation'?'回天半徑、持續時間與彈反斬擊傷害提升':
        key==='fire-rotation'?'火遁回天半徑、5 秒燃燒傷害與殘留八卦炎陣持續大幅提升':
        key==='thunder-rotation'?'雷遁回天半徑、旋轉時間與 3 秒定身麻痺覆蓋效率提升':
        key==='kaiten-expand'?(idx===3?'回天基礎半徑 +85%、動態膨脹 +20%':'回天基礎半徑與動態膨脹提升'):
        key==='kaiten-extend'?(idx===3?'回天時間 +1.40 秒、波次與炎陣延時強化':'回天旋轉時間、波次與炎陣時間延長'):
        key==='auto-kaiten'?(idx===3?'回天卡上限 5 張、回復加速至 8.4 秒':'回天卡上限 +1 張並縮短回充時間'):
        key==='byakugan'?(idx===1?'解鎖瀕死極限回天；暴擊 +25% 與連鎖強化':'白眼暴擊率、移速與經絡連鎖強化'):
        key==='vacuum-wall'?'破山浪寬與威力提升；Lv.3 雙重破山浪':
        key==='air-wall'?'夾擊範圍與爆破提升；Lv.3 四面合圍':
        (idx===3?'終極進化「八卦一百二十八掌」清屏':'八卦陣半徑與連掌爆發傷害提升'),
        m:(key==='byakugan'||key==='kaiten-expand'||key==='kaiten-extend'||key==='auto-kaiten')?{}:{...u.m}
      })),
      source_url:nejiSource,desc
    };
    kinds[design.mode]=(key==='byakugan'||key==='kaiten-expand'||key==='kaiten-extend'||key==='auto-kaiten')?'buff':key==='rotation'||key==='fire-rotation'||key==='thunder-rotation'||key==='64palms'||key==='air-wall'?'aura':key==='air-palm'?'melee':'projectile';
    if(key==='gentle-fist')profiles.push([30023,'neji',name,'Neji Hyuga','01_1668',{...design,count:2}]);
    else extra.push([id,[30023],design]);
    const nejiIcons={
      'gentle-fist':['....kkkk....','..kkwwwwkk..','.kwbwwwwbwk.','kwwbwwwwbwwk','kwwwwbbwwwwk','kwwwbbbbwwwk','.kwbbbbbbwk.','..kbbbbbbk..','...kbbbbk...','....kkkk....','............','............'],
      'air-palm':['......kk....','....kkwwk...','..kkwbbwwk..','.kwbbwwwwbk.','kwbwwwwwbbwk','kwbwwwwwbbwk','.kwbbwwwwbk.','..kkwbbwwk..','....kkwwk...','......kk....','............','............'],
      'rotation':['...kkkkkk...','.kkbbwwbbkk.','kbbwwbbwwbbk','kbwwbwwbwwbk','kbwbbwwbbwbk','kwwbwwwwbwwk','kwwbwwwwbwwk','kbwbbwwbbwbk','kbwwbwwbwwbk','kbbwwbbwwbbk','.kkbbwwbbkk.','...kkkkkk...'],
      'fire-rotation':['...kkkkkk...','.kkrooyorkk.','krooyyyoorkk','kroyywwyyork','kryywyywyyok','koyywwwwyyok','koyywwwwyyok','kryywyywyyok','kroyywwyyork','krooyyyoorkk','.kkrooyorkk.','...kkkkkk...'],
      'thunder-rotation':['...kkkkkk...','.kkveeyevkk.','kveeyyyeevk.','kvyewwyyevk.','kveywywyeek.','keeywwyyeek.','keeyyywyeek.','kveywywyeek.','kvyewwyyevk.','kveeyyyeevk.','.kkveeyevkk.','...kkkkkk...'],
      'kaiten-expand':['kk...kk...kk','kyk.kyyk.kyk','.k.kbbbbk.k.','...kbwwbk...','..kbwyywbk..','k.kbwyywbk.k','k.kbwyywbk.k','..kbwyywbk..','...kbwwbk...','.k.kbbbbk.k.','kyk.kyyk.kyk','kk...kk...kk'],
      'kaiten-extend':['..kkkkkkkk..','.kyyyyyyyyk.','.kgwwwwwwgk.','..kgbwwbgk..','...kgbbgk...','....kwwk....','...kgbbgk...','..kgbyybgk..','.kgwyyyywgk.','.kyyyyyyyyk.','..kkkkkkkk..','............'],
      'auto-kaiten':['...kkkkkk...','.kkbbwwbbkk.','kbk..bb..kbk','k.kbbbbbbk.k','..kbwwwwbk..','..kbwyywbk..','..kbwyywbk..','..kbwwwwbk..','k.kbbbbbbk.k','kbk..bb..kbk','.kkbbwwbbkk.','...kkkkkk...'],
      'byakugan':['............','..kkkkkkkk..','.kwwwwwwwwk.','kwwppppppwwk','kwppwwwwppwk','kwpwwppwwpwk','kwppwwwwppwk','kwwppppppwwk','.kwwwwwwwwk.','..kkkkkkkk..','............','............'],
      'vacuum-wall':['.....kkk....','...kkwwwk...','..kwwbbbkk..','.kwbbwwwbbk.','kwbbwwwwwbbk','kwbbwwwwwbbk','kwbbwwwwwbbk','.kwbbwwwbbk.','..kwwbbbkk..','...kkwwwk...','.....kkk....','............'],
      '64palms':['...kkkkkk...','.kkggkkggkk.','kggwggggwggk','kgkggwwggkgk','kgwggwwggwgk','kggwwggwwggk','kggwwggwwggk','kgwggwwggwgk','kgkggwwggkgk','kggwggggwggk','.kkggkkggkk.','...kkkkkk...'],
      'air-wall':['..kk....kk..','.kwwk..kwwk.','kbbwk..kwbbk','kbwwk..kwwbk','kbwwkbbkwwbk','kbwwkwwkwwbk','kbwwkwwkwwbk','kbwwkbbkwwbk','kbwwk..kwwbk','kbbwk..kwbbk','.kwwk..kwwk.','..kk....kk..']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f0f9ff',b:'#38bdf8',p:'#c4b5fd',g:'#4ade80',r:'#ef4444',o:'#f97316',y:'#fde047',e:'#60a5fa',v:'#a855f7'},outline:true,rows:nejiIcons[key]};
  }
  const konanSource='https://naruto.fandom.com/wiki/Konan';
  const konanUps=Array.from({length:4},(_,i)=>({t:'式紙威力與起爆傷害大幅提升',m:{dmg:[1.26,1.58/1.26,1.98/1.58,2.48/1.98][i]}}));
  const konanDesigns=[
    ['naruto-konan','式紙之盾・舞紙群','paper-shield',1,0,26,'成群雪白紙片環繞護身攔彈，主動飛撲連斬敵人並貼起爆符。'],
    ['naruto-konan-shuriken','式紙・紙飛機','shuriken',2,5.2,125,'每 5.2 秒射出貫穿紙飛機並貼符，升級提高穿透（1→5，吃連彈）。'],
    ['naruto-konan-ice-paper','冰紙・霜封舞紙','ice-paper',3,5.6,0,'每 5.6 秒散射 6–14 片冰紙，大幅緩速小怪 45–70%（無傷害純控場）。'],
    ['naruto-konan-butterflies','式紙之舞・紙蝶群','butterflies',3,15.0,125,'每 15 秒釋放追蹤紙蝶群，撲向敵人引爆大片起爆火光。'],
    ['naruto-konan-thunder-shield','式紙雷盾・紫電舞紙','thunder-shield',4,0,34,'舞紙群帶電並連鎖麻痺 1–3 名敵人；擋彈受擊觸發周身反電。'],
    ['naruto-konan-clone','紙分身・式紙散化','clone',5,23.0,680,'留下紙分身聚怪並減傷 45%，1.4 秒後散化為 12–28 片紙斬敵。'],
    ['naruto-konan-angel','神之紙者・天使降臨','angel',6,0,0,'永久展開紙翼懸浮，提升移速、暴擊與全紙技；Lv.3 解鎖免死重生。'],
    ['naruto-konan-600b','神之紙者・紙海齊攻','600b',7,36.0,3800,'每 36 秒召喚 28–72 片巨量式紙齊撲總攻引爆並吸滿寶石。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of konanDesigns){
    const design={
      name,mode:'konan-'+key,icon:id,type:key==='ice-paper'?'ice':key==='thunder-shield'?'electric':key==='angel'||key==='paper-shield'?'flying':'fire',learnLevel,cd,dmg,
      range:key==='600b'?450:key==='butterflies'?420:360,
      radius:key==='600b'?270:key==='clone'?185:key==='paper-shield'||key==='thunder-shield'?165:key==='ice-paper'?145:115,
      passive:true,autoCast:key!=='angel'&&key!=='paper-shield'&&key!=='thunder-shield',
      ups:konanUps.map((u,idx)=>({...u,t:
        key==='paper-shield'?'紙片 +2、攻速與起爆傷害提升':
        key==='thunder-shield'?'雷紙盾 +1、雷傷與連鎖麻痺強化':
        key==='ice-paper'?'冰紙 +2、緩速延長且冷卻縮短':
        key==='shuriken'?'紙飛機穿透 +1、起爆威力提升':
        key==='butterflies'?'紙蝶數量、半徑與傷害提升':
        key==='clone'?'誘怪範圍與散化威力提升；Lv.4 雙分身':
        key==='angel'?(idx===1?'解鎖致命傷「天使重生」；舞紙強化':'移速、暴擊與全紙技威力強化'):
        '紙海數量、索敵與爆破傷害提升',
        m:key==='angel'||key==='thunder-shield'||key==='ice-paper'?{}:{...u.m}
      })),
      source_url:konanSource,desc
    };
    kinds[design.mode]=key==='angel'||key==='paper-shield'||key==='thunder-shield'?'buff':key==='clone'||key==='600b'?'aura':'projectile';
    if(key==='paper-shield')profiles.push([30024,'konan',name,'Konan','01_1668',{...design,count:6}]);
    else extra.push([id,[30024],design]);
    const konanIcons={
      'paper-shield':['...kkkkkk...','.kkwwwwwwkk.','kwkwwwwwwkwk','kwwkwwwwkwwk','kwwwkwwkwwwk','kwwwwkkwwwwk','kwwwkrrkwwwk','kwwkwwwwkwwk','kwkwwwwwwkwk','.kkwwwwwwkk.','...kkkkkk...','............'],
      'thunder-shield':['...kkkkkk...','.kkbbwwbbkk.','kbbwwyywwbbk','kbwwyywwbwwk','kwwyywwbwwwk','kwyyyyyybwwk','kwwbwwyywwwk','kwwbwwyywwbk','kbbwwyywwbbk','.kkbbwwbbkk.','...kkkkkk...','............'],
      'ice-paper':['.....kk.....','....kbbk....','...kbwwbk...','..kbwbbwbk..','.kbwbwwbwbk.','kbwbbwwbbwbk','.kbwbwwbwbk.','..kbwbbwbk..','...kbwwbk...','....kbbk....','.....kk.....','............'],
      'shuriken':['.........kk.','.......kkwwk','.....kkwwwwk','...kkwwwwbwk','.kkwwwwbbwwk','kwwwwbbwwwwk','.kkkbwwwwwk.','....kbbwwwk.','....kbbwwk..','....k.kwwk..','.......kk...','............'],
      'butterflies':['.kk......kk.','kwwk....kwwk','kwwwk..kwwwk','kwwwwkkwwwwk','.kwwrwwrwwk.','..kwwkkwwk..','.kwwrwwrwwk.','kwwwwkkwwwwk','kwwwk..kwwwk','.kwwk..kwwk.','..kk....kk..','............'],
      'clone':['....kkkk....','...kwwwwk...','..kwppppwk..','..kwwwwwwk..','...kwwwwk...','..kkwwwwkk..','.kwwrwwrwwk.','.kwwwwwwwwk.','..kwwkkwwk..','..kww..wwk..','...kk..kk...','............'],
      'angel':['kk........kk','kwwk....kwwk','kwwwk..kwwwk','kwwwwkkwwwwk','kwwwwwwwwwwk','.kwwwwwwwwk.','.kwwwkkwwwk.','..kww..wwk..','..kww..wwk..','...kk..kk...','............','............'],
      '600b':['..kkkkkkkk..','.krrrrrrrrk.','kryyyyyyyyrk','kryrkrrkryrk','kryrrkkrryrk','kryrkrrkryrk','kryrrkkrryrk','kryrkrrkryrk','kryyyyyyyyrk','.krrrrrrrrk.','..kkkkkkkk..','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f8fafc',b:'#bae6fd',p:'#a78bfa',r:'#ef4444',y:'#fde047'},outline:true,rows:konanIcons[key]};
  }
  const physicsSource='https://www.youtube.com/watch?v=57WtX0nOgRU';
  const physicsUps=Array.from({length:4},(_,i)=>({t:'物理奧義威力大幅提升',m:{dmg:[1.24,1.54/1.24,1.92/1.54,2.40/1.92][i]}}));
  const newtonDesigns=[
    ['naruto-newton','萬有引力・黃金蘋果樹林','apple',1,4.4,30,'種出黃金蘋果樹（最多 7 棵），敵人靠近落果彈跳，第 3 彈變金蘋果炸裂。'],
    ['naruto-newton-cradle','開普勒・太陽系行星公轉','cradle',2,0,68,'召喚繞身行星護衛吸寶石、切碎敵彈，經過果樹可震落金蘋果。'],
    ['naruto-newton-gravity','萬有引力・天墜隕星','gravity',4,7.0,215,'召喚引力陣吸怪，降下巨型隕星轟出熔岩坑並震落附近蘋果。'],
    ['naruto-newton-tide','萬有引力・月潮雙星刃','tide',5,6.4,155,'拉起雙弧潮汐刃沖飛聚怪，並催熟經過果樹的 3 顆金蘋果連砸。'],
    ['naruto-newton-optics','經典光學・三稜鏡彩虹光網','optics',6,23.2,1180,'召喚 3 面三稜鏡折射彩虹雷射絞殺敵潮，最後合體引爆超新星清屏。'],
    ['naruto-newton-calculus','反重力・天球星盤覺醒','calculus',8,11.8,265,'常駐移速暴擊增傷，週期浮空重摔周圍敵群；Lv.3 解鎖瀕死無敵保命。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of newtonDesigns){
    const design={
      name,mode:'newton-'+key,icon:id,type:key==='optics'?'fire':key==='calculus'||key==='tide'?'electric':'psychic',learnLevel,cd,dmg,
      range:key==='optics'?360:key==='gravity'?330:320,
      radius:key==='optics'?230:key==='gravity'||key==='tide'?165:90,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='apple'?'蘋果樹上限、傷害與連彈次數提升':
        key==='cradle'?'繞身行星 +1、衝擊與震果威力提升':
        key==='gravity'?'隕星顆數、聚怪範圍與熔岩傷害提升':
        key==='tide'?'潮汐波數、寬度與催熟連落強化':
        key==='optics'?'彩虹雷射與合體超新星爆發提升':
        (idx===1?'解鎖瀕死反重力保命；重摔威力提升':'移速、暴擊、增傷與重摔威力提升'),
        m:key==='calculus'?{}:{...u.m}
      })),
      source_url:physicsSource,desc
    };
    kinds[design.mode]=key==='calculus'?'buff':key==='gravity'||key==='optics'||key==='tide'?'aura':'projectile';
    if(key==='apple')profiles.push([30025,'newton',name,'Isaac Newton','01_1669',{...design,count:1}]);
    else extra.push([id,[30025],design]);
    const newtonIcons={
      'apple':['.....kk.....','....kggk....','...krrrrk...','..krwrrrrk..','.krwwrrrrrk.','.krrrrrrrrk.','.krrrrrrrrk.','..krrrrrrk..','...krrrrk...','....kkkk....','............','............'],
      'cradle':['....kkkk....','..kkyyyykk..','.kybbbbbbky.','kybwwbbbbbyk','kybwwbbbbbyk','kybbbbbbbbyk','.kybbbbbbky.','..kkyyyykk..','....kkkk....','............','............','............'],
      'gravity':['...kkkkkk...','.kkrrrrrrkk.','krrkkkkkkrrk','krkppppppkrk','krkpkkkkpkrk','krkpkrrkpkrk','krkpkkkkpkrk','krkppppppkrk','krrkkkkkkrrk','.kkrrrrrrkk.','...kkkkkk...','............'],
      'tide':['...kkkkkk...','.kkbbbbbbkk.','kbbwwwwwwbbk','kbwwbbbbwwbk','kbwbbkkbbwbk','kbbwkkkkwbbk','.kkbbbbbbkk.','..kwwwwwwk..','.kbbbbbbbbk.','..kkkkkkkk..','............','............'],
      'optics':['.....kk.....','....kwwk....','...kwbbwk...','..kwbbbbwk..','.krrrrrwwbk.','kyyyyyywwwk.','kggggggbwwk.','kbbbbbbwwbk.','kppppppwwwk.','..kkkkkkkk..','............','............'],
      'calculus':['..kkkkkkkk..','.kbbbbbbbbk.','kbyyyyyyyybk','kbykbbbkyybk','kbykbbkbyybk','kbykbkbbbybk','kbykbbkbyybk','kbykbbbkyybk','kbyyyyyyyybk','.kbbbbbbbbk.','..kkkkkkkk..','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f8fafc',b:'#38bdf8',p:'#c026d3',r:'#ef4444',y:'#fde047',g:'#22c55e'},outline:true,rows:newtonIcons[key]};
  }
  const einsteinDesigns=[
    ['naruto-einstein','光電效應・量子彈珠檯','photon',1,1.92,30,'射出量子波刃，命中爆出 3–5 道青光電子彈穿周圍敵群。'],
    ['naruto-einstein-relativity','雙生子悖論・光速分身','relativity',2,0,38,'召光速雙生分身瞬移連斬 4 下，飛回本體引爆時空震波並吸寶石。'],
    ['naruto-einstein-general','狹義相對論・羅馬時鐘定格','general',4,14.0,245,'展開黃金大鐘凍結敵人與彈幕，期間增傷 +40% 並在恢復瞬間齊爆。'],
    ['naruto-einstein-laser','受激輻射・量子軌道雷射砲','laser',5,6.2,165,'與所有雙生分身齊射貫穿軌道雷射，穿過蟲洞會分裂成 3 道。'],
    ['naruto-einstein-blackhole','廣義相對論・卡岡圖雅黑洞','blackhole',6,23.5,1040,'展開黑洞吸積盤吞噬拉扯敵潮，最後引爆 E=mc² 超新星清屏。'],
    ['naruto-einstein-unified','愛因斯坦-羅森橋・星際蟲洞','unified',8,12.8,275,'常駐移速暴擊冷卻加速，開蟲洞空投敵人並瞬吸寶石；Lv.3 解鎖時間倒流。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of einsteinDesigns){
    const design={
      name,mode:'einstein-'+key,icon:id,type:key==='photon'||key==='unified'||key==='laser'?'electric':'psychic',learnLevel,cd,dmg,
      range:key==='blackhole'||key==='laser'?420:key==='general'?330:350,
      radius:key==='blackhole'?270:key==='general'?152:92,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='photon'?'光子彈數、電子爆射數與威力提升':
        key==='relativity'?'雙生分身數、連斬與震波威力提升':
        key==='general'?'定格範圍、時間與恢復爆發提升':
        key==='laser'?'雷射寬度、穿透與折射威力提升':
        key==='blackhole'?'黑洞半徑、撕裂與光爆威力提升':
        (idx===1?'解鎖瀕死時間倒流保命；蟲洞強化':'移速、暴擊、冷卻與蟲洞威力提升'),
        m:key==='unified'?{}:{...u.m}
      })),
      source_url:physicsSource,desc
    };
    kinds[design.mode]=key==='unified'?'buff':key==='general'||key==='blackhole'||key==='laser'?'aura':'projectile';
    if(key==='photon')profiles.push([30026,'einstein',name,'Albert Einstein','01_1670',{...design,count:1}]);
    else extra.push([id,[30026],design]);
    const einsteinIcons={
      'photon':['......kk....','.....kyyk...','....kywwyk..','...kywwwwyk.','..kywwyywwyk','.kywwy..ywwk','..kyy....yyk','...k..kk..k.','.....kyyk...','......kk....','............','............'],
      'relativity':['...kk...kk..','..kwwk.kbbk.','.kwwwk.kbbbk','kwwwwkkkbbbk','.kwwwk.kbbk.','..kwwk..kk..','...kk..kwwk.','......kwwwwk','.......kwwk.','........kk..','............','............'],
      'general':['kkkkkkkkkkkk','kp.p.kp.p.kp','k.p.pk.p.pk.','kppkkkkkkppk','k.kpyyyypk.k','k.kpykkypk.k','k.kpyyyypk.k','kppkkkkkkppk','k.p.pk.p.pk.','kp.p.kp.p.kp','kkkkkkkkkkkk','............'],
      'laser':['..........kk','........kbbk','......kbwwbk','....kbwwwwbk','..kbwwyywwbk','kbwwyywwbk..','kwwyywbk....','kyywbk......','kbbk........','kk..........','............','............'],
      'blackhole':['...kkkkkk...','.kkyyyyyykk.','kyppkkkkppyk','kypk....kpyk','kypk....kpyk','kypk....kpyk','kypk....kpyk','kyppkkkkppyk','.kkyyyyyykk.','...kkkkkk...','............','............'],
      'unified':['....kkkk....','..kkbbbbkk..','.kbwwyywwbk.','kbwyyppyywbk','kbwypwwpywbk','kbwypwwpywbk','kbwyyppyywbk','.kbwwyywwbk.','..kkbbbbkk..','....kkkk....','............','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f8fafc',b:'#38bdf8',p:'#c084fc',y:'#fde047'},outline:true,rows:einsteinIcons[key]};
  }
  const chojiSource='https://naruto-official.com/en/character/choji';
  const chojiDesigns=[
    ['naruto-choji','部分倍化・巨臂橫掃','kunai',1,2.65,195,'減傷 12%；吃掉落洋芋片回血增重，伸倍化巨拳橫掃（每 4 拳暴怒）。'],
    ['naruto-choji-tank','肉彈針戰車・本體翻滾','spiky-tank',2,28.0,265,'化身針戰車操控衝撞碾壓，移速 +52%、額外減傷 30%（Lv.4 雙車夾擊）。'],
    ['naruto-choji-palm','部分倍化・超張手','mega-palm',4,14.0,510,'雙肩巨掌向前合拍聚怪破防（Lv.4 解鎖父子雙連拍）。'],
    ['naruto-choji-pills','秋道三色秘藥','three-pills',5,0,220,'熱量滿 100% 吞藥過載爆發；Lv.5 辣椒丸解鎖瀕死免死蝶化。'],
    ['naruto-choji-butterfly','破繭蝶化・蝶彈爆擊','butterfly-bomb',6,40.0,4100,'變身蝶化 6 秒加速連打蝶彈，結尾引爆全屏蝶彈爆擊並吸寶石。'],
    ['naruto-choji-stomp','超倍化・巨人降臨','super-stomp',8,19.0,1850,'膨脹 2.65 倍巨人重砸三層裂谷，高階召丁座協戰連砸。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of chojiDesigns){
    const design={
      name,mode:'choji-'+key,icon:id,type:key==='butterfly-bomb'||key==='three-pills'?'fire':'fighting',learnLevel,cd,dmg,
      range:key==='butterfly-bomb'||key==='spiky-tank'?420:360,
      radius:key==='butterfly-bomb'?340:key==='super-stomp'?245:key==='mega-palm'?175:185,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='kunai'?'巨拳半徑、震地與暴怒威力提升':
        key==='spiky-tank'?'戰車時間與碾壓威力提升；Lv.4 雙車':
        key==='mega-palm'?'合拍半徑與破防提升；Lv.4 雙連拍':
        key==='three-pills'?(idx===3?'紅辣椒丸：全傷 +28%、解鎖瀕死蝶化':idx===1?'黃咖哩丸：解鎖第二秘藥與金光柱':'熱量充能加速、光柱爆環威力提升'):
        key==='butterfly-bomb'?'蝶化窗口強化、清屏範圍與威力提升':
        '巨人重砸半徑、裂谷與丁座協戰強化',
        m:key==='three-pills'?{}:{...u.m}
      })),
      source_url:chojiSource,desc
    };
    kinds[design.mode]=key==='three-pills'?'buff':key==='butterfly-bomb'||key==='mega-palm'||key==='super-stomp'||key==='kunai'?'aura':'projectile';
    if(key==='kunai')profiles.push([30027,'choji',name,'Choji Akimichi','01_1680',{...design,count:2}]);
    else extra.push([id,[30027],design]);
    const chojiIcons={
      'kunai':['...kkkkk....','..koooook...','.koooooook..','.kooyyyook..','..krrrrrk...','..krrrrrk...','...kkkkk....','............','............','............','............','............'],
      'spiky-tank':['.....kk.....','..k..kk..k..','.kkrrrrrrkk.','krrrrrrrrrrk','krrwwrrwwrrk','kkrrrrrrrrkk','krrwwrrwwrrk','krrrrrrrrrrk','.kkrrrrrrkk.','..k..kk..k..','.....kk.....','............'],
      'mega-palm':['.kk......kk.','kook....kook','koook..koook','koook..koook','krrrk..krrrk','krrrk..krrrk','.kk......kk.','....kyyk....','...kywwyk...','....kyyk....','............','............'],
      'three-pills':['....kkkk....','..kkggggkk..','.kggwwwwggk.','kggk....kggk','k..kyyyyk..k','..kyywwyyk..','..kyyyyyyk..','...kkkkkk...','..krrrrrrk..','.krrwwwwrrk.','..kkkkkkkk..','............'],
      'butterfly-bomb':['.kk......kk.','kppk....kppk','kpppk..kpppk','kppwkkkkwppk','kppwwppwwppk','.kppwwwwppk.','..kkppppkk..','.kppk..kppk.','kpppk..kpppk','.kkk....kkk.','............','............'],
      'super-stomp':['...kkkkkk...','..kooooook..','.koooooooook','.koooooooook','..kooooook..','...krrrrk...','....kkkk....','..kyyyyyyk..','.kyykkkkyyk.','kyy......yyk','............','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f8fafc',r:'#dc2626',o:'#fb923c',y:'#fde047',g:'#22c55e',p:'#38bdf8'},outline:true,rows:chojiIcons[key]};
  }
  const hakuSource='https://naruto.fandom.com/wiki/Haku';
  const hakuUps=Array.from({length:4},(_,i)=>({t:'冰遁威力與寒霜碎冰傷害大幅提升',m:{dmg:[1.26,1.58/1.26,1.98/1.58,2.48/1.98][i]}}));
  const hakuDesigns=[
    ['naruto-haku','急所千本・連射','senbon',1,1.15,24,'高速連射 3–7 根千本（吃連彈），疊滿 3 層寒霜引爆碎冰。'],
    ['naruto-haku-suisho','單手結印・千殺水翔','suisho',2,6.4,58,'結印齊射 6–15 根貫穿水針（吃連彈），對寒霜目標增傷 25%。'],
    ['naruto-haku-ice-wall','冰遁・玄冰鏡盾','ice-wall',3,0,85,'召喚 2–5 面環繞冰鏡攔彈並反射冰針，近撞震退敵人。'],
    ['naruto-haku-mist','霧隱之術・無聲寒域','mist',4,13.5,0,'展開冰霧寒域 4.2 秒緩速並疊寒霜，白在霧內移速與暴擊大幅提升。'],
    ['naruto-haku-ice-spikes','冰遁・千本冰棘陣','ice-spikes',5,10.8,135,'敵群腳下升起 3–7 座冰棘柱冰封小怪，1.15 秒後爆裂二次群傷。'],
    ['naruto-haku-mirrors','秘術・魔鏡冰晶','mirrors',6,27.5,950,'展開 8–24 面冰鏡高速穿鏡連斬並撒千本雨，壓軸全鏡碎裂吸寶石。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of hakuDesigns){
    const design={
      name,mode:'haku-'+key,icon:id,type:key==='suisho'?'water':'ice',learnLevel,cd,dmg,
      range:key==='suisho'?440:key==='mirrors'?420:key==='senbon'?410:360,
      radius:key==='mirrors'?255:key==='mist'?210:key==='ice-spikes'?68:52,
      passive:true,autoCast:key!=='ice-wall',
      ups:hakuUps.map(u=>({...u,t:
        key==='senbon'?'千本 +1、攻速與傷害提升':
        key==='suisho'?'水針 +2、冷卻縮短與霜傷提升':
        key==='ice-wall'?'鏡盾面數、充能與反射威力提升':
        key==='mist'?'寒域範圍、緩速與移速暴擊提升':
        key==='ice-spikes'?'冰棘 +1、冰封時間與雙段傷害提升':
        '冰鏡 +2、穿斬輪數與碎鏡爆發提升',
        m:key==='mist'?{}:{...u.m}
      })),
      source_url:hakuSource,desc
    };
    kinds[design.mode]=key==='ice-wall'||key==='mist'?'buff':key==='ice-spikes'||key==='mirrors'?'aura':'projectile';
    if(key==='senbon')profiles.push([30028,'haku',name,'Haku','01_1682',{...design,count:3}]);
    else extra.push([id,[30028],design]);
    const hakuIcons={
      'senbon':['..........kk','........kkwk','......kkwwbk','....kkwwbbk.','..kkwwbbk...','.kwwbbk.....','kwbwk.......','kwwk........','.kk.........','............','............','............'],
      'suisho':['.....kk...kk','....kbk..kbk','...kwwk.kwwk','..kbbbk.kbbk','.kbbwk.kbbwk','kbbwk.kbbwk.','kkwk..kkwk..','.kk....kk...','............','............','............','............'],
      'ice-wall':['....kkkk....','..kkbbbbkk..','.kbwwwwwwbk.','kbwbkkkkbwbk','kbwbbwwbbwbk','kbwbbwwbbwbk','kbwbkkkkbwbk','.kbwwwwwwbk.','..kkbbbbkk..','....kkkk....','............','............'],
      'mist':['.....k......','..k.kwk.k...','...kbwbk....','.k.kwwbk.k..','kbbwwwwwwbbk','...kbwwbk...','..kbwwwwbk..','...kbwwbk...','..k.kbbk.k..','.....kk.....','............','............'],
      'ice-spikes':['.....kk.....','....kwwk....','..k.kbbk.k..','.kwkkbwkkwk.','.kbwkwwkbwk.','kbbbkwwkbbbk','kbbbkbwkbbbk','kwwwwwwwwwwk','.kkkkkkkkkk.','............','............','............'],
      'mirrors':['..kkkkkkkk..','.kbbwwwwbbk.','kbwwbbbbwwbk','kbwbbwwbbwbk','kbwbwwwwbwbk','kbwbwwwwbwbk','kbwbbwwbbwbk','kbwwbbbbwwbk','.kbbwwwwbbk.','..kkkkkkkk..','............','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f0f9ff',b:'#38bdf8'},outline:true,rows:hakuIcons[key]};
  }
  const zabuzaSource='https://naruto.fandom.com/wiki/Zabuza_Momochi';
  const zabuzaUps=Array.from({length:4},(_,i)=>({t:'巨劍威力與水遁規模提升',m:{dmg:[1.22,1.48/1.22,1.80/1.48,2.18/1.80][i]}}));
  const zabuzaDesigns=[
    ['naruto-zabuza','斬首大刀・斷頭格擋','cleave',1,4.40,105,'大範圍橫斬並劈碎子彈，命中流血且集血鐵強化刀長與攻速。'],
    ['naruto-zabuza-mist','霧隱・無聲殺人術','mist',2,26,135,'定時召喚飄霧讓小怪迷失方向，霧內走位加速並派殘像背刺。'],
    ['naruto-zabuza-prison','水分身・水牢破斬','prison',3,9.6,160,'水分身放水牢困住敵人，用大刀劈破引爆範圍重傷並補大量血鐵。'],
    ['naruto-zabuza-dragon','水遁・水龍彈之術','dragon',4,8.6,145,'召喚水龍貫穿擊退敵群，落地引爆水柱。'],
    ['naruto-zabuza-waterfall','水遁・大瀑布之術','waterfall',5,10.2,120,'巨浪橫推聚怪，撞牆或撞水牢追加額外傷害。'],
    ['naruto-zabuza-demon','霧隱鬼人・修羅一文字','demon',6,14.5,235,'血鐵滿 100 自動變身鬼人大幅強化斬擊，結束時斬出全線處決。'],
    ['naruto-zabuza-triple','斬首大刀・三連斬','triple',3,0,130,'每 10／8／6／4／2 次斬擊自動觸發三連斬，第 3 刀為 360° 範圍重斬。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of zabuzaDesigns){
    const design={
      name,mode:'zabuza-'+key,icon:id,type:key==='mist'||key==='prison'||key==='dragon'||key==='waterfall'?'water':'dark',learnLevel,cd,dmg,
      range:key==='demon'?380:key==='waterfall'?380:key==='dragon'?380:key==='mist'?240:key==='prison'?340:160,
      radius:key==='mist'?220:key==='waterfall'?220:key==='dragon'?105:key==='prison'?90:key==='cleave'?134:key==='triple'?160:60,
      passive:true,autoCast:key!=='demon'&&key!=='triple',
      ups:zabuzaUps.map((u,ui)=>({...u,t:
        key==='cleave'?'斬擊範圍與傷害提升，冷卻縮短。':
        key==='mist'?'霧區更大更久，背刺傷害提升。':
        key==='prison'?'水牢範圍與破牢爆炸傷害提升。':
        key==='dragon'?'水龍與水柱傷害、擊退提升。':
        key==='waterfall'?'浪牆更寬更遠，傷害提升。':
        key==='triple'?['改為每 8 下觸發，連斬傷害提升。','改為每 6 下觸發，連斬傷害提升。','改為每 4 下觸發，連斬傷害提升。','改為每 2 下觸發，三段終結傷害大幅提升。'][ui]:
        '鬼人變身更久，處決傷害與範圍提升。',
        m:{...u.m}
      })),
      source_url:zabuzaSource,desc
    };
    kinds[design.mode]=key==='mist'?'buff':key==='prison'||key==='demon'?'aura':'melee';
    if(key==='cleave')profiles.push([30029,'zabuza',name,'Zabuza Momochi','01_1682',{...design,count:1}]);
    else extra.push([id,[30029],design]);
    const zabuzaIcons={
      'cleave':['.........kkk','.......kkssw','.....kkssswk','...kkssksswk','..ksswkksswk','.kssww.kkswk','..kkkk..kkwk','...kk....kk.','..kk........','.kk.........','kk..........','............'],
      'mist':['.....k......','..k.kwk.k...','...kwswk....','.k.kwwsk.k..','ksswwwwwwssk','...kswwsk...','..kswwwwsk..','...kswwsk...','..k.kssk.k..','.....kk.....','............','............'],
      'prison':['...kkkkkk...','..kbbwwbbk..','.kbwwbbwwbk.','kbwbbwwbbwbk','kbwbwwwwbwbk','kbwbbwwbbwbk','kbwwbbbbwwbk','.kbbwwwwbbk.','..kbbbbbbk..','...kkkkkk...','............','............'],
      'dragon':['...kk..kk...','..kbbkkwwk..','.kbwwbbbwbk.','kbbwbbwbbwwk','kbwbwwbbkbbk','.kbbbwbbk...','..kkbwwbk...','.kbbwbwk....','kbbwwbk.....','.kbbbk......','..kkk.......','............'],
      'waterfall':['..kkkkkkk...','.kwwwwwwbk..','kwwbbbbwwbk.','kbbwbbwwbbk.','kbbwbbbwbbk.','kbbwwbbwbbk.','kbbwbbbwbbk.','kwwwbbbwwwk.','kbbwwwwwbbk.','.kkkkkkkkk..','............','............'],
      'demon':['.kk......kk.','krrk....krrk','kprrk..krrpk','kppkkkkkkppk','kppwrrrrwppk','kppkrrrrkppk','.kppwwwwppk.','..kppkkppk..','.kppk..kppk.','..kk....kk..','............','............'],
      'triple':['.......kkk..','.....kkwwsk.','...kkwwsskk.','.kkrrkk..k..','krrwwrrkk...','.kkrrkwwrk..','...kkkkwwsk.','..krrk..ksk.','.krrwk.kwwk.','..krrkkkwwk.','...kkkkkkk..','............']
    };
    G.Icons.UI[id]={pal:{k:'#0f172a',w:'#f8fafc',s:'#94a3b8',b:'#0ea5e9',r:'#ef4444',p:'#4c1d95'},outline:true,rows:zabuzaIcons[key]};
  }
  const definitions = new Map(), byDex = new Map(), references = new Map();
  const extraPools = new Map();

  function supportUps(design) {
    const power = design.healFraction != null ? {healFraction:design.healFraction*1.2}
      : design.shieldAmount != null ? {shieldAmount:design.shieldAmount*1.2}
      : design.nextDamageMul != null ? {nextDamageMul:1.35}
      : design.damageMul != null ? {damageMul:1.3}
      : design.atkMul != null ? {atkMul:1.4} : {width:1.2};
    return [
      {t:'冷卻 -10%',m:{cd:.9}},
      {t:design.fieldDuration ? '持續時間增加' : '回復量增加',m:design.fieldDuration ? {fieldDuration:design.fieldDuration*1.2} : {healFraction:design.healFraction*1.15}},
      {t:design.healFraction != null ? '回復量提高' : design.shieldAmount != null ? '護盾量提高' : design.mode==='earth-wall' ? '牆體寬度提高' : '強化效果提高',m:power},
      {t:'冷卻再減少 10%',m:{cd:.9}}
    ];
  }

  function register(id, design) {
    const definition = {
      speed: 340, life: 1.5, size: 7, count: 1, arc: 1.6, spread: 0, pierce: 0,
      radius: 140, range: 480, width: 24, homing: 0, knock: 0, burn: 0, poison: 0, slow: 0,
      ...design, id, kind: kinds[design.mode], digimonSkill: true, narutoSkill: true,
      digiMode: design.mode, digiVis: design.vis || {}, maxLvl: design.mode==='shadow-clones'?clones.counts.length:design.mode==='gates-passive'?3:5,
      ups: design.ups || (design.dmg === 0 ? supportUps(design) : [
        { t: '傷害 +20%', m: { dmg: 1.2 } },
        { t: '冷卻 -10%', m: { cd: .9 } },
        { t: '攻擊範圍與持續時間 +12%', m: {
          radius: 1.12, width: 1.12, life: 1.12,
          // The base upgrade system assigns unknown fields instead of multiplying them.
          ...(design.range != null ? { range: design.range * 1.12 } : {}),
          ...(design.cloneDashRange != null ? {cloneDashRange:design.cloneDashRange*1.12} : {}),
          ...(design.blastRadius != null ? { blastRadius: design.blastRadius * 1.12 } : {}),
          ...(design.fieldDuration != null ? {fieldDuration:design.fieldDuration*1.12} : {})
        } },
        { t: '傷害 +25%', m: { dmg: 1.25 } }
      ])
    };
    delete definition.mode;
    delete definition.vis;
    const existing = G.Moves.BY_ID[id];
    if (existing) {
      for (const key of Object.keys(existing)) delete existing[key];
      Object.assign(existing, definition);
    } else {
      G.Moves.BY_ID[id] = definition;
      G.Moves.ALL.push(definition);
    }
    definitions.set(id, G.Moves.BY_ID[id]);
    return G.Moves.BY_ID[id];
  }

  for (const [dex, slug, name, english, article, design] of profiles) {
    const record = G.Naruto.records.get(dex);
    if (!record) continue;
    const definition = register(record.start || `naruto-${slug}`, { ...design, name });
    record.attack = name;
    const label = document.querySelector(`[data-naruto-attack="${dex}"]`);
    if (label) label.textContent = name;
    byDex.set(dex, definition);
    references.set(dex, { name: english, source_url: dex===30011?temariSource:dex===30009?tentenSource:`https://naruto-official.com/en/news/${article}` });
  }
  shared.forEach(([id, design]) => register(id, design));
  for (const [id, owners, design] of extra) {
    register(id, design);
    for (const dex of owners) {
      if (!extraPools.has(dex)) extraPools.set(dex, []);
      extraPools.get(dex).push(id);
    }
  }

  const poolFor = G.Moves.poolFor;
  G.Moves.poolFor = mon => {
    if (!mon.naruto) return poolFor(mon);
    const signature = byDex.get(mon.dex);
    return signature ? [signature.id, ...(extraPools.get(mon.dex) || [])] : [];
  };
  G.NarutoSkillCatalog = { definitions, byDex, references, extraPools };

  const nameSharingan = move => {
    if(move.id==='naruto-sharingan')move.name='寫輪眼・'+G.NarutoSharingan.config.stageNames[Math.max(0,Math.min(4,move.lvl-1))];
    if(move.id==='naruto-gates')move.name='八門遁甲・'+G.NarutoGates.config.stageNames[Math.max(0,Math.min(2,move.lvl-1))];
    return move;
  };
  const instance=G.Moves.instance,levelUp=G.Moves.levelUp;
  G.Moves.instance=(id,...args)=>nameSharingan(instance(id==='naruto-sand-guard'?'naruto-sand-shield':id,...args));
  G.Moves.levelUp=move=>{const changed=levelUp(move);if(changed)nameSharingan(move);return changed;};

  const guide = document.createElement('section');
  guide.id = 'scr-naruto-skills';
  guide.className = 'scr dim hidden';
  guide.translate = true;
  guide.innerHTML = '<div class="box"><div class="naruto-skill-heading"><h2>忍術圖鑑與來源</h2><button class="btn small ghost" id="naruto-skills-close">返回</button></div><p class="sub">各角色技能參考原作並改編為自動生存玩法，升級時只會抽到當前角色的專屬招式。</p><div class="naruto-skill-entries"></div></div>';
  function activationLabel(move) {
    if (['naruto-shikamaru','naruto-gaara','naruto-tenten','naruto-pain','naruto-temari','naruto-lee-pursuit','naruto-kimimaro'].includes(move.id)) return '常駐普攻';
    if (move.id==='naruto-gates') return '自動開門 · 週期30秒';
    if (move.autoCast) return '自動施放';
    if (move.passive) return '常駐被動';
    if (['naruto-kusanagi', 'naruto-sand-prison'].includes(move.id)) return '主動 · 需保持選中';
    if (['naruto-shadow-clones', 'naruto-nine-tails-cloak', 'naruto-toad-summon'].includes(move.id)) return '主動 · 選中施放 · 切招後保留至到期';
    return '主動 · 選中後自動施放';
  }
  for (const [dex, definition] of byDex) {
    if(!G.Naruto.availableDexes.includes(dex))continue;
    const record = G.Naruto.records.get(dex), reference = references.get(dex);
    const item = document.createElement('article');
    item.className = 'naruto-skill-entry';
    const title = document.createElement('h3');
    title.append(record.chinese || record.name, ' · ', definition.name);
    const description = document.createElement('p');
    description.textContent = definition.desc;
    const stats = document.createElement('small');
    stats.textContent = dex===30017?`${activationLabel(definition)} · 共用捕群／收網循環 · 可升至 Lv.5`:`${activationLabel(definition)} · 冷卻 ${definition.cd} 秒 · 可升至 Lv.5`;
    const source = document.createElement('a');
    source.href = reference.source_url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = dex===30009?'官方動畫參考 · 忍具機制為本作改編':`官方參考 · ${reference.name}`;
    item.append(title, description, stats, source);
    if(dex===30001){
      const story=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='通靈典故：鳴人與蛤蟆文太';story.append(summary);
      for(const text of ['自來也指導鳴人修練通靈術；初次召喚出文太後，鳴人還得證明自己值得他認可。木葉崩潰之戰中，兩人再度並肩對抗我愛羅與守鶴。',
        '文太是會自行戰鬥的通靈夥伴。他的水遁曾與守鶴的風遁正面交鋒，鳴人也曾與他使用組合變化。這次技能以文太的躍落與口吐水彈呈現支援作戰；遊戲數值為本作改編。']){
        const p=document.createElement('p');p.textContent=text;story.append(p);
      }
      for(const [label,url] of [['第57集：初次召喚文太','https://naruto-official.com/en/anime/naruto1/list/01_281'],
        ['第79集：與文太的組合變化（日文）','https://naruto-official.com/anime/naruto1/list/01_303'],
        ['官方回顧：文太與守鶴之戰','https://naruto-official.com/en/news/01_1287']]){
        const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';story.append(a,document.createElement('br'));
      }
      item.append(story);
    }
    for (const id of extraPools.get(dex) || []) {
      const move = definitions.get(id);
      const heading = document.createElement('h4');
      heading.textContent = `可學忍術 · ${move.name}`;
      const detail = document.createElement('p');
      detail.textContent = move.desc;
      const extraStats = document.createElement('small');
      extraStats.textContent = dex===30017&&move.digiMode!=='shikamaru-black-hole'?`Lv.${move.learnLevel||1} 可學 · ${activationLabel(move)} · ${move.digiMode==='shikamaru-orbs'?'常駐環繞／升階與數量卡加球':move.digiMode==='shikamaru-decoy'?'固定留影／誘導追擊與瞄準 · 冷卻8秒':move.digiMode==='shikamaru-mass'?'無上限拘束／沿線六段導電／單彈收尾 · 冷卻32秒':move.digiMode==='shikamaru-tactics'?'強化共用影網':'捕群／苦無連投'} · 可升至 Lv.${move.maxLvl||5}`:`Lv.${move.learnLevel||1} 可學 · ${activationLabel(move)} · 冷卻 ${move.cd} 秒 · 可升至 Lv.${move.maxLvl||5}`;
      const link = document.createElement('a');
      link.href = move.owner_sources?.[dex] || move.source_url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = move.digiMode==='shikamaru-orbs' ? '官方角色參考 · 影子黑球為本作改編' : move.digiMode==='shikamaru-black-hole' ? '官方角色參考 · 影蝕黑洞為本作改編' : move.digiMode==='shikamaru-decoy' ? '官方角色參考 · 留影誘敵為本作改編' : dex===30009 ? '官方動畫參考 · 招式與數值依本作改編' : move.id==='naruto-sand-shield' ? '官方砂術參考 · 護盾與護衛機制為本作改編' : `官方招式來源 · ${move.name}`;
      item.append(heading, detail, extraStats, link);
    }
    guide.querySelector('.naruto-skill-entries').append(item);
  }
  document.body.append(guide);
  const button = document.createElement('button');
  button.id = 'naruto-skill-guide';
  button.className = 'btn small';
  button.textContent = '忍術圖鑑與來源';
  button.onclick = () => guide.classList.remove('hidden');
  const heading = document.querySelector('#scr-naruto .naruto-actions');
  if (heading) heading.append(button);
  guide.querySelector('#naruto-skills-close').onclick = () => guide.classList.add('hidden');
  const style = document.createElement('style');
  style.textContent = `
    #scr-naruto-skills{z-index:175;background:#08152bed}
    #scr-naruto-skills>.box{width:min(850px,100%);max-height:92vh;overflow:auto}
    .naruto-skill-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
    .naruto-skill-heading h2{color:#ffcf7c;margin:0}
    .naruto-skill-entry{padding:14px 0;border-bottom:1px solid #ffffff33}
    .naruto-skill-entry h3{color:#ffd58b;font-size:15px;margin:0}
    .naruto-skill-entry p{margin:7px 0;line-height:1.6}
    .naruto-skill-entry small{display:block;color:#bed0ee}
    .naruto-skill-entry a{display:inline-block;margin-top:7px;font-size:12px;color:#ffbf78}
    @media(max-width:480px){.naruto-skill-heading h2{font-size:19px}.naruto-skill-entry{padding:12px 0}}
  `;
  document.head.append(style);
  // Permanent rule: passive/auto-cast skills for newer Naruto heroes (Konan 30024, Neji 30023, Deidara 30022, Naruto 30001, etc.)
  // NEVER occupy selectable active slots and NEVER require manual switching.
  if (G.Player?.prototype?.addMove) {
    const origAddMove = G.Player.prototype.addMove;
    G.Player.prototype.addMove = function (id, ...args) {
      const def = G.Moves.BY_ID[id];
      if (def?.passive && (this.mon?.dex === 30029 || this.mon?.dex === 30028 || this.mon?.dex === 30027 || this.mon?.dex === 30026 || this.mon?.dex === 30025 || this.mon?.dex === 30024 || this.mon?.dex === 30023 || this.mon?.dex === 30022 || this.mon?.dex === 30002 || this.mon?.dex === 30001)) {
        if (this.hasMove(id)) return false;
        this.moves.push(G.Moves.instance(id, 1));
        this.arrange();
        return true;
      }
      return origAddMove.call(this, id, ...args);
    };
  }
})();
