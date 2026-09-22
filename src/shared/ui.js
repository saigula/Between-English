export function createUI(C) {
  const $ = (q) => document.querySelector(q),
    $$ = (q) => Array.from(document.querySelectorAll(q));
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const iconpaths = {
    home: "M3 10 12 3l9 7M5 9v12h5v-6h4v6h5V9",
    methods: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    book: "M12 5c-4-3-8-2-9-1v16c3-2 6-2 9 0 3-2 6-2 9 0V4c-3-1-6-1-9 1zm0 0v15",
    review: "M20 8a8 8 0 1 0 0 8M20 3v5h-5M12 8v5l3 2",
    profile: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2",
    listening:
      "M3 13v-1a9 9 0 0 1 18 0v1M3 12h3v8H3zM18 12h3v8h-3zM18 20c0 2-3 2-5 2",
    speaking:
      "M9 4a3 3 0 0 1 6 0v8a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8",
    reading: "M4 3h16v18H4zM8 7h8M8 11h8M8 15h5",
    writing: "m4 16 12-12 4 4L8 20H4zM13 7l4 4M4 20h16",
    vocabulary: "M4 5h10v13H4zM9 2h10v13M7 9h4M7 13h4",
    grammar: "M4 5h16M4 12h10M4 19h16M17 9l3 3-3 3",
    sun: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1",
    school: "m2 8 10-5 10 5-10 5zM6 10v7c4 3 8 3 12 0v-7M22 8v9",
    target: "M21 12a9 9 0 1 1-9-9M17 3h4v4M21 3l-9 9M16 12a4 4 0 1 1-4-4",
    travel: "M3 16l18-8-5-3-4 5-5-1-4 3z",
    work: "M4 7h16v13H4zM8 7V3h8v4M4 12h16M10 12v3h4v-3",
    arrow: "M4 12h16M14 6l6 6-6 6",
    back: "M20 12H4M10 6l-6 6 6 6",
    check: "M4 12l5 5L20 6",
    close: "M5 5l14 14M19 5 5 19",
    play: "M8 4l12 8-12 8z",
    pause: "M8 4v16M16 4v16",
    settings: "M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6",
    download: "M12 3v12M7 10l5 5 5-5M4 15v6h16v-6",
    upload: "M12 16V4M7 9l5-5 5 5M4 16v5h16v-5",
    clock: "M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
    search: "M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14M15 15l6 6",
    help: "M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  };
  function ic(n) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${iconpaths[n] || iconpaths.book}"/></svg>`;
  }
  function btn(t, a, c = "primary", extra = "") {
    return `<button type="button" class="${c}" data-action="${a}" ${extra}>${t}</button>`;
  }
  const tag = (t, c = "") => `<span class="chip ${c}">${esc(t)}</span>`;
  const method = (id) => C.methods.find((x) => x.id === id) || C.methods[0],
    unit = (id) => C.units.find((x) => x.id === id),
    goal = (id) => C.goals.find((x) => x.id === id),
    skill = (id) => C.skills.find((x) => x.id === id)?.name || "综合",
    level = (id) => C.levels.find((x) => x.id === Number(id))?.name || "未选择";
  const date = (t) =>
      new Date(t).toLocaleDateString("zh-CN", {
        month: "numeric",
        day: "numeric",
      }),
    tm = (t) => {
      t = Math.max(0, Math.floor(t || 0));
      return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
    };

  function brand() {
    return `<button class="brand" data-action="home" aria-label="句间首页"><span class="brand-mark">b</span><span><strong>句间</strong><small>BETWEEN</small></span></button>`;
  }
  function heading(en, title, sub = "", right = "") {
    return `<div class="page-heading"><div><span class="eyebrow">${en}</span><h1 tabindex="-1">${title}</h1>${sub ? `<p class="subtitle">${sub}</p>` : ""}</div>${right}</div>`;
  }
  function empty(title, desc, button = "") {
    return `<div class="empty"><div class="icon-box">${ic("book")}</div><h2>${title}</h2><p>${desc}</p>${button ? `<div class="actions">${button}</div>` : ""}</div>`;
  }
  function mascot() {
    return `<svg class="mascot" viewBox="0 0 180 180" aria-hidden="true"><path d="M40 145C7 121 22 82 35 65C40 15 91 10 117 36C168 39 174 81 153 107C165 151 105 165 83 148C63 161 49 158 40 145Z" fill="#a58aff" stroke="#27202f" stroke-width="3"/><path d="M57 143l-8 20m66-17 8 17M28 91 12 86m143 8 15-8" fill="none" stroke="#27202f" stroke-width="4" stroke-linecap="round"/><ellipse cx="67" cy="76" rx="5" ry="8" fill="#27202f"/><ellipse cx="109" cy="76" rx="5" ry="8" fill="#27202f"/><path d="M74 97q16 18 32-2" fill="none" stroke="#27202f" stroke-width="4" stroke-linecap="round"/><path d="m49 117 31-5 9 33-31 5z" fill="#ffe477" stroke="#27202f" stroke-width="2"/><path d="m62 128 12-2m-9 8 9-2" stroke="#27202f" stroke-width="2"/></svg>`;
  }
  function art() {
    return `<div class="playful-art" aria-hidden="true"><span class="art-orbit"></span><span class="spark spark-one">✦</span><div class="idea-note"><small>A LITTLE EVERY DAY</small><strong>好奇心，<br>就是好起点。</strong><span>Listen. Read. Make it yours.</span></div><div class="character-note">${mascot()}<span>慢慢来，也能走很远。</span></div><div class="word-note"><span>HELLO, POSSIBILITY</span><b>敢试一句，<br>就多一种可能。</b></div><span class="art-sticker">试试看<br>YOU GOT THIS</span></div>`;
  }
  return {
    $,
    $$,
    esc,
    ic,
    btn,
    tag,
    method,
    unit,
    goal,
    skill,
    level,
    date,
    tm,
    brand,
    heading,
    empty,
    mascot,
    art,
  };
}
