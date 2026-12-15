"""Per-stage and combined vocabulary checks are independent of the main lesson."""
import json, os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

base=os.environ.get("TASK_BASE","http://127.0.0.1:8910/")
daily_key="shanghai-vocab:study-today:v1"
teacher_key="shanghai-vocab:teacher-task:v1"
date="2026-12-15"
seed={"preferredUnit":"6a-4","days":{},"words":{"banana":{"word":"banana","meaning":"香蕉","box":1,"due":date}}}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (320,1366):
        page=browser.new_page(viewport={"width":width,"height":840},reduced_motion="reduce")
        errors=[]
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("https://dict.youdao.com/**",lambda route:route.abort())
        page.clock.set_fixed_time(datetime(2026,12,15,6,tzinfo=timezone.utc))
        page.add_init_script(f'''
            if (!localStorage.getItem({json.dumps(daily_key)})) {{
              localStorage.setItem({json.dumps(daily_key)}, {json.dumps(json.dumps(seed,ensure_ascii=False))});
              localStorage.setItem({json.dumps(teacher_key)}, JSON.stringify({{selected:[{{word:"ability",meaning:"能力"}}]}}));
            }}
        ''')
        page.goto(base+"#study-today")
        expect(page.locator("#loading-mask")).to_be_hidden()
        page.get_by_role("button",name="选课本词").click()
        tile=page.locator("#today-book-picker").get_by_text("date",exact=True)
        tile.click();tile.click()
        page.get_by_role("button",name="保存这段词").click()
        page.get_by_role("button",name="开始学习").click()
        expect(page.get_by_role("button",name="去测试")).to_have_count(0)
        expect(page.locator(".today-group-nav")).not_to_contain_text("banana")
        expect(page.locator(".today-group-nav [aria-current=step]")).to_have_text("第 1 词")
        page.locator("#today-answer input").fill("banana")
        page.locator("#today-answer button").click()
        page.get_by_role("button",name="去测试").click()
        expect(page.get_by_role("button",name="复习：听写")).to_be_visible()
        expect(page.get_by_role("button",name="课本词：听写")).to_have_count(0)
        expect(page.get_by_role("button",name="三项合测：听写")).to_have_count(0)
        page.get_by_role("button",name="复习：听写").click()
        expect(page.locator("#today-stage-title")).to_have_text("复习 · 听写")
        harbor=page.locator("#harbor")
        expect(harbor.locator("#harbor-level")).to_have_text("复习 · 夜航听写")
        with page.expect_request(lambda r:"dictvoice?audio=banana&" in r.url):
            harbor.locator("#harbor-word-audio").click()
        harbor.locator("#harbor-skip-word").click()
        harbor.locator("#harbor-check").click()
        harbor.locator("#harbor-new").click()
        expect(page.locator(".today-single")).to_contain_text("0 / 1")
        expect(page.locator(".today-quiz-misses")).to_contain_text("banana")
        page.get_by_role("button",name="回到学习").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","date")
        page.get_by_role("button",name="认识了").click()
        page.locator(".today-task-nav [data-stage=book]").click()
        page.get_by_role("button",name="课本词：看中文拼写").click()
        expect(page.locator(".today-word h3")).to_contain_text("日期")
        page.locator("#today-vocab-answer input").fill("date")
        page.locator("#today-vocab-answer button[type=submit]").click()
        page.get_by_role("button",name="看结果").click()
        expect(page.locator(".today-single")).to_contain_text("1 / 1")
        page.get_by_role("button",name="回到学习").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","ability")
        expect(page.locator(".today-group-nav [aria-current=step]")).to_have_text("ability")
        page.get_by_role("button",name="认识了").click()
        before=page.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",daily_key)
        page.get_by_role("button",name="去测试").click()
        expect(page.get_by_role("button",name="作业词：听写")).to_be_visible()
        page.get_by_role("button",name="三项合测：听写").click()
        expect(harbor.locator("#harbor-level")).to_have_text("三项合测 · 夜航听写")
        expect(harbor.locator("#harbor-count")).to_have_text("0 / 3")
        harbor.locator("#harbor-skip-word").click()
        harbor.locator("#harbor-check").click()
        page.reload()
        expect(page.locator(".today-single")).to_contain_text("已练 1 / 3")
        after=page.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",daily_key)
        assert before["words"]==after["words"]
        assert before["days"][date]["checks"]==after["days"][date]["checks"]
        page.get_by_role("button",name="回到学习").click()
        expect(page.locator(".today-stage-label")).to_have_text("一个语法点")
        expect(page.locator(".today-task-nav [data-stage=quiz]")).to_be_enabled()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors,errors
        print(f"PASS {width}px: per-section unlock, listening, spelling, combined session, reload, no schedule changes",flush=True)
        page.close()
    browser.close()
