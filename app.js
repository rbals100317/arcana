(() => {
  "use strict";
  const A = window.Arcana;
  const $ = id => document.getElementById(id);
  const pick = items => items[Math.floor(Math.random()*items.length)];
  const groupLabels = {elements:"원소",forms:"형태",triggers:"발동 조건"};
  const fields = {elements:"element",forms:"form",triggers:"trigger"};
  const storageKey = "arcana-workshop-v1";
  let slots = [0,1,2].map(A.makeStarting), selected = 0, set = "elements";
  let mode = "lab", logTimeout, hudKey = "";

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.slots?.length === 3) slots = saved.slots.map((item,index) => A.cleanSpell(item) ?? A.makeStarting(index));
    if ([0,1,2].includes(saved?.selected)) selected = saved.selected;
  } catch {
    // The workshop can run without local storage.
  }
  const spell = () => slots[selected];

  function save() {
    try { localStorage.setItem(storageKey,JSON.stringify({slots,selected})); }
    catch { /* The current session still holds the designs. */ }
  }

  function log(message,status) {
    $("combat-log").lastElementChild.textContent=message;
    $("stage-status").textContent=status ?? (mode==="lab" ? "대기 중" : "탐사 중");
    clearTimeout(logTimeout);
    if (status) logTimeout=setTimeout(() => {$("stage-status").textContent=mode==="lab" ? "대기 중" : "탐사 중";},2000);
  }

  function updateHUD(d) {
    const hp = Math.ceil(d.player.hp), mana = Math.floor(d.player.mana);
    const remaining = d.layout.enemies.filter(e => e.hp>0).length;
    const key = [d.seed,d.floor,hp,mana,remaining,d.state].join("|");
    if (key === hudKey) return;
    hudKey = key;
    $("scene-name").textContent=d.layout.theme.name;
    $("hp-label").textContent="생명 "+hp+" · 마력 "+mana;
    $("hp-bar").style.width=hp+"%";
    $("wave-label").textContent=d.floor+"층 · "+(d.layout.boss ? "보스" : "적 "+remaining);
    $("dungeon-seed").textContent="시드 "+d.seed.toString(16).toUpperCase().padStart(8,"0");
    const state = {
      fallen:["탐사 종료","같은 던전에서 주문을 바꿔 다시 도전할 수 있어요.","다시 도전"],
      cleared:["봉인 해제","다음 층으로 이동합니다. 생명력이 최대 45 회복됩니다.","다음 층"],
      victory:["던전 정복",d.layout.boss?.name+"을(를) 쓰러뜨렸습니다.","새 던전"]
    }[d.state];
    $("battle-overlay").hidden=!state;
    if (state) {
      $("battle-result").textContent=state[0];
      $("battle-detail").textContent=state[1];
      $("battle-next").textContent=state[2];
    }
  }

  const arena = new A.Arena($("arena"),{spell,log,hud:updateHUD});

  function runeIcon(item,color) {
    const node=document.createElement("span");
    node.className="rune-icon";
    node.setAttribute("aria-hidden","true");
    node.style.setProperty("--tone",color);
    node.textContent=item.icon;
    return node;
  }

  function renderCatalog() {
    const root = $("catalog-grid"), scroll = root.scrollTop;
    const term = $("catalog-search").value.trim().toLocaleLowerCase();
    const all = Object.entries(A[set]);
    const rows = all.filter(([,item]) => (item.label+" "+item.tag).toLocaleLowerCase().includes(term));
    $("catalog-count").textContent=(term ? rows.length+"/"+all.length : all.length)+"개";
    $("variants-open").hidden=set!=="elements";
    $("variants-count").textContent=(Object.keys(A.elements).length*A.aspects.length)+"개";
    root.replaceChildren();
    for (const [key,item] of rows) {
      const active=spell()[fields[set]]===key;
      const button=document.createElement("button");
      button.className="rune-card"+(active ? " selected" : "");
      button.setAttribute("aria-pressed",active);
      button.dataset.rune=key;
      const color=item.color ?? "#c59af5";
      button.style.setProperty("--tone",color);
      const title=document.createElement("strong"),tag=document.createElement("small");
      title.textContent=item.label;tag.textContent=item.tag;
      button.append(runeIcon(item,color),title,tag);
      root.append(button);
    }
    if (!rows.length) {
      const empty=document.createElement("p");
      empty.className="empty";empty.textContent="검색 결과가 없습니다.";
      root.append(empty);
    }
    root.scrollTop=scroll;
  }

  function selectSet(key,focus = false) {
    if (set!==key) {
      set=key;
      $("catalog-search").value="";
      $("catalog-grid").scrollTop=0;
    }
    document.querySelectorAll("[data-set]").forEach(button => {
      const active=button.dataset.set===set;
      button.classList.toggle("active",active);
      button.setAttribute("aria-pressed",active);
    });
    renderCatalog();
    if (focus) {
      const target=$("catalog-grid").querySelector(".selected") ?? $("catalog-search");
      target.focus({preventScroll:innerWidth>960});
      if(innerWidth>960 && target.offsetParent && target!==$("catalog-search")) target.scrollIntoView({block:"nearest"});
    }
  }

  function renderFormula() {
    const s = spell(), p = A.parameters(s), element = A.elements[s.element];
    $("duration").value=s.duration;
    $("duration-value").textContent=s.duration+"초";
    const rows=$("formula-rows");
    rows.replaceChildren();
    for (const [group,field] of Object.entries(fields)) {
      const item=A[group][s[field]];
      const button=document.createElement("button");
      button.className="formula-row";
      button.dataset.pick=group;
      button.setAttribute("aria-label",groupLabels[group]+" 선택 · "+item.label);
      const info=document.createElement("span"), label=document.createElement("strong"), detail=document.createElement("small");
      const kind=document.createElement("span");
      kind.className="row-kind";kind.textContent=groupLabels[group];
      label.textContent=item.label;
      detail.textContent=field==="element" && s.aspect ? A.aspects[s.aspect].label+" 변형" : item.tag;
      info.append(label,detail);
      button.append(runeIcon(item,item.color ?? "#bb92f0"),info,kind);
      rows.append(button);
    }
    $("circle-count").textContent="각인 "+s.nodes.length+" / 12";
    const ctx=$("mini-circle").getContext("2d");
    ctx.clearRect(0,0,80,80);
    A.drawSigil(ctx,40,40,88,s.nodes,element.color,0,.93);
    $("stats").innerHTML="<div><small>피해량</small><strong>"+p.damage+"</strong></div><div><small>마력 소모</small><strong>"+p.cost+"</strong></div><div><small>유효 반경</small><strong>"+Math.round(p.radius)+"</strong></div>";
  }

  function renderSlots() {
    $("slots").replaceChildren(...slots.map((item,i) => {
      const button=document.createElement("button"), key=document.createElement("kbd"), name=document.createElement("span");
      button.className="slot"+(selected===i ? " active" : "");
      button.dataset.slot=i;
      button.setAttribute("aria-pressed",selected===i);
      button.title=item.name;
      key.textContent=i+1;
      name.className="slot-name";name.textContent=item.name;
      button.append(key,runeIcon(A.elements[item.element],A.elements[item.element].color),name);
      return button;
    }));
  }

  function renderAll() {
    $("spell-name").value=spell().name;
    renderCatalog();renderFormula();renderSlots();
  }

  function selectSlot(index, keyboard=false) {
    selected=index;
    renderAll();
    save();
    if (!keyboard) $("slots").querySelector("[data-slot='"+index+"']").focus({preventScroll:true});
  }

  function switchMode(next = mode==="lab" ? "depth" : "lab") {
    mode=next;
    hudKey="";
    arena.switch(mode);
    const depth=mode==="depth";
    for(const [id,active] of [["lab-tab",!depth],["depth-tab",depth]]) {
      $(id).classList.toggle("active",active);
      $(id).setAttribute("aria-pressed",active);
    }
    $("page-title").textContent=depth ? "던전 탐사" : "마법 설계 공방";
    $("page-subtitle").textContent=depth ? "직접 설계한 주문으로 세 층을 돌파하세요." : "원소와 룬을 엮어 나만의 주문을 만들어 보세요.";
    $("stage-title").lastChild.textContent=depth ? " 던전 전투" : " 주문 실험장";
    $("depth-action").lastChild.textContent=depth ? " 공방 복귀" : " 던전 입장";
    $("battle-hud").hidden=!depth;
    $("motion").hidden=!depth;
    $("reset-stage").setAttribute("aria-label",depth ? "새 던전 생성" : "실험장 초기화");
    $("reset-stage").title=depth ? "새 던전 생성" : "초기화";
    $("arena").setAttribute("aria-label",depth ? "던전 전투. 방향키로 이동하고 스페이스바로 주문을 시전합니다." : "마법 실험장. 클릭해 조준하고 스페이스바로 주문을 시전합니다.");
    const touch=matchMedia("(pointer: coarse)").matches;
    $("scene-hint").textContent=touch ? (depth ? "방향 버튼 이동 · 탭 시전" : "화면을 탭해 시전") : (depth ? "WASD 이동 · 클릭 / SPACE 시전" : "클릭 조준 · SPACE 시전");
    if (!depth) {
      $("scene-name").textContent="마력 관측실";
      $("battle-overlay").hidden=true;
      $("dungeon-seed").textContent="";
    }
    log(depth ? "움직이며 공격을 피하고, 룬을 연이어 시전하세요." : "주문을 시전해 마력을 관측하세요.");
  }

  function show(title, html) {
    $("dialog-title").textContent=title;
    $("dialog-body").innerHTML=html;
    if (!$("modal").open) $("modal").showModal();
    arena.keys.clear();
    arena.paused=true;
    return $("dialog-body");
  }

  function openHelp() {
    show("조작법",`<ol>
      <li>룬 도감에서 원소, 형태와 발동 조건을 선택하세요. 원소 변형과 지속 시간도 바꿀 수 있어요.</li>
      <li>마법진의 점에 위력, 범위 또는 효율 룬을 놓아 주문 수치를 조절하세요.</li>
      <li>실험장에서 연습 수정을 조준하고 <kbd>SPACE</kbd>를 누르세요. 터치 화면에서는 탭으로 시전합니다.</li>
      <li>서로 반응하는 원소를 4초 안에 같은 대상에 명중시키세요. <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>으로 장착 주문을 바꿉니다.</li>
      <li>던전에서는 방향키나 <kbd>WASD</kbd>로 이동하고, 마력이 모이면 다시 시전하세요.</li>
    </ol>`);
  }

  function openReactions() {
    const body=show("원소 연쇄 도감","<p>같은 대상에 두 원소를 4초 안에 명중시키면 반응이 일어납니다.</p><div class='reaction-list'></div>");
    body.querySelector(".reaction-list").innerHTML=A.reactions.map(r =>
      "<div class='reaction-line'><span>"+r.pair.map(key => A.elements[key].label).join(" + ")+"</span><span><strong>"+r.label+"</strong><small>"+r.detail+"</small></span></div>").join("");
  }

  function openVariants() {
    const body=show("원소 계열 변형",`<label for="variant-element">원소 계열</label><select id="variant-element"></select><div class="variant-grid" aria-label="변형 선택"></div><p class="dialog-feedback" role="status"></p>`);
    const family=body.querySelector("select"), grid=body.querySelector(".variant-grid");
    for (const [key,item] of Object.entries(A.elements)) family.add(new Option(item.label,key));
    family.value=spell().element;
    const percent = number => Math.round(number*100)+"%";
    function renderVariants() {
      grid.innerHTML=A.aspects.map((aspect,i) => {
        const active=spell().element===family.value && spell().aspect===i;
        const detail="피해 "+percent(aspect.power)+" · 범위 "+percent(aspect.range)+" · 속도 "+percent(aspect.speed)+" · 소모 "+percent(aspect.cost)+" · 지속 "+percent(aspect.uptime);
        return "<button class='quiet' data-aspect='"+i+"' aria-pressed='"+active+"' title='"+detail+"'>"+aspect.label+"<small>피해 "+percent(aspect.power)+"</small></button>";
      }).join("");
    }
    grid.addEventListener("click",event => {
      const button=event.target.closest("[data-aspect]");
      if (!button) return;
      spell().element=family.value;
      spell().aspect=Number(button.dataset.aspect);
      save();renderAll();renderVariants();
      grid.querySelector("[data-aspect='"+spell().aspect+"']").focus();
      body.querySelector(".dialog-feedback").textContent=button.title;
    });
    family.addEventListener("change",() => {
      renderVariants();
      body.querySelector(".dialog-feedback").textContent="";
    });
    renderVariants();
  }

  function openCircle() {
    const body=show("마법진 편집",`<p>룬의 종류를 고르고 마법진의 점을 누르세요. 배치한 순서대로 선이 연결됩니다.</p><div class="segments" aria-label="각인 종류"></div><div class="glyph-pad"><canvas width="330" height="330" aria-hidden="true"></canvas></div><div class="dialog-actions"><button id="undo-node" class="quiet">마지막 각인 취소</button><button id="clear-nodes" class="quiet">각인 지우기</button><span class="dialog-feedback" role="status"></span></div>`);
    let kind="power";
    const tabs=body.querySelector(".segments"), pad=body.querySelector(".glyph-pad"), ctx=pad.querySelector("canvas").getContext("2d");
    tabs.innerHTML=Object.entries(A.nodeKinds).map(([key,item]) =>
      "<button data-kind='"+key+"'>"+item.symbol+" "+item.label+"</button>").join("");
    for(let index=0;index<12;index++) {
      const [x,y]=A.nodePosition(index), button=document.createElement("button");
      button.style.left=x*100+"%";button.style.top=y*100+"%";
      button.dataset.node=index;
      button.addEventListener("click",() => {
        const found=spell().nodes.findIndex(node => node[0]===index);
        if (found>=0 && spell().nodes[found][1]===kind) spell().nodes.splice(found,1);
        else if (found>=0) spell().nodes[found][1]=kind;
        else spell().nodes.push([index,kind]);
        renderCircle();save();renderFormula();
      });
      pad.append(button);
    }
    function renderCircle() {
      tabs.querySelectorAll("button").forEach(button => {
        const active=kind===button.dataset.kind;
        button.classList.toggle("active",active);button.setAttribute("aria-pressed",active);
      });
      const s=spell(), p=A.parameters(s);
      pad.querySelectorAll("button").forEach(button => {
        const index=Number(button.dataset.node), selected=s.nodes.find(node => node[0]===index);
        button.classList.toggle("active",!!selected);
        button.setAttribute("aria-pressed",!!selected);
        button.setAttribute("aria-label",(index+1)+"번 각인점 · "+(selected ? A.nodeKinds[selected[1]].label : "비어 있음"));
        button.textContent=selected ? A.nodeKinds[selected[1]].symbol : "·";
      });
      ctx.clearRect(0,0,330,330);
      A.drawSigil(ctx,165,165,330,s.nodes,A.elements[s.element].color,0,.95);
      body.querySelector(".dialog-feedback").textContent="피해 "+p.damage+" · 소모 "+p.cost+" · 반경 "+Math.round(p.radius);
      $("undo-node").disabled=$("clear-nodes").disabled=!s.nodes.length;
    }
    tabs.addEventListener("click",event => {
      if (!event.target.dataset.kind) return;
      kind=event.target.dataset.kind;renderCircle();
    });
    $("undo-node").addEventListener("click",() => {spell().nodes.pop();renderCircle();save();renderFormula();});
    $("clear-nodes").addEventListener("click",() => {spell().nodes=[];renderCircle();save();renderFormula();});
    renderCircle();
  }

  function openLibrary() {
    const body=show("설계도 공유 및 가져오기",`<p>현재 슬롯의 설계도를 공유하거나, 다른 설계도를 현재 슬롯에 불러옵니다.</p>
      <label for="share-code">내 설계도 코드</label><textarea id="share-code" readonly spellcheck="false"></textarea>
      <div class="dialog-actions"><button id="copy-code" class="quiet">코드 복사</button><button id="copy-link" class="quiet">공유 링크 복사</button></div>
      <label for="import-code">받은 설계도 코드 또는 링크</label><textarea id="import-code" placeholder="ARC1.…" spellcheck="false" maxlength="3000"></textarea>
      <div class="dialog-actions"><button id="import" class="primary">현재 슬롯에 불러오기</button><span role="status" class="dialog-feedback"></span></div>`);
    const output=$("share-code"), feedback=body.querySelector(".dialog-feedback");
    output.value=A.exportCode(spell());
    async function copy(value,kind) {
      output.value=value;
      output.focus();output.select();
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
        else if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
        feedback.textContent=kind+"를 복사했습니다.";
      } catch {
        feedback.textContent="선택된 텍스트를 복사하세요.";
      }
    }
    $("copy-code").addEventListener("click",() => copy(A.exportCode(spell()),"코드"));
    $("copy-link").disabled=location.protocol==="file:";
    $("copy-link").addEventListener("click",() => copy(location.href.split("#")[0]+"#spell="+A.exportCode(spell()),"링크"));
    $("import").addEventListener("click",() => {
      const next=A.importCode($("import-code").value);
      if (!next) {feedback.textContent="설계도 코드나 링크를 확인해 주세요.";return;}
      slots[selected]=next;
      save();renderAll();
      output.value=A.exportCode(next);
      $("import-code").value="";
      feedback.textContent=(selected+1)+"번 슬롯에 설계도를 불러왔습니다.";
    });
  }

  $("modal").addEventListener("close",() => {arena.paused=false;});
  $("close-dialog").addEventListener("click",() => $("modal").close());
  $("help-open").addEventListener("click",openHelp);
  $("reactions-open").addEventListener("click",openReactions);
  $("circle-open").addEventListener("click",openCircle);
  $("variants-open").addEventListener("click",openVariants);
  $("library-open").addEventListener("click",openLibrary);
  $("lab-tab").addEventListener("click",() => switchMode("lab"));
  $("depth-tab").addEventListener("click",() => switchMode("depth"));
  $("depth-action").addEventListener("click",() => switchMode());
  $("battle-next").addEventListener("click",() => {arena.next();log("새 전투가 시작됐습니다.");});
  $("reset-stage").addEventListener("click",() => {
    if (mode==="lab") {arena.resetLab();log("연습 수정과 조준점을 초기화했습니다.");}
    else {arena.newDungeon();log("새 던전이 생성됐습니다.");}
  });
  $("cast").addEventListener("click",() => arena.cast(spell()));
  $("catalog-search").addEventListener("input",renderCatalog);
  document.querySelectorAll("[data-set]").forEach(button => button.addEventListener("click",() => selectSet(button.dataset.set)));
  $("catalog-grid").addEventListener("click",event => {
    const button=event.target.closest("[data-rune]");
    if (!button) return;
    const field=fields[set], value=button.dataset.rune;
    if (set==="elements" && spell().element!==value) spell().aspect=0;
    spell()[field]=value;
    save();renderCatalog();renderFormula();renderSlots();
    $("catalog-grid").querySelector("[data-rune='"+value+"']").focus({preventScroll:true});
  });
  $("formula-rows").addEventListener("click",event => {
    const row=event.target.closest("[data-pick]");
    if (row) selectSet(row.dataset.pick,true);
  });
  $("slots").addEventListener("click",event => {
    const button=event.target.closest("[data-slot]");
    if (button) selectSlot(Number(button.dataset.slot));
  });
  $("spell-name").addEventListener("input",event => {
    spell().name=event.target.value.trim() || "이름 없는 주문";save();renderSlots();
  });
  $("spell-name").addEventListener("blur",() => {$("spell-name").value=spell().name;});
  $("duration").addEventListener("input",event => {spell().duration=Number(event.target.value);save();renderFormula();});
  $("randomize").addEventListener("click",() => {
    const element=pick(Object.keys(A.elements)), form=pick(Object.keys(A.forms));
    const nodes=Array.from({length:4},(_,i) => [(i*3+Math.floor(Math.random()*3))%12,pick(Object.keys(A.nodeKinds))]);
    slots[selected]={name:A.elements[element].label+"의 "+A.forms[form].label,element,form,trigger:pick(Object.keys(A.triggers)),
      duration:(3+Math.floor(Math.random()*9))/2,aspect:Math.floor(Math.random()*A.aspects.length),nodes};
    save();renderAll();log("현재 슬롯에 무작위 주문을 설계했습니다.");
  });
  $("arena").addEventListener("pointermove",event => {if (event.pointerType==="mouse") arena.point(event);});
  $("arena").addEventListener("pointerdown",event => {
    if (event.button!==0) return;
    arena.point(event);
    if (mode==="depth" || event.pointerType!=="mouse") arena.cast(spell());
  });
  document.querySelectorAll("[data-key]").forEach(button => {
    button.addEventListener("pointerdown",event => {
      button.setPointerCapture(event.pointerId);
      arena.keys.add(button.dataset.key);
    });
    for (const end of ["pointerup","pointercancel","lostpointercapture"]) button.addEventListener(end,() => arena.keys.delete(button.dataset.key));
  });
  const motion = {KeyW:"w",KeyA:"a",KeyS:"s",KeyD:"d",ArrowUp:"ArrowUp",ArrowLeft:"ArrowLeft",ArrowDown:"ArrowDown",ArrowRight:"ArrowRight"};
  window.addEventListener("keydown",event => {
    if ($("modal").open || event.ctrlKey || event.metaKey || event.altKey || event.isComposing
      || event.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (event.code==="Space") {
      if (event.target.matches?.("button:focus-visible,a:focus-visible") && event.target!==$("cast")) return;
      event.preventDefault();
      if (!event.repeat) arena.cast(spell());
    } else if (/^Digit[123]$/.test(event.code) && !event.repeat) {
      selectSlot(Number(event.code.at(-1))-1,true);
    } else if (mode==="depth" && motion[event.code]) {
      event.preventDefault();arena.keys.add(motion[event.code]);
    }
  });
  window.addEventListener("keyup",event => arena.keys.delete(motion[event.code]));
  window.addEventListener("blur",() => arena.keys.clear());

  function importHash() {
    if (!location.hash.startsWith("#spell=")) return;
    const incoming=A.importCode(location.hash);
    if (incoming) {
      slots[selected]=incoming;
      save();renderAll();log("공유 설계도를 현재 슬롯에 불러왔습니다.");
    } else log("공유 링크의 설계도 코드를 읽을 수 없습니다.");
    try {history.replaceState(null,"",location.pathname+location.search);}
    catch { /* A local file URL can restrict history updates. */ }
  }
  renderAll();
  switchMode("lab");
  importHash();
  window.addEventListener("hashchange",importHash);
})();
