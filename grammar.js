(() => {
  "use strict";
  const root = document.getElementById("grammar-content");
  const topics = window.GRAMMAR_TOPICS || [];
  const levels = {basic:"六年级基础", advanced:"中考进阶"};
  const typeName = {choice:"单项选择", fill:"用正确形式填空", rewrite:"按要求改写句子"};
  const key = "shanghai-vocab:grammar:v1";
  const saved = (() => {
    try {
      const o = JSON.parse(localStorage.getItem(key));
      if (o && typeof o === "object" && !Array.isArray(o)) return o;
    } catch {}
    return {};
  })();
  const byId = new Map(topics.map(t => [t.id,t]));
  const items = topics.flatMap(t => t.questions.map((q,i) => ({...q,topic:t.id,ref:`${t.id}:${q.id ?? i}`})));
  const itemByRef = new Map(items.map(q=>[q.ref,q]));
  const wrong = new Set(Array.isArray(saved.wrong) ? saved.wrong.filter(ref=>itemByRef.has(ref)) : []);
  const results = saved.results && typeof saved.results === "object" ? saved.results : {};
  let level = Object.hasOwn(levels,saved.level) && topics.some(t=>t.level===saved.level) ? saved.level : "basic";
  let topic = byId.get(saved.topic)?.level===level ? saved.topic : null;
  const directTopic = byId.get(new URLSearchParams(location.search).get("topic"));
  if (directTopic && location.hash === "#grammar") {
    level = directTopic.level; topic = directTopic.id;
  }
  let session;
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const tidy = value => value.normalize("NFKC").replace(/[‘’]/g,"'").trim()
    .replace(/[.!?。！？]+$/u,"").trim().replace(/\s+/g," ").replace(/\s+([,;:])/g,"$1").toLowerCase();
  function persist() {
    try { localStorage.setItem(key, JSON.stringify({level, topic, wrong:[...wrong], results})); } catch {}
  }
  const focus = selector => root.querySelector(selector)?.focus();
  function shuffle(list) {
    const a = [...list];
    for (let i=a.length-1;i>0;i--) {
      const j = Math.floor(Math.random()*(i+1));
      [a[i],a[j]] = [a[j],a[i]];
    }
    return a;
  }
  function library(moveFocus = false) {
    session = null;
    window.GRAMMAR_INTERACTIVE?.stop();
    if (!topics.length) {
      root.innerHTML = '<div class="panel gr-panel"><p>语法内容暂未载入，请刷新页面重试。</p></div>';
      return;
    }
    const list = topics.filter(t=>t.level===level);
    const current = list.find(t=>t.id===topic) || list[0];
    if (!current) return;
    topic = current.id;
    const done = list.filter(t=>results[t.id]?.best===t.questions.length).length;
    root.innerHTML = `<div class="gr-landing">
      <div>
        <div class="gr-levels" role="group" aria-label="选择学习阶段">
          ${Object.entries(levels).map(([id,name])=>`<button type="button" class="gr-level" data-gr-level="${id}" aria-pressed="${level===id}" ${topics.some(t=>t.level===id)?"":"disabled"}>${name}</button>`).join("")}
        </div>
        <p class="gr-meta">${list.length} 个考点 · ${done} 个考点练习全对</p>
      </div>
      <div class="gr-actions">
        <button type="button" class="button button-ghost" data-gr-action="mixed">本级混合练 · ${Math.min(10,items.filter(q=>byId.get(q.topic).level===level).length)} 题</button>
        <button type="button" class="button button-ghost" data-gr-action="wrong" ${wrong.size ? "" : "disabled"}>错题重练 · ${wrong.size}</button>
      </div>
    </div>
    <div class="gr-library">
      <nav aria-label="语法考点目录" class="panel gr-index">
        <p class="gr-kicker">考点目录</p>
        <label class="gr-jump">选择语法考点<select id="gr-topic-select">${list.map(t=>`<option value="${esc(t.id)}" ${t.id===topic?"selected":""}>${esc(t.title)}</option>`).join("")}</select></label>
        <div class="gr-topic-list">
          ${list.map(t=>`<button type="button" data-gr-topic="${esc(t.id)}" ${t.id===topic?'aria-current="true"':""}><span>${esc(t.title)}</span>${results[t.id]?.best===t.questions.length?'<span aria-label="练习全对">✓</span>':''}</button>`).join("")}
        </div>
      </nav>
      <article class="panel gr-panel" aria-labelledby="gr-rule-title">
        <div class="gr-card-head"><div><p class="gr-kicker">${levels[level]} · 语法学习卡</p><h2 id="gr-rule-title" tabindex="-1">${esc(current.title)}</h2></div>
        <button type="button" class="button button-primary" data-gr-action="start">练这个考点 · ${current.questions.length} 题</button></div>
        ${topic==="who-what" && window.GRAMMAR_INTERACTIVE ? `<section id="grammar-interaction" class="gi-card" aria-labelledby="gi-title">
          <header><h3 id="gi-title">点词看变化 · 点词块拼问句</h3><p>先看问主语和问宾语的区别，再换一句自己试。不计分。</p></header>
          <div><h4>1. 点句子里想问的部分</h4><div data-gi-demo></div></div>
          <div class="gi-practice"><h4>2. 点词块，拼出完整问句</h4><div data-gi-lab></div><p class="gi-note" role="status" aria-live="polite" data-gi-note></p></div>
          <p class="gi-audio-note" role="status" data-gi-audio-note></p>
        </section>`:""}
        <h3>先看规则</h3><ul class="gr-rules">${current.rules.map(s=>`<li>${esc(s)}</li>`).join("")}</ul>
        <h3>再看例句</h3><div class="gr-examples">${current.examples.map(e=>`<div><p lang="en">${esc(e.en)}</p><p>${esc(e.zh)}</p></div>`).join("")}</div>
        ${current.tip?`<p class="gr-tip"><strong>易错提醒：</strong>${esc(current.tip)}</p>`:""}
        ${results[topic]?`<p class="gr-meta">本考点最近一次 ${results[topic].last}/${current.questions.length} · 最佳 ${results[topic].best}/${current.questions.length}</p>`:""}
      </article>
    </div>`;
    window.GRAMMAR_INTERACTIVE?.mount(root.querySelector("#grammar-interaction"));
    if (moveFocus) focus("#gr-rule-title");
  }
  function start(mode) {
    const selected = mode==="wrong" ? [...wrong].map(ref=>itemByRef.get(ref)) :
      mode==="mixed" ? shuffle(items.filter(q=>byId.get(q.topic).level===level)).slice(0,10) :
      items.filter(q=>q.topic===topic);
    if (!selected.length) return;
    window.GRAMMAR_INTERACTIVE?.stop();
    session = {mode, list:mode==="mixed"?selected:shuffle(selected), index:0, done:[], result:null};
    question();
  }
  function question() {
    const q = session.list[session.index];
    const total = session.list.length;
    const result = session.result;
    const choices = q.type==="choice" ? (session.options ||= shuffle(q.options)) : [];
    const shown = s => esc(s).replace(/\n/g,"<br>");
    root.innerHTML = `<article class="panel gr-panel gr-exercise" aria-labelledby="gr-question-title">
      <header class="gr-card-head">
        <div><p class="gr-kicker">${esc(byId.get(q.topic).title)} · ${esc(typeName[q.type])}</p>
          <h2 id="gr-question-title" tabindex="-1">第 ${session.index+1} / ${total} 题</h2></div>
        <button type="button" class="button button-ghost" data-gr-action="back">返回考点</button>
      </header>
      <progress value="${session.index+(result?1:0)}" max="${total}" aria-label="练习进度"></progress>
      <p class="gr-prompt" id="gr-prompt" lang="en">${shown(q.prompt)}</p>
      ${q.hint?`<p class="gr-meta">${shown(q.hint)}</p>`:""}
      ${choices.length?`<div class="gr-choices" role="group" aria-label="答案选项">${choices.map((a,i)=>{
        const answered = result?.value===a;
        const style = result && q.answers.includes(a) ? " correct" : answered ? " incorrect" : "";
        return `<button type="button" class="gr-choice${style}" data-gr-choice="${i}" ${result?"disabled":""}><b aria-hidden="true">${String.fromCharCode(65+i)}</b> <span lang="en">${esc(a)}</span></button>`;
      }).join("")}</div>` : `<form class="gr-form">
        <label for="gr-answer">写出答案</label>
        <input id="gr-answer" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="gr-prompt" lang="en" required value="${result?esc(result.value):""}" ${result?"readonly":""}>
        ${result?"":'<button type="submit" class="button button-primary">检查答案</button>'}
      </form>`}
      ${result ? `<section class="gr-feedback ${result.right?"correct":"incorrect"}" id="gr-feedback" tabindex="-1" aria-live="polite">
        <h3>${result.right?"答对了":"这题加入了错题本"}</h3>
        <p>参考答案：<strong lang="en">${esc(q.answers[0])}</strong></p><p>${esc(q.explanation)}</p></section>
        <div class="gr-actions"><button type="button" class="button button-primary" data-gr-action="next">${session.index+1===total?"看练习结果":"下一题"}</button></div>`:""}
    </article>`;
    focus(result ? "#gr-feedback" : "#gr-question-title");
  }
  function grade(value) {
    if (!session || session.result || !value.trim()) return;
    const q = session.list[session.index];
    const right = q.answers.some(a=>tidy(a)===tidy(value));
    if (right) wrong.delete(q.ref);
    else wrong.add(q.ref);
    session.result = {right,value};
    session.done.push({q,right,value});
    persist();
    question();
  }
  function finish() {
    const right = session.done.filter(r=>r.right).length;
    const total = session.list.length;
    const missed = session.done.filter(r=>!r.right);
    if (session.mode==="start") {
      results[topic] = {last:right, best:Math.max(right,results[topic]?.best||0)};
      persist();
    }
    root.innerHTML = `<article class="panel gr-panel gr-exercise">
      <p class="gr-kicker">练习完成</p><h2 id="gr-summary" tabindex="-1">答对 ${right} / ${total} 题</h2>
      <p class="gr-meta">${missed.length ? "错题已保存，可马上回练，也可以下次继续。" : "这一轮全对，可以换个考点接着学。"}</p>
      ${missed.length?`<details class="gr-missed"><summary>回看本轮错题 · ${missed.length}</summary><ol>${missed.map(r=>`<li><p lang="en">${esc(r.q.prompt)}</p><p>你的答案：<span lang="en">${esc(r.value)}</span> · 参考答案：<strong lang="en">${esc(r.q.answers[0])}</strong></p><p>${esc(r.q.explanation)}</p></li>`).join("")}</ol></details>`:""}
      <div class="gr-actions">${missed.length?'<button type="button" class="button button-primary" data-gr-action="retry">只练本轮错题</button>':""}
      <button type="button" class="button button-ghost" data-gr-action="back">返回考点</button></div>
    </article>`;
    focus("#gr-summary");
  }
  root.addEventListener("click", event=>{
    const b=event.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.grLevel && b.dataset.grLevel!==level) {
      level=b.dataset.grLevel; topic=null; library(); persist(); focus(`[data-gr-level="${level}"]`);
    }
    if (b.dataset.grTopic && byId.has(b.dataset.grTopic)) { topic=b.dataset.grTopic; library(true); persist(); }
    if (b.dataset.grChoice!==undefined && session?.options) grade(session.options[Number(b.dataset.grChoice)]);
    switch (b.dataset.grAction) {
      case "start": case "wrong": case "mixed": start(b.dataset.grAction); break;
      case "back": library(true); break;
      case "retry": {
        const list = session.done.filter(r=>!r.right).map(r=>r.q);
        if (list.length) {
          session = {mode:"wrong",list:shuffle(list),index:0,done:[],result:null};
          question();
        }
        break;
      }
      case "next":
        if (!session?.result) break;
        if (session.index+1===session.list.length) finish();
        else { session.index++; session.result=null; session.options=null; question(); }
        break;
    }
  });
  root.addEventListener("submit",event=>{
    if (!event.target.matches(".gr-form")) return;
    event.preventDefault();
    const input=event.target.querySelector("input");
    if (!input.value.trim()) {
      input.setCustomValidity("请先填写答案。");
      input.reportValidity();
      return;
    }
    grade(input.value);
  });
  root.addEventListener("input",event=>{ if (event.target.id==="gr-answer") event.target.setCustomValidity(""); });
  root.addEventListener("change",event=>{
    if (event.target.id!=="gr-topic-select" || !byId.has(event.target.value)) return;
    topic=event.target.value; library(true); persist();
  });
  window.SHANGHAI_GRAMMAR_UI = {show:()=>library(),leave:()=>{session=null;window.GRAMMAR_INTERACTIVE?.stop();}};
})();
