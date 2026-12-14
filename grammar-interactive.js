(() => {
  "use strict";
  const demos = [
    {q:"Who", subject:"Lucy", verb:"interviewed", base:"interview", object:"Tom", tail:"after the match",
      zh:"赛后，露西采访了汤姆。", askS:"谁采访了汤姆？", askO:"露西采访了谁？"},
    {q:"What", subject:"A falling branch", verb:"broke", base:"break", object:"the window", tail:"",
      zh:"一根掉下来的树枝打破了窗户。", askS:"什么打破了窗户？", askO:"掉下来的树枝打破了什么？"}
  ];
  const exercises = [
    {source:"Nina played volleyball before dinner.", target:"volleyball", q:"What", form:"object", subject:"Nina", verb:"played", base:"play", tail:"before dinner", distract:["Who"]},
    {source:"Ben won the swimming race yesterday.", target:"Ben", q:"Who", form:"subject", object:"the swimming race", verb:"won", base:"win", tail:"yesterday", distract:["What"]},
    {source:"A loud clap startled the dog.", target:"A loud clap", q:"What", form:"subject", object:"the dog", verb:"startled", base:"startle", tail:"", distract:["Who"]},
    {source:"Our guide met Chen at the station.", target:"Chen", q:"Who", form:"object", subject:"our guide", verb:"met", base:"meet", tail:"at the station", distract:["What"]}
  ];
  const esc = s => String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
  const words = a => a.filter(Boolean);
  const lowerFirst = s => s === "A falling branch" ? "a falling branch" : s;
  const shuffle = arr => {
    const a=[...arr]; for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    return a;
  };
  const answer = x => x.form==="object"
    ? words([x.q,"did",x.subject,x.base,x.tail])
    : words([x.q,x.verb,x.object,x.tail]);
  const poolFor = x => shuffle([...new Set([...answer(x),...x.distract,...(x.form==="object"?[x.verb]:["did",x.base])])]);
  const btn = (cls,attr,label,extra="") => '<button type="button" class="'+cls+'" '+attr+' '+extra+'>'+label+'</button>';
  const sourceSentence = x => words([x.subject,x.verb,x.object,x.tail]).join(" ")+".";
  const demoQuestion = (x,part) => (part==="subject"
    ? words([x.q,x.verb,x.object,x.tail])
    : words([x.q,"did",lowerFirst(x.subject),x.base,x.tail])).join(" ")+"?";
  const wordItems = s => [...new Set(s.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g)||[])];
  const speakButton = (value,label) => btn("gi-speak",'data-gi-say="'+esc(value)+'"',
    '<span aria-hidden="true">♪</span> '+esc(label),'aria-label="'+esc(label+"："+value)+'"');
  const wordShelf = (s,expanded=false) => '<details class="gi-word-shelf"'+(expanded?" open":"")+'><summary>单词点读</summary><div class="gi-bank">'+
    wordItems(s).map(w=>btn("gi-speak",'data-gi-say="'+esc(w)+'"',esc(w),'lang="en" aria-label="'+esc("听单词："+w)+'"')).join("")+'</div></details>';
  const spokenClips = () => [
    ...demos.flatMap(x=>[sourceSentence(x),demoQuestion(x,"subject"),demoQuestion(x,"object"),...wordItems(sourceSentence(x))]),
    ...exercises.flatMap(x=>[x.source,answer(x).join(" ")+"?",...wordItems(x.source),...poolFor(x)])
  ];
  function mount(root){
    if(!root) return;
    let d=0, focusPart="subject", index=0, picked=[], pool=poolFor(exercises[0]), fail=-1, solved=false;
    const demo = root.querySelector("[data-gi-demo]");
    const lab = root.querySelector("[data-gi-lab]");
    const note = root.querySelector("[data-gi-note]");
    const audioNote = root.querySelector("[data-gi-audio-note]");
    const silence = () => { window.GI_AUDIO?.stop(); if(audioNote) audioNote.textContent=""; };
    const speaking = (value) => window.GI_AUDIO?.play(value,(message)=>{ if(audioNote?.isConnected) audioNote.textContent=message; });

    function demoRender(focus){
      const x=demos[d], sub=focusPart==="subject";
      const control=(part,label)=>btn("gi-token",'data-gi-focus="'+part+'"',esc(label),
        'lang="en" aria-label="'+esc((part==="subject"?"问主语：":"问宾语：")+label)+'" aria-pressed="'+(focusPart===part)+'"');
      const pair=(part,label,translation,html)=>'<div class="gi-pair'+(focusPart===part?' gi-active':'')+'"><small>'+label+'</small><p lang="en">'+html+'</p><small>'+translation+'</small><div>'+speakButton(demoQuestion(x,part),'听问句')+'</div></div>';
      demo.innerHTML='<div class="gi-toggle" role="group" aria-label="选择疑问词">'+demos.map((v,i)=>btn("gi-switch",'data-gi-demo-num="'+i+'"',"用 "+v.q+' 提问','aria-pressed="'+(i===d)+'"')).join("")+'</div>'
        +'<div class="gi-source">'+control("subject",x.subject)+' <span lang="en">'+esc(x.verb)+'</span> '+control("object",x.object)+(x.tail?' <span lang="en">'+esc(x.tail)+'.</span>':'.')+'</div><p class="gi-subtle">'+x.zh+'</p><div class="gi-listen">'+speakButton(sourceSentence(x),'听原句')+'</div>'+wordShelf(sourceSentence(x),demo.querySelector('.gi-word-shelf')?.open)
        +'<div class="gi-pairs" aria-live="polite">'+pair("subject","问主语 · 动词保留",x.askS,'<strong>'+x.q+'</strong> '+esc(words([x.verb,x.object,x.tail]).join(" "))+'?')
        +pair("object","问宾语 · 加 did，动词还原",x.askO,'<strong>'+x.q+' did</strong> '+esc(lowerFirst(x.subject))+' <strong>'+esc(x.base)+'</strong>'+ (x.tail ? ' '+esc(x.tail):'') +'?')+'</div>'
        +'<p class="gi-cue">'+(sub?'替换做动作的人或事物，过去式 <b>'+x.verb+'</b> 不变。':'已经用 <b>did</b> 表达过去，'+x.verb+' 要还原成 <b>'+x.base+'</b>。')+'</p>';
      if(focus) demo.querySelector(focus)?.focus();
    }
    function labRender(focus){
      const x=exercises[index];
      const start=x.source.indexOf(x.target);
      const original=esc(x.source.slice(0,start))+'<mark>'+esc(x.target)+'</mark>'+esc(x.source.slice(start+x.target.length));
      const expanded = lab.querySelector(".gi-word-shelf")?.open;
      lab.innerHTML='<p class="gi-subtle">第 '+(index+1)+' / '+exercises.length+' 句 · 用 '+x.q+' 对高亮部分提问。</p><p class="gi-sentence" lang="en">'+original+'</p><div class="gi-listen">'+speakButton(x.source,'听原句')+'</div>'+wordShelf(x.source,expanded)
        +'<div class="gi-work" role="group" aria-label="已拼问句">'+(picked.length ? picked.map((j,i)=>btn("gi-token"+(i===fail?" gi-error":""),'data-gi-remove="'+i+'"',esc(pool[j]),'lang="en" aria-label="'+esc('移除 '+pool[j])+'" '+(solved?"disabled":""))).join("")+' <span aria-hidden="true">?</span>' : '<span class="gi-subtle">点下方词块，拼出的问句会出现在这里。</span>')+'</div>'
        +'<div class="gi-bank" role="group" aria-label="可选词块">'+pool.map((s,i)=>btn("gi-token",'data-gi-pick="'+i+'"',esc(s),'lang="en" '+(picked.includes(i)||solved?"disabled":""))).join("")+'</div>'
        +'<div class="gi-buttons">'+btn("button button-primary",'data-gi-action="check"',"检查问句",solved||!picked.length?"disabled":"")
        +btn("button button-ghost",'data-gi-action="reset"',"重拼",picked.length?"":"disabled")
        +btn("button button-ghost",'data-gi-action="next"',index===exercises.length-1?"回到第一句":"换一句")+(picked.length?speakButton(pool[picked[picked.length-1]],'听刚点的词块'):'')+(solved?speakButton(answer(x).join(' ')+'?','听正确问句'):'')+'</div>';
      if(focus==="bank") (lab.querySelector("[data-gi-pick]:enabled")||lab.querySelector("[data-gi-action=check]"))?.focus();
      else if(focus) lab.querySelector(focus)?.focus();
    }
    function check(){
      const x=exercises[index], need=answer(x), values=picked.map(j=>pool[j]);
      fail=values.findIndex((v,i)=>v!==need[i]);
      if(fail<0&&values.length===need.length){
        solved=true; labRender('[data-gi-action="next"]');
        note.textContent="拼对了！"+(x.form==="object"?"你保留了主语，并且让 did 后的动词用了原形。":"Who / What 替换了主语，你保留了原句的过去式。");
        note.dataset.state="good"; return;
      }
      const pos=values.indexOf("did");
      let hint;
      if(x.form==="object"&&pos>=0&&values.includes(x.verb)){
        fail=values.indexOf(x.verb);
        hint="did 已经表示过去。看看标出的动词：它应该用过去式，还是原形？";
      } else if(x.form==="subject"&&pos>=0){
        fail=pos; hint="这题问的是动作的发出者。用疑问词替换主语即可，要不要再加 did？";
      } else if(fail===0){
        hint="先用指定的疑问词开头：问人用 Who，问事物用 What。";
      } else if(fail>=0){
        hint="从高亮词块开始读。"+(x.form==="object"?"试试先问，再用 did 和保留的主语。":"问主语时，疑问词后面接原句的过去式动词。");
      } else {
        hint="开头的语序对了，再看看原句里还有哪些信息没有放进去。";
      }
      labRender(fail>=0?'[data-gi-remove="'+fail+'"]':"bank");
      note.textContent=hint; note.dataset.state="retry";
    }
    root.addEventListener("click",(e)=>{
      const b=e.target.closest("button"); if(!b||b.disabled) return;
      if(b.dataset.giSay){speaking(b.dataset.giSay);return;}
      if(b.dataset.giDemoNum!==undefined){
        silence();
        d=Number(b.dataset.giDemoNum); focusPart="subject"; demoRender('[data-gi-demo-num="'+d+'"]'); return;
      }
      if(b.dataset.giFocus){silence();focusPart=b.dataset.giFocus; demoRender('[data-gi-focus="'+focusPart+'"]'); return;}
      if(b.dataset.giPick!==undefined){picked.push(Number(b.dataset.giPick)); fail=-1; note.textContent=""; labRender("bank");}
      if(b.dataset.giRemove!==undefined){const [j]=picked.splice(Number(b.dataset.giRemove),1); fail=-1; note.textContent=""; labRender('[data-gi-pick="'+j+'"]');}
      if(b.dataset.giAction==="check"){check();return;}
      if(b.dataset.giAction==="reset"||b.dataset.giAction==="next"){
        silence();
        const next=b.dataset.giAction==="next";
        if(next){index=(index+1)%exercises.length; pool=poolFor(exercises[index]);}
        picked=[]; fail=-1; solved=false; note.textContent="";
        labRender(next?'[data-gi-action="next"]':"bank");
      }
    });
    demoRender();labRender();
  }
  window.GRAMMAR_INTERACTIVE = {mount, spokenClips, stop:()=>window.GI_AUDIO?.stop()};
})();
