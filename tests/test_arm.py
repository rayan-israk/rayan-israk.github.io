"""Run with python3 tests/test_arm.py. Uses the same test dependencies as test_theme.py."""

from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright
from test_theme import Handler


def check_arm(browser, base):
    errors = []
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.on("pageerror", lambda error: errors.append(error))
    page.goto(base)
    expect(page.locator(".arm-kit.ready")).to_be_visible()
    stage = page.locator(".arm-stage").bounding_box()
    aim = page.locator(".aim")

    def move(x, y):
        page.mouse.move(stage["x"] + x * stage["width"] / 680,
                        stage["y"] + y * stage["height"] / 482)

    move(242, 252)
    page.wait_for_function("""() => {
      const {e, f} = document.querySelector(".aim").transform.baseVal.getItem(0).matrix;
      return Math.hypot(e - 242, f - 252) < 1;
    }""")
    page.get_by_role("button", name="Pause tracking").click()
    still = aim.get_attribute("transform")
    move(295, 213)
    page.evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    expect(aim).to_have_attribute("transform", still)
    page.get_by_role("button", name="Resume tracking").click()

    blocks = page.locator(".cargo")
    for n, destination in enumerate(["projects", "skills", "photography"]):
        blocks.nth(n).click()
        page.wait_for_function("""n => parseFloat(
          document.querySelectorAll(".cargo")[n].style.getPropertyValue("--rise")) > 0""", arg=n)
        page.wait_for_url(base + destination + ".html")
        page.go_back()
        expect(page.locator(".arm-kit.ready")).to_be_visible()
        assert not blocks.nth(n).evaluate("el => parseFloat(el.style.getPropertyValue('--rise')) || 0")

    blocks.first.focus()
    page.keyboard.press("ArrowRight")
    expect(blocks.nth(1)).to_be_focused()
    page.keyboard.press("Enter")
    page.wait_for_url(base + "skills.html")
    page.close()

    phone = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    phone.on("pageerror", lambda error: errors.append(error))
    phone.goto(base)
    expect(phone.locator(".tap-note")).to_be_visible()
    phone.locator(".cargo").last.tap()
    phone.wait_for_url(base + "photography.html")
    phone.emulate_media(reduced_motion="reduce")
    phone.goto(base)
    expect(phone.get_by_role("button", name="Resume tracking")).to_be_visible()
    phone.locator(".cargo").first.tap()
    phone.wait_for_url(base + "projects.html")
    phone.close()
    assert not errors, errors


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=which("chromium"), args=["--disable-webgl"])
            check_arm(browser, f"http://127.0.0.1:{server.server_port}/")
            browser.close()
        server.shutdown()
    print("Robotic arm controls and links passed")
