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
        full_plan=page.locator("#today-teacher-result")
        expect(full_plan.locator("li")).to_have_count(15)
        expect(full_plan.locator("li").last.locator(".plan-teacher-number")).to_have_text("130")
        assert full_plan.evaluate("(e) => e.scrollHeight<=e.clientHeight+1 && e.scrollWidth<=e.clientWidth+1")
        page.reload()
        expect(full_plan.locator("li")).to_have_count(15)
        act=lambda name:page.locator('[data-today-action="'+name+'"]')
        stage=lambda name:page.locator('.today-task-nav [data-stage="'+name+'"]')
        mic=lambda name:page.get_by_role("button",name=name,exact=True)
        ledger=lambda:page.evaluate("(key)=>JSON.parse(localStorage[key])",key)
        harbor=page.locator("#harbor")
        slots=harbor.locator("#harbor-slots button.filled")
        def hear(*chunks):
            for chunk in chunks:page.evaluate("(s)=>window.asr.hear(s)",chunk)
        act("start").click()
        act("vocab-direct").click()
        expect(harbor).to_be_visible()
        expect(harbor.locator("#harbor-level")).to_have_text("课本词 · 夜航听写")
        expect(harbor.locator("#harbor-clue")).to_have_text("先听，再拼出这个词")
        assert page.evaluate("!window.starts")
        mic("开始报字母").click()
        hear("dee","A","tea","ee")
        expect(slots).to_have_text(list("date"))
        harbor.locator("#harbor-undo").click()
        expect(slots).to_have_text(list("dat"))
        harbor.get_by_role("button",name="字母 e",exact=True).click()
        harbor.locator("#harbor-word-audio").click()
        assert page.evaluate("window.aborted")==1
        hear("Z")
        expect(slots).to_have_text(list("date"))
        harbor.locator("#harbor-check").click()
        expect(harbor.locator("#harbor-example")).to_contain_text("date")
        harbor.locator("#harbor-close").click()
        expect(harbor).to_be_hidden()
        page.reload()
        expect(page.locator(".today-single")).to_contain_text("已练 1 / 3")
        act("vocab-sail").click()
        expect(harbor.locator("#harbor-slots button")).to_have_count(len("ground"))
        harbor.locator("#harbor-close").click()
        act("vocab-exit").click()
        expect(page.locator(".today-phonics")).to_have_attribute("aria-label","date")
        stage("teacher").click()
        act("vocab-direct").click()
        expect(harbor.locator("#harbor-level")).to_have_text("作业词 · 夜航听写")
        expect(harbor.locator("#harbor-count")).to_have_text("0 / 5")
        mic("开始报字母").click()
        hear("B A B Y")
        expect(slots).to_have_text(list("baby"))
        harbor.locator("#harbor-check").click()
        expect(harbor.locator("#harbor-example")).to_contain_text("baby")
        harbor.locator("#harbor-check").click()
        for _ in range(4):
            harbor.locator("#harbor-skip-word").click()
            harbor.locator("#harbor-check").click()
        expect(harbor.locator("#harbor-summary")).to_contain_text("还有 10 词")
        harbor.locator("#harbor-new").click()
        expect(harbor.locator("#harbor-count")).to_have_text("0 / 5")
        teacher=ledger()["days"]["2026-12-15"]["vocabTests"]["teacher:listen"]
        assert teacher["index"]==5 and len(teacher["responses"])==5
        assert teacher["responses"][0]["right"] and not teacher["responses"][1]["right"]
        expect(harbor.locator("#harbor-slots button")).to_have_count(len(teacher["rows"][5]["word"]))
        assert not ledger()["words"] and not ledger()["cursor"]
        assert not ledger()["days"]["2026-12-15"]["checks"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.close()
        print(f"PASS {width}: full home list, direct textbook/homework listening, voice events, edit keys, no false progress",flush=True)
