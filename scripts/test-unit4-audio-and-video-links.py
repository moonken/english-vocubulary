"""Browser verification for Unit 4 audio and the six upstream video links."""
import os
from playwright.sync_api import sync_playwright,expect

base=os.environ.get("GRAMMAR_BASE","http://127.0.0.1:8795/")
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
 for width in (1366,375):
  ctx=browser.new_context(viewport={"width":width,"height":850},has_touch=width<600)
  ctx.add_init_script("""window.clipStarts=[];window.clipStops=0;
   const p=AudioBufferSourceNode.prototype, start=p.start, stop=p.stop;
   p.start=function(a,b,c){window.clipStarts.push([b,c,this.buffer.duration]);return start.apply(this,arguments);};
   p.stop=function(){window.clipStops++;return stop.apply(this,arguments);};
  """)
  p=ctx.new_page();p.set_default_timeout(12000);errs=[];requests=[]
  p.on("pageerror",lambda e:errs.append(str(e)));p.on("request",lambda r:requests.append(r.url))
  p.goto(base+"?v=unit4-follow&topic=who-what#grammar",wait_until="load")
  expect(p.locator("#gi-title")).to_be_visible()
  assert not any("unit4.mp3" in u for u in requests)
  def listen(control,text):
   count=p.evaluate("clipStarts.length");control.click()
   p.wait_for_function("n=>clipStarts.length===n+1",arg=count)
   got=p.evaluate("clipStarts.at(-1)")
   wanted=p.evaluate("k=>GI_AUDIO_MAP[k.toLowerCase()]",text)
   assert wanted==got[:2] and got[2]>got[0]+got[1],(wanted,got)
  demo=p.locator("[data-gi-demo]");lab=p.locator("[data-gi-lab]")
  demo.locator("summary",has_text="单词点读").click()
  listen(demo.get_by_role("button",name="听单词：Lucy",exact=True),"Lucy")
  listen(demo.get_by_role("button",name="听原句：Lucy interviewed Tom after the match.",exact=True),"Lucy interviewed Tom after the match.")
  assert p.evaluate("clipStops")>=1
  listen(demo.get_by_role("button",name="听问句：Who did Lucy interview after the match?",exact=True),"Who did Lucy interview after the match?")
  expect(lab.get_by_role("button",name="听正确问句",exact=False)).to_have_count(0)
  listen(lab.get_by_role("button",name="听原句：Nina played volleyball before dinner.",exact=True),"Nina played volleyball before dinner.")
  for token in ("What","did","Nina","play","before dinner"):
   lab.locator(".gi-bank").get_by_role("button",name=token,exact=True).click()
  listen(lab.get_by_role("button",name="听刚点的词块：before dinner",exact=True),"before dinner")
  lab.locator("[data-gi-action=check]").click()
  listen(lab.get_by_role("button",name="听正确问句：What did Nina play before dinner?",exact=True),"What did Nina play before dinner?")
  stops=p.evaluate("clipStops")
  p.locator(".main-nav [data-nav=dashboard]").click();assert p.evaluate("clipStops")>stops
  expect(p.locator(".home-special")).to_have_attribute("open","")
  p.locator(".home-special [data-nav=textbook]").click()
  unit=p.locator("[data-tb-picker=unit]")
  for i in range(6):
   unit.select_option(str(i))
   expect(p.locator("[data-tb-follow-primary]")).to_have_attribute("href","https://www.bilibili.com/video/BV15x1eBYEez/?p="+str(i+2))
  assert not any("bilibili.com" in u for u in requests)
  p.locator("[data-tb-picker=book]").select_option("1")
  expect(p.locator("[data-tb-follow-primary]")).to_have_count(0)
  p.locator("[data-tb-picker=book]").select_option("0")
  p.locator("[data-tb-pick]").first.check()
  expect(p.locator("[data-tb-action=picked-start]")).to_be_enabled()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
  assert not errs,errs
  print(f"PASS {width}px: five playback cases, no answer ahead, stop-on-leave, six video links, selected dictation",flush=True)
  ctx.close()
 browser.close()
