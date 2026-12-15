"""Verify both quick pickers through the daily plan on narrow and desktop screens."""
import os
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("TASK_BASE", "http://127.0.0.1:8899/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE", "/tmp/chromium"), args=["--no-sandbox"])
    for width in (320, 1366):
        p = browser.new_page(viewport={"width":width,"height":850}, reduced_motion="reduce")
        errs=[]
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(base+"#study-today")
        expect(p.locator("#loading-mask")).to_be_hidden()
        p.locator("#today-unit").select_option("6a-4")
        p.locator(".plan-route [data-today-action=open-book-picker]").click()
        book = p.locator("#today-book-picker")
        expect(book).to_contain_text("六上 Unit 4")
        for w in ("date","warm up"):
            book.get_by_text(w,exact=True).locator("..").locator("input").check()
        expect(book.locator("#today-book-count")).to_have_text("已勾选 2 个")
        p.get_by_role("button",name="保存所选词").click()
        expect(p.locator("#today-book-result li")).to_have_text(["date","warm up"])
        p.get_by_role("button",name="选老师词").click()
        expect(p.locator("#task-catalog")).to_have_value("print:u1")
        expect(p.locator("#task-filter")).to_have_count(0)
        p.locator("#task-range-word").fill("116")
        p.locator("#task-range-size").fill("2")
        p.get_by_role("button",name="保存老师词单").click()
        expect(p.locator("#task-quick-result li")).to_have_text(["116baby","117back"])
        p.get_by_role("button",name="回今日学习").click()
        expect(p.locator(".plan-route")).to_contain_text("2 个作业词 · baby、back")
        p.get_by_role("button",name="改老师词").click()
        expect(p.locator("#task-range-word")).to_have_value("116")
        expect(p.locator("#task-quick-result li")).to_have_count(2)
        p.locator("#task-range-word").fill("118")
        p.locator("#task-range-size").fill("3")
        p.get_by_role("button",name="更新老师词单").click()
        expect(p.locator("#task-quick-result li")).to_have_text(["118background","119bad","120bag"])
        p.get_by_role("button",name="回今日学习").click()
        expect(p.locator("#today-book-result li")).to_have_text(["date","warm up"])
        p.get_by_role("button",name="开始学习").click()
        expect(p.locator(".today-phonics")).to_have_attribute("aria-label","date")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errs, errs
        print(f"PASS {width}px: unit checkboxes, numbered assignment, visible results, resume entry",flush=True)
        p.close()
    browser.close()
