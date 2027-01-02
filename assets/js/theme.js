// Run in the head so every page uses the chosen palette before its first paint.
(() => {
  "use strict";
  const key = "rayan-appearance";
  const legacyKey = "rayan-theme";
  const root = document.documentElement;
  const scheme = document.querySelector('meta[name="color-scheme"]');
  const color = document.createElement("meta");
  color.name = "theme-color";
  document.head.append(color);
  let toggle;

  const valid = mode => mode === "dark" || mode === "light";

  function read(store) {
    try {
      const storage = window[store];
      const saved = storage.getItem(key);
      if (saved) return JSON.parse(saved);
      // Preferences from before this change have no revision number.
      const mode = storage.getItem(legacyKey);
      if (valid(mode)) return { mode, revision: 0 };
    } catch { /* The browser may block storage or contain invalid data. */ }
  }

  function save(store) {
    try {
      const storage = window[store];
      const value = JSON.stringify(choice);
      storage.setItem(key, value);
      // Keep older pages in the browser cache in sync during the upgrade.
      storage.setItem(legacyKey, choice.mode);
      return storage.getItem(key) === value;
    } catch { return false; }
  }

  function latestChoice() {
    // Only a button press advances the revision. Reloads and cached pages
    // cannot make an earlier selection look newer than a deliberate change.
    const hint = new URLSearchParams(location.search).get("theme") || "";
    const [mode, revision = "0"] = hint.split(".");
    const candidates = [
      read("localStorage"), read("sessionStorage"),
      window.navigation?.activation?.from?.getState()?.[key],
      history.state?.[key],
      { mode, revision: window.navigation?.activation ? 0 : Number(revision) }
    ];
    let latest;
    for (const item of candidates) {
      if (!valid(item?.mode) || !Number.isSafeInteger(item.revision) || item.revision < 0) continue;
      if (!latest || item.revision > latest.revision) latest = item;
    }
    return latest || { mode: "dark", revision: 0 };
  }

  let choice = latestChoice();
  let needsLink = false;

  function rememberInTab() {
    // History is a backup for browsers with restricted or isolated storage.
    const nav = window.navigation;
    try {
      const current = new URL(location.href);
      if (current.searchParams.has("theme")) current.searchParams.delete("theme");
      history.replaceState({ ...history.state, [key]: choice }, "", current);
      if (nav?.activation && nav.currentEntry) {
        const state = nav.currentEntry.getState();
        nav.updateCurrentEntry({ state: { ...state, [key]: choice } });
        needsLink = false;
        return;
      }
    } catch { /* Some embedded browsers restrict history updates. */ }
    needsLink = ![read("localStorage"), read("sessionStorage")].some(item =>
      item?.mode === choice.mode && item.revision === choice.revision);
  }

  function labelToggle() {
    const next = choice.mode === "light" ? "dark" : "light";
    toggle.setAttribute("aria-label", "Switch to " + next + " mode");
  }

  function apply() {
    // The portfolio owns this attribute. Other scripts can write data-theme
    // without changing our palette, the button or the next navigation.
    root.dataset.rayanMode = choice.mode;
    scheme.content = choice.mode;
    color.content = getComputedStyle(root).getPropertyValue("--page").trim();
    if (toggle) labelToggle();
    rememberInTab();
  }

  apply();

  // Only browsers without usable storage or navigation state need a link hint.
  function carryTheme(event) {
    if (!needsLink || event.defaultPrevented || event.button > 1 || event.altKey) return;
    const link = event.target.closest("a[href]");
    if (!link || link.origin !== location.origin || !link.pathname.endsWith(".html") ||
        link.hasAttribute("download") || link.getAttribute("href").startsWith("#")) return;
    const original = link.getAttribute("href");
    const target = new URL(link.href);
    target.searchParams.set("theme", choice.mode + "." + choice.revision);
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
      if (!event.isTrusted) return;
      const mode = choice.mode === "light" ? "dark" : "light";
      const revision = Math.max(choice.revision, latestChoice().revision) + 1;
      choice = { mode, revision };
      if (!save("localStorage")) save("sessionStorage");
      apply();
    });
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    choice = latestChoice();
    apply();
  });
})();
