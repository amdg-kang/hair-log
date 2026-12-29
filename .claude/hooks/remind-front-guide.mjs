/**
 * @file Claude Code PostToolUse 훅.
 * Claude가 front/CLAUDE.md를 Write/Edit 한 직후, 바뀐 규칙을 보여주는 프론트 가이드 화면도 같은 작업에서 고치라고 Claude에게 알린다.
 * 어느 절이 어느 가이드 화면에 해당하는지는 front/CLAUDE.md의 "가이드" 절의 표에 있다. 이 훅에는 표를 다시 적지 않는다.
 * 막지 않고 알리기만 한다. (종료 코드 0, additionalContext)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const frontRule = path.join(root, "front", "CLAUDE.md");

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const file = input?.tool_response?.filePath ?? input?.tool_input?.file_path;
if (!file) process.exit(0);

// front/CLAUDE.md가 아닌 파일은 대상이 아니다 (Windows는 대소문자를 구분하지 않음)
if (path.resolve(file).toLowerCase() !== frontRule.toLowerCase()) {
  process.exit(0);
}

const message =
  'front/CLAUDE.md를 고쳤습니다. 규칙의 내용이 바뀌었으면 "가이드" 절의 표에서 그 절에 해당하는 가이드 화면(front/src/features/guide/front/)과 front/README.md도 같은 작업에서 고치세요. 표에 없는 절이면 해당하는 가이드 화면이 있는지 찾아보세요.';

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: message,
    },
  }),
);
