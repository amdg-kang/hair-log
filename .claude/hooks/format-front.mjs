/**
 * @file Claude Code PostToolUse 훅.
 * Claude가 front/ 아래 파일을 Write/Edit 한 직후 그 파일을 Prettier로 포맷한다.
 * VS Code에서 저장했을 때와 같은 결과가 되도록 front/node_modules의 prettier를 사용한다.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const front = path.join(root, "front");

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const file = input?.tool_response?.filePath ?? input?.tool_input?.file_path;
if (!file) process.exit(0);

// front/ 밖의 파일은 대상이 아니다
const target = path.resolve(file);
const relative = path.relative(front, target);
if (relative.startsWith("..") || path.isAbsolute(relative)) process.exit(0);

// 의존성 설치 전(npm install 이전)에는 조용히 건너뛴다
const prettier = path.join(
  front,
  "node_modules",
  "prettier",
  "bin",
  "prettier.cjs",
);
if (!existsSync(prettier)) process.exit(0);

spawnSync(process.execPath, [prettier, "--write", "--ignore-unknown", target], {
  cwd: front,
  stdio: "ignore",
});
