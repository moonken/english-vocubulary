"""Every grammar surface offers options, with an in-flight typed quiz migrated in place."""
import os
from playwright.sync_api import sync_playwright,expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8858/")
key="shanghai-vocab:study-today:v1"
with sync_playwright() as api:
    b=api.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (320,1366):
        page=b.new_page(viewport={"width":width,"height":840},reduced_motion="reduce")
        page.clock.install(time="2026-12-15T02:00:00Z")
        page.goto(base+"#study-today")
        page.locator("#today-unit").select_option("6a-4")
        page.locator("[data-today-action=open-quiz]").click()
        keyarg={"key":key,"date":"2026-12-15"}
        grammar_index=page.evaluate("""({key,date})=>{
            const data=JSON.parse(localStorage[key]),d=data.days[date],z=d.postQuiz;
            z.responses[0]={right:true};z.index=z.deck.findIndex(q=>q.category==="语法");
            delete z.deck[z.index].options;
            z.deck[z.index].prompt="Leo played badminton after school. 用 What 对 badminton 提问，写完整问句。";
            localStorage[key]=JSON.stringify(data);
            return z.index;
        }""",keyarg)
        page.reload()
        expect(page.locator("#today-quiz-answer")).to_have_count(0)
        expect(page.locator('[data-today-action=quiz-answer]')).to_have_count(4)
        expect(page.locator("#today-stage-title")).to_have_text("今日小测")
        page.get_by_role("button",name="What did Leo play after school?",exact=True).click()
        expect(page.locator(".today-feedback")).to_contain_text("答对了")
        assert page.evaluate("""({key,date,i})=>JSON.parse(localStorage[key]).days[date].postQuiz.responses[i].right""",{**keyarg,"i":grammar_index})
        page.locator('.today-task-nav [data-stage=grammar]').click()
        expect(page.locator('[data-today-action=grammar-choice]')).to_have_count(4)
        expect(page.locator("#today-grammar-answer")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.close()
        print(f"PASS {width}: no typed grammar, existing quiz answer and score preserved",flush=True)
