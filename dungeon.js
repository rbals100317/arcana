(() => {
  "use strict";
  const A = window.Arcana;
  const W = 880, H = 520;
  const directions = {
    north:{dx:0,dy:-1,opposite:"south",label:"북쪽",x:440,y:37},
    east:{dx:1,dy:0,opposite:"west",label:"동쪽",x:844,y:260},
    south:{dx:0,dy:1,opposite:"north",label:"남쪽",x:440,y:484},
    west:{dx:-1,dy:0,opposite:"east",label:"서쪽",x:36,y:260}
  };
  const themes = [
    {name:"흑요석 성채",hue:"#a790fa",tile:0},
    {name:"서리 기록소",hue:"#8cd8f5",tile:1},
    {name:"뿌리의 성소",hue:"#86e0b2",tile:2},
    {name:"잿빛 예배당",hue:"#f7a570",tile:3}
  ];
  const guardians = [
    {name:"보랏빛 균열의 수호자",color:"#d099ff",sprite:4,pattern:"ring"},
    {name:"빙하를 가르는 망령",color:"#a5e6ff",sprite:3,pattern:"fan"},
    {name:"뿌리를 지키는 별무리",color:"#a3f4c8",sprite:4,pattern:"cross"},
    {name:"재의 왕관",color:"#ffb781",sprite:5,pattern:"meteor"}
  ];
  const mobs = [
    {name:"부유 룬",color:"#cc9fff",sprite:1,speed:68,reach:168,hp:49},
    {name:"슬레이트 파수꾼",color:"#ffb189",sprite:2,speed:93,reach:43,hp:68},
    {name:"서리 비룡",color:"#98e3ff",sprite:3,speed:70,reach:210,hp:52}
  ];
  const counts = [5,6,7,8];
  const maxFloor = counts.length;
  const roomNames = ["감시 초소","갈림길","폐허 회랑","룬 보관실","봉인 광장","수색실","금 간 제단"];

  function seeded(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  const choose = (array,random) => array[Math.floor(random()*array.length)];
  const key = (x,y) => x+","+y;
  const length = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

  function populate(room,theme,level,seed) {
    const random=seeded(seed);
    const boss=room.kind==="boss" ? guardians[theme.tile] : null;
    const count=boss ? 1 : room.kind==="fight" ? Math.min(5,2+Math.floor((level+room.depth+random()*2)/3)) : 0;
    const enemies=Array.from({length:count},(_,i) => {
      const type=boss ?? choose(mobs,random);
      const angle=i/Math.max(1,count)*Math.PI*2+random()*.7;
      const x=boss ? 478+random()*95 : W*.51+Math.cos(angle)*(101+random()*94);
      const y=boss ? 247 : H*.5+Math.sin(angle)*(79+random()*66);
      const hp=boss ? 227+level*54+Math.floor(random()*31) : type.hp+level*6;
      return {...type,x,y,hp,maxHp:hp,r:boss ? 35 : 18,boss:!!boss,cooldown:1.24+random()*.6,marked:null,slow:0};
    });
    const stones=[];
    if (room.kind==="fight") {
      for(let i=0;i<15 && stones.length<1+Math.min(3,level);i++) {
        const stone={x:165+random()*550,y:100+random()*320,r:18+random()*15,angle:random()*Math.PI};
        if (Math.abs(stone.y-H/2)<50 || Math.abs(stone.x-W/2)<55) continue;
        if ([...stones,...enemies].some(other => length(stone,other)<stone.r+other.r+57)) continue;
        stones.push(stone);
      }
    }
    return {...room,theme,boss,enemies,stones,visited:false,cleared:enemies.length===0,rewarded:false,
      name:boss ? "수호자의 전당" : room.kind==="entry" ? "입구" : room.kind==="shrine" ? "회복의 제단" : choose(roomNames,random)};
  }

  function makeDepthFloor(seed,level) {
    const random=seeded((seed+Math.imul(level,0x96e2da75)) >>> 0);
    const theme=themes[((seed >>> 0)%themes.length+level-1)%themes.length];
    const start={id:"2,2",x:2,y:2,depth:0,doors:{},kind:"entry"};
    const rooms=[start], cells=new Set([start.id]);
    while(rooms.length<counts[level-1]) {
      const candidates=[];
      for(const room of rooms) {
        for(const [side,dir] of Object.entries(directions)) {
          const x=room.x+dir.dx,y=room.y+dir.dy;
          if (x>=0 && x<5 && y>=0 && y<5 && !cells.has(key(x,y))) candidates.push({room,side,dir,x,y});
        }
      }
      // Extend paths before adding side rooms so every floor has a distinct approach to its boss.
      const longest=Math.max(...rooms.map(room => room.depth));
      const path=candidates.filter(c => c.room.depth===longest && Object.keys(c.room.doors).length<2);
      const {room,side,dir,x,y}=choose(rooms.length<=2 ? path : candidates,random);
      const id=key(x,y), created={id,x,y,depth:room.depth+1,doors:{[dir.opposite]:room.id},kind:"fight"};
      room.doors[side]=id;
      rooms.push(created);
      cells.add(id);
    }
    const byDepth=rooms.slice(1).sort((a,b) => b.depth-a.depth);
    byDepth[0].kind="boss";
    const branches=byDepth.filter(room => room.kind==="fight" && Object.keys(room.doors).length===1);
    const shrine=choose(branches.length ? branches : byDepth.slice(1),random);
    shrine.kind="shrine";
    const map=Object.fromEntries(rooms.map(room => [room.id,populate(room,theme,level,Math.floor(random()*0xffffffff))]));
    return {rooms:map,startId:start.id,theme,bossId:byDepth[0].id,size:rooms.length};
  }

  A.depth = {directions,maxFloor,makeDepthFloor,seeded};
})();
