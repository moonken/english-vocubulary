"""Verify plan → card flow, recap, spaced review, and next-day assignment cursor."""
import os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("TASK_BASE", "http://127.0.0.1:8799/")
key = "shanghai-vocab:study-today:v1"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE", "/tmp/chromium"), args=["--no-sandbox"])
    for width in (1366, 375, 320):
        c = browser.new_context(viewport={"width":width, "height":850}, has_touch=width<600, reduced_motion="reduce")
        p = c.new_page()
        p.set_default_timeout(8000)
        errors, audio = [], []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.route("https://dict.youdao.com/**",lambda route:(audio.append(route.request.url),route.abort()))
        date = lambda day: p.clock.set_fixed_time(datetime(2026,12,day,3,tzinfo=timezone.utc))
        date(14)
        p.goto(base,wait_until="load")
        p.locator('#task-home [data-nav=assignment]').click()
        p.locator('summary',has_text="粘贴老师").click()
        p.locator('#task-paste').fill("ability\nwarm up\nfly a kite | 放风筝\narrive")
        p.locator('#task-import-size').fill("2")
        p.locator('[data-ordered="1"]').click()
        p.locator('#view-assignment [data-nav=study-today]').click()
        def click(action):
            p.locator('[data-today-action="'+action+'"]').click()
        def pick(word):
            p.locator('.today-words').get_by_text(word,exact=True).locator('..').locator('input').check()
        def ledger():
            return p.evaluate("(k)=>JSON.parse(localStorage.getItem(k))",key)
        def same_card(word):
            expect(p.locator(".today-phonics")).to_have_attribute("aria-label",word)
        expect(p.locator(".today-plan-line")).to_have_count(5)
        p.locator("#today-unit").select_option("6a-4")
        pick("warm up")
        click("start")
        expect(p.locator(".today-plan")).to_have_count(0)
        same_card("warm up")
        expect(p.locator(".today-focus .study-title span")).to_have_text("1 / 4")
        click("familiar")
        same_card("ability")
        expect(p.locator(".today-phonics .phonics-chunk")).to_have_count(4)
        expect(p.locator(".today-notes")).to_contain_text("Sue has the ability to succeed in business.")
        expect(p.locator(".today-notes")).to_contain_text("常用词组")
        click("speak")
        p.wait_for_timeout(300)
        assert any("audio=ability" in url for url in audio), audio
        click("favorite")
        expect(p.get_by_role("button",name="✓ 已收藏")).to_be_visible()
        click("edit")
        expect(p.locator(".today-plan-line")).to_have_count(5)
        click("start")
        p.reload()
        same_card("ability")
        expect(p.locator("#loading-mask")).to_be_hidden()
        expect(p.locator(".sidebar")).to_be_hidden()
        assert p.locator("#study-today-content").evaluate("(e)=>e.scrollWidth <= e.clientWidth + 1")
        if width in (375,1366):
            p.screenshot(path=f"/tmp/english-focus-{width}.png")
        click("unfamiliar")
        expect(p.locator(".today-stage-label")).to_have_text("一个语法点")
        q=p.evaluate("GRAMMAR_TOPICS.find(t=>t.id==='who-what').questions[0]")
        if q["type"]=="choice":
            p.get_by_role("button",name=q["answers"][0],exact=True).click()
        else:
            p.locator("#today-grammar-answer input").fill(q["answers"][0])
            p.locator("#today-grammar-answer button").click()
        expect(p.locator(".today-stage-label")).to_have_text("B 站课文跟读")
        expect(p.locator(".today-follow a")).to_have_attribute("href","https://www.bilibili.com/video/BV15x1eBYEez/?p=5")
        p.locator("#today-position input").fill("06:20")
        click("follow-done")
        expect(p.locator("#today-stage-title")).to_have_text("今天的计划做完了")
        state=ledger()
        assert len(state["days"]["2026-12-14"]["checks"])==2
        assert state["words"]["ability"]["due"]=="2026-12-15"
        assert state["words"]["warm up"]["due"]=="2026-12-17"
        assert state["days"]["2026-12-14"]["follow"]["position"]=="06:20"
        assert p.evaluate("localStorage.getItem('shanghai-vocab:v1:rewards')") is None
        date(15)
        p.reload()
        expect(p.locator(".today-teacher-preview")).to_have_text("fly a kite、arrive")
        click("start")
        expect(p.locator("#today-answer input")).to_be_visible()
        p.locator("#today-answer input").fill("ability")
        p.locator("#today-answer button").click()
        same_card("fly a kite")
        click("favorite")
        p.reload()
        expect(p.get_by_role("button", name="✓ 已收藏")).to_be_visible()
        click("recall")
        p.locator("#today-answer input").fill("fly a kite")
        p.locator("#today-answer button").click()
        same_card("arrive")
        date(16)
        p.reload()
        expect(p.locator(".today-plan-line")).to_have_count(5)
        click("start")
        same_card("arrive")
        assert not errors,errors
        c.close()
        print(f"{width}px: plan, instant advance, phonics, Youdao request, favorites, deduplication, next-day review and resume passed",flush=True)
