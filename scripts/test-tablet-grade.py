"""Tablet portrait/landscape: both word decisions stay above the visible viewport edge."""
import os
from playwright.sync_api import sync_playwright, expect
base = os.environ.get("TASK_BASE", "http://127.0.0.1:8869/")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width,height in ((768,1024),(1024,768),(820,1180),(1180,820),(1366,1024),(1194,620),(704,520)):
        c=b.new_context(viewport={"width":width,"height":height},is_mobile=True,has_touch=True,device_scale_factor=2,reduced_motion="reduce")
        page=c.new_page()
        page.route("https://dict.youdao.com/**",lambda route:route.abort())
        page.goto(base+"#study-today")
        expect(page.locator("#loading-mask")).to_be_hidden()
        page.locator("#today-unit").select_option("6a-4")
        page.get_by_role("button",name="开始学习").click()
        grade=page.locator(".today-grade")
        expect(grade).to_have_css("position","fixed")
        visible = """el => [...el.querySelectorAll('button')].every(button => {
            const r=button.getBoundingClientRect(),v=visualViewport;
            const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
            return r.top>=v.offsetTop && r.bottom<=v.offsetTop+v.height && r.height>=48 && button.contains(hit);
        })"""
        assert grade.evaluate(visible), (width,height,"first card")
        at=grade.bounding_box()["y"]
        page.evaluate("window.scrollTo({top:document.body.scrollHeight,behavior:'instant'})")
        assert grade.evaluate(visible) and abs(grade.bounding_box()["y"]-at)<2, (width,height,"after scrolling")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (width,height)
        # Tap actual screen coordinates to ensure the browser did not scroll the button into reach for the test.
        for button,word in (("unfamiliar","ground"),("familiar","sports ground")):
            r=grade.locator('[data-today-action="'+button+'"]').bounding_box()
            page.touchscreen.tap(r["x"]+r["width"]/2,r["y"]+r["height"]/2)
            expect(page.locator(".today-phonics")).to_have_attribute("aria-label",word)
            assert grade.evaluate(visible), (width,height,word)
        page.locator(".today-task-nav [data-stage=grammar]").click()
        expect(grade).to_have_count(0)
        c.close()
        print(f"PASS {width} × {height}: both grade buttons pinned, tappable, and absent from non-word tasks",flush=True)
