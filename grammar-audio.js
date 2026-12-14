(() => {
  "use strict";
  let context, pending, node, sequence = 0, ownsSpeech=false;
  function stop() {
    sequence++;
    if (node) { try { node.stop(); } catch {} node=null; }
    if (ownsSpeech && window.speechSynthesis) speechSynthesis.cancel();
    ownsSpeech=false;
  }
  async function play(text, status) {
    stop();
    const request=sequence;
    const notify=message=>{if(sequence===request)status?.(message);};
    const clip=window.GI_AUDIO_MAP?.[text.toLowerCase()];
    const Engine=window.AudioContext||window.webkitAudioContext;
    if (clip && Engine) {
      try {
        context ||= new Engine();
        const unlocked=context.resume();
        if (!pending) {
          notify("正在载入发音…");
          pending=fetch("assets/grammar/unit4.mp3?v=1",{signal:AbortSignal.timeout(7000)}).then(r=>{
            if(!r.ok)throw Error("Grammar audio unavailable"); return r.arrayBuffer();
          }).then(b=>context.decodeAudioData(b));
          pending.catch(()=>{pending=null;});
        }
        const [buffer]=await Promise.all([pending,unlocked]);
        if(sequence!==request)return;
        const playing=context.createBufferSource();
        playing.buffer=buffer;playing.connect(context.destination);
        playing.start(0,clip[0],clip[1]);
        node=playing;
        playing.onended=()=>{playing.disconnect();if(node===playing){node=null;notify("");}};
        notify("正在播放："+text);
        return;
      } catch {}
    }
    if(sequence!==request)return;
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){
      notify("暂时无法播放发音，请再试一次。");return;
    }
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.lang="en-US";utterance.rate=.84;
    utterance.onstart=()=>notify("正在播放："+text);
    utterance.onend=()=>{if(sequence===request)ownsSpeech=false;notify("");};
    utterance.onerror=()=>{if(sequence===request)ownsSpeech=false;notify("暂时无法播放发音，请再试一次。");};
    ownsSpeech=true;
    speechSynthesis.speak(utterance);
  }
  window.GI_AUDIO={play,stop};
})();
