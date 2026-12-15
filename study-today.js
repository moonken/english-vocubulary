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
  data.days||={};data.words||={};data.cursor||={};data.favorites||={};data.appendixCursor||=0;data.sentenceCursor||={};
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
  const times={"6a":["22:30","22:57","28:57","25:42","25:34","26:38"],"6b":["26:09","25:26","25:38","25:26","26:57","30:14"]};
  // Printed Reading pages checked against the two Shanghai Education Press contents pages.
  // https://www.yeyulingfeng.com/wendang/91533163.html
  // https://www.yeyulingfeng.com/wendang/91248545.html
  const readings={
    "6a":[[18,"A school day"],[32,"Family duties"],[46,"Food for love"],[60,"Sports fun"],[74,"A day on the farm"],[88,"Young travellers"]],
    "6b":[[8,"Accepting differences"],[22,"A rule story"],[36,"Festival celebrations"],[50,"Extreme weather"],[64,"A green city"],[78,"Great storytellers"]]
  };
  const books=window.TEXTBOOK_WORDS;
  const units=books.flatMap(b=>b.units.map((u,i)=>({
    id:b.id+"-"+(i+1),volume:b.id,n:i+1,label:(b.id==="6a"?"六上":"六下")+" Unit "+(i+1),title:u.title,
    rows:u.rows.map((r,j)=>({word:r[0],meaning:r[1]||"",alt:r[2],unit:b.id+"-"+(i+1),index:j})),
    url:"https://www.bilibili.com/video/"+(b.id==="6a"?"BV15x1eBYEez":"BV1Ww1aB3ErR")+"/?p="+(i+(b.id==="6a"?2:1)),
    duration:times[b.id][i],reading:readings[b.id][i]
  })));
  const unitsBy=new Map(units.map(u=>[u.id,u]));
  const order=["review","book","teacher","grammar","appendix","sentence","follow"];
  const labels={review:"到期复习",book:"课本生词",teacher:"老师指定的词",grammar:"一个语法点",appendix:"附录小练习",sentence:"每日两句",follow:"B 站课文跟读"};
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
  function sentenceState(d){
    const previous=d.sentence;
    if(previous?.complete||previous?.unit===d.unit)return previous;
    d.sentenceByUnit||={};
    if(previous?.unit)d.sentenceByUnit[previous.unit]=previous;
    return d.sentence=d.sentenceByUnit[d.unit]||{unit:d.unit,index:data.sentenceCursor[d.unit]||0,said:false,draft:""};
  }
  function sentenceLesson(d){
    const st=sentenceState(d);
    const lessons=window.SHANGHAI_DAILY_SENTENCES[st.unit||d.unit];
    return lessons[(st.index||0)%lessons.length];
  }
  function sentenceCard(d){
    const st=sentenceState(d),[scene,spoken,spokenZh,cue,frame,model,modelZh]=sentenceLesson(d);
    const listen=(text,label)=>'<button type="button" class="button button-ghost sentence-button" data-hear-appendix="'+esc(text)+'" data-appendix-audio-label="'+label+'" aria-pressed="false">'+label+'</button>';
    const stage=["先说完整句","加一个细节","用在真实情境里"][(st.index||0)%3];
    const head='<span class="section-kicker">每日两句 · '+stage+'</span><h2 id="today-stage-title" tabindex="-1">'+esc(scene)+'</h2>';
    if(!st.said)return head+'<section class="today-word today-sentence"><h3>1 / 2　先说一句</h3>'
      +'<p class="today-sentence-en" lang="en">'+esc(spoken)+'</p><p>'+esc(spokenZh)+'</p>'
      +'<div class="today-buttons">'+listen(spoken,"听示范")+'</div><p class="muted">听一遍，开口说一遍。也可以换一个词，说成自己的话。</p>'
      +'<div class="today-buttons">'+action("sentence-said","我说过了，去写一句",true)+'</div></section>';
    return head+'<section class="today-word today-sentence"><h3>2 / 2　再写一句</h3><p>'+esc(cue)+'</p>'
      +'<p class="today-sentence-frame" lang="en">'+esc(frame)+'</p>'
      +'<div class="today-picker today-write-example"><strong>例句</strong><p lang="en">'+esc(model)+'</p><p>'+esc(modelZh)+'</p>'+listen(model,"听例句")+'</div>'
      +'<label class="today-sentence-input">照着例句，写你自己的句子（也可以写在纸上）<textarea id="today-sentence-draft" maxlength="240" rows="2" lang="en" spellcheck="false">'+esc(st.draft)+'</textarea></label>'
      +'<p class="muted">检查一下：句首大写了吗？有动词和句末标点吗？你的句子不用和参考句一样。</p>'
      +'<div class="today-buttons">'+action("sentence-done","我写好了，继续",true)+action("sentence-back","回去再听一遍")+'</div></section>';
  }
  function today(){
    const date=dayKey();
    if(!unitsBy.has(data.preferredUnit)){
      const legacy=Object.keys(data.days).sort().reverse().map(k=>data.days[k]).find(p=>(p.planned||p.book?.length||p.follow?.position)&&unitsBy.has(p.unit));
      if(legacy)data.preferredUnit=legacy.unit;
    }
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
        if(prev.sentence&&!prev.sentence.complete&&prev.sentence.unit===d.unit)d.sentence={...prev.sentence};
        if(prev.follow?.position)d.follow={position:prev.follow.position,unit:prev.follow.unit||prev.unit};
        if(order.includes(prev.phase)&&prev.lastActive!==false){
          // Resume unfinished assigned work, without treating a new day as a completed old task.
          const still=prev.phase==="book"?d.book.length:prev.phase==="teacher"?d.carryTeacher.length:prev.phase==="grammar"?Boolean(d.grammar.id):prev.phase==="appendix"?Boolean(d.appendix):prev.phase==="sentence"?Boolean(d.sentence):prev.phase==="follow"?!prev.follow?.done:(prev.review||[]).some(w=>!known(prev.checks,canon(w.word)));
          if(still)d.phase=prev.phase;
        }
        for(const [k,v] of Object.entries(prev.seen||{}))if(!known(prev.checks,k))d.seen[k]=v;
      }
      if(unitsBy.has(data.preferredUnit))d.unit=data.preferredUnit;
      data.days[date]=d;
      for(const old of Object.keys(data.days).sort().slice(0,-45))delete data.days[old];
    }
    d.appendix||={sequence:data.appendixCursor};
    // An in-flight or submitted quiz from the previous release should remain where it was.
    if(!d.sentence&&d.postQuiz)d.sentence={unit:d.unit,index:0,complete:true,legacy:true};
    sentenceState(d);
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
    if(phase==="sentence")return Boolean(d.sentence?.complete);
    if(phase==="follow")return Boolean(d.follow.done);
    const [good,total]=count(d,phase);
    return (phase==="review"||total>0||d.planned)&&good===total;
  }
  const action=(id,label,primary=false,more="")=>'<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-today-action="'+id+'" '+more+'>'+label+'</button>';
  const go=(to,text)=>'<button type="button" class="button button-ghost" data-nav="'+to+'">'+text+'</button>';
  const status=' <p class="today-audio muted" role="status"></p>';
  const hasUnit=d=>unitsBy.has(data.preferredUnit)||Boolean(d.planned);
  function unitPicker(d){return '<label class="today-select today-unit-choice">你们学到哪一单元？<select id="today-unit" required><option value="" disabled '+(!hasUnit(d)?"selected":"")+'>选课本单元</option>'+["6a","6b"].map(v=>'<optgroup label="'+(v==="6a"?"六年级上册":"六年级下册")+'">'+units.filter(u=>u.volume===v).map(u=>'<option value="'+u.id+'" '+(hasUnit(d)&&d.unit===u.id?"selected":"")+'>'+esc(u.label+" · "+u.title)+'</option>').join("")+'</optgroup>').join("")+'</select></label>';}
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
  function suggestedWords(d){
    if(!hasUnit(d)||d.planned||d.skipBook||d.book.length)return [];
    const {u,next}=labelCourse(d);
    return unique(u.rows.slice(next,next+3));
  }
  function bookPicker(d){
    const {u,last,next}=labelCourse(d);
    const chosen=new Map(d.book.map(w=>[canon(w.word),w]));
    const q=bookSearch.trim().toLowerCase();
    return '<details id="today-book-picker" class="today-picker" '+(manualWords?"open":"")+'><summary>按课堂进度自选</summary>'
      +'<p class="muted">'+(Number.isInteger(last)?'上次练到 '+esc(u.rows[last]?.word||"")+"。":"从今天课堂学到的部分开始。")+(next<u.rows.length?' 可从 '+esc(u.rows[next].word)+' 接着选。':' 这个单元已经练到词表末尾。')+'</p>'
      +'<form id="today-book-add" class="today-range"><label>从哪个词开始<select name="from">'+u.rows.map((w,i)=>'<option value="'+(i+1)+'" '+(i===Math.min(next,u.rows.length-1)?"selected":"")+'>'+esc(w.word)+'</option>').join("")+'</select></label><label>要背几个<input name="amount" type="number" min="1" max="'+u.rows.length+'" value="'+Math.min(3,Math.max(u.rows.length-next,1))+'" required></label><button type="submit" class="button button-ghost">加入这一段</button></form>'
      +'<label class="today-select">单独找词<input id="today-book-search" type="search" value="'+esc(bookSearch)+'" placeholder="搜英文或中文"></label>'
      +(d.book.length?'<p class="today-selection-summary">已选 '+d.book.length+' 个：'+d.book.slice(0,6).map(w=>esc(w.word)).join("、")+(d.book.length>6?" 等":"")+'</p>':'<p class="today-selection-summary">还没手动选词。勾选下方单词即可加入。</p>')
      +'<p class="muted" id="today-book-empty" '+(u.rows.some(w=>w.word.toLowerCase().includes(q)||w.meaning.toLowerCase().includes(q))?"hidden":"")+'>本单元没有找到这个词。</p>'
      +'<ul class="today-words">'+u.rows.map(w=>{
        const k=canon(w.word),checked=chosen.has(k);
        return '<li '+((w.word.toLowerCase().includes(q)||w.meaning.toLowerCase().includes(q))?"":"hidden")+'><label><input type="checkbox" data-today-pick="'+w.index+'" '+(checked?"checked":"")+' '+(checked&&known(d.checks,k)?"disabled":"")+'><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></label></li>';
      }).join("")+'</ul>'
      +(d.book.some(w=>w.unit!==u.id)?'<p class="muted">其他单元选过的词</p><ul class="today-selected">'+d.book.filter(w=>w.unit!==u.id).map(w=>'<li>'+esc(w.word)+(!known(d.checks,canon(w.word))?action("remove-book","移除",false,'data-word="'+esc(canon(w.word))+'"'):"")+'</li>').join("")+'</ul>':"")+'</details>';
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
    const [page,section]=u.reading;
    return '<h2 id="today-stage-title" tabindex="-1">跟读两句就好</h2><div class="today-follow"><b>'+esc(u.label+" · "+u.title)+'</b><ol class="today-follow-steps"><li>翻到课本 <strong>第 '+page+' 页 · '+esc(section)+'</strong>，在视频里找到同一页。老师指定了别的页，就跟读老师指定的那页。</li><li>先听开头两句，再跟读一遍，读完就停。</li></ol>'
      +(follow.position?'<p class="today-follow-bookmark">上次记到（可接着读两句）：'+esc(follow.position)+'</p>':"")
      +'<div class="today-buttons">'
      +'<a class="button button-primary" href="'+u.url+'" target="_blank" rel="noopener noreferrer">去 B 站听这一课 ↗</a>'
      +(follow.done?action("next-stage","下一项"):action("follow-done","我已跟读完"))+'</div>'
      +'<form class="today-range" id="today-position"><label>可选：记下跟读位置<input type="text" name="position" maxlength="70" value="'+esc(follow.position||"")+'" placeholder="例如 06:20 或课本第 58 页"></label><button type="submit" class="button button-ghost">记到这里</button></form></div>';
  }
  let adjusting=false,manualWords=false,bookSearch="";
  function renderPlan(d){
    const {t}=exerciseState(d),u=unitsBy.get(d.unit);
    const confirmed=hasUnit(d), words=suggestedWords(d), book=d.book.length?d.book:words;
    const selected=book.slice(0,3).map(w=>esc(w.word)).join("、")+(book.length>3?"…":"");
    const tasks=[d.review.length?d.review.length+" 个复习词":"",book.length?book.length+" 个课本词":"",d.teacher.length?d.teacher.length+" 个作业词":"","1 道语法题","1 道附录题","说写各 1 句","跟读 2 句","小测"].filter(Boolean).join(" · ");
    const due=d.review.length+' 个旧词'+(d.extraDue?'（其余 '+d.extraDue+' 个留在复习队列）':'');
    return '<section class="panel today-plan today-quick-plan">'+go("dashboard","← 回首页")
      +'<h2>'+(!confirmed?"第一次来？选一下课本单元":"今天就学这些")+'</h2>'+unitPicker(d)
      +(!confirmed?'<p class="muted">选一次就好，以后会记住。选好后就能开始。</p>':
         '<div class="today-quick-preview"><strong>今天的安排</strong><p>'+esc(tasks)+'</p>'
         +(selected?'<small>'+(words.length?"建议课本词：":"已选课本词：")+selected+'</small>':"")
         +'<div class="today-pick-shortcuts">'+action("open-book-picker","选课本词")+go("assignment",d.teacher.length?"改老师词单":"选老师词")+'</div></div>'
         +'<div class="today-plan-start">'+action("start",d.planned?"继续学习":"按这个计划开始",true)+'</div>')
      +'<details id="today-plan-custom" '+(adjusting?"open":"")+'><summary>调整计划</summary>'
      +'<div class="today-plan-line"><b>1 · 到期复习</b><span>'+due+'</span></div>'
      +(confirmed?'<div class="today-plan-line"><b>2 · 课本生词</b><span>'+book.length+' 个词</span><div class="today-plan-setting">'+bookPicker(d)
         +(!d.book.length?(d.skipBook?action("restore-book","带上建议的课本词"):words.length?action("skip-book","今天不加课本词"):""):"")+'</div></div>':"")
      +'<div class="today-plan-line"><b>3 · 老师词单</b><span>'+d.teacher.length+' 个词</span><div class="today-plan-setting">'+(d.teacher.length?'<p class="today-teacher-preview">'+d.teacher.slice(0,8).map(w=>esc(w.word)).join("、")+(d.teacher.length>8?"…":"")+'</p>':"")
      +(!confirmed?go("assignment","去选老师布置的词"):"")+'</div></div>'
      +(confirmed?'<div class="today-plan-line"><b>4 · 语法</b><select aria-label="今天的语法点" id="today-grammar">'+grammar.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===t?.id?"selected":"")+'>'+esc(x.title)+'</option>').join("")+'</select></div>'
      +'<div class="today-plan-line"><b>5 · 附录小练习</b><span>'+esc(appendixCardFor(d).title)+' · 1 题</span></div>'
      +'<div class="today-plan-line"><b>6 · 每日两句</b><span>'+esc(sentenceLesson(d)[0])+' · 一说一写</span></div>'
      +'<div class="today-plan-line"><b>7 · B 站跟读</b><span>'+esc(u?.label||"")+' · 跟课本单元走</span></div>':"")+'</details></section>';
  }
  function keepPlanDetails(){
    adjusting=Boolean(root.querySelector("#today-plan-custom")?.open);
    manualWords=Boolean(root.querySelector("#today-plan-custom .today-picker")?.open);
  }
  const navLabels={review:"复习",book:"课本",teacher:"作业",grammar:"语法",appendix:"附录",sentence:"两句",follow:"跟读",quiz:"小测"};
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
    const n=[...keys].filter(k=>known(d.checks,k)).length+Number(done(d,"grammar"))+Number(done(d,"appendix"))+Number(done(d,"sentence"))+Number(done(d,"follow"));
    const total=inQuiz?z.deck.length:keys.size+order.length-wordsPhase.size;
    const position=inQuiz?Math.min(z.index+1,total):Math.min(n+1,total);
    const header='<header class="study-header today-focus-header">'+action("edit","← 返回计划")+'<div class="study-round"><div class="study-title"><strong>'+(inQuiz?"今日小测":"今日学习计划")+'</strong><span>'+position+' / '+total+'</span></div><div class="study-progress" role="progressbar" aria-label="当前进度" aria-valuemin="1" aria-valuemax="'+total+'" aria-valuenow="'+position+'"><i style="width:'+100*position/total+'%"></i></div></div>'
      +(showingWord?action("favorite",state.wordbook.includes(detailId(w))?"✓ 已收藏":"＋ 生词本",false,'aria-pressed="'+state.wordbook.includes(detailId(w))+'"'):"<span></span>")+'</header>';
    const last=d.lastResult;
    const feedback=!inQuiz&&!peek&&last?'<p class="today-focus-feedback" role="status">'+(last.grammar?"语法答对了！":'<b lang="en">'+esc(last.word)+'</b> · '+(last.right?(last.self?"已标记认识":"答对了")+(last.due?"，下次复习 "+esc(last.due):""):"明天再复习"))+'</p>':"";
    const peekContent=peek?'<h2 id="today-stage-title" tabindex="-1">'+labels[peek]+'</h2><p>'+(wordsPhase.has(peek)&&!stageList(d,peek).length?"今天没有安排这一项。":"这项已经做完了。")+'</p><div class="today-buttons">'+action("resume",all?"回今日小测":"继续今天的学习",true)+(peek==="review"&&d.extraDue?action("more-review","再复习一小批"):"")+'</div>':"";
    root.innerHTML=header+taskNavigation(d,phase)+(!inQuiz?'<p class="today-stage-label">'+labels[phase]+'</p>':"")+feedback
      +(peek||inQuiz?'<section class="panel study-main today-single">'+(peek?peekContent:postQuizCard(d))+'</section>'
      :wordsPhase.has(d.phase)?studyWord(d):'<section class="panel study-main today-single">'+(d.phase==="grammar"?grammarCard(d):d.phase==="appendix"?appendixCard(d):d.phase==="sentence"?sentenceCard(d):followCard(d))+'</section>');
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
    keepPlanDetails();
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
    if(cmd==="open-book-picker"){
      adjusting=manualWords=true;render();
      const picker=root.querySelector("#today-book-picker");picker?.querySelector("summary")?.focus();
      return;
    }
    if(cmd==="skip-book"||cmd==="restore-book")d.skipBook=cmd==="skip-book";
    if(cmd==="quiz-answer"||cmd==="quiz-forgot")postQuizAnswer(d,cmd==="quiz-forgot"?"":d.postQuiz?.deck[d.postQuiz.index]?.options?.[Number(b.dataset.opt)]);
    if(cmd==="quiz-next"&&d.postQuiz?.responses[d.postQuiz.index]&&allLearned(d)){
      if(d.postQuiz.index+1>=d.postQuiz.deck.length)d.postQuiz.complete=true;
      else d.postQuiz.index++;
    }
    if(cmd==="start"){
      if(!hasUnit(d))return;
      if(!d.planned)addWords(d,suggestedWords(d));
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
    if(d.phase==="sentence"&&!done(d,"sentence")){
      const st=sentenceState(d);
      if(cmd==="sentence-said")st.said=true;
      if(cmd==="sentence-back")st.said=false;
      if(cmd==="sentence-done"&&st.said){
        st.complete=true;
        data.sentenceCursor[st.unit]=Math.max(data.sentenceCursor[st.unit]||0,st.index+1);
        d.lastResult=null;
      }
    }
    if(cmd==="follow-done"){const position=root.querySelector("#today-position input")?.value.trim();d.follow={...d.follow,unit:d.unit,position,done:true};d.lastResult=null;}
    save();render();
    if(cmd==="recall")root.querySelector("#today-answer input")?.focus({preventScroll:true});
    if(["start","edit","familiar","unfamiliar","forgot","follow-done","grammar-choice","appendix-answer","appendix-forgot","appendix-next","sentence-said","sentence-back","sentence-done","more-review","jump","resume","quiz-answer","quiz-forgot","quiz-next"].includes(cmd)){window.scrollTo(0,0);(root.querySelector("#today-stage-title")||root.querySelector(".today-plan h2"))?.focus({preventScroll:true});}
  }
  root.addEventListener("click",handleClick);
  root.addEventListener("input",e=>{
    if(e.target.id==="today-book-search"){
      bookSearch=e.target.value;
      const query=bookSearch.trim().toLowerCase();
      const {u}=labelCourse(data.days[dayKey()]);
      let found=0;
      for(const box of root.querySelectorAll("[data-today-pick]")){
        const w=u.rows[Number(box.dataset.todayPick)];if(!w)continue;
        const match=w.word.toLowerCase().includes(query)||w.meaning.toLowerCase().includes(query);
        box.closest("li").hidden=!match;if(match)found++;
      }
      root.querySelector("#today-book-empty").hidden=Boolean(found);
      return;
    }
    if(e.target.id!=="today-sentence-draft")return;
    const d=today(),st=sentenceState(d);
    if(!st.complete){st.draft=e.target.value.slice(0,240);save();}
  });
  root.addEventListener("change",e=>{
    keepPlanDetails();
    const el=e.target,d=today();
    if(el.id==="today-unit"&&unitsBy.has(el.value)){
      data.preferredUnit=el.value;
      if(d.unit!==el.value){
        d.followByUnit||={};if(d.follow.unit===d.unit)d.followByUnit[d.unit]=d.follow;
        bookSearch="";d.unit=el.value;d.follow=d.followByUnit[d.unit]||{};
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
    keepPlanDetails();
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
