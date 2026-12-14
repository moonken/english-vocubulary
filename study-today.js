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
  data.days||={};data.words||={};data.cursor||={};data.favorites||={};data.appendixCursor||=0;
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
  const order=["review","book","teacher","grammar","appendix","follow"];
  const labels={review:"到期复习",book:"课本生词",teacher:"老师指定的词",grammar:"一个语法点",appendix:"附录小练习",follow:"B 站课文跟读"};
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
  // One short question from the existing appendix, rotating among all eight topics.
  const reference=window.SHANGHAI_APPENDIX_DATA;
  const choice=(prompt,answer,candidates,spoken,note,example,exampleZh)=>({
    prompt,answers:[answer],options:[answer,...new Set(candidates.filter(x=>x!==answer))].slice(0,3),spoken,note,example,exampleZh
  });
  const topicDecks=[
    {title:"不规则动词",items:["go","see","take","eat","write","give","swim","choose","buy","find","bring","read"].flatMap((verb,i)=>{
      const rows=reference.verbs.flatMap(g=>g.rows),r=rows.find(x=>x.base===verb&&x.participle.length);
      if(!r)return [];
      const field=i%2?"participle":"past",kind=i%2?"过去分词":"过去式";
      const others=rows.filter(x=>x.participle.length&&x.base!==r.base).flatMap(x=>x[field]).filter(x=>!r[field].includes(x));
      return [choice(r.base+"（"+r.zh+"）的"+kind+"是？",r[field][0],[r.base,...others.slice(i,i+3)].filter(x=>!r[field].includes(x)),r.speech?.[i%2?2:1]||r[field][0],r.note||"原形 "+r.base+" → 过去式 "+r.past.join(" / ")+" → 过去分词 "+r.participle.join(" / "))];
    })},
    {title:"代词",items:reference.pronounExamples.map(([kind,hint,prompt,answer,note])=>({prompt,hint,answers:[answer],note,spoken:prompt.replace("___",prompt.startsWith("___")?answer[0].toUpperCase()+answer.slice(1):answer)}))},
    {title:"数字与分数",items:[
      ...["1","2","3","5","8","9","12","20","21","30"].flatMap(num=>{
        const row=reference.numbers.find(x=>x[0]===num);
        if(!row)return [];
        return [choice(row[2]+" 用英文怎么写？",row[3],[row[1],...reference.numbers.map(r=>r[3]).slice(2,5)],row[3],row[4]||"序数词用来表示顺序。")];
      }),
      ...reference.fractions.map(([prompt,answers,note])=>({prompt:"分数 "+prompt+" 怎么读？",hint:"填一种英文读法即可。",answers,note,spoken:answers[0],allowSpaces:true}))
    ]},
    ...reference.themes.map(t=>{
      const rows=t.groups.flatMap(g=>g.rows), abbreviation=t.id==="abbreviations";
      return {title:t.title,items:rows.map((row,i)=>{
        // Keep the choice direction consistent: Chinese cue → English name/abbreviation.
        const cue=row.cells[abbreviation?2:1],ans=row.cells[0];
        const alternatives=rows.slice(i+1).concat(rows.slice(0,i)).filter(x=>x.cells[abbreviation?2:1]!==cue).map(x=>x.cells[0]);
        return choice(cue+" 对应的英文"+(abbreviation?"缩写":"名称")+"是？",ans,alternatives,row.speech?.[0]||ans,row.note||(abbreviation?row.cells[1]:t.id==="calendar"?t.description:""),row.exampleSpeech||row.example,row.exampleZh);
      })};
    })
  ].filter(t=>t.items.length);
  function appendixCardFor(d){
    const index=d.appendix?.sequence??data.appendixCursor;
    const topic=topicDecks[index%topicDecks.length], turn=Math.floor(index/topicDecks.length);
    const q=topic.items[turn%topic.items.length];
    const offset=q.options?index%q.options.length:0;
    return {...q,title:topic.title,options:q.options?.slice(offset).concat(q.options.slice(0,offset))};
  }
  function appendixCard(d){
    const q=appendixCardFor(d),result=d.appendix.response;
    const answer=q.answers.join(" / ");
    const options=q.options?'<div class="today-choices">'+q.options.map((x,i)=>action("appendix-answer",esc(x),false,'data-opt="'+i+'"')).join("")+'</div>'
      :'<form id="today-appendix-answer" class="today-range"><label>写出英文<input name="answer" required lang="en" autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="button button-primary" type="submit">检查答案</button></form>';
    return '<h2 id="today-stage-title" tabindex="-1">'+esc(q.title)+'</h2><div class="today-word"><h3>'+esc(q.prompt)+'</h3>'
      +(q.hint?'<p class="muted">'+esc(q.hint)+'</p>':"")
      +(result?'<p class="today-feedback" role="status">'+(result.right?"答对了！":"看看参考答案：")+' <b lang="en">'+esc(answer)+'</b></p>'
        +(q.note?'<p>'+esc(q.note)+'</p>':"")+(q.example?'<p lang="en">'+esc(q.example)+'</p><p>'+esc(q.exampleZh)+'</p>':"")
        +'<div class="today-buttons">'+action("audio","听发音",false,'data-text="'+esc(q.spoken)+'"')
        +(q.example?action("audio","听例句",false,'data-text="'+esc(q.example)+'"'):"")+action("appendix-next","继续",true)+'</div>'+status
        :options+'<div class="today-buttons">'+action("appendix-forgot","还不会，看看答案")+'</div>')+'</div>';
  }
  function appendixAnswer(d,answer){
    if(d.appendix.response)return;
    const q=appendixCardFor(d);
    const normal=text=>q.allowSpaces?canon(text).replace(/-/g," "):canon(text);
    d.appendix.response={right:q.answers.some(x=>normal(x)===normal(answer))};
  }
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
        if(prev.appendix&&!prev.appendix.complete)d.appendix={...prev.appendix};
        if(!prev.follow?.done&&prev.follow?.position)d.follow={position:prev.follow.position,unit:prev.follow.unit||prev.unit};
        if(order.includes(prev.phase)&&prev.lastActive!==false){
          // Resume unfinished assigned work, without treating a new day as a completed old task.
          const still=prev.phase==="book"?d.book.length:prev.phase==="teacher"?d.carryTeacher.length:prev.phase==="grammar"?Boolean(d.grammar.id):prev.phase==="appendix"?Boolean(d.appendix):prev.phase==="follow"?!prev.follow?.done:(prev.review||[]).some(w=>!known(prev.checks,canon(w.word)));
          if(still)d.phase=prev.phase;
        }
        for(const [k,v] of Object.entries(prev.seen||{}))if(!known(prev.checks,k))d.seen[k]=v;
      }else{
        const id=lesson().unit;if(unitsBy.has(id))d.unit=id;
      }
      data.days[date]=d;
      for(const old of Object.keys(data.days).sort().slice(0,-45))delete data.days[old];
    }
    d.appendix||={sequence:data.appendixCursor};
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
    if(phase==="appendix")return Boolean(d.appendix.complete);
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
    const recommend=u.rows.slice(next,next+3).filter(w=>!chosen.has(canon(w.word)));
    return unitPicker(d)+(!d.book.length&&recommend.length?'<div class="today-suggestion"><span>接着学：'+recommend.map(w=>esc(w.word)).join("、")+'</span>'+action("recommend","选这 '+recommend.length+' 个")+'</div>':"")+'<details class="today-picker"><summary>按课堂进度自选</summary>'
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
      +'<div class="today-plan-line"><b>5 · 附录小练习</b><span>'+esc(appendixCardFor(d).title)+' · 1 题</span></div>'
      +'<div class="today-plan-line"><b>6 · B 站跟读</b><span>'+esc(u?.label||"")+' · 跟课本单元走</span></div>'
      +'<p class="muted today-quiz-hint">学完自动进入小测。</p><div class="today-plan-start">'+action("start",d.planned?"继续学习":"开始学习",true)+(!d.book.length||!d.teacher.length?'<small>没选词的项目这次会跳过。</small>':"")+'</div></section>';
  }
  const navLabels={review:"复习",book:"课本",teacher:"作业",grammar:"语法",appendix:"附录",follow:"跟读",quiz:"小测"};
  let peek=null;
  const allLearned=d=>order.every(x=>done(d,x));
  function taskNavigation(d,phase){
    return '<nav class="today-task-nav" aria-label="学习任务">'+[...order,"quiz"].map((x,i)=>{
      const empty=wordsPhase.has(x)&&!stageList(d,x).length;
      const finished=x==="quiz"?d.postQuiz?.complete:done(d,x);
      const stateText=x===phase?"当前":empty?"未安排":finished?"已完成":x==="quiz"?"学完解锁":"待学习";
      return '<button type="button" data-today-action="jump" data-stage="'+x+'" '+(x===phase?'aria-current="step" ':"")+(x==="quiz"&&!allLearned(d)?"disabled ":"")+'><b>'+(i+1)+' '+navLabels[x]+'</b><small>'+stateText+'</small></button>';
    }).join("")+'</nav>';
  }
  function createPostQuiz(d){
    const picked=unique([...d.book,...d.teacher,...d.review]).filter(w=>known(d.checks,canon(w.word)));
    picked.sort((a,b)=>Number(!!d.checks[canon(a.word)].right)-Number(!!d.checks[canon(b.word)].right));
    const {t,q}=exerciseState(d), next=t?.questions?.[((d.grammar.index||0)+1)%t.questions.length]||q;
    const aq=appendixCardFor(d);
    const signature=JSON.stringify([picked.map(w=>canon(w.word)),t?.id,d.grammar.index||0,d.appendix.sequence]);
    if(d.postQuiz?.signature===signature)return d.postQuiz;
    const deck=picked.slice(0,3).map(w=>{
      const variants=Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[];
      return {category:"词汇",prompt:w.meaning||"听发音，写出英文",sound:w.word,answers:[w.word,...variants,w.word.replace(/\s*\([^)]*\)/g,"").trim()].filter(Boolean)};
    });
    if(next)deck.push({category:"语法",prompt:next.prompt,options:next.options,answers:next.answers,note:next.explanation});
    deck.push({category:"附录 · "+aq.title,prompt:aq.prompt,hint:aq.hint,answers:aq.answers,allowSpaces:aq.allowSpaces,note:aq.note});
    d.postQuiz={signature,deck,index:0,responses:[],complete:false};
    save();
    return d.postQuiz;
  }
  function postQuizCard(d){
    const z=d.postQuiz,q=z.deck[z.index],r=z.responses[z.index];
    if(z.complete){
      const right=z.responses.filter(r=>r.right).length;
      const missed=z.deck.filter((x,i)=>!z.responses[i]?.right);
      return '<h2 id="today-stage-title" tabindex="-1">今天的计划做完了</h2><p>小测答对 <b>'+right+' / '+z.deck.length+'</b> 题。'+(missed.length?" 下面这几题可以再看一眼。":" 明天接着学。")+'</p>'
        +(missed.length?'<ul class="today-quiz-misses">'+missed.map(x=>'<li><span>'+esc(x.prompt)+'</span> <b lang="en">'+esc(x.answers[0])+'</b></li>').join("")+'</ul>':"")
        +'<div class="today-buttons">'+go("dashboard","回首页")+(d.extraDue?action("more-review","再复习一小批"):"")+'</div>';
    }
    const options=q.options?'<div class="today-choices">'+q.options.map((choice,i)=>action("quiz-answer",esc(choice),false,'data-opt="'+i+'"')).join("")+'</div>'
     :'<form class="today-range" id="today-quiz-answer"><label>写出英文<input name="answer" lang="en" required autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="button button-primary" type="submit">检查答案</button></form>';
    return '<h2 id="today-stage-title" tabindex="-1">今日小测</h2><p class="muted">'+esc(q.category)+(z.index===0?" · 用刚学的内容试一试":"")+'</p><div class="today-word"><h3>'+esc(q.prompt)+'</h3>'+(q.hint?'<p>'+esc(q.hint)+'</p>':"")
     +(r?'<p class="today-feedback" role="status">'+(r.right?"答对了！":"参考答案：")+' <b lang="en">'+esc(q.answers[0])+'</b></p>'+(q.note?'<p>'+esc(q.note)+'</p>':"")+'<div class="today-buttons">'+action("quiz-next",z.index+1<z.deck.length?"下一题":"看结果",true)+'</div>'
       :(q.sound?'<div class="today-buttons">'+action("audio","♪ 听发音",false,'data-text="'+esc(q.sound)+'"')+'</div>':"")+options+'<div class="today-buttons">'+action("quiz-forgot","这题不会")+'</div>'+status)+'</div>';
  }
  function postQuizAnswer(d,input){
    const z=d.postQuiz,q=z?.deck[z.index];
    if(!z||z.complete||!q||z.responses[z.index]||!allLearned(d))return;
    const normal=text=>q.allowSpaces?canon(text).replace(/-/g," "):canon(text);
    z.responses[z.index]={right:q.answers.some(x=>normal(x)===normal(input))};
  }
  function render(){
    const d=today();
    const active=d.planned&&!d.editing;
    root.closest(".view").classList.toggle("today-focus",Boolean(active));
    if(!active){root.innerHTML=renderPlan(d);return;}
    if(done(d,d.phase))nextStage(d);
    const all=allLearned(d);
    const z=all?createPostQuiz(d):null;
    const phase=peek||(all?"quiz":d.phase),inQuiz=phase==="quiz";
    const w=!peek&&!inQuiz&&wordsPhase.has(d.phase)?focusWord(d):null;
    const showingWord=w&&d.phase!=="review"&&!known(d.seen,canon(w.word))?.recall;
    const keys=new Set([...d.review,...d.book,...d.teacher].map(x=>canon(x.word)));
    const n=[...keys].filter(k=>known(d.checks,k)).length+Number(done(d,"grammar"))+Number(done(d,"appendix"))+Number(done(d,"follow"));
    const total=inQuiz?z.deck.length:keys.size+3;
    const position=inQuiz?Math.min(z.index+1,total):Math.min(n+1,total);
    const header='<header class="study-header today-focus-header">'+action("edit","← 返回计划")+'<div class="study-round"><div class="study-title"><strong>'+(inQuiz?"今日小测":"今日学习计划")+'</strong><span>'+position+' / '+total+'</span></div><div class="study-progress" role="progressbar" aria-label="当前进度" aria-valuemin="1" aria-valuemax="'+total+'" aria-valuenow="'+position+'"><i style="width:'+100*position/total+'%"></i></div></div>'
      +(showingWord?action("favorite",state.wordbook.includes(detailId(w))?"✓ 已收藏":"＋ 生词本",false,'aria-pressed="'+state.wordbook.includes(detailId(w))+'"'):"<span></span>")+'</header>';
    const last=d.lastResult;
    const feedback=!inQuiz&&!peek&&last?'<p class="today-focus-feedback" role="status">'+(last.grammar?"语法答对了！":'<b lang="en">'+esc(last.word)+'</b> · '+(last.right?(last.self?"已标记认识":"答对了")+(last.due?"，下次复习 "+esc(last.due):""):"明天再复习"))+'</p>':"";
    const peekContent=peek?'<h2 id="today-stage-title" tabindex="-1">'+labels[peek]+'</h2><p>'+(wordsPhase.has(peek)&&!stageList(d,peek).length?"今天没有安排这一项。":"这项已经做完了。")+'</p><div class="today-buttons">'+action("resume",all?"回今日小测":"继续今天的学习",true)+(peek==="review"&&d.extraDue?action("more-review","再复习一小批"):"")+'</div>':"";
    root.innerHTML=header+taskNavigation(d,phase)+(!inQuiz?'<p class="today-stage-label">'+labels[phase]+'</p>':"")+feedback
      +(peek||inQuiz?'<section class="panel study-main today-single">'+(peek?peekContent:postQuizCard(d))+'</section>'
      :wordsPhase.has(d.phase)?studyWord(d):'<section class="panel study-main today-single">'+(d.phase==="grammar"?grammarCard(d):d.phase==="appendix"?appendixCard(d):followCard(d))+'</section>');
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
    if(cmd==="edit"){d.editing=true;d.lastResult=null;peek=null;}
    if(cmd==="resume")peek=null;
    if(cmd==="jump"){
      const target=b.dataset.stage;
      if(target==="quiz"&&allLearned(d))peek=null;
      else if(order.includes(target)){
        peek=done(d,target)?target:null;
        if(!peek){d.phase=target;d.lastActive=true;d.lastResult=null;}
      }
    }
    if(cmd==="recommend"){
      const {u,next}=labelCourse(d);
      addWords(d,u.rows.slice(next,next+3));
    }
    if(cmd==="quiz-answer"||cmd==="quiz-forgot")postQuizAnswer(d,cmd==="quiz-forgot"?"":d.postQuiz?.deck[d.postQuiz.index]?.options?.[Number(b.dataset.opt)]);
    if(cmd==="quiz-next"&&d.postQuiz?.responses[d.postQuiz.index]&&allLearned(d)){
      if(d.postQuiz.index+1>=d.postQuiz.deck.length)d.postQuiz.complete=true;
      else d.postQuiz.index++;
    }
    if(cmd==="start"){
      d.planned=true;d.editing=false;d.lastActive=true;
    }
    if(cmd==="remove-book")d.book=d.book.filter(x=>canon(x.word)!==b.dataset.word||known(d.checks,b.dataset.word));
    if(cmd==="more-review"){peek=null;fillReview(d,dayKey(),true);d.phase="review";d.lastResult=null;}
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
    if(cmd==="appendix-answer"||cmd==="appendix-forgot")appendixAnswer(d,cmd==="appendix-forgot"?"":appendixCardFor(d).options?.[Number(b.dataset.opt)]);
    if(cmd==="appendix-next"&&d.appendix.response&&!d.appendix.complete){
      d.appendix.complete=true;
      data.appendixCursor=Math.max(data.appendixCursor,d.appendix.sequence+1);
      d.lastResult=null;
    }
    if(cmd==="follow-done"){const position=root.querySelector("#today-position input")?.value.trim();d.follow={...d.follow,unit:d.unit,position,done:true};d.lastResult=null;}
    save();render();
    if(cmd==="recall")root.querySelector("#today-answer input")?.focus({preventScroll:true});
    if(["start","edit","familiar","unfamiliar","forgot","follow-done","grammar-choice","appendix-answer","appendix-forgot","appendix-next","more-review","jump","resume","quiz-answer","quiz-forgot","quiz-next"].includes(cmd)){window.scrollTo(0,0);(root.querySelector("#today-stage-title")||root.querySelector(".today-plan h2"))?.focus({preventScroll:true});}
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
    } else if(e.target.id==="today-quiz-answer"){
      window.SHANGHAI_PHONICS_DECK?.stop();
      postQuizAnswer(d,f.get("answer"));
    } else if(e.target.id==="today-appendix-answer"){
      appendixAnswer(d,f.get("answer"));
    } else if(e.target.id==="today-position"){
      const position=String(f.get("position")||"").trim();
      d.follow={...d.follow,unit:d.unit,position};
    } else return;
    save();render();
    if(e.target.id!=="today-book-add"&&e.target.id!=="today-position"){window.scrollTo(0,0);root.querySelector("#today-stage-title")?.focus({preventScroll:true});}
  });

  window.SHANGHAI_STUDY_TODAY={show(){peek=null;render();},registerFavorites,brief(){
    const d=today(),n=order.filter(x=>done(d,x)).length;
    return {done:n+Number(Boolean(d.postQuiz?.complete&&n===order.length)),total:order.length+1,started:Boolean(d.planned),remaining:labels[order.find(x=>!done(d,x))]||"今日小测",unit:unitsBy.get(d.unit)?.label};
  }};
})();
