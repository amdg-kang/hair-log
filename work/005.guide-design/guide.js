/* ───────── 시안 005 — 가이드 공통 동작 ───────── */
/* 코드 색칠, 복사, 오른쪽 목차의 현재 위치 표시, 표 ↔ 예제 이동, 아이콘 그리기 */

(function () {
  /** HTML 특수 문자를 바꾼다. */
  function escapeHtml(text) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  /** 코드 색칠에 쓰는 정규식. 주석, 문자열, 태그, 예약어, 속성 이름, 숫자 순 */
  const TOKEN_REGEX =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)|(<\/?[A-Za-z][\w.]*)|\b(const|let|function|return|import|from|export|default|if|else|true|false|null|undefined|new|type|async|await)\b|([A-Za-z][\w-]*(?==[{"']))|\b(\d+(?:\.\d+)?)\b/g;

  /** TSX 코드를 색칠한 HTML 로 바꾼다. */
  function highlight(code) {
    let html = "";
    let last = 0;
    code.replace(TOKEN_REGEX, function (match, c, s, t, k, a, n, index) {
      html += escapeHtml(code.slice(last, index));
      let cls = "";
      if (c) cls = "tk-c";
      else if (s) cls = "tk-s";
      else if (t) cls = "tk-t";
      else if (k) cls = "tk-k";
      else if (a) cls = "tk-a";
      else if (n) cls = "tk-n";
      html += '<span class="' + cls + '">' + escapeHtml(match) + "</span>";
      last = index + match.length;
      return match;
    });
    html += escapeHtml(code.slice(last));
    return html;
  }

  /** `trash-2` 같은 Lucide 이름을 `Trash2` 로 바꾼다. */
  function toPascal(name) {
    return name
      .split("-")
      .map(function (part) {
        return part.charAt(0).toUpperCase() + part.slice(1);
      })
      .join("");
  }

  /** Lucide 아이콘의 SVG 문자열을 만든다. 없는 이름이면 빈 문자열 */
  function iconSvg(name, size) {
    if (!window.lucide || !name) return "";
    const node = window.lucide.icons[toPascal(name)];
    if (!node) return "";
    // lucide 버전에 따라 ['svg', attrs, children] 이거나 children 배열
    const children = node[0] === "svg" ? node[2] : node;
    const inner = children
      .map(function (child) {
        const attrs = Object.keys(child[1])
          .map(function (key) {
            return key + '="' + child[1][key] + '"';
          })
          .join(" ");
        return "<" + child[0] + " " + attrs + "/>";
      })
      .join("");
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      inner +
      "</svg>"
    );
  }

  /** `<i data-icon="이름" data-size="16">` 을 아이콘으로 바꾼다. */
  function drawIcons(root) {
    (root || document).querySelectorAll("i[data-icon]").forEach(function (el) {
      const size = el.dataset.size || 16;
      const svg = iconSvg(el.dataset.icon, size);
      // i 에 붙인 class 는 svg 로 옮김
      el.outerHTML = el.className
        ? svg.replace("<svg ", '<svg class="' + el.className + '" ')
        : svg;
    });
  }

  /** 클립보드에 복사하고 알린다. */
  function copyText(text) {
    navigator.clipboard.writeText(text).catch(function () {});
    const toast = document.createElement("div");
    toast.className = "copied-toast";
    toast.textContent = "복사했습니다";
    document.body.appendChild(toast);
    setTimeout(function () {
      toast.remove();
    }, 1200);
  }

  /** 이동한 곳을 잠깐 강조한다. */
  function flash(el) {
    el.classList.remove("flash");
    void el.offsetWidth;
    el.classList.add("flash");
  }

  /** 읽기 전용 코드 블록을 색칠하고 복사 버튼을 단다. */
  function setupCodeBlocks() {
    document.querySelectorAll("pre.code[data-lang]").forEach(function (pre) {
      const raw = pre.textContent.replace(/^\n/, "").replace(/\s+$/, "");
      pre.innerHTML =
        pre.dataset.lang === "tsx" ? highlight(raw) : escapeHtml(raw);
      const button = document.createElement("button");
      button.className = "code-btn copy";
      button.innerHTML = iconSvg("copy", 13) + "복사";
      button.addEventListener("click", function () {
        copyText(raw);
      });
      pre.appendChild(button);
    });

    // data-copy 속성이 있는 버튼은 그 값을 복사
    document.querySelectorAll("[data-copy]").forEach(function (el) {
      el.addEventListener("click", function () {
        copyText(el.dataset.copy);
      });
    });
  }

  /** 같은 화면 안의 링크(#id)를 누르면 화면 영역을 스크롤하고 대상을 강조한다. */
  function setupJumpLinks() {
    document.addEventListener("click", function (event) {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const target = document.getElementById(link.getAttribute("href").slice(1));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      // 목차 링크는 강조하지 않고, 표 ↔ 예제 이동만 강조
      if (link.dataset.flash !== undefined) {
        setTimeout(function () {
          flash(target);
        }, 350);
      }
    });
  }

  /** 오른쪽 목차에서 지금 보고 있는 구역을 표시한다. */
  function setupTocSpy() {
    const scroller = document.querySelector(".content");
    const links = Array.from(document.querySelectorAll(".toc a"));
    if (!scroller || links.length === 0) return;
    const targets = links
      .map(function (link) {
        return document.getElementById(link.getAttribute("href").slice(1));
      })
      .filter(Boolean);

    function update() {
      const top = scroller.getBoundingClientRect().top + 80;
      let current = targets[0];
      targets.forEach(function (target) {
        if (target.getBoundingClientRect().top <= top) current = target;
      });
      // 맨 아래까지 내리면 마지막 구역
      const atBottom =
        scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
      if (atBottom) current = targets[targets.length - 1];
      links.forEach(function (link) {
        link.classList.toggle(
          "on",
          link.getAttribute("href") === "#" + current.id,
        );
      });
    }

    scroller.addEventListener("scroll", update, { passive: true });
    update();
  }

  window.guide = {
    highlight: highlight,
    iconSvg: iconSvg,
    toPascal: toPascal,
    copyText: copyText,
    flash: flash,
    drawIcons: drawIcons,
  };

  document.addEventListener("DOMContentLoaded", function () {
    setupCodeBlocks();
    drawIcons();
    setupJumpLinks();
    setupTocSpy();
  });
})();
