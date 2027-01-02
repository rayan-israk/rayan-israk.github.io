// Runs in the head, before the page is painted. Keep the existing preference key.
(() => {
  "use strict";
  const key = "rayan-theme";
  const root = document.documentElement;
  const scheme = document.querySelector('meta[name="color-scheme"]');
  const color = document.createElement("meta");
  color.name = "theme-color";
  document.head.append(color);
  let toggle;
  let useLinkFallback = false;

  function read(store) {
    try {
      const value = window[store].getItem(key);
      if (value === "dark" || value === "light") return value;
    } catch { /* A private or embedded browser can block the storage getter. */ }
  }

  function save(store, theme) {
    try {
      window[store].setItem(key, theme);
      return read(store) === theme;
    } catch { return false; }
  }

  // With both stores blocked, keep the selection in this tab's navigation state.
  // An entry restored from the back/forward cache may have an older copy.
  function rememberInTab(choice) {
    const nav = window.navigation;
    if (nav?.activation && nav.currentEntry) {
      const state = nav.currentEntry.getState();
      if (state?.[key]?.changed !== choice.changed) {
        nav.updateCurrentEntry({ state: { ...state, [key]: choice } });
      }
      return;
    }

    // Older browsers without storage or navigation state can use local links.
    useLinkFallback = true;
    const url = new URL(location.href);
    url.searchParams.set("theme", choice.theme);
    try { history.replaceState(history.state, "", url); } catch {}
  }

  // Capture before the transition starts, including links added inside dialogs.
  document.addEventListener("click", event => {
    if (!useLinkFallback) return;
    const link = event.target.closest("a[href]");
    if (!link || link.origin !== location.origin || !link.pathname.endsWith(".html") ||
        link.hasAttribute("download") || link.getAttribute("href").startsWith("#")) return;
    const target = new URL(link.href);
    target.searchParams.set("theme", root.dataset.theme);
    link.href = target.href;
  }, true);

  function apply(theme) {
    root.dataset.theme = theme;
    scheme.content = theme;
    color.content = getComputedStyle(root).getPropertyValue("--page").trim();
    if (toggle) {
      toggle.setAttribute("aria-label", theme === "light" ? "Switch to dark mode" : "Switch to light mode");
    }
  }

  function restore() {
    const saved = read("sessionStorage") || read("localStorage");
    if (saved) return apply(saved);

    const nav = window.navigation;
    const here = nav?.currentEntry?.getState()?.[key];
    const previous = nav?.activation?.from?.getState()?.[key];
    const latest = (here?.changed || 0) > (previous?.changed || 0) ? here : previous;
    const theme = latest?.theme || new URLSearchParams(location.search).get("theme");
    apply(theme === "light" ? "light" : "dark");
    if (theme === "light" || theme === "dark") rememberInTab(latest || { theme, changed: 0 });
  }

  restore();
  document.addEventListener("DOMContentLoaded", () => {
    toggle = document.querySelector(".theme-toggle");
    restore();
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      const theme = root.dataset.theme === "light" ? "dark" : "light";
      apply(theme);
      if (save("localStorage", theme)) {
        try { sessionStorage.removeItem(key); } catch {}
      } else if (!save("sessionStorage", theme)) {
        rememberInTab({ theme, changed: Date.now() });
      }
    });
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) restore();
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) restore();
  });
})();
