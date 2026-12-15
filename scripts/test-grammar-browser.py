"""Run against a served checkout or published URL with Playwright and Chromium.

GRAMMAR_BASE defaults to http://127.0.0.1:8428/.
Set CHROMIUM_EXECUTABLE for a non-Playwright Chromium binary.
"""
import os
from playwright.sync_api import sync_playwright, expect

base = os.environ.get("GRAMMAR_BASE", "http://127.0.0.1:8428/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_EXECUTABLE"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    for width, height in [(1366, 850), (375, 812), (320, 720)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        failures = []
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.goto(base + "#grammar", wait_until="domcontentloaded")
        expect(page.locator("#grammar-title")).to_be_visible()
        expect(page.locator("#gr-rule-title")).to_be_visible()
        expect(page.locator("#loading-mask")).not_to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), width
        expect(page.locator('[data-gr-level="basic"]')).to_have_attribute("aria-pressed", "true")
        assert page.locator(".gr-examples [lang=en]").count() >= 2
        # One wrong response (choice or rewrite after randomization), then retry exactly that question.
        page.locator('[data-gr-action="start"]').click()

        def current_q():
            prompt = page.locator("#gr-prompt").inner_text()
            return page.evaluate(
                "(p) => GRAMMAR_TOPICS.flatMap(t => t.questions).find(q => q.prompt === p)", prompt
            )

        def answer(q, wrong=False):
            if q["type"] == "choice":
                label = next(s for s in q["options"] if s != q["answers"][0]) if wrong else q["answers"][0]
                page.locator(".gr-choice").filter(has=page.get_by_text(label, exact=True)).click()
            else:
                # Case and final punctuation do not alter an otherwise correct grammar answer.
                value = "unrelated answer" if wrong else q["answers"][0].upper().rstrip("?.!")
                page.locator("#gr-answer").fill(value)
                page.locator("#gr-answer").press("Enter")

        q0 = current_q()
        answer(q0, wrong=True)
        expect(page.locator(".gr-feedback")).to_contain_text(q0["explanation"])
        expect(page.locator(".gr-feedback")).to_have_class("gr-feedback incorrect")
        page.locator('[data-gr-action="next"]').click()
        while page.locator("#gr-question-title").count():
            q = current_q()
            answer(q)
            expect(page.locator(".gr-feedback")).to_have_class("gr-feedback correct")
            page.locator('[data-gr-action="next"]').click()
        expect(page.locator("#gr-summary")).to_contain_text("答对")
        page.locator('[data-gr-action="retry"]').click()
        expect(page.locator("#gr-question-title")).to_have_text("第 1 / 1 题")
        assert current_q()["id"] == q0["id"]
        answer(q0)
        page.locator('[data-gr-action="next"]').click()
        expect(page.locator("#gr-summary")).to_have_text("答对 1 / 1 题")
        page.locator('[data-gr-action="back"]').click()
        expect(page.locator('[data-gr-action="wrong"]')).to_be_disabled()
        # Record a miss, reload, then confirm that the saved wrong set and chapter navigation survive.
        page.locator('[data-gr-action="start"]').click()
        answer(current_q(), wrong=True)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#loading-mask")).not_to_be_visible()
        expect(page.locator('[data-gr-action="wrong"]')).to_contain_text("错题重练 · 1")
        page.locator('[data-gr-level="advanced"]').click()
        expect(page.locator('[data-gr-level="advanced"]')).to_have_attribute("aria-pressed", "true")
        assert page.locator('[data-gr-topic]').count() >= 5
        page.locator('[data-gr-action="mixed"]').click()
        expect(page.locator("#gr-question-title")).to_have_text("第 1 / 10 题")
        # Existing home and vocabulary navigation are still reachable.
        page.locator('.main-nav [data-nav="dashboard"]').click()
        expect(page.locator("#view-dashboard")).to_be_visible()
        page.locator('.home-special-tools [data-nav="grammar"]').click()
        expect(page.locator("#view-grammar")).to_be_visible()
        page.locator('.main-nav [data-nav="dashboard"]').click()
        page.locator('.home-special-tools [data-nav="textbook"]').click()
        expect(page.locator("#view-textbook")).to_be_visible()
        expect(page.get_by_role("button", name="听写所选")).to_be_disabled()
        assert not failures, failures
        print(f"{width}×{height}: topic + exercise grading + retry + local storage + routing passed")
        page.close()
