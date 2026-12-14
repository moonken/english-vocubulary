/* Daily checklist. The bookmark and word recall records are independent. */
(() => {
  "use strict";
  const root=document.getElementById("study-today-content");
  if(!root)return;
  const key="shanghai-vocab:study-today:v1";
  const formatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
  const dayKey=()=>formatter.format(new Date());
  const plusDay=(day,n)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const canon=s=>String(s??"").normalize("NFKC").trim().toLowerCase().replace(/[‘’]/g,"'").replace(/[–—‑]/g,"-").replace(/[.!?。！？]+$/u,"").trim().replace(/\s+/g," ").replace(/\s+([,;:])/g,"$1");
  const known=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
  let data;
  try{data=JSON.parse(localStorage.getItem(key));}catch{}
  if(!data||typeof data!=="object"||Array.isArray(data))data={};
  data.days||={};data.words||={};data.cursor||={};
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
  const times={"6a":["22:30","22:57","28:57","25:42","25:34","26:38"],"6b":["26:09","25:26","25:38","25:26","26:57","30:14"]};
  const books=window.TEXTBOOK_WORDS;
  const units=books.flatMap(b=>b.units.map((u,i)=>({
    id:b.id+"-"+(i+1),volume:b.id,n:i+1,label:(b.id==="6a"?"六上":"六下")+" Unit "+(i+1),title:u.title,
    rows:u.rows.map((r,j)=>({word:r[0],meaning:r[1]||"",alt:r[2],unit:b.id+"-"+(i+1),index:j})),
    url:"https://www.bilibili.com/video/"+(b.id==="6a"?"BV15x1eBYEez":"BV1Ww1aB3ErR")+"/?p="+(i+(b.id==="6a"?2:1)),
    duration:times[b.id][i]
  })));
  const unitsBy=new Map(units.map(u=>[u.id,u]));
  const order=["review","book","teacher","grammar","follow"];
  const labels={review:"到期复习",book:"课本生词",teacher:"老师指定的词",grammar:"一个语法点",follow:"B 站课文跟读"};
  const wordsPhase=new Set(order.slice(0,3));
  const grammar=window.GRAMMAR_TOPICS||[];
  const gramBy=new Map(grammar.map(t=>[t.id,t]));
  const suggested={"6a-1":"present","6a-2":"pronouns","6a-3":"amount","6a-4":"who-what","6a-5":"comparing","6a-6":"past-future",
    "6b-1":"comparing","6b-2":"modals","6b-3":"past-future","6b-4":"present","6b-5":"linking-basics","6b-6":"past-future"};
  const defaultTopic=unit=>gramBy.has(suggested[unit])?suggested[unit]:(grammar.find(t=>t.level==="basic")||grammar[0])?.id;
  const lesson=()=>window.SHANGHAI_WORD_TASK?.dailyBridge?.()||{words:[],count:null};
  const simple=w=>({word:w.word,meaning:w.meaning||"",alt:w.alt,unit:w.unit,index:w.index,id:w.id});
  const fresh=()=>({phase:"review",unit:"6a-4",book:[],teacher:[],carryTeacher:[],checks:{},seen:{},grammar:{},follow:{},review:[],candidate:null});
  const unique=rows=>[...new Map(rows.filter(w=>w?.word).map(w=>[canon(w.word),w])).values()];
  function exerciseState(d){
    const g=d.grammar;
    const t=gramBy.get(g.id||defaultTopic(d.unit));
    return {t,q:t?.questions?.[g.index||0]};
  }
  function today(){
    const date=dayKey();
    let d=data.days[date];
    if(!d){
      d=fresh();
      const prevKey=Object.keys(data.days).filter(k=>k<date).sort().at(-1);
      const prev=prevKey&&data.days[prevKey];
      if(prev){
        d.unit=unitsBy.has(prev.unit)?prev.unit:d.unit;
        d.book=(prev.book||[]).filter(w=>!known(prev.checks,canon(w.word)));
        d.carryTeacher=(prev.teacher||[]).filter(w=>!known(prev.checks,canon(w.word)));
        if(!prev.grammar?.complete&&prev.grammar?.id)d.grammar={id:prev.grammar.id,index:prev.grammar.index||0};
        if(!prev.follow?.done&&prev.follow?.position)d.follow={position:prev.follow.position,unit:prev.follow.unit||prev.unit};
        if(order.includes(prev.phase)&&prev.lastActive!==false){
          // Resume unfinished assigned work, without treating a new day as a completed old task.
          const still=prev.phase==="book"?d.book.length:prev.phase==="teacher"?d.carryTeacher.length:prev.phase==="grammar"?Boolean(d.grammar.id):prev.phase==="follow"?!prev.follow?.done:(prev.review||[]).some(w=>!known(prev.checks,canon(w.word)));
          if(still)d.phase=prev.phase;
        }
        for(const [k,v] of Object.entries(prev.seen||{}))if(!known(prev.checks,k))d.seen[k]=v;
      }else{
        const id=lesson().unit;if(unitsBy.has(id))d.unit=id;
      }
      data.days[date]=d;
      for(const old of Object.keys(data.days).sort().slice(0,-45))delete data.days[old];
    }
    const ass=lesson();
    d.teacher=unique([...(d.carryTeacher||[]),...ass.words]);
    d.teacherCount=ass.count;
    for(const w of ass.words){
      const k=canon(w.word);
      if(!known(d.checks,k) && (w.proof==="quiz-own"||w.proof==="quiz-missed"))recordRecall(d,w,w.proof==="quiz-own",false);
    }
    d.book=Array.isArray(d.book)?d.book:[];
    fillReview(d,date);
    save();return d;
  }
  function fillReview(d,date,extend=false){
    if(d.review.length&&!extend)return;
    const current=new Set(d.review.map(w=>canon(w.word)));
    const by=new Map();
    for(const [norm,w] of Object.entries(data.words)){
      if(w.due&&w.due<=date&&!current.has(norm)&&!known(d.checks,norm))by.set(norm,{...w,reviewDue:w.due});
    }
    if(typeof getDueWords==="function")for(const w of getDueWords(date)){
      const norm=canon(w.word), fromLedger=known(data.words,norm), oldProgress=state.progress[w.id];
      if(current.has(norm)||known(d.checks,norm)||(fromLedger?.due>date && !by.has(norm)))continue;
      by.set(norm,{...simple(w),...by.get(norm),legacy:w.id,reviewDue:by.get(norm)?.reviewDue||oldProgress.due,box:fromLedger?.box??oldProgress.box??0});
    }
    const next=[...by.values()].sort((a,b)=>a.reviewDue.localeCompare(b.reviewDue)||a.word.localeCompare(b.word)).slice(0,6);
    d.review=d.review.concat(next);
    d.extraDue=Math.max(0,by.size-next.length);
  }
  function stageList(d,phase){return d[phase]||[];}
  function count(d,phase){const list=stageList(d,phase);return [list.filter(w=>known(d.checks,canon(w.word))).length,list.length];}
  function done(d,phase){
    if(phase==="grammar")return Boolean(d.grammar.complete);
    if(phase==="follow")return Boolean(d.follow.done);
    const [good,total]=count(d,phase);
    return (phase==="review"||total>0)&&good===total;
  }
  function badge(d,phase){
    if(phase==="grammar"||phase==="follow")return done(d,phase)?"已完成":"未完成";
    const [n,t]=count(d,phase);return t?n+" / "+t:phase==="review"?"无到期词":"待选词";
  }
  const action=(id,label,primary=false,more="")=>'<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-today-action="'+id+'" '+more+'>'+label+'</button>';
  const go=(to,text)=>'<button type="button" class="button button-ghost" data-nav="'+to+'">'+text+'</button>';
  const openStage=(id,word)=>action("stage",word,false,'data-stage="'+id+'"');
  const status=' <p class="today-audio muted" role="status"></p>';
  function unitPicker(d){return '<label class="today-select">本课单元<select id="today-unit">'+["6a","6b"].map(v=>'<optgroup label="'+(v==="6a"?"六年级上册":"六年级下册")+'">'+units.filter(u=>u.volume===v).map(u=>'<option value="'+u.id+'" '+(d.unit===u.id?"selected":"")+'>'+esc(u.label+" · "+u.title)+'</option>').join("")+'</optgroup>').join("")+'</select></label>';}
  function nextStage(d){
    const i=order.indexOf(d.phase);
    const next=order.slice(i+1).find(x=>!done(d,x))||order.find(x=>!done(d,x));
    if(next&&next!==d.phase){d.phase=next;d.lastActive=true;}
    else d.lastActive=false;
  }
  function labelCourse(d){
    const u=unitsBy.get(d.unit)||units[3];
    const last=data.cursor[u.id];
    const next=Math.min(Number.isInteger(last)?last+1:0,u.rows.length);
    return {u,last,next};
  }
  const reviewName="1、3、7、15、30 天";
  function bookPicker(d){
    const {u,last,next}=labelCourse(d);
    const chosen=new Map(d.book.map(w=>[canon(w.word),w]));
    return unitPicker(d)+'<details class="today-picker" '+(!d.book.length?"open":"")+'><summary>选今天课堂学到的词</summary>'
      +'<p class="muted">'+(Number.isInteger(last)?'上次练到 '+esc(u.rows[last]?.word||"")+"。":"从今天课堂学到的部分开始。")+(next<u.rows.length?' 可从 '+esc(u.rows[next].word)+' 接着选。':' 这个单元已经练到词表末尾。')+'</p>'
      +'<form id="today-book-add" class="today-range"><label>从第几个词开始<input name="from" type="number" min="1" max="'+u.rows.length+'" value="'+Math.min(next+1,u.rows.length)+'" required></label><label>要背几个<input name="amount" type="number" min="1" max="'+u.rows.length+'" value="'+Math.min(3,Math.max(u.rows.length-next,1))+'" required></label><button type="submit" class="button button-ghost">加入这一段</button></form>'
      +'<ul class="today-words">'+u.rows.map(w=>'<li><label><input type="checkbox" data-today-pick="'+w.index+'" '+(chosen.has(canon(w.word))?"checked":"")+'><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></label></li>').join("")+'</ul></details>'
      +(d.book.length?'<details class="today-picker"><summary>已排入今天：'+d.book.length+' 个词</summary><p>'+d.book.map(w=>esc(w.word)).join("、")+'</p></details>':"");
  }
  function focusWord(d){
    const list=stageList(d,d.phase);
    const pending=list.filter(w=>!known(d.checks,canon(w.word)));
    const key=d.candidate?.phase===d.phase?d.candidate.key:null;
    return pending.find(w=>canon(w.word)===key)||pending[0];
  }
  function completedWords(d,phase){
    const list=stageList(d,phase).filter(w=>known(d.checks,canon(w.word)));
    const right=list.filter(w=>d.checks[canon(w.word)].right).length;
    if(!list.length)return "";
    return '<p class="today-pill">已练 '+list.length+' 个 · 想起 '+right+' 个'+(right<list.length?' · '+(list.length-right)+' 个明天再见':'')+'</p>';
  }
  function studyWord(d){
    const w=focusWord(d);
    if(!w){
      const text=d.phase==="review"?(d.review.length?"这批复习做完了。":"今天没有到期的旧词。"):stageList(d,d.phase).length?"这项已经做完。":d.phase==="book"?"先把今天课堂上的词选进来。":"先到老师词单选好今天这批词。";
      return '<div class="today-empty"><p>'+text+'</p>'+completedWords(d,d.phase)
        +(d.phase==="review"&&d.extraDue?'<p class="muted">还有 '+d.extraDue+' 个到期词留在复习队列，今天先做这一小批。</p>':"")
        +'<div class="today-buttons">'+(d.phase==="teacher"&&!d.teacher.length?go("assignment","选老师布置的词"):"")+(d.phase==="review"&&d.extraDue?action("more-review","再复习一小批"):"")+action("next-stage","继续下一项",true)+'</div></div>';
    }
    const norm=canon(w.word), rec=known(d.seen,norm);
    const question=d.phase==="review"||rec?.recall;
    const last=d.lastResult;
    const shared=Number(d.book.some(x=>canon(x.word)===norm))+Number(d.teacher.some(x=>canon(x.word)===norm))>=2;
    const preview=!question?'<h3 lang="en">'+esc(w.word)+'</h3><p>'+esc(w.meaning||"先听一遍，再试着读。")+'</p><div class="today-buttons">'+action("deck","看拼读卡")+action("speak","♪ 听整词")+action("recall","遮住单词，试着回想",true)+'</div>'
      :'<h3>'+esc(w.meaning||"听发音，写出英文")+'</h3><p class="muted">不确定就再听一次，或者选「这次没想起来」。</p><div class="today-buttons">'+action("speak","♪ 听发音")+'</div>'
        +'<form id="today-answer" class="today-range"><label>写出英文<input name="word" required lang="en" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit" class="button button-primary">检查答案</button></form><div class="today-buttons">'+action("forgot","这次没想起来")+'</div>';
    return (last?'<div class="today-feedback" role="status">'+(last.right?"答对了：":"这次记作未想起：")+'<b lang="en">'+esc(last.word)+'</b> · '+(last.right?"下一次复习 "+esc(last.due):"明天再练")+'</div>':"")
      +'<div class="today-word"><p class="muted">'+(shared?"这个词在课本和老师词单里都出现了，练一次就够。":question?"先回想，再检查。":"看一眼，再遮住试试。")+'</p>'+preview+status+'</div>'+completedWords(d,d.phase);
  }
  function grammarCard(d){
    const {t,q}=exerciseState(d);
    if(!t||!q)return '<p>暂无可用语法题。</p>';
    const sel='<label class="today-select">今天练哪个语法点<select id="today-grammar">'+grammar.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===t.id?"selected":"")+'>'+esc(x.title)+'</option>').join("")+'</select></label>';
    if(d.grammar.complete)return sel+'<p class="today-pill">已经正确完成 1 道语法题。</p>'+action("next-stage","继续下一项",true);
    const result=d.grammar.feedback||"";
    const answers=q.type==="choice"?'<div class="today-choices">'+q.options.map((a,i)=>action("grammar-choice",esc(a),false,'data-opt="'+i+'"')).join("")+'</div>':
      '<form id="today-grammar-answer" class="today-range"><label>写出答案<input name="answer" required lang="en" autocapitalize="off" autocomplete="off"></label><button type="submit" class="button button-primary">检查答案</button></form>';
    return sel+'<p class="muted">这里推荐搭配一个专题，也可以换成老师今天讲的。</p><details class="today-picker" open><summary>先看规则和例句</summary><ul>'+t.rules.map(r=>'<li>'+esc(r)+'</li>').join("")+'</ul>'+t.examples.slice(0,1).map(e=>'<p><b lang="en">'+esc(e.en)+'</b><br>'+esc(e.zh)+'</p>').join("")+'</details>'
      +'<div class="today-word"><h3>'+esc(q.prompt)+'</h3>'+answers+'</div>'
      +(result?'<p class="today-feedback" role="status">'+esc(result)+'</p>'+action("grammar-retry","换一题再试"):"");
  }
  function followCard(d){
    const u=unitsBy.get(d.unit)||units[3];
    const follow=d.follow.unit===u.id?d.follow:{};
    return unitPicker(d)+'<div class="today-follow"><b>'+esc(u.label+" · "+u.title)+'</b><p>整集 '+u.duration+'。只跟读今天课上那一小段就好，不用一次看完。</p><p class="muted">B 站 · 柔软时光RRSG。外部视频不会自动计入完成。</p><div class="today-buttons">'
      +'<a class="button button-primary" href="'+u.url+'" target="_blank" rel="noopener noreferrer">打开本单元分集 ↗</a>'
      +(follow.done?action("next-stage","下一项"):action("follow-done","我已跟读完"))+'</div>'
      +'<form class="today-range" id="today-position"><label>可选：记下跟读位置<input type="text" name="position" maxlength="70" value="'+esc(follow.position||"")+'" placeholder="例如 06:20 或课本第 58 页"></label><button type="submit" class="button button-ghost">记到这里</button></form></div>';
  }
  function teacherHeader(d){
    const n=d.teacher.length;
    return '<p class="muted">'+(n?"已载入 "+n+" 个作业词"+(d.teacherCount?"，已设置每批 "+d.teacherCount+" 个":"")+"。跨天会保留没练的词。":"老师的固定数量和起点在「老师词单」设置。")+'</p>'
      +'<div class="today-buttons">'+go("assignment",n?"查看或修改老师词单":"去词典选固定数量")+action("refresh-teacher","刷新已选词单")+'</div>';
  }
  function render(){
    const d=today(),all=order.filter(x=>done(d,x)).length;
    const content=wordsPhase.has(d.phase)?(d.phase==="book"?bookPicker(d):d.phase==="teacher"?teacherHeader(d):'<p class="muted">按到期先后拿一小批。正确后逐步拉长间隔（'+reviewName+'）；没想起来，明天再见。</p>')+studyWord(d):d.phase==="grammar"?grammarCard(d):followCard(d);
    root.innerHTML='<div class="today-glance"><div><span class="section-kicker">今天的清单</span><h2>不必一次做完</h2><p>已有 '+all+' / 5 项完成 · 进度保存在当前浏览器</p></div><div class="today-buttons">'+go("daily","五分钟试学")+go("dashboard","回学习总览")+'</div></div>'
      +'<nav class="today-stages" aria-label="今日学习五项">'+order.map((x,i)=>'<button type="button" data-today-action="stage" data-stage="'+x+'" aria-current="'+(d.phase===x?"step":"false")+'"><span class="today-step">'+(i+1)+'</span><strong>'+labels[x]+'</strong><small>'+badge(d,x)+'</small></button>').join("")+'</nav>'
      +'<article class="panel today-stage" aria-labelledby="today-stage-title"><header><h2 id="today-stage-title" tabindex="-1">'+labels[d.phase]+'</h2>'+
      (all===5?'<p class="today-pill">今天五项都做完了，明天直接从记录的位置接着学。</p>':"")+'</header>'+content+'</article>';
  }
  function addWords(d,items){
    d.book=unique([...d.book,...items]);save();
  }
  function recordRecall(d,w,right,markTeacher=true){
    const date=dayKey(),k=canon(w.word), p=known(data.words,k);
    const linked=d.review.find(x=>canon(x.word)===k&&x.legacy);
    const old=linked&&state.progress[linked.legacy];
    const box=right?Math.min(5,Math.max(0,Number(p?.box??old?.box??0))+1):0;
    const due=plusDay(date,right?[1,3,7,15,30][box-1]:1);
    Object.defineProperty(data.words,k,{value:{...simple(w),box,due,last:date},writable:true,configurable:true,enumerable:true});
    Object.defineProperty(d.checks,k,{value:{right,due},writable:true,configurable:true,enumerable:true});
    if(markTeacher){d.lastResult={word:w.word,right,due};d.candidate=null;}
    if(linked&&old){
      state.progress[linked.legacy]={box,due,lastResult:right?"known":"unknown",seen:(Number(old.seen)||0)+1};
      // A daily recall updates the review interval without awarding or subtracting points.
      if(right)state.known.add(linked.legacy);else state.known.delete(linked.legacy);
      saveState();
    }
    for(const row of d.book.filter(x=>canon(x.word)===k)){
      if(row.unit&&Number.isInteger(row.index))data.cursor[row.unit]=row.index;
    }
    if(markTeacher&&d.teacher.some(x=>canon(x.word)===k))window.SHANGHAI_WORD_TASK?.dailyPractice?.(w,right);
    save();
  }
  function grade(d,right){
    const w=focusWord(d);
    if(w)recordRecall(d,w,right);
  }
  function grammarAnswer(d,answer){
    const {q,t}=exerciseState(d);
    if(!q||!t)return;
    d.grammar.id=t.id;
    if(q.answers.some(a=>canon(a)===canon(answer))){
      d.grammar.complete=true;d.grammar.feedback="";
    }else d.grammar.feedback="这次还没答对。"+q.explanation+" 参考答案："+q.answers[0];
    save();
  }
  function handleClick(e){
    const b=e.target.closest("[data-today-action]");if(!b)return;
    const cmd=b.dataset.todayAction,d=today(),w=wordsPhase.has(d.phase)?focusWord(d):null;
    if(cmd==="speak"){
      if(w)window.SHANGHAI_PHONICS_DECK?.play(w.word,text=>{const el=root.querySelector(".today-audio");if(el)el.textContent=text;});
      return;
    }
    if(cmd==="deck"){
      if(w)window.SHANGHAI_PHONICS_DECK?.show({words:[w],index:0,trigger:b,onAdvance:()=>{
        const k=canon(w.word);
        Object.defineProperty(d.seen,k,{value:{seen:true},writable:true,configurable:true,enumerable:true});save();
      }});
      return;
    }
    window.SHANGHAI_PHONICS_DECK?.stop();
    if(cmd==="stage"&&order.includes(b.dataset.stage)){d.phase=b.dataset.stage;d.lastActive=true;d.lastResult=null;}
    if(cmd==="next-stage"){nextStage(d);d.lastResult=null;}
    if(cmd==="more-review"){fillReview(d,dayKey(),true);d.lastResult=null;}
    if(cmd==="recall"&&w){
      const k=canon(w.word);
      Object.defineProperty(d.seen,k,{value:{seen:true,recall:true},writable:true,configurable:true,enumerable:true});
      d.candidate={phase:d.phase,key:k};
    }
    if(cmd==="forgot")grade(d,false);
    if(cmd==="grammar-choice"){const {q}=exerciseState(d);const v=q?.options?.[Number(b.dataset.opt)];if(v)grammarAnswer(d,v);}
    if(cmd==="grammar-retry"){
      const {t}=exerciseState(d);if(t){d.grammar.id=t.id;d.grammar.index=((d.grammar.index||0)+1)%t.questions.length;d.grammar.feedback="";}
    }
    if(cmd==="follow-done"){d.follow={...d.follow,unit:d.unit,done:true};}
    save();render();
    if(cmd==="recall")root.querySelector("#today-answer input")?.focus({preventScroll:true});
    if(cmd==="stage"||cmd==="next-stage")root.querySelector("#today-stage-title")?.focus({preventScroll:true});
  }
  root.addEventListener("click",handleClick);
  root.addEventListener("change",e=>{
    const el=e.target,d=today();
    if(el.id==="today-unit"&&unitsBy.has(el.value)){
      if(d.unit!==el.value){
        d.followByUnit||={};if(d.follow.unit===d.unit)d.followByUnit[d.unit]=d.follow;
        d.unit=el.value;d.follow=d.followByUnit[d.unit]||{};
        if(!d.grammar.id&&!d.grammar.complete)d.grammar={};
      }
    }else if(el.id==="today-grammar"&&gramBy.has(el.value)){
      d.grammar={id:el.value};
    }else if(el.dataset.todayPick!==undefined){
      const w=unitsBy.get(d.unit)?.rows[Number(el.dataset.todayPick)];
      if(w&&el.checked)addWords(d,[w]);
      else if(w&&!known(d.checks,canon(w.word)))d.book=d.book.filter(x=>canon(x.word)!==canon(w.word));
    }else return;
    save();const keep=el.dataset.todayPick;render();
    if(keep!==undefined){const p=root.querySelector(".today-picker");if(p)p.open=true;p?.querySelector('[data-today-pick="'+keep+'"]')?.focus({preventScroll:true});}
    else root.querySelector("#"+el.id)?.focus({preventScroll:true});
  });
  root.addEventListener("submit",e=>{
    e.preventDefault();
    const d=today(), f=new FormData(e.target);
    if(e.target.id==="today-book-add"){
      const {u}=labelCourse(d), from=Number(f.get("from")), amount=Number(f.get("amount"));
      if(!(Number.isInteger(from)&&Number.isInteger(amount)&&from>=1&&amount>=1))return;
      addWords(d,u.rows.slice(from-1,from-1+amount));
    } else if(e.target.id==="today-answer"){
      const w=focusWord(d), value=canon(f.get("word"));if(!w||!value)return;
      const alt=Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[];
      const withoutParen=w.word.replace(/\s*\([^)]*\)/g,"").trim();
      const targets=[w.word,...alt,withoutParen].filter(Boolean).map(canon);
      window.SHANGHAI_PHONICS_DECK?.stop();
      grade(d,targets.includes(value));
    } else if(e.target.id==="today-grammar-answer"){
      const a=String(f.get("answer")||"").trim();if(!a)return;
      grammarAnswer(d,a);
    } else if(e.target.id==="today-position"){
      const position=String(f.get("position")||"").trim();
      d.follow={...d.follow,unit:d.unit,position};
    } else return;
    save();render();
  });

  window.SHANGHAI_STUDY_TODAY={show:render,brief(){
    const d=today(),n=order.filter(x=>done(d,x)).length;
    return {done:n,started:d.lastActive===true||n>=2||d.book.length>0||Object.keys(d.seen).length>0||d.phase!=="review",remaining:order.find(x=>!done(d,x)),unit:unitsBy.get(d.unit)?.label};
  }};
})();
