/* Daily planning and single-card study. The bookmark and word recall records are independent. */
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
  data.days||={};data.words||={};data.cursor||={};data.favorites||={};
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
    if(!d.planned||d.editing)d.teacher=unique([...(d.carryTeacher||[]),...ass.words]);
    d.teacherCount=ass.count;
    for(const w of ass.words){
      const k=canon(w.word);
      if(d.teacher.some(x=>canon(x.word)===k)&&!known(d.checks,k) && (w.proof==="quiz-own"||w.proof==="quiz-missed"))recordRecall(d,w,w.proof==="quiz-own",false);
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
    return (phase==="review"||total>0||d.planned)&&good===total;
  }
  const action=(id,label,primary=false,more="")=>'<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-today-action="'+id+'" '+more+'>'+label+'</button>';
  const go=(to,text)=>'<button type="button" class="button button-ghost" data-nav="'+to+'">'+text+'</button>';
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
  function bookPicker(d){
    const {u,last,next}=labelCourse(d);
    const chosen=new Map(d.book.map(w=>[canon(w.word),w]));
    return unitPicker(d)+'<details class="today-picker" '+(!d.book.length?"open":"")+'><summary>选今天课堂学到的词</summary>'
      +'<p class="muted">'+(Number.isInteger(last)?'上次练到 '+esc(u.rows[last]?.word||"")+"。":"从今天课堂学到的部分开始。")+(next<u.rows.length?' 可从 '+esc(u.rows[next].word)+' 接着选。':' 这个单元已经练到词表末尾。')+'</p>'
      +'<form id="today-book-add" class="today-range"><label>从第几个词开始<input name="from" type="number" min="1" max="'+u.rows.length+'" value="'+Math.min(next+1,u.rows.length)+'" required></label><label>要背几个<input name="amount" type="number" min="1" max="'+u.rows.length+'" value="'+Math.min(3,Math.max(u.rows.length-next,1))+'" required></label><button type="submit" class="button button-ghost">加入这一段</button></form>'
      +'<ul class="today-words">'+u.rows.map(w=>'<li><label><input type="checkbox" data-today-pick="'+w.index+'" '+(chosen.has(canon(w.word))?"checked":"")+'><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></label></li>').join("")+'</ul></details>'
      +(d.book.length?'<details class="today-picker"><summary>已选词：'+d.book.length+' 个</summary><ul class="today-selected">'+d.book.map(w=>'<li>'+esc(w.word)+(!known(d.checks,canon(w.word))?action("remove-book","移除",false,'data-word="'+esc(canon(w.word))+'"'):"")+'</li>').join("")+'</ul></details>':"");
  }
  function focusWord(d){
    const list=stageList(d,d.phase);
    const pending=list.filter(w=>!known(d.checks,canon(w.word)));
    const key=d.candidate?.phase===d.phase?d.candidate.key:null;
    return pending.find(w=>canon(w.word)===key)||pending[0];
  }
  let dictionary;
  const detailFor=w=>{
    if(!w)return null;
    dictionary||=new Map(WORDS.map(x=>[canon(x.word),x]));
    return dictionary.get(canon(w.word))||null;
  };
  const detailId=w=>detailFor(w)?.id||"today:"+encodeURIComponent(canon(w.word));
  function registerFavorites(){
    for(const row of Object.values(data.favorites))if(row?.id?.startsWith("today:")&&row.word)WORD_BY_ID.set(row.id,row);
  }
  function toggleFavorite(w){
    const entry=detailFor(w);
    if(entry){toggleWordbook(entry);return;}
    const id=detailId(w);
    if(!WORD_BY_ID.has(id)){
      Object.defineProperty(data.favorites,id,{value:{id,word:w.word,meaning:w.meaning||"",pos:""},configurable:true,enumerable:true});
      registerFavorites();
    }
    toggleWordbook(WORD_BY_ID.get(id));
  }
  function usage(entry){
    const audio=(text,label)=>action("audio",label,false,'data-text="'+esc(text)+'"');
    const list=(name,items,kind)=>items?.length?'<details class="study-widget" '+(kind==="phrase"?"open":"")+'><summary><strong>'+name+'</strong><span class="widget-count">'+items.length+' 条</span></summary><div class="widget-content"><ul class="widget-list">'+items.map(x=>{
      const spoken=kind==="phrase"?phraseSpeechText(x):formSpeechText(x);
      return '<li class="phrase-item"><span>'+esc(x)+'</span>'+(spoken?audio(spoken,kind==="phrase"?"听词组":"听发音"):"")+'</li>';
    }).join("")+'</ul></div></details>':"";
    const info=(entry?.example?'<details class="study-widget" open><summary><strong>例句</strong></summary><div class="widget-content"><div class="today-example"><p lang="en">'+markExample(entry.example,entry)+'</p><small>'+esc(entry.exampleZh)+'</small>'+audio(entry.example,"听例句")+'</div></div></details>':"")
      +list("常用词组",entry?.phrases,"phrase")+list("词形拓展",entry?.forms,"form");
    return info?'<aside class="study-rail today-notes" aria-label="用法笔记"><h2 class="study-rail-title">用法笔记</h2>'+info+'</aside>':"";
  }
  function studyWord(d){
    const w=focusWord(d);
    if(!w)return "";
    const norm=canon(w.word),question=d.phase==="review"||known(d.seen,norm)?.recall;
    const entry=detailFor(w);
    const colorIpa=ipa=>[...ipa].map(c=>'<span data-kind="'+(/[aeiouæɑəɒɔʊʌɜɛɪː]/.test(c)?"v":/[ˈˌ()]/.test(c)?"punct":"c")+'">'+esc(c)+'</span>').join("");
    if(question)return '<section class="study-main panel today-single"><p class="card-number">先回想，再检查</p><h2 id="today-stage-title" tabindex="-1">'+esc(w.meaning||"听发音，写出英文")+'</h2>'
      +'<div class="today-buttons">'+action("speak","♪ 听发音")+'</div><form id="today-answer" class="today-range"><label>写出英文<input name="word" required lang="en" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit" class="button button-primary">检查答案</button></form><div class="today-buttons">'+action("forgot","这次没想起来")+'</div>'+status+'</section>';
    const groups=window.SHANGHAI_PHONICS_DECK.groups(w.word);
    const markup=groups.map(g=>g.parts?.length?g.parts.map(({parts,ipa})=>'<span class="phonics-chunk"><span class="phonics-letters">'+parts.map(([t,k])=>'<span class="phonics-part" data-kind="'+esc(k)+'">'+(k==="ending"?[...t].map(char=>'<span data-kind="'+(char==="e"&&t.endsWith("le")||entry?.silentInEnding?.includes(char)?"silent":/^[aeiouy]$/i.test(char)?"v":"c")+'">'+esc(char)+'</span>').join(""):esc(t))+'</span>').join("")+'</span><span class="phonics-ipa-part">'+colorIpa(ipa)+'</span></span>').join('<span class="phonics-cut" data-open aria-hidden="true"></span>'):'<span class="today-plain-word">'+esc(g.split.join(" "))+(g.ipa?'<small>/'+esc(g.ipa)+'/</small>':"")+'</span>').join(" ");
    const split=groups.some(g=>g.parts?.length);
    const [n,total]=count(d,d.phase);
    const note=usage(entry);
    return '<div class="study-card-layout today-card-layout '+(!note?"today-one-col":"")+'"><section class="study-main panel" aria-label="单词与拼读"><div class="card-topline"><span class="card-number" id="today-stage-title" tabindex="-1">'+labels[d.phase]+' · 第 '+(n+1)+' / '+total+' 词</span><span class="card-stars">'+("★".repeat(entry?.stars||0))+'</span></div>'
      +'<div class="phonics-studio"><div class="phonics-keys" aria-label="拼读颜色图例"><span data-key="v">元音</span><span data-key="c">辅音</span><span data-key="silent">不发音</span></div><div class="phonics-board today-phonics" lang="en" aria-label="'+esc(w.word)+'" style="--glyphs:'+Math.max(7,w.word.length+1)+'">'+markup+'</div>'
      +'<div class="phonics-cue"><div><p class="phonics-phase">试着自己读</p><p class="phonics-caption">'+(split?"听一遍，再试着自己读。":"先听整词，再试着读。")+'</p></div>'+action("speak","听整词",true)+'</div>'+status+'</div>'
      +'<div class="meaning-line"><span class="pos">'+esc(entry?.pos)+'</span><strong>'+esc(w.meaning||entry?.meaning||"")+'</strong></div>'
      +'<div class="card-actions today-grade" role="group" aria-label="标记这个词的掌握情况"><button type="button" data-today-action="unfamiliar" class="grade-button unknown"><strong>还不熟</strong><span>早点复习</span></button><button type="button" data-today-action="familiar" class="grade-button known"><strong>认识了</strong><span>晚些复习</span></button></div>'
      +'<button type="button" class="today-recall-link" data-today-action="recall">想测一下？遮住试写</button></section>'+note+'</div>';
  }
  function grammarCard(d){
    const {t,q}=exerciseState(d);
    if(!t||!q)return '<p>暂无可用语法题。</p>';

    const result=d.grammar.feedback||"";
    const answers=q.type==="choice"?'<div class="today-choices">'+q.options.map((a,i)=>action("grammar-choice",esc(a),false,'data-opt="'+i+'"')).join("")+'</div>':
      '<form id="today-grammar-answer" class="today-range"><label>写出答案<input name="answer" required lang="en" autocapitalize="off" autocomplete="off"></label><button type="submit" class="button button-primary">检查答案</button></form>';
    return '<h2 id="today-stage-title" tabindex="-1">'+esc(t.title)+'</h2><details class="today-picker"><summary>看规则和例句</summary><ul>'+t.rules.map(r=>'<li>'+esc(r)+'</li>').join("")+'</ul>'+t.examples.slice(0,1).map(e=>'<p><b lang="en">'+esc(e.en)+'</b><br>'+esc(e.zh)+'</p>').join("")+'</details>'
      +'<div class="today-word"><h3>'+esc(q.prompt)+'</h3>'+answers+'</div>'
      +(result?'<p class="today-feedback" role="status">'+esc(result)+'</p>'+action("grammar-retry","换一题再试"):"");
  }
  function followCard(d){
    const u=unitsBy.get(d.unit)||units[3];
    const follow=d.follow.unit===u.id?d.follow:{};
    return '<h2 id="today-stage-title" tabindex="-1">课文跟读</h2><div class="today-follow"><b>'+esc(u.label+" · "+u.title)+'</b><p>只跟读今天课上那一小段就好。整集 '+u.duration+'。</p><div class="today-buttons">'
      +'<a class="button button-primary" href="'+u.url+'" target="_blank" rel="noopener noreferrer">打开本单元分集 ↗</a>'
      +(follow.done?action("next-stage","下一项"):action("follow-done","我已跟读完"))+'</div>'
      +'<form class="today-range" id="today-position"><label>可选：记下跟读位置<input type="text" name="position" maxlength="70" value="'+esc(follow.position||"")+'" placeholder="例如 06:20 或课本第 58 页"></label><button type="submit" class="button button-ghost">记到这里</button></form></div>';
  }
  function renderPlan(d){
    const {t}=exerciseState(d),u=unitsBy.get(d.unit);
    return '<section class="panel today-plan"><h2>定好今天的计划</h2><p class="muted">选好课堂生词，其他任务会接着排好。</p>'
      +'<div class="today-plan-line"><b>1 · 到期复习</b><span>'+d.review.length+' 个旧词'+(d.extraDue?'（其余 '+d.extraDue+' 个留在复习队列）':'')+'</span></div>'
      +'<div class="today-plan-line"><b>2 · 课本生词</b><span>'+d.book.length+' 个词</span><div class="today-plan-setting">'+bookPicker(d)+'</div></div>'
      +'<div class="today-plan-line"><b>3 · 老师词单</b><span>'+d.teacher.length+' 个词</span><div class="today-plan-setting">'+(d.teacher.length?'<p class="today-teacher-preview">'+d.teacher.slice(0,8).map(w=>esc(w.word)).join("、")+(d.teacher.length>8?"…":"")+'</p>':"")
      +go("assignment",d.teacher.length?"调整词单":"去选老师布置的词")+'</div></div>'
      +'<div class="today-plan-line"><b>4 · 语法</b><select aria-label="今天的语法点" id="today-grammar">'+grammar.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===t?.id?"selected":"")+'>'+esc(x.title)+'</option>').join("")+'</select></div>'
      +'<div class="today-plan-line"><b>5 · B 站跟读</b><span>'+esc(u?.label||"")+' · 跟课本单元走</span></div>'
      +'<div class="today-plan-start">'+action("start",d.planned?"继续学习":"开始学习",true)+(!d.book.length||!d.teacher.length?'<small>没选词的项目这次会跳过。</small>':"")+'</div></section>';
  }
  function render(){
    const d=today();
    const active=d.planned&&!d.editing;
    root.closest(".view").classList.toggle("today-focus",Boolean(active));
    if(!active){root.innerHTML=renderPlan(d);return;}
    if(done(d,d.phase))nextStage(d);
    const all=order.every(x=>done(d,x));
    const w=wordsPhase.has(d.phase)?focusWord(d):null;
    const showingWord=w&&d.phase!=="review"&&!known(d.seen,canon(w.word))?.recall;
    const keys=new Set([...d.review,...d.book,...d.teacher].map(x=>canon(x.word)));
    const n=[...keys].filter(k=>known(d.checks,k)).length+Number(done(d,"grammar"))+Number(done(d,"follow"));
    const total=keys.size+2, position=all?total:Math.min(n+1,total);
    const header='<header class="study-header today-focus-header">'+action("edit","← 返回计划")+'<div class="study-round"><div class="study-title"><strong>今日学习计划</strong><span>'+position+' / '+total+'</span></div><div class="study-progress" role="progressbar" aria-label="今日学习位置" aria-valuemin="1" aria-valuemax="'+total+'" aria-valuenow="'+position+'"><i style="width:'+100*position/total+'%"></i></div></div>'
      +(showingWord?action("favorite",state.wordbook.includes(detailId(w))?"✓ 已收藏":"＋ 生词本",false,'aria-pressed="'+state.wordbook.includes(detailId(w))+'"'):"<span></span>")+'</header>';
    const last=d.lastResult;
    const feedback=last?'<p class="today-focus-feedback" role="status">'+(last.grammar?"语法答对了！":'<b lang="en">'+esc(last.word)+'</b> · '+(last.right?(last.self?"已标记认识":"答对了")+(last.due?"，下次复习 "+esc(last.due):""):"明天再复习"))+'</p>':"";
    root.innerHTML=header+'<p class="today-stage-label">'+(all?"今日小结":labels[d.phase])+'</p>'+feedback
      +(all?'<section class="panel study-main today-single"><h2 id="today-stage-title" tabindex="-1">今天的计划做完了</h2><p>已练 '+keys.size+' 个词，完成语法和跟读。明天从记录的位置接着学。</p><div class="today-buttons">'+go("dashboard","回首页")+(d.extraDue?action("more-review","再复习一小批"):"")+'</div></section>'
      :wordsPhase.has(d.phase)?studyWord(d):'<section class="panel study-main today-single">'+(d.phase==="grammar"?grammarCard(d):followCard(d))+'</section>');
  }
  function addWords(d,items){
    d.book=unique([...d.book,...items]);save();
  }
  function recordRecall(d,w,right,markTeacher=true,self=false){
    const date=dayKey(),k=canon(w.word), p=known(data.words,k);
    const linked=d.review.find(x=>canon(x.word)===k&&x.legacy);
    const old=linked&&state.progress[linked.legacy];
    const box=right?Math.min(5,Math.max(0,Number(p?.box??old?.box??0))+(self?2:1)):0;
    const due=plusDay(date,right?[1,3,7,15,30][box-1]:1);
    Object.defineProperty(data.words,k,{value:{...simple(w),box,due,last:date},writable:true,configurable:true,enumerable:true});
    Object.defineProperty(d.checks,k,{value:{right,due,...(self?{self:true}:{})},writable:true,configurable:true,enumerable:true});
    if(markTeacher){d.lastResult={word:w.word,right,due,self};d.candidate=null;}
    if(linked&&old){
      state.progress[linked.legacy]={box,due,lastResult:right?"known":"unknown",seen:(Number(old.seen)||0)+1};
      // A daily recall updates the review interval without awarding or subtracting points.
      if(right)state.known.add(linked.legacy);else state.known.delete(linked.legacy);
      saveState();
    }
    for(const row of d.book.filter(x=>canon(x.word)===k)){
      if(row.unit&&Number.isInteger(row.index))data.cursor[row.unit]=row.index;
    }
    if(markTeacher&&d.teacher.some(x=>canon(x.word)===k))window.SHANGHAI_WORD_TASK?.dailyPractice?.(w,right,self?"card":undefined);
    save();
  }
  function grade(d,right,self=false){
    const w=focusWord(d);
    if(w)recordRecall(d,w,right,true,self);
  }
  function grammarAnswer(d,answer){
    const {q,t}=exerciseState(d);
    if(!q||!t)return;
    d.grammar.id=t.id;
    if(q.answers.some(a=>canon(a)===canon(answer))){
      d.grammar.complete=true;d.grammar.feedback="";d.lastResult={grammar:true};
    }else d.grammar.feedback="这次还没答对。"+q.explanation+" 参考答案："+q.answers[0];
    save();
  }
  function handleClick(e){
    const b=e.target.closest("[data-today-action]");if(!b)return;
    const cmd=b.dataset.todayAction,d=today(),w=wordsPhase.has(d.phase)?focusWord(d):null;
    if(cmd==="audio"||cmd==="speak"){
      const word=cmd==="audio"?b.dataset.text:w?.word;
      if(word)window.SHANGHAI_PHONICS_DECK?.play(word,text=>{const el=root.querySelector(".today-audio");if(el)el.textContent=text;});
      return;
    }
    if(cmd==="favorite"&&w){toggleFavorite(w);render();root.querySelector('[data-today-action="favorite"]')?.focus({preventScroll:true});return;}
    window.SHANGHAI_PHONICS_DECK?.stop();
    if(cmd==="edit"){d.editing=true;d.lastResult=null;}
    if(cmd==="start"){
      d.planned=true;d.editing=false;d.lastActive=true;
    }
    if(cmd==="remove-book")d.book=d.book.filter(x=>canon(x.word)!==b.dataset.word||known(d.checks,b.dataset.word));
    if(cmd==="more-review"){fillReview(d,dayKey(),true);d.phase="review";d.lastResult=null;}
    if(cmd==="familiar"||cmd==="unfamiliar")grade(d,cmd==="familiar",true);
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
    if(cmd==="follow-done"){const position=root.querySelector("#today-position input")?.value.trim();d.follow={...d.follow,unit:d.unit,position,done:true};d.lastResult=null;}
    save();render();
    if(cmd==="recall")root.querySelector("#today-answer input")?.focus({preventScroll:true});
    if(["start","edit","familiar","unfamiliar","forgot","follow-done","grammar-choice","more-review"].includes(cmd)){window.scrollTo(0,0);(root.querySelector("#today-stage-title")||root.querySelector(".today-plan h2"))?.focus({preventScroll:true});}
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
    if(e.target.id!=="today-book-add"&&e.target.id!=="today-position"){window.scrollTo(0,0);root.querySelector("#today-stage-title")?.focus({preventScroll:true});}
  });

  window.SHANGHAI_STUDY_TODAY={show:render,registerFavorites,brief(){
    const d=today(),n=order.filter(x=>done(d,x)).length;
    return {done:n,started:Boolean(d.planned),remaining:order.find(x=>!done(d,x)),unit:unitsBy.get(d.unit)?.label};
  }};
})();
