/**
 * @file Claude Code PostToolUse 훅.
 * Claude가 front/src/ 아래 파일을 Write/Edit 한 직후, 글로만 적힌 front/CLAUDE.md 규칙 중 정규식으로 찾을 수 있는 것을 검사한다.
 * 어긴 줄을 찾으면 종료 코드 2로 끝내 그 줄을 Claude에게 알리고, 고치게 한다.
 *
 * 검사하는 규칙. 규칙을 더하거나 빼면 프론트 가이드의 소스 검사 화면(front/src/features/guide/front/start/StartCheck.tsx)의 표도 고친다.
 * - 소스에 디자인 시안을 언급하지 않는다. ("디자인") 시안은 배포하지 않는 참고용 작업물(work/)이다.
 * - 불리언 props·옵션에 `is`/`has`/`can`/`should`를 붙이지 않는다. ("변수명")
 *   이름이 `Props`·`Options`로 끝나는 type/interface의 첫 단계 필드만 본다. 줄 단위로 찾으므로 한 줄에 여러 필드를 쓰면 놓친다.
 * - 타입 이름은 `Props`·`Options`·`State`·`Type` 중 하나로 끝난다. ("타입명")
 *   줄 맨 앞의 type/interface 선언만 본다. 라이브러리 타입을 확장하는 `.d.ts` 파일은 검사하지 않는다.
 * - JSX 주석이 달린 요소는 앞뒤의 형제 요소와 빈 줄 하나로 띄운다. ("주석")
 *   `.tsx` 파일만 본다. 들여쓰기로 형제를 가리므로 Prettier로 포맷된 코드를 전제로 한다.
 *   `oxlint-disable` 주석은 대상 요소에 붙여야 하므로 검사하지 않는다.
 * - 폴더명은 소문자로 시작한다. ("파일명")
 *   수정한 파일이 들어 있는 front/src/ 아래 폴더 경로만 본다.
 * - 이벤트 이름은 이벤트를 대상 앞에 둔다. (`onClickMenu`, `handleClickTab`) ("함수명")
 *   `handle` 함수 선언과, 이름이 `Props`·`Options`로 끝나는 타입의 첫 단계 `on` 필드만 본다.
 *   이벤트로 끝나는데 그 앞에 이벤트가 아닌 대상이 있는 이름(`handleSaveClick`, `onPageChange`)을 찾는다.
 * - 스크립트로 PC·모바일을 나눌 때는 `useDevice()`만 쓴다. ("화면 틀")
 *   스토어의 `isMobile`을 직접 읽거나(`state.isMobile`, `getState().isMobile`) `matchMedia(`를 부르는 줄을 찾는다.
 *   판단을 맡은 `hooks/useDevice.ts`, `components/layout/layoutStore.ts`와, 틀린 예를 글로 보여줄 수 있는 가이드(`features/guide/`)는 검사하지 않는다.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const src = path.join(root, "front", "src");

// 화면 모드를 useDevice() 밖에서 직접 읽는 코드 (예: `state.isMobile`, `getState().isMobile`, `window.matchMedia(`)
const DEVICE_READ_PATTERN = /\bstate\.isMobile\b|getState\(\)\.isMobile\b|matchMedia\(/;

// 화면 모드를 직접 읽어도 되는 파일. 판단을 맡은 곳과, 틀린 예를 글로 보여줄 수 있는 가이드
const DEVICE_READ_ALLOWED_PATTERN =
  /^(hooks\/useDevice\.ts|components\/layout\/layoutStore\.ts|features\/guide\/)/;

// 시안을 가리키는 말: "시안", 작업 폴더 경로(work/001. ...)
const DESIGN_DRAFT_PATTERN = /시안|work\/\d{3}/;

// props·옵션 타입 선언의 시작 (예: `type ButtonProps = {`, `export type AlertLayerOptions = {`)
const PROPS_TYPE_PATTERN =
  /^\s*(export\s+)?(type|interface)\s+\w+(Props|Options)\b/;

// 불리언 접두어가 붙은 필드 (예: `isTop: boolean;`, `hasIcon?: boolean;`)
const PREFIXED_FIELD_PATTERN = /^\s*(is|has|can|should)[A-Z]\w*\??\s*:/;

// 이벤트 이름. 이름 끝에 오면 옛 형태(대상 + 이벤트)인지 봄
const EVENT_WORD =
  "(?:DoubleClick|Click|Change|KeyDown|KeyUp|Submit|Select|Blur|Scroll|PointerDown|PointerMove|PointerUp|MouseDown|ContextMenu)";

// 이벤트로 끝나는 handle 함수·on 필드 이름. 1번 묶음은 handle 또는 on, 2번 묶음은 그 뒤의 앞부분
const EVENT_SUFFIX_PATTERN = new RegExp(
  `^(handle|on)([A-Z]\\w*?)${EVENT_WORD}$`,
);

// 이벤트로 시작하는 앞부분 (예: `ClickTab`). 새 형태라 통과
const EVENT_PREFIX_PATTERN = new RegExp(`^${EVENT_WORD}`);

// handle 함수 선언에서 이름을 꺼냄 (예: `function handleSaveClick(`)
const HANDLE_DECLARATION_PATTERN = /^\s*(?:async\s+)?function (handle[A-Z]\w*)/;

// on 필드에서 이름을 꺼냄 (예: `onPageChange?: (paging) => void;`)
const ON_FIELD_PATTERN = /^\s*(on[A-Z]\w*)\??\s*:/;

// 타입 선언에서 이름을 꺼냄 (예: `export type ButtonSizeType =`의 `ButtonSizeType`)
const TYPE_DECLARATION_PATTERN = /^\s*(export\s+)?(type|interface)\s+(\w+)/;

// 타입 이름이 끝나야 하는 접미어
const TYPE_NAME_SUFFIX_PATTERN = /(Props|Options|State|Type)$/;

// 요소의 끝부분 줄 (예: `)}`, `</div>`, `/>`, 여러 줄 여는 태그의 `>`)
const JSX_CLOSING_LINE_PATTERN = /^(\)|<\/|\/>|>|\})/;

/**
 * 줄 앞의 공백 수를 센다.
 *
 * @param line 줄 내용
 * @returns 들여쓰기 칸 수
 */
function countIndent(line) {
  return line.length - line.trimStart().length;
}

/**
 * 부모 요소가 열리는 줄인지 판단한다. 이 줄 바로 다음은 첫 자식이라 띄우지 않는다.
 *
 * @param trimmed 앞뒤 공백을 뺀 줄 내용
 * @returns 여는 태그(`<div>`, 여러 줄 태그의 `>`)나 `(`로 끝나는 줄이면 `true`
 */
function isJsxOpeningLine(trimmed) {
  // 콜백·조건부 렌더링의 시작 (예: `{loading && (`, `return (`)
  if (trimmed.endsWith("(")) return true;

  // 한 줄에 열고 닫는 요소(`<span>…</span>`)와 스스로 닫는 요소(`<Icon />`)는 형제임
  const isTagLine = trimmed.endsWith(">") && !trimmed.startsWith("{");
  return isTagLine && !trimmed.includes("</") && !trimmed.endsWith("/>");
}

/**
 * JSX에서 주석이 달린 요소가 형제 요소와 붙어 있는 줄을 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @returns 빈 줄을 넣어야 할 바로 다음 줄. `줄 번호: 내용` 형식
 */
function findCrampedJsxCommentLineList(lineList) {
  const foundList = new Set();
  lineList.forEach((line, i) => {
    const trimmed = line.trim();

    // 요소 설명 주석만 봄. 린트 예외 주석은 대상 요소에 붙여야 함
    const isElementComment =
      trimmed.startsWith("{/*") && !trimmed.includes("oxlint-disable");
    if (!isElementComment || i === 0) return;

    // 앞: 바로 윗줄이 형제 요소면 띄워야 함. 부모가 열리는 줄이나 다른 주석이면 그대로 둠
    const prev = lineList[i - 1].trim();
    const isPrevSibling =
      prev !== "" && !prev.startsWith("{/*") && !isJsxOpeningLine(prev);
    if (isPrevSibling) foundList.add(`${i + 1}: ${trimmed}`);

    // 여러 줄 주석은 끝 줄로 건너뜀
    let end = i;
    while (end < lineList.length - 1 && !lineList[end].includes("*/}")) {
      end += 1;
    }

    // 바로 이어 붙은 주석(린트 예외 등)도 같은 요소의 주석이므로 건너뜀
    while (lineList[end + 1]?.trim().startsWith("{/*")) {
      end += 1;
      while (end < lineList.length - 1 && !lineList[end].includes("*/}")) {
        end += 1;
      }
    }

    // 뒤: 주석이 달린 요소가 끝난 뒤 같은 들여쓰기로 바로 이어지는 형제를 찾음
    const indent = countIndent(line);
    for (let k = end + 2; k < lineList.length; k++) {
      const next = lineList[k];
      const nextTrimmed = next.trim();

      // 빈 줄로 띄웠거나 부모가 닫히면 끝
      if (nextTrimmed === "" || countIndent(next) < indent) break;

      // 요소의 안쪽 줄이나 끝부분 줄은 건너뜀
      const isSameElement =
        countIndent(next) > indent ||
        JSX_CLOSING_LINE_PATTERN.test(nextTrimmed);
      if (isSameElement) continue;

      foundList.add(`${k + 1}: ${nextTrimmed}`);
      break;
    }
  });
  return [...foundList];
}

/**
 * 접미어가 없는 타입 이름의 선언을 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @returns 찾은 줄. `줄 번호: 내용` 형식
 */
function findUnsuffixedTypeLineList(lineList) {
  const foundList = [];
  lineList.forEach((line, i) => {
    const match = TYPE_DECLARATION_PATTERN.exec(line);

    // 타입 선언 줄이고, 이름이 정해진 접미어로 끝나지 않는 경우
    if (match && !TYPE_NAME_SUFFIX_PATTERN.test(match[3])) {
      foundList.push(`${i + 1}: ${line.trim()}`);
    }
  });
  return foundList;
}

/**
 * 디자인 시안을 언급한 줄을 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @returns 찾은 줄. `줄 번호: 내용` 형식
 */
function findDesignDraftLineList(lineList) {
  const foundList = [];
  lineList.forEach((line, i) => {
    if (DESIGN_DRAFT_PATTERN.test(line)) {
      foundList.push(`${i + 1}: ${line.trim()}`);
    }
  });
  return foundList;
}

/**
 * 화면 모드(PC·모바일)를 `useDevice()` 밖에서 직접 읽는 줄을 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @returns 찾은 줄. `줄 번호: 내용` 형식
 */
function findDeviceReadLineList(lineList) {
  const foundList = [];
  lineList.forEach((line, i) => {
    if (DEVICE_READ_PATTERN.test(line)) {
      foundList.push(`${i + 1}: ${line.trim()}`);
    }
  });
  return foundList;
}

/**
 * 이름이 옛 이벤트 형태(대상 + 이벤트)인지 판단한다.
 *
 * @param name `handle` 함수나 `on` 필드의 이름
 * @returns `handleSaveClick`, `onPageChange`처럼 이벤트 앞에 이벤트가 아닌 대상이 있으면 `true`
 */
function isTargetFirstEventName(name) {
  const match = EVENT_SUFFIX_PATTERN.exec(name);

  // 이벤트로 끝나지 않거나, 대상 없이 이벤트뿐인 이름 (예: `handleChange`, `onClick`)
  if (!match || match[2] === "") return false;

  // 이벤트로 시작하면 새 형태 (예: `handleDoubleClickResize`)
  return !EVENT_PREFIX_PATTERN.test(match[2]);
}

/**
 * 옛 이벤트 형태의 handle 함수 선언을 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @returns 찾은 줄. `줄 번호: 내용` 형식
 */
function findTargetFirstHandlerLineList(lineList) {
  const foundList = [];
  lineList.forEach((line, i) => {
    const match = HANDLE_DECLARATION_PATTERN.exec(line);
    if (match && isTargetFirstEventName(match[1])) {
      foundList.push(`${i + 1}: ${line.trim()}`);
    }
  });
  return foundList;
}

/**
 * props·옵션 타입에서 조건에 맞는 첫 단계 필드를 찾는다.
 *
 * @param lineList 파일의 줄 목록
 * @param isFoundLine 필드 줄을 받아 찾는 줄이면 `true`를 돌려주는 함수
 * @returns 찾은 줄. `줄 번호: 내용` 형식
 */
function findPropsFieldLineList(lineList, isFoundLine) {
  const foundList = [];

  // props·옵션 타입 안에 있는지 여부
  let isInPropsType = false;

  // 현재 줄 시작 시점의 중괄호 깊이
  let depth = 0;

  lineList.forEach((line, i) => {
    const isPropsTypeStart = !isInPropsType && PROPS_TYPE_PATTERN.test(line);
    if (isPropsTypeStart) {
      isInPropsType = true;
      depth = 0;
    }

    // 선언 줄이 아니고 타입의 첫 단계에 있는 필드만 검사함
    const isTopLevelField = isInPropsType && !isPropsTypeStart && depth === 1;
    if (isTopLevelField && isFoundLine(line)) {
      foundList.push(`${i + 1}: ${line.trim()}`);
    }

    // 타입 밖의 줄은 중괄호를 셀 필요가 없음
    if (!isInPropsType) return;

    let hasOpened = depth > 0;
    for (const char of line) {
      if (char === "{") {
        depth += 1;
        hasOpened = true;
      }
      if (char === "}") depth -= 1;
    }

    // 중괄호가 모두 닫히면 타입 선언이 끝난 것임 (`type A = B;`처럼 중괄호가 없는 선언 포함)
    const isClosed = depth <= 0 && (hasOpened || line.trim().endsWith(";"));
    if (isClosed) isInPropsType = false;
  });

  return foundList;
}

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const file = input?.tool_response?.filePath ?? input?.tool_input?.file_path;
if (!file) process.exit(0);

// front/src/ 밖의 파일은 대상이 아니다
const target = path.resolve(file);
const relative = path.relative(src, target);
if (relative.startsWith("..") || path.isAbsolute(relative)) process.exit(0);
if (!existsSync(target)) process.exit(0);

// 대문자로 시작하는 폴더 (예: `common/Toast/`)
const upperFolderList = path
  .dirname(relative)
  .split(path.sep)
  .filter((folder) => /^[A-Z]/.test(folder));

const lineList = readFileSync(target, "utf8").split("\n");
const designDraftLineList = findDesignDraftLineList(lineList);
const prefixedPropLineList = findPropsFieldLineList(lineList, (line) =>
  PREFIXED_FIELD_PATTERN.test(line),
);
const targetFirstEventLineList = [
  ...findTargetFirstHandlerLineList(lineList),
  ...findPropsFieldLineList(lineList, (line) => {
    const match = ON_FIELD_PATTERN.exec(line);
    return match !== null && isTargetFirstEventName(match[1]);
  }),
];

// .d.ts는 라이브러리가 정한 이름(ImportMetaEnv 등)으로 타입을 확장하는 파일이라 타입명 검사에서 뺌
const unsuffixedTypeLineList = target.endsWith(".d.ts")
  ? []
  : findUnsuffixedTypeLineList(lineList);

// JSX가 있는 .tsx만 검사함
const crampedJsxCommentLineList = target.endsWith(".tsx")
  ? findCrampedJsxCommentLineList(lineList)
  : [];

// 판단을 맡은 파일과 가이드는 화면 모드를 직접 읽어도 됨
const deviceReadLineList = DEVICE_READ_ALLOWED_PATTERN.test(
  relative.replaceAll("\\", "/"),
)
  ? []
  : findDeviceReadLineList(lineList);

const messageList = [];

// 규칙마다 어긴 줄이 있을 때만 안내를 붙임
if (designDraftLineList.length > 0) {
  messageList.push(
    '디자인 시안을 언급한 줄이 있다. 시안 이야기를 빼고 그 값이 무엇인지만 쓴다. (front/CLAUDE.md "디자인")',
    ...designDraftLineList,
  );
}
if (prefixedPropLineList.length > 0) {
  messageList.push(
    '불리언 props·옵션에 is/has/can/should가 붙어 있다. 접두어 없이 상태 단어만 쓴다. (front/CLAUDE.md "변수명")',
    ...prefixedPropLineList,
  );
}
if (targetFirstEventLineList.length > 0) {
  messageList.push(
    '이벤트 이름의 이벤트가 대상 뒤에 있다. props는 on + 이벤트 + 대상(onClickMenu), 처리 함수는 handle + 표의 동사(handleSave) 또는 handle + 이벤트 + 대상(handleClickTab)으로 쓴다. (front/CLAUDE.md "함수명")',
    ...targetFirstEventLineList,
  );
}
if (unsuffixedTypeLineList.length > 0) {
  messageList.push(
    '타입 이름이 Props/Options/State/Type 중 하나로 끝나지 않는다. props·옵션 인자·store 상태가 아니면 Type을 붙인다. (front/CLAUDE.md "타입명")',
    ...unsuffixedTypeLineList,
  );
}
if (crampedJsxCommentLineList.length > 0) {
  messageList.push(
    '주석이 달린 JSX 요소가 형제 요소와 붙어 있다. 아래 줄 바로 위에 빈 줄을 넣는다. (front/CLAUDE.md "주석")',
    ...crampedJsxCommentLineList,
  );
}
if (upperFolderList.length > 0) {
  messageList.push(
    '폴더명이 대문자로 시작한다. 소문자로 시작하게 바꾼다. 컴포넌트 폴더는 컴포넌트 이름을 camelCase로 쓴다. (front/CLAUDE.md "파일명")',
    ...upperFolderList,
  );
}
if (deviceReadLineList.length > 0) {
  messageList.push(
    '화면 모드(PC·모바일)를 직접 읽는 줄이 있다. 스크립트로 나눌 때는 useDevice()의 isPC·isMobile을 쓰고, effect 안에서는 useEffectEvent로 읽는다. 모양은 lg: 클래스로 나눈다. (front/CLAUDE.md "화면 틀")',
    ...deviceReadLineList,
  );
}
if (messageList.length === 0) process.exit(0);

process.stderr.write(
  [
    `front/src/${relative.replaceAll("\\", "/")}에서 front/CLAUDE.md 규칙을 어긴 줄을 찾았다.`,
    ...messageList,
  ].join("\n") + "\n",
);
process.exit(2);
