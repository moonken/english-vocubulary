"""Open the quiz before lessons and keep its answers separate from study progress."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8854/")
key="shanghai-vocab:study-today:v1"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (320,1366):
        page=b.new_page(viewport={"width":width,"height":840},reduced_motion="reduce")
        page.clock.install(time="2026-12-15T02:00:00Z")
        page.goto(base+"#study-today")
        act=lambda name:page.locator('[data-today-action="'+name+'"]')
        stage=lambda name:page.locator('.today-task-nav [data-stage="'+name+'"]')
        record=lambda:page.evaluate("(key)=>JSON.parse(localStorage[key])",key)
        page.locator("#today-unit").select_option("6a-4")
        act("open-quiz").click()
        expect(page.locator("#today-stage-title")).to_have_text("今日小测")
        expect(stage("book")).to_contain_text("待学习")
        session=record()["days"]["2026-12-15"]
        assert len(session["postQuiz"]["deck"])==5
        assert not session["checks"]
        assert not session["media"].get("video",{}).get("settled")
        page.locator("#today-quiz-answer input").fill("date")
        page.locator("#today-quiz-answer button[type=submit]").click()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        page.reload()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        act("exit-quiz").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","date")
        stage("quiz").click()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        for _ in range(5):
            act("quiz-next").click()
            if act("quiz-forgot").count():act("quiz-forgot").click()
        expect(page.locator("#today-stage-title")).to_have_text("今日小测做完了")
        assert not record()["words"]
        assert not record()["cursor"]
        act("exit-quiz").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","date")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.close()
        print(f"PASS {width}: direct quiz, answer persistence, return to unfinished lessons",flush=True)
