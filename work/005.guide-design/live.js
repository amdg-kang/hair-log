/* ───────── 시안 005 — 고쳐서 실행하는 예제 ───────── */
/*
 * 예제 파일을 브라우저에서 바로 컴파일해(Babel) React로 다시 그린다.
 * 시안에서는 Button·ButtonGroup·Icon을 흉내 낸 컴포넌트를 쓴다. 실제 화면은 front의 컴포넌트를 그대로 쓴다.
 *
 * 예제 파일 형식 (aks와 같음)
 * - 예제 하나가 실제로 돌아가는 .tsx 파일 하나다.
 * - 보여줄 부분만 // @guide-start ~ // @guide-end 로 감싼다. JSX 안에서는 같은 글을 JSX 주석으로 쓴다.
 * - 화면에는 그 구역만 이어서 보이고, 고친 구역을 원본 파일에 끼워 넣어 실행한다.
 *
 * PC / 모바일
 * - 파일 하나면 PC·모바일 공통이다. 미리보기에서 기기를 골라 본다.
 * - PC와 모바일의 소스가 다르면 data-device="pc" / "mobile" 을 붙인 파일 두 개를 둔다. 기기를 고르면 코드도 바뀐다.
 * - 카드에 data-device="pc" / "mobile" 을 붙이면 그 기기 전용이다. 고르지 않고 표시만 한다.
 */
// file:// 로 열어도 돌도록 모듈 스크립트가 아닌 일반 스크립트에서 동적 import 를 씀
(async function () {
const React = (await import("https://esm.sh/react@19.1.0")).default;
const { createRoot } = await import("https://esm.sh/react-dom@19.1.0/client?deps=react@19.1.0");
const { useState, useEffect, useRef } = React;

const h = React.createElement;

/* ───────── 흉내 낸 공통 컴포넌트 ───────── */

/** 아이콘 크기 단계(px) */
const ICON_SIZE_PX = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 };

function Icon({ name, size = "md", width, className = "" }) {
  const px = width ?? ICON_SIZE_PX[size];
  return h("span", {
    className: "ic " + className,
    dangerouslySetInnerHTML: { __html: window.guide.iconSvg(name, px) },
  });
}

/** 버튼 크기별 아이콘 크기 */
const BUTTON_ICON_SIZE = { xs: "sm", sm: "md", md: "md", lg: "md", xl: "lg" };

/** 아이콘만 있는 ghost 버튼의 아이콘 크기 */
const GHOST_BUTTON_ICON_SIZE = { xs: "sm", sm: "md", md: "lg", lg: "lg", xl: "xl" };

function Button({
  variant = "line",
  action,
  size = "md",
  icon,
  loading = false,
  width,
  height,
  title,
  type = "button",
  disabled,
  className = "",
  style,
  children,
  ...props
}) {
  const isIconOnly = icon !== undefined && children == null;
  const isGhost = variant === "ghost";
  const isDanger = action === "delete" && !isGhost;
  const iconSize =
    isGhost && isIconOnly ? GHOST_BUTTON_ICON_SIZE[size] : BUTTON_ICON_SIZE[size];
  const tooltip = title ?? (isIconOnly ? props["aria-label"] : undefined);
  const classList = [
    "b",
    "b-" + variant,
    "b-" + size,
    isIconOnly ? "b-icon" : "",
    isDanger ? "b-danger" : "",
    className,
  ];

  return h(
    "button",
    {
      ...props,
      type,
      disabled: disabled || loading,
      "aria-busy": loading || undefined,
      "data-tip": tooltip && !disabled && !loading ? tooltip : undefined,
      style: { width, height, ...style },
      className: classList.join(" "),
    },
    h(
      "span",
      { className: loading ? "b-content b-hide" : "b-content" },
      icon && h(Icon, { name: icon, size: iconSize }),
      children,
    ),
    loading &&
      h(
        "span",
        { className: "b-spin" },
        h(Icon, { name: "loader-circle", size: iconSize, className: "spin" }),
      ),
  );
}

function ButtonGroup({ align = "left", full = false, className = "", children, ...props }) {
  return h(
    "div",
    {
      ...props,
      className: "bg bg-" + align + (full ? " bg-full" : "") + " " + className,
    },
    children,
  );
}

/* ───────── PC / 모바일 ───────── */

/** 미리보기가 어느 기기로 그려지는지. 예제 안의 useLayoutStore 가 이 값을 읽는다 */
const DeviceContext = React.createContext("pc");

/** front의 layoutStore 를 흉내 낸다. 시안에서는 isMobile 만 있다 */
function useLayoutStore(selector) {
  const device = React.useContext(DeviceContext);
  return selector({ isMobile: device === "mobile" });
}

/** 기기 표시 이름 */
const DEVICE_LABEL = { pc: "PC", mobile: "모바일" };

/** 예제 파일의 import 대신 넣어 주는 이름 */
const SCOPE = { React, Button, ButtonGroup, Icon, useState, useEffect, useRef, useLayoutStore };

/* ───────── 표시 구역 ───────── */

/** 보여줄 구역의 표시. 일반 주석과 JSX 주석 두 가지 */
const MARKER_RE = /(\/\/ @guide-start|\{\/\* @guide-start \*\/\})([^]*?)(?:\/\/ @guide-end|\{\/\* @guide-end \*\/\})/g;

/** 화면에서 구역과 구역 사이에 두는 빈 줄 수 */
const REGION_GAP = 1;

/**
 * 예제 파일에서 보여줄 구역을 찾는다.
 *
 * @returns 구역마다 들여쓰기를 뺀 코드와 파일 안의 위치. 표시가 없으면 파일 전체
 */
function getRegions(source) {
  const regions = [];
  for (const match of source.matchAll(MARKER_RE)) {
    const block = match[2];
    if (!block.trim()) continue;
    const lines = block.split("\n").filter((line) => line.trim());
    const width = Math.min(...lines.map((line) => line.match(/^\s*/)[0].length));
    const start = match.index + match[1].length + block.length - block.trimStart().length;
    const body = block.trim();
    regions.push({
      start,
      end: start + body.length,
      indent: lines[0].slice(0, width),
      code: body
        .split("\n")
        .map((line, i) => (i ? line.slice(width) : line))
        .join("\n"),
    });
  }
  return regions.length ? regions : [{ code: source, start: 0, end: source.length, indent: "" }];
}

/** 고친 구역을 원래 들여쓰기로 되돌려 예제 파일에 끼워 넣는다. */
function updateSource(source, regions, values) {
  return regions.reduceRight(
    (result, region, i) =>
      region.code === values[i]
        ? result
        : result.slice(0, region.start) + values[i].replace(/\n/g, "\n" + region.indent) + result.slice(region.end),
    source,
  );
}

/** 위치(글자 번호)가 몇 번째 줄인지. 1부터 */
function lineAt(text, index) {
  return text.slice(0, index).split("\n").length;
}

/* ───────── 컴파일 ───────── */

/**
 * 예제 파일을 컴포넌트로 만든다.
 * import 는 줄 수를 유지한 채 지우고 SCOPE 의 이름을 대신 넣는다.
 *
 * @returns 컴포넌트. 문법 오류면 { line, message } 를 던짐 (line 은 파일 기준)
 */
function compile(source) {
  const names = [...source.matchAll(/export\s+(?:function|const)\s+(\w+)/g)].map((match) => match[1]);
  const name = names[names.length - 1];
  const script = source
    .replace(/^import[^;]*;/gm, (text) => text.replace(/[^\n]/g, ""))
    .replace(/^export\s+/gm, "");
  let output;
  try {
    output = window.Babel.transform(script, {
      filename: "Example.tsx",
      presets: [["react"], ["typescript", { isTSX: true, allExtensions: true }]],
    }).code;
  } catch (error) {
    const first = String(error.message).split("\n")[0].replace(/^.*?Example\.tsx: /, "");
    const match = first.match(/\((\d+):(\d+)\)$/);
    throw { line: match ? Number(match[1]) : 0, message: first.replace(/\s*\(\d+:\d+\)$/, "") };
  }
  const keys = Object.keys(SCOPE);
  const factory = new Function(...keys, output + "\nreturn " + name + ";");
  return factory(...keys.map((key) => SCOPE[key]));
}

/** 그리는 중에 난 에러를 잡아 알린다. */
class Boundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    this.props.onError(error);
  }

  render() {
    return this.state.error ? null : this.props.children;
  }
}

/* ───────── 예제 카드 ───────── */

/**
 * 카드의 예제 파일을 읽는다.
 * data-device 가 없는 파일 하나면 PC·모바일 공통, pc / mobile 이 붙은 파일 두 개면 기기마다 소스가 다르다.
 */
function readSources(card) {
  return [...card.querySelectorAll("script[type='text/plain']")].map((el) => ({
    device: el.dataset.device ?? "shared",
    file: el.dataset.file,
    original: el.textContent.replace(/^\n/, "").replace(/\s+$/, ""),
  }));
}

/** 미리보기 위의 기기 표시. 전용이면 표시만, 아니면 PC / 모바일 고르기 */
function deviceBarHtml(only, isSplit) {
  const badge = only
    ? '<span class="dev-badge ' + only + '">' + DEVICE_LABEL[only] + " 전용</span>"
    : isSplit
      ? '<span class="dev-badge split">PC / 모바일 소스 다름</span>'
      : '<span class="dev-badge shared">PC / 모바일 공통</span>';
  const select = only
    ? ""
    : '<span class="dev-select" role="group" aria-label="미리보기 기기">' +
      '<button data-device="pc" aria-pressed="true">' + window.guide.iconSvg("monitor", 13) + "PC</button>" +
      '<button data-device="mobile" aria-pressed="false">' + window.guide.iconSvg("smartphone", 13) + "모바일</button>" +
      "</span>";
  return '<div class="ex-view-bar">' + badge + '<span class="ex-run-state" hidden>고친 코드로 실행 중</span>' + select + "</div>";
}

/** 예제 카드 안에 기기 표시, 미리보기, 오류, 코드 틀을 만든다. */
function buildFrame(card, only, isSplit) {
  const icon = window.guide.iconSvg;
  const hint = card.dataset.hint ? '<span class="ex-hint">' + icon("lightbulb", 13) + card.dataset.hint + "</span>" : "";
  card.insertAdjacentHTML(
    "beforeend",
    deviceBarHtml(only, isSplit) +
      '<div class="ex-preview"><div class="ex-root"></div></div>' +
      '<div class="ex-error" hidden></div>' +
      '<div class="ex-code">' +
      '<div class="ex-bar">' +
      '<span class="ex-title">' + icon("code-xml", 14) + "예제 코드" +
      (isSplit ? '<span class="ex-src-device"></span>' : "") +
      "<small></small></span>" +
      hint +
      '<span class="ex-actions">' +
      '<button class="code-btn run" data-run hidden>' + icon("play", 13) + "실행</button>" +
      '<button class="code-btn" data-reset hidden>' + icon("rotate-ccw", 13) + "원본 복원</button>" +
      '<button class="code-btn" data-toggle aria-expanded="false">' + icon("chevron-down", 13) + "<span>코드 펼치기</span></button>" +
      '<button class="code-btn" data-copy-code>' + icon("copy", 13) + "복사</button>" +
      "</span>" +
      "</div>" +
      '<div class="editor" hidden></div>' +
      "</div>",
  );
}

/**
 * 예제 파일 하나의 편집기를 만든다. 구역마다 입력칸 하나를 코드 위에 겹친다.
 *
 * @returns 편집 상태와 동작
 */
function createEditor(source, editorEl, onChange, onRun) {
  const body = document.createElement("div");
  body.className = "editor-body";
  body.innerHTML = '<pre class="editor-hl" aria-hidden="true"></pre><div class="editor-inputs"></div>';
  editorEl.append(body);

  const regions = getRegions(source.original);
  const highlightEl = body.querySelector(".editor-hl");
  const gap = "\n".repeat(REGION_GAP + 1);
  const textareas = regions.map((region, i) => {
    const textarea = document.createElement("textarea");
    textarea.spellcheck = false;
    textarea.wrap = "off";
    textarea.value = region.code;
    textarea.setAttribute("aria-label", "예제 코드 편집 " + (i + 1) + " / " + regions.length);
    body.querySelector(".editor-inputs").append(textarea);
    return textarea;
  });

  const editor = {
    source,
    body,
    // 마지막으로 실행에 성공한 컴포넌트와 그때의 코드
    component: null,
    lastRun: regions.map((region) => region.code),
    getValues: () => textareas.map((textarea) => textarea.value),
    getShownCode: () => editor.getValues().join(gap),
    isEdited: () => editor.getValues().some((value, i) => value !== regions[i].code),
    isPending: () => editor.getValues().some((value, i) => value !== editor.lastRun[i]),
    paint() {
      highlightEl.innerHTML = window.guide.highlight(editor.getShownCode()) + "\n";
      textareas.forEach((textarea) => {
        textarea.style.height = textarea.value.split("\n").length + "lh";
      });
    },
    reset() {
      textareas.forEach((textarea, i) => {
        textarea.value = regions[i].code;
      });
    },
    /** 고친 구역을 끼워 넣은 예제 파일 */
    getSource: () => (editor.isEdited() ? updateSource(source.original, regions, editor.getValues()) : source.original),
    /** 예제 파일 기준 행 번호를 화면의 행 번호로 바꾼다. 구역 밖이면 0 */
    toShownLine(fullSource, line) {
      let shown = 1;
      for (const region of getRegions(fullSource)) {
        const first = lineAt(fullSource, region.start);
        const count = region.code.split("\n").length;
        if (line >= first && line < first + count) return shown + line - first;
        shown += count + REGION_GAP;
      }
      return 0;
    },
  };

  for (const textarea of textareas) {
    textarea.addEventListener("input", onChange);
    textarea.addEventListener("keydown", (event) => {
      // Tab 은 포커스 이동 대신 공백 두 칸
      if (event.key === "Tab" && !event.shiftKey) {
        event.preventDefault();
        textarea.setRangeText("  ", textarea.selectionStart, textarea.selectionEnd, "end");
        onChange();
      }
      // Ctrl+Enter 로 실행
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        onRun();
      }
    });
  }

  editor.paint();
  return editor;
}

function setupExample(card) {
  const sources = readSources(card);
  const isSplit = sources.length > 1;
  // PC 전용 / 모바일 전용 예제
  const only = card.dataset.device;
  buildFrame(card, only, isSplit);

  const previewEl = card.querySelector(".ex-preview");
  const errorEl = card.querySelector(".ex-error");
  const runStateEl = card.querySelector(".ex-run-state");
  const editorEl = card.querySelector(".editor");
  const fileEl = card.querySelector(".ex-title small");
  const srcDeviceEl = card.querySelector(".ex-src-device");
  const runButton = card.querySelector("[data-run]");
  const resetButton = card.querySelector("[data-reset]");
  const toggleButton = card.querySelector("[data-toggle]");
  const deviceButtons = card.querySelectorAll(".dev-select button");
  const root = createRoot(card.querySelector(".ex-root"));
  let device = only ?? "pc";
  let runKey = 0;

  const editors = sources.map((source) => createEditor(source, editorEl, refresh, run));

  /** 지금 기기에서 보여줄 예제 파일의 편집기 */
  const current = () => editors.find((editor) => editor.source.device === device) ?? editors[0];

  /** 버튼, 파일 이름, 실행 표시를 지금 상태에 맞춘다. */
  function refresh() {
    const editor = current();
    editor.paint();
    editors.forEach((item) => {
      item.body.hidden = item !== editor;
    });
    fileEl.textContent = editor.source.file;
    if (srcDeviceEl) srcDeviceEl.textContent = DEVICE_LABEL[device] + " 소스";
    resetButton.hidden = !editor.isEdited();
    runButton.classList.toggle("pending", editor.isPending());
  }

  function showError(message) {
    errorEl.hidden = false;
    errorEl.textContent = message + "\n마지막으로 실행한 결과를 그대로 보여줍니다.";
    card.classList.add("has-error");
  }

  /** 지금 편집기의 마지막 성공 결과를 지금 기기로 그린다. */
  function render() {
    const editor = current();
    const isEdited = editor.lastRun.some((value, i) => value !== getRegions(editor.source.original)[i].code);
    previewEl.dataset.device = device;
    card.classList.toggle("edited", isEdited);
    runStateEl.hidden = !isEdited;
    runKey += 1;
    root.render(
      h(
        DeviceContext.Provider,
        { value: device },
        h(Boundary, { key: runKey, onError: (error) => showError("실행 오류: " + error.message) }, h(editor.component)),
      ),
    );
  }

  function run() {
    const editor = current();
    const source = editor.getSource();
    try {
      editor.component = compile(source);
    } catch (error) {
      const shown = editor.toShownLine(source, error.line);
      showError((shown ? shown + "행: " : error.line ? "예제 파일 " + error.line + "행: " : "") + error.message);
      return;
    }
    editor.lastRun = editor.getValues();
    errorEl.hidden = true;
    card.classList.remove("has-error");
    render();
    refresh();
  }

  function selectDevice(next) {
    device = next;
    deviceButtons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.device === device)));
    errorEl.hidden = true;
    card.classList.remove("has-error");
    if (current().component) render();
    else run();
    refresh();
  }

  function setOpen(open) {
    editorEl.hidden = !open;
    runButton.hidden = !open;
    toggleButton.setAttribute("aria-expanded", String(open));
    toggleButton.querySelector("span").textContent = open ? "코드 접기" : "코드 펼치기";
    toggleButton.querySelector("svg").style.transform = open ? "rotate(180deg)" : "";
  }

  refresh();
  run();

  deviceButtons.forEach((button) => button.addEventListener("click", () => selectDevice(button.dataset.device)));

  runButton.addEventListener("click", run);

  resetButton.addEventListener("click", () => {
    current().reset();
    run();
  });

  toggleButton.addEventListener("click", () => setOpen(editorEl.hidden));

  card.querySelector("[data-copy-code]").addEventListener("click", () => window.guide.copyText(current().getShownCode()));
}

function start() {
  document.querySelectorAll(".example").forEach(setupExample);
}

// 화면이 다 읽힌 뒤 시작
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
})();
