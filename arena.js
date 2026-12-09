(() => {
  "use strict";
  const A = window.Arcana;
  const W = 880, H = 520, TAU = Math.PI * 2;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const pt = (x,y) => ({x,y});
  const mid = pt(W/2,H/2);
  const angleTo = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
  const polar = (p,r,a) => pt(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);

  const chambers = [
    {name:"흑요석 회랑", hue:"#a07bfb"},
    {name:"서리 기록소", hue:"#82cfed"},
    {name:"붉은 잿빛 예배당", hue:"#ed828a"},
    {name:"별무리 지하묘실", hue:"#ce95f8"},
    {name:"뿌리의 균열", hue:"#9ce1af"},
    {name:"번개의 봉인실", hue:"#ebcc87"}
  ];
  const guardians = [
    {name:"보랏빛 균열의 수호자", icon:"⬢", color:"#ce8cff", pattern:"ring"},
    {name:"성운을 삼키는 망령", icon:"◈", color:"#9ddaed", pattern:"fan"},
    {name:"재의 왕관", icon:"✵", color:"#ffa47e", pattern:"meteor"}
  ];
  const mobs = [
    {name:"부유 룬", icon:"◇", color:"#cca5ed", speed:68, reach:162, hp:60},
    {name:"슬레이트 파수꾼", icon:"⬟", color:"#f3a09a", speed:90, reach:44, hp:73},
    {name:"서리 조각", icon:"✦", color:"#9fddff", speed:62, reach:225, hp:56}
  ];

  function seeded(seed) {
    return () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function makeFloor(seed,floor) {
    const rand = seeded((seed + floor * 21929) >>> 0);
    const theme = chambers[Math.floor(rand()*chambers.length)];
    const boss = floor === 3 ? guardians[Math.floor(rand()*guardians.length)] : null;
    const enemies = Array.from({length:boss ? 1 : floor+2},(_,i) => {
      const type = boss ?? mobs[Math.floor(rand()*mobs.length)];
      const theta = i/(floor+2)*4.6 + rand()*.5 - Math.PI/2;
      const position = boss ? pt(W*.66,H*.43) : polar(pt(W*.58,H*.42),110+rand()*67,theta);
      const hp = boss ? 315 + 5*Math.floor(rand()*10) : type.hp + floor*6;
      return {...type,...position,hp,maxHp:hp,r:boss ? 31 : 19, boss:!!boss, cooldown:.9+rand()*1.5,marked:null,slow:0};
    });
    const stones = [];
    for (let i=0;i<10 && stones.length < floor+1;i++) {
      const stone = {x:240+rand()*425,y:95+rand()*320,r:20+rand()*17};
      if (gap(stone,mid) < 100 || [...stones,...enemies].some(other => gap(stone,other)<stone.r+other.r+48)) continue;
      stones.push(stone);
    }
    return {theme,boss,enemies,stones};
  }
  function makeLab() {
    return [pt(622,187),pt(662,326),pt(307,158)].map((position,i) =>
      ({...position,r:18,icon:"◇",color:"#caa7ee",name:"연습 수정 "+(i+1),hp:Infinity,marked:null,slow:0}));
  }
  function circle(ctx,x,y,r, color, line) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,TAU);
    if (line) {ctx.strokeStyle=color;ctx.lineWidth=line;ctx.stroke();}
    else {ctx.fillStyle=color;ctx.fill();}
  }

  class Arena {
    constructor(canvas,callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks;
      this.mode = "lab";
      this.lab = {enemies:makeLab(), aim:pt(622,187)};
      this.dungeon = null;
      this.shots = [];
      this.pending = [];
      this.zones = [];
      this.hazards = [];
      this.rings = [];
      this.particles = [];
      this.labels = [];
      this.keys = new Set();
      this.time = 0;
      this.previous = 0;
      this.lastCast = -10;
      this.bg = new Image();
      this.bg.src = "observatory.jpg";
      this.sparks = Array.from({length:64},(_,i) => {
        const random = seeded(400+i);
        return {x:random()*W,y:random()*H,r:.55+random()*1.5,phase:random()*TAU};
      });
      this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.resize = new ResizeObserver(() => {
        const rect = canvas.getBoundingClientRect();
        const density = Math.min(2,devicePixelRatio || 1);
        canvas.width = Math.max(1,Math.round(rect.width*density));
        canvas.height = Math.max(1,Math.round(rect.height*density));
      });
      this.resize.observe(canvas);
      requestAnimationFrame(t => this.loop(t));
    }
    get enemies() {return this.mode === "lab" ? this.lab.enemies : this.dungeon.layout.enemies;}
    get player() {return this.mode === "lab" ? mid : this.dungeon.player;}
    get aim() {return this.mode === "lab" ? this.lab.aim : this.dungeon.aim;}
    activeTargets() {return this.enemies.filter(e => e.hp > 0);}
    clearEffects() {
      for (const key of ["shots","pending","zones","hazards","rings","particles","labels"]) this[key] = [];
      this.lastCast = -10;
      this.keys.clear();
    }
    switch(mode) {
      if (mode === this.mode) return;
      this.mode = mode;
      this.clearEffects();
      if (mode === "depth" && !this.dungeon) this.newDungeon();
      else if (mode === "depth") this.syncDungeon();
    }
    newDungeon(seed = Math.floor(Math.random()*0xffffffff)) {
      this.dungeon = {seed,floor:1,player:{...pt(155,H*.61),hp:100,mana:100,ward:0},aim:pt(W*.65,H*.43),state:"playing"};
      this.loadFloor();
    }
    loadFloor() {
      const d = this.dungeon;
      this.clearEffects();
      Object.assign(d.player,pt(155,H*.61),{mana:100,ward:0});
      d.layout = makeFloor(d.seed,d.floor);
      d.aim = {...d.layout.enemies[0]};
      d.state = "playing";
      this.syncDungeon();
    }
    next() {
      const d = this.dungeon;
      if (d.state === "cleared") {
        d.floor++;
        d.player.hp = Math.min(100,d.player.hp+45);
        this.loadFloor();
      } else this.newDungeon(d.state === "fallen" ? d.seed : undefined);
    }
    syncDungeon() {
      const d = this.dungeon;
      if (this.mode === "depth") this.callbacks.hud(d);
    }
    resetLab() {
      this.lab = {enemies:makeLab(),aim:pt(622,187)};
      this.clearEffects();
    }
    point(event) {
      const r = this.canvas.getBoundingClientRect();
      const p = pt(clamp((event.clientX-r.left)/r.width,0,1)*W,clamp((event.clientY-r.top)/r.height,0,1)*H);
      if (this.mode === "lab") this.lab.aim = p;
      else this.dungeon.aim = p;
    }
    sparkle(p,color,count=26,speed=150) {
      for (let i=0;i<(this.reduced ? Math.ceil(count/4) : count);i++) {
        const a = Math.random()*TAU;
        const v = speed*(.18+Math.random()*.82);
        const life = .24+Math.random()*.65;
        this.particles.push({...p,vx:Math.cos(a)*v,vy:Math.sin(a)*v,color,life,duration:life,r:.7+Math.random()*2.5});
      }
      if (this.particles.length > 720) this.particles.splice(0,this.particles.length-720);
    }
    ring(p,color,radius,duration=.48) {
      this.rings.push({p,color,radius,life:duration,duration});
    }
    label(p,text,color) {
      this.labels.push({x:p.x,y:p.y-19,text,color,life:1});
    }
    cast(spell) {
      if (this.mode === "depth" && this.dungeon.state !== "playing") return;
      if (this.time-this.lastCast < .29) return;
      const v = A.parameters(spell);
      const color = A.elements[spell.element].color;
      if (this.mode === "depth" && this.player.mana < v.cost) {
        this.callbacks.log("마력이 부족합니다. 잠시 기다려 회복하세요.","대기 중");
        return;
      }
      if (this.mode === "depth") this.player.mana -= v.cost;
      this.lastCast = this.time;
      const origin = {...this.player}, target = {...this.aim};
      const activate = at => this.activate(spell,v,origin,at);
      this.callbacks.log(spell.name+" · "+A.triggers[spell.trigger].label,"시전 중");
      if (spell.trigger === "impact") {
        this.projectile(origin,target,435*v.speed,9,v.time,color,enemy => activate(enemy));
      } else if (spell.trigger === "delay" || spell.trigger === "expiry") {
        this.pending.push({p:target,color,left:spell.trigger === "delay" ? .7 : spell.duration,activate});
      } else if (spell.trigger === "proximity" || spell.trigger === "marked") {
        this.pending.push({p:target,color,left:v.time+2,activate,
          match:e => gap(e,target)<100 && (spell.trigger === "proximity" || e.marked)});
      } else {
        activate(target);
      }
      this.sparkle(origin,color,14,76);
    }
    projectile(origin,target,speed,r,time,color,onHit) {
      const a = angleTo(origin,target);
      this.shots.push({...origin,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r,color,left:time,onHit,trail:[]});
    }
    activate(spell,v,origin,target,follow=true) {
      const color = A.elements[spell.element].color;
      const hit = enemy => this.hit(enemy,spell.element,v.damage);
      const blast = (where,radius=v.radius) => {
        this.sparkle(where,color,47,radius*2.15);
        this.ring(where,color,radius);
        this.activeTargets().filter(e => gap(e,where)<radius+e.r).forEach(hit);
      };
      switch (spell.form) {
        case "bolt":
        case "fan": {
          const a = angleTo(origin,target);
          const offsets = spell.form === "fan" ? [-.27,-.135,0,.135,.27] : [0];
          offsets.forEach(offset => this.projectile(origin,polar(origin,150,a+offset),465*v.speed,v.radius,v.time,color,hit));
          break;
        }
        case "beam": {
          const direction = angleTo(origin,target);
          const dx = Math.cos(direction), dy = Math.sin(direction);
          const end = polar(origin,W*1.12,direction);
          this.rings.push({p:origin,end,color,radius:v.radius,life:.32,duration:.32});
          this.activeTargets().filter(e => {
            const x=e.x-origin.x,y=e.y-origin.y;
            return x*dx+y*dy>0 && Math.abs(x*dy-y*dx)<v.radius+e.r;
          }).forEach(hit);
          break;
        }
        case "orbit":
        case "field": {
          const orbit = spell.form === "orbit";
          this.zones.push({p:orbit ? origin : target,color,r:v.radius,left:v.time,next:0,orbit,hit});
          break;
        }
        case "comet":
          this.ring(target,color,v.radius,.58);
          this.rings.push({p:pt(target.x+94,target.y-170),end:target,color,radius:13,life:.5,duration:.5});
          this.pending.push({p:target,color,left:.5,activate:at => blast(at)});
          break;
        case "ward":
          if (this.mode === "depth") this.player.ward = Math.max(this.player.ward,v.time+1.2);
          this.ring(origin,color,v.radius,.65);
          blast(origin);
          break;
        default:
          blast(target);
      }
      if (!follow) return;
      if (spell.trigger === "echo") {
        this.pending.push({p:target,color,left:.65,activate:at => this.activate(spell,{...v,damage:Math.ceil(v.damage*.65)},origin,at,false)});
      }
      if (spell.trigger === "chain") {
        const element = A.opposing[spell.element];
        this.pending.push({p:target,color:A.elements[element].color,left:.5,activate:at => {
          const anchor = this.activeTargets().filter(e => gap(e,at)<195).sort((a,b) => gap(a,at)-gap(b,at))[0];
          const p = anchor ?? at;
          this.ring(p,A.elements[element].color,112);
          this.sparkle(p,A.elements[element].color,29,175);
          this.activeTargets().filter(e => gap(e,p)<112+e.r).forEach(e => this.hit(e,element,Math.round(v.damage*.78)));
        }});
      }
    }
    damage(enemy,amount,color) {
      enemy.hp -= amount;
      this.label(enemy,Math.round(amount),color);
      if (enemy.hp <= 0) this.sparkle(enemy,enemy.color,37,135);
    }
    displace(enemy,origin,amount) {
      if (this.mode !== "depth" || enemy.boss) return;
      const next = polar(enemy,amount,angleTo(origin,enemy));
      this.move(enemy,next);
    }
    hit(enemy,key,power) {
      if (enemy.hp <= 0) return;
      const element = A.elements[key];
      const previous = enemy.marked?.key;
      this.damage(enemy,power,element.color);
      this.sparkle(enemy,element.color,22,130);
      const reaction = A.reactions.find(r => r.pair.includes(previous) && r.pair.includes(key) && previous !== key);
      enemy.marked = reaction ? null : {key,left:4,next:.55};
      if (key === "frost" || key === "bloom" || key === "stone") enemy.slow = key === "bloom" ? 1.35 : .85;
      if (key === "gale" || key === "echo") this.displace(enemy,this.player,25);
      if (key === "void") this.displace(enemy,this.player,-21);
      if (key === "light" && this.mode === "depth") this.player.hp = Math.min(100,this.player.hp+3);
      if (!reaction) return;
      this.ring(enemy,reaction.color,reaction.radius,.65);
      this.sparkle(enemy,reaction.color,60,230);
      this.label({...enemy,y:enemy.y-30},reaction.label,reaction.color);
      this.callbacks.log(reaction.pair.map(k => A.elements[k].label).join(" + ")+" · "+reaction.label,"연쇄 반응");
      this.enemies.filter(e => (e.hp>0 || e===enemy) && gap(e,enemy)<reaction.radius).forEach(e => {
        if (e.hp>0) this.damage(e,reaction.power,reaction.color);
        if (reaction.freeze) e.slow = Math.max(e.slow,reaction.freeze);
        if (reaction.spread) e.marked = {key:reaction.spread,left:2.5,next:.55};
        if (reaction.pull && e !== enemy) this.displace(e,enemy,-26);
      });
    }
    move(who,next) {
      const rocks = this.dungeon.layout.stones;
      const r = who.r ?? 16;
      const x=clamp(next.x,34,W-34),y=clamp(next.y,34,H-34);
      if (!rocks.some(rock => Math.hypot(rock.x-x,rock.y-who.y)<rock.r+r*.8)) who.x=x;
      if (!rocks.some(rock => Math.hypot(rock.x-who.x,rock.y-y)<rock.r+r*.8)) who.y=y;
    }
    updateDungeon(dt) {
      const d = this.dungeon, p = d.player;
      p.mana = Math.min(100,p.mana+dt*21);
      p.ward = Math.max(0,p.ward-dt);
      const has = (a,b) => this.keys.has(a) || this.keys.has(b);
      const x=Number(has("ArrowRight","d"))-Number(has("ArrowLeft","a"));
      const y=Number(has("ArrowDown","s"))-Number(has("ArrowUp","w"));
      if (x || y) this.move(p,polar(p,211*dt,Math.atan2(y,x)));
      for (const e of this.activeTargets()) {
        const dist = gap(p,e);
        const dir = angleTo(e,p);
        const speed = (e.speed ?? 46)*(e.slow>0 ? .36 : 1);
        if (dist>(e.reach ?? 175)) this.move(e,polar(e,speed*dt,dir));
        e.cooldown -= dt*(e.slow>0 ? .67 : 1);
        if (e.cooldown>0) continue;
        e.cooldown = e.boss ? 1.8 : 1.7+Math.random()*.7;
        if (dist>380) continue;
        if (e.pattern === "meteor") {
          for (let i=0;i<4;i++) {
            const where = i === 0 ? {...p} : polar(p,77,dir+TAU*i/3);
            this.hazards.push({...where,delay:.8,life:.22,r:44,damage:20,color:e.color});
          }
        } else if (e.pattern === "ring" || e.pattern === "fan") {
          const n = e.pattern === "ring" ? 11 : 5;
          for (let i=0;i<n;i++) this.enemyShot(e,dir+(e.pattern === "ring" ? i*TAU/n : (i-2)*.192),e.pattern === "fan" ? 233 : 182,16);
        } else if (e.reach<50) {
          this.hazards.push({...e,delay:.32,life:.18,r:55,damage:13});
        } else this.enemyShot(e,dir,166,10);
      }
      this.hazards = this.hazards.filter(h => {
        if (h.delay>0) {h.delay -= dt;return true;}
        if (h.vx !== undefined) {h.x+=h.vx*dt;h.y+=h.vy*dt;}
        h.life-=dt;
        if (gap(h,p)<h.r+13 && !h.hit) {
          h.hit=true;
          p.hp = Math.max(0,p.hp-h.damage*(p.ward>0 ? .22 : 1));
          this.sparkle(p,"#fda7c1",13,112);
          this.label(p,Math.ceil(h.damage*(p.ward>0 ? .22 : 1)),"#ffabc9");
          if (h.vx !== undefined) return false;
        }
        return h.life>0 && h.x>-80 && h.y>-80 && h.x<W+80 && h.y<H+80;
      });
      if (p.hp <= 0) d.state="fallen";
      else if (!this.activeTargets().length) d.state=d.floor===3 ? "victory" : "cleared";
      this.syncDungeon();
    }
    enemyShot(e,dir,speed,damage) {
      this.hazards.push({...polar(e,e.r+6,dir),vx:Math.cos(dir)*speed,vy:Math.sin(dir)*speed,
        delay:0,life:3,r:7,damage,color:e.color});
    }
    tick(dt) {
      if (this.mode === "lab" || this.dungeon.state === "playing") {
        const targets = this.activeTargets();
        this.pending.push(...this.pending.splice(0).filter(p => {
          p.left-=dt;
          if (p.match) {
            const match = targets.find(p.match);
            if (match) {p.activate(match);return false;}
            return p.left>0;
          }
          if (p.left<=0) {p.activate(p.p);return false;}
          return true;
        }));
        this.shots.push(...this.shots.splice(0).filter(s => {
          s.trail.unshift(pt(s.x,s.y));
          if (s.trail.length>9) s.trail.pop();
          s.x+=s.vx*dt;s.y+=s.vy*dt;s.left-=dt;
          const hit = targets.find(e => e.hp>0 && gap(e,s)<e.r+s.r);
          if (hit) {s.onHit(hit);return false;}
          const stone = this.mode === "depth" && this.dungeon.layout.stones.some(r => gap(r,s)<r.r+s.r*.6);
          if (stone) this.sparkle(s,s.color,10,80);
          return !stone && s.left>0 && s.x>-40 && s.y>-40 && s.x<W+40 && s.y<H+40;
        }));
        this.zones = this.zones.filter(z => {
          z.left-=dt;z.next-=dt;
          const p = z.orbit ? this.player : z.p;
          if (z.next<=0) {
            z.next=.47;
            for (const e of targets) {
              const dist = gap(e,p);
              if (dist<z.r+e.r && (!z.orbit || dist>z.r-e.r-25)) z.hit(e);
            }
            this.sparkle(polar(p,z.r*.85,this.time*4),z.color,9,81);
          }
          return z.left>0;
        });
        for (const e of targets) {
          if (e.slow>0) e.slow-=dt;
          if (!e.marked) continue;
          e.marked.left-=dt;e.marked.next-=dt;
          if (e.marked.left<=0) e.marked=null;
          else if (e.hp>0 && (e.marked.key==="ember" || e.marked.key==="venom") && e.marked.next<=0) {
            e.marked.next=.72;
            this.damage(e,e.marked.key==="ember" ? 4 : 5,A.elements[e.marked.key].color);
          }
        }
        if (this.mode === "depth") this.updateDungeon(dt);
      }
      this.rings = this.rings.filter(x => (x.life-=dt)>0);
      this.labels = this.labels.filter(x => {x.y-=dt*23;return (x.life-=dt)>0;});
      this.particles = this.particles.filter(x => {
        x.x+=x.vx*dt;x.y+=x.vy*dt;x.vx*=.98;x.vy*=.98;
        return (x.life-=dt)>0;
      });
    }
    drawTerrain(c) {
      c.fillStyle="#15101f";c.fillRect(0,0,W,H);
      if (this.bg.complete && this.bg.naturalWidth) {
        const scale=Math.max(W/this.bg.naturalWidth,H/this.bg.naturalHeight);
        const w=this.bg.naturalWidth*scale,h=this.bg.naturalHeight*scale;
        c.drawImage(this.bg,(W-w)/2,(H-h)/2,w,h);
        c.fillStyle="#160e243b";c.fillRect(0,0,W,H);
      } else {
        const glow=c.createRadialGradient(mid.x,mid.y,20,mid.x,mid.y,470);
        glow.addColorStop(0,"#39204d");glow.addColorStop(.49,"#1d152b");glow.addColorStop(1,"#0e0b16");
        c.fillStyle=glow;c.fillRect(0,0,W,H);
        c.strokeStyle="#bd83ef17";c.lineWidth=1;
        for(let x=0;x<W;x+=32) {c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}
        for(let y=0;y<H;y+=32) {c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
        A.drawSigil(c,mid.x,mid.y,506,[[0,"power"],[4,"power"],[8,"power"]],"#927bae",0,.52);
      }
      if (this.mode === "depth") {
        const {theme,stones}=this.dungeon.layout;
        c.fillStyle=theme.hue+"15";c.fillRect(0,0,W,H);
        for (const rock of stones) {
          c.beginPath();
          for (let i=0;i<7;i++) {
            const p=polar(rock,rock.r*(i%2 ? .92 : 1),i*TAU/7);
            if (i===0) c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);
          }
          c.closePath();c.fillStyle="#1d152c";c.fill();c.strokeStyle=theme.hue+"95";c.lineWidth=2;c.stroke();
          circle(c,rock.x,rock.y,rock.r*.52,theme.hue+"50",1.3);
        }
      }
    }
    drawCrystal(c,e) {
      const phase=this.reduced ? 0 : Math.sin(this.time*2+e.x)*3;
      const color=e.marked ? A.elements[e.marked.key].color : e.color;
      circle(c,e.x,e.y+8,e.r+4,color+"61",1.3);
      circle(c,e.x,e.y+8,e.r*.69,color+"35");
      c.save();
      c.fillStyle=color;c.shadowBlur=18;c.shadowColor=color;c.textAlign="center";c.textBaseline="middle";
      c.font=(e.boss?45:30)+"px Segoe UI Symbol,sans-serif";
      c.fillText(e.icon,e.x,e.y+phase-4);
      c.restore();
      if (this.mode === "depth") {
        c.fillStyle="#140a1c";c.fillRect(e.x-e.r,e.y-e.r-10,e.r*2,4);
        c.fillStyle=color;c.fillRect(e.x-e.r,e.y-e.r-10,e.r*2*(e.hp/e.maxHp),4);
      }
    }
    draw() {
      const c=this.ctx;
      c.setTransform(this.canvas.width/W,0,0,this.canvas.height/H,0,0);
      this.drawTerrain(c);
      const spell=this.callbacks.spell();
      const color=A.elements[spell.element].color;
      const phase=this.reduced ? 0 : this.time;
      for(const s of this.sparks) {
        const opacity=.19+(Math.sin(phase*1.85+s.phase)+1)*.24;
        c.globalAlpha=opacity;
        circle(c,s.x,(s.y-phase*8+H*1000)%H,s.r,"#dab1ff");
      }
      c.globalAlpha=1;
      const p=this.player;
      if (this.mode === "lab") {
        const glare=c.createRadialGradient(p.x,p.y,0,p.x,p.y,137);
        glare.addColorStop(0,"#e7c6ffb0");glare.addColorStop(.12,"#c277fbb0");glare.addColorStop(.45,"#a259ea32");glare.addColorStop(1,"#8d48e600");
        circle(c,p.x,p.y,137,glare);
        A.drawSigil(c,p.x,p.y,351,spell.nodes,"#d5a5ff",phase*.045,.76);
        A.drawSigil(c,p.x,p.y,198,spell.nodes,"#d7aeff",-phase*.11,.81);
        for(let i=0;i<24;i++) {
          const q=polar(p,24+i*5.9,phase*(.3+i*.027)+i*2.39);
          circle(c,q.x,q.y,i%4===0 ? 2.4 : 1.2,i%3===0 ? "#f4d9ff" : "#bf8aff");
        }
        c.save();
        c.shadowColor="#c18bff";c.shadowBlur=27;
        c.fillStyle="#fff0ff";c.textAlign="center";c.textBaseline="middle";c.font="54px Georgia,serif";
        c.fillText("✦",p.x,p.y+2+Math.sin(phase*2)*3);
        c.restore();
      } else {
        circle(c,p.x,p.y,21,color+"75",1.7);
        if(p.ward>0) circle(c,p.x,p.y,29,"#eddaffb0",3);
        const dir=angleTo(p,this.aim);
        c.beginPath();
        const a=polar(p,19,dir),b=polar(p,12,dir+2.38),d=polar(p,12,dir-2.38);
        c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineTo(d.x,d.y);c.closePath();
        c.fillStyle="#f4e9ff";c.fill();
      }
      this.activeTargets().forEach(e => this.drawCrystal(c,e));
      for(const v of this.pending) circle(c,v.p.x,v.p.y,16+Math.sin(phase*5)*5,v.color+"80",1.5);
      for(const h of this.hazards) {
        const danger=h.color ?? "#ff8eb4";
        circle(c,h.x,h.y,h.r,h.delay>0 ? danger+"28" : danger+"b0");
        circle(c,h.x,h.y,h.r,danger,1.6);
      }
      for(const z of this.zones) {
        const center=z.orbit ? p : z.p;
        circle(c,center.x,center.y,z.r,z.color+"27");
        A.drawSigil(c,center.x,center.y,z.r*2.36,[],z.color,phase*.36,.83);
        if(z.orbit) for(let i=0;i<4;i++){
          const q=polar(center,z.r,phase*3+i*TAU/4);circle(c,q.x,q.y,8,z.color);
        }
      }
      for(const s of this.shots) {
        s.trail.forEach((trail,i) => {
          c.globalAlpha=(1-i/10)*.42;
          circle(c,trail.x,trail.y,s.r*(1-i/12),s.color);
        });
        c.globalAlpha=1;
        circle(c,s.x,s.y,s.r*.74,s.color);
        circle(c,s.x,s.y,s.r*.28,"#ffefff");
      }
      for(const r of this.rings) {
        const t=r.life/r.duration;
        c.globalAlpha=t*.87;
        if(r.end) {
          c.beginPath();c.moveTo(r.p.x,r.p.y);c.lineTo(r.end.x,r.end.y);c.strokeStyle=r.color;c.lineWidth=r.radius*t*1.7;c.stroke();
          c.strokeStyle="#fff3ff";c.lineWidth=Math.max(1,r.radius*t*.4);c.stroke();
        }else {
          circle(c,r.p.x,r.p.y,r.radius*(1-t*.78),r.color+"30");
          circle(c,r.p.x,r.p.y,r.radius*(1-t*.78),r.color,2.6);
        }
      }
      for(const s of this.particles) {
        c.globalAlpha=s.life/s.duration;
        circle(c,s.x,s.y,s.r,s.color);
      }
      c.textAlign="center";c.textBaseline="middle";c.font="bold 16px Noto Sans KR, sans-serif";
      for(const s of this.labels) {
        c.globalAlpha=Math.min(1,s.life*2);c.fillStyle=s.color;c.fillText(s.text,s.x,s.y);
      }
      c.globalAlpha=.63;
      const aim=this.aim;
      if(this.mode==="lab" || this.dungeon.state==="playing") {
        circle(c,aim.x,aim.y,11,"#e5c9ff",1.2);
        circle(c,aim.x,aim.y,2.1,"#f0ddff");
      }
      c.globalAlpha=1;
    }
    loop(now) {
      const dt=clamp((now-this.previous)/1000,0,.035);
      this.previous=now;
      if (!this.paused) {
        this.time+=dt;
        this.tick(dt);
      }
      this.draw();
      requestAnimationFrame(t => this.loop(t));
    }
  }

  A.Arena = Arena;
  A.makeFloor = makeFloor;
})();
