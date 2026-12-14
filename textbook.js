(() => {
  "use strict";

  const books = window.TEXTBOOK_WORDS;
  const root = document.getElementById("textbook-content");
  const key = "shanghai-vocab:textbook:v1";
  const modes = {dictation:"听写", spelling:"看中文拼写", meaning:"英选中"};
  const saved = (() => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  })();
  const store = () => {
    try { localStorage.setItem(key, JSON.stringify(saved)); } catch {}
  };
  let book = books[saved.book] ? Number(saved.book) : 0;
  let unit = books[book].units[saved.unit] ? Number(saved.unit) : 0;
  let phonicsRows, openCard;
  let session, initialized = false, activeAudio, audioContext, sequence = 0;
  const decoded = new Map();
  const esc = str => String(str).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  function canon(str) {
    return str.normalize("NFKC").toLowerCase().replace(/[‘’]/g,"'").replace(/[‐‑–—]/g,"-")
      .replace(/…/g,"...").replace(/[.!?]+$/,"").trim().replace(/\s+/g," ");
  }
  const current = () => books[book].units[unit];
  const keyFor = () => books[book].id + ":" + unit;
  const stats = () => saved.units?.[keyFor()] || {wrong:[]};
  const words = () => current().rows.map(([word,gloss,alt],i) => ({word,gloss,alt,id:i}));
  const picked = () => new Set((saved.selected?.[keyFor()] || []).filter(i=>Number.isInteger(i)&&i>=0&&i<current().rows.length));
  function savePicked(ids) {
    saved.selected ||= {};
    saved.selected[keyFor()] = [...ids];
    store();
    root.querySelectorAll("[data-tb-pick]").forEach(input => { input.checked=ids.has(Number(input.dataset.tbPick)); });
    root.querySelector("#tb-picked-count").textContent = "已选 " + ids.size + " 个";
    root.querySelector('[data-tb-action="picked-start"]').disabled = !ids.size;
    root.querySelector('[data-tb-action="pick-clear"]').disabled = !ids.size;
    root.querySelector('[data-tb-action="pick-all"]').disabled = ids.size===current().rows.length;
  }

  function shuffle(source) {
    const items = source.slice();
    for (let i=items.length-1;i>0;i--) {
      const j = Math.floor(Math.random() * (i+1));
      [items[i],items[j]] = [items[j],items[i]];
    }
    return items;
  }
  function stopAudio() {
    sequence++;
    if (activeAudio) { activeAudio.stop(); activeAudio = null; }
    if (window.speechSynthesis) speechSynthesis.cancel();
  }
  const pronounce = word => word.replace(/\s*\([^)]*\)/g,"").replace(/…|\.{3}/g,"").trim();
  async function play(word, statusElement = root.querySelector("#tb-audio-status"), onPlay) {
    stopAudio();
    const now = sequence;
    const status = text => {
      if (sequence === now) {
        if (statusElement?.isConnected) statusElement.textContent = text;
      }
    };
    status("");
    const part = current().audio?.[word.id];
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (part && AudioEngine) {
      const url = "assets/textbook/" + books[book].id + "-" + (unit+1) + ".mp3?v=1";
      try {
        audioContext ||= new AudioEngine();
        // Resume in the original click or tap (required on mobile browsers).
        const unlocked = audioContext.resume();
        let pending = decoded.get(url);
        if (!pending) {
          status("正在载入本单元读音…");
          pending = fetch(url,{signal:AbortSignal.timeout(8000)}).then(r => {
            if (!r.ok) throw Error("Audio unavailable");
            return r.arrayBuffer();
          }).then(bytes => audioContext.decodeAudioData(bytes));
          decoded.set(url,pending);
          pending.catch(()=>decoded.delete(url));
        }
        const [buffer] = await Promise.all([pending,unlocked]);
        if (sequence !== now) return;
        const node = audioContext.createBufferSource();
        node.buffer = buffer;
        node.connect(audioContext.destination);
        node.start(0,part[0],part[1]-part[0]);
        activeAudio = node;
        onPlay?.();
        node.onended = () => { if (activeAudio === node) activeAudio=null; node.disconnect(); };
        status("");
        return;
      } catch {}
    }
    if (sequence !== now) return;
    const error = () => status("暂时无法播放。可重试，或切换到「看中文拼写」。");
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return error();
    const u = new SpeechSynthesisUtterance(pronounce(word.word));
    u.lang = "en-GB"; u.rate = 0.78; u.onerror = error; u.onstart = onPlay ?? null;
    status("");
    speechSynthesis.speak(u);
  }

  const followSeries="https://www.bilibili.com/video/BV15x1eBYEez/";
  // Bilibili source: Starter is P1, followed by the six textbook units in order.
  const followUnits=[
    ["校园生活","22:30"],["家庭纽带","22:57"],["食物","28:57"],
    ["体育","25:42"],["动物和我们","25:34"],["环游中国","26:38"]
  ];
  function followCard() {
    const follow=books[book].id==="6a" ? followUnits[unit] : null;
    if (!follow) return "";
    return `<section class="tb-follow" aria-label="本单元课文跟读">
      <div><strong>课文跟读 · ${follow[0]} <span>${follow[1]}</span></strong>
        <small>视频来源：B 站 · 柔软时光RRSG</small></div>
      <div class="tb-follow-links">
        <a class="button button-ghost" data-tb-follow-primary href="${followSeries}?p=${unit+2}" target="_blank" rel="noopener noreferrer" aria-label="在 B 站打开 Unit ${unit+1} ${follow[0]}">去 B 站看本单元 ↗</a>
        <a href="${followSeries}?p=1" target="_blank" rel="noopener noreferrer">Starter</a>
        <a href="${followSeries}" target="_blank" rel="noopener noreferrer">全册目录</a>
      </div></section>`;
  }

  function catalog() {
    const list = words(), selection = picked(), {wrong=[],last} = stats();
    root.innerHTML = `<div class="panel tb-catalog">
      <div class="tb-picker"><label>册别<select data-tb-picker="book">${books.map((b,i)=>`<option value="${i}" ${i===book?"selected":""}>${esc(b.label)}</option>`).join("")}</select></label>
      <label>单元<select data-tb-picker="unit">${books[book].units.map((u,i)=>`<option value="${i}" ${i===unit?"selected":""}>Unit ${i+1} · ${esc(u.title)}</option>`).join("")}</select></label></div>
      <div class="tb-unit"><div><span class="section-kicker">UNIT ${String(unit+1).padStart(2,"0")}</span><h2>${esc(current().title)}</h2><p class="muted">${list.length} 个词条 · 按课本词表顺序${last ? " · 上次 "+modes[last.mode]+" "+last.right+"/"+last.total : ""}</p></div></div>
      ${followCard()}
      <div class="tb-actions" aria-label="开始测验">
        <label class="tb-size">题量<select id="tb-count"><option value="10" ${saved.count!=="20"&&saved.count!=="all"?"selected":""}>10 题</option><option value="20" ${saved.count==="20"?"selected":""}>20 题</option><option value="all" ${saved.count==="all"?"selected":""}>全单元</option></select></label>
        ${Object.entries(modes).map(([id,text])=>`<button type="button" data-tb-start="${id}" class="button ${id==="dictation"?"button-primary":"button-ghost"}">${text}</button>`).join("")}
        ${wrong.length ? `<button type="button" class="button button-ghost" data-tb-action="retry-saved">只练错词 · ${wrong.length}</button>`:""}
      </div>
      <p class="muted tb-note">单元测验单独记录成绩和错词，不改原有生词本、积分或复习计划。</p>
      <p class="muted" id="tb-audio-status" role="status"></p>
      <div class="tb-selection" aria-label="自选词听写">
        <div><strong>自选词听写</strong><small id="tb-picked-count" role="status">已选 ${selection.size} 个</small></div>
        <div class="tb-selection-actions"><button type="button" class="button button-ghost" data-tb-action="pick-all" ${selection.size===list.length?"disabled":""}>全选</button>
          <button type="button" class="button button-ghost" data-tb-action="pick-clear" ${selection.size?"":"disabled"}>清空</button>
          <button type="button" class="button button-primary" data-tb-action="picked-start" ${selection.size?"":"disabled"}>听写所选</button></div>
      </div>
      <ol class="tb-words" aria-label="本单元词表">${list.map(w=>`<li><label class="tb-word-leading"><input type="checkbox" data-tb-pick="${w.id}" aria-label="选中 ${esc(w.word)} 参加听写" ${selection.has(w.id)?"checked":""}><div><strong lang="en">${esc(w.word)}</strong><span>${esc(w.gloss)}</span></div></label><div class="tb-word-actions"><button type="button" class="button button-ghost" data-tb-card="${w.id}" aria-label="${esc(w.word)} 拼读卡">拼读卡</button><button type="button" class="button button-ghost" data-tb-hear="${w.id}" aria-label="听 ${esc(w.word)}"><span aria-hidden="true">▷</span><span class="tb-hear-text"> 听</span></button></div></li>`).join("")}</ol>
      <dialog id="tb-card" class="tb-card" aria-labelledby="tb-card-title"></dialog>
      <p class="muted tb-note">参考：${esc(books[book].source)}。中文为练习提示，发音为合成语音，非教材录音。</p>
    </div>`;
  }

  function phonicsWord(value) {
    phonicsRows ||= new Map(window.SHANGHAI_VOCAB.words.filter(w=>w.segments?.length)
      .map(w=>[canon(w.word),w]));
    const alias = canon(value)==="recognise" ? "recognize" : canon(value);
    const hit = phonicsRows.get(alias);
    if (!hit) return null;
    const segments = hit.segments.map(([letters,kind,sound])=>[
      alias==="recognize" && canon(value)==="recognise" ? letters.replace("z","s") : letters, kind, sound
    ]);
    const split = DATA.phonicsSpellings[hit.id] ? guideFor(hit).syllables.map(guideText)
      .map(x=>alias==="recognize" && canon(value)==="recognise"?x.replace("z","s"):x) : [value];
    return {segments,split,ipa:hit.phonetic};
  }
  function phonicsGroups(word) {
    const exact=phonicsWord(word);
    if (exact) return [exact];
    const compounds={everyone:["every","one"],someone:["some","one"],anyone:["any","one"]};
    return (compounds[canon(word)] || pronounce(word).split(/\s+/)).map(part=>{
      const entry=phonicsWord(part);
      // Phrase components are shown in their reference form, not as connected-speech IPA.
      return entry || {split:[part],segments:[],ipa:""};
    });
  }
  function showCard(word, trigger) {
    stopAudio();
    const dlg=root.querySelector("#tb-card");
    if (!dlg || !word) return;
    const groups=phonicsGroups(word.word);
    const isCompound=["everyone","someone","anyone"].includes(canon(word.word));
    const isPhrase=groups.length>1 && !isCompound;
    const label=isPhrase?"词组跟读":isCompound?"复合词拆读":"自然拼读";
    const tile=([letters,kind,sound])=>`<span class="tb-phonics-tile" data-kind="${esc(kind)}">
      <b lang="en">${esc(letters)}</b><span>${sound?`/${esc(sound)}/`:"不发音"}</span></span>`;
    dlg.innerHTML=`<div class="tb-card-top"><span class="section-kicker">${label} · UNIT ${unit+1}</span><button type="button" class="button button-ghost" data-tb-action="close-card" aria-label="关闭拼读卡">关闭</button></div>
      <h2 id="tb-card-title" class="tb-card-word" lang="en">${esc(word.word)}</h2><p class="tb-card-gloss">${esc(word.gloss)}</p>
      <div class="tb-phonics-groups">${groups.map(g=>`<section class="tb-phonics-group">
        <p class="tb-phonics-split"><span lang="en">${g.split.map(esc).join('<span class="tb-split-dot" aria-hidden="true"> · </span>')}</span>${g.ipa?`<small>/${esc(g.ipa)}/</small>`:""}</p>
        ${g.segments.length?`<div class="tb-phonics-tiles" aria-label="字母和对应音素">${g.segments.map(tile).join("")}</div>`:""}
      </section>`).join("")}</div>
      <p class="tb-card-tip">${isPhrase?"先看每个词的发音线索，再听整个词组。":isCompound?"先读两个组成部分，再把它们连起来。":"看字母组合和下面的音素，再听一遍整词。"} 发音为合成语音。</p>
      <button class="button button-primary" type="button" data-tb-card-play="${word.id}">${isPhrase?"听整个词组":"听整词"}</button>
      <p class="muted" data-tb-card-status role="status"></p>`;
    openCard=dlg;
    dlg.addEventListener("close",()=>{
      if (openCard===dlg) { stopAudio(); openCard=null; }
      if (trigger.isConnected && root.closest(".view").classList.contains("active")) trigger.focus({preventScroll:true});
    },{once:true});
    dlg.showModal();
  }

  function start(mode, pool, useLimit, source = "") {
    if (!modes[mode] || !pool.length) return;
    stopAudio();
    const items = shuffle(pool);
    if (useLimit && saved.count !== "all") items.splice(Number(saved.count) || 10);
    session = {mode,items,index:0,answers:[],result:null,source};
    question(true);
  }

  function question(focus) {
    const {mode,items,index,result,source} = session;
    const w = items[index];
    const textEntry = mode !== "meaning";
    const options = result?.options || (textEntry ? [] : shuffle([w.gloss,...shuffle([...new Set(words().filter(x=>canon(x.word)!==canon(w.word) && x.gloss!==w.gloss).map(x=>x.gloss))]).slice(0,3)]));
    session.options = options;
    root.innerHTML = `<section class="panel tb-quiz">
      <div class="tb-quiz-head"><span class="section-kicker">UNIT ${unit+1} · ${source ? source+" · " : ""}${modes[mode]}</span><button type="button" data-tb-action="exit" class="button button-ghost">回词表</button></div>
      <progress value="${index+(result?1:0)}" max="${items.length}" aria-label="测验进度"></progress>
      <p class="muted">第 ${index+1} / ${items.length} 题</p>
      <h2 id="tb-prompt" tabindex="-1">${mode==="dictation"?"听发音，写出英文":mode==="spelling"?esc(w.gloss):`<span lang="en">${esc(w.word)}</span>`}</h2>
      ${mode==="dictation"?`<button type="button" data-tb-action="replay" class="button button-ghost">▶ 播放读音</button><p class="muted" id="tb-audio-status" role="status"></p>`:""}
      <form id="tb-answer">
      ${textEntry ? `<input id="tb-input" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="输入英文" aria-label="输入英文" ${result?`disabled value="${esc(result.given)}"`:""}>`
      : `<div class="tb-options">${options.map((o,i)=>`<button class="button button-ghost" type="button" data-tb-option="${i}" ${result?"disabled":""}>${esc(o)}</button>`).join("")}</div>`}
      <div class="tb-actions">${result ? `<button type="button" class="button button-primary" data-tb-action="next">${index+1===items.length?"查看结果":"下一题"}</button>`
        : `${textEntry?'<button type="submit" class="button button-primary">提交答案</button>':""}<button type="button" class="button button-ghost" data-tb-action="skip">跳过</button>`}</div>
      </form>
      ${result?`<div class="tb-feedback ${result.correct?"correct":"retry"}" role="status"><strong>${result.correct?"答对了！":result.given?"这题再练一下":"已跳过"}</strong><p>答案：<b lang="en">${esc(w.word)}</b> · ${esc(w.gloss)}</p></div>`:""}
    </section>`;
    if (focus) root.querySelector(result ? '[data-tb-action=next]' : mode==="dictation" ? '[data-tb-action=replay]' : textEntry ? '#tb-input' : "#tb-prompt")?.focus({preventScroll:true});
  }

  function answer(given) {
    if (!session || session.result) return;
    stopAudio();
    const {items,index,mode,options} = session, w = items[index];
    const alternatives = [w.word,...(w.alt || []),...(w.word.includes("(")?[pronounce(w.word)]:[])];
    const correct = Boolean(given) && (mode==="meaning" ? given===w.gloss : alternatives.some(x=>canon(x)===canon(given)));
    session.result = {id:w.id,given,correct,options};
    session.answers.push(session.result);
    question(true);
  }

  function finish() {
    const {mode,items,answers} = session;
    const misses = answers.filter(x=>!x.correct), right = items.length-misses.length;
    const wrong = new Set(stats().wrong);
    for (const a of answers) a.correct ? wrong.delete(a.id) : wrong.add(a.id);
    saved.units ||= {};
    saved.units[keyFor()] = {wrong:[...wrong],last:{mode,right,total:items.length}};
    store();
    session.complete = true;
    root.innerHTML = `<section class="panel tb-quiz">
      <span class="section-kicker">UNIT ${unit+1} · ${modes[mode]}</span><h2 id="tb-score" tabindex="-1">答对 ${right} / ${items.length} 题</h2>
      <p class="muted">${misses.length?"错词已记入本单元，可以马上再练。":"本轮全对。下次试试换一种题型。"} </p>
      <div class="tb-actions">${misses.length?'<button type="button" class="button button-primary" data-tb-action="retry">只重练本轮错词</button>':""}<button type="button" class="button button-ghost" data-tb-action="exit">回单元词表</button></div>
      ${misses.length?`<ul class="tb-words tb-misses">${misses.map(x=>{const w=words()[x.id];return `<li><div><strong lang="en">${esc(w.word)}</strong><span>${esc(w.gloss)} · 你的答案：${esc(x.given || "未作答")}</span></div></li>`;}).join("")}</ul>`:""}
    </section>`;
    root.querySelector("#tb-score").focus({preventScroll:true});
  }

  root.addEventListener("change",e=>{
    const input=e.target;
    if (input.dataset.tbPick!==undefined) {
      const ids=picked(), id=Number(input.dataset.tbPick);
      input.checked ? ids.add(id) : ids.delete(id);
      savePicked(ids);
      return;
    }
    if (input.id==="tb-count") { saved.count=input.value; store(); return; }
    if (!input.dataset.tbPicker) return;
    stopAudio();
    if(input.dataset.tbPicker==="book") { book=Number(input.value); unit=0; }
    else unit=Number(input.value);
    saved.book=book; saved.unit=unit; store(); catalog();
    root.querySelector(`[data-tb-picker="${input.dataset.tbPicker}"]`).focus();
  });
  root.addEventListener("click",e=>{
    if (e.target===openCard) {
      const rect=openCard.getBoundingClientRect();
      if (e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom) openCard.close();
      return;
    }
    const b=e.target.closest("button");
    if (!b) return;
    const d=b.dataset;
    if (d.tbCard!==undefined) showCard(words()[Number(d.tbCard)],b);
    if (d.tbAction==="close-card") openCard?.close();
    if (d.tbCardPlay!==undefined) {
      const dialogue=openCard;
      play(words()[Number(d.tbCardPlay)],dialogue.querySelector("[data-tb-card-status]"),()=>{
        const pulse=dialogue.querySelector(".tb-card-word");
        if (pulse) { pulse.classList.remove("tb-speaking"); void pulse.offsetWidth; pulse.classList.add("tb-speaking"); }
      });
    }
    if (d.tbAction==="pick-all") savePicked(new Set(words().map(w=>w.id)));
    if (d.tbAction==="pick-clear") savePicked(new Set());
    if (d.tbAction==="picked-start") {
      const ids=picked();
      start("dictation",words().filter(w=>ids.has(w.id)),false,"自选");
      root.scrollIntoView({block:"start"});
    }
    if (d.tbHear!==undefined) play(words()[Number(d.tbHear)]);
    if (d.tbStart) start(d.tbStart,words(),true);
    if (d.tbOption!==undefined && session && !session.result) answer(session.options[Number(d.tbOption)]);
    if (d.tbAction==="exit") { stopAudio(); session=null; catalog(); root.querySelector("[data-tb-picker=unit]").focus(); }
    if (d.tbAction==="replay" && session) play(session.items[session.index]);
    if (d.tbAction==="skip") answer("");
    if (d.tbAction==="next" && session?.result) {
      stopAudio();
      if (session.index+1===session.items.length) finish();
      else { session.index++; session.result=null; question(true); }
    }
    if (d.tbAction==="retry" && session?.complete) start(session.mode,session.items.filter(w=>session.answers.some(a=>a.id===w.id&&!a.correct)),false);
    if (d.tbAction==="retry-saved") start(stats().last?.mode || "dictation",words().filter(w=>stats().wrong.includes(w.id)),false);
  });
  root.addEventListener("submit",e=>{
    if (e.target.id!=="tb-answer") return;
    e.preventDefault();
    if (!session || session.result) return;
    const input=root.querySelector("#tb-input");
    if (input?.value.trim()) answer(input.value.trim());
  });

  window.SHANGHAI_TEXTBOOK = {stopAudio,leave() { if (openCard?.open) openCard.close(); stopAudio(); },show() { if (!initialized) { catalog(); initialized=true; } }};
})();
