"""Verify the printed numbering is independent of A–Z and persists across study days."""
import os
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("TASK_BASE", "http://127.0.0.1:8799/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE", "/tmp/chromium"), args=["--no-sandbox"])
    for width in (1366, 375, 320):
        page = browser.new_page(viewport={"width": width, "height": 820})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.clock.set_fixed_time(datetime(2026, 12, 15, 6, tzinfo=timezone.utc))
        page.goto(base + "#assignment")
        picker = page.locator("#task-catalog")
        start = page.locator("#task-range-word")
        size = page.locator("#task-range-size")
        preview = page.locator("#task-range-preview")
        picker.select_option("print:u1p")
        start.fill("1–2")
        expect(preview).to_contain_text("1 a bit (of)")
        picker.select_option("print:u1")
        start.fill("116–125")
        expect(size).to_be_disabled()
        expect(preview).to_contain_text("116 baby → 125 banana")
        page.locator("#task-range-form [data-replace]").click()
        key = "shanghai-vocab:teacher-task:v1"
        saved = page.evaluate("(k)=>JSON.parse(localStorage.getItem(k))", key)
        assert [w["no"] for w in saved["selected"]] == list(range(116, 126))
        expect(page.locator(".task-cursor")).to_contain_text("116 baby")
        page.reload()
        expect(page.locator(".task-cursor")).to_contain_text("116 baby")
        page.locator('[data-task="phonics"]').click()
        for _ in range(10):
            page.locator('[data-deck-action="next"]').click()
        expect(page.locator(".task-cursor")).to_contain_text("126 bank")
        page.clock.set_fixed_time(datetime(2026, 12, 16, 6, tzinfo=timezone.utc))
        page.reload()
        expect(page.locator(".task-cursor")).to_contain_text("126 bank")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors, errors
        page.close()
    browser.close()
