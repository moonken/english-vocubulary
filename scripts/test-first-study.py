"""Fresh-phone onboarding, saved unit, primary entry and reading guidance."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.environ.get("TASK_BASE","http://127.0.0.1:8810/")
with sync_playwright() as api:
    b=api.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE","/tmp/chromium"),args=["--no-sandbox"])
    for width in (390,320,1366):
        p=b.new_page(viewport={"width":width,"height":844},reduced_motion="reduce",has_touch=width<500)
        p.goto(base)
        expect(p.locator("#loading-mask")).to_be_hidden()
        expect(p.locator("#view-dashboard #task-home button")).to_have_count(1)
        expect(p.locator(".home-special")).to_have_attribute("open","")
        expect(p.locator("#hero-start")).to_be_visible()
        expect(p.locator("#harbor-launch")).to_be_visible()
        p.locator(".home-special > summary").click()
        expect(p.locator("#hero-start")).to_be_hidden()
        p.locator(".home-special > summary").click()
        expect(p.locator("#hero-start")).to_be_visible()
        assert p.locator("#task-home").bounding_box()["y"]<844
        p.get_by_role("button",name="开始今天的学习").click()
        picker=p.locator("#today-unit")
        start=p.get_by_role("button",name="开始学习")
        expect(picker).to_have_value("")
        expect(start).to_have_count(0)
        expect(p.get_by_text("调整计划",exact=True)).to_have_count(0)
        picker.select_option("6a-4")
        expect(p.locator(".today-quick-preview")).to_contain_text("3 个课本词")
        expect(p.locator(".plan-route-card")).to_have_count(3)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert start.bounding_box()["y"]+start.bounding_box()["height"]<844
        expect(p.locator("#study-today-content")).not_to_contain_text("recommend.length")
        if width==390:
            p.screenshot(path="/tmp/welcome-plan-390.png",animations="disabled")
        start.click()
        expect(p.locator(".today-phonics")).to_have_attribute("aria-label","date")
        p.reload()
        expect(p.locator(".today-phonics")).to_have_attribute("aria-label","date")
        p.locator(".today-task-nav [data-stage=follow]").click()
        expect(p.locator(".today-follow-steps")).to_contain_text("第 60 页 · Sports fun")
        expect(p.locator(".today-follow-steps")).to_contain_text("开头两句")
        expect(p.locator(".today-follow a")).to_have_attribute("href","https://www.bilibili.com/video/BV15x1eBYEez/?p=5")
        p.close()
        print(f"PASS {width}px: a single home action, initial unit choice, start above fold, first word, saved progress, reading cue",flush=True)
