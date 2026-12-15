"""Use a localhost test server, never a signed-in browser profile."""
import os
from playwright.sync_api import sync_playwright, expect
base = os.environ.get("TASK_BASE","http://127.0.0.1:8430/")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE"),args=["--no-sandbox"])
    for touch in (False, True):
        page = b.new_page(viewport=dict(width=768 if touch else 1366,height=900),
                          has_touch=touch, is_mobile=touch, reduced_motion="reduce")
        page.goto(base)
        expect(page.locator("#loading-mask")).to_be_hidden()
        page.evaluate("""async () => {
            localStorage.setItem('shanghai-vocab:grammar:v1', 'synthetic-record');
            localStorage.setItem('other-github-pages-app:score', 'synthetic-unrelated');
            await caches.open('english-vocubulary:offline:v1');
            await caches.open('synthetic-unrelated-cache');
        }""")
        brand = page.locator(".brand[data-nav=dashboard]")
        dialog = page.locator("#site-local-reset")
        button = lambda action: dialog.locator(f'[data-reset-action="{action}"]')
        if touch:
            brand.tap(); brand.tap()
        else:
            brand.dblclick()
        expect(dialog).to_be_visible()
        button("records").click()
        button("confirm").click()
        expect(dialog.locator("#site-reset-step")).to_have_text("第 2 / 2 步")
        assert page.evaluate("localStorage.getItem('shanghai-vocab:grammar:v1')") == "synthetic-record"
        button("back").click()
        expect(dialog.locator("#site-reset-step")).to_have_text("第 1 / 2 步")
        button("cancel").click()
        expect(dialog).not_to_be_visible()
        brand.focus()
        brand.press("Shift+Enter")
        button("cache").click()
        button("confirm").click()
        page.wait_for_timeout(400)
        with page.expect_navigation():
            button("confirm").click()
        page.wait_for_load_state("domcontentloaded")
        assert "_refresh=" in page.url
        assert page.evaluate("localStorage.getItem('shanghai-vocab:grammar:v1')") == "synthetic-record"
        assert page.evaluate("caches.keys()") == ["synthetic-unrelated-cache"]
        expect(page.locator("#loading-mask")).to_be_hidden()
        brand.press("Shift+Enter")
        button("records").click()
        button("confirm").click()
        page.wait_for_timeout(400)
        with page.expect_navigation():
            button("confirm").click()
        page.wait_for_load_state("domcontentloaded")
        assert page.evaluate("localStorage.getItem('shanghai-vocab:grammar:v1')") is None
        assert page.evaluate("localStorage.getItem('other-github-pages-app:score')") == "synthetic-unrelated"
        assert page.evaluate("caches.keys()") == ["synthetic-unrelated-cache"]
        print(f"Two-step reset, cancel/back and scope passed (touch={touch})")
        page.close()
