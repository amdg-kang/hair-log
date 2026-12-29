/*
 * 기기 전환 (PC / 태블릿 / 모바일)
 *
 * 화면 위 가운데에 전환 버튼을 그린다. 태블릿·모바일을 고르면 지금 페이지를
 * 그 폭의 프레임(iframe)에 다시 띄운다. 프레임 안에서는 주소에 ?frame 이 붙고,
 * 전환 버튼을 그리지 않는다. index.html, layout-map.html 이 함께 쓴다.
 */
"use strict";
(() => {
  // 프레임 안에는 전환 버튼을 그리지 않는다
  if (new URLSearchParams(location.search).has("frame")) return;

  const style = document.createElement("style");
  style.textContent = `
.dv-switch {
  position: fixed;
  top: 10px;
  left: 50%;
  z-index: 3001;
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 12px;
  background: #161a2e;
  box-shadow: 0 8px 24px -8px rgba(22, 26, 46, 0.5);
  transform: translateX(-50%);
}
.dv-switch button {
  height: 30px;
  padding: 0 14px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #b9bed0;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.dv-switch button:hover {
  color: #fff;
}
.dv-switch button.is-on {
  background: #fff;
  color: #161a2e;
}
.dv-switch small {
  margin-left: 6px;
  font-size: 11px;
  font-weight: 500;
  opacity: 0.6;
}

/* 태블릿·모바일 프레임을 띄우는 무대 */
.dv-stage {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: none;
  align-items: flex-start;
  justify-content: center;
  padding: 56px 16px 16px;
  background:
    radial-gradient(900px 500px at 80% 0%, rgba(81, 96, 240, 0.14), transparent 70%),
    #e3e6ef;
  overflow: auto;
}
.dv-stage.is-on {
  display: flex;
}
.dv-stage iframe {
  flex: none;
  border: 10px solid #1b1e2e;
  border-radius: 26px;
  background: #f4f5fa;
  box-shadow: 0 40px 80px -30px rgba(40, 48, 110, 0.45);
}
.dv-stage.is-mobile iframe {
  border-width: 11px;
  border-radius: 44px;
}
body.dv-framed {
  overflow: hidden;
}
`;
  document.head.append(style);

  // 기기별 화면 폭·높이. 높이는 창보다 크면 창에 맞춘다
  const DEVICES = {
    pc: { label: "PC" },
    tablet: { label: "태블릿", width: 820, height: 1180 },
    mobile: { label: "모바일", width: 390, height: 844 },
  };
  const STORE_KEY = "aws001.device";

  const bar = document.createElement("div");
  bar.className = "dv-switch";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "기기 전환");
  bar.innerHTML = Object.entries(DEVICES)
    .map(([key, d]) => `<button type="button" data-device="${key}">${d.label}${d.width ? `<small>${d.width}</small>` : ""}</button>`)
    .join("");

  const stage = document.createElement("div");
  stage.className = "dv-stage";
  const frame = document.createElement("iframe");
  frame.title = "기기별 미리보기";
  stage.append(frame);
  document.body.append(stage, bar);

  let device = "pc";

  // 프레임 안의 지금 화면(#해시). file:// 에서는 읽지 못할 수 있어 그때는 바깥 주소를 쓴다
  function frameHash() {
    try {
      return frame.contentWindow.location.hash;
    } catch {
      return location.hash;
    }
  }

  function sizeFrame() {
    const d = DEVICES[device];
    if (!d.width) return;
    const maxHeight = innerHeight - 56 - 16 - 22;
    frame.style.width = `${d.width + (device === "mobile" ? 22 : 20)}px`;
    frame.style.height = `${Math.min(d.height, maxHeight) + (device === "mobile" ? 22 : 20)}px`;
  }

  function setDevice(next) {
    const prev = device;
    device = next;
    sessionStorage.setItem(STORE_KEY, next);
    for (const button of bar.querySelectorAll("button")) {
      button.classList.toggle("is-on", button.dataset.device === next);
    }

    // PC로 돌아오면 프레임에서 보던 화면을 바깥에서 이어서 연다
    if (next === "pc") {
      const hash = prev === "pc" ? "" : frameHash();
      stage.classList.remove("is-on");
      document.body.classList.remove("dv-framed");
      frame.removeAttribute("src");
      if (hash && hash !== location.hash) location.hash = hash;
      return;
    }

    const hash = prev === "pc" ? location.hash : frameHash();
    stage.classList.add("is-on");
    stage.classList.toggle("is-mobile", next === "mobile");
    document.body.classList.add("dv-framed");
    sizeFrame();
    frame.src = `${location.pathname}?frame${hash}`;
  }

  bar.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-device]");
    if (button && button.dataset.device !== device) setDevice(button.dataset.device);
  });
  addEventListener("resize", sizeFrame);

  // 새로고침해도 고른 기기를 유지한다
  setDevice(sessionStorage.getItem(STORE_KEY) || "pc");
})();
