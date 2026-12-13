"""Regenerate word audio from textbook-data.js with Linux Flite and ffmpeg."""
import ctypes as c
import json
import re
import subprocess
import tempfile
import wave
from pathlib import Path
root = Path(__file__).resolve().parent.parent
data = root / "textbook-data.js"
fl = c.CDLL("libflite.so.1", mode=c.RTLD_GLOBAL)
fl.flite_init()
voice_lib = c.CDLL("libflite_cmu_us_slt.so.1")
register = voice_lib.register_cmu_us_slt
register.argtypes = [c.c_char_p]
register.restype = c.c_void_p
voice = register(None)
fl.flite_text_to_wave.argtypes = [c.c_char_p,c.c_void_p]
fl.flite_text_to_wave.restype = c.c_void_p
fl.cst_wave_save_riff.argtypes = [c.c_void_p,c.c_char_p]
fl.cst_wave_save_riff.restype = c.c_int
fl.delete_wave.argtypes = [c.c_void_p]
books = json.loads(subprocess.check_output(["node","-e",
 f"global.window={{}};require({json.dumps(str(data))});console.log(JSON.stringify(window.TEXTBOOK_WORDS));"]))
paths = root / "assets/textbook"
paths.mkdir(parents=True, exist_ok=True)
overrides = {"ICT":"I C T", "a.m.":"A M", "p.m.":"P M", "record":"record; to record",
             "lab":"lab", "minute":"minute", "TCM":"T C M"}
with tempfile.TemporaryDirectory() as tmp:
 tmp = Path(tmp)
 clip, joined = tmp / "clip.wav", tmp / "joined.wav"
 for b in books:
  for num,u in enumerate(b["units"],1):
   audio = []
   with wave.open(str(joined),"wb") as dest:
    dest.setparams((1,2,16000,0,"NONE","not compressed"))
    frame = 0
    u.pop("offset", None)
    for w, *_ in u["rows"]:
     phrase = overrides.get(w,re.sub(r"\s*\([^)]*\)","",w)).strip()
     x=fl.flite_text_to_wave(phrase.encode(),voice)
     assert x
     try:
      assert fl.cst_wave_save_riff(x,str(clip).encode())==0
     finally:
      fl.delete_wave(x)
     with wave.open(str(clip),"rb") as src:
      assert src.getframerate()==16000 and src.getnchannels()==1
      raw = src.readframes(src.getnframes())
      samples = src.getnframes()
     pad = 4000
     dest.writeframesraw(bytes(pad*2)+raw+bytes(pad*2))
     audio.append([round(frame/16000+.10,4),round((frame+pad+samples)/16000+.09,4)])
     frame+=pad+samples+pad
    dest.writeframesraw(bytes(8000))
   subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(joined),"-c:a","libmp3lame","-b:a","24k",str(paths/(f"{b['id']}-{num}.mp3"))],check=True)
   u["audio"]=audio
out = ["// 单元词头与课本对应；中文是本项目编写的简明练习提示。","window.TEXTBOOK_WORDS = ["]
for b in books:
 meta={k:v for k,v in b.items() if k not in ("units","audio")}
 out.append(json.dumps(meta,ensure_ascii=False)[:-1]+', "units": [')
 for u in b["units"]:
  out.append(json.dumps({k:v for k,v in u.items() if k!="rows"},ensure_ascii=False)[:-1]+', "rows": [')
  out.extend("  "+json.dumps(row,ensure_ascii=False)+"," for row in u["rows"])
  out.append("]},")
 out.append(']},')
out.append("];")
data.write_text("\n".join(out)+"\n")
