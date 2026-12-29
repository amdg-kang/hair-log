// AWS 관리자 4번 시안 — 화면 동작과 더미 데이터 (시안용, 실제 코드 아님)
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = (n) => n.toLocaleString("ko-KR");
const icon = (id) => `<svg><use href="#i-${id}" /></svg>`;
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("aws004." + k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("aws004." + k, JSON.stringify(v));
    } catch {
      /* 저장 불가 환경은 무시 */
    }
  },
};
const app = $("#app");
const view = $("#view");

/* ================================================================
   메뉴 데이터 — 사이드바·레일·드로어·경로·검색·권한·메뉴 관리가 모두 이걸 쓴다
   1단계: 그룹 제목 (하위가 없으면 일반 메뉴) / 2단계: 아이콘 메뉴 / 3단계: 하위 화면
   ================================================================ */
const MENU = [
  { id: "dashboard", label: "대시보드", icon: "home", path: "/" },
  {
    id: "g-user",
    label: "사용자 관리",
    children: [
      {
        id: "m-member",
        label: "실사용자",
        icon: "users",
        children: [
          { id: "users", label: "회원 목록", path: "/users/members" },
          { id: "dormant", label: "휴면·탈퇴 회원", path: "/users/dormant" },
          { id: "user-log", label: "활동 이력", path: "/users/activity" },
        ],
      },
      {
        id: "m-admin",
        label: "관리자 계정",
        icon: "shield",
        children: [
          { id: "admins", label: "관리자 목록", path: "/admins" },
          { id: "admin-access", label: "접속 이력", path: "/admins/access" },
          { id: "admin-audit", label: "변경 이력", path: "/admins/audit" },
        ],
      },
    ],
  },
  {
    id: "g-auth",
    label: "권한",
    children: [
      {
        id: "m-role",
        label: "역할·권한",
        icon: "key",
        children: [
          { id: "roles", label: "역할별 권한", path: "/auth/roles" },
          { id: "role-menu", label: "메뉴별 권한 조회", path: "/auth/menus" },
        ],
      },
      {
        id: "m-access",
        label: "접근 제어",
        icon: "lock",
        children: [
          { id: "ip", label: "IP 허용 목록", path: "/auth/ip" },
          { id: "login-policy", label: "로그인 정책", path: "/auth/login-policy" },
        ],
      },
    ],
  },
  {
    id: "g-content",
    label: "콘텐츠",
    children: [
      {
        id: "m-board",
        label: "게시판",
        icon: "file",
        children: [
          { id: "boards", label: "게시판 설정", path: "/boards" },
          { id: "posts", label: "게시물 관리", path: "/boards/posts" },
          { id: "comments", label: "댓글 관리", path: "/boards/comments" },
        ],
      },
      { id: "notices", label: "공지·배너", icon: "megaphone", path: "/notices" },
    ],
  },
  {
    id: "g-system",
    label: "시스템",
    children: [
      { id: "menus", label: "메뉴 관리", icon: "tree", path: "/system/menus" },
      { id: "codes", label: "공통코드", icon: "hash", path: "/system/codes" },
      { id: "settings", label: "시스템 설정", icon: "settings", path: "/system/settings" },
    ],
  },
];
const MAX_DEPTH = 3;
const ICONS = ["users", "shield", "key", "lock", "file", "megaphone", "tree", "hash", "settings", "chart", "chat", "mail", "globe", "folder", "layers", "bell"];

const hasKids = (n) => Array.isArray(n.children);
function chainOf(id, nodes = MENU, acc = []) {
  for (const n of nodes) {
    const c = [...acc, n];
    if (n.id === id) return c;
    if (hasKids(n)) {
      const r = chainOf(id, n.children, c);
      if (r) return r;
    }
  }
  return null;
}
const nodeOf = (id) => chainOf(id)?.at(-1) ?? null;
const parentOf = (id) => {
  const c = chainOf(id);
  return c && c.length > 1 ? c[c.length - 2] : null;
};
const siblingsOf = (id) => parentOf(id)?.children ?? MENU;
const heightOf = (n) => (hasKids(n) && n.children.length ? 1 + Math.max(...n.children.map(heightOf)) : 0);
function walk(fn, nodes = MENU, depth = 1) {
  nodes.forEach((n) => {
    fn(n, depth);
    if (hasKids(n)) walk(fn, n.children, depth + 1);
  });
}
const leafIds = (n) => (hasKids(n) ? n.children.flatMap(leafIds) : [n.id]);
const visibleChain = (c) => c.every((n) => !n.hidden);
function allLeaves() {
  const out = [];
  walk((n) => {
    if (hasKids(n)) return;
    const c = chainOf(n.id);
    if (visibleChain(c)) out.push(c);
  });
  return out;
}
const iconOf = (n) => n.icon || "folder";

/* ================================================================
   상태
   ================================================================ */
let current = null;
const closed2 = new Set(store.get("closed2", [])); // 업무 트리에서 접어 둔 2단계 메뉴 (기본은 모두 펼침)
let navGroup = store.get("navGroup", "g-user"); // 왼쪽 트리에 보이는 업무(1단계). "fav"는 즐겨찾기
const collapsedSec = new Set(store.get("collapsedSec", []));
let favs = store.get("favs", ["roles", "codes", "users"]);
let recent = ["codes", "roles", "users", "menus"];
const tabsParam = new URLSearchParams(location.search).get("tabs"); // 미리보기에서 ?tabs=1 / ?tabs=0 으로 강제
let tabsOn = tabsParam != null ? tabsParam === "1" : store.get("tabsOn", true); // 4번 시안은 탭이 기본
let tabs = ["dashboard"];
let guard = null; // { dirty(): boolean, discard(): void } — 저장 안 한 변경 경고
let drillId = null;
let seq = 0;

/* ================================================================
   공통 UI: 토스트, 확인 창
   ================================================================ */
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  $("span", t).textContent = msg;
  t.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("is-on"), 2200);
}

function confirmDialog({ tone = "c-amber", ic = "alert", title, body, ok = "확인", cancel = "취소", danger = false }) {
  return new Promise((resolve) => {
    $("#dialog").innerHTML = `
      <div class="ico ${tone}">${icon(ic)}</div>
      <h3>${title}</h3><p>${body}</p>
      <div class="dialog-actions">
        <button class="btn btn-ghost" data-r="0">${cancel}</button>
        <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-r="1">${ok}</button>
      </div>`;
    app.classList.add("dialog-open");
    const done = (v) => {
      app.classList.remove("dialog-open");
      $("#dialogScrim").onclick = null;
      dialogEsc = null;
      resolve(v);
    };
    dialogEsc = () => done(false);
    $("#dialogScrim").onclick = (e) => {
      const b = e.target.closest("[data-r]");
      if (b) done(b.dataset.r === "1");
      else if (e.target.id === "dialogScrim") done(false);
    };
    $("#dialog [data-r='1']").focus();
  });
}
let dialogEsc = null;

/* ================================================================
   내비게이션: 트리(PC) / 레일+플라이아웃(태블릿) / 드릴다운(모바일)
   ================================================================ */
function navLink(n, cls, inner) {
  return `<a class="${cls}${n.id === current ? " is-on" : ""}" href="#${n.id}">${inner}</a>`;
}

function section(id, label, body) {
  return `<section class="tree-sec${collapsedSec.has(id) ? " is-collapsed" : ""}">
    <button class="t1" data-sec="${id}">${esc(label)}${icon("down")}</button>
    <div class="collapse"><div>${body}</div></div>
  </section>`;
}

/* PC: 상단에 업무(1단계)를 가로로 놓고, 왼쪽 트리에는 고른 업무의 2·3단계만 보여 준다 */
const groupOf = (id) => {
  const top = chainOf(id)?.[0];
  return top && hasKids(top) ? top.id : null;
};

function renderGnb() {
  const cur = groupOf(current);
  const favN = favs.filter((id) => nodeOf(id)).length;
  let h = `<button class="gnb-item gnb-fav${navGroup === "fav" ? " is-on" : ""}" data-module="fav">${icon("star")}즐겨찾기<em>${favN}</em></button>`;
  for (const n of MENU) {
    if (n.hidden) continue;
    if (!hasKids(n)) {
      h += `<a class="gnb-item${current === n.id ? " has-cur" : ""}" href="#${n.id}">${esc(n.label)}</a>`;
      continue;
    }
    // is-on: 왼쪽 트리에 펼쳐 둔 업무 / has-cur: 지금 보고 있는 화면이 속한 업무
    h += `<button class="gnb-item${navGroup === n.id ? " is-on" : ""}${cur === n.id ? " has-cur" : ""}" data-module="${n.id}">${esc(n.label)}</button>`;
  }
  $("#gnbMenu").innerHTML = h;
}

function renderTree() {
  const on = new Set((chainOf(current) || []).map((n) => n.id));
  let h = "";

  if (navGroup !== "fav" && !(nodeOf(navGroup) && hasKids(nodeOf(navGroup)) && !nodeOf(navGroup).hidden)) {
    navGroup = MENU.find((n) => hasKids(n) && !n.hidden)?.id ?? "fav";
  }

  if (navGroup === "fav") {
    const fav = favs.map((id) => chainOf(id)).filter((c) => c && !hasKids(c.at(-1)) && visibleChain(c));
    h += `<div class="mod-head">${icon("star")}<b>즐겨찾기</b><span>${fav.length}개</span></div>`;
    h += fav.length
      ? `<div class="fav-list">${fav
          .map((c) => {
            const n = c.at(-1);
            return navLink(n, "t2", `${icon("star")}<span>${esc(n.label)}</span><em>${esc(c.length > 1 ? c[c.length - 2].label : "")}</em>`);
          })
          .join("")}</div>`
      : `<p class="mod-empty">화면 제목 옆 ☆을 누르면<br />여기에 모여요</p>`;
  } else {
    const g = nodeOf(navGroup);
    const kids2 = g.children.filter((c) => !c.hidden);
    const foldable = kids2.some(hasKids);
    const anyOpen = kids2.some((c) => hasKids(c) && !closed2.has(c.id));
    const label = anyOpen ? "모두 접기" : "모두 펼치기";
    h += `<div class="mod-head"><b>${esc(g.label)}</b>${foldable ? `<button class="mod-fold" data-fold-all="${anyOpen ? "close" : "open"}">${label}</button>` : ""}</div>`;
    h += kids2
      .map((c) => {
        if (!hasKids(c)) return navLink(c, "t2", `${icon(iconOf(c))}<span>${esc(c.label)}</span>`);
        const kids = c.children.filter((k) => !k.hidden);
        return `<div class="t2-wrap${closed2.has(c.id) ? "" : " is-open"}${on.has(c.id) ? " has-on" : ""}">
          <button class="t2" data-open="${c.id}">${icon(iconOf(c))}<span>${esc(c.label)}</span><svg class="chev"><use href="#i-right" /></svg></button>
          <div class="collapse"><div><div class="t3-list">${kids.map((k) => navLink(k, "t3", esc(k.label))).join("")}</div></div></div>
        </div>`;
      })
      .join("");
  }
  $("#tree").innerHTML = h;
  renderGnb();
}

function renderRail() {
  const on = new Set((chainOf(current) || []).map((n) => n.id));
  const btn = (n) =>
    hasKids(n)
      ? `<button class="rail-btn${on.has(n.id) ? " is-on" : ""}" data-rail="${n.id}" title="${esc(n.label)}" aria-label="${esc(n.label)}">${icon(iconOf(n))}</button>`
      : `<a class="rail-btn${on.has(n.id) ? " is-on" : ""}" href="#${n.id}" title="${esc(n.label)}" aria-label="${esc(n.label)}">${icon(iconOf(n))}</a>`;
  $("#rail").innerHTML = MENU.filter((n) => !n.hidden)
    .map((n) => (hasKids(n) ? "<hr />" + n.children.filter((c) => !c.hidden).map(btn).join("") : btn(n)))
    .join("");
}

function openFlyout(b) {
  const fl = $("#flyout");
  const n = nodeOf(b.dataset.rail);
  if (fl.classList.contains("is-on") && fl.dataset.for === n.id) return closeFlyout();
  fl.dataset.for = n.id;
  fl.innerHTML =
    `<div class="flyout-head"><small>${esc(parentOf(n.id)?.label)}</small><b>${esc(n.label)}</b></div>` +
    n.children
      .filter((k) => !k.hidden)
      .map((k) => navLink(k, "t3", esc(k.label)))
      .join("");
  $$(".rail-btn.is-open").forEach((x) => x.classList.remove("is-open"));
  b.classList.add("is-open");
  fl.classList.add("is-on");
  const r = b.getBoundingClientRect();
  fl.style.top = Math.max(12, Math.min(r.top - 10, innerHeight - fl.offsetHeight - 12)) + "px";
}

function closeFlyout() {
  $("#flyout").classList.remove("is-on");
  $$(".rail-btn.is-open").forEach((x) => x.classList.remove("is-open"));
}

function renderDrill() {
  const on = new Set((chainOf(current) || []).map((n) => n.id));
  const item = (n) =>
    hasKids(n)
      ? `<button class="t2${on.has(n.id) ? " is-on" : ""}" data-drill="${n.id}">${icon(iconOf(n))}<span>${esc(n.label)}</span><svg class="chev"><use href="#i-right" /></svg></button>`
      : navLink(n, "t2", `${icon(iconOf(n))}<span>${esc(n.label)}</span>`);

  let p1 = "";
  for (const n of MENU) {
    if (n.hidden) continue;
    if (!hasKids(n)) p1 += `<div class="tree-sec">${item(n)}</div>`;
    else p1 += `<div class="tree-sec"><div class="t1">${esc(n.label)}</div>${n.children.filter((c) => !c.hidden).map(item).join("")}</div>`;
  }

  let p2 = "";
  const d = drillId && nodeOf(drillId);
  if (d && hasKids(d)) {
    p2 =
      `<button class="drill-back" data-drill-back>${icon("left")}전체 메뉴</button>
       <div class="drill-title"><small>${esc(parentOf(d.id)?.label)}</small><b>${esc(d.label)}</b></div>` +
      d.children
        .filter((k) => !k.hidden)
        .map((k) => navLink(k, "t3", `<span>${esc(k.label)}</span>${icon("right")}`))
        .join("");
  }
  $("#drill").innerHTML = `<div class="drill-track"><div class="drill-panel">${p1}</div><div class="drill-panel">${p2}</div></div>`;
}

function renderNav() {
  renderTree();
  renderRail();
  renderDrill();
}

function renderCrumbs() {
  const c = chainOf(current) || [];
  $("#crumbs").innerHTML = c.map((n, i) => (i === c.length - 1 ? `<b>${esc(n.label)}</b>` : `<span>${esc(n.label)}</span>`)).join(icon("right"));
  $("#mobileTitle").textContent = c.at(-1)?.label ?? "";
}

/* ───────── 탭 바 (4번 시안은 기본으로 켬) ───────── */
const MAX_TABS = 10;
function renderMdi() {
  app.classList.toggle("tabs-on", tabsOn);
  $("#tabsToggle").checked = tabsOn;
  if (!tabsOn) return;
  $("#mdiInner").innerHTML =
    tabs
      .map((id) => {
        const n = nodeOf(id);
        if (!n) return "";
        const pinned = id === "dashboard";
        return `<button class="mdi-tab${id === current ? " is-on" : ""}${pinned ? " pinned" : ""}" data-goto="${id}">
          ${pinned ? icon("home") : ""}${esc(n.label)}
          ${pinned ? "" : `<span class="x" data-close-tab="${id}" role="button" aria-label="${esc(n.label)} 닫기">${icon("x")}</span>`}
        </button>`;
      })
      .join("") +
    `<span class="mdi-count">${tabs.length} / ${MAX_TABS}</span>` +
    `<button class="mdi-closeall" data-action="close-tabs" title="대시보드와 지금 화면만 남기고 닫기"${tabs.every((t) => t === "dashboard" || t === current) ? " disabled" : ""}>다른 탭 닫기</button>`;
  $(".mdi-tab.is-on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function closeTab(id) {
  const i = tabs.indexOf(id);
  if (i < 0) return;
  tabs.splice(i, 1);
  if (id === current) location.hash = tabs[Math.max(0, i - 1)];
  else renderMdi();
}

/* ───────── 페이지 머리 ───────── */
function pageHead(sub = "", actions = "") {
  const c = chainOf(current);
  const n = c.at(-1);
  return `<div class="page-head">
    <div>
      <div class="m-crumbs">${c
        .slice(0, -1)
        .map((x) => esc(x.label))
        .join(icon("right"))}</div>
      <h1>${esc(n.label)}<button class="star-btn${favs.includes(n.id) ? " is-on" : ""}" data-action="fav" title="즐겨찾기" aria-label="즐겨찾기">${icon("star")}</button></h1>
      ${sub ? `<p class="sub">${sub}</p>` : ""}
    </div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ""}
  </div>`;
}

/* ================================================================
   차트
   ================================================================ */
function smooth(pts) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const t = 0.18;
    d += ` C${p1[0] + (p2[0] - p0[0]) * t},${p1[1] + (p2[1] - p0[1]) * t} ${p2[0] - (p3[0] - p1[0]) * t},${p2[1] - (p3[1] - p1[1]) * t} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function sparkPath(data, w = 88, h = 36) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  return smooth(data.map((v, i) => [(i / (data.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)]));
}

function visitSeries(days) {
  let seed = days * 13 + 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const wk = d.getDay() === 0 || d.getDay() === 6;
    const base = 2850 + (days - i) * (320 / days);
    out.push({
      date: d,
      a: Math.round(base + rnd() * 380 - (wk ? 560 : 0)),
      b: Math.round(base - 220 + rnd() * 380 - (wk ? 500 : 0)),
    });
  }
  return out;
}

function drawChart(el, data) {
  const W = el.clientWidth || 600;
  const H = el.clientHeight || 250;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = Math.ceil(Math.max(...data.flatMap((d) => [d.a, d.b])) / 1000) * 1000;
  const x = (i) => pad.l + (i / (data.length - 1)) * iw;
  const y = (v) => pad.t + ih - (v / max) * ih;
  const line = smooth(data.map((d, i) => [x(i), y(d.a)]));
  const area = `${line} L${x(data.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z`;
  const grid = [0, 1, 2, 3, 4]
    .map((i) => {
      const v = (max / 4) * i;
      return `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" /><text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    })
    .join("");
  const every = Math.ceil(data.length / (W < 500 ? 4 : 7));
  const xl = data
    .map((d, i) =>
      (i % every === 0 && data.length - 1 - i >= every * 0.6) || i === data.length - 1
        ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${d.date.getMonth() + 1}.${d.date.getDate()}</text>`
        : "",
    )
    .join("");

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}">
      <defs><linearGradient id="gA" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1f63d6" stop-opacity=".2" /><stop offset="1" stop-color="#1f63d6" stop-opacity="0" /></linearGradient></defs>
      <g class="grid axis">${grid}</g><g class="axis">${xl}</g>
      <path d="${smooth(data.map((d, i) => [x(i), y(d.b)]))}" stroke="#a9b2c0" stroke-width="2" stroke-dasharray="4 4" />
      <path d="${area}" fill="url(#gA)" stroke="none" />
      <path d="${line}" stroke="#1f63d6" stroke-width="2.5" />
      <line class="hover-line" data-h="l" y1="${pad.t}" y2="${pad.t + ih}" style="display:none" />
      <circle data-h="a" r="5" fill="#fff" stroke="#1f63d6" stroke-width="2.5" style="display:none" />
      <circle data-h="b" r="4" fill="#fff" stroke="#a9b2c0" stroke-width="2" style="display:none" />
      <rect class="hit" x="${pad.l}" y="0" width="${iw}" height="${H}" fill="transparent" stroke="none" />
    </svg>
    <div class="tip"></div>`;

  const tip = $(".tip", el);
  const show = (evt) => {
    const rect = el.getBoundingClientRect();
    const px = ((evt.touches ? evt.touches[0].clientX : evt.clientX) - rect.left) * (W / rect.width);
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((px - pad.l) / iw) * (data.length - 1))));
    const d = data[i];
    for (const [k, v] of [
      ["a", d.a],
      ["b", d.b],
    ]) {
      const c = $(`[data-h="${k}"]`, el);
      c.setAttribute("cx", x(i));
      c.setAttribute("cy", y(v));
      c.style.display = "";
    }
    const l = $('[data-h="l"]', el);
    l.setAttribute("x1", x(i));
    l.setAttribute("x2", x(i));
    l.style.display = "";
    tip.innerHTML = `<b>${d.date.getMonth() + 1}월 ${d.date.getDate()}일</b>
      <span><i style="background:#1f63d6"></i>이번 기간 ${fmt(d.a)}명</span>
      <span><i style="background:#a9b2c0"></i>이전 기간 ${fmt(d.b)}명</span>`;
    tip.style.left = Math.max(80, Math.min(rect.width - 80, (x(i) / W) * rect.width)) + "px";
    tip.style.top = (y(d.a) / H) * rect.height - 66 + "px";
    tip.classList.add("is-on");
  };
  const hide = () => {
    tip.classList.remove("is-on");
    $$("[data-h]", el).forEach((n) => (n.style.display = "none"));
  };
  const hit = $(".hit", el);
  hit.addEventListener("mousemove", show);
  hit.addEventListener("touchstart", show, { passive: true });
  hit.addEventListener("touchmove", show, { passive: true });
  hit.addEventListener("mouseleave", hide);
  hit.addEventListener("touchend", hide);
}

/* ================================================================
   더미 데이터
   ================================================================ */
const MEMBERS = [
  ["김하늘", "sky.kim", 210, "VIP", "카카오", "2024.03.12", "방금 전", "active"],
  ["박서준", "seojun.p", 200, "일반", "이메일", "2025.11.02", "3분 전", "active"],
  ["이지은", "jieun_lee", 330, "VIP", "네이버", "2023.08.27", "18분 전", "active"],
  ["최유나", "yuna.choi", 300, "일반", "애플", "2025.06.19", "어제", "leaving"],
  ["정민호", "minho.j", 150, "일반", "카카오", "2026.11.28", "5시간 전", "active"],
  ["한소희", "sohee.h", 20, "골드", "이메일", "2024.12.05", "2시간 전", "active"],
  ["오세훈", "sehun.oh", 260, "일반", "구글", "2022.02.14", "4개월 전", "dormant"],
  ["윤아린", "arin.y", 280, "VIP", "네이버", "2023.05.30", "1일 전", "active"],
  ["장도윤", "doyun.jang", 180, "일반", "카카오", "2025.09.11", "2주 전", "banned"],
  ["임채원", "chaewon.l", 350, "실버", "이메일", "2026.10.03", "3일 전", "active"],
  ["서지호", "jiho.seo", 120, "일반", "애플", "2021.07.21", "7개월 전", "dormant"],
  ["강다은", "daeun.k", 240, "일반", "이메일", "2026.11.30", "1시간 전", "active"],
].map(([name, id, h, grade, path, joined, seen, status]) => ({ name, email: `${id}@example.com`, h, grade, path, joined, seen, status }));

const STATUS = {
  active: ["활성", "c-mint"],
  dormant: ["휴면", "c-gray"],
  banned: ["정지", "c-rose"],
  leaving: ["탈퇴 예정", "c-amber"],
};
const GRADE_TONE = { VIP: "c-violet", 골드: "c-amber", 실버: "c-sky", 일반: "c-gray" };

const SECURITY = [
  { tone: "c-rose", ic: "lock", html: "<b>test.admin</b> 계정이 로그인 5회 실패로 잠겼어요", sub: "211.234.10.8 · 서울", time: "9분 전", act: "잠금 해제" },
  { tone: "c-amber", ic: "globe", html: "<b>박준영</b>님이 처음 보는 IP에서 접속했어요", sub: "175.223.41.2 · 부산", time: "42분 전" },
  { tone: "c-rose", ic: "ban", html: "해외 IP 로그인 시도 <b>12건</b>을 차단했어요", sub: "허용 목록에 없는 IP", time: "1시간 전" },
  { tone: "c-violet", ic: "key", html: "관리자 <b>3명</b>의 비밀번호가 7일 안에 만료돼요", sub: "이수진, 최현우 외 1명", time: "오늘" },
];

const AUDIT = [
  {
    who: "김민지",
    h: 280,
    role: "운영자",
    action: "역할 <b>게시판 관리자</b>의 권한을 바꿨어요",
    target: ["권한", "역할별 권한"],
    time: "10:42",
    diff: [
      ["댓글 관리", "삭제 없음", "삭제 허용"],
      ["게시물 관리", "다운로드 없음", "다운로드 허용"],
    ],
  },
  { who: "박준영", h: 200, role: "운영자", action: "공통코드 <b>USER_GRADE</b>를 수정했어요", target: ["시스템", "공통코드"], time: "10:15", diff: [["VIP 코드명", "VIP", "VIP 회원"]] },
  { who: "강성문", h: 232, role: "최고 관리자", action: "메뉴 <b>시스템 설정</b>을 숨겼어요", target: ["시스템", "메뉴 관리"], time: "09:58", diff: [["사이드바 표시", "표시", "숨김"]] },
  {
    who: "이수진",
    h: 20,
    role: "CS 담당",
    action: "회원 <b>장도윤</b>을 이용 정지했어요",
    target: ["사용자 관리", "회원 목록"],
    time: "09:31",
    diff: [
      ["상태", "활성", "정지"],
      ["사유", "", "스팸 게시물 반복"],
    ],
  },
  { who: "김민지", h: 280, role: "운영자", action: "관리자 <b>test.admin</b>을 추가했어요", target: ["관리자 계정", "관리자 목록"], time: "어제", diff: [["역할", "", "조회 전용"]] },
];

const USER_LOG = [
  ["10:48", "김하늘", 210, "로그인", "c-sky", "카카오 로그인", "phone", "iPhone · 서울"],
  ["10:46", "정민호", 150, "글 작성", "c-violet", "자유게시판 “주말 산책 코스 추천”", "monitor", "Chrome · 부산"],
  ["10:41", "강다은", 240, "가입", "c-mint", "이메일로 가입", "phone", "Android · 대구"],
  ["10:39", "박서준", 200, "정보 수정", "c-gray", "휴대폰 번호 변경", "monitor", "Chrome · 서울"],
  ["10:35", "최유나", 300, "탈퇴 신청", "c-rose", "사유: 이용 빈도가 낮아요", "phone", "iPhone · 인천"],
  ["10:30", "윤아린", 280, "로그인", "c-sky", "네이버 로그인", "monitor", "Safari · 서울"],
  ["10:22", "임채원", 350, "댓글", "c-violet", "“12월 정기 모임 안내”에 댓글", "phone", "Android · 광주"],
];

const ROLES = [
  { id: "super", name: "최고 관리자", desc: "모든 메뉴와 권한을 가져요", tone: "c-primary", ic: "shield", members: [["강성문", 232]], locked: true },
  { id: "ops", name: "운영자", desc: "회원·콘텐츠 운영 전반", tone: "c-violet", ic: "users", members: [["김민지", 280], ["박준영", 200], ["최현우", 120], ["한지민", 330], ["오태경", 160]] },
  { id: "board", name: "게시판 관리자", desc: "게시판과 게시물만 관리", tone: "c-mint", ic: "file", members: [["정다빈", 150], ["서유리", 20], ["노승현", 250]] },
  { id: "cs", name: "CS 담당", desc: "회원 조회와 문의 대응", tone: "c-amber", ic: "chat", members: [["이수진", 20], ["문가영", 300], ["배준호", 190], ["유하은", 350], ["권도현", 60], ["신예린", 230]] },
  { id: "viewer", name: "조회 전용", desc: "볼 수만 있고 바꿀 수 없어요", tone: "c-gray", ic: "search", members: [["test.admin", 210], ["감사팀", 40], ["외부 감사", 270], ["임시 계정", 100]] },
];
const COLS = ["조회", "등록", "수정", "삭제", "다운로드"];

const CODE_GROUPS = [
  {
    id: "USER_STATUS",
    name: "회원 상태",
    desc: "회원 계정의 현재 상태",
    updated: "2026.11.28 · 박준영",
    codes: [
      ["ACTIVE", "활성", "정상 이용 중"],
      ["DORMANT", "휴면", "1년 이상 미접속"],
      ["BANNED", "정지", "운영 정책 위반으로 이용 제한"],
      ["LEAVING", "탈퇴 예정", "탈퇴 신청 후 7일 유예"],
      ["LEFT", "탈퇴", "탈퇴 완료, 개인정보 파기"],
    ],
  },
  {
    id: "USER_GRADE",
    name: "회원 등급",
    desc: "구매·활동 실적에 따른 등급",
    updated: "2026.12.01 · 박준영",
    codes: [
      ["BASIC", "일반", "기본 등급"],
      ["SILVER", "실버", "최근 3개월 활동 10회 이상"],
      ["GOLD", "골드", "최근 3개월 활동 30회 이상"],
      ["VIP", "VIP 회원", "운영자가 직접 지정"],
    ],
  },
  {
    id: "JOIN_PATH",
    name: "가입 경로",
    desc: "회원가입에 사용한 인증 수단",
    updated: "2026.09.14 · 김민지",
    codes: [
      ["EMAIL", "이메일", ""],
      ["KAKAO", "카카오", "카카오 로그인"],
      ["NAVER", "네이버", "네이버 로그인"],
      ["APPLE", "애플", "Sign in with Apple"],
      ["GOOGLE", "구글", "Google 로그인"],
    ],
  },
  {
    id: "BOARD_TYPE",
    name: "게시판 유형",
    desc: "게시판을 만들 때 고르는 형태",
    updated: "2026.08.02 · 강성문",
    codes: [
      ["NOTICE", "공지형", "관리자만 글쓰기"],
      ["FREE", "자유형", "누구나 글쓰기"],
      ["QNA", "문답형", "질문과 답변"],
      ["GALLERY", "갤러리형", "이미지 중심"],
    ],
  },
  {
    id: "INQUIRY_CAT",
    name: "문의 분류",
    desc: "1:1 문의 카테고리",
    updated: "2026.10.20 · 이수진",
    codes: [
      ["PAY", "결제", ""],
      ["ACCOUNT", "계정", "로그인·탈퇴 등"],
      ["BUG", "오류", "앱·웹 오류 신고"],
      ["ETC", "기타", ""],
    ],
  },
  {
    id: "ADMIN_ACTION",
    name: "관리자 행위",
    desc: "변경 이력에 남는 행위 종류",
    updated: "2026.07.11 · 강성문",
    codes: [
      ["CREATE", "등록", ""],
      ["UPDATE", "수정", ""],
      ["DELETE", "삭제", ""],
      ["LOGIN", "로그인", ""],
      ["LOCK", "계정 잠금", "로그인 실패 누적"],
    ],
  },
  {
    id: "YN",
    name: "사용 여부",
    desc: "예/아니요 공통값",
    updated: "2026.01.05 · 강성문",
    codes: [
      ["Y", "사용", ""],
      ["N", "미사용", ""],
    ],
  },
].map((g) => ({ ...g, codes: g.codes.map(([code, name, desc]) => ({ code, name, desc, use: code !== "LEFT" })) }));

/* ================================================================
   페이지: 대시보드
   ================================================================ */
const KPIS = [
  { label: "오늘 접속 회원", ic: "users", tone: "c-primary", value: 3214, unit: "명", delta: 8.2, note: "어제 대비", spark: [8, 9, 8, 10, 11, 10, 12, 12, 13, 12, 14, 15], color: "#1f63d6" },
  { label: "오늘 접속 관리자", ic: "shield", tone: "c-violet", value: 7, unit: "명", foot: '<span class="tag c-mint dot">4명 접속 중</span>', spark: [3, 5, 4, 6, 5, 7, 6, 5, 7, 6, 7, 7], color: "#7048d0" },
  { label: "신규 가입", ic: "user-plus", tone: "c-mint", value: 86, unit: "명", delta: 12.5, note: "어제 대비", spark: [5, 7, 6, 8, 7, 9, 8, 10, 9, 11, 12, 13], color: "#13915f" },
  { label: "로그인 실패", ic: "alert", tone: "c-rose", value: 23, unit: "건", delta: 15, note: "어제 대비", bad: true, spark: [4, 5, 3, 4, 6, 5, 4, 7, 6, 8, 9, 11], color: "#d93a3a" },
];

let chartRange = 14;
const dashboard = {
  html: () =>
    pageHead(
      "오늘 관리자 <b>4명</b>이 <b>12건</b>을 변경했어요. 확인이 필요한 보안 이벤트가 <b>2건</b> 있어요.",
      `<button class="btn btn-ghost">${icon("download")}이력 내보내기</button>`,
    ) +
    `<div class="kpis">${KPIS.map((k) => {
      const up = (k.delta ?? 0) >= 0;
      const good = k.bad ? !up : up;
      return `<article class="kpi ${k.tone}">
        <div class="kpi-top"><span class="kpi-icon">${icon(k.ic)}</span>${k.label}</div>
        <div class="kpi-value">${fmt(k.value)}<small>${k.unit}</small></div>
        <div class="kpi-foot">${k.foot ?? `<span class="delta ${good ? "up" : "down"}">${up ? "▲" : "▼"} ${Math.abs(k.delta)}%</span><span class="muted">${k.note}</span>`}</div>
        <svg class="spark" viewBox="0 0 88 36" preserveAspectRatio="none"><path d="${sparkPath(k.spark)}" stroke="${k.color}" /></svg>
      </article>`;
    }).join("")}</div>

    <div class="bento">
      <article class="card span-8">
        <div class="card-head wrap">
          <div><h2>회원 접속 추이</h2><p class="card-sub">하루 동안 한 번 이상 접속한 회원 수</p></div>
          <div class="seg" id="rangeSeg">${[7, 14, 30].map((d) => `<button data-range="${d}" class="${d === chartRange ? "is-on" : ""}">${d}일</button>`).join("")}</div>
        </div>
        <div class="legend"><span><i style="background:#1f63d6"></i>이번 기간</span><span><i style="background:#a9b2c0"></i>이전 기간</span></div>
        <div class="chart" id="chart"></div>
      </article>

      <article class="card span-4">
        <div class="card-head"><div><h2>보안·접속</h2><p class="card-sub">관리자 계정 기준</p></div><a class="link" href="#admin-access">접속 이력</a></div>
        <div class="online-row">
          <div class="stack">${[
            ["김", 280],
            ["박", 200],
            ["이", 20],
            ["강", 232],
          ]
            .map(([n, h]) => `<span class="avatar avatar-sm online" style="--h:${h}">${n}</span>`)
            .join("")}</div>
          <p><b>4명</b>이 지금 접속 중이에요<br />김민지, 박준영 외 2명</p>
        </div>
        <ul class="list">${SECURITY.map(
          (s, i) => `<li class="row-item ${s.tone}">
            <span class="ico">${icon(s.ic)}</span>
            <div class="row-text">${s.html}<small>${s.sub}</small>${s.act ? `<button class="btn btn-sm btn-soft" style="margin-top:8px" data-unlock="${i}">${icon("unlock")}${s.act}</button>` : ""}</div>
            <span class="row-time">${s.time}</span>
          </li>`,
        ).join("")}</ul>
      </article>

      <article class="card span-6">
        <div class="card-head"><div><h2>관리자 변경 이력 <span class="count-pill">오늘 12</span></h2><p class="card-sub">항목을 누르면 바뀌기 전·후 값을 볼 수 있어요</p></div><a class="link" href="#admin-audit">전체 보기</a></div>
        <ul class="list audit">${AUDIT.map(
          (a, i) => `<li class="row-item${i === 0 ? " is-open" : ""}" data-audit>
            <span class="avatar avatar-sm" style="--h:${a.h}">${a.who[0]}</span>
            <div class="row-text"><b>${a.who}</b>님이 ${a.action}
              <span class="target">${icon("folder")}${a.target.join(" › ")} · ${a.role}</span>
            </div>
            <span class="row-time">${a.time}</span>
            <div class="diff">${a.diff
              .map(
                ([k, b, c]) => `<div class="diff-line"><span>${k}</span>${b ? `<del>${b}</del>` : `<del>없음</del>`}${icon("arrow")}<ins>${c}</ins></div>`,
              )
              .join("")}</div>
          </li>`,
        ).join("")}</ul>
      </article>

      <article class="card span-6">
        <div class="card-head"><div><h2>회원 활동 <span class="tag c-mint dot">실시간</span></h2><p class="card-sub">로그인·가입·글 작성 등 회원이 한 일</p></div><a class="link" href="#user-log">전체 보기</a></div>
        <div class="log">
          <div class="log-row head"><span>시간</span><span>회원</span><span>활동</span><span>내용</span><span>기기 · 지역</span></div>
          ${USER_LOG.map(
            ([t, n, h, act, tone, detail, dev, meta]) => `<div class="log-row">
              <span class="log-time">${t}</span>
              <span class="log-who"><span class="avatar avatar-xs" style="--h:${h}">${n[0]}</span><span>${n}</span></span>
              <span class="tag ${tone}">${act}</span>
              <span class="log-detail">${detail}</span>
              <span class="log-meta">${icon(dev)}${meta}</span>
            </div>`,
          ).join("")}
        </div>
      </article>
    </div>`,
  mount() {
    const el = $("#chart");
    const draw = () => drawChart(el, visitSeries(chartRange));
    new ResizeObserver(draw).observe(el);
    view.onclick = (e) => {
      const r = e.target.closest("[data-range]");
      if (r) {
        chartRange = +r.dataset.range;
        $$("#rangeSeg button").forEach((b) => b.classList.toggle("is-on", b === r));
        draw();
        return;
      }
      const u = e.target.closest("[data-unlock]");
      if (u) {
        u.closest(".row-item").querySelector(".row-text").innerHTML = "<b>test.admin</b> 계정 잠금을 해제했어요<small>방금 · 강성문</small>";
        u.closest(".row-item").className = "row-item c-mint";
        u.closest(".row-item").querySelector(".ico").innerHTML = icon("unlock");
        toast("test.admin 계정 잠금을 해제했어요");
        return;
      }
      const a = e.target.closest("[data-audit]");
      if (a) a.classList.toggle("is-open");
    };
  },
};

/* ================================================================
   페이지: 회원 목록
   ================================================================ */
let mFilter = "all";
let mQuery = "";
let pendingMember = null;
const mSel = new Set(); // 그리드에서 체크한 회원 (MEMBERS 인덱스)

function memberList() {
  return MEMBERS.filter((m) => (mFilter === "all" || m.status === mFilter) && (!mQuery || (m.name + m.email).toLowerCase().includes(mQuery)));
}

function renderMembers() {
  const list = memberList();
  const tag = (m) => `<span class="tag dot ${STATUS[m.status][1]}">${STATUS[m.status][0]}</span>`;
  const grade = (m) => `<span class="tag ${GRADE_TONE[m.grade]}">${m.grade}</span>`;
  $("#memberRows").innerHTML = list.length
    ? list
        .map((m, i) => {
          const k = MEMBERS.indexOf(m);
          return `<tr data-member="${k}"${mSel.has(k) ? ' class="is-sel"' : ""}>
          <td class="c-chk"><input type="checkbox" class="check" data-sel="${k}"${mSel.has(k) ? " checked" : ""} aria-label="${m.name} 선택" /></td>
          <td class="c-no">${i + 1}</td>
          <td><strong>${m.name}</strong></td><td>${m.email}</td>
          <td>${tag(m)}</td><td>${grade(m)}</td><td>${m.path}</td>
          <td class="c-num">${m.joined}</td><td>${m.seen}</td><td class="mono">121.134.22.${m.h % 200}</td>
        </tr>`;
        })
        .join("")
    : `<tr><td colspan="10" style="text-align:center;padding:40px;color:var(--text-3)">조건에 맞는 회원이 없어요</td></tr>`;
  $("#gridCount").innerHTML = `조회 <b>${list.length}</b>건`;
  syncSel(list);
  $("#memberCards").innerHTML = list
    .map(
      (m) => `<li class="m-card" data-member="${MEMBERS.indexOf(m)}">
        <span class="avatar" style="--h:${m.h}">${m.name[0]}</span>
        <div><strong>${m.name}</strong> ${m.grade !== "일반" ? grade(m) : ""}<div class="m-sub">${m.email} · 최근 ${m.seen}</div></div>
        ${tag(m)}
      </li>`,
    )
    .join("");
}

function syncSel(list = memberList()) {
  const keys = list.map((m) => MEMBERS.indexOf(m));
  const n = keys.filter((k) => mSel.has(k)).length;
  const all = $("#chkAll");
  all.checked = n > 0 && n === keys.length;
  all.indeterminate = n > 0 && n < keys.length;
  $("#selCount").innerHTML = n ? `<b>${n}</b>건 선택` : "";
  $$("[data-need-sel]").forEach((b) => (b.disabled = !n));
}

function openMember(m) {
  $("#sheetBody").innerHTML = `
    <div class="sheet-cover"><button class="icon-btn" data-action="close-sheet" aria-label="닫기">${icon("x")}</button></div>
    <div class="sheet-profile">
      <span class="avatar avatar-lg" style="--h:${m.h}">${m.name[0]}</span>
      <h3>${m.name} <span class="tag ${GRADE_TONE[m.grade]}">${m.grade}</span></h3>
      <p>${m.email}</p>
    </div>
    <div class="sheet-section">
      <h4>기본 정보</h4>
      <dl class="kv">
        <dt>상태</dt><dd><span class="tag dot ${STATUS[m.status][1]}">${STATUS[m.status][0]}</span></dd>
        <dt>가입 경로</dt><dd>${m.path}</dd>
        <dt>가입일</dt><dd>${m.joined}</dd>
        <dt>최근 접속</dt><dd>${m.seen}</dd>
        <dt>최근 IP</dt><dd class="mono">121.134.22.${m.h % 200}</dd>
      </dl>
    </div>
    <div class="sheet-section">
      <h4>최근 활동</h4>
      <ul class="list">
        <li class="row-item c-sky"><span class="ico">${icon("login")}</span><div class="row-text">로그인<small>iPhone · 서울</small></div><span class="row-time">${m.seen}</span></li>
        <li class="row-item c-violet"><span class="ico">${icon("chat")}</span><div class="row-text">“12월 정기 모임 안내”에 댓글<small>자유게시판</small></div><span class="row-time">3일 전</span></li>
        <li class="row-item c-gray"><span class="ico">${icon("pencil")}</span><div class="row-text">휴대폰 번호 변경<small>Chrome · 서울</small></div><span class="row-time">1주 전</span></li>
      </ul>
    </div>
    <div class="sheet-actions">
      <button class="btn btn-ghost">${icon("ban")}이용 정지</button>
      <button class="btn btn-primary">${icon("mail")}메시지 보내기</button>
    </div>`;
  app.classList.add("sheet-open");
}

const users = {
  html: () =>
    pageHead(
      "전체 <b>12,480명</b> · 이번 달 <b>+1,284명</b> 가입",
      `<button class="btn btn-ghost">${icon("download")}엑셀</button><button class="btn btn-primary">${icon("plus")}회원 추가</button>`,
    ) +
    `<form class="cond" id="cond"><div class="cond-fields">
      <label class="cond-f cond-q"><span>회원명·이메일</span><input class="input input-sm" id="memberSearch" placeholder="이름, 이메일로 검색" value="${esc(mQuery)}" autocomplete="off" /></label>
      <label class="cond-f not-mobile"><span>상태</span><select class="input input-sm" id="condStatus">${[
        ["all", "전체"],
        ...Object.entries(STATUS).map(([k, v]) => [k, v[0]]),
      ]
        .map(([k, l]) => `<option value="${k}"${mFilter === k ? " selected" : ""}>${l}</option>`)
        .join("")}</select></label>
      <label class="cond-f not-mobile"><span>등급</span><select class="input input-sm"><option>전체</option><option>VIP</option><option>골드</option><option>실버</option><option>일반</option></select></label>
      <label class="cond-f not-mobile"><span>가입 경로</span><select class="input input-sm"><option>전체</option><option>이메일</option><option>카카오</option><option>네이버</option><option>구글</option><option>애플</option></select></label>
      <div class="cond-f cond-date not-mobile"><span>가입일</span><div><input type="date" class="input input-sm" value="2021-01-01" aria-label="가입일 시작" /><i>~</i><input type="date" class="input input-sm" value="2026-12-01" aria-label="가입일 끝" /></div></div>
      </div>
      <div class="cond-btns">
        <button type="button" class="btn btn-ghost btn-sm not-mobile" data-cond-reset>${icon("undo")}초기화</button>
        <button type="submit" class="btn btn-primary btn-sm">${icon("search")}조회<kbd class="not-mobile">Enter</kbd></button>
      </div>
    </form>
    <div class="card card-table">
      <div class="toolbar">
        <div class="grid-title not-mobile"><b>회원 목록</b><span id="gridCount"></span></div>
        <div class="chips" id="chips"></div>
        <div class="toolbar-right not-mobile">
          <span class="sel-count" id="selCount"></span>
          <button class="btn btn-ghost btn-sm" data-need-sel disabled>${icon("ban")}이용 정지</button>
          <button class="btn btn-ghost btn-sm" data-need-sel disabled>${icon("mail")}메시지</button>
          <button class="btn btn-ghost btn-sm" title="보일 열과 순서 정하기">${icon("settings")}열 설정</button>
        </div>
      </div>
      <div class="table-wrap"><table class="table grid">
        <thead><tr>
          <th class="c-chk"><input type="checkbox" class="check" id="chkAll" aria-label="전체 선택" /></th><th class="c-no">No</th>
          <th class="sort">회원명</th><th class="sort">이메일</th><th class="sort">상태</th><th class="sort">등급</th><th class="sort">가입 경로</th>
          <th class="sort is-desc">가입일</th><th class="sort">최근 접속</th><th>최근 IP</th>
        </tr></thead>
        <tbody id="memberRows"></tbody>
      </table></div>
      <ul class="member-cards" id="memberCards"></ul>
      <div class="pager"><span>1–12 / 12,480건</span>
        <div class="pager-btns"><button class="icon-btn sm" disabled>${icon("left")}</button><button class="page-num is-on">1</button><button class="page-num">2</button><button class="page-num">3</button><span>…</span><button class="page-num">1,040</button><button class="icon-btn sm">${icon("right")}</button></div>
        <select class="input input-sm page-size not-mobile" aria-label="한 쪽에 보일 행 수"><option>20건씩</option><option selected>50건씩</option><option>100건씩</option></select>
      </div>
    </div>`,
  mount() {
    const chips = () =>
      ($("#chips").innerHTML = [
        ["all", "전체", "12,480"],
        ["active", "활성", "9,734"],
        ["dormant", "휴면", "1,872"],
        ["banned", "정지", "262"],
        ["leaving", "탈퇴 예정", "38"],
      ]
        .map(([k, l, n]) => `<button class="chip${mFilter === k ? " is-on" : ""}" data-filter="${k}">${l}<em>${n}</em></button>`)
        .join(""));
    chips();
    renderMembers();
    const search = () => {
      mQuery = $("#memberSearch").value.trim().toLowerCase();
      mFilter = $("#condStatus").value;
      chips();
      renderMembers();
      stampTime();
    };
    $("#cond").onsubmit = (e) => {
      e.preventDefault();
      search();
      toast(`조회했어요 · ${memberList().length}건`);
    };
    view.onclick = (e) => {
      const f = e.target.closest("[data-filter]");
      if (f) {
        mFilter = f.dataset.filter;
        $("#condStatus").value = mFilter;
        chips();
        renderMembers();
        return;
      }
      if (e.target.closest("[data-cond-reset]")) {
        $("#cond").reset();
        $("#memberSearch").value = "";
        $("#condStatus").value = "all";
        search();
        return;
      }
      if (e.target.id === "chkAll") {
        memberList().forEach((m) => (e.target.checked ? mSel.add(MEMBERS.indexOf(m)) : mSel.delete(MEMBERS.indexOf(m))));
        renderMembers();
        return;
      }
      const s = e.target.closest("[data-sel]");
      if (s) {
        s.checked ? mSel.add(+s.dataset.sel) : mSel.delete(+s.dataset.sel);
        s.closest("tr").classList.toggle("is-sel", s.checked);
        syncSel();
        return;
      }
      if (e.target.closest(".c-chk")) return;
      const r = e.target.closest("[data-member]");
      if (r) openMember(MEMBERS[+r.dataset.member]);
    };
    view.oninput = (e) => {
      if (e.target.id === "memberSearch") {
        mQuery = e.target.value.trim().toLowerCase();
        renderMembers();
      }
    };
    if (pendingMember) {
      openMember(pendingMember);
      pendingMember = null;
    }
  },
};

/* ================================================================
   페이지: 역할별 권한 (매트릭스)
   ================================================================ */
let roleSel = "ops";
let roleDetail = false;
const folded = new Set();
const perms = {};
const permsOrig = {};

function defaultPerm(role, leaf) {
  const top = chainOf(leaf)?.[0].id;
  const all = [1, 1, 1, 1, 1];
  const none = [0, 0, 0, 0, 0];
  const read = [1, 0, 0, 0, 0];
  switch (role) {
    case "super":
      return all;
    case "ops":
      if (top === "g-system") return leaf === "codes" ? [1, 0, 1, 0, 0] : read;
      if (top === "g-auth") return read;
      return [1, 1, 1, 0, 1];
    case "board":
      if (leaf === "dashboard") return read;
      if (top === "g-content") return leaf === "notices" ? [1, 1, 1, 0, 0] : leaf === "comments" ? [1, 1, 1, 0, 0] : [1, 1, 1, 1, 0];
      return none;
    case "cs":
      if (leaf === "dashboard") return read;
      if (["users", "dormant", "user-log", "posts", "comments"].includes(leaf)) return [1, 0, 1, 0, 0];
      return none;
    default:
      return top === "g-system" || top === "g-auth" ? none : read;
  }
}

function getPerm(role, leaf) {
  perms[role] ??= {};
  permsOrig[role] ??= {};
  if (!perms[role][leaf]) {
    perms[role][leaf] = [...defaultPerm(role, leaf)];
    permsOrig[role][leaf] = [...perms[role][leaf]];
  }
  return perms[role][leaf];
}

const isChanged = (role, leaf) => perms[role]?.[leaf] && perms[role][leaf].join() !== permsOrig[role][leaf].join();
function changedCount() {
  let n = 0;
  for (const r in perms) for (const l in perms[r]) if (isChanged(r, l)) n++;
  return n;
}

function applyPerm(nodeId, col, val) {
  const cols = col === "all" ? [0, 1, 2, 3, 4] : [+col];
  leafIds(nodeOf(nodeId)).forEach((l) => {
    const p = getPerm(roleSel, l);
    cols.forEach((i) => (p[i] = val ? 1 : 0));
    if (!val && cols.includes(0)) p.fill(0); // 조회를 끄면 나머지도 끈다
    if (val && cols.some((i) => i > 0)) p[0] = 1; // 등록·수정 등을 켜면 조회도 켠다
  });
}

function matrixRows() {
  const role = ROLES.find((r) => r.id === roleSel);
  let rows = "";
  const rec = (nodes, depth) =>
    nodes.forEach((n) => {
      const kids = hasKids(n);
      const leaves = leafIds(n);
      const agg = (col) => {
        let on = 0;
        let tot = 0;
        leaves.forEach((l) => {
          const p = getPerm(role.id, l);
          (col === "all" ? [0, 1, 2, 3, 4] : [col]).forEach((i) => {
            tot++;
            if (p[i]) on++;
          });
        });
        return on === 0 ? "" : on === tot ? "on" : "mix";
      };
      const cell = (col) => {
        const s = agg(col);
        return `<td${col === "all" ? ' class="col-all"' : ""}><input type="checkbox" class="check" data-node="${n.id}" data-col="${col}"${s === "on" ? " checked" : ""}${s === "mix" ? " data-indet" : ""}${role.locked ? " disabled" : ""} aria-label="${esc(n.label)} ${col === "all" ? "전체" : COLS[col]}" /></td>`;
      };
      const ic = depth === 2 || (depth === 1 && !kids) ? icon(iconOf(n)) : "";
      rows += `<tr class="lv${depth}${kids ? "" : " leaf"}${folded.has(n.id) ? " is-folded" : ""}${!kids && isChanged(role.id, n.id) ? " is-changed" : ""}">
        <td><span class="mx-name">${kids ? `<button class="caret" data-fold="${n.id}" aria-label="접기/펼치기">${icon("down")}</button>` : ""}${ic}${esc(n.label)}${n.hidden ? ' <span class="tag c-gray">숨김</span>' : ""}</span></td>
        ${cell("all")}${[0, 1, 2, 3, 4].map(cell).join("")}
      </tr>`;
      if (kids && !folded.has(n.id)) rec(n.children, depth + 1);
    });
  rec(MENU, 1);
  return rows;
}

function refreshMatrix() {
  $("#mxBody").innerHTML = matrixRows();
  $$("#mxBody [data-indet]").forEach((i) => (i.indeterminate = true));
  const n = changedCount();
  $("#saveCount").textContent = n;
  $("#savebar").classList.toggle("is-on", n > 0);
}

function roleMasterHtml() {
  return ROLES.map(
    (r) => `<button class="m-item${r.id === roleSel ? " is-on" : ""}" data-role="${r.id}">
      <span class="role-dot ${r.tone}">${icon(r.ic)}</span>
      <span class="m-item-text"><strong>${r.name}</strong><span>관리자 ${r.members.length}명 · ${r.desc}</span></span>
      <svg class="chev"><use href="#i-right" /></svg>
    </button>`,
  ).join("");
}

function roleDetailHtml() {
  const r = ROLES.find((x) => x.id === roleSel);
  return `<button class="back-btn" data-rback>${icon("left")}역할 목록</button>
    <div class="detail-head">
      <div>
        <h2>${r.name}${r.locked ? '<span class="tag c-primary">시스템 역할</span>' : ""}</h2>
        <p>${r.desc}</p>
        <div class="detail-meta"><span class="stack">${r.members
          .slice(0, 4)
          .map(([n, h]) => `<span class="avatar avatar-xs" style="--h:${h}">${n[0]}</span>`)
          .join("")}</span>관리자 ${r.members.length}명이 이 역할을 쓰고 있어요</div>
      </div>
      <div class="page-actions" style="display:flex"><button class="btn btn-ghost btn-sm">${icon("layers")}복제</button><button class="btn btn-ghost btn-sm">${icon("pencil")}이름 수정</button></div>
    </div>
    ${r.locked ? `<div class="notice c-primary">${icon("lock")}<span>최고 관리자는 모든 권한을 가지며 바꿀 수 없어요.</span></div>` : ""}
    <div class="notice c-amber mobile-only">${icon("monitor")}<span>권한 편집은 PC에서 하는 걸 권장해요. 표를 옆으로 밀어서 볼 수 있어요.</span></div>
    <div class="matrix-wrap">
      <table class="matrix">
        <thead><tr><th>메뉴</th><th class="col-all">전체</th>${COLS.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
        <tbody id="mxBody"></tbody>
      </table>
    </div>
    <div class="savebar" id="savebar">
      <span>저장하지 않은 변경 <b id="saveCount">0</b>건</span>
      <button class="btn btn-sm btn-ghost" data-revert>${icon("undo")}되돌리기</button>
      <button class="btn btn-sm btn-primary" data-save>${icon("check")}저장</button>
    </div>`;
}

const roles = {
  html: () =>
    pageHead("역할마다 메뉴별로 할 수 있는 일을 정해요. 상위 메뉴를 체크하면 하위 메뉴에 한꺼번에 적용돼요.", `<button class="btn btn-primary">${icon("plus")}역할 추가</button>`) +
    `<div class="split${roleDetail ? " show-detail" : ""}" id="roleSplit">
      <div class="card master">
        <div class="master-head"><h2>역할 <span class="count-pill">${ROLES.length}</span></h2></div>
        <div class="master-list" id="roleList">${roleMasterHtml()}</div>
      </div>
      <div class="card detail" id="roleDetail">${roleDetailHtml()}</div>
    </div>`,
  mount() {
    refreshMatrix();
    guard = {
      dirty: () => changedCount() > 0,
      discard: () => {
        for (const r in perms) for (const l in perms[r]) perms[r][l] = [...permsOrig[r][l]];
      },
    };
    const reDetail = () => {
      $("#roleList").innerHTML = roleMasterHtml();
      $("#roleDetail").innerHTML = roleDetailHtml();
      $("#roleSplit").classList.toggle("show-detail", roleDetail);
      refreshMatrix();
    };
    view.onclick = (e) => {
      const r = e.target.closest("[data-role]");
      if (r) {
        roleSel = r.dataset.role;
        roleDetail = true;
        reDetail();
        if (innerWidth < 768) scrollTo(0, 0);
        return;
      }
      if (e.target.closest("[data-rback]")) {
        roleDetail = false;
        $("#roleSplit").classList.remove("show-detail");
        return;
      }
      const f = e.target.closest("[data-fold]");
      if (f) {
        const id = f.dataset.fold;
        folded.has(id) ? folded.delete(id) : folded.add(id);
        refreshMatrix();
        return;
      }
      if (e.target.closest("[data-save]")) {
        const n = changedCount();
        for (const ro in perms) for (const l in perms[ro]) permsOrig[ro][l] = [...perms[ro][l]];
        refreshMatrix();
        toast(`권한 ${n}건을 저장했어요`);
        return;
      }
      if (e.target.closest("[data-revert]")) {
        guard.discard();
        refreshMatrix();
        toast("변경을 되돌렸어요");
      }
    };
    view.onchange = (e) => {
      const c = e.target.closest("[data-node]");
      if (!c) return;
      applyPerm(c.dataset.node, c.dataset.col, c.checked);
      refreshMatrix();
    };
  },
};

/* ================================================================
   페이지: 메뉴 관리 (트리 + 편집 폼)
   ================================================================ */
let menuSel = "m-member";
let menuDetail = false;
const mClosed = new Set();
let dragId = null;

function mtreeHtml(nodes = MENU, depth = 1) {
  return nodes
    .map((n) => {
      const kids = hasKids(n);
      const closed = mClosed.has(n.id);
      const ic = depth === 3 ? "" : `<svg class="micon"><use href="#i-${depth === 1 && kids ? "folder" : iconOf(n)}" /></svg>`;
      return `<li>
        <div class="mnode lv${depth}${n.id === menuSel ? " is-on" : ""}${n.hidden ? " is-hidden" : ""}" draggable="true" data-mid="${n.id}">
          <svg class="grip"><use href="#i-grip" /></svg>
          <button class="caret${kids ? "" : " none"}${closed ? " is-closed" : ""}" data-mcaret="${n.id}" tabindex="-1" aria-label="접기/펼치기">${icon("down")}</button>
          ${ic}<span class="mname">${esc(n.label)}</span>
          ${n.hidden ? `<svg class="micon" style="color:var(--text-3)"><use href="#i-eye-off" /></svg>` : ""}
          <span class="lv-badge">${depth}</span>
        </div>
        ${kids && !closed && n.children.length ? `<ul>${mtreeHtml(n.children, depth + 1)}</ul>` : ""}
      </li>`;
    })
    .join("");
}

function menuFormHtml() {
  let c = chainOf(menuSel);
  if (!c) {
    menuSel = MENU[0].id;
    c = chainOf(menuSel);
  }
  const n = c.at(-1);
  const depth = c.length;
  const kids = hasKids(n);
  const myH = heightOf(n);
  const mine = new Set();
  walk((x) => mine.add(x.id), [n]);
  const parent = parentOf(n.id);

  let opts = `<option value=""${parent ? "" : " selected"}>(최상위 — 1단계)</option>`;
  walk((x, d) => {
    if (d > 2 || !hasKids(x) || mine.has(x.id)) return;
    const ok = d + 1 + myH <= MAX_DEPTH;
    opts += `<option value="${x.id}"${parent?.id === x.id ? " selected" : ""}${ok ? "" : " disabled"}>${d === 2 ? "　└ " : ""}${esc(x.label)}${ok ? "" : " (3단계 초과)"}</option>`;
  });

  const showIcon = depth === 2 || (depth === 1 && !kids);
  const canAdd = depth < MAX_DEPTH && n.id !== "dashboard";
  return `<button class="back-btn" data-mback>${icon("left")}메뉴 구조</button>
    <div class="detail-head">
      <div><h2><span id="fTitle">${esc(n.label)}</span>${n.hidden ? '<span class="tag c-gray">숨김</span>' : ""}</h2><p>메뉴 코드 <span class="mono">${n.id}</span></p></div>
    </div>
    <div class="notice c-amber mobile-only">${icon("monitor")}<span>메뉴 편집은 PC에서 하는 걸 권장해요.</span></div>
    <div class="form-body">
      <div class="field full"><span>위치</span>
        <div class="path-line">${c.map((x, i) => (i === c.length - 1 ? `<b id="fPathName">${esc(x.label)}</b>` : esc(x.label))).join(icon("right"))}
          <span class="depth-meter">${[1, 2, 3].map((i) => `<i class="${i <= depth ? "on" : ""}"></i>`).join("")}</span><small>${depth}단계 / 최대 ${MAX_DEPTH}단계</small>
        </div>
      </div>
      <label class="field"><span>메뉴 이름</span><input class="input" id="fName" value="${esc(n.label)}" maxlength="20" /></label>
      <label class="field"><span>상위 메뉴</span><select class="input" id="fParent">${opts}</select><small>3단계를 넘게 되는 위치는 고를 수 없어요</small></label>
      <label class="field"><span>화면 경로</span><input class="input mono" value="${kids ? "" : esc(n.path ?? "/" + n.id)}" ${kids ? 'readonly placeholder="하위 메뉴가 있어서 경로가 없어요"' : ""} /></label>
      <label class="field"><span>정렬 순서</span><input class="input" value="${siblingsOf(n.id).indexOf(n) + 1}번째" readonly /><small>왼쪽 목록에서 끌어서 바꿀 수 있어요</small></label>
      <div class="field full"><span>아이콘</span>${
        showIcon
          ? `<div class="icon-grid">${ICONS.map((i) => `<button type="button" class="${iconOf(n) === i ? "is-on" : ""}" data-icon="${i}" aria-label="${i}">${icon(i)}</button>`).join("")}</div>`
          : `<small>아이콘은 ${depth === 1 ? "그룹 제목" : "3단계 메뉴"}에는 표시되지 않아요</small>`
      }</div>
      <div class="toggle-row full"><div><b>사이드바에 표시</b><small>끄면 메뉴는 숨겨지지만 권한 설정은 그대로 남아요</small></div><span class="switch"><input type="checkbox" id="fVisible"${n.hidden ? "" : " checked"} /><i></i></span></div>
    </div>
    <div class="form-foot">
      <button class="btn btn-soft" data-madd${canAdd ? "" : " disabled"}>${icon("plus")}하위 메뉴 추가</button>
      ${depth >= MAX_DEPTH ? `<span class="hint">${icon("alert")}3단계 메뉴에는 하위 메뉴를 만들 수 없어요</span>` : ""}
      <span class="spacer"></span>
      <button class="btn btn-danger" data-mdel>${icon("trash")}삭제</button>
      <button class="btn btn-primary" data-msave>${icon("check")}저장</button>
    </div>`;
}

function rerenderMenus() {
  $("#mtree").innerHTML = mtreeHtml();
  $("#mform").innerHTML = menuFormHtml();
  $("#menuSplit").classList.toggle("show-detail", menuDetail);
  renderNav();
}

const menus = {
  html: () =>
    pageHead(
      "사이드바에 보이는 메뉴를 관리해요. 최대 <b>3단계</b>까지 만들 수 있어요.",
      `<button class="btn btn-ghost" data-madd-root>${icon("plus")}1단계 그룹 추가</button>`,
    ) +
    `<div class="split wide-master${menuDetail ? " show-detail" : ""}" id="menuSplit">
      <div class="card master">
        <div class="master-head"><h2>메뉴 구조</h2><span class="depth-legend">${icon("grip")}끌어서 순서 변경</span></div>
        <ul class="mtree master-list" id="mtree"></ul>
      </div>
      <div class="card detail" id="mform"></div>
    </div>`,
  mount() {
    rerenderMenus();
    view.onclick = async (e) => {
      const t = e.target;
      const car = t.closest("[data-mcaret]");
      if (car) {
        const id = car.dataset.mcaret;
        mClosed.has(id) ? mClosed.delete(id) : mClosed.add(id);
        $("#mtree").innerHTML = mtreeHtml();
        return;
      }
      const node = t.closest("[data-mid]");
      if (node) {
        menuSel = node.dataset.mid;
        menuDetail = true;
        rerenderMenus();
        if (innerWidth < 768) scrollTo(0, 0);
        return;
      }
      if (t.closest("[data-mback]")) {
        menuDetail = false;
        $("#menuSplit").classList.remove("show-detail");
        return;
      }
      const ic = t.closest("[data-icon]");
      if (ic) {
        nodeOf(menuSel).icon = ic.dataset.icon;
        rerenderMenus();
        return;
      }
      if (t.closest("[data-madd-root]")) {
        const nn = { id: `new-${++seq}`, label: "새 그룹", children: [] };
        MENU.push(nn);
        menuSel = nn.id;
        menuDetail = true;
        rerenderMenus();
        $("#fName").select();
        toast("1단계 그룹을 추가했어요. 이름을 정해 주세요");
        return;
      }
      if (t.closest("[data-madd]")) {
        const n = nodeOf(menuSel);
        const depth = chainOf(menuSel).length;
        if (!hasKids(n)) {
          n.children = [];
          delete n.path;
        }
        const nn = { id: `new-${++seq}`, label: "새 메뉴", path: `/new-${seq}` };
        if (depth === 1) nn.icon = "folder";
        n.children.push(nn);
        mClosed.delete(n.id);
        menuSel = nn.id;
        rerenderMenus();
        $("#fName").select();
        toast("하위 메뉴를 추가했어요. 이름을 정해 주세요");
        return;
      }
      if (t.closest("[data-msave]")) {
        toast("메뉴를 저장했어요");
        return;
      }
      if (t.closest("[data-mdel]")) {
        const n = nodeOf(menuSel);
        if (n.id === "dashboard" || leafIds(n).includes(current)) {
          toast("지금 보고 있는 화면이 들어 있어서 삭제할 수 없어요");
          return;
        }
        let cnt = -1;
        walk(() => cnt++, [n]);
        const ok = await confirmDialog({
          tone: "c-rose",
          ic: "trash",
          title: `‘${esc(n.label)}’ 메뉴를 삭제할까요?`,
          body: cnt > 0 ? `하위 메뉴 ${cnt}개도 함께 삭제돼요. 이 메뉴들의 권한 설정도 사라져요.` : "이 메뉴의 권한 설정도 함께 사라져요.",
          ok: "삭제",
          danger: true,
        });
        if (!ok) return;
        const parent = parentOf(n.id);
        const sib = siblingsOf(n.id);
        sib.splice(sib.indexOf(n), 1);
        const gone = new Set(leafIds(n));
        favs = favs.filter((id) => !gone.has(id));
        tabs = tabs.filter((id) => !gone.has(id));
        menuSel = parent?.id ?? MENU[0].id;
        rerenderMenus();
        renderMdi();
        toast("메뉴를 삭제했어요");
      }
    };
    view.oninput = (e) => {
      if (e.target.id !== "fName") return;
      nodeOf(menuSel).label = e.target.value || "이름 없음";
      $("#fTitle").textContent = $("#fPathName").textContent = nodeOf(menuSel).label;
      $("#mtree").innerHTML = mtreeHtml();
      renderNav();
      renderMdi();
    };
    view.onchange = (e) => {
      const n = nodeOf(menuSel);
      if (e.target.id === "fVisible") {
        n.hidden = !e.target.checked;
        rerenderMenus();
        toast(n.hidden ? `‘${n.label}’을 사이드바에서 숨겼어요` : `‘${n.label}’을 사이드바에 표시해요`);
      }
      if (e.target.id === "fParent") {
        const sib = siblingsOf(n.id);
        sib.splice(sib.indexOf(n), 1);
        const p = e.target.value ? nodeOf(e.target.value) : null;
        (p ? p.children : MENU).push(n);
        if (p) mClosed.delete(p.id);
        if (chainOf(n.id).length === 2 && !n.icon) n.icon = "folder";
        rerenderMenus();
        toast("메뉴 위치를 옮겼어요");
      }
    };

    // 끌어서 순서 바꾸기 — 같은 상위 메뉴 안에서만 허용 (깊이 규칙 보호)
    const clearDrop = () => $$(".drop-before,.drop-after,.drop-deny").forEach((x) => x.classList.remove("drop-before", "drop-after", "drop-deny"));
    view.ondragstart = (e) => {
      const m = e.target.closest?.("[data-mid]");
      if (!m) return;
      dragId = m.dataset.mid;
      m.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", dragId);
    };
    view.ondragover = (e) => {
      const m = e.target.closest?.("[data-mid]");
      if (!m || !dragId) return;
      clearDrop();
      const id = m.dataset.mid;
      if (id === dragId) return;
      if (parentOf(id) !== parentOf(dragId)) {
        m.classList.add("drop-deny");
        return;
      }
      e.preventDefault();
      const r = m.getBoundingClientRect();
      m.classList.add(e.clientY < r.top + r.height / 2 ? "drop-before" : "drop-after");
    };
    view.ondrop = (e) => {
      const m = e.target.closest?.("[data-mid]");
      if (!m || !dragId) return;
      e.preventDefault();
      const after = m.classList.contains("drop-after");
      const sib = siblingsOf(dragId);
      const dn = nodeOf(dragId);
      sib.splice(sib.indexOf(dn), 1);
      sib.splice(sib.indexOf(nodeOf(m.dataset.mid)) + (after ? 1 : 0), 0, dn);
      dragId = null;
      rerenderMenus();
      toast("순서를 바꿨어요. 사이드바에도 바로 반영돼요");
    };
    view.ondragend = () => {
      dragId = null;
      clearDrop();
      $$(".dragging").forEach((x) => x.classList.remove("dragging"));
    };
  },
};

/* ================================================================
   페이지: 공통코드 (그룹 ↔ 코드)
   ================================================================ */
let codeSel = "USER_GRADE";
let codeDetail = false;
let codeQuery = "";
let codeAdding = false;

function codeMasterHtml() {
  const q = codeQuery.toLowerCase();
  const list = CODE_GROUPS.filter((g) => !q || (g.id + g.name).toLowerCase().includes(q));
  if (!list.length) return `<p style="padding:24px 10px;color:var(--text-3);font-size:13px;text-align:center">“${esc(codeQuery)}”에 맞는 그룹이 없어요</p>`;
  return list
    .map(
      (g) => `<button class="m-item${g.id === codeSel ? " is-on" : ""}" data-cg="${g.id}">
      <span class="m-item-text"><strong>${g.name}</strong><span class="mono">${g.id} · ${g.codes.length}개</span></span>
      <svg class="chev"><use href="#i-right" /></svg>
    </button>`,
    )
    .join("");
}

function codeDetailHtml() {
  const g = CODE_GROUPS.find((x) => x.id === codeSel);
  const used = g.codes.filter((c) => c.use).length;
  return `<button class="back-btn" data-cback>${icon("left")}코드 그룹</button>
    <div class="detail-head">
      <div>
        <h2>${g.name} <span class="mono tag c-gray">${g.id}</span></h2>
        <p>${g.desc}</p>
        <div class="detail-meta">${icon("clock")}마지막 수정 ${g.updated}</div>
      </div>
      <div class="page-actions" style="display:flex"><button class="btn btn-ghost btn-sm">${icon("pencil")}그룹 수정</button></div>
    </div>
    <div class="table-wrap">
      <table class="codes-table">
        <thead><tr><th class="c-grip"></th><th class="c-ord">순서</th><th>코드</th><th>코드명</th><th class="c-desc">설명</th><th>사용</th><th class="c-actions"></th></tr></thead>
        <tbody>
          ${g.codes
            .map(
              (c, i) => `<tr class="${c.use ? "" : "is-off"}">
              <td class="c-grip">${icon("grip")}</td>
              <td class="c-ord">${i + 1}</td>
              <td><span class="code-chip">${esc(c.code)}</span></td>
              <td class="c-name">${esc(c.name)}</td>
              <td class="c-desc">${esc(c.desc) || '<span style="color:var(--text-3)">—</span>'}</td>
              <td><span class="switch"><input type="checkbox" data-cuse="${i}"${c.use ? " checked" : ""} aria-label="${esc(c.name)} 사용" /><i></i></span></td>
              <td class="c-actions"><button class="icon-btn sm" aria-label="수정">${icon("pencil")}</button><button class="icon-btn sm" aria-label="더보기">${icon("more")}</button></td>
            </tr>`,
            )
            .join("")}
          ${
            codeAdding
              ? `<tr class="is-new">
              <td class="c-grip"></td><td class="c-ord">${g.codes.length + 1}</td>
              <td><input class="input input-sm mono" id="ncCode" placeholder="CODE" style="width:120px;text-transform:uppercase" /></td>
              <td><input class="input input-sm" id="ncName" placeholder="코드명" /></td>
              <td class="c-desc"><input class="input input-sm" id="ncDesc" placeholder="설명 (선택)" /></td>
              <td></td>
              <td class="c-actions"><button class="icon-btn sm" data-csave aria-label="저장" style="color:var(--primary)">${icon("check")}</button><button class="icon-btn sm" data-ccancel aria-label="취소">${icon("x")}</button></td>
            </tr>`
              : ""
          }
        </tbody>
      </table>
    </div>
    <div class="table-foot">
      <span id="codeCount">코드 ${g.codes.length}개 · 사용 ${used}개</span>
      <button class="btn btn-soft btn-sm" data-cadd${codeAdding ? " disabled" : ""}>${icon("plus")}코드 추가</button>
    </div>`;
}

const codes = {
  html: () =>
    pageHead("여러 화면에서 함께 쓰는 선택값(상태, 등급, 분류 등)을 관리해요.", `<button class="btn btn-ghost">${icon("plus")}그룹 추가</button>`) +
    `<div class="split${codeDetail ? " show-detail" : ""}" id="codeSplit">
      <div class="card master">
        <div class="master-head"><h2>코드 그룹 <span class="count-pill">${CODE_GROUPS.length}</span></h2></div>
        <label class="search-box">${icon("search")}<input id="groupSearch" placeholder="그룹 이름, 코드로 검색" value="${esc(codeQuery)}" /></label>
        <div class="master-list" id="codeList">${codeMasterHtml()}</div>
      </div>
      <div class="card detail" id="codeDetail">${codeDetailHtml()}</div>
    </div>`,
  mount() {
    const reDetail = () => {
      $("#codeList").innerHTML = codeMasterHtml();
      $("#codeDetail").innerHTML = codeDetailHtml();
      $("#codeSplit").classList.toggle("show-detail", codeDetail);
    };
    const saveNew = () => {
      const g = CODE_GROUPS.find((x) => x.id === codeSel);
      const code = $("#ncCode").value.trim().toUpperCase();
      const name = $("#ncName").value.trim();
      if (!code || !name) {
        toast("코드와 코드명을 입력해 주세요");
        (code ? $("#ncName") : $("#ncCode")).focus();
        return;
      }
      if (g.codes.some((c) => c.code === code)) {
        toast(`${code}는 이미 있는 코드예요`);
        $("#ncCode").select();
        return;
      }
      g.codes.push({ code, name, desc: $("#ncDesc").value.trim(), use: true });
      g.updated = "방금 · 강성문";
      codeAdding = false;
      reDetail();
      toast(`코드 ${code}를 추가했어요`);
    };
    view.onclick = (e) => {
      const t = e.target;
      const g = t.closest("[data-cg]");
      if (g) {
        codeSel = g.dataset.cg;
        codeDetail = true;
        codeAdding = false;
        reDetail();
        if (innerWidth < 768) scrollTo(0, 0);
        return;
      }
      if (t.closest("[data-cback]")) {
        codeDetail = false;
        $("#codeSplit").classList.remove("show-detail");
        return;
      }
      if (t.closest("[data-cadd]")) {
        codeAdding = true;
        reDetail();
        $("#ncCode").focus();
        return;
      }
      if (t.closest("[data-ccancel]")) {
        codeAdding = false;
        reDetail();
        return;
      }
      if (t.closest("[data-csave]")) saveNew();
    };
    view.onkeydown = (e) => {
      if (e.key === "Enter" && e.target.closest(".is-new")) saveNew();
      if (e.key === "Escape" && e.target.closest(".is-new")) {
        codeAdding = false;
        reDetail();
      }
    };
    view.onchange = (e) => {
      const u = e.target.closest("[data-cuse]");
      if (!u) return;
      const g = CODE_GROUPS.find((x) => x.id === codeSel);
      const c = g.codes[+u.dataset.cuse];
      c.use = u.checked;
      u.closest("tr").classList.toggle("is-off", !c.use);
      $("#codeCount").textContent = `코드 ${g.codes.length}개 · 사용 ${g.codes.filter((x) => x.use).length}개`;
      toast(`${c.name}(${c.code})을 ${c.use ? "사용" : "미사용"}으로 바꿨어요`);
    };
    view.oninput = (e) => {
      if (e.target.id === "groupSearch") {
        codeQuery = e.target.value.trim();
        $("#codeList").innerHTML = codeMasterHtml();
      }
    };
  },
};

/* ================================================================
   페이지: 시안에 없는 화면
   ================================================================ */
const placeholder = {
  html: () => {
    const c = chainOf(current);
    const n = c.at(-1);
    return (
      pageHead() +
      `<div class="card empty">
        <div class="empty-ico">${icon(c.find((x) => x.icon)?.icon ?? "folder")}</div>
        <h2>‘${esc(n.label)}’ 화면은 이번 시안에 없어요</h2>
        <p>메뉴 구조와 이동 흐름을 보여 주려고 자리만 만들어 뒀어요.<br />화면 경로: <span class="mono">${esc(n.path ?? "/" + n.id)}</span></p>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;justify-content:center">
          <a class="btn btn-ghost" href="#dashboard">${icon("home")}대시보드</a>
          <a class="btn btn-soft" href="#roles">${icon("key")}역할별 권한 보기</a>
        </div>
      </div>`
    );
  },
};

const PAGES = { dashboard, users, roles, menus, codes };

/* ================================================================
   상태 표시줄: 마지막 조회 시각, 자동 로그아웃까지 남은 시간
   ================================================================ */
const pad2 = (n) => String(n).padStart(2, "0");
function stampTime() {
  const d = new Date();
  $("#sbTime").textContent = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
const SESSION = 30 * 60;
let sessionLeft = SESSION;
setInterval(() => {
  sessionLeft = Math.max(0, sessionLeft - 1);
  const el = $("#session");
  el.textContent = `${pad2(Math.floor(sessionLeft / 60))}:${pad2(sessionLeft % 60)}`;
  el.parentElement.classList.toggle("is-low", sessionLeft < 5 * 60);
}, 1000);
["click", "keydown"].forEach((t) => document.addEventListener(t, () => (sessionLeft = SESSION), { passive: true }));

/* ================================================================
   라우팅
   ================================================================ */
function render(id) {
  let c = chainOf(id);
  if (!c || hasKids(c.at(-1))) {
    id = "dashboard";
    c = chainOf(id);
  }
  current = id;
  guard = null;
  view.onclick = view.oninput = view.onchange = view.onkeydown = null;
  view.ondragstart = view.ondragover = view.ondrop = view.ondragend = null;
  if (c.length === 3) closed2.delete(c[1].id);
  // 즐겨찾기 트리에서 연 화면이면 그대로 두고, 아니면 그 화면이 속한 업무의 트리로 바꾼다
  if (!(navGroup === "fav" && favs.includes(id))) navGroup = groupOf(id) ?? navGroup;
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, 6);
  if (tabsOn && !tabs.includes(id)) {
    tabs.push(id);
    if (tabs.length > MAX_TABS) tabs.splice(1, 1);
  }

  const page = PAGES[id] ?? placeholder;
  view.innerHTML = `<section class="page">${page.html()}</section>`;
  renderNav();
  renderCrumbs();
  renderMdi();
  $("#sbPath").textContent = c.at(-1).path ?? "/" + id;
  stampTime();
  $$(".tabbar [data-tab]").forEach((a) => a.classList.toggle("is-on", a.dataset.tab === id));
  app.classList.remove("drawer-open", "sheet-open");
  $("#drill").classList.remove("at-2");
  closeFlyout();
  scrollTo(0, 0);
  page.mount?.();
}

const hashId = () => decodeURIComponent(location.hash.slice(1)) || "dashboard";
let suppressHash = false;
window.addEventListener("hashchange", async () => {
  if (suppressHash) {
    suppressHash = false;
    return;
  }
  const next = hashId();
  if (next === current) return;
  if (guard?.dirty()) {
    const ok = await confirmDialog({
      title: "저장하지 않은 변경이 있어요",
      body: `권한 변경 ${changedCount()}건을 저장하지 않았어요. 이 화면을 떠나면 변경 내용이 사라져요.`,
      ok: "저장하지 않고 이동",
      cancel: "계속 편집",
    });
    if (!ok) {
      suppressHash = true;
      location.hash = current;
      return;
    }
    guard.discard();
  }
  render(next);
});

/* ================================================================
   빠른 이동 (Ctrl K)
   ================================================================ */
let pItems = [];
let pIdx = 0;

function hl(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
}

function renderPalette(raw) {
  const q = raw.trim().toLowerCase();
  const menuItem = (c) => ({
    ic: [...c].reverse().find((n) => n.icon)?.icon ?? "folder",
    title: c.at(-1).label,
    sub: c.length > 1 ? c.slice(0, -1).map((n) => n.label).join(" › ") : "홈",
    go: () => (location.hash = c.at(-1).id),
  });
  const leafChain = (id) => {
    const c = chainOf(id);
    return c && !hasKids(c.at(-1)) && visibleChain(c) ? c : null;
  };
  const groups = [];
  if (!q) {
    groups.push(["최근 본 화면", recent.map(leafChain).filter(Boolean).slice(0, 5).map(menuItem)]);
    groups.push(["즐겨찾기", favs.map(leafChain).filter(Boolean).map(menuItem)]);
  } else {
    groups.push(["메뉴", allLeaves().filter((c) => c.map((n) => n.label).join(" ").toLowerCase().includes(q)).map(menuItem)]);
    groups.push([
      "회원",
      MEMBERS.filter((m) => (m.name + m.email).toLowerCase().includes(q))
        .slice(0, 4)
        .map((m) => ({
          avatar: m,
          title: m.name,
          sub: m.email,
          go: () => {
            if (current === "users") openMember(m);
            else {
              pendingMember = m;
              location.hash = "users";
            }
          },
        })),
    ]);
    groups.push([
      "공통코드",
      CODE_GROUPS.filter((g) => (g.id + g.name).toLowerCase().includes(q)).map((g) => ({
        ic: "hash",
        title: g.name,
        sub: g.id,
        go: () => {
          codeSel = g.id;
          codeDetail = true;
          codeAdding = false;
          if (current === "codes") render("codes");
          else location.hash = "codes";
        },
      })),
    ]);
  }

  pItems = [];
  let h = "";
  for (const [label, items] of groups) {
    if (!items.length) continue;
    h += `<div class="palette-group">${label}</div>`;
    for (const it of items) {
      const i = pItems.push(it) - 1;
      h += `<div class="p-item" data-p="${i}">
        <span class="p-ico">${it.avatar ? `<span class="avatar avatar-xs" style="--h:${it.avatar.h}">${esc(it.avatar.name[0])}</span>` : icon(it.ic)}</span>
        <div class="p-text"><b>${hl(it.title, q)}</b><span>${hl(it.sub, q)}</span></div>
        <span class="p-enter">Enter ↵</span>
      </div>`;
    }
  }
  $("#paletteList").innerHTML = h || `<div class="empty" style="padding:40px 20px"><p>“${esc(raw)}”에 맞는 결과가 없어요</p></div>`;
  pIdx = 0;
  markP();
}

function markP() {
  $$(".p-item").forEach((el, i) => el.classList.toggle("is-on", i === pIdx));
  $(".p-item.is-on")?.scrollIntoView({ block: "nearest" });
}

function openPalette() {
  app.classList.add("palette-open");
  app.classList.remove("drawer-open");
  const i = $("#paletteInput");
  i.value = "";
  renderPalette("");
  setTimeout(() => i.focus(), 20);
}
const closePalette = () => app.classList.remove("palette-open");
function pickP(i) {
  const it = pItems[i];
  if (!it) return;
  closePalette();
  it.go();
}

$("#paletteInput").addEventListener("input", (e) => renderPalette(e.target.value));
$("#paletteInput").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") {
    e.preventDefault();
    pIdx = Math.min(pItems.length - 1, pIdx + 1);
    markP();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    pIdx = Math.max(0, pIdx - 1);
    markP();
  } else if (e.key === "Enter") {
    e.preventDefault();
    pickP(pIdx);
  }
});
$("#paletteScrim").addEventListener("click", (e) => {
  const it = e.target.closest("[data-p]");
  if (it) pickP(+it.dataset.p);
  else if (e.target.id === "paletteScrim") closePalette();
});
$("#paletteList").addEventListener("mousemove", (e) => {
  const it = e.target.closest("[data-p]");
  if (it && +it.dataset.p !== pIdx) {
    pIdx = +it.dataset.p;
    markP();
  }
});

/* ================================================================
   전역 이벤트
   ================================================================ */
document.addEventListener("click", (e) => {
  const t = e.target;

  const sec = t.closest("[data-sec]");
  if (sec) {
    const id = sec.dataset.sec;
    collapsedSec.has(id) ? collapsedSec.delete(id) : collapsedSec.add(id);
    sec.parentElement.classList.toggle("is-collapsed");
    store.set("collapsedSec", [...collapsedSec]);
    return;
  }

  const md = t.closest("[data-module]");
  if (md) {
    navGroup = md.dataset.module;
    store.set("navGroup", navGroup);
    renderTree();
    return;
  }

  const fa = t.closest("[data-fold-all]");
  if (fa) {
    const g = nodeOf(navGroup);
    g?.children?.forEach((c) => (fa.dataset.foldAll === "close" ? closed2.add(c.id) : closed2.delete(c.id)));
    store.set("closed2", [...closed2]);
    renderTree();
    return;
  }

  // 업무 트리의 2단계는 여러 개를 동시에 펼쳐 둘 수 있다 (1번 시안은 하나만)
  const op = t.closest("[data-open]");
  if (op) {
    const id = op.dataset.open;
    const willOpen = closed2.has(id);
    willOpen ? closed2.delete(id) : closed2.add(id);
    store.set("closed2", [...closed2]);
    op.parentElement.classList.toggle("is-open", willOpen);
    return;
  }

  const rb = t.closest("[data-rail]");
  if (rb) {
    openFlyout(rb);
    return;
  }

  const dr = t.closest("[data-drill]");
  if (dr) {
    drillId = dr.dataset.drill;
    renderDrill();
    requestAnimationFrame(() => $("#drill").classList.add("at-2"));
    return;
  }
  if (t.closest("[data-drill-back]")) {
    $("#drill").classList.remove("at-2");
    return;
  }

  const ct = t.closest("[data-close-tab]");
  if (ct) {
    closeTab(ct.dataset.closeTab);
    return;
  }
  const gt = t.closest("[data-goto]");
  if (gt) {
    location.hash = gt.dataset.goto;
    return;
  }

  if (!t.closest("#flyout")) closeFlyout();
  if (t.closest('a[href^="#"]')) app.classList.remove("drawer-open");

  const a = t.closest("[data-action]");
  if (!a) return;
  switch (a.dataset.action) {
    case "palette":
      openPalette();
      break;
    case "open-drawer":
      app.classList.add("drawer-open");
      break;
    case "close-drawer":
      app.classList.remove("drawer-open");
      break;
    case "close-overlays":
      app.classList.remove("drawer-open", "sheet-open");
      break;
    case "toggle-rail":
      app.classList.toggle("rail-open");
      closeFlyout();
      break;
    case "close-sheet":
      app.classList.remove("sheet-open");
      break;
    case "fav": {
      const on = favs.includes(current);
      favs = on ? favs.filter((x) => x !== current) : [...favs, current];
      store.set("favs", favs);
      a.classList.toggle("is-on", !on);
      renderTree();
      toast(on ? "즐겨찾기에서 뺐어요" : "즐겨찾기에 추가했어요. 상단 ★ 즐겨찾기에서 볼 수 있어요");
      break;
    }
    case "close-tabs":
      tabs = tabs.filter((x) => x === "dashboard" || x === current);
      renderMdi();
      toast("다른 탭을 모두 닫았어요");
      break;
  }
});

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    app.classList.contains("palette-open") ? closePalette() : openPalette();
    return;
  }
  if (e.key === "Escape") {
    if (dialogEsc) return dialogEsc();
    if (app.classList.contains("palette-open")) return closePalette();
    app.classList.remove("sheet-open", "drawer-open");
    closeFlyout();
  }
});

$("#tabsToggle").addEventListener("change", (e) => {
  tabsOn = e.target.checked;
  store.set("tabsOn", tabsOn);
  tabs = ["dashboard"];
  if (tabsOn && current !== "dashboard") tabs.push(current);
  renderMdi();
  toast(tabsOn ? "탭 바를 켰어요. 메뉴를 열 때마다 탭이 쌓여요" : "탭 바를 껐어요");
});

render(hashId());
