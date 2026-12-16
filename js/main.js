import { getSite, getDoors, getProjects, getStory } from "./data.js?v=15";

const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
};
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const wait = (ms) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));

// العدد والمعدود: 1 مشروع واحد، 2 مشروعان، 3–10 مشاريع، 11+ مشروعاً.
function countAr(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;
}

/* ---------- الخيط: تبديل الإضاءة ---------- */
function setupCord() {
  const cord = $(".cord");
  const root = document.documentElement;
  const label = () => cord.setAttribute("aria-label", root.dataset.theme === "dark" ? "شغّل الوضع الفاتح" : "شغّل الوضع الداكن");
  label();
  cord.addEventListener("click", () => {
    cord.classList.remove("is-pulled");
    void cord.offsetWidth;
    cord.classList.add("is-pulled");
    setTimeout(() => {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("theme-v2", root.dataset.theme); } catch (e) {}
      label();
    }, reduced ? 0 : 180);
  });
}

/* ---------- الساعة (توقيت طرابلس) ---------- */
function setupClock(site) {
  const t = $("#clock-time");
  const d = $("#clock-date");
  const time = new Intl.DateTimeFormat("ar-LY-u-nu-latn", { timeZone: site.timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
  const date = new Intl.DateTimeFormat("ar-LY-u-nu-latn", { timeZone: site.timeZone, day: "numeric", month: "long", year: "numeric" });
  const tick = () => { const now = new Date(); t.textContent = time.format(now); d.textContent = date.format(now); };
  tick();
  setInterval(tick, 20000);
}

/* ---------- الواجهة ---------- */
function setupHero(site) {
  $("#hero-name").textContent = site.first;
  $("#hero-status").textContent = site.status;
  $("#hero-intro").textContent = site.intro;
  $("#foot-city").textContent = site.city;
  $("#year").textContent = new Date().getFullYear();

  const word = $("#pad-word");
  const sheet = $(".pad-sheet");
  let i = 0;
  word.textContent = site.roles[0];
  if (site.roles.length > 1) {
    setInterval(() => {
      if (document.hidden) return;
      i = (i + 1) % site.roles.length;
      if (reduced) { word.textContent = site.roles[i]; return; }
      sheet.classList.remove("is-flipping");
      void sheet.offsetWidth;
      sheet.classList.add("is-flipping");
      setTimeout(() => (word.textContent = site.roles[i]), 340);
    }, 2800);
  }

  const actions = $("#contact-actions");
  if (site.email) actions.append(el("a", { class: "btn btn-solid", href: `mailto:${site.email}` }, "راسلني ", el("span", { class: "btn-arrow", "aria-hidden": "true" }, "←")));
  for (const s of site.socials) actions.append(el("a", { class: "btn btn-ghost", href: s.url, target: "_blank", rel: "noopener" }, s.label));
  actions.append(el("a", { class: "btn btn-ghost", href: "#doors" }, "شاهد أعمالي"));
}

/* ---------- الأبواب ---------- */
function setupDoors(doors) {
  const row = $("#doors-row");
  const info = $("#doors-info");
  const section = $("#doors");
  const stage = $(".doors-stage");
  const title = $(".doors-title");
  const hint = $(".door-hint");

  const wraps = doors.map((door) => {
    const btn = el("button", { class: "door", type: "button", "aria-label": `ادخل باب ${door.title}`, style: `--door-color:${door.color}` },
      el("span", { class: "door-inside", "aria-hidden": "true" }),
      el("span", { class: "door-leaf", "aria-hidden": "true" }, el("span", { class: "plate" }, door.plate), el("span", { class: "knob" })));
    btn.addEventListener("click", () => openDoor(btn, door.id, stage));
    const wrap = el("div", { class: "door-wrap" }, btn, el("p", { class: "door-caption" }, door.title, el("small", {}, door.tagline)));
    row.append(wrap);
    return wrap;
  });

  const panels = doors.map((door) =>
    el("div", {},
      el("h3", {}, door.title),
      el("p", { class: "tag" }, "ماذا ستجد خلف هذا الباب"),
      el("ul", {}, door.points.map((p) => el("li", {}, p))),
      el("a", { class: "btn btn-solid", href: `#door/${door.id}` }, "ادخل ", el("span", { class: "btn-arrow", "aria-hidden": "true" }, "←"))));

  let shown = -1;
  const showInfo = (k) => {
    if (k === shown) return;
    shown = k;
    info.classList.toggle("is-on", k >= 0);
    if (k >= 0) info.replaceChildren(panels[k]);
  };

  // قصة التمرير: البابان معاً ← الباب الأول مع قائمته ← الباب الثاني. كل تغيير يدخل ويخرج بنعومة.
  const desktop = matchMedia("(min-width: 761px)");
  let flat = false;
  function frame() {
    if (!desktop.matches || reduced) {
      if (flat) return; // على الهاتف لا حركة مرتبطة بالتمرير: نصفّر مرة واحدة ثم لا عمل مع كل تمرير.
      flat = true;
      wraps.forEach((w) => { w.style.transform = ""; w.style.opacity = ""; });
      title.style.cssText = "";
      showInfo(-1);
      return;
    }
    flat = false;
    const span = section.offsetHeight - innerHeight;
    const p = clamp01(-section.getBoundingClientRect().top / span);
    const a = smooth((p - 0.16) / 0.18);
    const b = smooth((p - 0.56) / 0.18);
    const vw = innerWidth / 100;
    const w = wraps[0].offsetWidth;
    // العربية تُقرأ من اليمين: الباب الأول يمين الشاشة، والقائمة على يساره.
    const x0 = mix(mix(w * 0.72, 22 * vw, a), 75 * vw, b);
    const x1 = mix(mix(-w * 0.72, -70 * vw, a), 22 * vw, b);
    const s0 = mix(mix(1, 1.04, a), 0.92, b);
    const s1 = mix(mix(1, 0.92, a), 1.04, b);
    wraps[0].style.transform = `translate(calc(-50% + ${x0}px), -50%) scale(${s0})`;
    wraps[1].style.transform = `translate(calc(-50% + ${x1}px), -50%) scale(${s1})`;
    wraps[0].style.opacity = String(1 - b);
    wraps[1].style.opacity = String(Math.max(1 - a, b));
    title.style.opacity = String(1 - a);
    title.style.transform = `translateY(${-a * 40}px)`;
    showInfo(a > 0.6 && b < 0.4 ? 0 : b > 0.6 ? 1 : -1);
  }
  let queued = false;
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame(); }); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  frame();

  // اقتراب الماوس: الباب يميل نحوه، وينفرج قليلاً، ويتسرب الضوء من تحته.
  if (finePointer && !reduced) {
    stage.addEventListener("pointermove", (e) => {
      let over = false;
      for (const wrap of wraps) {
        const r = wrap.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = (e.clientX - cx) / (r.width / 2);
        const dy = (e.clientY - cy) / (r.height / 2);
        const dist = Math.hypot(dx * 0.8, dy * 0.6);
        const near = smooth(1.15 - dist * 0.55);
        wrap.style.setProperty("--near", near.toFixed(3));
        wrap.style.setProperty("--tx", (Math.max(-1, Math.min(1, dx)) * near).toFixed(3));
        wrap.style.setProperty("--ty", (Math.max(-1, Math.min(1, dy)) * near).toFixed(3));
        if (e.target.closest(".door") && wrap.contains(e.target)) over = true;
      }
      hint.classList.toggle("is-on", over);
      hint.style.left = `${e.clientX}px`;
      hint.style.top = `${e.clientY}px`;
    });
    stage.addEventListener("pointerleave", () => {
      hint.classList.remove("is-on");
      wraps.forEach((w) => ["--near", "--tx", "--ty"].forEach((k) => w.style.setProperty(k, "0")));
    });
  }
}

// الكاميرا تدخل: المسرح يقترب من الباب، والباب ينفتح، والضوء يملأ الشاشة، ثم تظهر الغرفة.
let entering = false;
async function openDoor(btn, id, stage) {
  if (entering) return;
  entering = true;
  $(".door-hint").classList.remove("is-on");
  if (reduced) { location.hash = `#door/${id}`; entering = false; return; }
  const r = btn.getBoundingClientRect();
  const ox = r.left + r.width / 2;
  const oy = r.top + r.height / 2;
  btn.classList.add("is-open");
  stage.style.transformOrigin = `${ox}px ${oy}px`;
  const camera = stage.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.06)", offset: 0.35 }, { transform: "scale(2.6)" }],
    { duration: 1300, easing: "cubic-bezier(.55,0,.2,1)", fill: "forwards" });

  const portal = $(".portal");
  Object.assign(portal.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  const sx = (innerWidth * 1.6) / r.width;
  const sy = (innerHeight * 1.6) / r.height;
  const tx = innerWidth / 2 - ox;
  const ty = innerHeight / 2 - oy;
  await wait(420);
  const glow = portal.animate(
    [
      { opacity: 0, transform: "translate(0,0) scale(.92)" },
      { opacity: 1, transform: "translate(0,0) scale(1)", offset: 0.3 },
      { opacity: 1, transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})` },
    ],
    { duration: 900, easing: "cubic-bezier(.6,0,.2,1)", fill: "forwards" });
  await glow.finished;

  location.hash = `#door/${id}`;
  camera.cancel();
  btn.classList.remove("is-open");
  stage.style.transformOrigin = "";
  await wait(60);
  await portal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: "ease-out", fill: "forwards" }).finished;
  glow.cancel();
  portal.getAnimations().forEach((a) => a.cancel());
  entering = false;
}

/* ---------- خلف الباب: النوافذ ---------- */
// صور الغلاف لا تُنزَّل إلا حين تقترب نافذتها من الشاشة، فلا تنتظر الغرفة 17 صورة دفعة واحدة.
const posterIO = "IntersectionObserver" in window
  ? new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { posterIO.unobserve(e.target); e.target._wake(); } }), { rootMargin: "900px 0px" })
  : null;

function mediaBlock(project) {
  const first = project.media[0];
  const isImage = first.type === "image";
  const screen = el("div", { class: "screen", "data-o": first.orientation || "portrait", "data-kind": first.type });
  let current = first;
  let video, img, play;
  const frame = el("div", { class: isImage ? "frame is-browser" : "frame" });

  if (isImage) {
    img = el("img", { src: first.src, alt: `${project.title}: ${first.label}`, loading: "lazy", width: "1280", height: "800" });
    frame.append(img);
  } else {
    video = el("video", { playsinline: true, preload: "none", "aria-label": `فيديو ${project.title}` });
    play = el("button", { class: "play", type: "button", "aria-label": `شغّل ${project.title}` }, el("span", { "aria-hidden": "true" }, "▶"));
    frame.append(video, play);
    play.addEventListener("click", () => {
      if (!video.getAttribute("src")) video.src = current.src;
      video.controls = true;
      play.hidden = true;
      document.querySelectorAll(".frame video").forEach((o) => o !== video && o.pause());
      video.play().catch(() => {});
    });
  }
  screen.append(frame);

  const orient = (item) => {
    if (item.orientation) { screen.dataset.o = item.orientation; return; }
    const probe = new Image();
    probe.onload = () => (screen.dataset.o = probe.naturalWidth > probe.naturalHeight ? "landscape" : "portrait");
    probe.src = item.poster;
  };
  if (isImage) orient(first);
  else {
    let woke = false;
    const wake = () => { if (woke) return; woke = true; if (!video.getAttribute("poster")) video.poster = current.poster; orient(current); };
    if (posterIO) { screen._wake = wake; posterIO.observe(screen); } else wake();
  }

  if (project.media.length > 1) {
    const group = el("div", { class: "clips", role: "group", "aria-label": isImage ? "اختر صفحة" : "اختر فيديو" });
    project.media.forEach((item, i) => {
      const b = el("button", { class: "clip", type: "button", "aria-pressed": i === 0 ? "true" : "false" }, item.label || `الجزء ${i + 1}`);
      b.addEventListener("click", () => {
        group.querySelectorAll(".clip").forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true");
        current = item;
        if (isImage) {
          img.style.opacity = "0";
          setTimeout(() => { img.src = item.src; img.alt = `${project.title}: ${item.label}`; img.style.opacity = "1"; }, reduced ? 0 : 200);
          return;
        }
        video.pause();
        video.removeAttribute("src");
        video.load();
        video.poster = item.poster;
        video.controls = false;
        play.hidden = false;
        orient(item);
      });
      group.append(b);
    });
    screen.append(group);
  }
  return screen;
}

function windowCard(project, i, color) {
  const brief = [["المشكلة", project.problem], ["السياق", project.context], ["الحل", project.approach], ["النتيجة", project.outcome]].filter(([, v]) => v);
  const videos = project.media.filter((m) => m.type === "video").length;
  const meta = el("p", { class: "window-meta" },
    el("span", { class: "window-no", style: `--door-color:${color}` }, String(i + 1).padStart(2, "0")),
    project.client && el("span", {}, project.client),
    project.kind && el("span", {}, project.kind),
    videos > 1 && el("span", {}, countAr(videos, "فيديو واحد", "فيديوهان", "فيديوهات", "فيديو")));
  const text = el("div", { class: "window-text" },
    meta,
    el("h2", {}, project.title, project.status && el("span", { class: "status" }, project.status)),
    project.oneLine && el("p", { class: "window-line" }, project.oneLine),
    brief.length ? el("dl", { class: "brief" }, brief.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))) : el("p", { class: "brief-missing" }, "قصة هذا المشروع تُكتب الآن."),
    el("div", { class: "chips" }, project.tags.map((t) => el("span", { class: "chip" }, t))));
  return el("article", { class: "window reveal", style: `--i:${Math.min(i, 6)}`, id: `w-${project.id}`, "aria-label": project.title }, text, mediaBlock(project));
}

function renderRoom(door, projects, doorIndex) {
  const n = projects.length;
  $("#room-kicker").textContent = `الباب ${String(doorIndex + 1).padStart(2, "0")}` + (n ? ` · ${countAr(n, "مشروع واحد", "مشروعان", "مشاريع", "مشروعاً")}` : "");
  $("#room-title").textContent = door.title;
  $("#room-lead").textContent = door.lead;
  const box = $("#windows");
  box.replaceChildren();
  if (!n) {
    box.append(el("div", { class: "empty-room" }, el("h2", {}, "النوافذ الأولى تُركّب الآن."), el("p", {}, "ستُفتح الأعمال هنا قريباً.")));
    return;
  }
  projects.forEach((p, i) => box.append(windowCard(p, i, door.color)));
  observeReveals(box);
}

/* ---------- القصة ---------- */
function setupStory(items) {
  const list = $("#story-list");
  const when = $("#story-when");
  const nodes = items.map((it) => el("li", { class: "story-item reveal", "data-when": it.when || "" },
    el("h3", {}, it.title), el("p", { class: "story-place" }, it.place), el("p", {}, it.text)));
  list.replaceChildren(...nodes);
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      nodes.forEach((n) => n.classList.toggle("is-on", n === e.target));
      when.textContent = e.target.dataset.when || "قبل ذلك";
    }
  }, { rootMargin: "-45% 0px -45% 0px" });
  nodes.forEach((n) => io.observe(n));
  observeReveals(list);
}

const revealIO = "IntersectionObserver" in window && !reduced
  ? new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (e.target.classList.add("is-in"), revealIO.unobserve(e.target))), { rootMargin: "0px 0px -10% 0px" })
  : null;
function observeReveals(root) {
  root.querySelectorAll(".reveal").forEach((n) => (revealIO ? revealIO.observe(n) : n.classList.add("is-in")));
}

/* ---------- قائمة الجوال ---------- */
function setupMenu() {
  const btn = $(".menu-btn");
  const nav = $("#phone-nav");
  const close = () => { nav.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", () => { const open = nav.hidden; nav.hidden = !open; btn.setAttribute("aria-expanded", String(open)); });
  nav.addEventListener("click", (e) => e.target.closest("a") && close());
  addEventListener("keydown", (e) => e.key === "Escape" && close());
}

/* ---------- التنقل ---------- */
function setupRouter(doors, projects) {
  const home = $("#view-home");
  const room = $("#view-door");
  let current = null;
  function route() {
    const hash = location.hash || "#home";
    const m = hash.match(/^#door\/([\w-]+)/);
    document.querySelectorAll("[data-link]").forEach((a) => a.removeAttribute("aria-current"));
    if (m) {
      const idx = doors.findIndex((d) => d.id === m[1]);
      if (idx >= 0) {
        if (current !== m[1]) renderRoom(doors[idx], projects.filter((p) => p.door === m[1]), idx);
        current = m[1];
        home.hidden = true;
        room.hidden = false;
        room.classList.remove("is-entering"); void room.offsetWidth; room.classList.add("is-entering");
        document.title = `${doors[idx].title} — زكريا نانيس`;
        document.querySelectorAll(`[href="#door/${m[1]}"][data-link]`).forEach((a) => a.setAttribute("aria-current", "page"));
        scrollTo({ top: 0, behavior: "instant" });
        return;
      }
    }
    current = null;
    room.hidden = true;
    document.querySelectorAll(".frame video").forEach((v) => v.pause());
    const wasHidden = home.hidden;
    home.hidden = false;
    document.title = "زكريا نانيس — مصمم موشن ومواقع";
    const target = document.getElementById(hash.slice(1));
    if (target) {
      requestAnimationFrame(() => target.scrollIntoView({ behavior: wasHidden || reduced ? "instant" : "smooth" }));
      document.querySelectorAll(`[href="${hash}"][data-link]`).forEach((a) => a.setAttribute("aria-current", "page"));
    }
    dispatchEvent(new Event("scroll"));
  }
  addEventListener("hashchange", route);
  route();
}

async function boot() {
  const [site, doors, projects, story] = await Promise.all([getSite(), getDoors(), getProjects(), getStory()]);
  setupCord();
  setupClock(site);
  setupHero(site);
  setupDoors(doors);
  setupStory(story);
  setupMenu();
  setupRouter(doors, projects);
}
boot();
