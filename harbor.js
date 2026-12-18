// 沪上夜航：沿用日积分，拼词本身不改动卡片的自评、复习间隔或模拟日。
(() => {
  const dialog = document.getElementById("harbor");
  const $ = selector => dialog.querySelector(selector);
  const art = $("#harbor-art");
  const board = $("#harbor-board");
  const notice = $("#harbor-message");
  const pool = WORDS.filter(w => /^[a-z]{3,8}$/.test(w.word));
  const eligible = new Set(pool.map(w => w.id));
  const ports = ["十六铺","外滩","陆家嘴","北外滩","杨浦大桥","吴淞口"];
  const opening = ["boat","moon","river","tower","bridge"].map(name=>pool.find(w=>w.word===name));
  let route, step, item, tiles, picked, solved, assisted, gained, mistakes, bonus, sound=false, audio, advanced=false;
  let assigned, advancing=false, transition=0;
  const input=$("#harbor-answer");
  const typed=()=>input.value.normalize("NFKD").toLowerCase().replace(/[^a-z]/g, "");
  const spelling = () => assigned ? item.letters : item.word;
  const dictating=()=>Boolean(assigned?.dictation);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const points = () => $("#harbor-score").textContent = gained;
  const glyphs = {
    speaker: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
    hint: '<path d="M9 17h6c0-4 4-4 4-9a7 7 0 0 0-14 0c0 5 4 5 4 9ZM10 21h4"/>',
    erase: '<path d="M2 12l6-8h14v16H8zM11 9l6 6m0-6-6 6"/>',
    arrow: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
    check: '<path d="m4 12 5 5L20 6"/>'
  };
  const icon = k => '<svg viewBox="0 0 24 24" aria-hidden="true">'+glyphs[k]+'</svg>';
  const say = (s,kind="")=>{notice.className=kind; notice.textContent=s;};
  function chime(notes) {
    if (!sound || !audio) return;
    const t = audio.currentTime;
    notes.forEach((hz,i)=>{
      const at=t+i*.085, osc=audio.createOscillator(), gain=audio.createGain();
      osc.frequency.value=hz; osc.type="sine";
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(.07,at+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,at+.42);
      osc.connect(gain).connect(audio.destination);
      osc.start(at); osc.stop(at+.45);
    });
  }
  function plan() {
    const due = getTodayTask().due.filter(w=>eligible.has(w.id));
    const saved = state.wordbook.map(id=>WORD_BY_ID.get(id)).filter(w=>w && eligible.has(w.id));
    const today = readRewards().words;
    const first = opening.filter(w=>!today[w.id]);
    const missed = pool.filter(w=>today[w.id]?.points===0);
    const choices = [...missed, ...due, ...shuffleItems(saved), ...first, ...shuffleItems(pool)];
    const unique = [...new Map(choices.map(w=>[w.id,w])).values()];
    bonus = new Set(due.map(w=>w.id));
    return [...unique.filter(w=>!today[w.id]?.points),...unique.filter(w=>today[w.id]?.points)].slice(0,5);
  }
  function start(words) {
    route=words||plan(); step=0; gained=0; mistakes=[];
    if(assigned) bonus=new Set();
    points();
    art.innerHTML=window.harborArt(0,route.length);
    $("#harbor-run").hidden=false;
    $("#harbor-finish").hidden=true;
    $("#harbor-level").textContent=dictating()?assigned.label:assigned?"老师作业航线":advanced?"进阶航线":"拼词航线";
    $("#harbor-hard").hidden=Boolean(assigned);
    dialog.classList.toggle("ferry-assigned",Boolean(assigned));
    dialog.classList.toggle("ferry-dictation",dictating());
    const exit=dictating()?"返回今日学习":assigned?"返回作业词单":"返回学习总览";
    $("#harbor-close").setAttribute("aria-label",exit);
    $("#harbor-close").title=exit;
    $("#harbor-hint").title=assigned?"补上一个字母":"用提示后按重试计分";

    next(true);
  }
  function updatePort() {
    $("#harbor-count").textContent=step+" / "+route.length;
    const dotCount=Math.min(route.length,10);
    const lit=Math.floor(step*dotCount/route.length);
    $("#harbor-dots").innerHTML=Array.from({length:dotCount},(_,i)=>'<i class="'+(i<lit?'lit':i===lit?'here':'')+'"></i>').join("");
    const port=step===route.length-1?5:Math.min(4,1+Math.floor(step*5/route.length));
    $("#harbor-port").textContent=step===route.length?"抵达吴淞口":"下一站 · "+ports[port];
  }
  function next(fresh=false) {
    transition++; advancing=false;
    if(assigned){assigned.stop?.();stopPlayback();}
    if(step===route.length) return finish();
    item=route[step]; picked=[]; solved=false; assisted=false;
    tiles=[];
    if(!dictating()){
      const letters=[...spelling()];
      if(advanced) letters.push(...shuffleItems([..."abcdefghijklmnopqrstuvwxyz"].filter(c=>!letters.includes(c))).slice(0,2));
      tiles=shuffleItems(letters);
      if (tiles.join("").startsWith(spelling())) tiles.push(tiles.shift());
    }
    updatePort();
    $("#harbor-kind").textContent=dictating()?"听词拼写":assigned?"我的作业词单":bonus.has(item.id)?"到期复习":state.wordbook.includes(item.id)?"生词本":"看词义，拼英文";
    const meaning=item.meaning?.trim()||"";
    $("#harbor-clue").textContent=dictating()?(meaning||"先听，再拼出这个词"):(meaning.split(/[；;]/)[0].slice(0,60)||"先听，再拼出这个词");
    $("#harbor-word-audio").hidden=!assigned;
    $("#harbor-clue").classList.toggle("long",$("#harbor-clue").textContent.length>11);
    $("#harbor-pos").textContent=dictating()?"":item.pos||"";
    const voice=$("#harbor-voice"), controls=dictating()?window.SHANGHAI_DICTATION_LETTERS?.controls({compact:true}):"";
    $("#harbor-voice-controls").innerHTML=controls||"";
    $("#harbor-voice-controls").hidden=!controls;
    voice.hidden=!dictating();
    input.value="";
    input.removeAttribute("aria-invalid");
    $("#harbor-skip-word").hidden=!dictating();
    $("#harbor-example").textContent="";
    $("#harbor-example").hidden=true;
    board.classList.remove("won","entering");
    void board.offsetWidth;
    board.classList.add("entering");
    $("#harbor-tray").innerHTML=tiles.map((c,i)=>'<button class="letter" data-key="'+i+'" aria-label="字母 '+c+'">'+c+'</button>').join("");
    $("#harbor-slots").innerHTML=dictating()?"":[...spelling()].map((c,i)=>'<button class="slot" data-slot="'+i+'"></button>').join("");
    $("#harbor-tray").style.setProperty("--letters",tiles.length);
    $("#harbor-slots").style.setProperty("--letters",spelling().length);
    $("#harbor-hint").disabled=false;
    say(dictating()?"用键盘拼写，按回车或点「确认拼写」。短语可输入空格，也可以报字母。":assigned&&item.word.toLowerCase()!==spelling()?"这一题只拼字母，不用输入空格或标点。":advanced?"有两个多余字母，看看能不能找出来。":"点选字母或直接打字，拼好后按回车。");
    paint();
    if(dictating()){
      if(window.SHANGHAI_DICTATION_LETTERS?.startFor(voice,fresh))board.focus({preventScroll:true});
      else input.focus();
    }else board.focus({preventScroll:true});
  }
  function paint() {
    const full=dictating()?Boolean(typed()):picked.length===spelling().length;
    dialog.querySelectorAll(".letter").forEach((el,i)=>{
      el.disabled=solved||picked.includes(i);
      el.classList.toggle("taken",picked.includes(i));
    });
    dialog.querySelectorAll(".slot").forEach((el,i)=>{
      el.textContent=tiles[picked[i]]||"";
      el.disabled=solved||i>=picked.length;
      el.classList.toggle("current",!solved&&i===picked.length);
      el.classList.toggle("filled",i<picked.length);
      el.setAttribute("aria-label",i<picked.length?"移除 "+tiles[picked[i]]:"第 "+(i+1)+" 个空格");
    });
    $("#harbor-undo").disabled=solved||!picked.length;
    $("#harbor-skip-word").disabled=solved;
    $("#harbor-hint").disabled=solved||full;
    $("#harbor-word-audio").disabled=advancing;
    $("#harbor-check").disabled=advancing||(!solved&&!full);
    $("#harbor-check").innerHTML=advancing?"正在读音…":solved?(step===route.length?"查看航海日志":"下一站")+icon("arrow"):"确认拼写"+icon("check");
  }
  function add(i) {
    if(solved||picked.length===spelling().length||picked.includes(i)||!tiles[i]) return;
    const from=$('[data-key="'+i+'"]').getBoundingClientRect();
    picked.push(i); paint();
    const el=$('[data-slot="'+(picked.length-1)+'"]'), to=el.getBoundingClientRect();
    if(!reduced.matches) el.animate([
      {transform:"translate("+(from.x-to.x)+"px,"+(from.y-to.y)+"px) scale(.78)",opacity:.5},
      {transform:"translateY(-5px) scale(1.08)",offset:.78},{transform:"none"}
    ],{duration:300,easing:"cubic-bezier(.22,.8,.28,1)"});
    chime([330*Math.pow(2,picked.length/12)]);
  }
  function remove(i) {
    if(solved||i<0||i>=picked.length)return;
    picked.splice(i,1);paint();
  }
  function award(correct) {
    if(assigned)return {points:0,label:""};
    return recordQuizReward(item.id,correct,{due:bonus.has(item.id), retry:assisted});
  }
  function miss(hint) {
    if(hint && picked.length===spelling().length-1 && picked.every((j,i)=>tiles[j]===spelling()[i])) {say("最后一个字母留给你，选好后确认拼写。","try");return;}
    if(!assisted) { award(false); mistakes.push(item); }
    assisted=true;
    const prefix=picked.findIndex((j,i)=>tiles[j]!==spelling()[i]);
    if(prefix>=0) picked.length=prefix;
    if(hint && picked.length<spelling().length) add(tiles.findIndex((c,i)=>c===spelling()[picked.length]&&!picked.includes(i)));
    paint();
    if(!reduced.matches&&!hint) $("#harbor-slots").animate([0,-6,5,-3,0].map(x=>({transform:"translateX("+x+"px)"})),{duration:290});
    say(hint?(assigned?"已补上一个字母，接着试。":"已补上一个字母，本词按重试计分。"):picked.length?"开头拼对了！接着试，不扣分。":"再想想第一个字母吧。想不起来可以用提示。","try");
    chime([330,294]);
  }
  function check() {
    if(advancing) return;
    if(solved) return next();
    if(dictating()){
      if(!typed())return;
      if(typed()!==spelling()){
        if(!assisted)mistakes.push(item);
        assisted=true;
        input.setAttribute("aria-invalid","true");
        say("拼写还不对，再听一遍试试。","try");
        input.focus();input.select();
        return;
      }
      settle(false);return;
    }
    if(picked.length!==spelling().length) return;
    if(picked.map(i=>tiles[i]).join("")!==spelling()) return miss(false);
    settle(false);
  }
  async function readAndAdvance(word){
    const round=++transition;
    assigned?.stop?.();stopPlayback();
    const audioToken=phonicsToken;
    let timer;
    try{
      await playAudio(audioPath(word),3000);
    }catch{
      if(round!==transition||!dialog.open)return;
      if(audioToken===phonicsToken){
        await Promise.race([
          speakEnglish(word.word,audioToken,"整词发音暂不可用"),
          new Promise(resolve=>{timer=setTimeout(resolve,2300);})
        ]);
        clearTimeout(timer);
        if(audioToken===phonicsToken)stopPlayback();
      }
    }
    if(round!==transition||!dialog.open)return;
    timer=setTimeout(()=>{if(round===transition&&dialog.open)next();},300);
  }
  function settle(skipped){
    advancing=!skipped;
    if(dictating()){
      window.SHANGHAI_DICTATION_LETTERS?.stop();
      $("#harbor-voice-controls").hidden=true;
      if(skipped)$("#harbor-voice").hidden=true;
    }
    if(skipped&&!assisted){assisted=true;mistakes.push(item);}
    solved=true;
    const reward=award(!skipped);
    assigned?.solved?.(item,!assisted);
    gained+=reward.points;step++;
    board.classList.add("won");
    paint(); updatePort(); points();
    window.moveShip(step,route.length);
    say(skipped?"先看正确拼写，再去下一站。":(step===route.length?"到港啦！":"拼对了！")+(assigned?"":"  "+reward.label),skipped?"try":"success");
    const example=$("#harbor-example");
    example.textContent=assigned?item.word+(item.meaning?" · "+item.meaning:""):(item.example||item.meaning);example.hidden=false;
    if(skipped)$("#harbor-check").focus({preventScroll:true});
    else void readAndAdvance(item);
    if(!reduced.matches) {
      const count=$("#harbor-score");
      count.animate([{transform:"scale(1)"},{transform:"scale(1.5)"},{transform:"scale(1)"}],{duration:460});
      dialog.querySelectorAll(".slot").forEach((slot,i)=>slot.animate([{transform:"none"},{transform:"translateY(-9px)"},{transform:"none"}],{duration:350,delay:i*50}));
    }
  }
  function finish() {
    $("#harbor-run").hidden=true;$("#harbor-finish").hidden=false;
    const remain=assigned?.remaining?.() || 0;
    $("#harbor-summary").textContent=dictating()?"本趟听写 "+route.length+" 词 · 独立拼对 "+(route.length-mistakes.length)+" 词"+(remain?" · 还有 "+remain+" 词":" · 本组已练完"):"拼对 "+route.length+" 词 · 独立完成 "+(route.length-mistakes.length)+" 词 · "+(assigned?(remain?"还有 "+remain+" 个作业词":"这组作业词已练过"):"本航次 +"+gained+" 分");
    $("#harbor-new").textContent=assigned?(remain?(dictating()?"继续下一趟":"继续练下一段"):dictating()?"查看听写结果":"回到作业词单"):"再航一轮";
    $("#harbor-list").innerHTML=route.map(w=>'<li><b>'+escapeHtml(w.word)+'</b><span>'+escapeHtml(w.meaning.split(/[；;]/)[0])+'</span><small>'+(mistakes.includes(w)?(dictating()?"待复习":"已改对"):"独立完成")+'</small></li>').join("");
    $("#harbor-retry").hidden=dictating()||!mistakes.length;
    $("#harbor-retry").textContent="再练 "+mistakes.length+" 个难词";
    $("#harbor-new").focus({preventScroll:true});
  }
  function showDialog() {
    if(dialog.open)return;
    stopPlayback();dialog.showModal();document.body.classList.add("harbor-open");
  }
  function open() {
    if(dialog.open)return;
    if(assigned){assigned=null;route=null;advanced=false;}
    showDialog();
    if(!route)start();
    else if(!$("#harbor-run").hidden)board.focus({preventScroll:true});
  }
  window.SHANGHAI_HARBOR = {openAssigned(rows, options){
    const words=rows.filter(w=>w.letters && /^[a-z]+$/.test(w.letters));
    if(!words.length)return;
    assigned=options;advanced=false;showDialog();start(words);
  }};
  $("#harbor-word-audio").onclick=()=>{
    if(!dictating()){assigned?.audio?.(item,s=>{if(s)say(s,"try");});return;}
    const round=++transition;
    const voice=$("#harbor-voice"), service=window.SHANGHAI_DICTATION_LETTERS;
    service?.stop();
    Promise.resolve(assigned?.audio?.(item,s=>{if(s&&round===transition)say(s,"try");})).catch(()=>{}).finally(()=>{
      if(dialog.open&&round===transition&&!solved)service?.startFor(voice);
    });
  };
  $("#harbor-skip-word").onclick=()=>{if(dictating()&&!solved)settle(true);};
  $("#harbor-voice").addEventListener("submit",e=>{e.preventDefault();check();});
  input.addEventListener("input",()=>{if(dictating()&&!solved){input.removeAttribute("aria-invalid");paint();}});
  input.addEventListener("beforeinput",e=>{if(solved)e.preventDefault();});
  $("#harbor-check").addEventListener("pointerdown",e=>{if(dictating()&&document.activeElement===input)e.preventDefault();});
  $("#harbor-sound").innerHTML=icon("mute");
  $("#harbor-hint").innerHTML=icon("hint")+"提示";
  $("#harbor-undo").innerHTML=icon("erase")+"撤回";
  $("#harbor-sound").onclick=()=>{
    try {
      audio ||= new AudioContext();
      audio.resume();sound=!sound;
      $("#harbor-sound").setAttribute("aria-pressed",String(sound));
      $("#harbor-sound").innerHTML=icon(sound?"speaker":"mute");
      chime([523,784]);
    } catch {say("此浏览器暂不支持音效。");}
  };
  $("#harbor-check").onclick=check;
  $("#harbor-undo").onclick=()=>remove(picked.length-1);
  $("#harbor-hint").onclick=()=>{if(!solved) miss(true);};
  board.addEventListener("click",e=>{
    const btn=e.target.closest("button");
    if(!btn)return;
    if(btn.dataset.key!=null)add(+btn.dataset.key);
    if(btn.dataset.slot!=null)remove(+btn.dataset.slot);
  });
  $("#harbor-retry").onclick=()=>{if(!dictating())start(mistakes.slice());};
  $("#harbor-new").onclick=()=>{
    if(assigned){if(assigned.remaining?.())assigned.next?.();else dialog.close();return;}
    advanced=false;start();
  };
  $("#harbor-hard").onclick=()=>{advanced=true;start();};
  $("#harbor-close").onclick=()=>dialog.close();
  dialog.onclose=()=>{transition++;advancing=false;const run=assigned;run?.stop?.();stopPlayback();document.body.classList.remove("harbor-open");renderDashboard();run?.closed?.();};
  document.getElementById("harbor-launch").onclick=open;
  dialog.addEventListener("keydown",e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    e.stopPropagation();
    if($("#harbor-run").hidden)return;
    if(dictating()){
      if(e.target===input&&e.key==="Enter"){e.preventDefault();if(!e.repeat)check();}
      return;
    }
    if(e.key==="Enter"&&(!e.target.closest("button")||e.target.id==="harbor-check")){
      e.preventDefault();if(!e.repeat)check();
    } else if(e.key==="Backspace"){
      e.preventDefault();remove(picked.length-1);
    } else if(/^[A-Za-z]$/.test(e.key)&&!e.repeat){
      e.preventDefault();board.focus({preventScroll:true});
      add(tiles.findIndex((c,i)=>c===e.key.toLowerCase()&&!picked.includes(i)));
    }
  });
  if(location.hash==="#harbor"||document.documentElement.hasAttribute("data-night-ferry"))open();
})();
