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
  const printNames={u1:"考纲单词",u1p:"考纲词组",u2:"第二单元",u3:"第三单元",g6a:"六年级上册",g6b:"六年级下册",g7a:"七年级上册",g7b:"七年级下册",g8a:"八年级上册",g8b:"八年级下册"};
  const printRows=new Map();
  for(const w of window.SHANGHAI_VOCAB.words){
    const key=/^a\d+$/u.test(w.id)?"u1":w.id.split("-")[0];
    if(!Object.hasOwn(printNames,key)||!Number.isInteger(w.no))continue;
    const source="print:"+key, row={word:w.word,meaning:w.meaning||"",id:w.id,no:w.no,bookRef:"print:"+w.id};
    (catalogues[source]||=[]).push(row);printRows.set(row.bookRef,row);
  }
  const printed=source=>source.startsWith("print:");
  for(const source of Object.keys(catalogues).filter(printed))catalogues[source].sort((a,b)=>a.no-b.no);
  const rowKey=w=>w.bookRef||normalize(w.word);
  const rowLabel=w=>w.no?(w.no+" "+w.word):w.word;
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
  const selected = () => {
    const list=data.selected.map(w=>{const found=printRows.get(w.bookRef)||available.get(normalize(w.word));return found ? {...found,meaning:w.customMeaning?w.meaning:found.meaning} : w;});
    const b=activeBatch();
    return b&&(b.source==="teacher"||printed(b.source)) ? list : toSorted(list);
  };
  function activeBatch(){
    const b=data.batch, current=new Set(data.selected.map(rowKey));
    return b&&Array.isArray(b.ids)&&b.ids.length>0&&b.ids.length===current.size&&b.ids.every(id=>current.has(id)) ? b : null;
  }
  const batchSource = b => b.source==="teacher"?(data.teacherWords||[]):catalogues[b.source]||[];
  const progress = () => activeBatch()?.done || (data.adHocDone ||= Object.assign(Object.create(null),today()));
  const wasPracticed = (marks,k) => Object.hasOwn(marks,k) && Boolean(marks[k]);
  function markPracticed(w,label){
    const k=rowKey(w), b=activeBatch();
    today()[k]=label;
    if(b?.ids.includes(k)){b.done ||= Object.create(null);b.done[k]=label;if(b.ids.every(x=>wasPracticed(b.done,x))) b.finishedDay ||= date();}
    else (data.adHocDone ||= Object.create(null))[k]=label;
  }
  function startBatch(source,rows,size){
    if(!rows.length)return;
    data.selected=rows.map(record);
    data.batch={source,size,ids:rows.map(rowKey),end:rowKey(rows.at(-1)),startedDay:date(),done:Object.create(null)};
    save();
  }
  function nextBatch(b){
    const list=batchSource(b);
    const index=list.findIndex(w=>rowKey(w)===b.end);
    return index<0?[]:list.slice(index+1,index+1+b.size);
  }
  const dictionaryBatch=b=>Boolean(b&&(printed(b.source)||b.source==="exam"));
  function syncBatch(){
    const b=activeBatch();
    if(!b?.finishedDay||(!dictionaryBatch(b)&&b.finishedDay===date()))return;
    const next=nextBatch(b);
    if(next.length){
      startBatch(b.source,next,b.size);
      if(dictionaryBatch(b)&&b.finishedDay===date()){
        data.batch.queuedDay=b.finishedDay;save();
      }
      notice="接着背：从 "+rowLabel(next[0])+" 开始，这组 "+next.length+" 个词。";
    }
  }
  const btn = (a,label,primary=false,off=false) => '<button type="button" class="button '+(primary?"button-primary":"button-ghost")+'" data-task="'+a+'" '+(off?"disabled":"")+'>'+label+'</button>';
  const sound = (k,label="听发音")=>'<button type="button" class="button button-ghost task-audio" data-task-audio="'+esc(k)+'">♪ '+label+'</button>';
  let catalog=Object.hasOwn(catalogues,data.catalog)?data.catalog:"book", page=0, filter="", letter="", rangeStart="", notice="", showReview=false, quickRequested=false, quickMode=false;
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
  const dailySpecs={
    "6a-1":[["club","activity","project"],"Our club starts a new project.","我们社团开始一个新项目。",["a new project","Our club","starts"]],
    "6a-2":[["relative","album","guitar"],"The album is on the table.","相册在桌子上。",["on the table","is","The album"]],
    "6a-3":[["tofu","cabbage","carrot"],"We need tofu and cabbage.","我们需要豆腐和卷心菜。",["tofu and cabbage","We","need"]],
    "6a-4":[["sports ground","warm up","score"],"Who scored the first goal?","谁进了第一个球？",["did","Who","the race","won"]],
    "6a-5":[["goat","feed","warning"],"Please do not feed the goat.","请不要给那只山羊喂食。",["feed the goat","Please","do not"]],
    "6a-6":[["trip","local","hike"],"We plan to hike on Saturday.","我们打算周六去徒步。",["on Saturday","We plan","to hike"]],
    "6b-1":[["partner","curly","talent"],"My partner has curly hair.","我的搭档有一头卷发。",["curly hair","My partner","has"]],
    "6b-2":[["platform","litter","passenger"],"Never drop litter on the platform.","千万别在站台上乱扔垃圾。",["on the platform","Never","drop litter"]],
    "6b-3":[["festival","tradition","midnight"],"The festival ends at midnight.","节庆活动在午夜结束。",["at midnight","The festival","ends"]],
    "6b-4":[["foggy","airport","temperature"],"It is foggy near the airport.","机场附近有雾。",["near the airport","It is","foggy"]],
    "6b-5":[["reduce","recycle","bottle"],"You can recycle this bottle.","这个瓶子可以回收。",["this bottle","You can","recycle"]],
    "6b-6":[["invent","scientist","bulb"],"The scientist studied the light bulb.","这位科学家研究了灯泡。",["the light bulb","The scientist","studied"]]
  };
  const dailyUnits=window.TEXTBOOK_WORDS.flatMap(b=>b.units.map((u,j)=>{
    const id=b.id+"-"+(j+1), spec=dailySpecs[id], map=new Map(u.rows.map((r,i)=>[normalize(r[0]),fromBook(b,j,r,i)]));
    return {id,label:(b.id==="6a"?"六上":"六下")+" Unit "+(j+1),title:u.title,words:spec[0].map(w=>map.get(w)),example:spec[1],gloss:spec[2],tiles:spec[3]};
  }));
  let dailyId=dailyUnits.some(u=>u.id===data.dailyId)?data.dailyId:"6a-4";
  const chosenUnit=()=>dailyUnits.find(u=>u.id===dailyId);
  const unitPicker=()=>'<label class="task-unit-picker">选课本单元<select data-daily-unit>'+["6a","6b"].map(x=>'<optgroup label="'+(x==="6a"?"六年级上册":"六年级下册")+'">'+dailyUnits.filter(u=>u.id.startsWith(x)).map(u=>'<option value="'+u.id+'" '+(u.id===dailyId?"selected":"")+'>'+esc(u.label+" · "+u.title)+'</option>').join("")+'</optgroup>').join("")+'</select></label>';
  const isSports=()=>dailyId==="6a-4";
  const miniTiles=()=>chosenUnit().tiles;
  function dailyQuestion(d){
    const first=d.i===4, switched=first?d.swap1:d.swap2;
    if(isSports())return miniQuestions[first?(switched?1:0):(switched?3:2)];
    const list=chosenUnit().words;
    const index=first?(switched?2:0):(switched?0:1), w=list[index];
    return {
      prompt:first?"「"+w.word+"」在这课是什么意思？":"「"+w.meaning+"」用哪个词？",
      choices:list.map(x=>first?x.meaning:x.word),answer:index,tip:w.word+" 的意思是「"+w.meaning+"」。"
    };
  }
  const miniQuestions=[
    {prompt:"Lucy scored the first goal. 想问「谁进了第一个球」？",choices:["Who scored the first goal?","Who did Lucy score?","Who score the first goal?"],answer:0,tip:"问的是做动作的人。Who 替换 Lucy，scored 仍然用过去式。"},
    {prompt:"Ben won the swimming race. 想问「谁赢了游泳比赛」？",choices:["Who did Ben win?","Who won the swimming race?","Who win the swimming race?"],answer:1,tip:"Who 直接替换主语 Ben，不用加 did。"},
    {prompt:"Nina played volleyball before dinner. 想问「Nina 打了什么球」？",choices:["What played before dinner?","What did Nina played before dinner?","What did Nina play before dinner?"],answer:2,tip:"问宾语要保留 Nina；did 已表达过去，后面动词还原成 play。"},
    {prompt:"Sam played tennis on Friday. 想问「Sam 打了什么球」？",choices:["What did Sam play on Friday?","What did Sam played on Friday?","What played on Friday?"],answer:0,tip:"问宾语需用 What did Sam play，不能同时用 did 和 played。"}
  ];
  const miniTotal=6;
  data.dailyUnits ||= {};
  if(data.mini?.day && !data.dailyUnits["6a-4"])data.dailyUnits["6a-4"]=data.mini;
  delete data.mini;
  function miniState(){
    if(data.dailyUnits[dailyId]?.day!==date())data.dailyUnits[dailyId]={day:date(),i:0,seen:{}};
    return data.dailyUnits[dailyId];
  }
  function homeWordList(){
    const rows=selected();
    if(!rows.length)return "";
    const batch=activeBatch();
    const list=items=>'<ul class="task-home-words">'+items.map(w=>'<li>'+(Number.isInteger(w.no)?'<span class="task-home-word-no">'+w.no+'</span> ':"")+'<b lang="en">'+esc(w.word)+'</b></li>').join("")+'</ul>';
    return '<section class="task-home-homework" aria-labelledby="task-home-homework-title">'
      +'<div class="task-home-homework-title"><h2 id="task-home-homework-title">老师布置的词</h2><span>'+rows.length+' 个'+(batch&&printed(batch.source)?' · '+esc(printNames[batch.source.slice(6)]):"")+'</span></div>'
      +list(rows)+'</section>';
  }
  function renderHome(){
    syncBatch();
    const brief=window.SHANGHAI_STUDY_TODAY?.brief();
    const finished=brief?.started&&brief.done===brief.total;
    const label=finished?"看今天的结果":brief?.started?"继续今天的学习":"开始今天的学习";
    const copy=finished?"今天的小测做完了。明天接着学。":brief?.started?"下一步："+(brief.remaining||"继续学习"):"跟着上海五四制六年级课本，学词、练语法、跟读，最后做个小测。";
    home.innerHTML='<div class="task-home-card task-home-daily"><div><h1>今日学习</h1><p>'+esc(copy)+'</p></div><button type="button" class="button button-primary" data-nav="study-today">'+label+'</button>'+homeWordList()+'</div>';
  }
  function renderMini(){
    const d=miniState(), i=d.i, u=chosenUnit(),miniWords=u.words;
    if(i>=miniTotal){
      mini.innerHTML=unitPicker()+'<div class="panel task-panel"><h2>这 5 分钟，练完了</h2><p>你练了 '+esc(u.label)+' 的 3 个词、1 句英文和 2 道小题。</p><div class="task-actions">'+btn("mini-reset","再练一遍")+'<button class="button button-ghost" data-nav="grammar">打开完整语法专题</button><button class="button button-ghost" data-nav="dashboard">回首页</button></div></div>';
      return;
    }
    const w=miniWords[i];
    const lesson=i===miniWords.length;
    const q=dailyQuestion(d);
    const tiles=miniTiles();
    const made=Array.isArray(d.picked)?d.picked:[];
    const make=tiles.map((part,j)=>btn("mini-tile-"+j,esc(part),false,made.includes(j)||d.built)).join("");
    const practice=(isSports()?'<p>现在试着把 <b lang="en">Mia won the race.</b> 改成问「谁赢了比赛？」</p>':'<p>请按语序拼出这句话：'+esc(u.gloss)+'</p>')
      +'<div class="task-assembled" lang="en">'+(made.length?esc(made.map(j=>tiles[j]).join(" "))+(isSports()?"?":"."):"点下方词块拼句子")+'</div>'
      +'<div class="task-choices">'+make+'</div>'
      +'<div class="task-actions">'+btn("mini-build-check",isSports()?"检查问句":"检查句子",false,!made.length||d.built)+btn("mini-build-reset","重拼",false,!made.length||d.built)+'</div>'
      +(d.buildHint?'<p class="task-feedback" role="status">'+d.buildHint+'</p>':'');
    const content=w?'<h2 lang="en">'+esc(w.word)+'</h2><p>'+esc(w.meaning)+'</p>'+sound(normalize(w.word),'听这个词')
      :lesson?(isSports()?'<h2>原句变问句</h2><p lang="en">Lucy scored the first goal.</p><p lang="en"><b>Who</b> scored the first goal?</p><p>把做动作的人 <b>Lucy</b> 换成 <b>Who</b>，过去式 <b>scored</b> 不变。</p>'+sound("mini-sentence","听示范问句"):'<h2>用本单元的词拼句子</h2>'+(d.built?sound("mini-sentence","听完整句子"):""))+practice
      :'<h2>'+esc(q.prompt)+'</h2><div class="task-choices">'+q.choices.map((c,j)=>btn("mini-choice-"+j,esc(c),false,Boolean(d.right))).join("")+'</div>'
      +(d.feedback?'<p class="task-feedback" role="status">'+esc(d.feedback)+'</p>':'')+(d.switch?btn("mini-switch",isSports()?"换一句试试":"换个词再试"):"");
    mini.innerHTML=unitPicker()+'<div class="panel task-panel"><span class="section-kicker">第 '+(i+1)+' / '+miniTotal+' 步</span><progress max="'+miniTotal+'" value="'+i+'" aria-label="学习进度"></progress>'+content
      +'<p class="task-audio-status muted" role="status"></p><div class="task-actions">'+(w||(lesson&&d.built)||d.right?btn("mini-next",i===miniTotal-1?"看今天练了什么":"下一步",true):"")+'<button class="button button-ghost" data-nav="dashboard">先休息，稍后继续</button></div></div>';
  }
  function openMini(){renderMini();}
  function record(w){return {word:w.word,meaning:w.meaning||"",customMeaning:Boolean(w.customMeaning),...(w.bookRef?{bookRef:w.bookRef,no:w.no,id:w.id}:{})};}
  function addMany(rows,replace=false){
    const base=replace?[]:data.selected;
    data.selected=[...new Map([...base,...rows.map(record)].map(w=>[rowKey(w),w])).values()];
    save();
  }
  function shown(){
    const n=normalize(filter);
    return catalogues[catalog].filter(w=>(!letter||normalize(w.word).startsWith(letter))&&(!n||normalize(w.word).includes(n)||String(w.meaning).includes(n)||String(w.no??"")===n));
  }
  function renderRows(){
    const rows=shown();
    page=Math.max(0,Math.min(page,Math.ceil(rows.length/pageSize)-1));
    document.getElementById("task-letter").innerHTML=["",..."abcdefghijklmnopqrstuvwxyz"].map(l=>'<button type="button" data-task-letter="'+l+'" aria-pressed="'+(letter===l)+'">'+(l?l.toUpperCase():"全部")+'</button>').join("");
    document.getElementById("task-result").innerHTML=rows.length?'<p class="muted">第 '+(page*pageSize+1)+'–'+Math.min(rows.length,(page+1)*pageSize)+' 个，共 '+rows.length+' 个词</p><ul class="task-rows">'+rows.slice(page*pageSize,(page+1)*pageSize).map((w,j)=>{
      const k=rowKey(w), idx=page*pageSize+j;
      return '<li><div>'+(w.no?'<span class="task-print-no">'+w.no+'</span>':'')+'<b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></div>'
        +'<button type="button" class="task-start" data-task-browse-card="'+esc(k)+'">拼读卡</button><button type="button" class="task-start" data-task-from="'+esc(k)+'" aria-label="从 '+esc(w.word)+' 开始选一段" title="第 '+(idx+1)+' 个">从这选</button></li>';
    }).join("")+'</ul><div class="task-actions">'+btn("prev","上一页",false,page===0)+btn("next","下一页",false,(page+1)*pageSize>=rows.length)+'</div>':'<p class="task-empty">这次没找到。可以换个搜法，或在「粘贴老师的词单」里加进去。</p>';
  }
  function openAssignmentCards(k,trigger,oneWord){
    const deck=oneWord?[oneWord]:selected();
    if(!deck.length)return;
    const done=progress();
    const at=k ? deck.findIndex(w=>rowKey(w)===k) : deck.findIndex(w=>!wasPracticed(done,rowKey(w)));
    cancel();stopPlayback();
    const retain=Boolean(root.querySelector(".task-picked")?.open);
    window.SHANGHAI_PHONICS_DECK?.show({
      words:deck,index:Math.max(at,0),trigger,
      onAdvance:oneWord?null:w=>{markPracticed(w,"card");save();},
      onClose:oneWord?null:()=>{showReview=retain;const countEl=root.querySelector("#task-selected");if(countEl)countEl.innerHTML=selectionBox();renderHome();
        const restore=k?[...root.querySelectorAll("[data-task-card]")].find(b=>b.dataset.taskCard===k):root.querySelector('[data-task="phonics"]');
        restore?.focus({preventScroll:true});
      }
    });
  }
  function selectionBox(){
    const rows=selected(), sailed=progress(), remaining=rows.filter(w=>!wasPracticed(sailed,rowKey(w))).length, b=activeBatch();
    const after=b?nextBatch(b)[0]:null;
    const done=b?b.ids.findIndex(k=>!wasPracticed(sailed,k)):-1;
    const cursor=b?'<div class="task-cursor"><b>背词位置已保存</b><p>'+(remaining?
      (done>0?'已练到 '+esc(rowLabel(rows[done-1]))+'。':'这组从 '+esc(rowLabel(rows[0]))+' 开始。')+' 还有 '+remaining+' 个词，明天也会先接着练。':
      '本批结束于 '+esc(rowLabel(rows.at(-1)))+'。'+(after?'下一天自动从 '+esc(rowLabel(after))+' 开始，仍按每次 '+b.size+' 个取词。':'已到这份词表末尾。'))+'</p></div>':"";

    return '<h2>我的作业词单 <span class="task-count">'+rows.length+' 个词</span></h2><p class="muted">'+(rows.length?(b?"本批":"今日")+"已练 "+(rows.length-remaining)+" / "+rows.length+" 个。不改旧积分。":"按起点选一组，或粘贴老师给的词。")+'</p>'+cursor
      +(rows.length?'<details class="task-picked" '+(showReview?"open":"")+'><summary>查看已选词</summary><ul class="task-rows">'+rows.map(w=>'<li><div>'+(w.no?'<span class="task-print-no">'+w.no+'</span>':'')+'<b lang="en">'+esc(w.word)+'</b><span>'+esc(w.meaning)+'</span></div>'+'<button type="button" class="task-start" data-task-card="'+esc(rowKey(w))+'">拼读卡</button>'+sound(rowKey(w),'听')+'</li>').join("")+'</ul></details>':"")
      +'<div class="task-actions">'+btn("phonics","用拼读卡背词",true,!rows.length)+btn("sail",remaining?"带这组词出航":"再练这组词",true,!rows.length)+btn("dictation","听写这组词",false,!rows.length)+btn("spell","看中文拼写",false,!rows.some(w=>w.meaning))
      +(data.quiz?.ids?.length&&!data.quiz.done?btn("resume","继续上次练习"):"")+'</div>';
  }
  function rangeFor(source,input,count){
    const list=catalogues[source], value=normalize(input), byNo=printed(source);
    const match=byNo&&/^([0-9]+)(?:\s*(?:-|~|至|到)\s*([0-9]+))?$/u.exec(value);
    const lo=match?Number(match[1]):null, hi=match?.[2]?Number(match[2]):null;
    const i=list.findIndex(w=>byNo?w.no===lo:normalize(w.word)===value);
    const size=hi===null?Number(count):hi-lo+1;
    const validSize=Number.isInteger(size)&&size>=1&&size<=100;
    const choices=!byNo&&i<0&&value ? list.filter(w=>normalize(w.word).startsWith(value)).slice(0,6) : [];
    const beyond=hi!==null&&hi>list.at(-1).no;
    const rows=i>=0&&validSize&&!beyond?list.slice(i,i+size):[];
    return {rows,choices,size,explicit:hi!==null,message:!value?(byNo?"输入原书起始编号，或直接填一段编号。":"输开头几个字母，点选起点。"):i<0?(byNo?"这一栏没有该起始编号，请核对纸书栏目和编号。":choices.length?"点选起点单词。":"当前词库没有这个起点，试试换个拼写或词库。"):beyond?"结束编号超出这一栏的范围。":"每组请选 1–100 条，起始编号不能大于结束编号。"};
  }
  function renderRange(){
    const start=root.querySelector("#task-range-word"), size=root.querySelector("#task-range-size");
    if(!start||!size)return;
    const {rows:preview,choices,size:n,explicit,message}=rangeFor(catalog,start.value,size.value);
    size.disabled=explicit;
    root.querySelector("#task-range-suggestions").innerHTML=choices.map(w=>'<button type="button" class="task-start" data-task-suggest="'+esc(w.word)+'">'+esc(w.word)+'</button>').join("");
    root.querySelector("#task-range-preview").textContent=preview.length?
      preview.length+' 个词：'+rowLabel(preview[0])+(preview.length>1?' → '+rowLabel(preview.at(-1)):'')+
      (preview.length>2?'（'+preview.slice(0,5).map(w=>w.word).join('、')+(preview.length>5?'…':'')+'）':'')+
      (preview.length<n?' · 已到词库末尾':''):message;
    for(const button of root.querySelectorAll('#task-range-form button[type="submit"]'))button.disabled=!preview.length;
  }
  function quickUI(){
    const rows=selected(), batch=activeBatch(), list=catalogues[catalog];
    const option=(value,label)=>'<option value="'+value+'" '+(catalog===value?"selected":"")+'>'+label+'</option>';
    root.innerHTML='<div class="task-layout task-quick-layout"><section class="panel task-panel task-library"><h2>老师布置的词</h2><p class="muted">按中考手册原书编号选词，不用翻字母词表。</p>'
      +'<form id="task-range-form"><div class="task-pick-line"><label>中考词库<select id="task-catalog">'+option("print:u1","考纲单词")+option("print:u1p","考纲词组")+'</select></label>'
      +'<label>起始编号<input id="task-range-word" required value="'+esc(rangeStart)+'" placeholder="例如 '+(catalog==="print:u1"?"116":"1")+'" inputmode="numeric" autocomplete="off"></label>'
      +'<label>每次背几个<input type="number" id="task-range-size" value="'+(Number(data.size)||10)+'" min="1" max="100" required></label></div>'
      +'<p class="muted">原书编号 '+list[0].no+'–'+list.at(-1).no+'</p><div id="task-range-suggestions" hidden></div><p id="task-range-preview" class="muted" aria-live="polite"></p>'
      +'<button class="button button-primary" type="submit" data-replace="1">'+(rows.length?'更新老师词单':'保存老师词单')+'</button></form><p class="task-message" role="status">'+esc(notice)+'</p></section>'
      +'<section class="panel task-panel" id="task-quick-result" tabindex="-1"><h2>已选词单'+(rows.length?' <span class="task-count">'+rows.length+' 个词</span>':'')+'</h2>'
      +(rows.length?'<ul class="task-quick-words">'+rows.map(w=>'<li>'+(w.no?'<span>'+w.no+'</span>':"")+'<b lang="en">'+esc(w.word)+'</b></li>').join("")+'</ul>'
        +(batch?'<p class="muted">'+(dictionaryBatch(batch)?'练完这组后，自动备好下一组。':'练完这组后，第二天自动接着背。')+'</p>':''):'<p class="muted">保存后，选到的词会直接显示在这里。</p>')
      +'<div class="task-actions"><button type="button" class="button button-primary" data-nav="study-today">回今日学习</button><button type="button" class="button button-ghost" data-nav="dashboard">回首页</button>'+btn("full-picker","更多选词方式")+'</div></section></div>';
    renderRange();
  }
  function catalogUI(){
    syncBatch();
    if(quickMode){quickUI();return;}
    const batch=activeBatch(), byNo=printed(catalog), list=catalogues[catalog];
    const option=(value,label)=>'<option value="'+value+'" '+(catalog===value?"selected":"")+'>'+label+'</option>';
    const printOptions=Object.entries(printNames).filter(([key])=>catalogues["print:"+key]?.length).map(([key,label])=>option("print:"+key,label)).join("");
    root.innerHTML='<div class="task-layout task-selection-layout"><section class="panel task-panel task-library"><h2>选老师布置的词</h2>'
      +'<div class="task-pick-line"><label>词库<select id="task-catalog">'+option("book","六年级课本词汇 A–Z")+option("exam","中考词库 A–Z")+'<optgroup label="中考手册 · 按原书编号">'+printOptions+'</optgroup></select></label></div>'
      +'<div class="task-insert" id="task-range"><h3>'+(byNo?'按原书编号选一组':'按字母顺序选一组')+'</h3>'+(byNo?'<p class="muted">'+printNames[catalog.slice(6)]+' · 原书编号 '+list[0].no+'–'+list.at(-1).no+'</p>':'')
      +'<form id="task-range-form"><div class="task-pick-line"><label>'+(byNo?'起始编号或编号范围':'从哪个词开始')+'<input id="task-range-word" required value="'+esc(rangeStart)+'" placeholder="'+(byNo?'例如 116 或 116–125':'输入前几个字母')+'" autocapitalize="off" autocomplete="off" spellcheck="false"></label><label>今天背几个<input type="number" id="task-range-size" value="'+(Number(data.size)||10)+'" min="1" max="100" required></label></div>'
      +'<div id="task-range-suggestions" class="task-range-suggestions"></div><p id="task-range-preview" class="muted" aria-live="polite"></p><div class="task-actions">'
      +'<button class="button button-primary" type="submit" data-replace="1">'+(data.selected.length?'换成这组词':'用这组词')+'</button>'
      +(data.selected.length&&!batch&&!byNo?'<button class="button button-ghost" type="submit">加到已选词</button>':'')+'</div></form></div>'
      +'<details class="task-insert"><summary>粘贴老师的词单</summary><form id="task-import"><label>每行一个单词或短语，也可写成「单词 | 中文」<textarea id="task-paste" rows="4" maxlength="12000" placeholder="warm up | 热身&#10;sports ground | 运动场"></textarea></label><p class="muted">如果有老师的整张表，可以按原顺序分批，下一天接着背。</p><div class="task-pick-line"><label>每批几个词<input id="task-import-size" type="number" min="1" max="100" value="'+(Number(data.size)||10)+'"></label><button type="submit" class="button button-ghost">加入我的词单</button><button type="submit" class="button button-ghost" data-ordered="1">用整张词表连续背</button></div></form></details>'
      +'<p class="task-message" role="status">'+esc(notice)+'</p><button type="button" class="button button-ghost" data-nav="study-today">回今日学习</button><button type="button" class="button button-ghost" data-nav="dashboard">回首页</button></section>'
      +'<section class="panel task-panel"><div id="task-selected">'+selectionBox()+'</div><p class="task-audio-status muted" role="status"></p><div id="task-selection-status" class="muted" aria-live="polite"></div></section>'
      +'<section class="panel task-panel task-library"><h3>找起点</h3><label class="task-single-search">找单词<input type="search" id="task-filter" value="'+esc(filter)+'" placeholder="'+(byNo?'搜编号、英文或中文':'搜英文或中文')+'"></label>'
      +'<details class="task-letter-picker" '+(letter?"open":"")+'><summary>按首字母浏览</summary><div id="task-letter" class="task-letter" role="group" aria-label="按字母筛选"></div></details><div id="task-result"></div></section></div>';
    renderRange();renderRows();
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
    data.quiz={mode,rows,ids:rows.map(rowKey),i:0,right:0,wrong:[],feedback:"",done:false};save();quizUI();
  }
  const plain = s=>normalize(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z]/g,"");
  function sail(all=false,replayed=new Set()){
    const list=selected(), sailed=progress();
    const needs=w=>all?!replayed.has(rowKey(w)):!wasPracticed(sailed,rowKey(w));
    const rows=list.filter(w=>needs(w)&&plain(w.word)).slice(0,5);
    if(!rows.length)return;
    cancel();
    window.SHANGHAI_HARBOR?.openAssigned(rows.map(w=>({...w,letters:plain(w.word)})),{
      audio:(w,status)=>window.SHANGHAI_PHONICS_DECK?.play(w.word,status),
      stop:()=>{cancel();window.SHANGHAI_PHONICS_DECK?.stop();},
      solved:(w,independent)=>{replayed.add(rowKey(w));markPracticed(w,independent?"ferry-own":"ferry-assisted");save();},
      remaining:()=>selected().filter(needs).length,
      next:()=>sail(all,replayed),
      closed:()=>{catalogUI();renderHome();}
    });
  }
  function feedback(widget,message){notice=message;const m=widget.querySelector(".task-message");if(m)m.textContent=message;}
  function open(){
    notice="";quickMode=quickRequested;quickRequested=false;
    if(quickMode){
      syncBatch();
      const source=activeBatch()?.source;
      catalog=source==="print:u1p"?"print:u1p":"print:u1";
      rangeStart=source===catalog?String(selected()[0]?.no||""):"";
    }else catalog=Object.hasOwn(catalogues,data.catalog)?data.catalog:"book";
    catalogUI();
  }
  function clickMini(e){
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.taskAudio){play(b.dataset.taskAudio==="mini-sentence"?{word:chosenUnit().example}:chosenUnit().words.find(w=>normalize(w.word)===b.dataset.taskAudio),(m)=>{const x=mini.querySelector(".task-audio-status");if(x)x.textContent=m;});return;}
    const command=b.dataset.task,d=miniState();
    if(command==="mini-reset"){data.dailyUnits[dailyId]={day:date(),i:0,seen:{}};}
    else if(command==="mini-next"){cancel();d.i++;d.feedback="";d.right=false;d.switch=false;}
    else if(command?.startsWith("mini-tile-")){d.picked ||= [];const j=Number(command.slice(10));if(!d.picked.includes(j)) d.picked.push(j);d.buildHint="";}
    else if(command==="mini-build-reset"){d.picked=[];d.buildHint="";}
    else if(command==="mini-build-check"){
      d.built=isSports()?d.picked?.join(",")==="1,3,2":d.picked?.map(j=>miniTiles()[j]).join(" ")+"."===chosenUnit().example;
      d.buildHint=isSports()?(d.built?"拼对了！Who 替换 Mia，won 保留过去式。":"先想想要问的是谁做了动作。这里 Who 替换 Mia，原来的过去式 won 还要不要保留？"):(d.built?"拼对了！可以点这里听完整句子。":"先找句首：谁做了什么？把时间或地点放到后面试试。");
    }
    else if(command==="mini-switch"){d[d.i===chosenUnit().words.length+1?"swap1":"swap2"]=true;d.feedback="";d.switch=false;}
    else if(command?.startsWith("mini-choice-")){
      const first=d.i===chosenUnit().words.length+1, swapped=first?d.swap1:d.swap2;
      const q=dailyQuestion(d);
      d.right=Number(command.slice(12))===q.answer;
      d.feedback=(d.right?"答对了！":"再试一次。")+q.tip;
      d.switch=!d.right&&!swapped;
    }else return;
    save();renderMini();renderHome();
  }
  function init(){
    if(!root||!mini)return;
    mini.addEventListener("click",clickMini);
    const changeUnit=e=>{
      if(!e.target.matches("[data-daily-unit]")||!dailyUnits.some(u=>u.id===e.target.value))return;
      cancel();stopPlayback();dailyId=e.target.value;data.dailyId=dailyId;save();
      if(e.currentTarget===mini)renderMini();renderHome();
      e.currentTarget.querySelector("[data-daily-unit]")?.focus({preventScroll:true});
    };
    home.addEventListener("change",changeUnit);
    mini.addEventListener("change",changeUnit);
    root.addEventListener("input",e=>{
      if(e.target.id==="task-filter"){filter=e.target.value;page=0;renderRows();}
      if(e.target.id==="task-range-word"){rangeStart=e.target.value;renderRange();}
      if(e.target.id==="task-range-size")renderRange();
    });
    root.addEventListener("change",e=>{
      if(e.target.id==="task-catalog"){if(!Object.hasOwn(catalogues,e.target.value))return;catalog=e.target.value;page=0;letter="";filter="";rangeStart="";if(!quickMode){data.catalog=catalog;save();}catalogUI();root.querySelector("#task-catalog")?.focus();return;}
    });
    root.addEventListener("click",e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.taskCard!==undefined){openAssignmentCards(b.dataset.taskCard,b);return;}
      if(b.dataset.taskBrowseCard!==undefined){
        const w=catalogues[catalog].find(w=>rowKey(w)===b.dataset.taskBrowseCard);
        if(w)openAssignmentCards(null,b,w);return;
      }
      if(b.dataset.taskLetter!==undefined){letter=b.dataset.taskLetter;page=0;renderRows();root.querySelector('[data-task-letter="'+letter+'"]')?.focus({preventScroll:true});return;}
      if(b.dataset.taskFrom!==undefined||b.dataset.taskSuggest!==undefined){
        const start=root.querySelector("#task-range-word");
        const row=catalogues[catalog].find(w=>rowKey(w)===b.dataset.taskFrom);
        start.value=b.dataset.taskSuggest??(row?.no??row?.word??"");
        rangeStart=start.value;
        renderRange();root.querySelector("#task-range-size")?.focus();return;
      }
      if(b.dataset.taskAudio!==undefined){const k=b.dataset.taskAudio;const w=k==="quiz"?readWords()[data.quiz.i]:printRows.get(k)||available.get(k)||selected().find(w=>rowKey(w)===k);if(w)window.SHANGHAI_PHONICS_DECK?.play(w.word,m=>{const out=root.querySelector(".task-audio-status");if(out)out.textContent=m;});return;}
      const a=b.dataset.task;
      if(a==="full-picker"){quickMode=false;catalogUI();root.querySelector("#task-catalog")?.focus();return;}
      if(a==="prev"||a==="next"){page+=a==="prev"?-1:1;renderRows();}
      if(a==="phonics")openAssignmentCards(null,b);
      if(a==="dictation"||a==="spell")startQuiz(a);
      if(a==="sail")sail(selected().every(w=>wasPracticed(progress(),rowKey(w))));
      if(a==="resume")quizUI();
      if(a==="choose"){window.SHANGHAI_PHONICS_DECK?.stop();catalogUI();}
      if(a==="retry")startQuiz(data.quiz.mode,readWords().filter(w=>data.quiz.wrong.includes(rowKey(w))));
      if(a==="qnext"){window.SHANGHAI_PHONICS_DECK?.stop();data.quiz.i++;data.quiz.feedback="";save();quizUI();}
    });
    root.addEventListener("submit",e=>{
      e.preventDefault();
      if(e.target.id==="task-range-form"){
        const start=root.querySelector("#task-range-word").value, {rows,size,message}=rangeFor(catalog,start,root.querySelector("#task-range-size").value);
        if(!rows.length){feedback(root,message);return;}
        rangeStart=start;
        if(e.submitter?.dataset.replace==="1"||!data.selected.length){
          const same=activeBatch();
          if(same?.source===catalog&&same.size===size&&same.ids.join("\n")===rows.map(rowKey).join("\n")){
            feedback(root,"已经是这组词，练习位置没有变化。");return;
          }
          if(data.selected.length&&!quickMode&&!confirm("要换成这组词吗？这会替换当前作业词单和续背位置。"))return;
          data.size=size;
          startBatch(catalog,rows,size);
        }
        else {data.size=size;addMany(rows);}
        notice="已选 "+rows.length+" 个连续词："+rowLabel(rows[0])+" → "+rowLabel(rows.at(-1));
        if(rows.length<size)notice+="（已到本词库结尾）";
        catalogUI();
        if(quickMode)root.querySelector("#task-quick-result")?.focus();
        return;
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
        if(e.submitter?.dataset.ordered==="1"){
          const size=Number(root.querySelector("#task-import-size").value);
          if(!Number.isInteger(size)||size<1||size>100){feedback(root,"每批数量请填 1–100。");return;}
          if(data.selected.length&&!confirm("要换成老师这份词表吗？这会替换当前作业词单和续背位置。"))return;
          data.teacherWords=[...new Map(rows.map(w=>[normalize(w.word),record(w)])).values()];
          data.size=size;
          startBatch("teacher",data.teacherWords.slice(0,size),size);
          notice="已记录整张词表："+data.teacherWords.length+" 个词，按粘贴的顺序每批 "+size+" 个。";
          catalogUI();return;
        }
        if(activeBatch()&&!confirm("加入零散单词会关闭这组的自动续背，确定要加入吗？"))return;
        addMany(rows);
        notice="已处理 "+rows.length+" 个词，重复词自动合并。"+(bad.length?"另有 "+bad.length+" 行不是有效的英文词条。":"");
        catalogUI();return;
      }
      if(e.target.id==="task-answer"){
        const q=data.quiz,w=readWords()[q.i], v=normalize(root.querySelector("#task-written").value);
        if(!v||q.feedback)return;
        window.SHANGHAI_PHONICS_DECK?.stop();
        const acceptable=[w.word,...(Array.isArray(w.alt)?w.alt:typeof w.alt==="string"?[w.alt]:[])];
        const correct=acceptable.some(s=>normalize(s)===v);
        q.feedback=correct?"ok":"no";if(correct)q.right++;else if(!q.wrong.includes(rowKey(w)))q.wrong.push(rowKey(w));
        markPracticed(w,correct?"quiz-own":"quiz-missed");save();quizUI();
      }
    });
    renderHome();
  }
  function dailyBridge(){
    syncBatch();
    const marks=today();
    const words=selected().map(w=>({...w,proof:knownMark(marks,rowKey(w))}));
    const count=activeBatch()?.size||words.length||null;
    return {words,count,unit:dailyId,queuedToday:activeBatch()?.queuedDay===date()};
  }
  function knownMark(marks,k){return Object.hasOwn(marks,k)?marks[k]:null;}
  function dailyPractice(word,right,method){
    const matches=selected().filter(x=>normalize(x.word)===normalize(word.word));
    if(!matches.length)return;
    // The daily lesson merges duplicate spellings; the numbered cards still retain each paper entry.
    for(const w of matches)markPracticed(w,method==="card"?"cards":right?"daily-own":"daily-missed");
    save();
  }
  window.SHANGHAI_WORD_TASK={init,open,prepareQuick(){quickRequested=true;},daily:openMini,home:renderHome,leave:cancel,dailyBridge,dailyPractice};
})();
