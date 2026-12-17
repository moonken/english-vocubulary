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
  // IDs listed in the public Douyin collection, in episode order. No video is embedded or rehosted.
  const mediaSeries={
    video:{name:"每日一练",collection:"语法口诀和大招",url:"https://www.douyin.com/collection/6923153816590223363/1",total:246,clips:[["6920572678986419468","英语介词里的「过」"],["6917019295306370307","一个英语小知识"],["6909227976240450819","英语时态梳理"],["6906867706344099084","坐公交用 in 还是 on？"],["6903130997701840132","in、on、at 怎么用"],["6897971814098586892","常用英文疑问词"],["6926670155124591883","everyday 和 every day"],["6930384726565932295","go to school 还是 go to the school？"],["6932606638616530189","在床上用 in 还是 on？"],["6944852681924152589","「开灯」用英语怎么说？"],["6949303647473896717","英文的「也」怎么说？"],["6951530901817920799","0.5 米用 meter 还是 meters？"]]},
    speaking:{name:"每日口语",collection:"每天学5句日常口语",url:"https://www.douyin.com/collection/6923155262186457100/1",total:8,clips:[["6908703111318113548","5 句日常口语"],["6898723795364744459","5 句日常口语"],["6854460272170618124","5 句日常口语"],["6930010683669007624","5 句日常口语"],["6931884065595395342","5 句日常口语"],["6940270349892259108","5 句日常口语"]]}
  };
  const mediaKinds=new Set(Object.keys(mediaSeries));
  data.mediaCursor||={};
  const order=["review","book","teacher","grammar","appendix","sentence","video","speaking","follow"];
  const labels={review:"到期复习",book:"课本生词",teacher:"老师指定的词",grammar:"一个语法点",appendix:"附录小练习",sentence:"每日两句",follow:"B 站课文跟读",video:"每日一练",speaking:"每日口语"};
  const wordsPhase=new Set(order.slice(0,3));
  const grammar=window.GRAMMAR_TOPICS||[];
  const gramBy=new Map(grammar.map(t=>[t.id,t]));
  const grammarSequence=[...grammar.filter(t=>t.level==="basic"),...grammar.filter(t=>t.level!=="basic")];
  // Keep proof of completed topics beyond the rolling daily history.
  const grammarDone=data.grammarDone&&typeof data.grammarDone==="object"&&!Array.isArray(data.grammarDone)?data.grammarDone:(data.grammarDone={});
  function recordGrammarTopic(g,date){
    if(g?.complete&&gramBy.has(g.id)&&(!grammarDone[g.id]||grammarDone[g.id]<date))grammarDone[g.id]=date;
  }
  function nextGrammarTopic(){
    return (grammarSequence.find(t=>!grammarDone[t.id])||
      grammarSequence.reduce((oldest,t)=>!oldest||grammarDone[t.id]<grammarDone[oldest.id]?t:oldest,null))?.id;
  }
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
    const t=gramBy.get(g.id||nextGrammarTopic());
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
  function sentenceRound(d){
    const st=sentenceState(d), row=sentenceLesson(d), id=st.said?1:0;
    const target=row[id?5:1], words=target.split(/\s+/u);
    st.tiles||={};
    const round=st.tiles[id]||=( {picks:[],result:"",hint:false} );
    round.picks=[...new Set(round.picks)].filter(i=>Number.isInteger(i)&&i>=0&&i<words.length);
    const bank=words.map((_,i)=>i);
    let seed=Array.from(target).reduce((h,c)=>(Math.imul(h,31)+c.codePointAt(0))>>>0,17);
    for(let i=bank.length-1;i>0;i--){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const j=seed%(i+1);[bank[i],bank[j]]=[bank[j],bank[i]];
    }
    if(bank.every((i,j)=>words[i]===words[j]))bank.push(bank.shift());
    return {st,row,id,target,words,round,bank};
  }
  function sentenceCard(d){
    const {row,id,target,words,round,bank}=sentenceRound(d);
    const [scene,,spokenZh,,frame,,modelZh]=row;
    const listen=(text,label)=>'<button type="button" class="button button-ghost sentence-button" data-hear-appendix="'+esc(text)+'" data-appendix-audio-label="'+label+'" aria-pressed="false">'+label+'</button>';
    const solved=round.result==="right", picked=new Set(round.picks), full=picked.size===words.length;
    const tile=(cmd,i)=>'<button type="button" class="sentence-tile" lang="en" data-today-action="'+cmd+'" data-tile="'+i+'"'
      +(cmd==="sentence-take"?(' aria-label="'+esc("移回词库："+words[i])+'"'):"")+'>'+esc(words[i])+'</button>';
    return '<span class="section-kicker">每日两句 · '+(id+1)+' / 2</span><h2 id="today-stage-title" tabindex="-1">'+esc(scene)+'</h2>'
      +'<section class="today-word today-sentence"><h3>'+(id?"再拼一句":"先拼一句，再跟读")+'</h3><p class="sentence-prompt">'+esc(id?modelZh:spokenZh)+'</p>'
      +'<div class="sentence-board" role="group" aria-label="已选单词">'
      +(solved?'<p class="today-sentence-en" lang="en">'+esc(target)+'</p>':round.picks.length?round.picks.map(i=>tile("sentence-take",i)).join(""):'<span class="muted">按顺序点词，把这句话拼出来。</span>')+'</div>'
      +(solved?'<p class="today-feedback" role="status">拼对了！听一遍，再跟读一遍。</p><div class="today-buttons">'+listen(target,"听整句")+
          action(id?"sentence-done":"sentence-said",id?"完成每日两句":"去拼下一句",true)+'</div>':
        '<div class="sentence-bank" role="group" aria-label="可选单词">'+bank.map(i=>picked.has(i)?"":tile("sentence-add",i)).join("")+'</div>'
        +(round.result==="wrong"?'<p class="today-feedback" role="status">顺序还差一点。点已选词移回去，再试一次。</p>':"")
        +'<div class="today-buttons">'+action("sentence-check","检查句子",true,full?"":"disabled")+action("sentence-undo","撤销上一个",false,picked.size?"":"disabled")+action("sentence-reset","重排",false,picked.size?"":"disabled")+'</div>'
        +'<div class="today-buttons">'+action("sentence-hint",round.hint?"收起例句":"看例句",false,'aria-expanded="'+round.hint+'" aria-controls="sentence-model"')+'</div>'
        +'<div class="today-write-example today-picker" id="sentence-model" '+(round.hint?"":"hidden")+'><strong>例句</strong>'
        +(id?'<p class="today-sentence-frame" lang="en">'+esc(frame)+'</p>':"")+'<p lang="en">'+esc(target)+'</p><p>'+esc(id?modelZh:spokenZh)+'</p>'
        +listen(target,"听例句")+'</div>')
      +'<p class="appendix-audio-status muted" role="status"></p></section>';
  }
  function today(){
    const date=dayKey();
    if(!unitsBy.has(data.preferredUnit)){
      const legacy=Object.keys(data.days).sort().reverse().map(k=>data.days[k]).find(p=>(p.planned||p.book?.length||p.follow?.position)&&unitsBy.has(p.unit));
      if(legacy)data.preferredUnit=legacy.unit;
    }
    for(const [k,day] of Object.entries(data.days))if(k<=date)recordGrammarTopic(day.grammar,k);
    let d=data.days[date];
    if(!d){
      d=fresh();
      const prevKey=Object.keys(data.days).filter(k=>k<date).sort().at(-1);
      const prev=prevKey&&data.days[prevKey];
      if(prev){
        d.unit=unitsBy.has(prev.unit)?prev.unit:d.unit;
        d.book=(prev.book||[]).filter(w=>!known(prev.checks,canon(w.word)));
        d.carryTeacher=(prev.teacher||[]).filter(w=>!known(prev.checks,canon(w.word)));
        if(!prev.grammar?.complete&&gramBy.has(prev.grammar?.id))d.grammar={id:prev.grammar.id,index:prev.grammar.index||0};
        if(prev.appendix&&!prev.appendix.complete)d.appendix={...prev.appendix};
        if(prev.sentence&&!prev.sentence.complete&&prev.sentence.unit===d.unit)d.sentence=structuredClone(prev.sentence);
        if(prev.follow?.position)d.follow={position:prev.follow.position,unit:prev.follow.unit||prev.unit};
        if(order.includes(prev.phase)&&prev.lastActive!==false){
          // Resume unfinished assigned work, without treating a new day as a completed old task.
          const still=prev.phase==="book"?d.book.length:prev.phase==="teacher"?d.carryTeacher.length:prev.phase==="grammar"?Boolean(d.grammar.id):prev.phase==="appendix"?Boolean(d.appendix):prev.phase==="sentence"?Boolean(d.sentence):prev.phase==="follow"?!prev.follow?.done:mediaKinds.has(prev.phase)?!prev.media?.[prev.phase]?.settled:(prev.review||[]).some(w=>!known(prev.checks,canon(w.word)));
          if(still&&prev.phase!=="follow")d.phase=prev.phase;
        }
        for(const [k,v] of Object.entries(prev.seen||{}))if(!known(prev.checks,k))d.seen[k]=v;
      }
      if(unitsBy.has(data.preferredUnit))d.unit=data.preferredUnit;
      data.days[date]=d;
      for(const old of Object.keys(data.days).sort().slice(0,-45))delete data.days[old];
    }
    d.grammar||={};
    if(!d.grammar.complete&&!gramBy.has(d.grammar.id))d.grammar={id:nextGrammarTopic()};
    d.skipped||={}; // Only this Shanghai study day; source cursors stay independent.
    d.appendix||={sequence:data.appendixCursor};
    // An in-flight or submitted quiz from the previous release should remain where it was.
    if(!d.sentence&&d.postQuiz)d.sentence={unit:d.unit,index:0,complete:true,legacy:true};
    if(d.postQuiz&&!d.media){
      d.media={};
      for(const kind of mediaKinds)mediaState(d,kind).settled="legacy";
    }
    sentenceState(d);
    const ass=lesson();
    const rowId=w=>w.bookRef||canon(w.word);
    const queued=ass.queuedToday&&d.teacher.length&&done(d,"teacher")&&
      (ass.words.length!==d.teacher.length||ass.words.some(w=>!d.teacher.some(v=>rowId(v)===rowId(w))));
    d.nextTeacher=queued?ass.words:[];
    if((!d.planned||d.editing)&&!queued)d.teacher=unique([...(d.carryTeacher||[]),...ass.words]);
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
    if(mediaKinds.has(phase))return Boolean(d.media?.[phase]?.settled);
    if(phase==="grammar")return Boolean(d.grammar.complete);
    if(phase==="appendix")return Boolean(d.appendix.complete);
    if(phase==="sentence")return Boolean(d.sentence?.complete);
    if(phase==="follow")return Boolean(d.follow.done);
    const [good,total]=count(d,phase);
    return (phase==="review"||total>0||d.planned)&&good===total;
  }
  const taskOrder=[...order,"quiz"];
  const icons={review:"↻",book:"📚",teacher:"✎",grammar:"💬",appendix:"📎",sentence:"✦",follow:"🎧",video:"▶",speaking:"🎙",quiz:"🏁"};
  const taskName=x=>labels[x]||"今日小测";
  const skipped=(d,x)=>Boolean(d.skipped?.[x]||x==="book"&&d.skipBook||mediaKinds.has(x)&&d.media?.[x]?.settled==="skip");
  const pending=(d,x)=>!skipped(d,x)&&!done(d,x);
  const routeTasks=(d,book=d.book)=>taskOrder.filter(x=>!skipped(d,x)&&(!wordsPhase.has(x)||(x==="book"?book:d[x]).length));
  const quizNeeded=d=>!skipped(d,"quiz");
  function setSkipped(d,x,off){
    if(!taskOrder.includes(x))return;
    if(off)d.skipped[x]=true;
    else {
      delete d.skipped[x];
      if(x==="book"&&d.skipBook){
        d.skipBook=false;
        if(d.planned){const {u,next}=labelCourse(d);addWords(d,u.rows.slice(next,next+3));}
      }
      if(mediaKinds.has(x)&&d.media?.[x]?.settled==="skip")d.media[x].settled="";
    }
  }
  const action=(id,label,primary=false,more="")=>'<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-today-action="'+id+'" '+more+'>'+label+'</button>';
  const go=(to,text)=>'<button type="button" class="button button-ghost" data-nav="'+to+'">'+text+'</button>';
  const status=' <p class="today-audio muted" role="status"></p>';
  const hasUnit=d=>unitsBy.has(data.preferredUnit)||Boolean(d.planned);
  function unitPicker(d){return '<label class="today-select today-unit-choice">你们学到哪一单元？<select id="today-unit" required><option value="" disabled '+(!hasUnit(d)?"selected":"")+'>选课本单元</option>'+["6a","6b"].map(v=>'<optgroup label="'+(v==="6a"?"六年级上册":"六年级下册")+'">'+units.filter(u=>u.volume===v).map(u=>'<option value="'+u.id+'" '+(hasUnit(d)&&d.unit===u.id?"selected":"")+'>'+esc(u.label+" · "+u.title)+'</option>').join("")+'</optgroup>').join("")+'</select></label>';}
  function nextStage(d){
    const i=order.indexOf(d.phase);
    const next=order.slice(i+1).find(x=>pending(d,x))||order.find(x=>pending(d,x));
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
  function bookSpan(u,start,end){
    const from=start===""?-1:Number(start), to=end===""?-1:Number(end);
    return Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>=from&&to<u.rows.length?u.rows.slice(from,to+1):[];
  }
  function bookSpanLabel(rows){
    return rows.length?"共 "+rows.length+" 个词 · "+rows[0].word+(rows.length>1?" → "+rows.at(-1).word:""):"尾词不能排在首词前面。";
  }
  function bookPicker(d){
    const {u,next}=labelCourse(d), current=d.book.filter(w=>w.unit===u.id&&!known(d.checks,canon(w.word))).map(w=>w.index).sort((a,b)=>a-b);
    const continuous=current.length>0&&current.every((value,i)=>value===current[0]+i);
    const from=continuous?current[0]:Math.min(next,u.rows.length-1), to=continuous?current.at(-1):Math.min(from+2,u.rows.length-1);
    const preview=bookSpan(u,from,to);
    return '<section id="today-book-picker" class="plan-book-picker" aria-labelledby="today-book-title"><header><div><h3 id="today-book-title" tabindex="-1">选课本词</h3><p>'+esc(u.label+" · "+u.title)+'</p></div>'+action("close-book-picker","取消")+'</header>'
      +'<form id="today-book-select"><p class="plan-book-hint" id="today-book-hint">在词表上点首词，再点尾词。只选一个词，就点同一个词两次。</p>'
      +'<input type="hidden" name="first" value="'+from+'"><input type="hidden" name="last" value="'+to+'">'
      +'<ul class="plan-book-calendar" aria-labelledby="today-book-hint">'+u.rows.map(w=>{
        const inRange=w.index>=from&&w.index<=to, edge=w.index===from||w.index===to;
        return '<li><button type="button" class="plan-book-tile" data-book-endpoint="'+w.index+'" data-mark="'+(edge?'edge':inRange?'range':'')+'" aria-pressed="'+inRange+'" tabindex="'+(w.index===from?0:-1)+'"><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></button></li>';
      }).join("")+'</ul>'
      +'<p id="today-book-count" class="plan-book-span-preview" aria-live="polite">'+esc(bookSpanLabel(preview))+'</p>'
      +(current.length&&!continuous?'<p class="muted">之前选的词不连续。保存后，未学的课本词会换成这段。</p>':"")
      +'<div class="plan-book-actions"><button class="button button-primary" type="submit">保存这段词</button>'+'</div></form></section>';
  }
  function paintBookRange(form,hover=-1){
    const {first,last}=form.elements, start=Number(first.value), open=last.value==="", end=open?start:Number(last.value);
    const lo=Math.min(start,end),hi=Math.max(start,end);
    for(const tile of form.querySelectorAll("[data-book-endpoint]")){
      const n=Number(tile.dataset.bookEndpoint), selected=n>=lo&&n<=hi;
      const tentative=open&&hover>=0&&n>=Math.min(start,hover)&&n<=Math.max(start,hover);
      tile.dataset.mark=n===lo||n===hi?"edge":selected?"range":tentative?"tentative":"";
      if(hover<0)tile.setAttribute("aria-pressed",String(selected));
    }
  }
  function chooseBookEndpoint(tile){
    const form=tile.form, {first,last}=form.elements, n=Number(tile.dataset.bookEndpoint);
    const starting=last.value!=="";
    if(starting){first.value=String(n);last.value="";}
    else{
      const previous=Number(first.value);
      first.value=String(Math.min(previous,n));last.value=String(Math.max(previous,n));
    }
    const {u}=labelCourse(data.days[dayKey()]||today());
    form.querySelector("#today-book-count").textContent=starting?"起点："+u.rows[n].word+" · 再点一个词作为终点。":bookSpanLabel(bookSpan(u,first.value,last.value));
    form.querySelector('[type="submit"]').disabled=starting;
    form.querySelectorAll("[data-book-endpoint]").forEach(x=>{x.tabIndex=x===tile?0:-1;});
    paintBookRange(form);
  }
  const teacherPicker=label=>'<button type="button" class="button button-ghost" data-nav="assignment" data-teacher-quick>'+label+'</button>';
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
  function studyWord(d,preview=null){
    const w=preview||focusWord(d);
    if(!w)return "";
    const norm=canon(w.word),question=!preview&&(d.phase==="review"||known(d.seen,norm)?.recall);
    const entry=detailFor(w);
    const colorIpa=ipa=>[...ipa].map(c=>'<span data-kind="'+(/[aeiouæɑəɒɔʊʌɜɛɪː]/.test(c)?"v":/[ˈˌ()]/.test(c)?"punct":"c")+'">'+esc(c)+'</span>').join("");
    if(question)return '<section class="study-main panel today-single"><p class="card-number">先回想，再检查</p><h2 id="today-stage-title" tabindex="-1">'+esc(w.meaning||"听发音，写出英文")+'</h2>'
      +'<div class="today-buttons">'+action("speak","♪ 听发音")+'</div><form id="today-answer" class="today-range"><label>写出英文<input name="word" required lang="en" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit" class="button button-primary">检查答案</button></form><div class="today-buttons">'+action("forgot","这次没想起来")+'</div>'+status+'</section>';
    const groups=window.SHANGHAI_PHONICS_DECK.groups(w.word);
    const phrase=groups.length>1&&/\s/u.test(w.word.trim());
    const renderGroup=g=>g.parts?.length?g.parts.map(({parts,ipa})=>'<span class="phonics-chunk"><span class="phonics-letters">'+parts.map(([t,k])=>'<span class="phonics-part" data-kind="'+esc(k)+'">'+(k==="ending"?[...t].map(char=>'<span data-kind="'+(char==="e"&&t.endsWith("le")||entry?.silentInEnding?.includes(char)?"silent":/^[aeiouy]$/i.test(char)?"v":"c")+'">'+esc(char)+'</span>').join(""):esc(t))+'</span>').join("")+'</span><span class="phonics-ipa-part">'+colorIpa(ipa)+'</span></span>').join('<span class="phonics-cut" data-open aria-hidden="true"></span>'):'<span class="today-plain-word">'+esc(g.split.join(" "))+(g.ipa?'<small>/'+esc(g.ipa)+'/</small>':"")+'</span>';
    const markup=groups.map(g=>phrase?'<span class="today-phrase-word">'+renderGroup(g)+'</span>':renderGroup(g)).join(" ");
    const split=groups.some(g=>g.parts?.length);
    const [n,total]=count(d,d.phase);
    const note=usage(entry);
    return '<div class="study-card-layout today-card-layout '+(!note?"today-one-col":"")+'"><section class="study-main panel" aria-label="单词与拼读"><div class="card-topline"><span class="card-number" id="today-stage-title" tabindex="-1">'+labels[d.phase]+(preview?' · 回看单词':' · 第 '+(n+1)+' / '+total+' 词')+'</span><span class="card-stars">'+("★".repeat(entry?.stars||0))+'</span></div>'
      +'<div class="phonics-studio"><div class="phonics-keys" aria-label="拼读颜色图例"><span data-key="v">元音</span><span data-key="c">辅音</span><span data-key="silent">不发音</span></div><div class="phonics-board today-phonics'+(phrase?" today-phonics-phrase":"")+'" lang="en" aria-label="'+esc(w.word)+'" style="--glyphs:'+Math.max(7,w.word.length+1)+'">'+markup+'</div>'
      +'<div class="phonics-cue"><div><p class="phonics-phase">试着自己读</p><p class="phonics-caption">'+(split?"听一遍，再试着自己读。":"先听整词，再试着读。")+'</p></div>'+action("speak","听整词",true)+'</div>'+status+'</div>'
      +'<div class="meaning-line"><span class="pos">'+esc(entry?.pos)+'</span><strong>'+esc(w.meaning||entry?.meaning||"")+'</strong></div>'
      +(preview?'<div class="today-buttons">'+action("close-word-preview","返回当前任务",true)+'</div>':'<div class="card-actions today-grade" role="group" aria-label="标记这个词的掌握情况"><button type="button" data-today-action="unfamiliar" class="grade-button unknown"><strong>还不熟</strong><span>早点复习</span></button><button type="button" data-today-action="familiar" class="grade-button known"><strong>认识了</strong><span>晚些复习</span></button></div>'
      +'<button type="button" class="today-recall-link" data-today-action="recall">想测一下？遮住试写</button>')+'</section>'+note+'</div>';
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
  function grammarRecap(d){
    const {t,q}=exerciseState(d);
    if(!t||!q)return '<h2 id="today-stage-title" tabindex="-1">今日语法</h2><p>没有可回看的题目。</p>'+action("resume","返回学习",true);
    const hear=(text,label)=>action("audio",label,false,'data-text="'+esc(text)+'"');
    return '<div class="today-grammar-recap"><span class="section-kicker">今日语法 · 已完成</span><h2 id="today-stage-title" tabindex="-1">'+esc(t.title)+'</h2>'
      +'<section class="today-word"><h3>当天练习</h3><p>'+esc(q.prompt)+'</p>'
      +(q.options?'<ul class="today-grammar-options">'+q.options.map(option=>'<li>'+esc(option)+'</li>').join("")+'</ul>':"")
      +'<p class="today-feedback">参考答案： <b lang="en">'+esc(q.answers.join(" / "))+'</b></p><p>'+esc(q.explanation)+'</p>'
      +'<div class="today-buttons">'+hear(q.answers[0],"听答案")+'</div></section>'
      +'<details class="today-picker" open><summary>规则和例句</summary><ul>'+t.rules.map(r=>'<li>'+esc(r)+'</li>').join("")+'</ul>'
      +t.examples.map(e=>'<div class="today-example"><p lang="en">'+esc(e.en)+'</p><small>'+esc(e.zh)+'</small>'+hear(e.en,"听例句")+'</div>').join("")+'</details>'+status
      +'<div class="today-buttons">'+action("resume","返回学习",true)+'</div></div>';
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
  function mediaState(d,kind){
    d.media||={};
    return d.media[kind]||=( {index:data.mediaCursor[kind]||0,settled:""} );
  }
  function mediaEpisode(d,kind){
    const series=mediaSeries[kind], saved=mediaState(d,kind), n=saved.index%series.total+1;
    const [id,topic]=series.clips[n-1]||[];
    return {series,saved,n,topic,url:id?"https://www.douyin.com/video/"+id:series.url,linked:Boolean(id)};
  }
  function mediaCard(d,kind){
    const {series,saved,n,topic,url,linked}=mediaEpisode(d,kind);
    const already=saved.settled==="watched";
    const detail=kind==="video"?"看完试着说一句：这条讲了什么用法？":"看完挑一句你用得上的，跟读两遍。";
    return '<h2 id="today-stage-title" tabindex="-1">'+series.name+'</h2><div class="today-follow today-video"><span class="section-kicker">抖音 · 英语雪梨老师</span><h3>'+(saved.index>=series.total?'复习 · ':"")+'第 '+n+' 集'+(topic?' · '+esc(topic):"")+'</h3><p>'+esc(series.collection)+'</p>'
      +(!linked?'<p>打开合集后，在选集列表里点第 '+n+' 集。</p>':"")+'<p>'+detail+'</p><div class="today-buttons"><a class="button button-primary" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+(linked?"去抖音看这一集":"打开抖音合集")+' ↗</a>'
      +(already?action("resume","回到学习"):action("media-done","我看完了",false,'data-kind="'+kind+'"')+(saved.settled?action("resume","回到学习"):""))+ '</div></div>';
  }
  function mediaPlanLine(d,kind){
    const {series,saved,n,topic}=mediaEpisode(d,kind);
    return planLine(d,kind,series.name,(saved.settled==="skip"?"今日已跳过 · ":"")+"第 "+n+" 集"+(topic?" · "+topic:" · 抖音合集"),"",saved.settled==="watched");
  }
  let bookEditing=false;
  const planDateFormat=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",month:"long",day:"numeric",weekday:"short"});
  const routeArt=`<svg class="plan-route-art" viewBox="0 0 420 236" fill="none" aria-hidden="true">
    <path d="M16 177c60-22 94 15 153-4s106-34 244-2M60 207c53 8 83-8 114-8s59 12 85 9m27-1c55-4 78-13 117-9" stroke="#a3ddf3" stroke-width="4" stroke-linecap="round"/>
    <circle cx="327" cy="61" r="41" fill="#ffda75"/>
    <path d="M277 119h16v-17h12v17h17V94h10v-7h6v7h11v25h14V69h12v19h7v31h20v44H277z" fill="#c4e8f5"/>
    <path d="M59 64c4-15 23-20 32-6 9-2 17 3 18 10H51c0-3 3-5 8-4zm192-41c5-10 17-14 25-4 7-1 11 2 13 7h-44c1-2 3-4 6-3z" fill="#fff"/>
    <path d="M76 135c37 0 60-33 100-25M285 117c26-11 54-7 77 9" stroke="#519fc2" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 9"/>
    <g transform="rotate(-7 229 141)" stroke="#20365c" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M223 109V61l36 5-11 10 8 12-32-4" fill="#ff936a"/>
      <path d="M147 127l76-35 63 40-58 38z" fill="#ffed9d"/>
      <path d="M155 179l-46-56 110 31 108-32-44 57z" fill="#ffc958"/>
      <path d="M109 123l110 31-64 25zm218-1l-44 57-64-25z" fill="#fff0ab"/>
      <path d="M202 157v3m37-3v3m-25 4q7 9 14 0" />
    </g><path d="M317 103v-12m-6 6h12M123 82V68m-7 7h14" stroke="#ef855f" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  function planLine(d,id,title,detail,control="",complete=false,result=""){
    return '<li class="plan-route-line" data-plan-stage="'+id+'" data-off="'+skipped(d,id)+'"><span class="plan-route-dot" aria-hidden="true">'+icons[id]+'</span><div><strong>'+esc(title)+'</strong><span>'+esc(detail)+'</span></div>'+(skipped(d,id)?'<span class="plan-task-state">已跳过</span>':complete?'<span class="plan-task-state is-done">已完成</span>':"")+(control?'<div class="plan-route-control">'+control+'</div>':"")+result+'</li>';
  }
  function routeCard(number,title,description,items,tone){
    return '<article class="plan-route-card" data-tone="'+tone+'"><header><span class="plan-route-index">'+number+'</span><div><h3>'+title+'</h3><p>'+description+'</p></div></header><ul>'+items+'</ul></article>';
  }
  function renderPlan(d){
    const {t}=exerciseState(d),u=unitsBy.get(d.unit);
    const confirmed=hasUnit(d),words=suggestedWords(d),book=d.book.length?d.book:words;
    const preview=rows=>rows.slice(0,3).map(w=>w.word).join("、")+(rows.length>3?" 等":"");
    const visible=routeTasks(d,book),stages=visible.length;
    const finished=d.planned?visible.filter(x=>x==="quiz"?d.postQuiz?.complete:done(d,x)).length:0;
    const next=visible.find(x=>x==="quiz"?!d.postQuiz?.complete:pending(d,x));
    const summary=!confirmed?"先选课本单元，再开始今天的学习。":!stages?"今天的航线已走完，可以回学习页查看。":d.planned?(next?"接着做："+taskName(next):"选好的任务做完了，可以收船啦。"):"从词汇出发，一站一站学下去。";
    const hero='<header class="plan-hero">'+routeArt+'<div class="plan-hero-meta">'+go("dashboard","← 首页")+'<time datetime="'+dayKey()+'">'+esc(planDateFormat.format(new Date()))+'</time></div>'
      +'<div class="plan-hero-grid"><div><p class="plan-hero-tag">沪上英语港 · 每日航线</p><h2 id="today-stage-title" tabindex="-1">'+(!confirmed?"从课本单元开始":"今天去哪学？")+'</h2><p class="plan-hero-intro">'+summary+'</p>'
      +(confirmed?'<div class="plan-hero-actions">'+action("start",d.postQuiz?.complete&&!next?"看小测结果":!next?"查看今日进度":d.planned?"继续学习":"开始学习",true)+'<span>'+(d.planned?finished+' / '+stages+' 项已完成':stages+' 项学习任务')+'</span></div>':"")
      +'</div><div class="plan-hero-unit">'+unitPicker(d)+'</div></div></header>';
    const changeGrammar='<details class="plan-inline-grammar"><summary>换语法点</summary><select aria-label="今天的语法点" id="today-grammar">'+grammar.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===t?.id?"selected":"")+'>'+esc(x.title)+'</option>').join("")+'</select></details>';
    const vocab=planLine(d,"review","复习旧词",d.review.length?d.review.length+" 个到期词"+(d.extraDue?"，还有 "+d.extraDue+" 个稍后复习":""):"今天没有到期词","",Boolean(d.review.length&&done(d,"review")))
      +planLine(d,"book","课本生词",book.length?book.length+" 个课本词"+(d.manualBook?"":" · "+preview(book)):d.skipBook?"今天跳过课本词":"本单元没有待背的课本词",action("open-book-picker","选课本词"),Boolean(d.book.length&&done(d,"book")),
        (d.manualBook&&book.length?'<ul id="today-book-result" class="plan-book-result" tabindex="-1" aria-label="已选课本词">'+book.map(w=>'<li lang="en">'+esc(w.word)+'</li>').join("")+'</ul>':""))
      +planLine(d,"teacher","老师布置的词",d.teacher.length?d.teacher.length+" 个作业词":"还没选作业词",teacherPicker(d.teacher.length?"改老师词":"选老师词"),Boolean(d.teacher.length&&done(d,"teacher")),
        (d.teacher.length?'<ul id="today-teacher-result" class="plan-book-result plan-teacher-result" aria-label="已选老师词">'+d.teacher.map(w=>'<li>'+(Number.isInteger(w.no)?'<span class="plan-teacher-number">'+w.no+'</span> ':"")+'<b lang="en">'+esc(w.word)+'</b></li>').join("")+'</ul>':"")
        + (d.nextTeacher?.length?'<p class="muted">下一组已备好：'+esc(d.nextTeacher[0].no?d.nextTeacher[0].no+"–"+d.nextTeacher.at(-1).no:preview(d.nextTeacher))+'（'+d.nextTeacher.length+' 个）</p>'+action("teacher-next-group","练下一组"):""));
    const practice=planLine(d,"grammar","一个语法点",t?.title||"今天的语法练习",done(d,"grammar")?action("recap-grammar","回看当天语法"):"",done(d,"grammar"),done(d,"grammar")?"":changeGrammar)
      +planLine(d,"appendix","附录小练习",appendixCardFor(d).title+" · 1 题","",done(d,"appendix"))
      +planLine(d,"sentence","每日两句",sentenceLesson(d)[0]+" · 拼两句，再跟读","",done(d,"sentence"))
      +[...mediaKinds].map(kind=>mediaPlanLine(d,kind)).join("")
      +planLine(d,"follow","课文跟读","第 "+u.reading[0]+" 页 · 跟读开头两句","",done(d,"follow"));
    const quiz=planLine(d,"quiz","今日小测",d.postQuiz?.complete?"已作答，可回看结果":"可随时做，看看哪里还不熟",action("open-quiz",d.postQuiz?.complete?"看小测结果":"去做小测"),Boolean(d.postQuiz?.complete));
    const overview=confirmed?'<section class="today-quick-preview plan-route" aria-label="今天的学习任务"><div class="plan-route-heading"><h2>今天怎么学</h2><span>按顺序学习，到每一站再决定要不要做</span></div>'+(bookEditing?bookPicker(d):"")+'<div class="plan-route-grid">'
      +routeCard("⚓","词汇码头","复习和新词",vocab,"green")+routeCard("✦","表达小岛","语法、说写、跟读",practice,"gold")+routeCard("⚑","灯塔小测","练完照一照",quiz,"purple")+'</div></section>':'<section class="plan-onboard plan-route" aria-label="今天怎么学"><h3>今天怎么学</h3><p>选好单元就能看到新词和练习。也可以先选老师布置的词。</p>'+teacherPicker(d.teacher.length?"改老师词":"选老师词")+'</section>';
    return '<section class="today-plan today-plan-v2">'+hero+overview+'</section>';
  }
  const navLabels={review:"复习",book:"课本",teacher:"作业",grammar:"语法",appendix:"附录",sentence:"两句",follow:"跟读",video:"视频",speaking:"口语",quiz:"小测"};
  let peek=null, wordPreview=null;
  const allLearned=d=>!order.some(x=>pending(d,x));
  function taskNavigation(d,phase){
    return '<nav class="today-task-nav" aria-label="学习任务">'+taskOrder.map(x=>{
      const empty=wordsPhase.has(x)&&!stageList(d,x).length;
      const off=skipped(d,x),finished=x==="quiz"?d.postQuiz?.complete:done(d,x);
      const stateText=off?"已跳过":x===phase?"当前":empty?"未安排":finished?(wordsPhase.has(x)?"可测试":mediaKinds.has(x)&&d.media[x]?.settled!=="watched"?"可补看":"已完成"):x==="quiz"?"随时可做":"待学习";
      return '<button type="button" data-today-action="jump" data-stage="'+x+'" data-task-state="'+(off?"off":finished&&!empty?"done":"on")+'" '+(x===phase?'aria-current="step" ':"")+'><span class="today-task-icon" aria-hidden="true">'+icons[x]+'</span><b>'+navLabels[x]+'</b><small>'+stateText+'</small></button>';
    }).join("")+'</nav>';
  }
  const checkLabels={review:"复习",book:"课本词",teacher:"作业词",all:"三项合测"};
  const checkModes={listen:"听写",spell:"看中文拼写"};
  const directScope=(scope,mode)=>mode==="listen"&&(scope==="book"||scope==="teacher");
  const ferryLetters=word=>word.replace(/\s*\([^)]*\)/g,"").normalize("NFKD").toLowerCase().replace(/[^a-z]/g,"");
  const testRows=(rows,mode)=>unique(rows).filter(w=>mode!=="listen"||ferryLetters(w.word)).map(simple);
  function vocabPool(d,scope,mode="listen",direct=false){
    if(direct&&directScope(scope,mode))return testRows(stageList(d,scope),mode);
    const phases=scope==="all"?[...wordsPhase]:wordsPhase.has(scope)?[scope]:[];
    if(!phases.length||phases.some(x=>pending(d,x)))return [];
    return testRows(phases.flatMap(x=>stageList(d,x)).filter(w=>known(d.checks,canon(w.word))&&(mode!=="spell"||w.meaning)),mode);
  }
  function testSignature(rows){return JSON.stringify(rows.map(w=>[w.word,w.meaning,w.alt]));}
  function vocabSession(d){
    const test=d.vocabTests?.[d.vocabView];
    if(!test)return null;
    const current=vocabPool(d,test.scope,test.mode,test.direct);
    return current.length&&test.signature===testSignature(current)?test:null;
  }
  function openVocabTest(d,scope,mode,redo=false,direct=false){
    if(!Object.hasOwn(checkModes,mode))return;
    direct=Boolean(direct&&directScope(scope,mode));
    const rows=vocabPool(d,scope,mode,direct);if(!rows.length)return;
    const key=scope+":"+mode, signature=testSignature(rows);
    d.vocabTests||={};
    if(redo||d.vocabTests[key]?.signature!==signature)d.vocabTests[key]={scope,mode,signature,rows,index:0,responses:[],complete:false};
    if(direct)d.vocabTests[key].direct=true;
    d.vocabView=key;
  }
  function launchFerryDictation(d){
    const test=vocabSession(d), ferry=window.SHANGHAI_HARBOR;
    if(!test||test.mode!=="listen"||test.complete||!ferry)return;
    const pending=()=>test.rows.map((w,i)=>({...w,i,letters:ferryLetters(w.word)})).filter(w=>!test.responses[w.i]);
    const rows=pending();
    if(!rows.length){test.complete=true;save();render();return;}
    ferry.openAssigned(rows,{
      dictation:true,
      label:checkLabels[test.scope]+" · 夜航听写",
      audio:(w,status)=>window.SHANGHAI_PHONICS_DECK?.play(w.word,status),
      stop:()=>{window.SHANGHAI_DICTATION_LETTERS?.stop();window.SHANGHAI_PHONICS_DECK?.stop();},
      solved:(w,independent)=>{
        if(!test.responses[w.i]){
          test.responses[w.i]={right:independent};
          if(test.scope==="teacher"){
            if(!known(d.checks,canon(w.word)))recordRecall(d,w,independent,true);
            else window.SHANGHAI_WORD_TASK?.dailyPractice?.(w,independent);
          }
        }
        const todo=pending();
        test.index=todo[0]?.i??test.rows.length-1;
        test.complete=!todo.length;
        save();
      },
      remaining:()=>pending().length,
      next:()=>launchFerryDictation(d),
      closed:()=>{render();root.querySelector("#today-stage-title")?.focus({preventScroll:true});}
    });
  }
  function vocabTestButtons(d,scope){
    return Object.entries(checkModes).filter(([mode])=>vocabPool(d,scope,mode).length).map(([mode,label])=>{
      const done=d.vocabTests?.[scope+":"+mode];
      return action("vocab-test",label,false,'data-scope="'+scope+'" data-mode="'+mode+'" aria-label="'+checkLabels[scope]+'：'+label+'"')+
        (done?.complete?'<small class="vocab-test-done">已测</small>':"");
    }).join("");
  }
  function vocabHub(d){
    const content=Object.entries(checkLabels).map(([scope,label])=>{
      const rows=vocabPool(d,scope), buttons=rows.length?vocabTestButtons(d,scope):"";
      const waiting=scope==="all"?"三项词汇学习完成后可合测":stageList(d,scope).length?"学完这一项再来测":"今天未安排这一项";
      return '<li><div><b>'+label+'</b><small>'+ (rows.length?rows.length+' 个词':waiting)+'</small></div>'+(buttons?'<div class="vocab-test-buttons">'+buttons+'</div>':"")+'</li>';
    }).join("");
    return '<h2 id="today-stage-title" tabindex="-1">词汇检查</h2><p>可以分开测，也可以把今天学过的词合起来测。不影响学习进度和积分。</p><ul class="vocab-test-scopes">'+content+'</ul><div class="today-buttons">'+action("vocab-exit","继续学习",true)+'</div>';
  }
  function vocabTestAnswer(d,input){
    const test=vocabSession(d);if(!test||test.complete||test.responses[test.index])return;
    const w=test.rows[test.index];if(!w)return;
    const alt=Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[];
    const plain=w.word.replace(/\s*\([^)]*\)/g,"").replace(/…|\.{3}/g,"").trim();
    const guess=canon(input);
    test.responses[test.index]={right:Boolean(guess&&[w.word,...alt,plain].some(x=>canon(x)===guess))};
  }
  function vocabTestCard(d,test){
    const title=checkLabels[test.scope]+" · "+checkModes[test.mode];
    const head='<h2 id="today-stage-title" tabindex="-1">'+title+'</h2>';
    const back='<div class="today-buttons">'+action("vocab-hub","返回词汇检查")+action("vocab-exit","回到学习")+'</div>';
    if(test.complete){
      const misses=test.rows.filter((w,i)=>!test.responses[i]?.right);
      return head+'<p>答对 <b>'+(test.rows.length-misses.length)+' / '+test.rows.length+'</b> 个词。'+(misses.length?"下面这些可以再看一眼。":"全部答对。")+'</p>'
        +(misses.length?'<ul class="today-quiz-misses">'+misses.map(w=>'<li><b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></li>').join("")+'</ul>':"")
        +'<div class="today-buttons">'+action("vocab-redo","再测这一组",false,'data-scope="'+test.scope+'" data-mode="'+test.mode+'" data-direct="'+Boolean(test.direct)+'"')+'</div>'+back;
    }
    if(test.mode==="listen"){
      const answered=test.responses.filter(Boolean).length;
      return head+'<p class="muted">夜航听写 · 已练 '+answered+' / '+test.rows.length+' 个词</p><p>看中文词义、听发音，再用键盘拼写，也可以报字母。拼对后会读一遍并自动进入下一词。整组一次练完，中途可以退出续练。</p><div class="today-buttons">'+action("vocab-sail",answered?"继续夜航听写":"开始夜航听写",true)+'</div>'+back;
    }
    const w=test.rows[test.index], result=test.responses[test.index];
    const sound=action("audio","听发音",false,'data-text="'+esc(w.word)+'"');
    return head+'<p class="muted">第 '+(test.index+1)+' / '+test.rows.length+' 题</p><div class="today-word"><h3>'+esc(w.meaning)+'</h3>'
      +(result?'<p class="today-feedback" role="status">'+(result.right?"答对了！":"参考答案：")+' <b lang="en">'+esc(w.word)+'</b></p><div class="today-buttons">'+action("vocab-next",test.index+1<test.rows.length?"下一词":"看结果",true)+sound+'</div>'
      :'<form id="today-vocab-answer" class="today-range"><label>拼出英文<input name="answer" value="'+esc(test.draft||'')+'" lang="en" required autocomplete="off" autocapitalize="off" spellcheck="false"></label><button type="submit" class="button button-primary">检查</button></form><div class="today-buttons">'+action("vocab-forgot","这题不会")+'</div>')+status+'</div>'+back;
  }
  function vocabLauncher(d){
    const ready=Object.keys(checkLabels).filter(scope=>vocabPool(d,scope).length);
    if(!ready.length)return "";
    return '<aside class="vocab-check-launcher" aria-label="词汇检查"><div><b>词汇检查</b><small>现在可测：'+ready.map(x=>checkLabels[x]).join("、")+'</small></div>'+action("vocab-hub","去测试")+'</aside>';
  }
  function createPostQuiz(d){
    const picked=unique([...wordsPhase].flatMap(x=>stageList(d,x).filter(w=>!skipped(d,x)||known(d.checks,canon(w.word)))));
    const priority=w=>{const mark=known(d.checks,canon(w.word));return mark?Number(mark.right)*2:1;};
    picked.sort((a,b)=>priority(a)-priority(b));
    const {t,q}=exerciseState(d), next=t?.questions?.[((d.grammar.index||0)+1)%t.questions.length]||q;
    const aq=appendixCardFor(d);
    const signature=JSON.stringify([picked.map(w=>canon(w.word)),t?.id,d.grammar.index||0,d.appendix.sequence,skipped(d,"grammar"),skipped(d,"appendix")]);
    if(d.postQuiz?.signature===signature||d.postQuiz?.complete||d.postQuiz?.responses?.length){
      if(!d.postQuiz.complete)for(const [i,card] of d.postQuiz.deck.entries()){
        if(card.category!=="语法"||card.options?.length||d.postQuiz.responses[i])continue;
        const source=grammar.flatMap(topic=>topic.questions).find(item=>item.prompt===card.prompt||item.originalPrompt===card.prompt||(item.explanation===card.note&&item.answers[0]===card.answers[0]));
        if(source?.options?.length){card.options=source.options;card.prompt=source.prompt;save();}
      }
      return d.postQuiz;
    }
    const deck=picked.slice(0,3).map(w=>{
      const variants=Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[];
      return {category:"词汇",prompt:w.meaning||"听发音，写出英文",sound:w.word,answers:[w.word,...variants,w.word.replace(/\s*\([^)]*\)/g,"").trim()].filter(Boolean)};
    });
    if(next&&!skipped(d,"grammar"))deck.push({category:"语法",prompt:next.prompt,options:next.options,answers:next.answers,note:next.explanation});
    if(!skipped(d,"appendix"))deck.push({category:"附录 · "+aq.title,prompt:aq.prompt,hint:aq.hint,answers:aq.answers,allowSpaces:aq.allowSpaces,note:aq.note});
    d.media||={}; // Early quizzes must not mark video tasks as legacy.
    d.postQuiz={signature,deck,index:0,responses:[],complete:false};
    save();
    return d.postQuiz;
  }
  function postQuizCard(d){
    const z=d.postQuiz,q=z.deck[z.index],r=z.responses[z.index];
    if(!q)return '<h2 id="today-stage-title" tabindex="-1">今日小测</h2><p>今天还没有可测的内容。可以先做一项，再回来试试。</p><div class="today-buttons">'+action("exit-quiz","返回学习",true)+'</div>';
    if(z.complete){
      const right=z.responses.filter(r=>r.right).length;
      const missed=z.deck.filter((x,i)=>!z.responses[i]?.right);
      return '<h2 id="today-stage-title" tabindex="-1">'+(allLearned(d)?"今天的计划做完了":"今日小测做完了")+'</h2><p>小测答对 <b>'+right+' / '+z.deck.length+'</b> 题。'+(missed.length?" 下面这几题可以再看一眼。":allLearned(d)?" 明天接着学。":"")+'</p>'
        +(missed.length?'<ul class="today-quiz-misses">'+missed.map(x=>'<li><span>'+esc(x.prompt)+'</span> <b lang="en">'+esc(x.answers[0])+'</b></li>').join("")+'</ul>':"")
        +'<div class="today-buttons">'+go("dashboard","回首页")+(!allLearned(d)?action("exit-quiz","继续今天的学习",true):"")+(d.extraDue?action("more-review","再复习一小批"):"")+'</div>';
    }
    const options=q.options?'<div class="today-choices">'+q.options.map((choice,i)=>action("quiz-answer",esc(choice),false,'data-opt="'+i+'"')).join("")+'</div>'
     :'<form class="today-range" id="today-quiz-answer" '+(q.category==="词汇"&&q.sound?'data-letter-dictation':'')+'><label>写出英文<input name="answer" value="'+esc(z.draft||'')+'" lang="en" required autocapitalize="off" autocomplete="off" spellcheck="false"></label><button class="button button-primary" type="submit">检查答案</button>'+(q.category==="词汇"&&q.sound?window.SHANGHAI_DICTATION_LETTERS?.controls()||'':'')+'</form>';
    return '<h2 id="today-stage-title" tabindex="-1">今日小测</h2><p class="muted">'+esc(q.category)+(z.index===0?" · 用刚学的内容试一试":"")+'</p><div class="today-word"><h3>'+esc(q.prompt)+'</h3>'+(q.hint?'<p>'+esc(q.hint)+'</p>':"")
     +(r?'<p class="today-feedback" role="status">'+(r.right?"答对了！":"参考答案：")+' <b lang="en">'+esc(q.answers[0])+'</b></p>'+(q.note?'<p>'+esc(q.note)+'</p>':"")+'<div class="today-buttons">'+action("quiz-next",z.index+1<z.deck.length?"下一题":"看结果",true)+'</div>'
       :(q.sound?'<div class="today-buttons">'+action("audio","♪ 听发音",false,'data-text="'+esc(q.sound)+'"')+'</div>':"")+options+'<div class="today-buttons">'+action("quiz-forgot","这题不会")+'</div>'+status)+'</div>';
  }
  function postQuizAnswer(d,input){
    const z=d.postQuiz,q=z?.deck[z.index];
    if(!z||z.complete||!q||z.responses[z.index]||skipped(d,"quiz"))return;
    const normal=text=>q.allowSpaces?canon(text).replace(/-/g," "):canon(text);
    z.responses[z.index]={right:q.answers.some(x=>normal(x)===normal(input))};
  }
  function wordGroupNavigation(d,phase,current){
    if(!wordsPhase.has(phase)||!stageList(d,phase).length)return "";
    const words=stageList(d,phase), key=current?canon(current.word):null, [completed,total]=count(d,phase);
    return '<nav class="today-group-nav" aria-label="'+labels[phase]+'：本组单词"><div class="today-group-head"><strong>本组单词</strong><span>已练 '+completed+' / '+total+'</span></div>'
      +'<div class="today-group-track">'+words.map((w,i)=>{
        const k=canon(w.word), active=k===key, result=known(d.checks,k);
        const concealed=!result&&(phase==="review"||Boolean(known(d.seen,key)?.recall));
        const label=concealed?"第 "+(i+1)+" 词":w.word;
        const gradeLabel=result?(result.right?"认识了":"待复习"):"";
        return action("choose-word",'<span '+(concealed?"":'lang="en"')+'>'+esc(label)+'</span>'+(result?'<span class="today-word-grade" data-grade="'+(result.right?"known":"review")+'">'+(result.right?"✓ 认识了":"待复习")+'</span>':""),false,
          'data-index="'+i+'" data-word-state="'+(active?"current":result?"done":"pending")+'" aria-label="'+esc(label+(gradeLabel?"，"+gradeLabel:""))+'" '+(active?'aria-current="step" ':''));
      }).join("")+'</div></nav>';
  }
  function positionCurrentWord(){
    const track=root.querySelector(".today-group-track"), active=track?.querySelector('[aria-current="step"]');
    if(!active)return;
    const item=active.getBoundingClientRect(), view=track.getBoundingClientRect();
    if(item.right>view.right||item.left<view.left)track.scrollLeft+=item.left-view.left-track.clientWidth/2+item.width/2;
  }
  function render(){
    window.SHANGHAI_DICTATION_LETTERS?.stop();
    const d=today();
    const active=d.planned&&!d.editing;
    root.closest(".view").classList.toggle("today-focus",Boolean(active));
    if(!active){root.innerHTML=renderPlan(d);return;}
    if(!pending(d,d.phase))nextStage(d);
    const vocab=vocabSession(d), checking=d.vocabView==="hub"||Boolean(vocab);
    if(d.vocabView&&!checking)d.vocabView=null;
    const all=allLearned(d), z=(all||d.quizOpen)&&quizNeeded(d)?createPostQuiz(d):null;
    const phase=checking?"vocab":peek||(z&&(d.quizOpen||z.deck.length)?"quiz":all?"finish":d.phase),inQuiz=phase==="quiz"&&!peek;
    const w=!checking&&!peek&&!inQuiz&&!all&&wordsPhase.has(d.phase)?focusWord(d):null;
    const groupPhase=!checking&&!inQuiz&&(peek?wordsPhase.has(peek)&&!skipped(d,peek):Boolean(w))?phase:null;
    const preview=wordPreview?.phase===groupPhase&&stageList(d,groupPhase).find(row=>canon(row.word)===wordPreview.key&&known(d.checks,wordPreview.key));
    const showingWord=!preview&&w&&d.phase!=="review"&&!known(d.seen,canon(w.word))?.recall;
    const route=routeTasks(d);
    const n=route.filter(x=>x==="quiz"?d.postQuiz?.complete:done(d,x)).length;
    const total=Math.max(1,vocab?vocab.rows.length:inQuiz?z.deck.length:route.length);
    const position=vocab?Math.min(vocab.index+1,total):inQuiz?Math.min(z.index+1,total):Math.min(n,total);
    const header='<header class="study-header today-focus-header">'+action("edit","← 返回计划")+'<div class="study-round"><div class="study-title"><strong>'+(checking?"词汇检查":inQuiz?"今日小测":"今日学习计划")+'</strong><span>'+position+' / '+(route.length||inQuiz||vocab?total:0)+'</span></div><div class="study-progress" role="progressbar" aria-label="当前进度" aria-valuemin="0" aria-valuemax="'+total+'" aria-valuenow="'+position+'"><i style="width:'+100*position/total+'%"></i></div></div>'
      +(showingWord?action("favorite",state.wordbook.includes(detailId(w))?"✓ 已收藏":"＋ 生词本",false,'aria-pressed="'+state.wordbook.includes(detailId(w))+'"'):"<span></span>")+'</header>';
    const direct=!checking&&!peek&&!inQuiz&&directScope(phase,"listen")&&stageList(d,phase).length?action("vocab-direct","直接听写",true,'data-scope="'+phase+'"'):"";
    const pause=!checking&&!peek&&(inQuiz?!d.postQuiz.complete:!all)?'<div class="today-stage-tools"><div class="today-stage-name"><span aria-hidden="true">'+icons[phase]+'</span><p class="today-stage-label">'+taskName(phase)+'</p></div>'+direct+action("pause-stage","今天跳过",false,'data-stage="'+phase+'"')+(inQuiz&&!all?action("exit-quiz","返回学习"):"")+'</div>':"";
    const last=d.lastResult;
    const feedback=!checking&&!inQuiz&&!peek&&last?'<p class="today-focus-feedback" role="status">'+(last.grammar?"语法答对了！":'<b lang="en">'+esc(last.word)+'</b> · '+(last.right?(last.self?"已标记认识":"答对了")+(last.due?"，下次复习 "+esc(last.due):""):"明天再复习"))+'</p>':"";
    const peekContent=peek&&skipped(d,peek)?'<h2 id="today-stage-title" tabindex="-1">'+taskName(peek)+'</h2><p>今天先跳过了这项，进度还在。</p><div class="today-buttons">'+action("unpause-stage","加回今天",true,'data-stage="'+peek+'"')+action("resume","返回学习")+'</div>':peek==="grammar"&&done(d,"grammar")?grammarRecap(d):mediaKinds.has(peek)?mediaCard(d,peek):peek?'<h2 id="today-stage-title" tabindex="-1">'+labels[peek]+'</h2><p>'+(wordsPhase.has(peek)&&!stageList(d,peek).length?"今天没有安排这一项。":"这项已经做完了。")+'</p><div class="today-buttons">'+action("resume",all?"回今日小测":"继续今天的学习",true)+(peek==="review"&&d.extraDue?action("more-review","再复习一小批"):"")+(wordsPhase.has(peek)?vocabTestButtons(d,peek):"")+'</div>':"";
    root.innerHTML=header+taskNavigation(d,phase);
    if(phase==="finish"){
      const finished=route.some(x=>x!=="quiz"&&done(d,x));
      root.innerHTML+=vocabLauncher(d)+'<section class="panel study-main today-single today-dock">'+routeArt+'<h2 id="today-stage-title" tabindex="-1">'+(finished?"今天的学习到站啦":"今天先休息一下")+'</h2><p>跳过的内容不算学完，点上方的「已跳过」任务可以加回来。</p><div class="today-buttons">'+go("dashboard","回首页")+action("edit","返回计划")+'</div></section>';
      return;
    }
    if(checking){root.innerHTML+='<section class="panel study-main today-single">'+(vocab?vocabTestCard(d,vocab):vocabHub(d))+'</section>';return;}
    root.innerHTML+=vocabLauncher(d)+pause+wordGroupNavigation(d,groupPhase,preview||w)+(preview?"":feedback)
      +(preview?studyWord({...d,phase:groupPhase},preview):peek||inQuiz?'<section class="panel study-main today-single">'+(peek?peekContent:postQuizCard(d))+'</section>'
      :wordsPhase.has(d.phase)?studyWord(d):'<section class="panel study-main today-single">'+(d.phase==="grammar"?grammarCard(d):d.phase==="appendix"?appendixCard(d):d.phase==="sentence"?sentenceCard(d):mediaKinds.has(d.phase)?mediaCard(d,d.phase):followCard(d))+'</section>');
    if(preview||w)positionCurrentWord();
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
    if(!q||!t||d.grammar.complete)return;
    d.grammar.id=t.id;
    if(q.answers.some(a=>canon(a)===canon(answer))){
      d.grammar.complete=true;d.grammar.feedback="";d.lastResult={grammar:true};
      recordGrammarTopic(d.grammar,dayKey());
    }else d.grammar.feedback="这次还没答对。"+q.explanation+" 参考答案："+q.answers[0];
    save();
  }
  const visibleStudyWord=()=>root.querySelector(".today-phonics")?.getAttribute("aria-label");
  function speakStudyWord(word){
    if(word)window.SHANGHAI_PHONICS_DECK?.play(word,text=>{const el=root.querySelector(".today-audio");if(el)el.textContent=text;});
  }
  function playIfWordChanged(previous){
    const current=visibleStudyWord();
    if(current&&current!==previous)speakStudyWord(current);
  }
  function handleClick(e){
    const endpoint=e.target.closest("[data-book-endpoint]");
    if(endpoint){chooseBookEndpoint(endpoint);return;}
    if(e.target.closest("[data-teacher-quick]")){window.SHANGHAI_WORD_TASK?.prepareQuick();return;}
    const b=e.target.closest("[data-today-action]");if(!b)return;
    const cmd=b.dataset.todayAction,d=today(),w=wordsPhase.has(d.phase)?focusWord(d):null,previous=visibleStudyWord();
    if(cmd==="audio"||cmd==="speak"){
      window.SHANGHAI_DICTATION_LETTERS?.stop();
      const word=cmd==="audio"?b.dataset.text:visibleStudyWord()||w?.word;
      speakStudyWord(word);
      return;
    }
    if(cmd==="choose-word"){
      const phase=peek||d.phase;
      const chosen=wordsPhase.has(phase)&&!skipped(d,phase)?stageList(d,phase)[Number(b.dataset.index)]:null;
      if(!chosen)return;
      const key=canon(chosen.word);
      window.SHANGHAI_PHONICS_DECK?.stop();
      if(known(d.checks,key))wordPreview={phase,key};
      else if(!peek){wordPreview=null;d.candidate={phase,key};d.lastResult=null;save();}
      render();playIfWordChanged(previous);
      root.querySelector('.today-group-track [aria-current="step"]')?.focus({preventScroll:true});
      return;
    }
    if(cmd==="close-word-preview"){
      wordPreview=null;
      window.SHANGHAI_PHONICS_DECK?.stop();
      render();playIfWordChanged(previous);
      (root.querySelector('.today-group-track [aria-current="step"]')||root.querySelector("#today-stage-title"))?.focus({preventScroll:true});
      return;
    }
    wordPreview=null;
    if(cmd==="favorite"&&w){toggleFavorite(w);render();root.querySelector('[data-today-action="favorite"]')?.focus({preventScroll:true});return;}
    window.SHANGHAI_PHONICS_DECK?.stop();
    if(cmd==="edit"){d.editing=true;d.lastResult=null;d.vocabView=null;peek=null;}
    if(cmd==="resume")peek=null;
    if(cmd==="teacher-next-group"&&d.nextTeacher?.length){
      d.teacher=unique(d.nextTeacher);d.nextTeacher=[];d.carryTeacher=[];
      d.planned=true;d.editing=false;d.lastActive=true;d.phase="teacher";d.vocabView=null;d.quizOpen=false;d.lastResult=null;d.candidate=null;peek=null;
      setSkipped(d,"teacher",false);
    }
    if(cmd==="open-quiz"){
      if(!hasUnit(d))return;
      if(!d.planned)addWords(d,suggestedWords(d));
      d.planned=true;d.editing=false;d.vocabView=null;bookEditing=false;
      d.quizOpen=!skipped(d,"quiz");peek=d.quizOpen?null:"quiz";
    }
    if(cmd==="exit-quiz"){d.quizOpen=false;peek=null;}
    if(cmd==="recap-grammar"&&d.grammar.complete){d.editing=false;d.vocabView=null;peek="grammar";}
    if(cmd==="vocab-hub"){d.vocabView="hub";peek=null;}
    if(cmd==="vocab-exit"){d.vocabView=null;peek=null;}
    if(cmd==="vocab-direct"&&b.dataset.scope===d.phase){openVocabTest(d,d.phase,"listen",false,true);peek=null;}
    if(cmd==="vocab-test"||cmd==="vocab-redo"){openVocabTest(d,b.dataset.scope,b.dataset.mode,cmd==="vocab-redo",b.dataset.direct==="true");peek=null;}
    if(cmd==="vocab-sail"||cmd==="vocab-direct"||((cmd==="vocab-test"||cmd==="vocab-redo")&&b.dataset.mode==="listen")){
      save();render();
      root.querySelector("#today-stage-title")?.focus({preventScroll:true});
      launchFerryDictation(d);
      return;
    }
    if(cmd==="vocab-forgot")vocabTestAnswer(d,"");
    if(cmd==="vocab-next"){
      const test=vocabSession(d);
      if(test&&!test.complete&&test.responses[test.index]){
        delete test.draft;
        if(test.index+1===test.rows.length)test.complete=true;
        else test.index++;
      }
    }
    if(cmd==="jump"){
      d.vocabView=null;
      const target=b.dataset.stage;
      if(skipped(d,target))peek=target;
      else if(target==="quiz"){d.quizOpen=true;peek=null;}
      else if(order.includes(target)){
        peek=done(d,target)?target:null;
        if(!peek){d.quizOpen=false;d.phase=target;d.lastActive=true;d.lastResult=null;}
      }
    }
    if(cmd==="open-book-picker"||cmd==="close-book-picker"){
      bookEditing=cmd==="open-book-picker";render();
      if(bookEditing)root.querySelector("#today-book-title")?.focus();
      else root.querySelector(".plan-route [data-today-action=open-book-picker]")?.focus();
      return;
    }
    if(cmd==="pause-stage"||cmd==="unpause-stage"){
      const target=b.dataset.stage;
      setSkipped(d,target,cmd==="pause-stage");
      if(target==="quiz")d.quizOpen=cmd==="unpause-stage";
      if(cmd==="unpause-stage"&&order.includes(target)&&pending(d,target))d.phase=target;
      d.lastResult=null;peek=null;
    }
    if(cmd==="quiz-answer"||cmd==="quiz-forgot")postQuizAnswer(d,cmd==="quiz-forgot"?"":d.postQuiz?.deck[d.postQuiz.index]?.options?.[Number(b.dataset.opt)]);
    if(cmd==="quiz-next"&&d.postQuiz?.responses[d.postQuiz.index]&&!skipped(d,"quiz")){
      delete d.postQuiz.draft;
      if(d.postQuiz.index+1>=d.postQuiz.deck.length)d.postQuiz.complete=true;
      else d.postQuiz.index++;
    }
    if(cmd==="start"){
      if(!hasUnit(d))return;
      if(!d.planned)addWords(d,suggestedWords(d));
      bookEditing=false;
      d.planned=true;d.editing=false;d.lastActive=true;d.quizOpen=false;
    }
    if(cmd==="more-review"){peek=null;setSkipped(d,"review",false);fillReview(d,dayKey(),true);d.quizOpen=false;d.phase="review";d.lastResult=null;}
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
    if(cmd.startsWith("sentence-")&&d.phase==="sentence"&&!peek&&!done(d,"sentence")){
      const {st,round,words,id}=sentenceRound(d),i=Number(b.dataset.tile);
      const editable=round.result!=="right";
      if(cmd==="sentence-add"&&editable&&Number.isInteger(i)&&i>=0&&i<words.length&&!round.picks.includes(i)){round.picks.push(i);round.result="";}
      if(cmd==="sentence-take"&&editable){round.picks=round.picks.filter(x=>x!==i);round.result="";}
      if(cmd==="sentence-undo"&&editable){round.picks.pop();round.result="";}
      if(cmd==="sentence-reset"&&editable){round.picks=[];round.result="";}
      if(cmd==="sentence-hint"&&editable)round.hint=!round.hint;
      if(cmd==="sentence-check"&&editable&&round.picks.length===words.length)round.result=round.picks.every((x,j)=>words[x]===words[j])?"right":"wrong";
      if(cmd==="sentence-said"&&id===0&&!editable)st.said=true;
      if(cmd==="sentence-done"&&id===1&&!editable){
        st.complete=true;
        data.sentenceCursor[st.unit]=Math.max(data.sentenceCursor[st.unit]||0,st.index+1);
        d.lastResult=null;
      }
      save();render();
      const by=key=>root.querySelector('[data-today-action="'+key+'"]:not([disabled])');
      const focus=cmd==="sentence-check"?(by("sentence-said")||by("sentence-done")||by("sentence-check")):
        cmd==="sentence-add"?(by("sentence-add")||by("sentence-check")):
        cmd==="sentence-take"?root.querySelector('[data-today-action="sentence-add"][data-tile="'+i+'"]'):
        cmd==="sentence-said"||cmd==="sentence-done"?root.querySelector("#today-stage-title"):
        (by(cmd)||by("sentence-add"));
      focus?.focus({preventScroll:true});
      if(cmd==="sentence-said"||cmd==="sentence-done")window.scrollTo(0,0);
      return;
    }
    if(cmd==="media-done"&&mediaKinds.has(b.dataset.kind)&&(d.phase===b.dataset.kind||peek===b.dataset.kind)){
      const kind=b.dataset.kind, clip=mediaState(d,kind);
      if(clip.settled!=="watched"){
        clip.settled="watched";
        data.mediaCursor[kind]=Math.max(data.mediaCursor[kind]||0,clip.index+1);
      }
      peek=null;d.lastResult=null;
    }
    if(cmd==="follow-done"){const position=root.querySelector("#today-position input")?.value.trim();d.follow={...d.follow,unit:d.unit,position,done:true};d.lastResult=null;}
    save();render();playIfWordChanged(previous);
    if(cmd==="recall")root.querySelector("#today-answer input")?.focus({preventScroll:true});
    if(["start","edit","open-quiz","exit-quiz","recap-grammar","pause-stage","unpause-stage","familiar","unfamiliar","forgot","follow-done","media-done","grammar-choice","appendix-answer","appendix-forgot","appendix-next","sentence-said","sentence-back","sentence-done","more-review","jump","resume","quiz-answer","quiz-forgot","quiz-next","vocab-hub","vocab-test","vocab-direct","vocab-redo","vocab-exit","vocab-forgot","vocab-next"].includes(cmd)){window.scrollTo(0,0);(root.querySelector("#today-stage-title")||root.querySelector(".today-plan h2"))?.focus({preventScroll:true});}
  }
  root.addEventListener("click",handleClick);
  root.addEventListener("pointerover",e=>{
    const tile=e.target.closest("[data-book-endpoint]");
    if(e.pointerType==="mouse"&&tile&&tile.form.elements.last.value==="")paintBookRange(tile.form,Number(tile.dataset.bookEndpoint));
  });
  root.addEventListener("pointerout",e=>{
    const list=e.target.closest(".plan-book-calendar");
    if(list&&!list.contains(e.relatedTarget))paintBookRange(list.closest("form"));
  });
  root.addEventListener("keydown",e=>{
    const tile=e.target.closest("[data-book-endpoint]");if(!tile)return;
    const tiles=[...tile.form.querySelectorAll("[data-book-endpoint]")], i=tiles.indexOf(tile);
    const cols=getComputedStyle(tile.closest(".plan-book-calendar")).gridTemplateColumns.split(" ").length;
    const by={ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:tiles.length-1};
    if(!Object.hasOwn(by,e.key))return;
    e.preventDefault();
    const next=tiles[Math.max(0,Math.min(by[e.key],tiles.length-1))];
    tile.tabIndex=-1;next.tabIndex=0;next.focus();
  });
  root.addEventListener("input",e=>{
    if(e.target.name!=="answer"||!["today-vocab-answer","today-quiz-answer"].includes(e.target.form?.id))return;
    const d=today(), test=e.target.form.id==="today-vocab-answer"?vocabSession(d):d.postQuiz;
    if(test&&!test.responses[test.index]){test.draft=e.target.value.slice(0,200);save();}
  });
  root.addEventListener("change",e=>{
    const el=e.target,d=today();
    if(el.id==="today-unit"&&unitsBy.has(el.value)){
      data.preferredUnit=el.value;
      if(d.unit!==el.value){
        d.followByUnit||={};if(d.follow.unit===d.unit)d.followByUnit[d.unit]=d.follow;
        d.unit=el.value;d.follow=d.followByUnit[d.unit]||{};
      }
    }else if(el.id==="today-grammar"&&!d.grammar.complete&&gramBy.has(el.value)){
      d.grammar={id:el.value};
    }else return;
    save();render();
    if(el.id==="today-grammar")root.querySelector(".plan-inline-grammar summary")?.focus({preventScroll:true});
    else root.querySelector("#"+el.id)?.focus({preventScroll:true});
  });
  root.addEventListener("submit",e=>{
    e.preventDefault();
    const d=today(), f=new FormData(e.target), previous=visibleStudyWord();
    if(e.target.id==="today-book-select"){
      const {u}=labelCourse(d), rows=bookSpan(u,f.get("first")??"",f.get("last")??"");
      if(!rows.length)return;
      const stay=d.book.filter(x=>x.unit!==u.id), complete=d.book.filter(x=>x.unit===u.id&&known(d.checks,canon(x.word)));
      d.book=unique([...stay,...complete,...rows]);
      d.skipBook=d.book.length===0;if(!d.skipBook)setSkipped(d,"book",false);d.manualBook=true;d.candidate=null;bookEditing=false;
      save();render();
      (root.querySelector("#today-book-result")||root.querySelector(".plan-route [data-today-action=open-book-picker]"))?.focus();
      return;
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
    } else if(e.target.id==="today-vocab-answer"){
      window.SHANGHAI_PHONICS_DECK?.stop();
      vocabTestAnswer(d,f.get("answer"));
    } else if(e.target.id==="today-quiz-answer"){
      window.SHANGHAI_PHONICS_DECK?.stop();
      postQuizAnswer(d,f.get("answer"));
    } else if(e.target.id==="today-appendix-answer"){
      appendixAnswer(d,f.get("answer"));
    } else if(e.target.id==="today-position"){
      const position=String(f.get("position")||"").trim();
      d.follow={...d.follow,unit:d.unit,position};
    } else return;
    save();render();playIfWordChanged(previous);
    if(e.target.id!=="today-position"){window.scrollTo(0,0);root.querySelector("#today-stage-title")?.focus({preventScroll:true});}
  });

  window.SHANGHAI_STUDY_TODAY={show(){peek=null;wordPreview=null;render();},registerFavorites,brief(){
    const d=today(),route=routeTasks(d,suggestedWords(d).length?suggestedWords(d):d.book);
    const n=route.filter(x=>x==="quiz"?d.postQuiz?.complete:done(d,x)).length;
    const next=route.find(x=>x==="quiz"?!d.postQuiz?.complete:pending(d,x));
    return {done:n,total:route.length,started:Boolean(d.planned),remaining:next?taskName(next):"到站休息",unit:unitsBy.get(d.unit)?.label};
  }};
})();
