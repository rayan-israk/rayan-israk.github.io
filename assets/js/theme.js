// Runs synchronously in the head, before the first paint.
(() => {
  "use strict";
  const key = "rayan-theme";
  const root = document.documentElement;
  const scheme = document.querySelector('meta[name="color-scheme"]');
  const color = document.createElement("meta");
  color.name = "theme-color";
  document.head.append(color);
  let toggle;

  function valid(value) {
    return value === "dark" || value === "light";
  }

  function read(store) {
    try {
      const value = window[store].getItem(key);
      if (valid(value)) return value;
    } catch { /* Storage can be blocked even when reading. */ }
  }

  function save(store, theme) {
    try {
      window[store].setItem(key, theme);
      return read(store) === theme;
    } catch { return false; }
  }

  // On Back and Forward the page we just left has the latest selection.
  // A reload can instead use the current entry, even without web storage.
  function tabTheme() {
    const nav = window.navigation;
    const from = nav?.activation?.from?.getState()?.[key];
    const here = nav?.currentEntry?.getState()?.[key];
    const latest = (here?.changed || 0) > (from?.changed || 0) ? here : from || here;
    if (valid(latest?.theme)) return latest.theme;
  }

  function savedTheme() {
    return read("sessionStorage") || read("localStorage");
  }

  function initialTheme() {
    const incoming = new URLSearchParams(location.search).get("theme");
    if (valid(incoming)) return incoming;
    const current = tabTheme();
    if (current) return current;

    // Older browsers only expose the current history entry. On Back/Forward,
    // prefer the saved choice over a snapshot from an earlier visit.
    const entry = history.state?.[key];
    if (valid(entry) && performance.getEntriesByType("navigation")[0]?.type === "reload") return entry;
    return savedTheme() || (valid(entry) ? entry : "dark");
  }

  function remember(theme) {
    const url = new URL(location.href);
    const nav = window.navigation;
    const hasEntry = nav?.activation && nav.currentEntry;
    try {
      // Remove the one-use parameter without adding a Back button step.
      if (url.searchParams.has("theme") || !hasEntry) {
        url.searchParams.delete("theme");
        const state = hasEntry ? history.state : { ...history.state, [key]: theme };
        history.replaceState(state, "", url);
      }
      if (!hasEntry) return;
      const state = nav.currentEntry.getState();
      if (state?.[key]?.theme !== theme) {
        nav.updateCurrentEntry({ state: { ...state, [key]: { theme, changed: Date.now() } } });
      }
    } catch { /* Links still carry the selection if history is restricted. */ }
  }

  function labelToggle() {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    toggle.setAttribute("aria-label", "Switch to " + next + " mode");
  }

  function apply(theme) {
    root.dataset.theme = theme;
    scheme.content = theme;
    color.content = getComputedStyle(root).getPropertyValue("--page").trim();
    if (toggle) labelToggle();
    remember(theme);
  }

  apply(initialTheme());

  // Carry the displayed theme even when storage appears writable but returns
  // an old value on the next page. Capture links before the transition starts.
  function carryTheme(event) {
    if (event.defaultPrevented || event.button > 1 || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.origin !== location.origin || !link.pathname.endsWith(".html") ||
        link.hasAttribute("download") || link.getAttribute("href").startsWith("#")) return;
    const original = link.getAttribute("href");
    const target = new URL(link.href);
    target.searchParams.set("theme", root.dataset.theme);
    link.href = target.href;
    setTimeout(() => link.setAttribute("href", original), 0);
  }
  document.addEventListener("click", carryTheme, true);
  document.addEventListener("auxclick", carryTheme, true);

  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.querySelector(".theme-toggle");
    labelToggle();
    toggle.hidden = false;
    toggle.addEventListener("click", event => {
      // Ignore automatic clicks from scripts during page setup.
      if (!event.isTrusted) return;
      const theme = root.dataset.theme === "light" ? "dark" : "light";
      apply(theme);
      if (save("localStorage", theme)) {
        try { sessionStorage.removeItem(key); } catch {}
      } else {
        save("sessionStorage", theme);
      }
    });
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) apply(tabTheme() || savedTheme() || root.dataset.theme);
  });
})();
