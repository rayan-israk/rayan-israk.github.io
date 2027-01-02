"""Run with python3 tests/test_theme.py. Requires Playwright and Chromium only for testing."""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def verify(page, mode):
    """Check the rendered colours, including a delayed conflicting attribute."""
    rgb, toolbar, next_mode = {
        "dark": ("rgb(8, 15, 28)", "#080f1c", "light"),
        "light": ("rgb(249, 251, 255)", "#f9fbff", "dark"),
    }[mode]
    page.wait_for_function("window.checkedAfterLoad")
    assert page.evaluate("Array.from(window.backgrounds)") == [rgb], page.url
    expect(page.locator("body")).to_have_css("background-color", rgb)
    expect(page.locator("html")).to_have_css("color-scheme", mode)
    expect(page.locator('meta[name="theme-color"]')).to_have_attribute("content", toolbar)
    expect(page.get_by_role("button", name=f"Switch to {next_mode} mode")).to_be_visible()


def check(browser, base, mobile):
    context = browser.new_context(
        viewport={"width": 390 if mobile else 1440, "height": 900},
        is_mobile=mobile, has_touch=mobile, color_scheme="light",
    )
    context.add_init_script("""
        window.backgrounds = new Set();
        function sample() {
          if (document.body) backgrounds.add(getComputedStyle(document.body).backgroundColor);
          if (!window.checkedAfterLoad) requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
        addEventListener("load", () => setTimeout(() => {
          // Model unrelated page code setting the common data-theme attribute.
          document.documentElement.dataset.theme = "light";
          document.body.dataset.theme = "light";
          requestAnimationFrame(() => { window.checkedAfterLoad = true; });
        }, 650));
    """)
    page = context.new_page()

    def press(control):
        if mobile:
            control.tap()
        else:
            control.click()

    def visit(name, path, mode):
        if mobile:
            press(page.get_by_role("button", name="Open navigation"))
        menu = page.get_by_role("navigation", name="Main")
        press(menu.get_by_role("link", name=name, exact=True))
        page.wait_for_url(base + path)
        verify(page, mode)

    page.goto(base + "about.html")
    verify(page, "dark")
    press(page.get_by_role("button", name="Switch to light mode"))
    page.reload()
    verify(page, "light")
    older = context.new_page()
    older.goto(base + "projects.html")
    verify(older, "light")
    page.bring_to_front()

    press(page.get_by_role("button", name="Switch to dark mode"))
    page.evaluate('sessionStorage.setItem("rayan-theme", "light")')
    page.reload()
    verify(page, "dark")
    visit("Home", "index.html", "dark")
    visit("Education", "education.html", "dark")
    page.reload()
    verify(page, "dark")
    older.bring_to_front()
    older.reload()
    verify(older, "dark")
    older.goto(base + "about.html?theme=light")
    verify(older, "dark")
    older.close()
    page.bring_to_front()
    press(page.get_by_role("button", name="Switch to light mode"))
    visit("Skills", "skills.html", "light")

    # Keep the existing light preference readable, but deny all new writes.
    # Without the Navigation API, only the fallback link can carry dark mode.
    page.add_init_script("""
        Object.defineProperty(window, 'navigation', { value: undefined });
        Storage.prototype.setItem = () => { throw new DOMException('Read only'); };
    """)
    page.reload()
    verify(page, "light")
    press(page.get_by_role("button", name="Switch to dark mode"))
    page.reload()
    verify(page, "dark")
    visit("About", "about.html", "dark")
    context.close()
    print("Mobile passed" if mobile else "Desktop passed")


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=which("chromium"))
            for mobile in (False, True):
                check(browser, f"http://127.0.0.1:{server.server_port}/", mobile)
            browser.close()
        server.shutdown()
