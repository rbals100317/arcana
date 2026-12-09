(() => {
  "use strict";

  const elements = {
    arcane: { label: "비전", icon: "✧", color: "#cfa3ff", tag: "마력", damage: 28, effect: "공명" },
    ember:  { label: "화염", icon: "♨", color: "#ff926e", tag: "연소", damage: 32, effect: "화상" },
    frost:  { label: "냉기", icon: "❄", color: "#87e0ff", tag: "빙결", damage: 24, effect: "감속" },
    storm:  { label: "번개", icon: "ϟ", color: "#ffe17c", tag: "감전", damage: 27, effect: "충격" },
    tide:   { label: "물결", icon: "≋", color: "#61baff", tag: "침수", damage: 23, effect: "젖음" },
    venom:  { label: "독", icon: "❋", color: "#a5e584", tag: "부식", damage: 24, effect: "중독" },
    gale:   { label: "바람", icon: "⟲", color: "#86eed3", tag: "확산", damage: 22, effect: "밀치기" },
    stone:  { label: "대지", icon: "⬟", color: "#e2b081", tag: "충돌", damage: 33, effect: "둔화" },
    light:  { label: "빛", icon: "☼", color: "#fff1ab", tag: "섬광", damage: 26, effect: "회복" },
    void:   { label: "공허", icon: "☾", color: "#a493e5", tag: "흡인", damage: 31, effect: "끌어당김" },
    bloom:  { label: "생장", icon: "✿", color: "#ff9ddb", tag: "속박", damage: 21, effect: "속박" },
    echo:   { label: "파동", icon: "◍", color: "#f29fd4", tag: "진동", damage: 28, effect: "밀치기" }
  };
  const forms = {
    bolt:   { label: "투사체", icon: "➶", tag: "직선 비행", power: 1.1, radius: 11, cost: 12 },
    burst:  { label: "폭발", icon: "✸", tag: "원형 범위", power: 1.18, radius: 100, cost: 21 },
    beam:   { label: "광선", icon: "⟋", tag: "순간 관통", power: .85, radius: 24, cost: 17 },
    orbit:  { label: "회전 궤도", icon: "◎", tag: "자신 주위", power: .65, radius: 77, cost: 18 },
    field:  { label: "장판", icon: "◈", tag: "지속 범위", power: .43, radius: 89, cost: 23 },
    fan:    { label: "부채꼴", icon: "⟢", tag: "산탄 확산", power: .56, radius: 12, cost: 15 },
    comet:  { label: "낙성", icon: "✵", tag: "하늘에서 낙하", power: 1.65, radius: 74, cost: 24 },
    ward:   { label: "결계", icon: "⬡", tag: "방어와 반격", power: .82, radius: 105, cost: 22 }
  };
  const triggers = {
    instant:   { label: "즉시 발동", icon: "✦", tag: "시전과 동시에", power: 1, cost: 0 },
    delay:     { label: "지연 발동", icon: "◷", tag: "0.7초 뒤", power: 1.24, cost: -1 },
    impact:    { label: "충돌 발동", icon: "⊙", tag: "신호탄 명중 시", power: 1.27, cost: 2 },
    proximity: { label: "접근 감지", icon: "⌖", tag: "목표가 근처에 오면", power: 1.2, cost: -2 },
    echo:      { label: "메아리", icon: "◌", tag: "약한 주문 한 번 추가", power: .83, cost: 6 },
    chain:     { label: "연쇄 발동", icon: "❖", tag: "다른 원소로 후속타", power: .72, cost: 9 },
    expiry:    { label: "만료 발동", icon: "◆", tag: "설정한 지속 시간 뒤", power: 1.55, cost: -2 },
    marked:    { label: "표식 감지", icon: "✥", tag: "원소 표식이 있을 때", power: 1.48, cost: -3 }
  };
  const aspects = [
    ["기본",1,1,1,1], ["예리",1.28,.78,1.08,1.13], ["광역",.86,1.29,.9,1.04],
    ["질주",.88,.88,1.46,1.08], ["절약",.82,.88,1,.69], ["압축",1.48,.67,.86,1.26],
    ["잔향",.94,1.12,.97,1.11,1.45], ["격류",1.08,1.18,1.19,1.32], ["응축",1.17,.8,1.25,.96],
    ["서행",1.18,1.12,.61,1.02], ["극점",1.61,.69,.69,1.44], ["소용돌이",.72,1.54,1.12,1.25],
    ["여광",.82,1.05,.9,.88,1.67], ["섬광",1.12,.87,1.41,1.18,.72], ["균형",1.06,1.1,1.06,1.14],
    ["침전",.94,1.26,.75,.84,1.1], ["진공",1.34,.73,1.18,1.08,.8], ["만개",1.16,1.4,.78,1.48,1.25]
  ].map(([label, power, range, speed, cost, uptime = 1]) => ({ label, power, range, speed, cost, uptime }));

  const reactions = [
    { pair:["ember","frost"], label:"열충격", detail:"큰 범위에 즉시 피해", power:37, radius:128, color:"#ffd0b7" },
    { pair:["tide","storm"], label:"전도", detail:"주변 적에게 번개 전이", power:32, radius:170, color:"#d8e7ff" },
    { pair:["tide","ember"], label:"증기 폭발", detail:"넓은 증기 폭발", power:26, radius:155, color:"#ecb4c8" },
    { pair:["tide","frost"], label:"급속 빙결", detail:"광역 동결과 피해", power:23, radius:135, color:"#a3f6ff", freeze:1.9 },
    { pair:["gale","ember"], label:"불꽃 확산", detail:"화염 표식과 피해를 전파", power:24, radius:155, color:"#ffab91", spread:"ember" },
    { pair:["venom","ember"], label:"부식 폭발", detail:"독성 폭발과 연속 피해", power:34, radius:116, color:"#d9ff9c", spread:"venom" },
    { pair:["bloom","tide"], label:"급성장", detail:"주변을 뿌리로 속박", power:24, radius:127, color:"#aefbb4", freeze:1.6 },
    { pair:["void","light"], label:"일식", detail:"주변 적을 끌어당기고 폭발", power:40, radius:155, color:"#efd8ff", pull:true },
    { pair:["stone","echo"], label:"지반 공명", detail:"진동으로 주변 적을 둔화", power:30, radius:143, color:"#ffc8e8", freeze:.8 },
    { pair:["arcane","storm"], label:"비전 과부하", detail:"전기 마력 폭발", power:36, radius:136, color:"#f4d2ff" }
  ];

  const opposing = Object.fromEntries(Object.keys(elements).map(key => {
    const pair = reactions.find(r => r.pair.includes(key))?.pair;
    return [key, pair?.find(other => other !== key) ?? "arcane"];
  }));
  const nodeKinds = {
    power: {label:"위력", color:"#fbb5e2", symbol:"✦"},
    range: {label:"범위", color:"#95e6ff", symbol:"◇"},
    flow: {label:"효율", color:"#c6a1ff", symbol:"✧"}
  };
  const starting = [
    { name:"월식의 불씨", element:"arcane", form:"bolt", trigger:"instant", duration:2.5, aspect:0, nodes:[[0,"power"],[3,"range"],[6,"power"],[9,"flow"]] },
    { name:"서리 파동", element:"frost", form:"burst", trigger:"instant", duration:2, aspect:2, nodes:[[1,"range"],[5,"range"],[9,"flow"]] },
    { name:"사슬 번개", element:"storm", form:"beam", trigger:"chain", duration:3, aspect:3, nodes:[[0,"power"],[4,"flow"],[8,"flow"]] }
  ];
  const makeStarting = index => structuredClone(starting[index]);
  const own = (group, key) => typeof key === "string" && Object.hasOwn(group, key);
  const chainFor = spell => own(elements,spell.chainElement) && spell.chainElement!==spell.element
    ? spell.chainElement : opposing[spell.element];

  function cleanSpell(data) {
    if (!data || typeof data !== "object" || !own(elements,data.element)
      || !own(forms,data.form) || !own(triggers,data.trigger)
      || typeof data.duration !== "number" || !Number.isFinite(data.duration)
      || data.duration < .5 || data.duration > 8
      || !Number.isInteger(data.aspect) || data.aspect < 0 || data.aspect >= aspects.length
      || typeof data.name !== "string" || !Array.isArray(data.nodes) || data.nodes.length > 12) return null;
    const place = new Set();
    for (const node of data.nodes) {
      if (!Array.isArray(node) || node.length !== 2 || !Number.isInteger(node[0])
        || node[0] < 0 || node[0] > 11 || place.has(node[0]) || !own(nodeKinds,node[1])) return null;
      place.add(node[0]);
    }
    const chainElement=own(elements,data.chainElement) && data.chainElement!==data.element ? {chainElement:data.chainElement} : {};
    return {name:data.name.trim().slice(0,32) || "이름 없는 주문", element:data.element,
      form:data.form, trigger:data.trigger, duration:Math.round(data.duration * 2) / 2,
      aspect:data.aspect, nodes:data.nodes.map(([index,kind]) => [index,kind]), ...chainElement};
  }

  function parameters(spell) {
    const counts = {power:0,range:0,flow:0};
    for (const [,kind] of spell.nodes) counts[kind]++;
    const element = elements[spell.element];
    const form = forms[spell.form];
    const trigger = triggers[spell.trigger];
    const aspect = aspects[spell.aspect];
    return {
      damage:Math.round(element.damage * form.power * trigger.power * aspect.power * (1 + .065 * counts.power)),
      radius:form.radius * aspect.range * (1 + .069 * counts.range),
      speed:aspect.speed,
      time:spell.duration * aspect.uptime,
      cost:Math.max(5,Math.round((form.cost + trigger.cost + spell.duration*1.1 + counts.power*1.5 + counts.range*.8) * aspect.cost - counts.flow*1.75))
    };
  }

  function nodePosition(index) {
    const angle = index * Math.PI / 6 - Math.PI / 2;
    const distance = index % 2 ? .275 : .345;
    return [.5 + Math.cos(angle)*distance, .5 + Math.sin(angle)*distance];
  }

  function drawSigil(ctx, centerX, centerY, size, nodes, color, angle = 0, alpha = 1) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);
    ctx.scale(size,size);
    ctx.translate(-.5,-.5);
    ctx.globalAlpha = alpha;
    ctx.lineWidth = .004;
    ctx.strokeStyle = color;
    for (const radius of [.16,.21,.345,.393,.422]) {
      ctx.globalAlpha = alpha * (radius > .3 ? .58 : .28);
      ctx.beginPath();
      ctx.arc(.5,.5,radius,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * .65;
    for (let i=0;i<48;i++) {
      const rad = i*Math.PI/24;
      const inner = i%4 === 0 ? .395 : .406;
      ctx.beginPath();
      ctx.moveTo(.5+Math.cos(rad)*inner,.5+Math.sin(rad)*inner);
      ctx.lineTo(.5+Math.cos(rad)*.42,.5+Math.sin(rad)*.42);
      ctx.stroke();
    }
    if (nodes.length) {
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      nodes.forEach(([index],i) => {
        const [x,y] = nodePosition(index);
        if (i === 0) ctx.moveTo(x,y);
        else ctx.lineTo(x,y);
      });
      if (nodes.length > 2) ctx.closePath();
      ctx.stroke();
      nodes.forEach(([index,kind]) => {
        const [x,y] = nodePosition(index);
        ctx.fillStyle = nodeKinds[kind].color;
        ctx.beginPath();
        ctx.arc(x,y,.011,0,Math.PI*2);
        ctx.fill();
      });
    }
    ctx.restore();
  }

  function exportCode(spell) {
    const bytes = new TextEncoder().encode(JSON.stringify({version:1,spell}));
    return "ARC1." + btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  }

  function importCode(value) {
    const raw = value.trim();
    const code = raw.includes("#spell=") ? raw.split("#spell=").at(-1) : raw;
    if (!/^ARC1\.[\w-]{1,2400}$/.test(code)) return null;
    try {
      const bytes = Uint8Array.from(atob(code.slice(5).replaceAll("-","+").replaceAll("_","/")), char => char.charCodeAt(0));
      const data = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      return data.version === 1 ? cleanSpell(data.spell) : null;
    } catch {
      return null;
    }
  }

  window.Arcana = {elements,forms,triggers,aspects,reactions,nodeKinds,makeStarting,chainFor,
    cleanSpell,parameters,nodePosition,drawSigil,exportCode,importCode};
})();
