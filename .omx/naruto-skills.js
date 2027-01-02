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
      desc:'【Lv.1 起手常駐分身軍團】學會即自動召喚影分身（不占主動槽），基礎上限 3／4／5／6／7 隻（每升 1 級 +1 隻，數量卡每選 1 次直接 +1 隻，最多 16 隻）。影分身自動包抄敵群打出小範圍連拳並順手磁吸經驗寶石，同步模仿手裏劍苦無、共享九尾三階段外衣！',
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
      desc:`常駐自動施放（不占主動槽）。基礎連續突進 ${G.NarutoChidori.config.counts.join('／')} 次，數量卡每張使追擊次數 ×1.25，累乘後取整；不能連續攻擊同一目標。第二擊起每擊傷害再 ×1.05，速度逐擊加快、最高 ×3；施放時固定鏡頭，僅追擊畫面附近目標，結束返回原位。突進可穿牆；突進、連擊間轉向與返回期間無敵，返回後無敵 0.3 秒，起手結印仍可受傷；再次施放間隔至少 ${G.NarutoChidori.config.minCooldown} 秒。`,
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
      desc:'常駐自動普攻，不占主動槽、不需選招。連發追蹤砂流，沿用護衛的碎砂與尾流演出，平滑轉彎追擊目標。整輪基礎傷害＝當階傷害（28／34／34／42／52）＋角色等級，每級 +1，平均分配至當階原有彈數。首次碰到敵人或牆即消散，不爆炸、不貫穿，追蹤不增加飛行射程。數量卡增加彈數，單彈傷害不變；基礎冷卻 1.2 秒，冷卻卡有效。'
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
    desc:'常駐自動普攻，不占主動槽、不需選招。小卷軸解封後短連投苦無，基礎 3／3／4／4／5 枚，單枚傷害 8／9.6／9.6／11.52／14.4。射程 300，冷卻 1.1 秒。苦無實際飛行並被牆遮擋，優先分配不同敵人；數量卡使枚數 ×1.25，累乘取整，單枚傷害不變。可穿過自己的落地爆符，提前引爆並使該次爆炸傷害 +25%。'
  }]);
  const painSource='https://naruto-official.com/en/news/01_1321';
  const painUps=(counts=null)=>[1.2,1.4/1.2,1.7/1.4,2/1.7].map((ratio,i)=>({
    t:`傷害倍率 → ${[1.2,1.4,1.7,2][i]}${counts?`・基礎數量 ${counts[i+1]}`:''}`,
    m:{dmg:ratio,...(counts&&counts[i+1]!==counts[i]?{count:counts[i+1]-counts[i]}:{})}
  }));
  profiles.push([30010,'pain','黑棒連射','Six Paths of Pain','01_1321',{
    mode:'pain-basic',passive:true,icon:'painRod',type:'psychic',cd:1.2,dmg:10,
    count:5,range:280,speed:440,size:4,ups:painUps([5,5,6,7,8]),
    desc:'常駐普攻，不占主動槽。黑棒從天而降，空中預判移動並修正落點，觸地前短暫鎖定，落地時單體命中；快速轉向或瞬移仍可躲開，牆會阻擋。忍具連彈在命中後接續彈向附近敵人。基礎 5／5／6／7／8 根，每根傷害倍率 1／1.2／1.4／1.7／2。數量卡 ×1.25 累乘取整，最多 40 根。天道每升 1 級最大生命 +12、補回新增血量，額外減傷 +1 個百分點（成長最多 +20%），不占選擇卡。五具支援道生命皆為天道的 2 倍；有吸血時，攻擊的支援道與天道各自回復完整比例，互不分攤。低血撤回，安全脫戰後恢復至半血。出生／復歸整備 1.5 秒；倒下 16 秒後尋找安全位置復歸。天道倒下時，已現身且存活的地獄道可用閻王救回；兩道都倒下則結束。'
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
    desc:'常駐風浪，不占主動槽。起手可移動，整輪風浪從揮扇釋放時的位置出發，釋出後不跟身拖動。角度隨階級擴大45／75／105／135／180度，最高階掃過前方半圈。每輪floor(3×1.25^數量卡)道風浪造成鐮鼬切割，短暫吹起小怪、阻止前進；同輪連切不重置吹起時間，特殊敵人免疫。每次傷害8／9.6／11.52／14.4／18，冷卻1.6秒，射程240／250／270／290／310；牆會阻擋。精通使每波連切1＋精通等級＋數量卡次，每次重新檢查接觸。'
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
    desc:'常駐近身普攻，不占主動槽。骨刃四連斬逐漸加速，每擊為整輪基傷的四分之一；數量卡增加連擊，最多八擊。射程110／120／130／140／150，冷卻0.9秒。其他主動施術時暫停補攻。',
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
      desc:'【Lv.2 經典實體刀刃分裂】投出巨大鋼鐵風魔手裏劍，飛至中途「砰！」冒出白煙空中分身裂變成 5／7／9／11／13 枚實體貫穿手裏劍扇形掃射整片敵潮（數量卡每選 1 次直接 +1 枚，最多 20 枚），場上影分身同步補投實體苦無！',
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
      desc:'【Lv.3 實體螺旋丸衝鋒進化】凝聚高速旋轉的實體螺旋丸衝進敵群一路捲怪撞擊引爆！每升 1 級肉眼進化：Lv.1 螺旋丸 → Lv.2 雙連丸 → Lv.3 大玉 → Lv.4 超大玉 3 連彈 → Lv.5 行星螺旋丸（主丸旁環繞 3 顆衛星小丸）；九喇嘛金色形態下全面進化金色大玉。',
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
      desc:'【Lv.4 本尊專屬控場＋易傷】僅本尊變身為同畫風鳴子（影分身維持忍者姿態），自由走位同時飄出愛心讓周圍敵人大幅減速並附加 30%～56% 易傷，變身結束觸發雙柱「鼻血大噴發」重擊轟飛！',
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
        {t:'【一階・紅蓮一尾強化】常駐全技能 +42%、移速 +15%', m:{dmg:265/210}},
        {t:'【二階進化・金色九喇嘛模式】換裝純金九喇嘛長袍、全技能 +56%、解鎖每局限 1 次瀕死免死暴走', m:{dmg:340/265}},
        {t:'【二階・金色強化】常駐全技能 +72%、移速 +23%、減傷 15%', m:{dmg:430/340}},
        {t:'【三階終極進化・六道仙人模式】換裝金羽織黑神裝＋懸浮＋自動發射實體黑金求道玉、全技能 +92%', m:{dmg:540/430}}
      ],
      desc:'【Lv.5 永久常駐三階段換裝進化】學會即永久變身（不再退回！），隨等級換上專屬新形態：Lv.1～2「一階・紅蓮一尾外衣」→ Lv.3～4「二階・金色九喇嘛模式」（純金發光長袍＋瀕死免死暴走）→ Lv.5「三階・六道仙人模式」（金羽織黑內襯＋六道懸浮＋自動發射實體黑金求道玉貫穿敵群！）。所有影分身同步換裝。',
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
      desc:'【Lv.6 電影級壓軸清屏】擲出超巨型實體風遁／尾獸玉螺旋手裏劍（九喇嘛以上自動進化黑紅金尾獸玉），風壓漩渦聚怪後落地轟出直衝天際的漫畫級查克拉爆發光柱，瞬間清屏並吸走全場經驗寶石！',
      source_url:'https://naruto-official.com/en/news/01_1423'
    }],
    ['naruto-fireball', [30002, 30008], {
      icon:'greatFireball', name: '火遁・豪火球之術', mode: 'shot', passive: true, autoCast: true, type: 'fire', cd: 2.3, dmg: 49, learnLevel:3,
      speed: 300, life: 1.4, size: 52, range: 420, burn: .12,
      fireballAOE:true, fireballTick:.2,
      fireballGrowth: {startRatio:.2,endRatio:1.4,distance:300},
      vis: { proj: 'naruto-great-fireball', projScale: 1.6, trail: 'ember', pal: 'naruto-fireball' },
      desc:'常駐自動施放（不占主動槽），施放時可自由移動不卡頓。吐出逐漸變大的穿透火球，持續造成範圍傷害；同一敵人每 0.2 秒最多命中一次。遇牆停留燃燒，發射後 1.4 秒消散。',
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
      desc:'常駐被動，不占主動槽。可見敵人靠近 80 距離時自動開卷，0.12 秒後掃開周圍普通敵人並攔截普通敵彈，再獲得 1.5 秒疾退加速。五階半徑 100／110／120／130／140，擊退 70／80／90／100／110，加速 +15／20／25／30／35%。護身陣基礎冷卻 8 秒，冷卻縮減有效、最低 3 秒。另外常駐一枚護身符，移動接觸後擋下一發來襲飛行彈，包含 Boss 飛行彈，獨立固定冷卻 3 秒。護符五階索敵 180／200／220／240／260，移速為角色有效移速加 240；不擋光束、地面、環繞或明確不可攔截攻擊，不穿牆。兩者均不造成傷害，護身陣不擊退首領與精英；數量卡不增加護符。招名與機制為本作改編。',source_url:tentenSource
    }],
    ['naruto-sharingan', [30002], {
      name:'寫輪眼・進化', mode:'sharingan-evolution', passive:true, type:'psychic', cd:0, dmg:0, learnLevel:5,
      range:320,
      vis:{pal:'naruto-red'},
      desc:'常駐被動，學會即生效、不占主動槽。五階效果累加：閃避 +5%、拾取範圍 +20%；閃避反擊手裏劍、反擊傷害 +35%；遠程彈道 +1；牽引後留下本局永久黑炎，每秒傷害最大生命 2%（首領 0.5%）；減傷 30% 並自動範圍斬擊。數量加成增加反擊彈數。',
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
      desc:'常駐普攻，不占主動槽。自動對附近敵人快速連打，末擊擊退；五階每擊傷害18／22／22／28／34，連打3／3／4／4／5次，基礎冷卻1.4／1.3／1.2／1.1／1秒，最低0.5秒。數量卡使連打數×1.25，累乘取整、最多12擊。停住時可短距離追身，追身期間短暫護身；移動輸入不強制追身。蓮華或木葉旋風施放時讓出動作。招名與機制為本作體術改編。',
      source_url:'https://naruto-official.com/en/news/01_1652'
    }],
    ['naruto-lee-drunken', [30006], {
      icon:'leeDrunken',name:'醉拳',mode:'lee-drunken',passive:true,type:'fighting',learnLevel:4,
      cd:0,dmg:40,dodgeChance:.10,radius:120,knock:35,vis:{pal:'grass',melee:'impact'},
      ups:[{t:'閃避率15%・反擊傷害48',m:{dodgeChance:.15,dmg:1.2}},
        {t:'閃避率20%・反擊傷害60',m:{dodgeChance:.20,dmg:1.25}},
        {t:'閃避率25%・反擊傷害72',m:{dodgeChance:.25,dmg:1.2}},
        {t:'閃避率30%・反擊傷害90',m:{dodgeChance:.30,dmg:1.25}}],
      desc:'常駐被動，不占主動槽。受到敵人接觸或飛行攻擊時，有10／15／20／25／30%機率閃避並短暫護身，成功後立即反擊120範圍內最近可達敵人一次，五階基傷40／48／60／72／90。無近身目標仍可閃避；不閃避地形或純粹傷害，不穿牆、不打斷八門與蓮華演出。機率與數值為本作改編。',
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
      vis:{pal:'grass'}, desc:'基礎冷卻 13 秒，冷卻縮減卡有效。繃帶同時拉近 3 名一般地面敵人，數量卡使綁定數 ×1.25，取整後最多 12 名。主目標踢起後從背後抱緊，倒栽旋轉墜地並放手重摔；其餘只吃落地震擊。主目標致命傷延至落地結算。冷卻自動近身普攻，連段中不插普攻。優先追擊首領；首領與精英免拉免浮空，改為地面貼身連打，完全未碰到時最多0.5秒可重試。',
      source_url:'https://naruto-official.com/en/news/01_1652'
    }],
    ['naruto-gates', [30006], {
      icon:'eightGates', name:'八門遁甲・杜門', mode:'gates-passive', passive:true, type:'fighting', learnLevel:4, cd:25, dmg:0,
      vis:{pal:'grass'},
      desc:'角色 Lv.4／8／16 各提供一次八門選項，略過不補發。學會後每30秒自動開門，不占主動槽；演出5秒後冷卻25秒，八門效果只在開門15秒內生效（演出5秒＋後續10秒）。演出期間只補回實際受傷扣血，不吃回血量加成；演出5秒結束後，對半徑140內敵人造成其最大生命30%傷害一次，首領、傳說與審判者改為10%；不受攻擊、暴擊、屬性或生命剝奪卡加成。開門期間生命上限＋LV×N；每秒回血N%；回血量＋(10N＋LV)%；移速、攻速各＋10N%；攻擊＋30／40／50%。關門恢復生命上限與各項加成，保留當下血量；高於上限時回血不再增加，也不扣回。升級立即重新開門。杜門／景門／死門三階，N＝1／3／5，LV＝角色等級。',
      ups:[
        {t:'景門：生命上限＋LV×3；回血3%/秒；攻擊＋40%；回血量＋(30＋LV)%；移速／攻速＋30%',m:{}},
        {t:'死門：生命上限＋LV×5；回血5%/秒；攻擊＋50%；回血量＋(50＋LV)%；移速／攻速＋50%',m:{}}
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
      vis:{pal:'grass'}, desc:'基礎冷卻 14 秒，冷卻卡有效，全程最多 3.3 秒。繃帶同時拉近 10 名一般地面敵人，整群挑空、連踢並重摔；數量卡使綁定數 ×1.25，最多 40 名。每名綁定敵人承受完整連段，其他範圍內敵人只吃落地震擊。基礎空中連擊 5／7／9／11／13 次；數量卡每張使連擊數 ×1.25，累乘取整。第 n 擊傷害 ×1.10^n，越踢越快、空中無敵。致命傷延至落地才擊倒；冷卻自動普攻。優先追擊首領；首領與精英免拉免浮空，改為地面貼身連打，完全未碰到時最多0.5秒可重試。',
      source_url:'https://naruto-official.com/en/anime/naruto1/list/01_273'
    }],
    ['naruto-sand-coffin', [30007], {
      icon:'sandCoffin', name:'砂縛柩・砂瀑送葬', mode:'gaara-coffin', type:'ground', learnLevel:3, cd:5, dmg:110,
      range:280, count:1, fieldDuration:1.1, slow:.95, bossSlow:.3,
      ups:[{t:'傷害 +20%',m:{dmg:1.2}},{t:'索敵距離提高至 310',m:{range:310}},
        {t:'傷害 +25%',m:{dmg:1.25}},{t:'傷害 +25%・索敵距離 340',m:{dmg:1.25,range:340}}],
      vis:{pal:'naruto-sand'}, desc:'優先鎖定可見精英或首領，基礎束縛數量＝1＋角色等級，最多 10 名；數量卡每張使目標數 ×1.25，累乘取整後最多 30 名。束縛 1.1 秒後每名壓縮一次，單體基礎傷害＝當階傷害（110／132／132／165／206.25）＋角色等級，每級 +1，不造成起手傷害；首領僅減速 30%。基礎冷卻 5 秒，冷卻期間自動砂彈普攻。',
      source_url:'https://naruto-official.com/en/news/01_1555'
    }],
    ['naruto-sand-shield', [30007], {
      icon:'sandShield', name:'砂之盾', mode:'gaara-shield', passive:true, type:'ground', learnLevel:1, cd:12, dmg:0,
      shieldAmount:45, range:400, guardCount:2, guardSpeedBonus:200,
      ups:[{t:'基礎盾量 120・基礎護衛數 2 團・砂鎧減傷 35%・反擊 85',m:{shieldAmount:60,guardCount:2}},
        {t:'基礎盾量 150・基礎護衛數 3 團・反擊半徑 125',m:{shieldAmount:75,guardCount:3}},
        {t:'基礎盾量 180・基礎護衛數 3 團・砂鎧減傷 40%・反擊 105',m:{shieldAmount:90,guardCount:3}},
        {t:'基礎盾量 220・基礎護衛數 4 團・砂鎧減傷 45%・反擊 130・半徑 140',m:{shieldAmount:110,guardCount:4}}],
      vis:{pal:'naruto-sand'},
      desc:'常駐被動，不占主動槽。護盾總量×2（含等級與加血轉盾），每 12 秒補滿；游砂護衛分工攔彈，其餘持續攻敵，數量卡可增加，最多 100 團；五階接觸基礎傷害 10／12.5／15／17.5／20。護衛命中首領、傳說與審判者時不觸發生命剝奪。附近有敵人時每 10 秒獲得 3 秒砂鎧，減傷 30%～45%；扣血 3 次或到期時崩砂反擊。切招不中斷，冷卻卡有效。',
      descEn:'Always active; uses no active slot. Shield refills every 12s; all shield capacity is doubled, including level and maximum-HP growth bonuses. Assigned sand guardians intercept bullets while the others keep attacking; quantity bonuses add guardians, up to 100. Tier base contact damage is 10/12.5/15/17.5/20. Guardian hits cannot trigger percent-health damage against bosses, legends or judges. With enemies nearby, gain 3s of armor every 10s for 30%-45% damage reduction; counter after three HP-damaging hits or expiry. Persists when switching skills. Cooldown bonuses apply.',
      source_url:'https://naruto-official.com/en/news/01_1555'
    }],
    ['naruto-sand-tsunami', [30007], {
      icon:'sandTsunami', name:'流砂瀑流・砂瀑大葬', mode:'gaara-tsunami', type:'ground', learnLevel:9, cd:8, dmg:240,
      range:310, radius:310, width:240, knock:0, waveDuration:.65, bindDuration:.5,
      ups:[{t:'傷害 +20%',m:{dmg:1.2}},{t:'距離 345・寬 270',m:{range:345,radius:345/310,width:270/240}},
        {t:'傷害 +25%',m:{dmg:1.25}},{t:'傷害 +25%・距離 380・寬 300',m:{dmg:1.25,range:380,radius:380/345,width:300/270}}],
      vis:{pal:'naruto-sand'}, desc:'砂浪推進造成 25% 傷害，完整束縛 0.5 秒後下壓大葬造成 75%；離開砂地不受大葬，晚進場不補傷。普通敵人減速 95%、首領 35%。基礎冷卻 8 秒，冷卻卡有效，冷卻期間自動砂彈普攻。',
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
      desc:'選中後每 6 秒在附近敵人腳下生成圓形砂地，持續 5 秒，每 0.5 秒傷害一次、共 10 次。困住普通地面敵人並持續捲向中心；精英與首領減速 35%，受到較弱牽引。飛行與跳躍中無效，不穿牆拉人。切走立即解除，重選重新計時；冷卻卡有效。',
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
      desc:'砂之盾附帶的常駐效果，不單獨學習或選用。附近有敵人時凝聚砂鎧，持續 3 秒並減傷 30%～45%。實際受傷三次或時間結束時，崩砂造成周圍傷害並擊退普通敵人。切招仍有效；冷卻自起手計算 10 秒，傷害、範圍與冷卻卡有效，數量卡無效。本作改編。',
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
      desc:'常駐自動環繞（不占主動槽），學會即持續召喚飛行草薙劍環繞攻擊。同一敵人每 0.35 秒最多命中一次；數量卡每張使劍數 ×1.25，累乘取整後，三勾玉再額外加一把劍。',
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
      desc:'常駐自動施放（不占主動槽）。旋轉鋼刃沿弧線出擊並返回，基礎去、回各最多命中四名敵人，每名每程一次；牆壁會擋下。數量卡每張使枚數 ×1.25，累乘後取整，穿透每張 +1；每枚造成完整傷害。',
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
      desc:'常駐被動，不占主動槽。原有連彈次數＝技能等級＋數量卡張數；單體忍具再加通用「忍具連彈 +1」卡張數，首擊另計。原有連彈優先選 160 內未命中的小怪，無新目標時可每隔至少 0.08 秒追打同一目標；雙昇龍另可選 Boss。通用卡的額外跳數只彈向未命中的其他敵人。牆會阻擋，傷害維持原值；附札苦無只吃原有連彈，最後落點才引爆。',source_url:tentenSource
    }],
    ['naruto-tenten-fuma',[30009],{
      name:'風魔迴刃',mode:'tenten-fuma',icon:'tentenFuma',type:'steel',learnLevel:3,
      cd:3.2,dmg:12,count:2,range:260,speed:390,size:12,pierce:3,
      ups:[{t:'每程單枚傷害 +20%',m:{dmg:1.2}},{t:'飛行距離 380',m:{range:380}},
        {t:'飛行距離 500・傷害 +20%',m:{range:500,dmg:1.2}},{t:'每程單枚傷害 +25%',m:{dmg:1.25}}],
      desc:'兩枚大型四刃手裏劍沿弧線飛出再返回。未學連彈時，去、回每程每敵人最多命中一次；學會後可消耗連彈額度重複追擊，牆壁會擋下。每程單枚傷害 12／14.4／14.4／17.28／21.6，飛行距離 260／260／380／500／500。數量卡使枚數 ×1.25，累乘取整；每張穿透 +1。選中後自動施放，切招保留已發射忍具。命中後成功回收獲得 6 秒蓄勢，下一次主動整輪傷害 +30%，不疊加；普攻不消耗。可穿過落地爆符提前引爆。招式路線與數值為本作改編。',source_url:tentenSource
    }],
    ['naruto-tenten-mastery',[30009],{
      name:'忍具精通',mode:'tenten-mastery',icon:'tentenMastery',passive:true,type:'steel',learnLevel:6,
      cd:0,dmg:0,pierceBonus:2,speedMul:1.1,
      ups:[{t:'苦無額外穿透 +3・忍具速度 +20%・飛行與索敵距離 +200',m:{pierceBonus:3,speedMul:1.2}},{t:'苦無額外穿透 +4・忍具速度 +40%・飛行與索敵距離 +300',m:{pierceBonus:4,speedMul:1.4}},
        {t:'苦無額外穿透 +5・忍具速度 +80%・飛行與索敵距離 +400',m:{pierceBonus:5,speedMul:1.8}},{t:'苦無額外穿透 +6・忍具速度 +100%・飛行與索敵距離 +500',m:{pierceBonus:6,speedMul:2}}],
      desc:'常駐被動，學會即生效、不占主動槽。苦無額外穿透 +2／3／4／5／6，忍具飛行速度 +10／20／40／80／100%。所有忍具飛行、索敵與每跳連彈距離各 +100／200／300／400／500。重複命中次數依忍具連彈額度計算。分身完整繼承技能等級，傷害只套用一次 1/3。被動機制為本作改編。',source_url:tentenSource
    }],
    ['naruto-tenten-tags',[30009],{
      name:'起爆卷・散華',mode:'tenten-tags',icon:'tentenTags',type:'fire',learnLevel:9,
      cd:5.5,dmg:36,count:2,range:280,radius:60,fieldDuration:.65,speed:420,
      ups:[{t:'每枚爆炸傷害 +20%',m:{dmg:1.2}},{t:'爆炸半徑 66',m:{radius:1.1}},
        {t:'每枚爆炸傷害 +20%',m:{dmg:1.2}},{t:'每枚爆炸傷害 +25%・半徑 72',m:{dmg:1.25,radius:72/66}}],
      desc:'投出基礎兩枚附札苦無，落點固定，紙札顯示 0.65 秒後各爆炸一次。接觸與落地不額外傷害，敵人可走出爆炸圈。每枚基傷 36／43.2／43.2／51.84／64.8，半徑 60／60／66／66／72。數量卡使枚數 ×1.25，累乘取整。落地 0.08 秒後，被自己的苦無、迴刃或雙昇龍穿過可提前引爆，該次爆炸傷害 +25%，不連鎖引爆其他爆符。招名與機制為本作改編。',source_url:tentenSource
    }],
    ['naruto-tenten-twin',[30009],{
      name:'雙昇龍',mode:'tenten-twin',icon:'tentenTwin',type:'steel',learnLevel:12,
      cd:7,dmg:8,count:24,range:680,speed:510,size:5,pierce:1,arc:Math.PI*110/180,burstInterval:.05,burstDuration:.6,
      ups:[{t:'基礎忍具 28 枚',m:{count:4}},{t:'基礎忍具 32 枚・單枚傷害 +20%',m:{count:4,dmg:1.2}},
        {t:'基礎忍具 36 枚',m:{count:4}},{t:'基礎忍具 40 枚・單枚傷害 +25%',m:{count:4,dmg:1.25}}],
      desc:'兩張卷軸繞身螺旋升空，放卷 0.12 秒後分四批射出八種忍具，形成約 110° 前方扇面。基礎 24／28／32／36／40 枚，單枚傷害 8／8／9.6／9.6／12，射程 680。數量卡使枚數 ×1.25，累乘取整，每輪上限 300 枚；超出時單枚傷害乘以原枚數 ÷ 300，保留整輪總傷害。基礎穿透 1 次，每張數量卡再 +1。整輪發射約 0.6 秒。忍具連彈可追擊其他敵人或同一 Boss，重複追擊至少間隔 0.08 秒。可走位；回收蓄勢強化整輪傷害 +30%，忍具可提前引爆自己的落地爆符。卷軸與尾跡不造成傷害。',source_url:tentenSource
    }]
  );
  extra.push(
    ['naruto-pain-gravity',[30010],{
      name:'萬象天引・神羅天征',mode:'pain-gravity',icon:'painGravity',type:'psychic',learnLevel:3,passive:true,
      cd:3,dmg:70,range:400,triggerRadius:400,pullRadius:100,radius:300,pushRadius:380,pushDuration:.24,ups:painUps(),
      desc:'學會後天道自動施放，基礎冷卻 3 秒。400 內有可見有效敵人時，萬象天引先在 0.35 秒內由慢至快將普通地面敵人拉到距天道 100，再對 300 內全部有效敵人造成單次群傷。受擊普通地面敵人在 0.24 秒內由慢至快彈到距釋放位置 380，無人數上限；特殊敵人僅承受原拉取與彈開距離的 25%。近身也先拉後推；飛行或浮空敵人不受位移，牆會阻擋，施術沒有無敵。',source_url:painSource
    }],
    ['naruto-pain-missiles',[30010],{
      name:'修羅道・飛彈齊射',mode:'pain-missiles',icon:'painMissile',type:'steel',learnLevel:6,passive:true,
      cd:4,dmg:22,count:10,range:320,radius:48,speed:400,ups:painUps([10,10,12,14,16]),
      desc:'修羅道展開機械臂，飛彈先升空 0.22 秒，每發使用不同高度與繞行半徑，朝不同方向水平散開，各自繞行 0.65～1.55 秒，再錯開時機尋敵、沿弧線俯衝。目標倒下時平滑改鎖範圍內敵人。碰敵或牆後爆炸，基礎 10／10／12／14／16 枚，爆炸半徑 48，每枚各命中一次。數量卡 ×1.25，最多 60 枚；修羅道倒下不能起手，已離架飛彈可飛完。',source_url:painSource
    }],
    ['naruto-pain-absorb',[30010],{
      name:'餓鬼道・封術吸印',mode:'pain-absorb',icon:'painAbsorb',type:'psychic',learnLevel:6,
      passive:true,cd:0,dmg:0,absorbCooldown:2.5,
      ups:[2.3,2.1,1.9,1.7].map(value=>({t:`吸收恢復週期 ${value} 秒`,m:{absorbCooldown:value}})),
      desc:'學會即自動守衛，不占主動槽。餓鬼道在天道 300 內時，一次吸收雙掌半徑 36 內全部合格忍術彈，牆會阻擋；恢復 2.5／2.3／2.1／1.9／1.7 秒，受冷卻卡影響。物理忍具、雷射、地面技不吸收，沒有額外無敵或回血。',source_url:'https://naruto-official.com/en/anime/naruto2/list/01_609'
    }],
    ['naruto-pain-summon',[30010],{
      name:'畜生道・通靈衝陣',mode:'pain-summon',icon:'painSummon',type:'ground',learnLevel:9,passive:true,
      cd:6,dmg:90,range:300,width:90,speed:500,ups:painUps(),
      desc:'學會後畜生道自動伏手召出犀牛，沿起手方向衝 300、通道寬 90，每敵人只受傷一次。最多一隻，不吃數量卡；遇牆停止。畜生道倒下不能施放，不用切招。',source_url:painSource
    }],
    ['naruto-pain-soul',[30010],{
      name:'人間道・魂魄牽引',mode:'pain-soul',icon:'painSoul',type:'psychic',learnLevel:12,passive:true,
      cd:5,dmg:140,range:180,fieldDuration:.6,ups:painUps(),
      desc:'學會後人間道瞬移至 180 內目標身邊的安全落點，抓取 0.6 秒後單次傷害，抓住才開始冷卻。普通敵人減速 70%，特殊敵人 20%；越距、隔牆或人間道倒下即取消。無安全落點不施放，不穿牆、不即死。技能演出為本作改編。',source_url:painSource
    }],
    ['naruto-pain-repair',[30010],{
      name:'地獄道・閻王修復',mode:'pain-repair',icon:'painRepair',type:'psychic',learnLevel:12,
      passive:true,cd:0,dmg:0,repairCooldown:8,
      ups:[7,6,5,4].map(value=>({t:`修復等待週期 ${value} 秒`,m:{repairCooldown:value}})),
      desc:'學會即常駐，不占主動槽。五具支援道最大生命皆為天道的 2 倍，隨本體生命成長同步。有其他支援道倒下才等待 8／7／6／5／4 秒，再以 0.8 秒閻王演出修復一位，冷卻卡有效。天道倒下時優先救天道，滿血復活並保護 3 秒，復活後 5 秒跑速翻倍；尚未學此招也能以第一階週期救天道。不能修復自己，不重複復歸、不刷新其他道生命或冷卻。優先尋找安全落點，受阻 1 秒後以復活保護在可站立地面復歸；地獄道倒下則救援失敗。',source_url:painSource
    }],
    ['naruto-pain-planet',[30010],{
      name:'天道・地爆天星',mode:'pain-planet',icon:'painPlanet',type:'psychic',learnLevel:15,passive:true,
      cd:18,dmg:240,pulseDamage:30,normalImpactHealthRatio:.3,range:640,radius:640,impactRadius:960,visualScale:1.5,fieldDuration:1.5,ups:painUps(),
      desc:'黑核吸起岩石凝成月球，再整顆下墜砸地。牽引半徑 640，1.5 秒內每 0.5 秒傷害一次共三次，前置傷害另算；撞地震波在 0.6 秒內向外擴散至半徑 960，各命中一次。小怪落地傷害固定為最大生命 30%＋施放時攻擊力，不受暴擊、屬性或天氣倍率影響；首領維持原傷害，第一階全中基傷 330。基礎冷卻 18 秒。特殊敵人牽引僅 25%，不硬定身。最多一顆，施放後家族引斥技至少恢復 5 秒。',source_url:painSource
    }]
  );
  extra.push(
    ['naruto-temari-roaming',[30011],{
      name:'風遁・遊走小龍捲',mode:'temari-roaming',icon:'temariRoaming',type:'flying',passive:true,learnLevel:4,cd:6,dmg:12,
      count:1,range:360,radius:24,
      ups:[14.4,16.8,19.2,21.6].map((dmg,i)=>({t:`每次傷害 ${dmg}・龍捲風 ${i+2} 個・接觸半徑 ${27+i*3}`,m:{dmg:dmg/[12,14.4,16.8,19.2][i]}})),
      desc:'Lv.4可學，自動施放、不占主動欄。每6秒在身邊生成小龍捲風，持續5秒在地面曲折遊走，遇牆轉向；碰到敵人即造成傷害，同一龍捲對同敵每0.4秒最多一次。五階每次基傷12／14.4／16.8／19.2／21.6，基礎數量1／2／3／4／5，每張數量卡再加1，最多同時12個；半徑24／27／30／33／36。各個獨立傷害，攻擊與冷卻卡有效，可與其他招式並行。本作改編。',source_url:temariSource
    }],
    ['naruto-temari-three-stars',[30011],{
      name:'三星扇精通',mode:'temari-mastery',icon:'temariMastery',type:'flying',passive:true,learnLevel:3,cd:0,dmg:0,
      masterySpeed:1.15,masteryReach:40,empowerMultiplier:1.15,deflectBase:1,
      ups:[1,2,3,4].map(i=>({t:`普攻總斬擊 ${i+2}＋數量・大鐮鼬推距 +${18*(i+1)}・速度 ×${[1.15,1.25,1.4,1.6,1.85][i]}・射程 +${[40,70,110,160,220][i]}`,
        m:{masterySpeed:[1.15,1.25,1.4,1.6,1.85][i],masteryReach:[40,70,110,160,220][i],empowerMultiplier:[1.15,1.2,1.25,1.3,1.35][i],deflectBase:[1,1,2,2,3][i]}})),
      desc:'常駐被動，不占主動槽。普攻每波總斬擊＝1＋精通等級＋數量卡；大鐮鼬仍只重擊一次，精通改加推距18／36／54／72／90。風浪速度×1.15／1.25／1.4／1.6／1.85、射程+40／70／110／160／220。每第三輪普攻傷害×1.15／1.20／1.25／1.30／1.35；前方短暫掃開實體飛彈，額度floor([1,1,2,2,3]×1.25^數量卡)。學會大鐮鼬後，強化輪命中會留下殘風結，打倒敵人也會留在原地。本作改編。',source_url:temariSource
    }],
    ['naruto-temari-great-scythe',[30011],{
      name:'風遁・大鐮鼬之術',mode:'temari-great-scythe',icon:'temariScythe',type:'flying',learnLevel:6,cd:5,dmg:56,
      count:1,range:300,speed:720,radius:160,width:90,arc:Math.PI*110/180,knock:0,damageIds:['naruto-temari-wind-chain'],
      ups:temariDamageUps([56,67.2,80.64,100.8,126],[300,330,360,390,420]).map((up,i)=>({...up,
        t:up.t+`・扇角${[120,130,140,150][i]}°・推距${[145,170,195,220][i]}`})),
      desc:'主動解圍技，冷卻5秒；切換其他主動技時仍恢復，只在選中時施放。起手可移動，從揮扇釋放時的位置送出風浪。一次強力揮扇，每敵只受一次重擊56／67.2／80.64／100.8／126，並在0.35秒內將普通怪群推遠。升階增加傷害、範圍與推距；數量卡擴大扇角／射程，精通強化速度／射程／推距。直接重擊仍只命中一次；遇牆停止，特殊敵人只受傷不搬動。學會後，強化普攻與颱風會留殘風結6秒，風緣掃過便引爆至少3次擴散風切，每切基傷為重擊35%、不另推退。數量卡與升階增加引爆數、切擊與範圍；每位施術者最多8結。本作改編。',source_url:temariSource
    }],
    ['naruto-temari-blade-dance',[30011],{
      name:'通靈・斬斬舞',mode:'temari-blade-dance',icon:'temariSummon',type:'flying',passive:true,learnLevel:9,cd:10,dmg:25.6,
      count:1,range:360,speed:480,radius:65,slashCount:4,
      ups:temariDamageUps([25.6,31.2,37.6,45.6,55.2]).map((up,i)=>({...up,m:{...up.m,slashCount:[4,4,5,5,6][i+1]}})),
      desc:'常駐被動，不占主動欄。學會後floor(1.25^數量卡)隻鐮多利在附近自主遊走、停留，走遠會自行回到附近。自動追擊移動目標，貼近後連斬並在刀距內跟進；遇阻、目標死亡或離開索敵範圍便撤回。斬擊後繼續閒逛，每隻獨立冷卻10秒。基礎斬擊4／4／5／5／6次；精通另加精通等級＋數量卡。每斬間隔0.12秒，傷害25.6／31.2／37.6／45.6／55.2，不分攤傷害；敵人可離開範圍。',source_url:temariSource
    }],
    ['naruto-temari-typhoon',[30011],{
      name:'風遁・颱風迴旋',mode:'temari-typhoon',icon:'temariTyphoon',type:'flying',learnLevel:12,cd:8,dmg:24,
      count:1,range:240,radius:240,pulseCount:3,sweepDuration:1.2,orbitDuration:1.2,
      ups:temariDamageUps([24,28.8,35.2,43.2,52.8],[240,270,300,330,360]).map((up,i)=>({...up,
        t:`每次傷害 ${[28.8,35.2,43.2,52.8][i]}・半徑 ${[270,300,330,360][i]}・基礎切割 ${[4,5,6,8][i]} 次`,
        m:{...up.m,radius:[270/240,300/270,330/300,360/330][i],pulseCount:[4,5,6,8][i]}})),
      desc:'冷卻 8 秒，未選中時仍恢復，只在選中時施放。起手可移動，以釋放時位置為固定風眼，揮出 floor(1.25^數量卡) 道風流，各掃滿 360°。掃到的普通敵人沿真實弧線繞風眼一圈，最後掃到者也繞完整一圈；遇牆中止，強敵不搬動。每股對各目標基礎切割 3／4／5／6／8 次，精通另加技能階＋數量卡，每次基傷 24／28.8／35.2／43.2／52.8。半徑 240／270／300／330／360，不同風流與分身各自傷害；同敵不重設位移。學會大鐮鼬後，首次命中會留下殘風結，可切換大鐮鼬掃過接連爆。本作改編。',
      source_url:'https://naruto-official.com/en/news/01_1602'
    }],
    ['naruto-temari-reflect',[30011],{
      name:'風遁・返風壁',mode:'temari-reflect',icon:'temariReflect',type:'flying',passive:true,learnLevel:15,cd:0,dmg:0,
      radius:85,reflectMultiplier:0.8,
      ups:[1,2,3,4].map(i=>({t:`半徑 ${[85,95,110,125,140][i]}・反射倍率 ${[0.8,0.96,1.12,1.36,1.6][i]}`,
        m:{radius:[95/85,110/95,125/110,140/125][i-1],reflectMultiplier:[0.8,0.96,1.12,1.36,1.6][i]}})),
      desc:'常駐被動，不占主動欄。持續以360度返風壁擋下並反射範圍內的敵方飛彈、首領特殊彈、光束與遠程落點攻擊，無開盾冷卻。每次反打floor(1.25^數量卡)道攻擊；每道為原攻擊傷害×反射倍率×攻擊力。倍率0.8／0.96／1.12／1.36／1.6，半徑85／95／110／125／140。近戰與環境傷害照常。本作改編。',
      source_url:temariSource
    }]
  );
  const kimimaroDesigns=[
    ['boomerang','屍骨脈・骨回力鏢',2,'fighting',1,[64,76.8,89.6,108.8,128],{
      icon:'kimimaroBoomerang',passive:true,radius:600,range:600,count:1,pierce:0,speed:450,returnSpeed:650,castDuration:0,
      ups:kimimaroUps([64,76.8,89.6,108.8,128],[600,650,700,750,800],[600,650,700,750,800])
        .map(up=>({...up,t:up.t+'・數量 +1・穿透 +1',m:{...up.m,count:1,pierce:1}})),
      desc:'Lv.2可學，自動投擲、不占主動欄。每升一階數量+1、穿透+1，五階基礎數量1／2／3／4／5枚、穿透0／1／2／3／4次；再依數量卡倍率取整與每張穿透+1，最多16枚。每枚獨立飛行、獨立回收與計算1秒基礎冷卻。沿彎弧在0.65秒內飛向目標，碰到第一名敵人就開始轉彎回收，保留飛行慣性並逐漸追向手部，不因穿透增加而延後回收。穿透額度用於回程沿途追加命中其他敵人，每枚對同一名敵人整趟只命中一次、各自完整傷害。額度用完仍持續回收；各枚從自身射出時計CD，接回且冷卻完成就自行再射。打空達射程或碰牆／物件也回收，可邊走位、邊施放其他招式。本作改編。'}],
    ['bone-guard','屍骨脈・白骨壁',6,'ground',3,[0,0,0,0,0],{
      icon:'kimimaroBoneGuard',passive:true,radius:160,range:160,count:10,castDuration:0,fieldDuration:1.2,
      ups:[2,3,3,2].map((count,i)=>({t:`可用白骨 ${[12,15,18,20][i]} 根・每根獨立冷卻3秒`,m:{count}})),
      desc:'自動防禦被動，不占主動欄、不打斷施術。五階有10／12／15／18／20份待命白骨；接近角色160範圍的來彈就能提前起一小排，不要求準確撞到腳底圈。骨排首次擋到子彈後留存1.2秒，期間碰到這排的其他敵彈也會被擋，不額外消耗白骨、不延長留存時間或刷新CD。每份從首次撞擊起各自冷卻3秒。骨排固定地面，並非全身無敵；沒有可用白骨時不再生成新排。升階保留舊CD，數量卡／冷卻卡不影響。友軍、近戰、地面攻擊、光束與環繞物照常。本作改編。'}],
    ['camellia','椿之舞',3,'fighting',5,[120,144,168,204,240],{
      icon:'kimimaroCamellia',radius:220,range:220,width:80,halfWidth:40,count:4,castDuration:.74,
      ups:kimimaroUps([120,144,168,204,240],[220,240,260,280,300],[220,240,260,280,300],[80,88,96,104,112]),
      desc:'前方骨劍三連刺，傷害分配25%／25%／50%，可邊移動邊刺。線長220／240／260／280／300、全寬80／88／96／104／112，基礎每刺最多四名；數量卡增加不同目標上限，單人總傷不變。冷卻5秒。'}],
    ['bullets','十指穿彈',3,'steel',2.4,[45,54,63,76.5,90],{
      icon:'kimimaroBullets',passive:true,radius:380,range:380,speed:600,count:5,baseCount:5,maxCount:15,size:3,castDuration:.60,chainCount:1,chainRadius:180,
      ups:kimimaroUps([45,54,63,76.5,90],[380,400,420,440,460],[380,400,420,440,460])
        .map((up,i)=>({...up,t:up.t+'・連鎖 +1次',m:{...up.m,chainCount:i+2}})),
      desc:'學會後自動施放，不占主動欄。近身沒有敵人時，以五拍射出基礎五枚指骨，數量卡最多十五枚。每顆命中後額外連鎖180範圍內最近的未命中敵人，五階基本連鎖1／2／3／4／5次，再累加「忍具連彈」每層+1。連鎖有專用亮青綠拖尾與轉向閃光；同顆不重擊同一隻怪、不分裂。每段以600速度實際飛行、離手或轉向後不追蹤移動目標，牆與物件會阻擋；沒有下一目標或連鎖耗盡就消失。每次命中皆為當階整輪基傷的五分之一，不衰減；數量卡不增加連鎖次數。初始射程380／400／420／440／460，冷卻2.4秒。'}],
    ['larch','唐松之舞',6,'fighting',6,[96,115.2,134.4,163.2,192],{
      icon:'kimimaroLarch',passive:true,radius:125,range:125,count:1,castDuration:.70,guardReduction:.20,guardDuration:.70,knock:35,
      ups:kimimaroUps([96,115.2,134.4,163.2,192],[125,135,145,155,165],[125,135,145,155,165]),
      desc:'學會自動施放，不占主動欄。敵人接近時展骨兩輪掃擊，各半傷；展骨期間額外減傷20%，與既有近戰減傷乘算。第二輪推退普通怪35，特殊敵人不搬動。半徑125／135／145／155／165，不吃數量，冷卻6秒。'}],
    ['vine','鐵線花・蔓',6,'fighting',8,[48,57.6,67.2,81.6,96],{
      icon:'kimimaroVine',passive:true,radius:320,range:320,count:1,castDuration:.70,
      ups:kimimaroUps([48,57.6,67.2,81.6,96],[320,340,360,380,400],[320,340,360,380,400]),
      desc:'學會自動施放，不占主動欄。以脊骨鞭將中距離普通地面怪短拉到安全接斬位置；首領等不拉動。射程320／340／360／380／400，不吃數量，冷卻8秒。選中鐵線花・花且兩招就緒時可接骨鑽，各耗自己的冷卻，不用羈絆合組。'}],
    ['flower','鐵線花・花',9,'fighting',8,[192,230.4,268.8,326.4,384],{
      icon:'kimimaroFlower',radius:220,range:220,width:84,halfWidth:42,count:1,castDuration:.86,
      ups:kimimaroUps([192,230.4,268.8,326.4,384],[220,240,260,280,300],[220,240,260,280,300],[84,92,100,108,116]),
      desc:'前臂骨鑽一次重刺，主目標全傷，線上最多三名次要敵人各半傷。線長220／240／260／280／300、全寬84／92／100／108／116，只在最後突刺短暫定腳。可獨立施放；學過自動的蔓且兩招就緒時可連動，不用羈絆、不加第三筆傷害。不吃數量，冷卻8秒。'}],
    ['lily','鬼百合',9,'fighting',6,[100,120,140,170,200],{
      icon:'kimimaroLily',radius:200,range:200,count:1,castDuration:.90,
      ups:kimimaroUps([100,120,140,170,200],[200,220,240,260,280],[200,220,240,260,280]),
      desc:'手持骨鞭周身正反兩圈掃掠，各半傷，可正常走位。半徑200／220／240／260／280，無內圈死角、無減傷、吸附或推退；每圈每敵只命中一次。不吃數量，冷卻6秒。普通態可用為本作改編。',
      source_url:'https://wap.gamersky.com/sygl/Content-712909.html'}],
    ['bracken','早蕨之舞',12,'ground',17,[600,720,840,1020,1200],{
      icon:'kimimaroBracken',radius:400,range:400,count:1,castDuration:3.20,minMaxHpFraction:.30,burstCount:1,burstInterval:.5,
      ups:kimimaroUps([600,720,840,1020,1200],[400,450,500,550,600],[400,450,500,550,600])
        .map((up,i)=>({...up,t:up.t+'・連發 +1（間隔0.5秒）',m:{...up.m,burstCount:i+2,castDuration:3.2+(i+1)*.5}})),
      desc:'每升一階多連發一次，五階連發1／2／3／4／5次，每次間隔0.5秒，重新生成不同位置的骨柱分布。每次骨林由近到遠六波擴張，最後一起退場。每發基傷600／720／840／1020／1200，取正常結算傷害與敵人最大生命30%中較高者；每發每敵最多受傷一次，首領同樣適用，護盾照常吸收。半徑400／450／500／550／600，所有連發共用最多72組骨柱；首領免控，真正跳躍或懸浮小怪避開地面骨。不吃數量卡，整串冷卻只計一次17秒。'}],
    ['curse','地之咒印',4,'fighting',0,[0,0,0,0,0],{
      icon:'kimimaroCurse',passive:true,radius:220,range:220,count:1,castDuration:1,fieldDuration:0,permanent:true,
      damageBonus:.10,speedBonus:.10,
      ups:kimimaroRanks.slice(1).map((_,index)=>({t:`咒印二期間傷害 +${[12.5,15,17.5,20][index]}%`,m:{damageBonus:[.125,.15,.175,.20][index]}})),
      desc:'常駐進化被動，不占主動槽。學會後220內有敵人時，於動作空檔自動變身1秒；完成後本局常駐咒印二，不會隨時間退回或反覆變身，進出場地與清除戰鬥特效也不退化。持續傷害+10／12.5／15／17.5／20%、移速+10%，升階即更新傷害加成。不付血、不無敵、不重置其他招式冷卻，加成不重複堆疊。死亡期間不生效，離場與新局仍正常清理。'}]
  ];
  for(const [key,name,learnLevel,type,cd,damage,fields] of kimimaroDesigns){
    extra.push([`naruto-kimimaro-${key}`,[30012],{
      name,mode:`kimimaro-${key}`,learnLevel,type,cd,dmg:damage[0],
      source_url:kimimaroSource,...fields,passive:true,
      desc:fields.passive?fields.desc:'學會後自動使用，不需切換、不占主動欄。'+fields.desc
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
    ['naruto-shikamaru','影真似之術','shadow',1,1.2,18,`腳下常駐一片微微流動的人形影底，待機、冷卻與影舌收回後都保留。出手時從同一片底影貼地拉出寬窄變化的純黑影面，接觸敵人的腳影後連成一片，每條影面各捕捉一個不同目標。初始射程 ${shikamaruShadowStart.range}，可同時捕捉 ${shikamaruShadowStart.count} 個目標。每次升階或數量卡增加一個，最多16個；精修二、四階各加一個。鎖定後朝各目標連投3枚苦無，影術三、五階各追加一枚；苦無實際飛行碰到目標才逐枚造成傷害，牆可阻擋、移動可閃避。普通敵原地束縛並停止新攻擊；強敵保留攻擊，在途敵彈仍有威脅。多重捕捉與苦無連投為本作改編。`],
    ['naruto-shikamaru-sewing','影縫之術','sewing',2,4.2,34,'從已接合的同一片地影前部鼓起，逐輪長出高拱黑影，尖端越過弧頂再回落穿身。只沿真正捕捉的接點施術；尖端真的掃過敵人身體才造成傷害，提前離開或牆阻可使穿刺落空。數量與升階增加真正高拱穿刺輪次，不在敵腳瞬刷刺群，也不從本體同時發射扇形影線。'],
    ['naruto-shikamaru-decoy','奈良流・留影誘敵','decoy',2,8,0,'有敵人接近時自動在原地留下黑色人形影替身，本體維持自由移動；範圍內且未被牆擋住的敵人會改追影子，遠程敵人也會朝影子瞄準，方便撤退或接續影真似與起爆札。影子固定不跟身、沒有攻擊，也不擋子彈；已發射的敵彈仍會傷到本體。初始一個影子，持續3秒、誘敵半徑280、冷卻8秒；每階持續時間增加0.35秒、半徑增加20，三、五階各多一個。每張數量卡多一個影子、最多6個，前12張各擴大半徑12；額外影子只放在可通行的位置。留影誘敵為本作改編。'],
    ['naruto-shikamaru-trap','起爆札・誘敵陷阱','trap',3,6,62,'沿真正走過的路徑預佈固定起爆札，落地後不跟敵人滑動；用影模仿將走入札區的追兵原地留下。成熟札與捕捉目標成立時可停步提前收網，繼續移動也會到時逐札連爆。數量增加真札位及預置多張起爆符的爆輪，收益顯示於成長預覽；自動佈陣及多符連爆為本作改編。'],
    ['naruto-shikamaru-tactics','奈良流・影術精修','tactics',4,0,0,'常駐精修，延長已接影目標的拘束窗口；二、四階各增加一個同時捕捉目標，使多條地影同時鎖住不同敵人。只強化已學影術，不另外射出影線；各階真收益顯示於成長預覽。本作改編。'],
    ['naruto-shikamaru-strangle','影首縛之術','strangle',5,7,54,'舊招式ID保留相容；本次新招式池暫不提供。貼體影首縛需另完成當格身體遮影攀升與接觸驗收。'],
    ['naruto-shikamaru-mass','影真似・大捕縛','mass',6,32,140,'終極戰術核爆：先結印蓄影展開大範圍，接著一次向全範圍所有敵人同步射出筆直尖黑影，尖端真正穿過身體後定住，不設目標數上限。初始目標完成捕縛後，沿每條影線同步送出六道逐波增強的紫金電流；電流完成後投出起爆符束，引信燃燒時影網能量向中心收束，先引爆核心核爆（每多捕縛1名敵人追加8%傷害，最高+160%），0.28秒後再追加第二段外環餘震衝擊波收割全場。初始圓半徑260、拘束3.6秒、冷卻32秒；每次升階擴大半徑20、延長拘束0.2秒並增傷，技能升階不縮短冷卻。數量前12張各擴大半徑5，不限制捕捉人數。大圓群控、同步展影、遞增導電與雙段核爆為本作改編。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc]of shikamaruDesigns){
    const design={name,mode:'shikamaru-'+key,icon:id,type:key==='trap'||key==='mass'?'fire':'psychic',learnLevel,cd,dmg,range:key==='mass'?440:360,radius:key==='mass'?260:100,passive:true,autoCast:key!=='tactics',ups:shikamaruUps.map(u=>({...u,t:key==='mass'?'爆破傷害增加；圓區半徑 +20；拘束 +0.2 秒':key==='tactics'?'拘束時間 +0.12 秒；二、四階增加捕捉目標':key==='sewing'?'高拱穿刺傷害增加；三、五階追加真穿刺輪次':key==='trap'?'傷害與爆破半徑增加；三、五階增加札位及每札爆輪':key==='strangle'?'傷害、收緊射程及目標數增加；收緊波次 +1':'苦無傷害與捕捉射程增加；同時捕捉目標 +1；三、五階苦無 +1',m:key==='tactics'?{}:{...u.m}})),source_url:shikamaruSource,desc:desc+' 學會即生效，不占主動槽。'};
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
    desc:'學會後自動施放，不占主動槽。優先在鹿丸的留影附近開出固定黑洞，亦可向可觸及的敵群佈陣。黑洞基礎維持 9 秒並持續將未受束縛的普通地面敵人牽向中心，期間三次收緊與最後收束各造成較輕的控場傷害，首領、強敵與受縛敵人僅承受範圍內的傷害。牆阻隔命中與牽引，鹿丸可自由走位。數量卡每張多一波並延長維持時間，最多六波；升階增傷並擴大半徑。角色自 Lv.7 起，每升一級牽引半徑 +4、收束半徑 +2，此成長計至 Lv.27。基礎冷卻18秒。本作改編。'
  }]);
  kinds['shikamaru-orbs']='aura';
  extra.push(['naruto-shikamaru-orbs',[30017],{
    name:'奈良流・影子黑球',mode:'shikamaru-orbs',icon:'naruto-shikamaru-orbs',type:'psychic',
    learnLevel:2,cd:0,dmg:30,range:88,radius:15,passive:true,autoCast:true,source_url:shikamaruSource,
    ups:shikamaruUps.map(({m})=>({t:'常駐影子黑球數量 +1；球體傷害與轉速提高',m:{...m}})),
    desc:'Lv.2 可學，學會後常駐環繞在鹿丸身邊，不占主動槽。初始 2 顆紫黑影球持續旋轉並撞擊周圍敵人，每次升級數量 +1（五階 6 顆），並可吃數量卡每張再 +1 顆（最多 16 顆）。牆阻隔命中。本作改編。'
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
    ['naruto-deidara','起爆黏土・漫步小蜘蛛','c1',1,2.4,86,'【路上漫步自爆蜘蛛】召喚可愛白色黏土小蜘蛛在路上自由走來走去（避牆轉向＋可愛小跳步），看到附近有怪就加速衝過去一碰即「喝！」炸開並點燃骨牌連鎖！每升 1 級上限 +1 隻，搭配數量卡最多 9 隻。'],
    ['naruto-deidara-rabbit','起爆黏土・蹦跳小兔','rabbit',2,7.0,160,'【隨機三跳原地自爆】召喚可愛純白黏土小兔，往隨機方向蹦蹦跳跳三下後，落地原地「喝！」劇烈爆炸並點燃周圍地雷！升階與數量卡增加每次召喚的兔子隻數（最多 4 隻）、爆炸傷害與範圍。'],
    ['naruto-deidara-bird','起爆黏土・外圍轟炸白鳥','bird',3,0,96,'【外圈環繞空投轟炸】常駐可愛白文鳥在較遠外圈（152～192px）圍著迪達拉優雅盤旋，沿路把馬卡龍黏土炸彈空投到地板上（怪物踩到或連鎖即爆），並順手吸近飛過附近的經驗寶石！每升 1 級 +1 隻，搭配數量卡最多 6 隻白鳥編隊。'],
    ['naruto-deidara-clone','起爆黏土分身','clone',4,13.0,195,'【原地純白黏土分身】在原地放置一個跟自己長一樣的純白黏土分身，可維持 20 秒，不做其他動作，只要有敵人碰到就立刻「分身・喝！」劇烈爆炸！升階與數量卡提高同時放置上限（最多 4 個）與爆炸範圍。'],
    ['naruto-deidara-c2','起爆黏土・巨鳥坐騎','c2',5,22.0,165,'【騎乘巨型白鳥＋原地留炸彈】召喚動畫招牌的巨型起爆黏土大白鳥，讓迪達拉站在鳥背上高速飛行約 5 秒！期間移速 +38%、大幅減傷，你飛過哪裡就只在原地沿路留下黏土炸彈地雷，把走位變成骨牌雷陣。'],
    ['naruto-deidara-art','藝術就是爆炸！','art',6,0,230,'【爆炸再多爆一次】每當你的任何黏土技能爆炸完，會在原地自動再多爆炸（Lv.1～2 +1 次、Lv.3～4 +2 次、Lv.5 +3 次，傷害遞增）；升至 Lv.3 解鎖每局限 1 次的瀕死免死「C0 究極藝術」。'],
    ['naruto-deidara-c3','C3・十八番引力震爆','c3',7,32.0,460,'【重力聚怪＋大震退＋餘燼區】笑瞇瞇巨型黏土娃娃從天壓下時，先用重力氣壓把大範圍敵群吸往落點中心，落地瞬間核爆＋震退清場＋強制點火全場地雷，並留下 5 秒燃燒黏土餘燼地帶持續灼燒。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of deidaraDesigns){
    const design={
      name,mode:'deidara-'+key,icon:id,type:'fire',learnLevel,cd,dmg,
      range:key==='c3'?420:key==='c2'?460:key==='bird'?180:360,
      radius:key==='c3'?335:key==='clone'?195:key==='rabbit'?138:key==='c2'?136:92,
      passive:true,autoCast:key!=='art'&&key!=='bird',
      ups:deidaraUps.map(u=>({...u,t:key==='art'?'每次爆炸後額外連爆次數 +1（Lv.5 最多額外 +5 次）；Lv.3 解鎖 C0 究極藝術':key==='c1'?'漫步小蜘蛛上限 +1；自爆傷害與半徑提升':key==='bird'?'轟炸白鳥編隊增加；空投頻率、傷害與外圈半徑提升':key==='clone'?'自爆傷害與半徑提升；Lv.4 追加分身':key==='c2'?'路徑地雷數 +1；爆破傷害與半徑提升':key==='rabbit'?'每次召喚兔子隻數、爆炸傷害與半徑提升；冷卻縮短':'核心與熱浪傷害及半徑提升；Lv.2/4 追加子母彈',m:key==='art'?{}:{...u.m}})),
      source_url:deidaraSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-neji','柔拳・掌底連打','gentle-fist',1,2.25,25,'【Lv.1 近戰格鬥專精＋殘血瞬殺】貼身打出左右雙掌弧斬連擊（近身距離傷害 +15%、近戰減傷 18%、破穴回血）；殘血敵人亮起紅字「破」時自動瞬身一掌「破穴處決！！」打爆並吸滿經驗寶石！'],
    ['naruto-neji-air-palm','八卦空掌','air-palm',2,4.6,56,'【Lv.2 近身三連空掌・移動不中斷】近距離對前方敵群連續打出 3 下高壓空氣掌（吃數量卡每次 +1 連擊），移動期間完全不影響走位、無遠程彈道，第三掌重擊擊退並直接封鎖 2 處穴道！'],
    ['naruto-neji-rotation','八卦掌・回天','rotation',3,23.0,26,'【Lv.3 蓄能接彈・結束齊反】展開 3D 立體半球氣罩減傷 45%，接住敵方拋射物並固定在回天球面高速旋轉，結束瞬間一次性往外全彈反彈！結束後會進入 4 秒空檔（不與其他回天無縫疊盾）；擋住越多攻擊與子彈，回天球體就越轉越大，高速旋轉震飛周身敵潮並吸取經驗寶石！'],
    ['naruto-neji-fire-rotation','火遁・回天','fire-rotation',4,24.4,6,'【Lv.4 烈焰灼燒・接彈齊反】燃燒些許體力（血量 > 35% 時消耗 8%，不致死）化作 3D 烈焰半球高速旋轉，傷害與灼燒調至 25%，改以命中後 5 秒慢速持續燃燒磨血！接住敵方拋射物固定於球面，結束瞬間賦火往外全彈反彈，並在腳下殘留八卦炎陣持續刷新燃燒！'],
    ['naruto-neji-thunder-rotation','雷遁・回天','thunder-rotation',5,26.0,4,'【Lv.5 高壓麻痺・功能控場】引導高壓雷屬性查克拉（血量 > 35% 時消耗 6%，不致死）化作 3D 藍紫電漿半球高速旋轉，直擊傷害再減半、主打功能控場！凡被雷電球體或反彈連鎖雷彈命中者一律定身麻痺原地 3 秒（首領 1.5 秒＋緩速），強力牽制敵潮！'],
    ['naruto-neji-byakugan','白眼・經絡透視','byakugan',6,0,0,'【Lv.6 常駐開眼・經絡連鎖】學會即永久開啟白眼（360° 銀紫透視聲納掃描環），看穿敵人穴道弱點：暴擊率 +18%～42%、對已封穴敵人額外造成 +18%～42% 破防重擊，且每當 3 層封穴爆裂時自動連鎖震盪鄰近敵人！定期鎖定周遭威脅施加封穴減速（數量卡 +1 目標）；Lv.3 解鎖每局限 1 次瀕死「極限回天」保命！'],
    ['naruto-neji-vacuum-wall','柔拳・破山突進','vacuum-wall',7,9.4,195,'【Lv.7 近戰體術突進連擊】寧次化作高速殘影直接突進貼臉貫穿敵群，沿途雙掌連拍並於敵陣核心轟出近身重掌「八卦・破山突進！」震飛全場兼引爆封穴（數量卡 +1 次折返連突進）！'],
    ['naruto-neji-kaiten-expand','回天膨脹','kaiten-expand',8,0,0,'【Lv.8 回天系列專屬巨大化】永久膨脹「八卦掌・回天」、「火遁・回天」、「雷遁・回天」（含極限回天）與殘留炎陣！回天基礎半徑擴大 +20%～+85%（吃數量卡每張額外 +7%，上限 220／動態 260），強化彈反、震飛與吸寶範圍！'],
    ['naruto-neji-kaiten-extend','回天延續','kaiten-extend',9,0,0,'【Lv.9 回天系列專屬延時】永久延長「八卦掌・回天」、「火遁・回天」、「雷遁・回天」（含極限回天）的旋轉持續時間 +0.35～+1.40 秒（吃數量卡每張額外 +0.10 秒，單次回天上限 3.6 秒），同步追加旋轉斬擊波次並延長火遁八卦炎陣留存時間！'],
    ['naruto-neji-64palms','八卦・六十四掌','64palms',10,21.5,1120,'【Lv.10 終結奧義 → Lv.5 進化一百二十八掌】腳下展開正統翡翠綠八卦太極陣與八方卦象光柱封鎖敵群，寧次高速瞬步穿梭連點「二掌→四掌→八掌→十六掌→三十二掌→六十四掌！」（Lv.5 追加「一百二十八掌！！」），蓄力後終結一掌震飛全場並拉取所有經驗寶石！'],
    ['naruto-neji-air-wall','八卦・空壁掌','air-wall',11,12.8,260,'【Lv.11 第四次忍戰進階奧義・雙壁夾殺】雙掌併發超壓縮「八卦空壁掌」，於敵群兩側對稱展開巨大青白真空氣壁高速向中心夾擊對撞（數量卡 +1 對四面合圍）！夾碎沿途敵潮、直接粉碎敵方彈幕並於交會點引爆全員封穴破脈！'],
    ['naruto-neji-auto-kaiten','自動回天系統','auto-kaiten',12,0,0,'【Lv.12 感應護體・自動回天卡】儲存「自動回天卡」（初始 1 張，每升 1 級或吃數量卡上限 +1 張，最多 5 張，每 10 秒自動回復 1 張）！當敵方拋射物即將擊中寧次時，自動消耗 1 張卡短暫展開 0.85～1.25 秒小半徑回天接住並反彈彈幕（回天結束後需間隔 2.5 秒才會再次觸發）！']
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
        key==='kaiten-expand'?(idx===3?'【Lv.5 極限膨脹】回天系列基礎半徑 +85%、旋轉動態膨脹 +20%（半徑上限 220／動態 260）':'回天系列基礎半徑、動態膨脹幅度與蓄能上限提升'):
        key==='kaiten-extend'?(idx===3?'【Lv.5 極限延續】回天系列持續時間 +1.40 秒（單次回天上限 3.6 秒）、波次與炎陣延時強化':'回天系列旋轉持續時間、斬擊波次與殘留炎陣時間延長'):
        key==='auto-kaiten'?(idx===3?'【Lv.5 自動防禦網】自動回天卡上限提升至 5 張、回復加速至 8.4 秒/張':'自動回天卡上限 +1 張（最多 5 張）並縮短回充時間'):
        key==='byakugan'?(idx===1?'【Lv.3 覺醒】解鎖瀕死極限回天保命；暴擊率 +25%、經絡連鎖強化':'白眼暴擊率、移速、經絡連鎖與破穴掃描強化'):
        key==='vacuum-wall'?'破山擊氣浪波寬與威力提升；Lv.3 雙重破山浪':
        key==='air-wall'?'空壁掌夾擊範圍與對撞爆破大幅提升；Lv.3 追加四面合圍夾殺':
        (idx===3?'【Lv.5 終極進化】解鎖「八卦一百二十八掌！！」終結清屏':'翡翠綠八卦陣半徑與連掌爆發傷害大幅提升'),
        m:(key==='byakugan'||key==='kaiten-expand'||key==='kaiten-extend'||key==='auto-kaiten')?{}:{...u.m}
      })),
      source_url:nejiSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-konan','式紙之盾・舞紙群','paper-shield',1,0,26,'【Lv.1 核心主輸出＋防彈紙盾】參考我愛羅砂護衛！成群雪白小紙片圍繞飛舞（基礎 8～22 片，每張數量卡 +3 片、上限 80 片）：平時飛撲連斬敵人並貼起爆符，並主動攔截敵方飛行物／子彈，消耗後自動重組補回！'],
    ['naruto-konan-shuriken','式紙・紙飛機','shuriken',2,5.2,125,'【Lv.2 貫穿紙飛機】每 5.2 秒射出 1 架純白摺紙飛機（吃數量卡每張 +1 架、吃忍具連彈自動彈跳追敵），高速貫穿敵群並疊加起爆符，每次升級穿透 +1（基礎 1 穿透 → 滿級 5 穿透）！'],
    ['naruto-konan-ice-paper','冰紙・霜封舞紙','ice-paper',3,5.6,0,'【Lv.3 純緩速控場・無傷害】每 5.6 秒自動散射 6～14 片寒霜冰紙（吃數量卡）穿過敵群並附著冰霜，使小怪大幅緩速 45%～70%（持續 2.6～4.2 秒）、首領緩速 20%～36%，全程無傷害，專司拉扯控場！'],
    ['naruto-konan-butterflies','式紙之舞・紙蝶群','butterflies',3,15.0,125,'【Lv.3 偶發追蹤紙蝶】每 15 秒自袖口釋放成群發光純白摺紙蝴蝶（數量卡 +1），優雅追蹤敵群並炸出大片起爆火光！'],
    ['naruto-konan-thunder-shield','式紙雷盾・紫電舞紙','thunder-shield',4,0,34,'【Lv.4 雷系紙盾進化】為舞紙群注入高壓雷電！紙盾上限額外 +1～4 片，紙片斬擊附帶真實雷屬性傷害與 1～3 目標連鎖閃電麻痺；受擊格擋時觸發周身雷電反擊（冷卻 2.5 秒），全身環繞跳動電弧！'],
    ['naruto-konan-clone','紙分身・式紙散化','clone',5,23.0,680,'【Lv.5 偶發聚怪＋式紙散化】每 23 秒原地留下純白紙分身吸引敵潮並賦予 45% 式紙減傷，1.4 秒後優雅散化成 12～28 片純白式紙（吃數量卡）自動飛向附近敵人斬擊！'],
    ['naruto-konan-angel','神之紙者・天使降臨','angel',6,0,0,'【Lv.6 常駐紙天使雙翼覺醒】永久展開層疊白紙天使雙翼無腳懸浮飛行，舞紙群數量與攻速大幅強化、移速 +14%～26%、暴擊 +18%～38%、全紙技增傷；Lv.3 解鎖致命傷害「式紙散化」無敵重生保命！'],
    ['naruto-konan-600b','神之紙者・紙海齊攻','600b',7,36.0,3800,'【Lv.7 終極大範圍紙群奧義】每 36 秒召喚 28～72 片巨量起爆式紙群（吃數量卡）在空間成群高速旋轉蓄勢，大範圍鎖定全場敵人一次性齊撲總攻引爆並吸滿寶石！']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of konanDesigns){
    const design={
      name,mode:'konan-'+key,icon:id,type:key==='ice-paper'?'ice':key==='thunder-shield'?'electric':key==='angel'||key==='paper-shield'?'flying':'fire',learnLevel,cd,dmg,
      range:key==='600b'?450:key==='butterflies'?420:360,
      radius:key==='600b'?270:key==='clone'?185:key==='paper-shield'||key==='thunder-shield'?165:key==='ice-paper'?145:115,
      passive:true,autoCast:key!=='angel'&&key!=='paper-shield'&&key!=='thunder-shield',
      ups:konanUps.map((u,idx)=>({...u,t:
        key==='paper-shield'?'護衛小紙片數量 +2、切割攻速與紙花連鎖起爆傷害大幅提升':
        key==='thunder-shield'?'雷系紙盾上限 +1、雷屬性附加傷害、連鎖閃電目標與受擊反電威力提升':
        key==='ice-paper'?'冰紙數量 +2、緩速幅度與冰霜持續時間提升，冷卻縮短（維持無傷害）':
        key==='shuriken'?'紙飛機穿透 +1、威力與起爆傷害大幅提升（吃數量卡與忍具連彈）':
        key==='butterflies'?'追蹤紙蝶數量、爆破半徑與火焰傷害提升':
        key==='clone'?'紙分身誘餌聚怪範圍與散化紙片威力大幅提升；Lv.4 雙分身':
        key==='angel'?(idx===1?'【Lv.3 覺醒】解鎖致命傷害「式紙散化・天使重生」保命；舞紙群強化':'天使雙翼移速、暴擊、全紙技與舞紙群威力強化'):
        '紙海齊攻召喚紙片數量、大範圍索敵與總攻爆破傷害大幅提升',
        m:key==='angel'||key==='thunder-shield'||key==='ice-paper'?{}:{...u.m}
      })),
      source_url:konanSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-newton','萬有引力・黃金蘋果樹林','apple',1,4.4,30,'【Lv.1 走位種樹＋果園連環落果】在戰場種出掛滿紅蘋果的黃金蘋果樹（最多 7 棵）！敵人靠近落果並依第三定律越彈越大（第 3 彈變超重力金蘋果炸裂，吃忍具連彈 +1）；太陽系行星飛過果樹還會直接把蘋果掃下來！'],
    ['naruto-newton-cradle','開普勒・太陽系行星公轉','cradle',2,0,68,'【Lv.2 常駐太陽系星軌護衛】牛頓化身太陽！水星、金星、地球（帶小月球）、火星、木星、帶光環土星依開普勒第二定律繞身公轉（近日點暴衝彗星尾、順手吸寶石、土星環切碎敵方子彈，經過蘋果樹還會震落金蘋果），每級 +1 顆行星！'],
    ['naruto-newton-gravity','萬有引力・天墜隕星','gravity',4,7.0,215,'【Lv.4 聚怪隕星轟炸＋震落滿樹蘋果】展開紫金萬有引力魔法陣強吸敵潮，從天外拉下燃燒電漿拖尾的巨型天體隕星轟然砸落，炸出持續灼燒的熔岩重力坑，並震動附近黃金蘋果樹一次震落滿樹蘋果狂砸！'],
    ['naruto-newton-tide','萬有引力・月潮雙星刃','tide',5,6.4,155,'【Lv.5 月球潮汐海嘯＋灌溉蘋果林】以萬有引力拉起碧藍銀白雙弧潮汐浪刃橫掃全場，將敵潮像海浪般沖飛聚團，並灌溉經過的黃金蘋果樹延長壽命、瞬間催熟 3 顆金蘋果連環砸敵！'],
    ['naruto-newton-optics','經典光學・三稜鏡彩虹光網','optics',6,23.2,1180,'【Lv.6 1666 旋轉三稜鏡折射結界】在敵潮周圍召喚 3 面高速公轉收束的水晶三稜鏡，純白太陽光折射成 7 道彩虹極光雷射網絞殺全場，最後三鏡合體引爆全光譜日冕超新星清屏！'],
    ['naruto-newton-calculus','反重力・天球星盤覺醒','calculus',8,11.8,265,'【Lv.8 懸浮星盤＋反重力浮空重摔】腳下展開金色旋轉星盤常駐移速／暴擊／增傷，週期發動反重力光柱將周圍敵群舉上半空再轟然重摔砸地；Lv.3 解鎖瀕死反重力無敵保命！']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of newtonDesigns){
    const design={
      name,mode:'newton-'+key,icon:id,type:key==='optics'?'fire':key==='calculus'||key==='tide'?'electric':'psychic',learnLevel,cd,dmg,
      range:key==='optics'?360:key==='gravity'?330:320,
      radius:key==='optics'?230:key==='gravity'||key==='tide'?165:90,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='apple'?'黃金蘋果樹上限、蘋果傷害與第三定律連彈次數提升（吃數量卡與忍具連彈）':
        key==='cradle'?'太陽系繞身行星 +1 顆、近日點暴衝傷害與刮樹落果威力大幅提升':
        key==='gravity'?'天墜隕星顆數增加、重力聚怪半徑與熔岩重力坑傷害大幅提升':
        key==='tide'?'月潮雙星刃波數與寬度增加、沖聚傷害與蘋果樹灌溉連落強化':
        key==='optics'?'旋轉三稜鏡光譜雷射傷害與全光譜日冕超新星清屏爆發大幅提升':
        (idx===1?'【Lv.3 覺醒】解鎖瀕死反重力無敵震飛保命；反重力重摔威力提升':'移速、暴擊率、全招增傷與反重力浮空重摔範圍與威力提升'),
        m:key==='calculus'?{}:{...u.m}
      })),
      source_url:physicsSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-einstein','光電效應・量子彈珠檯','photon',1,1.92,30,'【Lv.1 諾貝爾物理學獎】射出高頻紫金量子波刃（吃數量卡與忍具連彈真實彈跳），命中敵人瞬間爆出 3～5 道熾烈青光自由電子像彈珠般射穿周圍敵群！'],
    ['naruto-einstein-relativity','雙生子悖論・光速分身','relativity',2,0,38,'【Lv.2 常駐光速瞬移雙生夥伴】召喚常駐銀白光速雙生愛因斯坦以光速殘影瞬移十字連斬敵群！打滿 4 斬化作流星飛回本體「重逢同步時鐘」，引爆金色時空震波並吸滿寶石！'],
    ['naruto-einstein-general','狹義相對論・羅馬時鐘定格','general',4,14.0,245,'【Lv.4 THE WORLD 時間定格齊爆】閃現時空漣漪並展開雙層黃金羅馬大鐘凍結敵人與彈幕，定格期間所有攻擊在敵人頭上刻下時間裂紋並增幅 +40% 蓄積，時間恢復瞬間全場同時引爆！'],
    ['naruto-einstein-laser','受激輻射・量子軌道雷射砲','laser',5,6.2,165,'【Lv.5 雷射之父・全分身同步齊射】愛因斯坦與所有光速雙生分身同步瞄準怪群齊射貫穿全屏的青白高能軌道雷射！若雷射穿過星際蟲洞，更會從另一端蟲洞折射分裂成 3 道雷射橫掃全場！'],
    ['naruto-einstein-blackhole','廣義相對論・卡岡圖雅黑洞','blackhole',6,23.5,1040,'【Lv.6 星際效應雙層透鏡黑洞】展開上下雙重重力透鏡與螺旋星塵吸積盤吞噬全場敵潮，拉扯敵人麵條化後經過 0.18 秒奇點純白切線歸點，炸開 E=mc² 滅世超新星清屏！'],
    ['naruto-einstein-unified','愛因斯坦-羅森橋・星際蟲洞','unified',8,12.8,275,'【Lv.8 雙星門空投＋折射雷射＋吸寶】常駐移速／暴擊／冷卻加速，開啟藍粉雙星雲蟲洞把敵群空投砸向另一群敵人、瞬吸全圖寶石並折射量子雷射；Lv.3 解鎖瀕死「時間倒流」保命！']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of einsteinDesigns){
    const design={
      name,mode:'einstein-'+key,icon:id,type:key==='photon'||key==='unified'||key==='laser'?'electric':'psychic',learnLevel,cd,dmg,
      range:key==='blackhole'||key==='laser'?420:key==='general'?330:350,
      radius:key==='blackhole'?270:key==='general'?152:92,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='photon'?'光子波刃彈數、自由電子爆射數量與威力提升（吃數量卡與忍具連彈）':
        key==='relativity'?'光速雙生分身數量增加、瞬移連斬傷害與重逢同步震波威力大幅提升':
        key==='general'?'羅馬時鐘定格範圍、持續時間與時間恢復同時結算爆發威力提升':
        key==='laser'?'量子軌道雷射寬度、穿透傷害與蟲洞折射分裂威力大幅提升':
        key==='blackhole'?'卡岡圖雅黑洞吞噬半徑、吸積盤撕裂與 E=mc² 滅世光爆威力大幅提升':
        (idx===1?'【Lv.3 覺醒】解鎖瀕死「時間倒流」無敵回血保命；蟲洞空投強化':'移速、暴擊、全技能冷卻加速與星際蟲洞空投轟擊威力提升'),
        m:key==='unified'?{}:{...u.m}
      })),
      source_url:physicsSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-choji','部分倍化・巨臂橫掃','kunai',1,2.65,195,'【Lv.1 重裝肉坦＋純近戰巨拳橫掃】天生高血量與常駐 12% 減傷；場上掉落「脆金洋芋片」吃下回復 6% 最大生命（至少 16 HP）、永久 +6 上限（最多 +72）並增重膨脹體型！從本體伸出比全身還大的部分倍化巨拳沉穩橫掃前方 155° 敵群並震出近戰震地衝擊（絕不丟擲忍具）；吃完洋芋片 3 秒內或每第 4 拳觸發金紅暴怒巨拳！'],
    ['naruto-choji-tank','肉彈針戰車・本體翻滾','spiky-tank',2,28.0,265,'【Lv.2 本體變形碾壓＋減傷 +30%】丁次本體直接縮成高速旋轉的巨型針刺肉彈戰車由方向鍵即時操控衝撞！移速 +52%、翻滾期間額外減傷 +30%、犁出深褐土溝、撞碎敵彈並自動吸取寶石；翻滾期間收起雙手絕不亂打，專心衝撞碾壓（冷卻於翻滾結束後才開始計算）；Lv.4 或過載時同步召喚父親秋道丁座戰車交錯夾擊爆出合擊震波！'],
    ['naruto-choji-palm','部分倍化・超張手','mega-palm',4,14.0,510,'【Lv.4 雙肩巨掌合拍聚怪】從丁次左右雙肩真實伸出兩條倍化手臂與五指漫畫巨掌，在丁次面前「啪！」合拍將敵潮聚攏拍扁並刻下「龜裂破防印記」！Lv.4 解鎖父子對角雙連拍，蝶化期間附加粉紫翅脈震波！'],
    ['naruto-choji-pills','秋道三色秘藥','three-pills',5,0,220,'【Lv.5 菠菜・咖哩・辣椒丸】身側公轉三色實體秘藥球（再疊 2% / 5% / 8% 減傷），卡路里滿 100% 自動吞藥爆出天際查克拉光柱與 6 秒燃脂火焰過載！Lv.5 辣椒丸解鎖每局 1 次瀕死 28% HP「極限蝶化覺悟」展開守護同伴光環並立即進入蝶化變身！'],
    ['naruto-choji-butterfly','破繭蝶化・蝶彈爆擊','butterfly-bomb',6,40.0,4100,'【Lv.6 專屬 6 秒蝶化變身窗口】丁次切換為專屬蝶化形態精靈（雙層璀璨青藍查克拉蝶翼），移速 +20%、燃燒卡路里並將普攻化為高速蝶彈連打撒落星芒鱗粉雨！開場破繭震波＋終盤全屏級「蝶彈爆擊」刻出巨型蝶紋裂谷並瞬吸寶石！'],
    ['naruto-choji-stomp','超倍化・巨人降臨','super-stomp',8,19.0,1850,'【Lv.8 本體 2.65 倍巨人化連砸】丁次本體瞬間膨脹為 2.65 倍超倍化巨人，舉起雙漫畫巨拳向周圍戰場交錯重砸爆出三層折線裂谷與飛濺巨石！高階與蝶化時召喚父親秋道丁座巨拳協戰聚怪、丁次重砸收尾！']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of chojiDesigns){
    const design={
      name,mode:'choji-'+key,icon:id,type:key==='butterfly-bomb'||key==='three-pills'?'fire':'fighting',learnLevel,cd,dmg,
      range:key==='butterfly-bomb'||key==='spiky-tank'?420:360,
      radius:key==='butterfly-bomb'?340:key==='super-stomp'?245:key==='mega-palm'?175:185,
      passive:true,autoCast:true,
      ups:physicsUps.map((u,idx)=>({...u,t:
        key==='kunai'?'部分倍化巨拳橫掃半徑、震地衝擊範圍與暴怒巨拳威力大幅提升':
        key==='spiky-tank'?'本體肉彈針戰車持續時間、半徑與碾壓威力提升（Lv.4 解鎖父親丁座雙戰車夾擊）':
        key==='mega-palm'?'雙肩五指超張手合拍半徑與聚怪破防威力提升（Lv.4 解鎖父子對角雙連拍）':
        key==='three-pills'?(idx===3?'【Lv.5 紅・辣椒丸】全傷 +28% 並解鎖瀕死 28% HP「極限蝶化覺悟」直接變身蝶化':idx===1?'【Lv.3 黃・咖哩丸】解鎖第二顆秘藥球、金黃光柱過載與聚怪強化':'卡路里充能加速與吞藥光柱爆環威力大幅提升'):
        key==='butterfly-bomb'?'蝶化變身窗口強化、蝶彈爆擊清屏半徑與連環波數威力大幅提升':
        '超倍化巨人雙拳重砸半徑、折線裂谷威力與丁座協戰連砸強化',
        m:key==='three-pills'?{}:{...u.m}
      })),
      source_url:chojiSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-haku','急所千本・連射','senbon',1,1.15,24,'【Lv.1 連發千本＋寒霜疊層】自動向附近敵人高速擲出 3～7 根銀藍千本（吃數量卡每張 +1 根、吃忍具連彈自動彈跳），命中疊加「寒霜」並微緩速；疊滿 3 層引爆「急所碎冰」範圍冰爆！'],
    ['naruto-haku-suisho','單手結印・千殺水翔','suisho',2,6.4,58,'【Lv.2 單手結印凝水齊射】短暫結印懸浮 6～15 根結晶水針（吃數量卡每張 +2 根、吃忍具連彈自動彈跳），隨後穿透齊射敵群（穿透 2），命中寒霜目標額外造成 +25% 穿刺傷並快速疊層！'],
    ['naruto-haku-ice-wall','冰遁・玄冰鏡盾','ice-wall',3,0,85,'【Lv.3 常駐環繞冰鏡護盾】召喚 2～5 面六邊玄冰棱鏡環繞護身（吃數量卡每張 +1 面），主動攔截敵方飛行子彈並反射高傷追蹤「鏡折冰針」；近身撞擊敵人則冰寒震退並進入充能！'],
    ['naruto-haku-mist','霧隱之術・無聲寒域','mist',4,13.5,0,'【Lv.4 霧隱領域控場增益】每 13.5 秒展開高通透冰霧寒域持續 4.2 秒：域內敵人大幅緩速並每秒疊加寒霜（碎冰傷 +35%）；白身處霧內獲得移速 +16%～28% 與暴擊 +18%～38%！'],
    ['naruto-haku-ice-spikes','冰遁・千本冰棘陣','ice-spikes',5,10.8,135,'【Lv.5 破土冰棘真實冰封】每 10.8 秒在密集敵群腳下破土召喚 3～7 座晶瑩冰棘柱（吃數量卡每張 +1 座），真實冰封普通小怪 0.9～1.35 秒（首領緩速），1.15 秒後冰柱爆裂二次群傷！'],
    ['naruto-haku-mirrors','秘術・魔鏡冰晶','mirrors',6,27.5,950,'【Lv.6 終極秘術・環形鏡陣】展開 8～24 面高聳立體魔鏡冰晶環繞敵群（吃數量卡每張 +2 面），白戴上霧隱面具在鏡間進行 6～12 輪神速直線穿鏡斬擊並齊射交叉千本雨，壓軸全鏡碎裂大爆發並磁吸寶石！']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of hakuDesigns){
    const design={
      name,mode:'haku-'+key,icon:id,type:key==='suisho'?'water':'ice',learnLevel,cd,dmg,
      range:key==='suisho'?440:key==='mirrors'?420:key==='senbon'?410:360,
      radius:key==='mirrors'?255:key==='mist'?210:key==='ice-spikes'?68:52,
      passive:true,autoCast:key!=='ice-wall',
      ups:hakuUps.map(u=>({...u,t:
        key==='senbon'?'千本連發數量 +1、攻速與命中傷害提升（吃數量卡與忍具連彈）':
        key==='suisho'?'千殺水翔凝水針數 +2、冷卻縮短並提升對寒霜目標的穿刺傷害':
        key==='ice-wall'?'玄冰鏡盾面數與充能速度提升，強化攔彈反射冰針威力':
        key==='mist'?'霧隱寒域範圍擴大、緩速幅度及白在霧內的移速／暴擊大幅提升':
        key==='ice-spikes'?'千本冰棘柱數 +1、冰封時間與破土／碎裂雙段傷害大幅提升':
        '魔鏡冰晶面數 +2、鏡間穿斬輪數與壓軸全鏡崩裂大爆發傷害大幅提升',
        m:key==='mist'?{}:{...u.m}
      })),
      source_url:hakuSource,desc:desc+' 學會即生效，不占主動槽。'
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
    ['naruto-zabuza','斬首大刀・斷頭格擋','cleave',1,4.40,105,'【Lv.1 原作斬首大刀體術＋飲血鍛刃】零投射物！揮舞 30kg 巨型斬首大刀 2.5D 橫掃（附地面巨刃陰影與抬升刀弧），揮刀瞬間實體劈碎弧內敵方飛彈（格擋 +6 血鐵）！命中掛上裂鐵移動流血並吸收血液修復刀身（三階血鐵鍛刃：最高刀長 +58%、揮速 +35%、三階重斬飲血回血）。數量卡追加反手雙向大輪斬！'],
    ['naruto-zabuza-mist','霧隱・無聲殺人術','mist',2,26,135,'【Lv.2 霧隱之術＋迷霧致盲混亂＋霧影殘像暗殺】偶爾召喚低遮蔽 2.5D 大範圍濃霧（冷卻 18～26 秒，最多 1 片），令霧內敵人迷失目標、頭頂浮現「？」四處亂走亂射不知該攻擊誰，並減速延緩遠程射擊；在霧內走位與斬擊疊加「無聲」（最高 -38% 斬擊冷卻、+18% 移速），步行蓄滿從霧中派出「霧影殘像」繞至敵人死角背後背刺重劈（不強制瞬移本體）！'],
    ['naruto-zabuza-prison','水分身・水牢破斬','prison',3,9.6,160,'【Lv.3 水分身＋水牢之術連動】忠實解決「水牢須結印無法移動」的原作限制——召喚半透明藍色「水分身」留守結印維持 2.5D 懸浮水牢球（小怪真定身不傷人、首領緩速 +30% 易傷），讓本體自由移動並親手用大刀劈破水牢引爆 180% 震爆＋水分身爆散＋+45 血鐵！數量卡增加同時水分身與水牢球數（1→2→3）。'],
    ['naruto-zabuza-dragon','水遁・水龍彈之術','dragon',4,8.6,145,'【Lv.4 2.5D 躍空巨龍・非小彈幕】從 2.5D 泡沫漩渦沖天而起的單條多節立體水龍，帶真實高度弧線與貼地縮放陰影，高壓貫穿壓制並擊退敵線，墜落時引爆高聳 2.5D 立體水柱！數量卡追加雙龍交錯盤旋衝擊。'],
    ['naruto-zabuza-waterfall','水遁・大瀑布之術','waterfall',5,10.2,120,'【Lv.5 2.5D 立體海嘯推進牆】捲浪白色浪冠與垂直藍水幕橫推戰場，將散落敵群實體推擠聚攏成排送入斬首大刀射程；撞牆或推進水牢內觸發額外水壓碎擊傷害！數量卡加寬浪牆並追加次波湧浪。'],
    ['naruto-zabuza-demon','霧隱鬼人・修羅一文字','demon',6,14.5,235,'【Lv.6 資源驅動鬼人覺醒】血鐵蓄滿 100 自動覺醒 5.4～6.8 秒「霧隱鬼人」（背後浮現血紅鬼氣、刀身全面赤化、斬擊範圍 +55%、攻速 +35%、傷害 +32%，擊殺延長最高 +2s），收尾斬出 2.5D 傾斜血線「修羅一文字」處決殘敵並磁吸經驗！'],
    ['naruto-zabuza-triple','斬首大刀・三連斬','triple',3,0,130,'【Lv.3 累積斬擊連段被動】每累積 10／8／6／4／2 下斬首大刀主斬擊，立即觸發「三連斬」：正手重斬後 0.22 秒反手金白二斬、0.44 秒追加 360° 大範圍烈焰金紅終結旋斬（範圍 +18%、最高 158% 威力、全段含格擋飛彈／破水牢／裂鐵流血，不重置主冷卻、不無限連鎖）。']
  ];
  for(const [id,name,key,learnLevel,cd,dmg,desc] of zabuzaDesigns){
    const design={
      name,mode:'zabuza-'+key,icon:id,type:key==='mist'||key==='prison'||key==='dragon'||key==='waterfall'?'water':'dark',learnLevel,cd,dmg,
      range:key==='demon'?380:key==='waterfall'?380:key==='dragon'?380:key==='mist'?240:key==='prison'?340:160,
      radius:key==='mist'?220:key==='waterfall'?220:key==='dragon'?105:key==='prison'?90:key==='cleave'?134:key==='triple'?160:60,
      passive:true,autoCast:key!=='demon'&&key!=='triple',
      ups:zabuzaUps.map((u,ui)=>({...u,t:
        key==='cleave'?'斷頭橫斬基礎半徑擴大、弧角更寬、冷卻更短，格擋血鐵與裂鐵流血傷害提升':
        key==='mist'?'2.5D 霧區更大更久、減速干擾更強並強化無聲背刺斬威力':
        key==='prison'?'水分身＋水牢半徑擴大、破牢震爆與分身爆散傷害大幅提升（數量+1 增加水牢組數）':
        key==='dragon'?'2.5D 躍空水龍傷害、高壓擊退與墜落水柱爆發大幅提升（數量+1 追加雙龍）':
        key==='waterfall'?'大瀑布海嘯浪牆更寬更遠、推擠傷害與撞牆／合流碎擊提升（數量+1 追加次波）':
        key==='triple'?['每 8 下主斬擊觸發三連斬（原 10 下），二／三段傷害提升','每 6 下主斬擊觸發三連斬（原 8 下），二／三段傷害提升','每 4 下主斬擊觸發三連斬（原 6 下），二／三段傷害提升','每 2 下主斬擊觸發三連斬（原 4 下），三段終結斬威力全面解放'][ui]:
        '鬼人覺醒持續更久、冷卻更短且壓軸修羅一文字處決線更寬更痛',
        m:{...u.m}
      })),
      source_url:zabuzaSource,desc:desc+' 學會即生效，不占主動槽、不吃忍具連彈。'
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
  guide.innerHTML = '<div class="box"><div class="naruto-skill-heading"><h2>忍術圖鑑與來源</h2><button class="btn small ghost" id="naruto-skills-close">返回</button></div><p class="sub">角色與忍術參考官方動畫、角色資料與遊戲說明；傷害、冷卻、範圍、回復與自動連段皆為本跨界版改編，也包含角色後期能力。中文採常見譯名。鳴人 Lv.9 可學九尾查克拉外衣；佐助所有忍術（千鳥、草薙劍環繞、豪火球、寫輪眼、風魔手裏劍）學會即自動常駐施放，不需手動切招。僅開放各角色的特色忍術。特色技能達學習等級時會優先出現一次；略過後仍可隨機抽到；角色招式池互不混用。控制、輔助與直線貫穿不等同全周範圍傷害。</p><div class="naruto-skill-entries"></div></div>';
  function activationLabel(move) {
    if (['naruto-shikamaru','naruto-gaara','naruto-tenten','naruto-pain','naruto-temari','naruto-lee-pursuit','naruto-kimimaro'].includes(move.id)) return '常駐普攻 · 不用選招 · 不占主動槽';
    if (move.id==='naruto-gates') return '自動開門 · 維持15秒（5+10） · 演出5秒後CD25秒 · 週期30秒 · 不占主動槽';
    if (move.autoCast) return '常駐自動施放 · 不需選招 · 不占主動槽';
    if (move.passive) return '常駐被動 · 學會即生效 · 不占主動槽';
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
