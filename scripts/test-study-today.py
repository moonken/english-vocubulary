"""Test the five-stage checklist, real recall, deduplication and next-day continuation."""
import os, json
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8799/")
task_key="shanghai-vocab:teacher-task:v1"
daily_key="shanghai-vocab:study-today:v1"
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
 for width in (1366,375,320):
  c=browser.new_context(viewport={"width":width,"height":850},has_touch=width<600,reduced_motion="reduce")
  p=c.new_page();p.set_default_timeout(12000);errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  p.clock.set_fixed_time(datetime(2026,12,14,12,tzinfo=timezone.utc))
  p.goto(base,wait_until="load",timeout=90000)
  # Choose the teacher list by exact dictionary text, including one overlap with the textbook.
  p.locator('#task-home [data-nav=assignment]').click()
  p.locator('summary',has_text="粘贴老师").click()
  p.locator('#task-paste').fill("score\nwarm up\nsports ground\nfly a kite | 放风筝")
  p.locator('#task-import-size').fill("2");p.locator('[data-ordered="1"]').click()
  expect(p.locator(".task-count")).to_have_text("2 个词")
  p.locator('#view-assignment [data-nav=study-today]').click()
  expect(p.locator("#study-today-title")).to_be_visible()
  assert p.locator(".today-stages button").count()==5
  expect(p.locator(".today-stages [data-stage=review] small")).to_have_text("无到期词")
  def stage(name):p.locator('.today-stages [data-stage="'+name+'"]').click()
  def answer(text):
   p.locator('#today-answer input').fill(text)
   p.locator('#today-answer button').click()
  def study(text):
   p.locator('[data-today-action=recall]').click();answer(text)
  stage("book")
  p.locator("#today-unit").select_option("6a-4")
  box=p.locator('.today-words label',has_text="sports ground").locator("input")
  box.check()
  box=p.locator('.today-words label',has_text="warm up").locator("input")
  box.check()
  expect(p.locator(".today-word h3")).to_have_text("sports ground")
  p.locator('[data-today-action=deck]').click()
  expect(p.locator("#assignment-card")).to_be_visible()
  p.locator('#assignment-card [data-deck-action=close]').click()
  study("sports ground")
  study("warm up")
  expect(p.locator(".today-stages [data-stage=book] small")).to_have_text("2 / 2")
  expect(p.locator(".today-stages [data-stage=teacher] small")).to_have_text("1 / 2")
  stage("teacher")
  expect(p.locator(".today-word h3")).to_have_text("score")
  p.locator('[data-today-action=recall]').click()
  p.reload()
  expect(p.locator('.today-stages [data-stage=teacher]')).to_have_attribute("aria-current","step")
  expect(p.locator('#today-answer input')).to_be_visible()
  answer("socre")
  expect(p.locator(".today-stages [data-stage=teacher] small")).to_have_text("2 / 2")
  ledger=p.evaluate("(k)=>JSON.parse(localStorage.getItem(k)).words",daily_key)
  assert ledger["score"]["box"]==0 and ledger["warm up"]["box"]==1
  assert ledger["score"]["due"]==ledger["warm up"]["due"]=="2026-12-15"
  stage("grammar")
  expect(p.locator("#today-grammar")).to_have_value("who-what")
  p.locator('[data-today-action=grammar-choice][data-opt="1"]').click()
  expect(p.locator(".today-feedback")).to_contain_text("这次还没答对")
  p.locator('[data-today-action=grammar-choice][data-opt="0"]').click()
  expect(p.locator(".today-stages [data-stage=grammar] small")).to_have_text("已完成")
  stage("follow")
  expect(p.get_by_role("link",name="打开本单元分集 ↗")).to_have_attribute("href","https://www.bilibili.com/video/BV15x1eBYEez/?p=5")
  p.locator('#today-position input').fill("06:21")
  p.locator('#today-position button').click()
  p.reload()
  expect(p.locator('#today-position input')).to_have_value("06:21")
  expect(p.locator(".today-stages [data-stage=follow] small")).to_have_text("未完成")
  p.locator('[data-today-action=follow-done]').click()
  expect(p.locator(".today-stages [data-stage=follow] small")).to_have_text("已完成")
  expect(p.get_by_text("今天五项都做完了",exact=False)).to_be_visible()
  # Select an unstudied textbook word before closing; tomorrow it was not magically learned.
  stage("book")
  p.locator(".today-picker").first.locator("summary").click()
  p.locator('.today-words label',has_text="gym").locator("input").check()
  expect(p.locator(".today-word h3")).to_have_text("gym")
  p.locator('[data-today-action=recall]').click()
  p.clock.set_fixed_time(datetime(2026,12,15,12,tzinfo=timezone.utc))
  p.reload()
  expect(p.locator('.today-stages [data-stage=book]')).to_have_attribute("aria-current","step")
  expect(p.locator('#today-answer input')).to_be_visible()
  answer("gym")
  stage("teacher")
  expect(p.locator(".today-word h3")).to_have_text("sports ground")
  # Both expected next words were taken from the original order; yesterday's first two are not repeated.
  store=p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",task_key)
  assert [x["word"] for x in store["selected"]]==["sports ground","fly a kite"]
  stage("review")
  expect(p.locator('.today-stages [data-stage=review] small')).to_have_text("0 / 3")
  expect(p.locator("#today-answer input")).to_be_visible()
  while p.locator("#today-answer input").count():
   word=p.evaluate("""(k)=>{const d=JSON.parse(localStorage.getItem(k)).days['2026-12-15'];return d.review.find(w=>!d.checks[w.word.toLowerCase()]).word;}""",daily_key)
   answer(word)
  ledger=p.evaluate("(k)=>JSON.parse(localStorage.getItem(k)).words",daily_key)
  assert ledger["warm up"]["due"]=="2026-12-18" and ledger["score"]["due"]=="2026-12-16"
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),width
  assert not errors,errors
  print(f"PASS {width}px: five stages, exact homework and book scope, same-word dedup, review grading, cross-day resume and correct next batch",flush=True)
  c.close()
 browser.close()
