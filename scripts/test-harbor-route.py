"""Today's task choices, independent cursors, resuming, and accessible mobile width."""
import os
from playwright.sync_api import sync_playwright, expect
base = os.environ.get("TASK_BASE","http://127.0.0.1:8844/")
key = "shanghai-vocab:study-today:v1"
with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (320, 1366):
        context=browser.new_context(viewport={"width":width,"height":900},reduced_motion="reduce")
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda error: errors.append(str(error)))
        page.clock.install(time="2026-12-15T02:00:00Z")
        page.goto(base+"#study-today")
        stage=lambda x: page.locator('.today-task-nav [data-stage="'+x+'"]')
        act=lambda x: page.locator('[data-today-action="'+x+'"]')
        page.locator('#today-unit').select_option("6a-4")
        expect(page.locator(".plan-route-line")).to_have_count(10)
        expect(page.locator(".today-plan input[type=checkbox]")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        act("start").click()
        expect(stage("book")).to_have_attribute("aria-current","step")
        act("familiar").click()
        act("pause-stage").click()
        expect(stage("book")).to_contain_text("已跳过")
        page.reload()
        expect(stage("book")).to_contain_text("已跳过")
        act("edit").click()
        expect(page.locator('[data-plan-stage=book] .plan-task-state')).to_have_text("已跳过")
        expect(page.locator(".today-plan input[type=checkbox]")).to_have_count(0)
        act("start").click()
        for x in ("grammar","appendix","sentence","video","speaking","follow"):
            expect(stage(x)).to_have_attribute("aria-current","step")
            act("pause-stage").click()
        expect(page.locator("#today-stage-title")).to_have_text("今日小测")
        record=lambda: page.evaluate("(key)=>JSON.parse(localStorage[key])",key)
        data=record()
        assert len(data["days"]["2026-12-15"]["postQuiz"]["deck"])==1
        assert not data["mediaCursor"]
        assert data["cursor"]["6a-4"]==0
        stage("book").click()
        act("unpause-stage").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","ground")
        act("pause-stage").click()
        act("pause-stage").click()
        expect(page.locator(".today-dock")).to_be_visible()
        stage("speaking").click()
        act("unpause-stage").click()
        expect(page.locator(".today-video a")).to_have_attribute("href","https://www.douyin.com/video/6908703111318113548")
        act("media-done").click()
        expect(page.locator(".today-dock")).to_be_visible()
        assert record()["mediaCursor"] == {"speaking":1}
        page.clock.set_fixed_time("2026-12-16T02:00:00Z")
        page.reload()
        expect(page.locator("[data-plan-stage][data-off=true]")).to_have_count(0)
        assert not record()["days"]["2026-12-16"]["skipped"]
        assert not errors, errors
        context.close()
        print(f"PASS {width}px: pick ten, reload choice, skip mid-card/quiz, restore, preserve cursors, new-day reset")
