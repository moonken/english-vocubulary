from playwright.sync_api import sync_playwright,expect
from concurrent.futures import ThreadPoolExecutor
import os,re,urllib.request
base=os.environ.get("GRAMMAR_BASE","http://127.0.0.1:8795/")
pool=ThreadPoolExecutor(12)
cache={}
def fetch(url):
 with urllib.request.urlopen(url,timeout=40) as r:return r.headers.get_content_type(),r.read()
def fulfill(route):
 url=route.request.url.split('#')[0]
 if not url.startswith(base):return route.abort()
 if url not in cache:cache[url]=pool.submit(fetch,url)
 mime,body=cache[url].result()
 if mime=='text/html':
  for src in re.findall(rb'(?:src|href)="([^"]+\.(?:js|css)\?v=[^"]+)"',body):
   k=base+src.decode()
   if k not in cache:cache[k]=pool.submit(fetch,k)
 route.fulfill(status=200,content_type=mime,body=body)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
 for w in (1366,375,320):
  ctx=browser.new_context(viewport={"width":w,"height":850},has_touch=w<600,reduced_motion="reduce")
  if base.startswith('https'):ctx.route('**/*',fulfill)
  ctx.add_init_script("""localStorage.setItem('shanghai-vocab:grammar:v1', JSON.stringify({level:'advanced',wrong:[],results:{}}));""")
  p=ctx.new_page();p.set_default_timeout(10000);errs=[]
  p.on('pageerror',lambda error:errs.append(str(error)))
  p.goto(base+'?v=unit4-interactive&topic=who-what#grammar',wait_until="load",timeout=80000)
  expect(p.locator("#gi-title")).to_be_visible()
  expect(p.locator('[data-gi-focus=subject]')).to_have_attribute('aria-pressed','true')
  expect(p.locator(".gi-active p")).to_have_text("Who interviewed Tom after the match?")
  p.locator("[data-gi-focus=object]").click()
  expect(p.locator(".gi-active p")).to_have_text("Who did Lucy interview after the match?")
  assert p.locator(".gi-active strong").all_text_contents()==['Who did','interview']
  p.locator("[data-gi-demo-num='1']").click()
  expect(p.locator(".gi-active p")).to_have_text("What broke the window?")
  p.locator("[data-gi-focus=object]").click()
  expect(p.locator(".gi-active p")).to_have_text("What did a falling branch break?")
  def pick(*chunks):
   for chunk in chunks:p.locator(".gi-bank").get_by_role("button",name=chunk,exact=True).click()
  def check():p.locator("[data-gi-action=check]").click()
  def nextq():p.locator("[data-gi-action=next]").click()
  def good():
   check()
   expect(p.locator(".gi-note")).to_have_attribute("data-state","good")
   expect(p.locator(".gi-note")).to_contain_text("拼对了")
  pick("What","did","Nina","played","before dinner")
  check()
  expect(p.locator(".gi-note")).to_contain_text("did 已经表示过去")
  expect(p.locator(".gi-error")).to_have_text("played")
  p.locator(".gi-work").get_by_role("button",name="移除 before dinner").click()
  p.locator(".gi-work").get_by_role("button",name="移除 played").click()
  pick("play","before dinner");good();nextq()
  pick("Who","did","win","the swimming race","yesterday");check()
  expect(p.locator(".gi-error")).to_have_text("did")
  p.locator("[data-gi-action=reset]").click()
  pick("Who","won","the swimming race","yesterday");good();nextq()
  pick("What","startled","the dog");good();nextq()
  pick("Who","did","our guide","meet","at the station");good();nextq()
  expect(p.locator(".gi-sentence")).to_contain_text("Nina played volleyball")
  assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
  p.locator('[data-gr-action=start]').click()
  expect(p.locator('#gr-question-title')).to_have_text('第 1 / 4 题')
  p.locator('[data-gr-action=back]').click();expect(p.locator("#gi-title")).to_be_visible()
  p.locator('[data-gr-level=advanced]').click();expect(p.locator('#grammar-interaction')).to_have_count(0)
  if w==375 and os.environ.get("GRAMMAR_SCREENSHOT"):
   p.locator('[data-gr-level=basic]').click();p.locator('#grammar-interaction').scroll_into_view_if_needed();p.screenshot(path=os.environ["GRAMMAR_SCREENSHOT"])
  assert not errs,errs
  print(f"PASS {w}px: two demos, four practice rounds, targeted hints, regular quiz",flush=True)
  ctx.close()
 browser.close()

