"""Both vocab routes open before learning, accept spoken letters, and preserve card progress."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8863/")
key="shanghai-vocab:study-today:v1"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (320,1366):
        page=b.new_page(viewport={"width":width,"height":850},reduced_motion="reduce")
        page.clock.install(time="2026-12-15T03:00:00Z")
        page.add_init_script("""window.SpeechRecognition=class {
          start(){window.asr=this;window.starts=(window.starts||0)+1;this.onstart?.();}
          abort(){window.aborted=(window.aborted||0)+1;}
          hear(transcript){const r=[{transcript}];r.isFinal=true;this.onresult?.({resultIndex:0,results:[r]});}
        };""")
        page.goto(base+"#study-today")
        page.locator("#today-unit").select_option("6a-4")
        page.get_by_role("button",name="选老师词").click()
        page.locator("#task-range-word").fill("116")
        page.locator("#task-range-size").fill("15")
        page.get_by_role("button",name="保存老师词单").click()
        page.locator("#task-quick-result").get_by_role("button",name="回首页").click()
        expect(page.locator(".task-home-words li")).to_have_count(15)
        expect(page.locator(".task-home-homework details")).to_have_count(0)
        page.locator("#task-home [data-nav=study-today]").click()
        act=lambda name:page.locator('[data-today-action="'+name+'"]')
        stage=lambda name:page.locator('.today-task-nav [data-stage="'+name+'"]')
        mic=lambda name:page.get_by_role("button",name=name,exact=True)
        answer=page.locator("#today-vocab-answer input")
        ledger=lambda:page.evaluate("(key)=>JSON.parse(localStorage[key])",key)
        act("start").click()
        act("vocab-direct").click()
        expect(page.locator("#today-stage-title")).to_have_text("课本词 · 听写")
        assert page.evaluate("!window.starts")
        mic("开始报字母").click()
        for chunk in ("dee","A","tea","ee"):page.evaluate("(s)=>window.asr.hear(s)",chunk)
        expect(answer).to_have_value("date")
        mic("删最后一位").click()
        expect(answer).to_have_value("dat")
        page.get_by_text("点字母拼写",exact=True).click()
        page.get_by_role("button",name="E",exact=True).click()
        expect(answer).to_have_value("date")
        act("audio").click()
        assert page.evaluate("window.aborted") == 1
        page.evaluate("window.asr.hear('Z')")
        expect(answer).to_have_value("date")
        page.reload()
        expect(answer).to_have_value("date")
        page.locator("#today-vocab-answer button[type=submit]").click()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        act("vocab-exit").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","date")
        stage("teacher").click()
        act("vocab-direct").click()
        expect(page.locator("#today-stage-title")).to_have_text("作业词 · 听写")
        expect(page.locator(".today-single .muted").first).to_have_text("第 1 / 15 题")
        mic("开始报字母").click()
        page.evaluate("window.asr.hear('B A B Y')")
        expect(answer).to_have_value("baby")
        page.locator("#today-vocab-answer button[type=submit]").click()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        assert not ledger()["words"] and not ledger()["cursor"]
        assert not ledger()["days"]["2026-12-15"]["checks"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.close()
        print(f"PASS {width}: full home list, direct textbook/homework listening, voice events, edit keys, no false progress",flush=True)
