"""Verify unit progress, shared phonics cards, and next-day resume."""
import os
from pathlib import Path
from urllib.parse import urlparse,parse_qs,quote
from playwright.sync_api import sync_playwright,expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8797/")
fixture=os.environ.get("YOUDAO_FIXTURES")
key="shanghai-vocab:teacher-task:v1"
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
 for width in (1366,375):
  ctx=browser.new_context(viewport={"width":width,"height":850},has_touch=width<600,reduced_motion="reduce")
  p=ctx.new_page();p.set_default_timeout(11000);errors=[];played=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  if fixture:
   def by_youd(route):
    u=urlparse(route.request.url);q=parse_qs(u.query);assert q["type"]==["1"]
    word=q["audio"][0]; src=Path(fixture)/("youdao-uk-"+quote(word))
    played.append(word)
    route.fulfill(status=200,content_type="audio/mpeg",body=src.read_bytes())
   ctx.route("https://dict.youdao.com/dictvoice?*",by_youd)
  p.goto(base,wait_until="load",timeout=90000)
  p.goto(base+'#daily',wait_until='load')
  pick=p.locator("#daily-content [data-daily-unit]")
  assert pick.locator("option").count()==12
  for v in ("6a-1","6a-2","6a-3","6a-5","6a-6","6b-1","6b-2","6b-3","6b-4","6b-5","6b-6","6a-4"):
   pick.select_option(v)
   first=p.locator("#daily-content h2")
   expect(first).to_be_visible()
   assert first.inner_text().strip()
   p.locator('#daily-content [data-task=mini-next]').click()
   assert p.locator("#daily-content h2").inner_text().strip()
  pick.select_option("6b-2")
  expect(p.locator("#daily-content h2")).to_have_text("litter")
  p.locator("#daily-content select").select_option("6a-4")
  expect(p.locator("#daily-content h2")).to_have_text("warm up")
  p.reload();expect(p.locator("#daily-content select")).to_have_value("6a-4")
  p.locator("#daily-content select").select_option("6b-5")
  p.locator('[data-task=mini-next]').click()
  expect(p.locator("#daily-content h2")).to_have_text("bottle")
  p.locator('[data-task=mini-next]').click()
  for i in (1,2,0):p.locator(f'[data-task=mini-tile-{i}]').click()
  p.locator('[data-task=mini-build-check]').click()
  expect(p.locator(".task-feedback")).to_contain_text("拼对了")
  p.locator('.main-nav [data-nav=wordbook]').click()
  expect(p.locator('#view-wordbook [data-nav=assignment],#view-wordbook [data-nav=textbook]')).to_have_count(0)
  p.goto(base+'#assignment')
  p.get_by_text("粘贴老师的词单",exact=True).click()
  p.locator("#task-paste").fill("warm up\nscore\nsports ground\nfooblorn | 自选词")
  p.locator("#task-import-size").fill("2")
  p.locator('[data-ordered="1"]').click()
  expect(p.locator(".task-cursor")).to_contain_text("这组从 warm up 开始")
  p.locator('[data-task=phonics]').click()
  deck=p.locator("#assignment-card")
  expect(deck.locator(".tb-card-word")).to_have_text("warm up")
  card_buttons=deck.locator(".tb-deck-controls button").all_text_contents()
  assert deck.locator(".tb-phonics-tile").count()>0
  if fixture:
   deck.locator('[data-deck-action=play]').click()
   p.wait_for_function("""typeof audioPlayer !== 'undefined' && audioPlayer && audioPlayer.currentTime > 0""")
   assert played[-1]=="warm up"
  # Stop after the first word; the next day must NOT jump over score.
  deck.locator('[data-deck-action=next]').click()
  expect(deck.locator(".tb-card-word")).to_have_text("score")
  deck.locator('[data-deck-action=close]').click()
  p.evaluate("""k=>{const s=JSON.parse(localStorage.getItem(k));s.batch.startedDay='2000-01-01';s.day='2000-01-01';localStorage.setItem(k,JSON.stringify(s));}""",key)
  p.reload()
  expect(p.locator(".task-cursor")).to_contain_text("还有 1 个词")
  p.locator('[data-task=phonics]').click()
  expect(deck.locator(".tb-card-word")).to_have_text("score")
  if fixture:
   deck.locator('[data-deck-action=play]').click()
   p.wait_for_function("""audioPlayer && audioPlayer.currentTime > 0 && audioPlayer.src.includes('score')""")
   assert played[-1]=="score"
  deck.locator('[data-deck-action=next]').click()
  expect(p.locator(".task-cursor")).to_contain_text("下一天自动从 sports ground 开始")
  p.reload();expect(p.locator(".task-cursor")).to_contain_text("本批结束于 score")
  p.evaluate("""k=>{const s=JSON.parse(localStorage.getItem(k));s.batch.finishedDay='2000-01-01';s.day='2000-01-01';localStorage.setItem(k,JSON.stringify(s));}""",key)
  p.reload()
  expect(p.locator(".task-cursor")).to_contain_text("这组从 sports ground 开始")
  expect(p.locator(".task-count")).to_have_text("2 个词")
  p.locator('[data-task=phonics]').click()
  expect(deck.locator(".tb-card-word")).to_have_text("sports ground")
  deck.locator('[data-deck-action=next]').click()
  expect(deck.locator(".tb-card-word")).to_have_text("fooblorn")
  expect(deck.locator(".tb-card-tip")).to_contain_text("没有已校对")
  deck.locator('[data-deck-action=close]').click()
  p.locator('.main-nav [data-nav=wordbook]').click()
  expect(p.locator('#view-wordbook [data-nav=assignment],#view-wordbook [data-nav=textbook]')).to_have_count(0)
  p.goto(base+'#textbook')
  p.locator('[data-tb-picker=book]').select_option("0");p.locator('[data-tb-picker=unit]').select_option("3")
  p.locator('[data-tb-card]').nth(2).click()
  tb=p.locator('#tb-card')
  expect(tb.locator(".tb-card-word")).to_have_text("sports ground")
  assert tb.locator(".tb-deck-controls button").all_text_contents()==card_buttons
  if fixture:
   tb.locator('[data-deck-action=play]').click()
   p.wait_for_function("""audioPlayer && audioPlayer.currentTime > 0 && audioPlayer.src.includes('sports')""")
   assert played[-1]=="sports ground"
  tb.locator('[data-deck-action=next]').click()
  expect(tb.locator(".tb-card-word")).to_have_text("gym")
  tb.locator('[data-deck-action=close]').click()
  p.locator('[data-tb-pick]').nth(2).check()
  expect(p.locator('[data-tb-action=picked-start]')).to_be_enabled()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
  assert not errors,errors
  print(f"PASS {width}px: 12 packs, retained progress, unified phonics, teacher list order, partial/next-day rollover, textbook vs assignment audio",flush=True)
  ctx.close()
 browser.close()
