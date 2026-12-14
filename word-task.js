(() => {
  "use strict";
  const home = document.getElementById("task-home");
  const root = document.getElementById("assignment-content");
  const mini = document.getElementById("daily-content");
  const key = "shanghai-vocab:teacher-task:v1";
  const shanghaiDay = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
  const date = () => shanghaiDay.format(new Date());
  const normalize = s => String(s??"").normalize("NFKC").toLowerCase().replace(/[’‘]/g,"'").replace(/[–—‑]/g,"-").trim().replace(/\s+/g," ").replace(/[.!?。！？]+$/g,"");
  const esc = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const sort = new Intl.Collator("en",{sensitivity:"base",ignorePunctuation:true});
  const toSorted = rows => [...rows].sort((a,b)=>sort.compare(a.word,b.word));
  const fromBook = (b,u,row,i) => ({word:row[0],meaning:row[1]||"",alt:row[2],clip:b.units[u].audio?.[i],asset:b.id+"-"+(u+1)});
  const textbook = window.TEXTBOOK_WORDS.flatMap(b=>b.units.flatMap((u,j)=>u.rows.map((r,i)=>fromBook(b,j,r,i))));
  const exam = window.SHANGHAI_VOCAB.words.filter(w=>w.word).map(w=>({word:w.word,meaning:w.meaning||"",id:w.id,pos:w.pos,example:w.example}));
  const textbookMap=new Map(textbook.map(w=>[normalize(w.word),w]));
  function unique(list){return toSorted(new Map(list.map(w=>[normalize(w.word),w])).values());}
  const catalogues={book:unique(textbook),exam:unique(exam)};
  const available = new Map([...exam,...textbook].map(w=>[normalize(w.word),w]));
  let data;
  try {data=JSON.parse(localStorage.getItem(key));}catch{}
  if(!data||typeof data!=="object"||Array.isArray(data))data={};
  data.selected=Array.isArray(data.selected)?data.selected.filter(x=>x&&typeof x.word==="string"):[];
  data.mini ||= {};
  function today(){
    const now=date(); if(data.day!==now) {data.day=now;data.sailed={};}
    data.sailed ||= {};
    return data.sailed;
  }
  const save = () => {try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
  const selected = () => toSorted(data.selected.map(w=>{const found=available.get(normalize(w.word));return found ? {...found,meaning:w.customMeaning?w.meaning:found.meaning} : w;}));
  const btn = (a,label,primary=false,off=false) => '<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-task="'+a+'" '+(off?"disabled":"")+'>'+label+'</button>';
  const sound = (k,label="听发音")=>'<button type="button" class="button button-ghost task-audio" data-task-audio="'+esc(k)+'">♪ '+label+'</button>';
  let catalog=data.catalog==="exam"?"exam":"book", page=0, filter="", letter="", rangeStart="", notice="", showReview=false;
  const pageSize=30;
  let context,node,pending=new Map(),sequence=0;
  function cancel(){
    sequence++;
    if(node){try{node.stop();}catch{}node=null;}
    if(window.speechSynthesis) speechSynthesis.cancel();
  }
  async function play(w,status=()=>{}){
    if(!w?.word)return;
    cancel();
    const token=sequence, say=s=>{if(token===sequence)status(s);};
    const Engine=window.AudioContext||window.webkitAudioContext;
    if(w.clip&&Engine){
      try{
        context ||= new Engine();
        const resumed=context.resume();
        let fetchAudio=pending.get(w.asset);
        if(!fetchAudio){
          say("正在载入发音…");
          fetchAudio=fetch("assets/textbook/"+w.asset+".mp3?v=1",{signal:AbortSignal.timeout(6500)})
            .then(r=>{if(!r.ok)throw Error("audio");return r.arrayBuffer();}).then(b=>context.decodeAudioData(b));
          pending.set(w.asset,fetchAudio);fetchAudio.catch(()=>pending.delete(w.asset));
        }
        const [buffer]=await Promise.all([fetchAudio,resumed]);
        if(token!==sequence)return;
        const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
        source.start(0,w.clip[0],w.clip[1]-w.clip[0]);node=source;
        source.onended=()=>{source.disconnect();if(node===source){node=null;say("");}};
        say("");return;
      }catch{}
    }
    if(token!==sequence)return;
    if(w.id&&typeof playWholeWord==="function"){
      stopPlayback();
      if(await playWholeWord(WORD_BY_ID.get(w.id)||w,phonicsToken)==="played"){say("");return;}
    }
    if(token!==sequence)return;
    if(!window.speechSynthesis||typeof SpeechSynthesisUtterance!=="function"){say("暂时不能播放。词单还有看中文练习。");return;}
    const text=w.word.replace(/\s*\([^)]*\)/g,"").replace(/\.{3}|…/g,"").trim();
    const speech=new SpeechSynthesisUtterance(text);
    speech.lang="en-US";speech.rate=.82;
    speech.onstart=()=>say("");speech.onerror=()=>say("暂时无法播放，请重试。");
    speechSynthesis.speak(speech);
  }
  const miniWords=["sports ground","warm up","score"].map(k=>textbookMap.get(k)).filter(Boolean);
  const miniQuestions=[
    {prompt:"Lucy scored the first goal. 想问「谁进了第一个球」？",choices:["Who scored the first goal?","Who did Lucy score?","Who score the first goal?"],answer:0,tip:"问的是做动作的人。Who 替换 Lucy，scored 仍然用过去式。"},
    {prompt:"Ben won the swimming race. 想问「谁赢了游泳比赛」？",choices:["Who did Ben win?","Who won the swimming race?","Who win the swimming race?"],answer:1,tip:"Who 直接替换主语 Ben，不用加 did。"},
    {prompt:"Nina played volleyball before dinner. 想问「Nina 打了什么球」？",choices:["What played before dinner?","What did Nina played before dinner?","What did Nina play before dinner?"],answer:2,tip:"问宾语要保留 Nina；did 已表达过去，后面动词还原成 play。"},
    {prompt:"Sam played tennis on Friday. 想问「Sam 打了什么球」？",choices:["What did Sam play on Friday?","What did Sam played on Friday?","What played on Friday?"],answer:0,tip:"问宾语需用 What did Sam play，不能同时用 did 和 played。"}
  ];
  const miniTotal=miniWords.length+3;
  function miniState(){
    if(data.mini.day!==date())data.mini={day:date(),i:0,seen:{}};
    return data.mini;
  }
  function renderHome(){
    const d=miniState(), count=data.selected.length;
    home.innerHTML='<div class="task-home-card task-home-daily"><div><span class="section-kicker">今天学什么</span><h2>六上 Unit 4 · 约 5 分钟</h2><p>先听 3 个词，学一句问句，再试 2 小题。</p></div><button type="button" class="button button-primary" data-nav="daily">'+(d.i>=miniTotal?"再练 Unit 4":d.i?"继续上次的位置":"开始这 5 分钟")+'</button></div>'
      +'<div class="task-home-card"><div><span class="section-kicker">老师布置的单词</span><h2>'+(count?"我的作业词单 · "+count+" 个":"先选今天要背的词")+'</h2><p>按字母找词，带着选好的这组词去夜航。</p></div><button type="button" class="button button-ghost" data-nav="assignment">'+(count?"打开我的词单":"去选单词")+'</button></div>';
  }
  function renderMini(){
    const d=miniState(), i=d.i;
    if(i>=miniTotal){
      mini.innerHTML='<div class="panel task-panel"><h2>这 5 分钟，练完了</h2><p>你练了 3 个体育词，也用新例句试过了 <b>who / what</b> 问句。</p><div class="task-actions">'+btn("mini-reset","再练一遍")+'<button class="button button-ghost" data-nav="grammar">打开完整语法专题</button><button class="button button-ghost" data-nav="dashboard">回首页</button></div></div>';
      return;
    }
    const w=miniWords[i];
    const lesson=i===miniWords.length;
    const q=i===miniWords.length+1?miniQuestions[d.swap1?1:0]:miniQuestions[d.swap2?3:2];
    const tiles=["did","Who","the race","won"];
    const made=Array.isArray(d.picked)?d.picked:[];
    const make=tiles.map((part,j)=>btn("mini-tile-"+j,esc(part),false,made.includes(j)||d.built)).join("");
    const practice='<p>现在试着把 <b lang="en">Mia won the race.</b> 改成问「谁赢了比赛？」</p>'
      +'<div class="task-assembled" lang="en">'+(made.length?esc(made.map(j=>tiles[j]).join(" "))+"?":"点下方词块拼问句")+'</div>'
      +'<div class="task-choices">'+make+'</div>'
      +'<div class="task-actions">'+btn("mini-build-check","检查问句",false,!made.length||d.built)+btn("mini-build-reset","重拼",false,!made.length||d.built)+'</div>'
      +(d.buildHint?'<p class="task-feedback" role="status">'+d.buildHint+'</p>':'');
    const content=w?'<h2 lang="en">'+esc(w.word)+'</h2><p>'+esc(w.meaning)+'</p>'+sound(normalize(w.word),'听这个词')
      :lesson?'<h2>原句变问句</h2><p lang="en">Lucy scored the first goal.</p><p lang="en"><b>Who</b> scored the first goal?</p><p>把做动作的人 <b>Lucy</b> 换成 <b>Who</b>，过去式 <b>scored</b> 不变。</p>'+sound("mini-sentence","听示范问句")+practice
      :'<h2>'+esc(q.prompt)+'</h2><div class="task-choices">'+q.choices.map((c,j)=>btn("mini-choice-"+j,esc(c),false,Boolean(d.right))).join("")+'</div>'
      +(d.feedback?'<p class="task-feedback" role="status">'+esc(d.feedback)+'</p>':'')+(d.switch?btn("mini-switch","换一句试试"):"");
    mini.innerHTML='<div class="panel task-panel"><span class="section-kicker">第 '+(i+1)+' / '+miniTotal+' 步</span><progress max="'+miniTotal+'" value="'+i+'" aria-label="学习进度"></progress>'+content
      +'<p class="task-audio-status muted" role="status"></p><div class="task-actions">'+(w||(lesson&&d.built)||d.right?btn("mini-next",i===miniTotal-1?"看今天练了什么":"下一步",true):"")+'<button class="button button-ghost" data-nav="dashboard">先休息，稍后继续</button></div></div>';
  }
  function openMini(){renderMini();}
  function record(w){return {word:w.word,meaning:w.meaning||"",customMeaning:Boolean(w.customMeaning)};}
  function addMany(rows,replace=false){
    const base=replace?[]:data.selected;
    data.selected=[...new Map([...base,...rows.map(record)].map(w=>[normalize(w.word),w])).values()];
    save();
  }
  function shown(){
    const n=normalize(filter);
    return catalogues[catalog].filter(w=>(!letter||normalize(w.word).startsWith(letter))&&(!n||normalize(w.word).includes(n)||String(w.meaning).includes(n)));
  }
  function renderRows(){
    const rows=shown(), marked=new Set(data.selected.map(w=>normalize(w.word)));
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/pageSize)-1));
    document.getElementById("task-letter").innerHTML=["",..."abcdefghijklmnopqrstuvwxyz"].map(l=>'<button type="button" data-task-letter="'+l+'" aria-pressed="'+(letter===l)+'">'+(l?l.toUpperCase():"全部")+'</button>').join("");
    document.getElementById("task-result").innerHTML=rows.length?'<p class="muted">第 '+(page*pageSize+1)+'–'+Math.min(rows.length,(page+1)*pageSize)+' 个，共 '+rows.length+' 个词</p><ul class="task-rows">'+rows.slice(page*pageSize,(page+1)*pageSize).map((w,j)=>{
      const k=normalize(w.word), idx=page*pageSize+j;
      return '<li><label><input type="checkbox" data-task-pick="'+esc(k)+'" '+(marked.has(k)?"checked":"")+'><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></label>'
        +'<button type="button" class="task-start" data-task-from="'+esc(k)+'" aria-label="从 '+esc(w.word)+' 开始选一段" title="第 '+(idx+1)+' 个">从这选</button></li>';
    }).join("")+'</ul><div class="task-actions">'+btn("prev","上一页",false,page===0)+btn("next","下一页",false,(page+1)*pageSize>=rows.length)+'</div>':'<p class="task-empty">这次没找到。可以换个搜法，或在「粘贴老师的词单」里加进去。</p>';
  }
  function selectionBox(){
    const rows=selected(), sailed=today(), remaining=rows.filter(w=>!sailed[normalize(w.word)]).length;
    return '<h2>我的作业词单 <span class="task-count">'+rows.length+' 个词</span></h2><p class="muted">'+(rows.length?"今天夜航已完成 "+(rows.length-remaining)+" / "+rows.length+" 个。不改旧积分。":"从下面点选，或粘贴老师给的词。")+'</p>'
      +(rows.length?'<details class="task-picked" '+(showReview?"open":"")+'><summary>查看已选词</summary><ul class="task-rows">'+rows.map(w=>'<li><div><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></div>'+sound(normalize(w.word),'听')+'<button class="task-start" type="button" data-task-remove="'+esc(normalize(w.word))+'" aria-label="移除 '+esc(w.word)+'">移除</button></li>').join("")+'</ul></details>':"")
      +'<div class="task-actions">'+btn("sail",remaining?"带这组词出航":"再练这组词",true,!rows.length)+btn("dictation","听写这组词",false,!rows.length)+btn("spell","看中文拼写",false,!rows.some(w=>w.meaning))
      +(data.quiz?.ids?.length&&!data.quiz.done?btn("resume","继续上次练习"):"")+'</div>';
  }
  function catalogUI(){
    root.innerHTML='<div class="task-layout"><section class="panel task-panel"><div id="task-selected">'+selectionBox()+'</div>'
      +'<p class="task-message" role="status">'+esc(notice)+'</p><p class="task-audio-status muted" role="status"></p></section>'
      +'<section class="panel task-panel task-library"><h2>选今天要背的单词</h2><div class="task-pick-line"><label>词库<select id="task-catalog"><option value="book" '+(catalog==="book"?"selected":"")+'>六年级课本词汇 A–Z</option><option value="exam" '+(catalog==="exam"?"selected":"")+'>中考词库 A–Z</option></select></label>'
      +'<label>找单词<input type="search" id="task-filter" value="'+esc(filter)+'" placeholder="搜英文或中文"></label></div>'
      +'<div id="task-letter" class="task-letter" role="group" aria-label="按字母筛选"></div><details class="task-insert" '+(rangeStart?"open":"")+' id="task-range"><summary>老师按顺序布置？一次选一段</summary>'
      +'<form id="task-range-form" class="task-pick-line"><label>从哪个词开始<input id="task-range-word" required value="'+esc(rangeStart)+'" placeholder="输入起点词"></label><label>今天背几个<input type="number" id="task-range-size" value="'+(Number(data.size)||10)+'" min="1" max="100" required></label><button class="button button-ghost" type="submit">加入这段</button><button class="button button-ghost" type="submit" data-replace="1">用这段换词单</button></form></details>'
      +'<details class="task-insert"><summary>粘贴老师的词单</summary><form id="task-import"><label>每行一个单词或短语，也可写成「单词 | 中文」<textarea id="task-paste" rows="4" maxlength="12000" placeholder="warm up | 热身&#10;sports ground | 运动场"></textarea></label><p class="muted">只用于这个浏览器。词库找不到的词也能加入。</p><button type="submit" class="button button-ghost">加入我的词单</button></form></details>'
      +'<div id="task-selection-status" class="muted" aria-live="polite"></div><div id="task-result"></div></section></div>';
    renderRows();
  }
  function refreshSelected(){
    const old=root.querySelector(".task-picked"); showReview=Boolean(old?.open);
    root.querySelector("#task-selected").innerHTML=selectionBox();
    const msg=root.querySelector(".task-message");if(msg)msg.textContent=notice;
    const s=root.querySelector("#task-selection-status");if(s)s.textContent="词单现有 "+selected().length+" 个词";
    renderRows();renderHome();
  }
  function readWords(){
    const q=data.quiz||{};
    return q.rows||[];
  }
  function quizUI(){
    const q=data.quiz, rows=readWords(), w=rows[q.i];
    if(!w||q.done){
      q.done=true;save();
      root.innerHTML='<section class="panel task-panel"><h2>这一组练完了</h2><p>答对 '+q.right+' / '+rows.length+' 个。'+(q.wrong.length?"再试一次没拼对的词。":"这一轮全对。")+'</p><div class="task-actions">'+(q.wrong.length?btn("retry","只练刚才拼错的词",true):"")+btn("choose","返回我的词单")+'</div></section>';
      return;
    }
    root.innerHTML='<section class="panel task-panel"><span class="section-kicker">第 '+(q.i+1)+' / '+rows.length+' 题</span><h2>'+(q.mode==="spell"?esc(w.meaning):"听一听，再写出来")+'</h2>'
      +(q.mode==="dictation"?sound("quiz","听这个词"):"")+'<p class="task-audio-status muted" role="status"></p>'
      +(q.feedback?'<p class="task-feedback" role="status">'+(q.feedback==="ok"?"拼对了！":"这次还没拼对。正确拼法：<b lang=\"en\">"+esc(w.word)+"</b>")+'</p>'+btn("qnext","下一题",true)
      :'<form id="task-answer"><label>写出英文<input id="task-written" required lang="en" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit" class="button button-primary">检查</button></form>')
      +'<div class="task-actions">'+btn("choose","先休息，稍后继续")+'</div></section>';
    if(q.feedback)root.querySelector('[data-task=qnext]')?.focus({preventScroll:true});
  }
  function startQuiz(mode, rows=selected()){
    if(mode==="spell")rows=rows.filter(w=>w.meaning);
    if(!rows.length)return;
    data.quiz={mode,rows,ids:rows.map(w=>normalize(w.word)),i:0,right:0,wrong:[],feedback:"",done:false};save();quizUI();
  }
  const plain = s=>normalize(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z]/g,"");
  function sail(all=false){
    const list=selected(), sailed=today();
    if(all){for(const w of list)delete sailed[normalize(w.word)];save();}
    const rows=list.filter(w=>!sailed[normalize(w.word)]&&plain(w.word)).slice(0,5);
    if(!rows.length)return;
    cancel();
    window.SHANGHAI_HARBOR?.openAssigned(rows.map(w=>({...w,letters:plain(w.word)})),{
      audio:(w,status)=>play(w,status),
      stop:cancel,
      solved:(w,independent)=>{const k=normalize(w.word);sailed[k]=independent?"own":"assisted";save();},
      remaining:()=>selected().filter(w=>!today()[normalize(w.word)]).length,
      next:()=>sail(),
      closed:()=>{catalogUI();renderHome();}
    });
  }
  function feedback(widget,message){notice=message;const m=widget.querySelector(".task-message");if(m)m.textContent=message;}
  function open(){notice="";catalogUI();}
  function clickMini(e){
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.taskAudio){play(b.dataset.taskAudio==="mini-sentence"?{word:"Who scored the first goal?"}:available.get(b.dataset.taskAudio),(m)=>{const x=mini.querySelector(".task-audio-status");if(x)x.textContent=m;});return;}
    const command=b.dataset.task,d=miniState();
    if(command==="mini-reset"){data.mini={day:date(),i:0,seen:{}};}
    else if(command==="mini-next"){cancel();d.i++;d.feedback="";d.right=false;d.switch=false;}
    else if(command?.startsWith("mini-tile-")){d.picked ||= [];const j=Number(command.slice(10));if(!d.picked.includes(j)) d.picked.push(j);d.buildHint="";}
    else if(command==="mini-build-reset"){d.picked=[];d.buildHint="";}
    else if(command==="mini-build-check"){
      d.built=d.picked?.join(",")==="1,3,2";
      d.buildHint=d.built?"拼对了！Who 替换 Mia，won 保留过去式。":"先想想要问的是谁做了动作。这里 Who 替换 Mia，原来的过去式 won 还要不要保留？";
    }
    else if(command==="mini-switch"){d[d.i===miniWords.length+1?"swap1":"swap2"]=true;d.feedback="";d.switch=false;}
    else if(command?.startsWith("mini-choice-")){
      const first=d.i===miniWords.length+1, swapped=first?d.swap1:d.swap2;
      const q=miniQuestions[first?(swapped?1:0):(swapped?3:2)];
      d.right=Number(command.slice(12))===q.answer;
      d.feedback=(d.right?"答对了！":"再试一次。")+q.tip;
      d.switch=!d.right&&!swapped;
    }else return;
    save();renderMini();renderHome();
  }
  function init(){
    if(!root||!mini)return;
    mini.addEventListener("click",clickMini);
    root.addEventListener("input",e=>{if(e.target.id==="task-filter"){filter=e.target.value;page=0;renderRows();}});
    root.addEventListener("change",e=>{
      if(e.target.id==="task-catalog"){catalog=e.target.value;page=0;letter="";data.catalog=catalog;save();renderRows();return;}
      const k=e.target.dataset.taskPick;if(k===undefined)return;
      const w=catalogues[catalog].find(x=>normalize(x.word)===k);
      if(e.target.checked&&w)addMany([w]);
      else {data.selected=data.selected.filter(x=>normalize(x.word)!==k);save();}
      refreshSelected();
      [...root.querySelectorAll("[data-task-pick]")].find(x=>x.dataset.taskPick===k)?.focus({preventScroll:true});
    });
    root.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.taskLetter!==undefined){letter=b.dataset.taskLetter;page=0;renderRows();root.querySelector('[data-task-letter="'+letter+'"]')?.focus({preventScroll:true});return;}
      if(b.dataset.taskFrom!==undefined){rangeStart=catalogues[catalog].find(w=>normalize(w.word)===b.dataset.taskFrom)?.word||"";catalogUI();root.querySelector("#task-range-size")?.focus();return;}
      if(b.dataset.taskRemove!==undefined){data.selected=data.selected.filter(x=>normalize(x.word)!==b.dataset.taskRemove);save();refreshSelected();return;}
      if(b.dataset.taskAudio!==undefined){const k=b.dataset.taskAudio;const w=k==="quiz"?readWords()[data.quiz.i]:available.get(k)||selected().find(w=>normalize(w.word)===k);play(w,m=>{const out=root.querySelector(".task-audio-status");if(out)out.textContent=m;});return;}
      const a=b.dataset.task;
      if(a==="prev"||a==="next"){page+=a==="prev"?-1:1;renderRows();}
      if(a==="dictation"||a==="spell")startQuiz(a);
      if(a==="sail")sail(selected().every(w=>today()[normalize(w.word)]));
      if(a==="resume")quizUI();
      if(a==="choose"){cancel();catalogUI();}
      if(a==="retry")startQuiz(data.quiz.mode,readWords().filter(w=>data.quiz.wrong.includes(normalize(w.word))));
      if(a==="qnext"){cancel();data.quiz.i++;data.quiz.feedback="";save();quizUI();}
    });
    root.addEventListener("submit",e=>{
      e.preventDefault();
      if(e.target.id==="task-range-form"){
        const start=root.querySelector("#task-range-word").value, size=Number(root.querySelector("#task-range-size").value);
        const list=catalogues[catalog], i=list.findIndex(w=>normalize(w.word)===normalize(start));
        if(i<0||!Number.isInteger(size)||size<1||size>100){feedback(root,"起点要与当前词库中的拼写一致，数量填 1–100。");return;}
        rangeStart=start;data.size=size;const rows=list.slice(i,i+size);
        addMany(rows,e.submitter?.dataset.replace==="1");
        notice="已选 "+rows.length+" 个连续词："+rows[0].word+" → "+rows.at(-1).word;
        if(rows.length<size)notice+="（已到本词库结尾）";
        catalogUI();return;
      }
      if(e.target.id==="task-import"){
        const bad=[], rows=[];
        const raw=root.querySelector("#task-paste").value;
        for(const line of raw.split(/[|｜]/.test(raw)?/\n+/:/[\n,，;；]+/).map(s=>s.trim()).filter(Boolean)){
          const [value,meaning=""]=line.split(/[|｜]/);const word=value.trim(), label=normalize(word);
          if(!/^[a-z][a-z '\-]{0,89}$/i.test(label)||!plain(word)){bad.push(word);continue;}
          const found=available.get(label);
          const gloss=meaning.trim().slice(0,120);
          rows.push(gloss?{...(found||{word}),meaning:gloss,customMeaning:true}:found||{word,meaning:""});
        }
        if(!rows.length){feedback(root,"没找到可加入的词。每行写一个英文单词或短语。");return;}
        addMany(rows);
        notice="已处理 "+rows.length+" 个词，重复词自动合并。"+(bad.length?"另有 "+bad.length+" 行不是有效的英文词条。":"");
        catalogUI();return;
      }
      if(e.target.id==="task-answer"){
        const q=data.quiz,w=readWords()[q.i], v=normalize(root.querySelector("#task-written").value);
        if(!v||q.feedback)return;
        const acceptable=[w.word,...(Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[])];
        const correct=acceptable.some(s=>normalize(s)===v);
        q.feedback=correct?"ok":"no";if(correct)q.right++;else if(!q.wrong.includes(normalize(w.word)))q.wrong.push(normalize(w.word));
        save();quizUI();
      }
    });
    renderHome();
  }
  window.SHANGHAI_WORD_TASK={init,open,daily:openMini,home:renderHome,leave:cancel};
})();
