/* Client-side voice and letter controls. Night Ferry can start after the learner opens a dictation. */
(() => {
  "use strict";
  const letters="abcdefghijklmnopqrstuvwxyz";
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  const names={ay:"a",aye:"a",bee:"b",be:"b",cee:"c",see:"c",sea:"c",dee:"d",ee:"e",eff:"f",gee:"g",aitch:"h",haitch:"h",eye:"i",jay:"j",kay:"k",el:"l",ell:"l",em:"m",en:"n",oh:"o",pee:"p",cue:"q",queue:"q",ar:"r",are:"r",ess:"s",tee:"t",tea:"t",you:"u",yew:"u",vee:"v",doubleu:"w",ex:"x",why:"y",zee:"z",zed:"z",space:" ",hyphen:"-",apostrophe:"'"};
  let active=null;
  const auto=new WeakMap();
  function parse(s){
    const cleaned=s.normalize("NFKC").replace(/["“”‘’()]/g,"").replace(/\bdouble[\s-]+(?:u|you|yew)\b/gi,"doubleu").replace(/[.,?!;:·-]/g," ").trim();
    if(!cleaned)return null;
    const tokens=cleaned.split(/\s+/u), out=[];
    for(let i=0;i<tokens.length;i++){
      const t=tokens[i], lower=t.toLowerCase(), atom=/^[a-z]$/i.test(t)?lower:Object.hasOwn(names,lower)?names[lower]:null;
      if(atom!==null)out.push(atom);
      else if(/^[A-Z]{2,20}$/.test(t))out.push(lower);
      else return null;
    }
    return out.join("");
  }
  function status(form,message){
    const out=form.querySelector("[data-letters-status]");
    if(out)out.textContent=message;
  }
  function stop(message=""){
    const session=active;if(!session)return;
    active=null;
    clearTimeout(session.timer);
    session.btn.setAttribute("aria-pressed","false");
    session.btn.textContent=session.label;
    try{session.rec.abort();}catch{}
    if(message)status(session.form,message);
    else status(session.form,"已停止收音。");
  }
  function change(input,value){
    input.value=value.slice(0,200);
    input.dispatchEvent(new Event("input",{bubbles:true}));
  }
  function start(form,input,btn){
    if(!Speech){status(form,"这个浏览器不支持本站语音识别，可用键盘输入。");return;}
    if(active?.btn===btn){
      const session=active;
      if(session.ending)return;
      session.ending=true;
      if(auto.has(form))auto.set(form,false);
      status(form,"正在识别刚才的声音…");
      try{
        session.rec.stop();
        if(active===session)session.timer=setTimeout(()=>{if(active===session)stop("语音服务没有返回结果，可重试或用键盘输入。");},5000);
      }catch{stop("收音未能完成，可重试或用键盘输入。");}
      return;
    }
    stop();
    window.SHANGHAI_PHONICS_DECK?.stop();
    let rec;
    try{rec=new Speech();}catch{if(auto.has(form))auto.set(form,false);status(form,"语音识别无法启动，可用键盘输入。");return;}
    const session={rec,form,btn,label:btn.textContent,heard:false};
    active=session;
    rec.lang="en-US";rec.interimResults=true;rec.continuous=true;rec.maxAlternatives=3;
    btn.setAttribute("aria-pressed","true");btn.textContent="结束收音";
    status(form,"正在打开麦克风…");
    rec.onstart=()=>{if(active===session)status(form,"正在听。请逐个报英文字母。");};
    rec.onspeechstart=()=>{if(active===session&&!session.ending)status(form,"听到声音了，正在识别字母…");};
    rec.onresult=event=>{
      if(active!==session||!form.isConnected)return;
      let heard="",preview="",unclear=false;
      for(let i=event.resultIndex;i<event.results.length;i++){
        const row=event.results[i];
        let chunk=null;
        for(let j=0;j<row.length&&chunk===null;j++)chunk=parse(row[j].transcript||"");
        if(row.isFinal){
          if(chunk!==null)heard+=chunk;else unclear=true;
        }else if(chunk!==null)preview+=chunk;
      }
      if(heard){
        session.heard=true;
        change(input,input.value+heard);
      }
      const show=text=>Array.from(text,c=>c===" "?"空格":c.toUpperCase()).join("、");
      if(heard||preview){
        status(form,[heard&&"已填入："+show(heard),preview&&"正在识别："+show(preview),unclear&&"有一段没听清，可接着报。"].filter(Boolean).join(" · "));
      }else if(unclear){
        status(form,"这段没听清。试着每个字母分开报，例如 B、A、B、Y。");
      }
    };
    rec.onerror=event=>{
      if(active!==session)return;
      if(auto.has(form)&&event.error!=="no-speech")auto.set(form,false);
      const messages={"not-allowed":"麦克风权限未开启。可以在浏览器里开启，或用键盘输入。","service-not-allowed":"浏览器没有开放语音识别，可用键盘输入。","audio-capture":"没找到可用麦克风，可用键盘输入。","no-speech":"没听到声音。可以再点一次开始，或用键盘输入。",network:"语音服务暂时连不上，可用键盘输入。"};
      stop(messages[event.error]||"语音识别暂停，可再试一次或用键盘输入。");
    };
    rec.onnomatch=()=>{if(active===session)status(form,"没听清。可重试或用键盘输入。");};
    rec.onend=()=>{
      if(active!==session)return;
      active=null;clearTimeout(session.timer);
      btn.setAttribute("aria-pressed","false");btn.textContent=session.label;
      if(!session.heard)status(form,"没有收到可用的识别结果，可重试或用键盘输入。");
    };
    try{rec.start();}catch{if(auto.has(form))auto.set(form,false);stop("语音识别没能启动，请用键盘输入。");}
  }
  const key=(value,label)=>'<button type="button" class="letter-key" data-letter-control="'+value+'">'+label+'</button>';
  const voiceButton=Speech?'<button type="button" class="button button-ghost" data-letter-control="voice" aria-pressed="false">报字母</button>':"";
  const redoButton='<button type="button" class="button button-ghost" data-letter-control="redo">重来</button>';
  const voiceHelp=Speech?"逐个报英文字母，识别后直接填入上方拼写框。":"这个浏览器不支持本站语音识别，可用键盘输入。";
  function controls({compact=false}={}){
    if(compact)return '<div class="letter-dictation-actions">'+voiceButton+redoButton+'</div><p class="letter-dictation-help">'+voiceHelp+'</p><p data-letters-status class="letter-dictation-status" role="status"></p>';
    return '<div class="letter-dictation"><div class="letter-dictation-actions">'
      +voiceButton+redoButton
      +'<button type="button" class="button button-ghost" data-letter-control="undo">删最后一位</button></div>'
      +'<p class="letter-dictation-help">'+voiceHelp+'</p>'
      +'<p class="letter-dictation-status" data-letters-status role="status"></p><details class="letter-keyboard" '+(Speech?"":"open")+'><summary>点字母拼写</summary><div class="letter-keys" role="group" aria-label="字母键盘">'
      +[...letters].map(c=>key(c,c.toUpperCase())).join("")+key("space","空格")+key("hyphen","连字符")+key("apostrophe","撇号")+'</div></details></div>';
  }
  document.addEventListener("click",event=>{
    const b=event.target.closest("[data-letter-control]");
    if(!b){if(event.target.closest("[data-nav]"))stop();return;}
    const form=b.closest("[data-letter-dictation]"), input=form?.querySelector('input[name="answer"]');if(!input)return;
    const cmd=b.dataset.letterControl;
    if(cmd==="voice"){if(active?.btn!==b&&auto.has(form))auto.set(form,true);start(form,input,b);return;}
    if(cmd==="undo"){change(input,input.value.slice(0,-1));return;}
    if(cmd==="redo"){
      stop();
      change(input,"");
      const voice=form.querySelector('[data-letter-control="voice"]');
      if(voice){
        if(auto.has(form))auto.set(form,true);
        start(form,input,voice);
      }else status(form,"本题已清空，可用键盘重新输入。");
      return;
    }
    const letter=cmd==="space"?" ":cmd==="hyphen"?"-":cmd==="apostrophe"?"'":cmd;
    if(letter.length===1)change(input,input.value+letter);
  },true);
  window.addEventListener("pagehide",()=>stop());
  window.addEventListener("hashchange",()=>stop());
  document.addEventListener("visibilitychange",()=>{if(document.hidden){if(active&&auto.has(active.form))auto.set(active.form,false);stop();}});
  function startFor(form,fresh=false){
    if(fresh)auto.set(form,true);
    if(!auto.get(form)||document.hidden||form.hidden||active?.form===form)return false;
    const btn=form.querySelector('[data-letter-control="voice"]'), input=form.querySelector('input[name="answer"]');
    if(!btn||!input)return false;
    start(form,input,btn);
    return active?.form===form;
  }
  window.SHANGHAI_DICTATION_LETTERS={controls,stop,startFor};
})();
