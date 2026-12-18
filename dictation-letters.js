/* Client-side voice and letter controls. Never start the microphone without a button click. */
(() => {
  "use strict";
  const letters="abcdefghijklmnopqrstuvwxyz";
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  const names={ay:"a",aye:"a",bee:"b",be:"b",cee:"c",see:"c",sea:"c",dee:"d",ee:"e",eff:"f",gee:"g",aitch:"h",haitch:"h",eye:"i",jay:"j",kay:"k",el:"l",ell:"l",em:"m",en:"n",oh:"o",pee:"p",cue:"q",queue:"q",ar:"r",are:"r",ess:"s",tee:"t",tea:"t",you:"u",yew:"u",vee:"v",doubleu:"w",ex:"x",why:"y",zee:"z",zed:"z",space:" ",hyphen:"-",apostrophe:"'"};
  let active=null;
  function parse(s){
    const cleaned=s.normalize("NFKC").replace(/\bdouble[\s-]+(?:u|you|yew)\b/gi,"doubleu").replace(/[.,?!;:·-]/g," ").trim();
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
  function start(form,input,btn,whole){
    if(!Speech){status(form,"这个浏览器不支持本站语音识别，可用键盘输入。");return;}
    if(active?.btn===btn){
      const session=active;
      if(session.ending)return;
      session.ending=true;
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
    try{rec=new Speech();}catch{status(form,"语音识别无法启动，可用键盘输入。");return;}
    const session={rec,form,btn,label:btn.textContent,heard:false};
    active=session;
    rec.lang="en-US";rec.interimResults=false;rec.continuous=!whole;rec.maxAlternatives=3;
    btn.setAttribute("aria-pressed","true");btn.textContent="结束收音";
    status(form,"正在打开麦克风…");
    rec.onstart=()=>{if(active===session)status(form,whole?"正在听。请读出英文单词或词组。":"正在听。请一个字母一个字母报。");};
    rec.onresult=event=>{
      if(active!==session||!form.isConnected)return;
      if(whole){
        const raw=Array.from(event.results).slice(event.resultIndex).filter(row=>row.isFinal).map(row=>row[0]?.transcript||"").join(" ");
        const heard=raw.normalize("NFKC").trim().toLowerCase().replace(/[‘’]/g,"'").replace(/[–—‑]/g,"-").replace(/[.!?,;:]+$/g,"").trim();
        if(/^[a-z]+(?:[' -][a-z]+)*$/.test(heard)){
          session.heard=true;
          change(input,heard);
          status(form,"已填入："+heard+"。可以修改，再确认拼写。");
        }
        return;
      }
      let heard="",unclear=false;
      for(let i=event.resultIndex;i<event.results.length;i++){
        const row=event.results[i]; if(!row.isFinal)continue;
        let chunk=null;
        for(let j=0;j<row.length&&chunk===null;j++)chunk=parse(row[j].transcript||"");
        if(chunk!==null)heard+=chunk;else unclear=true;
      }
      if(heard){session.heard=true;change(input,input.value+heard);status(form,"已识别："+Array.from(heard,c=>c===" "?"空格":c.toUpperCase()).join("、")+(unclear?"。有一段没听清，可以接着报。":"。可以继续报。"));}
      else if(unclear)status(form,"没听清字母，试着每个字母之间停一下。");
    };
    rec.onerror=event=>{
      if(active!==session)return;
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
    try{rec.start();}catch{stop("语音识别没能启动，请用键盘输入。");}
  }
  const key=(value,label)=>'<button type="button" class="letter-key" data-letter-control="'+value+'">'+label+'</button>';
  const voiceButtons=Speech?'<button type="button" class="button button-ghost" data-letter-control="word" aria-pressed="false">报单词</button><button type="button" class="button button-ghost" data-letter-control="voice" aria-pressed="false">报字母</button>':"";
  const voiceHelp=Speech?"可直接读单词，也可逐个报字母。浏览器语音识别可能需要联网。":"这个浏览器不支持本站语音识别，可用键盘输入。";
  function controls({compact=false}={}){
    if(compact)return '<div class="letter-dictation-actions">'+voiceButtons+'</div><p class="letter-dictation-help">'+voiceHelp+'</p><p data-letters-status class="letter-dictation-status" role="status"></p>';
    return '<div class="letter-dictation"><div class="letter-dictation-actions">'
      +voiceButtons
      +'<button type="button" class="button button-ghost" data-letter-control="undo">删最后一位</button><button type="button" class="button button-ghost" data-letter-control="clear">清空</button></div>'
      +'<p class="letter-dictation-help">'+voiceHelp+'</p>'
      +'<p class="letter-dictation-status" data-letters-status role="status"></p><details class="letter-keyboard" '+(Speech?"":"open")+'><summary>点字母拼写</summary><div class="letter-keys" role="group" aria-label="字母键盘">'
      +[...letters].map(c=>key(c,c.toUpperCase())).join("")+key("space","空格")+key("hyphen","连字符")+key("apostrophe","撇号")+'</div></details></div>';
  }
  document.addEventListener("click",event=>{
    const b=event.target.closest("[data-letter-control]");
    if(!b){if(event.target.closest("[data-nav]"))stop();return;}
    const form=b.closest("[data-letter-dictation]"), input=form?.querySelector('input[name="answer"]');if(!input)return;
    const cmd=b.dataset.letterControl;
    if(cmd==="voice"||cmd==="word"){start(form,input,b,cmd==="word");return;}
    if(cmd==="undo"){change(input,input.value.slice(0,-1));return;}
    if(cmd==="clear"){change(input,"");return;}
    const letter=cmd==="space"?" ":cmd==="hyphen"?"-":cmd==="apostrophe"?"'":cmd;
    if(letter.length===1)change(input,input.value+letter);
  },true);
  window.addEventListener("pagehide",()=>stop());
  window.addEventListener("hashchange",()=>stop());
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  window.SHANGHAI_DICTATION_LETTERS={controls,stop};
})();
