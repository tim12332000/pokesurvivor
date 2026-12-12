/* Rasengan accents follow the orb painted into each authored pose. Render only. */
(() => {
  'use strict';
  if(G.NarutoRasenganVFX)return;
  const TAU=Math.PI*2,PX=G.Sprites.PX;
  // Centers/radii measured in naruto-skills-v2.png's cropped frame coordinates.
  // Recheck against the atlas when replacing naruto-rasengan's authored poses.
  const orbPoints=[[62,148,12],[114,132,24],[274,115,31]];
  const colors=['#1767aa','#35bfff','#9feaff','#ffffff'];
  const snap=n=>Math.round(n/PX)*PX;
  function dot(ctx,x,y,color,size=PX){ctx.fillStyle=color;ctx.fillRect(snap(x),snap(y),size,size)}
  function line(ctx,x,y,tx,ty,color){
    const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/PX));
    for(let i=0;i<=n;i++)dot(ctx,x+(tx-x)*i/n,y+(ty-y)*i/n,color);
  }
  function arc(ctx,x,y,r,a,length,color,flat=.65){
    const n=Math.max(2,Math.ceil(r*length/PX));
    for(let i=0;i<=n;i++){const t=a+length*i/n;dot(ctx,x+Math.cos(t)*r,y+Math.sin(t)*r*flat,color)}
  }
  function ribbon(ctx,path,color,opacity,steps=26,thickness=1){
    ctx.save();let previous=path(0);
    for(let i=1;i<=steps;i++){
      const u=i/steps,p=path(u);ctx.globalAlpha=opacity*(1-u)**.65;
      line(ctx,previous.x,previous.y,p.x,p.y,color);
      if(thickness>1&&u<.65){
        const dx=p.x-previous.x,dy=p.y-previous.y,len=Math.hypot(dx,dy)||1;
        line(ctx,previous.x-dy/len*PX,previous.y+dx/len*PX,p.x-dy/len*PX,p.y+dx/len*PX,color);
      }
      previous=p;
    }
    ctx.restore();
  }
  function point(anim,pose,x,y){
    if(pose?.key!=='naruto-rasengan'||!orbPoints[pose.frame])return null;
    const form=G.KyuubiForm?.poseFor(anim);
    if(form&&['up','down'].includes(form.direction)){
      if(!form.orb)return null;
      const [ox,oy,r]=form.orb,k=55/form.bodyHeight*(anim.scale||1);
      return {x:x+(ox-form.anchor[0])*k,y:y+(oy-form.anchor[1])*k,r:r*k,scale:anim.scale||1};
    }
    const asset=window.AnimationAssets?.get(pose.key),frame=asset?.frames[pose.frame];
    if(!frame)return null;
    const [ox,oy,r]=orbPoints[pose.frame],scale=64/asset.bodyHeight*(anim.scale||1);
    const side=!!pose.mirror!==!!frame.mirror?-1:1;
    return {x:x+(ox-frame.anchor[0])*scale*side,y:y+(oy-frame.anchor[1])*scale,r:r*scale,scale:anim.scale||1};
  }
  function hand(owner){const pose=G.AnimationLab?.stateFor(owner.anim);return point(owner.anim,pose,owner.x,owner.y)}
  G.VFX.SHAPES['naruto-rasengan-flow']={w:19,h:19,frames:12,gen(P,f){
    for(let i=0;i<3;i++){
      const a=f*TAU/12+i*TAU/3,r=3+i*2;
      P.arc(9,9,r,a,a+Math.PI*1.3,i===1?'m':'w');
      P.arc(9,9,r-1,a+.2,a+1,'l');
    }
  }};
  G.VFX.SHAPES['naruto-rasengan-contact']={w:35,h:29,frames:5,gen(P,f){
    for(let i=0;i<5;i++){
      const a=i*TAU/5+f*.4,r=5+f*2;
      P.arc(17,14,r,a,a+.8,i%2?'w':'l');
      P.line(17+Math.cos(a)*r,14+Math.sin(a)*r*.8,17+Math.cos(a)*(r+4),14+Math.sin(a)*(r+4)*.8,'m');
    }
  }};
  G.VFX.SHAPES['naruto-rasengan-pressure']={w:33,h:33,frames:12,gen(P,f){
    for(let i=0;i<4;i++){
      const a=f*TAU/12+i*TAU/4,r=10+i%2*3;
      P.arc(16,16,r,a,a+1.3,'l');
      P.arc(16,16,r-1,a+.15,a+1.25,'w');
      P.arc(16,16,r-2,a+.4,a+1,'w');
      const t=a+1.3;P.line(16+Math.cos(t)*r,16+Math.sin(t)*r,16+Math.cos(t+.2)*(r+2),16+Math.sin(t+.2)*(r+2),'m');
    }
  }};
  function drawOrb(ctx,anim,pose,x,y,opts={}){
    const p=point(anim,pose,x,y);if(!p||opts.flash)return;
    // Open filaments animate the existing ball; no second opaque sphere is drawn.
    G.VFX.draw(ctx,'naruto-rasengan-flow','naruto-blue',p.x,p.y,
      {frame:Math.floor((pose.age||0)*24),scale:p.r/18,alpha:(opts.alpha??1)*.9});
    const q=pose.phase==='charge'?Math.min(1,(pose.age||0)/.6):1;
    G.VFX.draw(ctx,'naruto-rasengan-pressure','naruto-blue',p.x,p.y,
      {frame:Math.floor((pose.age||0)*24),scale:(p.r+(7+q*17)*p.scale)/28,alpha:(opts.alpha??1)*(.45+q*.55)});
  }
  function drawAir(ctx,f){
    const p=hand(f.owner);if(!p)return;
    ctx.save();
    if(f.phase==='charge'){
      const q=Math.min(1,f.phaseAge/Math.max(.01,f.m.charge)),age=f.phaseAge;
      const orbR=(28+q*48)*p.scale;
      const ox=f.owner.x,oy=f.owner.y;
      // Ultimate startup spotlight: swirling ground chakra vortex + converging energy beams!
      ctx.globalAlpha=(.22+q*.35);
      ctx.strokeStyle='#35bfff';ctx.lineWidth=3;
      ctx.beginPath();ctx.ellipse(ox,oy,120*(1-q*.45),86*(1-q*.45),0,0,TAU);ctx.stroke();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(ox,oy,72+q*28,52+q*20,0,0,TAU);ctx.stroke();
      // 16 converging chakra rays pulling inward into the giant charging sphere
      ctx.globalAlpha=.35+q*.55;
      for(let i=0;i<16;i++){
        const a=i*TAU/16+age*4.5,outerR=(155-q*75)*p.scale;
        ctx.strokeStyle=i%3===0?'#ffffff':i%3===1?'#7ce2ff':'#ffd86b';
        ctx.lineWidth=i%2===0?3:1.5;
        ctx.beginPath();
        ctx.moveTo(p.x+Math.cos(a)*outerR,p.y+Math.sin(a)*outerR*.75);
        ctx.lineTo(p.x+Math.cos(a)*orbR*.85,p.y+Math.sin(a)*orbR*.85);
        ctx.stroke();
      }
      // Colossal glowing Oodama charging sphere + crackling golden-cyan arcs
      ctx.globalAlpha=.45+q*.45;
      ctx.fillStyle='#1488f5';
      ctx.beginPath();ctx.arc(p.x,p.y,orbR*1.5,0,TAU);ctx.fill();
      ctx.globalAlpha=.78+q*.22;
      ctx.fillStyle='#8ce8ff';
      ctx.beginPath();ctx.arc(p.x,p.y,orbR*.92,0,TAU);ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(p.x,p.y,orbR*.50,0,TAU);ctx.fill();
      for(let i=0;i<14;i++){
        const a=i*TAU/14+age*13,r=(32+48*(1-q)+(i%2)*9)*p.scale;
        ribbon(ctx,u=>{const angle=a-u*2.2,rr=r+u*26*p.scale;return {x:p.x+Math.cos(angle)*rr,y:p.y+Math.sin(angle)*rr*.7-u*u*14*p.scale}},colors[2+i%2],.6+q*.4,20,2);
      }
      arc(ctx,p.x,p.y,orbR+10*p.scale,age*16,2.1,colors[3]);
    }else if(f.phase==='strike'){
      const q=Math.min(1,f.phaseAge/.18),dx=Math.cos(f.aim),dy=Math.sin(f.aim);
      const sx=p.x+dx*q*56,sy=p.y+dy*q*42;
      ctx.globalAlpha=.85;
      ctx.fillStyle='#35bfff';
      ctx.beginPath();ctx.arc(sx,sy,40*p.scale,0,TAU);ctx.fill();
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(sx,sy,22*p.scale,0,TAU);ctx.fill();
      for(let i=0;i<4;i++)arc(ctx,sx,sy,(28+i*10)*p.scale,f.t*20+i*1.6,2.1,colors[i===0?3:2],.85);
    }else if(f.phase==='dash'){
      const dx=Math.cos(f.aim),dy=Math.sin(f.aim);
      for(let i=-2;i<=2;i++){
        ribbon(ctx,u=>{
          const back=(7+u*(125-Math.abs(i)*12))*p.scale;
          const side=(i*(5+u*15)+Math.sin(f.t*19+u*5+i*1.7)*u*16)*p.scale;
          return {x:p.x-dx*back-dy*side,y:p.y-dy*back+dx*side-u*u*24*p.scale};
        },colors[i===0?3:2],i===0?.95:.65,38,i===0?2:1);
      }
      ctx.globalAlpha=.8;arc(ctx,p.x,p.y,p.r+8*p.scale,f.phaseAge*21,1.5,colors[3]);
    }
    ctx.restore();
  }
  function drawGround(ctx,f){
    if(f.phase!=='impact')return;
    const q=Math.min(1,f.phaseAge/1.05),ease=1-(1-q)**3,r=f.m.radius*ease;
    ctx.save();
    // Colossal glowing cyan-white shockwave floor fill + quintuple expanding rings
    ctx.globalAlpha=(1-q)*.42;
    ctx.fillStyle='#24b8ff';
    ctx.beginPath();ctx.ellipse(f.x,f.y,r,r*.74,0,0,TAU);ctx.fill();
    ctx.globalAlpha=(1-q)*.98;
    ctx.strokeStyle='#ffffff';ctx.lineWidth=7;
    ctx.beginPath();ctx.ellipse(f.x,f.y,r,r*.74,0,0,TAU);ctx.stroke();
    ctx.strokeStyle='#35bfff';ctx.lineWidth=5;
    ctx.beginPath();ctx.ellipse(f.x,f.y,r*.80,r*.59,0,0,TAU);ctx.stroke();
    ctx.strokeStyle='#9feaff';ctx.lineWidth=4;
    ctx.beginPath();ctx.ellipse(f.x,f.y,r*.58,r*.43,0,0,TAU);ctx.stroke();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(f.x,f.y,r*.35,r*.26,0,0,TAU);ctx.stroke();
    for(let i=0;i<8;i++)arc(ctx,f.x,f.y,r*.92,i*TAU/8+q*4.4,1.0,colors[3],.74);
    // Heavy radial ground crater cracks + flying debris
    ctx.globalAlpha=(1-q)*.85;
    ctx.strokeStyle='#0d2542';ctx.lineWidth=3.5;
    for(let i=0;i<16;i++){
      const a=i*TAU/16+f.aim,len=r*(.45+(i%3)*.19);
      ctx.beginPath();ctx.moveTo(f.x+Math.cos(a)*18,f.y+Math.sin(a)*12);
      ctx.lineTo(f.x+Math.cos(a)*len,f.y+Math.sin(a)*len*.74);ctx.stroke();
    }
    for(let i=0;i<24;i++){
      const a=i*2.399+f.aim+q*.9,rr=24+ease*(r*.78+(i%3)*24);
      const x=f.x+Math.cos(a)*rr,y=f.y+Math.sin(a)*rr*.65-Math.sin(q*Math.PI)*(42+(i%3)*14);
      dot(ctx,x,y,i%3===0?'#ffffff':i%3===1?'#7ce2ff':'#e0d8ad',PX*2);
    }
    ctx.restore();
  }
  function drawImpact(ctx,f){
    if(f.phase!=='impact')return;
    const q=Math.min(1,f.phaseAge/1.05),expand=1-(1-q)**3;
    const x=f.x,y=f.y-32;
    ctx.save();
    // 1. Sky-piercing Rasengan chakra pillar shooting straight up into the heavens!
    if(q<.82){
      const pq=q/.82,pillarW=(90+expand*120)*(1-pq*.55),pillarH=560*(0.45+expand*0.55);
      ctx.globalAlpha=(1-pq)*.36;
      ctx.fillStyle='#1d9bf0';
      ctx.fillRect(x-pillarW*.65,y-pillarH,pillarW*1.3,pillarH+24);
      ctx.globalAlpha=(1-pq)*.58;
      ctx.fillStyle='#8ce8ff';
      ctx.fillRect(x-pillarW*.36,y-pillarH,pillarW*.72,pillarH+18);
      ctx.globalAlpha=(1-pq)*.82;
      ctx.fillStyle='#ffffff';
      ctx.fillRect(x-pillarW*.16,y-pillarH,pillarW*.32,pillarH+12);
    }
    // 2. Blinding starburst rays exploding outward in all directions!
    if(q<.45){
      const sq=q/.45;
      ctx.globalAlpha=(1-sq)*.92;
      for(let i=0;i<10;i++){
        const a=i*TAU/10+q*1.8,len=f.m.radius*(.55+expand*.55);
        ctx.strokeStyle=i%2===0?'#ffffff':'#7ce2ff';
        ctx.lineWidth=(i%2===0?6:3.5)*(1-sq*.6);
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len*.75);ctx.stroke();
      }
    }
    // 3. Colossal Oodama Rasengan energy dome explosion!
    if(q<.78){
      const domeQ=q/.78,coreR=(70+expand*f.m.radius*.78)*(1-domeQ*.16);
      ctx.globalAlpha=(1-domeQ)*.52;
      ctx.fillStyle='#1488f5';
      ctx.beginPath();ctx.arc(x,y,coreR*1.25,0,TAU);ctx.fill();
      ctx.globalAlpha=(1-domeQ)*.78;
      ctx.fillStyle='#7ce2ff';
      ctx.beginPath();ctx.arc(x,y,coreR*.88,0,TAU);ctx.fill();
      ctx.globalAlpha=(1-domeQ)*.95;
      ctx.fillStyle='#ffffff';
      ctx.beginPath();ctx.arc(x,y,coreR*.54,0,TAU);ctx.fill();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=6;
      for(let i=0;i<7;i++)arc(ctx,x,y,coreR*(.42+i*.13),i*1.05+q*14,3.1,colors[i%2?3:2],.88);
    }
    // 4. 20 violent spiraling chakra vortex ribbons tearing across the entire blast!
    ctx.globalAlpha=1-q;
    for(let i=0;i<20;i++){
      ribbon(ctx,u=>{
        const angle=f.aim-1.5+i*TAU/20+q*6.8+u*3.8;
        const r=Math.min(f.m.radius*.98,24+expand*(f.m.radius*.64+i*3)+u*(36+expand*42));
        return {x:x+Math.cos(angle)*r,y:y+Math.sin(angle)*r*.75-u*u*(56+q*42)-Math.sin(q*Math.PI)*20};
      },colors[i%3===0?3:i%3===1?2:1],(1-q)*(i%2===0?.98:.86),38,2);
    }
    ctx.restore();
  }
  G.NarutoRasenganVFX={drawOrb,drawAir,drawGround,drawImpact,point};
})();
