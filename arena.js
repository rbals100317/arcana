(() => {
  "use strict";
  const A = window.Arcana;
  const V = A.visuals;
  const W = 880, H = 520, TAU = Math.PI * 2;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  const pt = (x,y) => ({x,y});
  const mid = pt(W/2,H/2);
  const angleTo = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
  const polar = (p,r,a) => pt(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);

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
      this.shake = 0;
      this.bg = new Image();
      this.bg.src = "observatory.jpg";
      this.terrain = new Image();
      this.terrain.src = "depths.jpg";
      this.atlas = new Image();
      this.atlas.src = "inhabitants.png";
      this.sparks = Array.from({length:64},(_,i) => {
        const random = A.depth.seeded(Math.imul(i+1,0x9e3779b9)>>>0);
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
    clearEffects(resetInput=true) {
      for (const key of ["shots","pending","zones","hazards","rings","particles","labels"]) this[key] = [];
      this.lastCast = -10;
      this.shake = 0;
      if (resetInput) this.keys.clear();
    }
    switch(mode) {
      if (mode === this.mode) return;
      this.mode = mode;
      this.clearEffects();
      if (mode === "depth" && !this.dungeon) this.newDungeon();
      else if (mode === "depth") this.syncDungeon();
    }
    newDungeon(seed = Math.floor(Math.random()*0xffffffff)) {
      this.dungeon = {seed,floor:1,player:{...mid,hp:100,mana:100,ward:0,facing:1,moving:false},aim:pt(W*.65,H*.43),state:"playing"};
      this.loadFloor();
    }
    loadFloor() {
      const d = this.dungeon;
      d.area = A.depth.makeDepthFloor(d.seed,d.floor);
      d.player.mana=100;
      d.state = "playing";
      this.enterRoom(d.area.startId);
    }
    enterRoom(id,from) {
      const d=this.dungeon;
      this.clearEffects(!from);
      d.layout=d.area.rooms[id];
      d.layout.visited=true;
      const door=A.depth.directions[from];
      const entry=door ? pt(door.x-door.dx*74,door.y-door.dy*73) : mid;
      Object.assign(d.player,entry,{ward:0,moving:false,hitUntil:0,castUntil:0});
      d.entryLock=this.time+.45;
      d.aim=this.activeTargets()[0] ? {...this.activeTargets()[0]} : pt(W*.64,H*.52);
      if (d.layout.kind==="shrine" && !d.layout.rewarded) {
        d.layout.rewarded=true;
        d.player.hp=Math.min(100,d.player.hp+34);
        d.player.mana=100;
        this.ring(mid,d.layout.theme.hue,132,.85,"light");
        this.sparkle(mid,d.layout.theme.hue,72,225,"light");
        this.callbacks.log("회복의 제단 · 생명력과 마력이 회복됐습니다.","회복");
      } else {
        const message=d.layout.boss ? d.layout.boss.name+"이(가) 모습을 드러냈습니다."
          : d.layout.cleared ? "열린 문으로 걸어가거나 문을 눌러 이동하세요." : "적을 쓰러뜨리면 다음 방으로 가는 문이 열립니다.";
        this.callbacks.log(message,d.layout.cleared ? "길 열림" : "전투 중");
      }
      this.syncDungeon();
    }
    travel(side) {
      const d=this.dungeon;
      const target=d?.layout.doors[side];
      if (this.mode!=="depth" || d.state!=="playing" || !d.layout.cleared || !target || this.paused) return false;
      this.enterRoom(target,A.depth.directions[side].opposite);
      return true;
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
    sparkle(p,color,count=26,speed=150,key="arcane") {
      for (let i=0;i<(this.reduced ? Math.ceil(count/4) : count);i++) {
        const a = Math.random()*TAU;
        const v = speed*(.18+Math.random()*.82);
        const kind = this.reduced || i%5===0 ? "mote"
          : i%8===0 ? "smoke" : V.crystalKinds.has(key) ? "shard" : "streak";
        const life = .24+Math.random()*(kind==="smoke" ? .92 : .66);
        const r = kind==="smoke" ? 8+Math.random()*12 : .7+Math.random()*2.3;
        this.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,
          color,life,duration:life,r,angle:a,kind});
      }
      const max=this.reduced ? 180 : 850;
      if (this.particles.length>max) this.particles.splice(0,this.particles.length-max);
    }
    ring(p,color,radius,duration=.48,key="arcane") {
      this.rings.push({p:{x:p.x,y:p.y},color,radius,life:duration,duration,key,phase:Math.random()*TAU});
    }
    beam(p,end,color,radius,duration,key) {
      this.rings.push({p,end,color,radius,life:duration,duration,key,phase:Math.random()*TAU});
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
      if (this.mode==="depth") {
        this.player.castUntil=this.time+.25;
        this.player.facing=target.x>=origin.x ? 1 : -1;
      }
      this.callbacks.log(spell.name+" · "+A.triggers[spell.trigger].label,"시전 중");
      if (spell.trigger === "impact") {
        this.projectile(origin,target,435*v.speed,9,v.time,color,enemy => activate(enemy),spell.element);
      } else if (spell.trigger === "delay" || spell.trigger === "expiry") {
        this.pending.push({p:target,color,left:spell.trigger === "delay" ? .7 : spell.duration,activate});
      } else if (spell.trigger === "proximity" || spell.trigger === "marked") {
        this.pending.push({p:target,color,left:v.time+2,activate,
          match:e => gap(e,target)<100 && (spell.trigger === "proximity" || e.marked)});
      } else {
        activate(target);
      }
      this.ring(origin,color,49,.33,spell.element);
      this.sparkle(origin,color,34,120,spell.element);
    }
    projectile(origin,target,speed,r,time,color,onHit,key) {
      const a = angleTo(origin,target);
      this.shots.push({...origin,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,r,color,left:time,onHit,key,trail:[]});
    }
    activate(spell,v,origin,target,follow=true) {
      const color = A.elements[spell.element].color;
      const hit = enemy => this.hit(enemy,spell.element,v.damage);
      const blast = (where,radius=v.radius) => {
        this.sparkle(where,color,66,radius*2.15,spell.element);
        this.ring(where,color,radius,.61,spell.element);
        this.shake=Math.max(this.shake,Math.min(4.4,radius/28));
        this.activeTargets().filter(e => gap(e,where)<radius+e.r).forEach(hit);
      };
      switch (spell.form) {
        case "bolt":
        case "fan": {
          const a = angleTo(origin,target);
          const offsets = spell.form === "fan" ? [-.27,-.135,0,.135,.27] : [0];
          offsets.forEach(offset => this.projectile(origin,polar(origin,150,a+offset),465*v.speed,v.radius,v.time,color,hit,spell.element));
          break;
        }
        case "beam": {
          const direction = angleTo(origin,target);
          const dx = Math.cos(direction), dy = Math.sin(direction);
          const end = polar(origin,W*1.12,direction);
          this.beam(origin,end,color,v.radius,.47,spell.element);
          this.activeTargets().filter(e => {
            const x=e.x-origin.x,y=e.y-origin.y;
            return x*dx+y*dy>0 && Math.abs(x*dy-y*dx)<v.radius+e.r;
          }).forEach(hit);
          break;
        }
        case "orbit":
        case "field": {
          const orbit = spell.form === "orbit";
          this.zones.push({p:orbit ? origin : target,color,r:v.radius,left:v.time,next:0,orbit,hit,key:spell.element});
          break;
        }
        case "comet":
          this.ring(target,color,v.radius,.58,spell.element);
          this.beam(pt(target.x+94,target.y-170),target,color,20,.5,spell.element);
          this.pending.push({p:target,color,left:.5,activate:at => blast(at)});
          break;
        case "ward":
          if (this.mode === "depth") this.player.ward = Math.max(this.player.ward,v.time+1.2);
          this.ring(origin,color,v.radius,.65,spell.element);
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
        const element = A.chainFor(spell);
        this.pending.push({p:target,color:A.elements[element].color,left:.5,activate:at => {
          const anchor = this.activeTargets().filter(e => gap(e,at)<195).sort((a,b) => gap(a,at)-gap(b,at))[0];
          const p = anchor ?? at;
          const secondary=A.elements[element].color;
          this.beam(origin,p,secondary,11,.38,element);
          this.ring(p,secondary,112,.63,element);
          this.sparkle(p,secondary,47,175,element);
          this.activeTargets().filter(e => gap(e,p)<112+e.r).forEach(e => this.hit(e,element,Math.round(v.damage*.78)));
        }});
      }
    }
    damage(enemy,amount,color) {
      enemy.hp -= amount;
      enemy.hitUntil=this.time+.18;
      const y=enemy.sprite ? enemy.y-(enemy.boss ? 43 : 21) : enemy.y;
      this.label({...enemy,y},Math.round(amount),color);
      if (enemy.hp <= 0) {
        this.sparkle(enemy,enemy.color,52,175);
        this.ring(enemy,enemy.color,enemy.boss ? 164 : 61,.72);
      }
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
      this.sparkle(enemy,element.color,28,151,key);
      this.ring(enemy,element.color,37,.32,key);
      const reaction = A.reactions.find(r => r.pair.includes(previous) && r.pair.includes(key) && previous !== key);
      enemy.marked = reaction ? null : {key,left:4,next:.55};
      if (key === "frost" || key === "bloom" || key === "stone") enemy.slow = key === "bloom" ? 1.35 : .85;
      if (key === "gale" || key === "echo") this.displace(enemy,this.player,25);
      if (key === "void") this.displace(enemy,this.player,-21);
      if (key === "light" && this.mode === "depth") this.player.hp = Math.min(100,this.player.hp+3);
      if (!reaction) return;
      this.shake=Math.max(this.shake,5.6);
      this.ring(enemy,reaction.color,reaction.radius,.76,key);
      this.ring(enemy,reaction.color,reaction.radius*.71,.48,previous);
      this.sparkle(enemy,reaction.color,88,270,previous);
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
      p.mana = Math.min(100,p.mana+dt*(d.layout.cleared ? 34 : 22));
      p.ward = Math.max(0,p.ward-dt);
      const has = (a,b) => this.keys.has(a) || this.keys.has(b);
      const x=Number(has("ArrowRight","d"))-Number(has("ArrowLeft","a"));
      const y=Number(has("ArrowDown","s"))-Number(has("ArrowUp","w"));
      p.moving=!!(x || y);
      if (p.moving) {
        if (x) p.facing=Math.sign(x);
        this.move(p,polar(p,228*dt,Math.atan2(y,x)));
        if (d.layout.cleared && this.time>d.entryLock) {
          const exit=Object.keys(d.layout.doors).find(side => {
            const dir=A.depth.directions[side];
            return (dir.dx*x>0 || dir.dy*y>0) && gap(dir,p)<36;
          });
          if (exit && this.travel(exit)) return;
        }
      }
      for (const e of this.activeTargets()) {
        const dist = gap(p,e);
        const dir = angleTo(e,p);
        e.facing=p.x>=e.x ? 1 : -1;
        if (e.boss && !e.enraged && e.hp<=e.maxHp*.48) {
          e.enraged=true;
          this.ring(e,e.color,152,.86);
          this.sparkle(e,e.color,59,160);
          this.callbacks.log(e.name+" · 2단계 공격이 시작됩니다.","보스 2단계");
        }
        const speed = (e.speed ?? 46)*(e.slow>0 ? .36 : 1);
        if (dist>(e.reach ?? 175)) this.move(e,polar(e,speed*dt,dir));
        e.cooldown -= dt*(e.slow>0 ? .67 : 1);
        if (e.cooldown>0) continue;
        e.cooldown = e.boss ? (e.enraged ? 1.25 : 1.9) : 1.6+Math.random()*.8;
        if (dist>380 && !e.boss) continue;
        e.attackUntil=this.time+.32;
        if (e.pattern === "meteor") {
          const count=e.enraged ? 6 : 3;
          for (let i=0;i<=count;i++) {
            const where = i === 0 ? {...p} : polar(p,89,dir+TAU*i/count);
            this.hazards.push({...where,delay:.72,life:.24,r:40,damage:14,color:e.color});
          }
        } else if (e.pattern === "cross") {
          for(let i=0;i<(e.enraged ? 16 : 8);i++) this.enemyShot(e,i*TAU/(e.enraged ? 16 : 8)+this.time*.2,206,11);
          this.hazards.push({...p,delay:.8,life:.24,r:43,damage:14,color:e.color});
        } else if (e.pattern === "ring" || e.pattern === "fan") {
          const n = e.pattern === "ring" ? (e.enraged ? 15 : 10) : (e.enraged ? 9 : 5);
          for (let i=0;i<n;i++) this.enemyShot(e,dir+(e.pattern === "ring" ? i*TAU/n : (i-(n-1)/2)*.18),e.pattern === "fan" ? 222 : 180,13);
        } else if (e.reach<50) {
          this.hazards.push({...e,delay:.32,life:.18,r:55,damage:13});
        } else this.enemyShot(e,dir,166,10);
      }
      this.hazards = this.hazards.filter(h => {
        if (h.delay>0) {
          h.delay-=dt;
          if (h.delay<=0) {
            this.ring(h,h.color ?? "#ffabc9",h.r*1.2,.38);
            this.sparkle(h,h.color ?? "#ffabc9",16,105);
          }
          return true;
        }
        if (h.vx !== undefined) {h.x+=h.vx*dt;h.y+=h.vy*dt;}
        h.life-=dt;
        if (gap(h,p)<h.r+13 && !h.hit && p.hitUntil<this.time) {
          h.hit=true;
          p.hitUntil=this.time+.35;
          p.hp = Math.max(0,p.hp-h.damage*(p.ward>0 ? .22 : 1));
          this.sparkle(p,"#fda7c1",20,111);
          this.label(p,Math.ceil(h.damage*(p.ward>0 ? .22 : 1)),"#ffabc9");
          if (h.vx !== undefined) return false;
        }
        return h.life>0 && h.x>-80 && h.y>-80 && h.x<W+80 && h.y<H+80;
      });
      if (p.hp <= 0) d.state="fallen";
      else if (!d.layout.cleared && !this.activeTargets().length) {
        d.layout.cleared=true;
        this.hazards=[];
        if(d.layout.boss) {
          d.state=d.floor===A.depth.maxFloor ? "victory" : "cleared";
        } else {
          p.hp=Math.min(100,p.hp+10);
          this.callbacks.log("방 정화 · 생명력 10 회복 · 다음 통로가 열렸습니다.","길 열림");
        }
      }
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
          if (s.trail.length>16) s.trail.pop();
          s.x+=s.vx*dt;s.y+=s.vy*dt;s.left-=dt;
          const hit = targets.find(e => e.hp>0 && gap(e,s)<e.r+s.r);
          if (hit) {s.onHit(hit);return false;}
          const stone = this.mode === "depth" && this.dungeon.layout.stones.some(r => gap(r,s)<r.r+s.r*.6);
          if (stone) this.sparkle(s,s.color,16,94,s.key);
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
            this.sparkle(polar(p,z.r*.85,this.time*4),z.color,17,91,z.key);
            this.ring(p,z.color,z.r,.47,z.key);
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
      this.shake=Math.max(0,this.shake-dt*19);
      this.labels = this.labels.filter(x => {x.y-=dt*23;return (x.life-=dt)>0;});
      this.particles = this.particles.filter(x => {
        x.x+=x.vx*dt;x.y+=x.vy*dt;x.vx*=.98;x.vy*=.98;
        return (x.life-=dt)>0;
      });
    }
    drawTerrain(c) {
      c.fillStyle="#15101f";c.fillRect(0,0,W,H);
      const room=this.mode==="depth" ? this.dungeon.layout : null;
      if (room && this.terrain.complete && this.terrain.naturalWidth) {
        const w=this.terrain.naturalWidth/2,h=this.terrain.naturalHeight/2;
        const tile=room.theme.tile;
        c.drawImage(this.terrain,(tile%2)*w,Math.floor(tile/2)*h,w,h,0,0,W,H);
        c.fillStyle="#0c09141e";c.fillRect(0,0,W,H);
      } else if (this.bg.complete && this.bg.naturalWidth) {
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
      if (room) {
        const {theme,stones}=room;
        c.fillStyle=theme.hue+"15";c.fillRect(0,0,W,H);
        if (room.kind==="shrine") {
          const pulse=this.reduced ? 0 : Math.sin(this.time*2)*8;
          V.glow(c,mid.x,mid.y,79+pulse,theme.hue,.41);
          A.drawSigil(c,mid.x,mid.y,175,[[0,"range"],[4,"range"],[8,"range"]],theme.hue,this.time*.12,.82);
          c.font="34px Georgia";c.textAlign="center";c.textBaseline="middle";c.fillStyle="#f2fff4";
          c.fillText("✧",mid.x,mid.y);
        }
        for (const side of Object.keys(room.doors)) {
          const door=A.depth.directions[side];
          const color=room.cleared ? theme.hue : "#a8658f";
          V.glow(c,door.x,door.y,73,color,room.cleared ? .45 : .2);
          A.drawSigil(c,door.x,door.y,112,[],color,0,.56);
        }
        for (const rock of stones) {
          c.save();c.translate(rock.x,rock.y);c.rotate(rock.angle);
          c.beginPath();c.ellipse(2,12,rock.r*1.2,rock.r*.54,0,0,TAU);
          c.fillStyle="#08071291";c.fill();
          c.beginPath();
          const r=rock.r;
          c.moveTo(-r*.96,r*.15);c.lineTo(-r*.63,-r*.55);c.lineTo(r*.03,-r);
          c.lineTo(r*.77,-r*.51);c.lineTo(r,r*.28);c.lineTo(r*.23,r*.78);c.lineTo(-r*.44,r*.68);c.closePath();
          c.fillStyle="#171623";c.fill();c.strokeStyle=theme.hue+"66";c.lineWidth=1.3;c.stroke();
          c.beginPath();c.moveTo(-r*.6,-r*.5);c.lineTo(.14*r,-r*.17);c.lineTo(.77*r,-r*.51);
          c.lineTo(.28*r,r*.29);c.lineTo(-.53*r,r*.34);c.closePath();c.fillStyle=theme.hue+"39";c.fill();
          c.beginPath();c.moveTo(r*.12,-r*.78);c.lineTo(-r*.17,-r*.25);c.lineTo(r*.31,r*.04);c.lineTo(r*.05,r*.48);
          c.strokeStyle=theme.hue+"b0";c.lineWidth=1.5;c.stroke();
          c.restore();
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
    }
    drawActors(c,p,color,phase) {
      const actors=[...this.activeTargets(),p].sort((a,b) => a.y-b.y);
      const ratio=clamp(this.canvas.height/this.canvas.width*(W/H),.78,1.48);
      for(const actor of actors) {
        const isPlayer=actor===p;
        const size=isPlayer ? 93 : actor.boss ? 143 : actor.sprite===2 ? 89 : 81;
        const tint=isPlayer ? color : actor.marked ? A.elements[actor.marked.key].color : actor.color;
        const attack=Math.max(0,(isPlayer ? actor.castUntil ?? 0 : actor.attackUntil ?? 0)-this.time)*2.4;
        const hit=Math.max(0,(actor.hitUntil ?? 0)-this.time)*1.4;
        const bob=this.reduced ? 0 : Math.sin(phase*(actor.moving ? 15 : 3)+actor.x*.04)*(actor.moving ? 4.8 : actor.sprite===2 ? 1.2 : 2.7);
        V.paintSprite(c,this.atlas,isPlayer ? 0 : actor.sprite,actor,
          {size,color:tint,facing:actor.facing,bob,ratio,highlight:Math.min(.65,attack+hit)});
        if (isPlayer) {
          if (p.ward>0) {
            circle(c,p.x,p.y-13,29,color+"34");
            A.drawSigil(c,p.x,p.y-13,75,[],tint,phase*.6,.83);
          }
          continue;
        }
        if (actor.marked) V.glow(c,actor.x,actor.y+6,30,tint,.33);
        if (!actor.boss) {
          const barY=Math.max(12,actor.y-size*.89+bob-5);
          c.fillStyle="#090610";c.fillRect(actor.x-16,barY,32,4);
          c.fillStyle=tint;c.fillRect(actor.x-16,barY,32*(actor.hp/actor.maxHp),4);
        }
      }
    }
    draw() {
      const c=this.ctx;
      c.setTransform(this.canvas.width/W,0,0,this.canvas.height/H,0,0);
      this.drawTerrain(c);
      c.save();
      if (this.shake>0 && !this.reduced) c.translate(Math.sin(this.time*87)*this.shake,Math.cos(this.time*71)*this.shake*.7);
      const spell=this.callbacks.spell();
      const color=A.elements[spell.element].color;
      const phase=this.reduced ? 0 : this.time;
      for(const s of this.sparks) {
        const opacity=.19+(Math.sin(phase*1.85+s.phase)+1)*.24;
        c.globalAlpha=opacity;
          circle(c,s.x,(s.y-(phase*8)%H+H)%H,s.r,"#dab1ff");
      }
      c.globalAlpha=1;
      const p=this.player;
      if (this.mode === "lab") {
        const glare=c.createRadialGradient(p.x,p.y,0,p.x,p.y,137);
        glare.addColorStop(0,"#fff2ffca");glare.addColorStop(.12,color+"b0");glare.addColorStop(.45,color+"32");glare.addColorStop(1,color+"00");
        circle(c,p.x,p.y,137,glare);
        A.drawSigil(c,p.x,p.y,351,spell.nodes,color,phase*.045,.76);
        A.drawSigil(c,p.x,p.y,198,spell.nodes,"#f0cbff",-phase*.11,.81);
        for(let i=0;i<24;i++) {
          const q=polar(p,24+i*5.9,phase*(.3+i*.027)+i*2.39);
          circle(c,q.x,q.y,i%4===0 ? 2.4 : 1.2,i%3===0 ? "#f4d9ff" : color);
        }
        c.save();
        c.shadowColor="#c18bff";c.shadowBlur=27;
        c.fillStyle="#fff0ff";c.textAlign="center";c.textBaseline="middle";c.font="54px Georgia,serif";
        c.fillText("✦",p.x,p.y+2+Math.sin(phase*2)*3);
        c.restore();
        this.activeTargets().forEach(e => this.drawCrystal(c,e));
      } else this.drawActors(c,p,color,phase);
      for(const v of this.pending) {
        V.glow(c,v.p.x,v.p.y,29,v.color,.46);
        A.drawSigil(c,v.p.x,v.p.y,64,[],v.color,-phase*.4,.79);
        circle(c,v.p.x,v.p.y,12+Math.sin(phase*5)*5,v.color+"a0",1.5);
      }
      for(const h of this.hazards) {
        const danger=h.color ?? "#ff8eb4";
        if (h.vx!==undefined) {
          V.glow(c,h.x,h.y,h.r*2.25,danger,.84);
          circle(c,h.x,h.y,h.r*.64,"#ffe5f5");
        } else {
          circle(c,h.x,h.y,h.r,h.delay>0 ? danger+"3c" : danger+"b0");
          circle(c,h.x,h.y,h.r,danger,1.6);
          circle(c,h.x,h.y,h.r*Math.min(1,Math.max(.15,1-h.delay)),danger+"b6",1.1);
        }
      }
      for(const z of this.zones) {
        const center=z.orbit ? p : z.p;
        V.glow(c,center.x,center.y,z.r,z.color,.27);
        circle(c,center.x,center.y,z.r,z.color+"29");
        A.drawSigil(c,center.x,center.y,z.r*2.36,[],z.color,phase*.36,.83);
        if(z.orbit) for(let i=0;i<4;i++){
          const q=polar(center,z.r,phase*3+i*TAU/4);circle(c,q.x,q.y,8,z.color);
        }
      }
      for(const s of this.shots) V.paintShot(c,s,this.reduced);
      for(const r of this.rings) V.paintRing(c,r,this.reduced);
      V.paintParticles(c,this.particles);
      c.textAlign="center";c.textBaseline="middle";c.font="bold 16px Noto Sans KR, sans-serif";
      for(const s of this.labels) {
        c.globalAlpha=Math.min(1,s.life*2);c.fillStyle=s.color;c.fillText(s.text,s.x,s.y);
      }
      c.globalAlpha=.63;
      const aim=this.aim;
      if(this.mode==="lab" || this.dungeon.state==="playing") {
        circle(c,aim.x,aim.y,11,color,1.2);
        circle(c,aim.x,aim.y,2.1,"#f0ddff");
      }
      c.restore();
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
})();
