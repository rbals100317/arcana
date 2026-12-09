(() => {
  "use strict";
  const A=window.Arcana;
  const TAU=Math.PI*2;
  const circle=(ctx,x,y,r) => {ctx.beginPath();ctx.arc(x,y,r,0,TAU);};
  const crystalKinds=new Set(["frost","stone","bloom","light"]);
  const electricKinds=new Set(["storm","arcane","echo"]);
  const frames=[
    [110,12,346,446], [596,0,331,482], [1037,4,468,455],
    [21,516,489,400], [525,482,472,542], [1024,484,512,540]
  ];

  function glow(ctx,x,y,r,color,alpha) {
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color);
    gradient.addColorStop(.27,color+"92");
    gradient.addColorStop(1,color+"00");
    ctx.save();
    ctx.globalAlpha*=alpha;
    ctx.fillStyle=gradient;
    ctx.fillRect(x-r,y-r,r*2,r*2);
    ctx.restore();
  }

  function strokeArc(ctx,x,y,r,a,b,color,width) {
    ctx.beginPath();
    ctx.arc(x,y,r,a,b);
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.stroke();
  }

  function lightning(ctx,a,b,color,energy,seed,split=true) {
    const dx=b.x-a.x,dy=b.y-a.y;
    const length=Math.hypot(dx,dy)||1, steps=Math.max(3,Math.ceil(length/30));
    const points=[a];
    for(let i=1;i<steps;i++){
      const q=i/steps, offset=Math.sin(seed+i*14.516)*Math.min(20,length*.16)*energy;
      points.push({x:a.x+dx*q-dy/length*offset,y:a.y+dy*q+dx/length*offset});
    }
    points.push(b);
    ctx.beginPath();ctx.moveTo(a.x,a.y);
    points.slice(1).forEach(p => ctx.lineTo(p.x,p.y));
    ctx.strokeStyle=color+"66";ctx.lineWidth=7*energy+.8;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=2.8*energy+.3;ctx.stroke();
    ctx.strokeStyle="#fff1ff";ctx.lineWidth=energy+.45;ctx.stroke();
    if (split && steps>4) {
      for(let i=2;i<steps-1;i+=4){
        const p=points[i],direction=i%3 ? 1 : -1;
        lightning(ctx,p,{x:p.x+dx/length*24-dy/length*28*direction,y:p.y+dy/length*24+dx/length*28*direction},
          color,energy*.51,seed+i,false);
      }
    }
  }

  function paintBeam(ctx,ring,progress,reduced) {
    const {p,end,color,radius,key,phase}=ring;
    const t=1-progress;
    ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(end.x,end.y);
    ctx.strokeStyle=color+"27";ctx.lineWidth=radius*2.9*t+2;ctx.stroke();
    ctx.strokeStyle=color+"7b";ctx.lineWidth=radius*1.3*t+1;ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=radius*.58*t+1;ctx.stroke();
    ctx.strokeStyle="#fff4ff";ctx.lineWidth=radius*.22*t+.65;ctx.stroke();
    glow(ctx,p.x,p.y,36+t*24,color,.6*t);
    if (!reduced && electricKinds.has(key)) {
      lightning(ctx,p,end,color,t,phase+Math.floor(progress*14));
    } else if (!reduced) {
      const dx=end.x-p.x,dy=end.y-p.y;
      for(let i=1;i<=12;i++) {
        const at=(i/13+progress*.35)%1, width=Math.sin(i*8+phase)*t*18;
        const x=p.x+dx*at+dy/900*width,y=p.y+dy*at-dx/900*width;
        glow(ctx,x,y,9+t*6,color,.35);
      }
    }
  }

  function paintRing(ctx,ring,reduced) {
    const progress=1-ring.life/ring.duration;
    const t=1-progress;
    const {p,color,key,phase}=ring;
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    ctx.globalAlpha=t*(reduced ? .54 : .88);
    if (ring.end) {
      paintBeam(ctx,ring,progress,reduced);
    } else {
      const r=ring.radius*(.15+.85*(1-t*t*t));
      glow(ctx,p.x,p.y,r*.85+22,color,.42*t);
      strokeArc(ctx,p.x,p.y,r,0,TAU,color+"29",7*t+2);
      strokeArc(ctx,p.x,p.y,r,0,TAU,color,1.7+t*2.5);
      strokeArc(ctx,p.x,p.y,r*.8,0,TAU,color+"81",1+2*t);
      if (!reduced) {
        const shards=crystalKinds.has(key);
        const arcSize=shards ? .19 : .34;
        for(let i=0;i<9;i++) {
          const a=phase+i*TAU/9+progress*.47;
          strokeArc(ctx,p.x,p.y,r*(i%2 ? .65 : .98),a,a+arcSize,"#fff2ff",.9+t*1.6);
          const x=p.x+Math.cos(a)*r,y=p.y+Math.sin(a)*r;
          glow(ctx,x,y,5+t*12,color,.43);
        }
      }
    }
    ctx.restore();
  }

  function paintSpark(ctx,s) {
    const remaining=s.life/s.duration;
    ctx.globalAlpha=remaining;
    if (s.kind==="mote") {
      circle(ctx,s.x,s.y,s.r*(.7+remaining*.9));
      ctx.fillStyle=s.color;ctx.fill();
      return;
    }
    if (s.kind==="shard") {
      ctx.save();
      ctx.translate(s.x,s.y);ctx.rotate(s.angle+s.life*2);
      ctx.fillStyle=s.color;ctx.beginPath();
      ctx.moveTo(s.r*2.8,0);ctx.lineTo(-s.r,s.r);ctx.lineTo(-s.r*.7,-s.r);ctx.closePath();ctx.fill();
      ctx.fillStyle="#fff6ff";ctx.fillRect(0,-s.r*.21,s.r*1.4,s.r*.4);
      ctx.restore();return;
    }
    if (s.kind==="smoke") {
      glow(ctx,s.x,s.y,s.r*(2.1-remaining),s.color,remaining*.26);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(s.x,s.y);
    ctx.lineTo(s.x-s.vx*.039,s.y-s.vy*.039);
    ctx.strokeStyle=s.color+"7e";ctx.lineWidth=s.r*1.9;ctx.stroke();
    ctx.strokeStyle="#fff4ff";ctx.lineWidth=s.r*.66;ctx.stroke();
  }

  function paintParticles(ctx,particles) {
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    for(const s of particles) paintSpark(ctx,s);
    ctx.restore();
  }

  function paintShot(ctx,shot,reduced) {
    ctx.save();
    ctx.globalCompositeOperation="lighter";
    ctx.lineCap="round";
    let previous=shot;
    shot.trail.forEach((q,i) => {
      const t=1-(i+1)/(shot.trail.length+1);
      ctx.globalAlpha=t*.68;
      ctx.beginPath();ctx.moveTo(previous.x,previous.y);ctx.lineTo(q.x,q.y);
      ctx.lineWidth=shot.r*t+.8;ctx.strokeStyle=shot.color;ctx.stroke();
      ctx.lineWidth=shot.r*t*.26+.4;ctx.strokeStyle="#ffecfa";ctx.stroke();
      previous=q;
    });
    ctx.globalAlpha=.91;
    if (!reduced) glow(ctx,shot.x,shot.y,shot.r*2.9,shot.color,.7);
    circle(ctx,shot.x,shot.y,shot.r*.73);ctx.fillStyle=shot.color;ctx.fill();
    circle(ctx,shot.x,shot.y,shot.r*.31);ctx.fillStyle="#fff3ff";ctx.fill();
    ctx.restore();
  }

  function paintSprite(ctx,atlas,index,actor,{size,color,facing,bob=0,ratio=1,highlight=0}) {
    const {x,y}=actor;
    ctx.save();
    ctx.translate(x,y);
    ctx.beginPath();ctx.ellipse(0,9,size*.32,size*.11,0,0,TAU);
    ctx.fillStyle="#06040ab0";ctx.fill();
    ctx.beginPath();ctx.ellipse(0,8,size*.27,size*.082,0,0,TAU);
    ctx.strokeStyle=color+"91";ctx.lineWidth=1.25;ctx.stroke();
    if(highlight>0) glow(ctx,0,-size*.31,size*.73,color,highlight);
    if(atlas.complete && atlas.naturalWidth) {
      const [x,y,w,h]=frames[index];
      const sourceX=atlas.naturalWidth/1536,sourceY=atlas.naturalHeight/1024;
      const scale=size/Math.max(w,h);
      const dw=w*scale,dh=h*scale;
      ctx.save();
      ctx.scale((facing || 1)*ratio,1);
      ctx.drawImage(atlas,x*sourceX,y*sourceY,w*sourceX,h*sourceY,-dw/2,-dh+12+bob,dw,dh);
      ctx.restore();
    } else {
      ctx.translate(0,bob-11);
      ctx.rotate(Math.PI/4);
      ctx.fillStyle=color;ctx.fillRect(-size*.12,-size*.12,size*.24,size*.24);
      ctx.fillStyle="#efefff";ctx.fillRect(-size*.06,-size*.06,size*.12,size*.12);
    }
    ctx.restore();
  }

  A.visuals={glow,paintRing,paintParticles,paintShot,paintSprite,crystalKinds};
})();
