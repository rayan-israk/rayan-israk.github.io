"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function icon(id) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "#i-" + id);
  svg.append(use);
  svg.classList.add("icon");
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

// Keep unconfigured or invalid destinations out of the document.
function webLink(label, url) {
  if (!label || !url) return null;
  // Keep the portfolio's home link relative on GitHub Pages project sites.
  if (url === "index.html") {
    const home = element("a", label);
    home.href = url;
    return home;
  }
  try {
    const target = new URL(url);
    if (!["https:", "http:"].includes(target.protocol)) return null;
    const link = element("a", label);
    link.href = target.href;
    return link;
  } catch {
    return null;
  }
}

function addLinks(container, entries) {
  for (const [label, url] of Object.entries(entries || {})) {
    const link = webLink(label, url);
    if (link) {
      link.append(icon("up-right"));
      container.append(link);
    }
  }
}

function initTheme() {
  const root = document.documentElement;
  const toggle = $(".theme-toggle");
  function syncTheme() {
    const dark = root.dataset.theme === "dark";
    toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    $('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue("--page").trim();
  }
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    syncTheme();
    try { localStorage.setItem("rayan-theme", root.dataset.theme); } catch {}
  });
  syncTheme();
  // Back/forward cache restores a live document, possibly from before a theme change.
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    try {
      root.dataset.theme = localStorage.getItem("rayan-theme") === "light" ? "light" : "dark";
    } catch {}
    syncTheme();
  });
}

function initNavigation() {
  const menu = $(".menu-toggle");
  const nav = $("#navigation");
  const header = $(".site-header");
  const links = Array.from(nav.querySelectorAll("a"));
  menu.hidden = false;

  function setOpen(open) {
    menu.setAttribute("aria-expanded", String(open));
    menu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    if (open) links[0].focus({ preventScroll: true });
  }
  const isOpen = () => menu.getAttribute("aria-expanded") === "true";
  menu.addEventListener("click", () => setOpen(!isOpen()));
  header.addEventListener("click", event => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (isOpen() && event.key === "Escape") {
      setOpen(false);
      menu.focus();
    }
  });
  for (const event of ["pointerdown", "focusin"]) {
    document.addEventListener(event, e => {
      if (isOpen() && !header.contains(e.target)) setOpen(false);
    });
  }
  window.matchMedia("(max-width: 1080px)").addEventListener("change", () => setOpen(false));
}

// Cross-document View Transitions run natively in supporting browsers. For
// older browsers, fade on ordinary in-site clicks and let the next page enter
// via CSS. Preserve the browser's handling of downloads and modified clicks.
function initPageMotion() {
  const page = $("main");
  if (!("onpagereveal" in window) && page.animate) {
    document.addEventListener("click", event => {
      if (reducedMotion.matches || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest("a[href$='.html']");
      if (!link || link.origin !== location.origin || link.target || link.hasAttribute("download")) return;
      event.preventDefault();
      const fade = page.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 150, easing: "ease-in", fill: "forwards"
      });
      fade.onfinish = () => {
        window.addEventListener("pageshow", () => fade.cancel(), { once: true });
        location.assign(link.href);
      };
    });
  }

  // A small depth shift follows the pointer, without an idle animation loop.
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const sky = $(".sky");
  page.addEventListener("pointermove", event => {
    if (reducedMotion.matches || !finePointer.matches) return;
    const x = (0.5 - event.clientX / innerWidth) * 18;
    const y = (0.5 - event.clientY / innerHeight) * 14;
    sky.style.transform = "translate(" + x + "px," + y + "px)";
  });
  page.addEventListener("pointerleave", () => sky.style.removeProperty("transform"));
  reducedMotion.addEventListener("change", () => sky.style.removeProperty("transform"));
}

function initClock() {
  const zone = "Europe/Warsaw";
  const clock = $("#local-time time");
  const dial = $(".dial");
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, hour: "2-digit", minute: "2-digit", timeZoneName: "short"
  });
  function tick() {
    const time = format.format(new Date());
    clock.textContent = time;
    clock.dateTime = time.slice(0, 5);
    $("#local-time").hidden = false;
    if (dial) {
      const hour = Number(time.slice(0, 2)) % 12;
      const minute = Number(time.slice(3, 5));
      $(".hours", dial).style.transform = "rotate(" + (hour * 30 + minute / 2) + "deg)";
      $(".minutes", dial).style.transform = "rotate(" + minute * 6 + "deg)";
      dial.classList.add("ready");
    }
    setTimeout(tick, 60000 - Date.now() % 60000);
  }
  tick();
}

// Both viewers work with buttons, arrow keys and horizontal touch gestures.
function bindSlides(root, surface, step) {
  const previous = $(".previous", root);
  const next = $(".next", root);
  previous.hidden = next.hidden = false;
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  root.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  });
  let origin;
  surface.addEventListener("touchstart", event => {
    origin = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  surface.addEventListener("touchend", event => {
    if (!origin) return;
    const dx = event.changedTouches[0].clientX - origin.clientX;
    const dy = event.changedTouches[0].clientY - origin.clientY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    origin = null;
  }, { passive: true });
}

function initIllustrations() {
  const image = $("#drawing");
  const figures = [
    { name: $(".drawing-name").textContent, src: image.src, srcset: image.srcset, alt: image.alt },
    { name: "Space telescope", src: "assets/images/telescope.webp", alt: "A space telescope with two extended solar panels" },
    { name: "Film camera", src: "assets/images/camera.webp", alt: "A film camera with an extended lens and mechanical controls" }
  ];
  let slide = 0;
  bindSlides($(".blueprint"), $(".drawing"), delta => {
    slide = (slide + delta + figures.length) % figures.length;
    const figure = figures[slide];
    image.srcset = figure.srcset || "";
    image.src = figure.src;
    image.alt = figure.alt;
    image.classList.toggle("flat", slide !== 0);
    $(".figure-number").textContent = "Fig. " + String(slide + 1).padStart(2, "0");
    $(".drawing-name").textContent = figure.name;
    revealImage(image, delta);
  });
}

function revealImage(image, direction) {
  if (reducedMotion.matches || !image.animate) return;
  const src = image.src;
  image.decode().then(() => {
    if (image.src !== src) return;
    image.animate([{ opacity: 0, scale: ".975", translate: (direction * 14) + "px 0" }, {}],
      { duration: 380, easing: "cubic-bezier(.2,.7,.25,1)" });
  }).catch(() => {}); // Rapid navigation can cancel the previous decode.
}

function initDialogs() {
  for (const dialog of document.querySelectorAll("dialog")) {
    $(".close", dialog).addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.close();
    });
  }
}

function initProjects() {
  const dialog = $("#project-details");
  const projects = portfolio.projects.filter(project => project.title && project.summary);
  $(".project-empty").hidden = projects.length > 0;
  for (const project of projects) {
    const card = $("#project-template").content.cloneNode(true);
    if (project.framed) $(".project-art", card).classList.add("framed-art");
    $(".eyebrow", card).textContent = project.category || "Project";
    $("button span", card).textContent = project.title;
    $(".summary", card).textContent = project.summary;
    if (project.image) {
      $("img", card).src = project.image;
    } else {
      $(".project-art", card).remove();
      $(".project-card", card).classList.add("text-only");
    }
    const tags = $(".tags", card);
    for (const tag of project.tags || []) tags.append(element("li", tag));
    tags.hidden = !tags.children.length;
    $("button", card).addEventListener("click", () => {
      $(".eyebrow", dialog).textContent = project.category || "Project";
      $("#detail-title").textContent = project.title;
      const details = $(".detail-text", dialog);
      details.replaceChildren(element("p", project.summary));
      for (const text of project.details || []) {
        if (text) details.append(element("p", text));
      }
      for (const [label, text] of [["My contribution", project.contribution], ["Results", project.results]]) {
        if (text) details.append(element("h3", label), element("p", text));
      }
      const tools = $(".tags", dialog);
      tools.replaceChildren(...Array.from(tags.children, item => item.cloneNode(true)));
      tools.hidden = !tools.children.length;
      const links = $(".project-links", dialog);
      links.replaceChildren();
      addLinks(links, project.links);
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    $(".project-grid").append(card);
  }
}

function initGallery() {
  const photos = portfolio.photos.filter(photo => photo.src && photo.alt);
  const sample = !photos.length && portfolio.showExamples;
  if (sample) photos.push(...sampleGallery);
  if (!photos.length) return;
  const note = $(".gallery-note");
  note.hidden = !sample;
  if (sample) note.textContent = "Sample gallery with photographs by Unsplash contributors.";
  const dialog = $("#lightbox");
  const enlarged = $(".enlarged");
  let current = 0;
  function caption(photo, parent) {
    parent.replaceChildren(photo.caption || photo.alt);
    const author = webLink(photo.credit, photo.source);
    if (photo.credit) parent.append(" · ", author || photo.credit);
  }
  function show(index) {
    const direction = index > current ? 1 : -1;
    current = (index + photos.length) % photos.length;
    const photo = photos[current];
    enlarged.src = photo.src;
    enlarged.alt = photo.alt;
    const text = $(".photo-controls p");
    caption(photo, text);
    text.prepend((current + 1) + " / " + photos.length + "  ·  ");
    if (!dialog.open) dialog.showModal();
    else revealImage(enlarged, direction);
  }
  if (photos.length > 1) bindSlides(dialog, enlarged, delta => show(current + delta));
  else $(".previous", dialog).hidden = $(".next", dialog).hidden = true;
  photos.forEach((photo, index) => {
    const frame = $("#photo-template").content.cloneNode(true);
    const img = $("img", frame);
    img.src = photo.src;
    img.alt = photo.alt;
    caption(photo, $("figcaption", frame));
    $(".photo", frame).addEventListener("click", () => show(index));
    $(".gallery").append(frame);
  });
}

function initContact() {
  const contact = $(".contact-options");
  const socials = $(".socials");
  addLinks(socials, portfolio.socials);
  socials.hidden = !socials.children.length;
  $("#year").textContent = new Date().getFullYear();
  if (!contact) return;
  const email = portfolio.email.trim();
  if (/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email)) {
    const link = element("a", email);
    link.prepend(icon("mail"));
    link.href = "mailto:" + email;
    contact.append(link);
  }
  const phone = portfolio.phone?.trim() || "";
  const number = phone.replace(/[\s()-]/g, "");
  if (/^\+?[0-9]{7,15}$/.test(number)) {
    const link = element("a", phone);
    link.prepend(icon("phone"));
    link.href = "tel:" + number;
    contact.append(link);
  }
  for (const profile of socials.children) {
    const link = profile.cloneNode(true);
    if (link.hostname === "github.com") link.replaceChildren("GitHub · " + link.pathname.slice(1));
    else link.replaceChildren(profile.textContent);
    link.prepend(icon("up-right"));
    contact.append(link);
  }
  $(".contact-note").hidden = contact.children.length > 0;
}

initTheme();
initNavigation();
initPageMotion();
initContact();
if ($("#local-time")) initClock();
if ($("#drawing")) initIllustrations();
if ($("dialog")) initDialogs();
if ($("#project-template")) initProjects();
if ($("#photo-template")) initGallery();
