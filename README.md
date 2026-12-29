# HAIR LOG 워크스페이스

> **처음 받았다면 반드시 읽어주세요.**
> 아래 "처음 한 번만" 순서를 따라야 로컬에서 실행됩니다.

## 사전 준비

아래 프로그램이 필요합니다. (Windows 기준)

| 프로그램 | 버전       | 비고                            |
| -------- | ---------- | ------------------------------- |
| VS Code  | 최신       | 직접 설치합니다                 |
| Git      | 최신       | 없으면 `setup.ps1`이 설치합니다 |
| Node.js  | 22.12 이상 | 없으면 `setup.ps1`이 설치합니다 |

## 처음 한 번만

**1. `setup.ps1` 실행**

`setup.ps1`은 저장소에 없습니다. 담당자에게 따로 받습니다.

빈 폴더(예: `hair-log`)에 `setup.ps1`을 넣고, 그 폴더를 VS Code로 열어 터미널에서 실행합니다.

```powershell
.\setup.ps1
```

Git과 Node.js 설치, 저장소 연결, 소스 받기(`front/` 포함), 모듈 설치, VS Code 확장 추가까지 차례로 진행합니다. 화면 안내에 따라 입력하고, GitHub 계정은 `amdg-kang`, 저장소 이름은 `hair-log`를 입력합니다. 중간에 멈추면 안내대로 해결한 뒤 다시 실행하면 됩니다.

"스크립트를 실행할 수 없습니다"라는 오류가 나면 아래 명령을 한 번 실행한 뒤 다시 시도합니다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
Unblock-File .\setup.ps1
```

`setup.ps1` 없이 하려면 Git과 Node.js를 직접 설치하고 저장소를 받은 뒤 `hair-log` 폴더를 VS Code로 엽니다.

```powershell
git clone --recurse-submodules https://github.com/amdg-kang/hair-log.git
```

어느 방법이든 VS Code에서는 루트 폴더를 엽니다. `front` 폴더만 따로 열면 워크스페이스 설정이 적용되지 않습니다.

**2. 로컬 HTTPS 설정**

`setup.ps1`이 하지 않는 단계라 직접 해야 합니다. 로컬 주소가 HTTPS라서 PC마다 인증서와 hosts 등록이 필요합니다. 워크스페이스 루트에서 실행합니다.

```powershell
winget install --id FiloSottile.mkcert -e
mkcert -install
New-Item -ItemType Directory -Force front\certs
mkcert -cert-file front\certs\local.hair-log.kr.pem -key-file front\certs\local.hair-log.kr-key.pem local.hair-log.kr localhost 127.0.0.1 ::1
```

- `mkcert -install`을 실행하면 Windows 보안 경고 창이 뜹니다. 로컬 인증서를 신뢰하도록 등록하는 것이므로 **"예"**를 눌러주세요.
- 설치 직후 `mkcert`를 찾을 수 없다고 나오면 터미널을 새로 엽니다.

hosts 파일은 **관리자 권한으로 연 PowerShell**에서 등록합니다.

```powershell
Add-Content -LiteralPath "$env:SystemRoot\System32\drivers\etc\hosts" -Encoding ascii -Value "", "127.0.0.1 local.hair-log.kr"
```

## 매일 실행

```powershell
.\start-hair-log.ps1
```

브라우저가 자동으로 열립니다. 주소는 **https://local.hair-log.kr** 입니다.
종료는 터미널에서 `Ctrl + C`입니다.

## 환경

| 환경 | 주소                      | 명령 (`front/`에서)  | 설정 파일              |
| ---- | ------------------------- | -------------------- | ---------------------- |
| 로컬 | https://local.hair-log.kr | `npm run dev`        | `front/.env.localhost` |
| 개발 | https://dev.hair-log.kr   | `npm run build:dev`  | `front/.env.dev`       |
| 운영 | https://hair-log.kr       | `npm run build:prod` | `front/.env.prod`      |

빌드 결과물은 `front/dist/dev`, `front/dist/prod`에 따로 만들어집니다. 배포할 때는 해당 폴더의 내용만 올립니다.

## 폴더 구조

```
hair-log/
├─ README.md             이 문서
├─ start-hair-log.ps1    로컬 실행
├─ front/                프론트 (React + Vite + TypeScript) — 별도 저장소 hair-log-front
├─ back/                 백엔드 (아직 없음) — 별도 저장소 hair-log-back
├─ setup.ps1             PC 초기 설정 (저장소에 올리지 않음)
│
├─ .claude/              AI(Claude Code) 작업 지침과 공용 설정
├─ .vscode/              편집기 설정, 추천 확장
└─ .editorconfig, .gitattributes, .gitignore
```

- 프론트 개발 규칙(파일을 어디에 두는지 등)은 [front/README.md](front/README.md)에 있습니다.
- 루트에는 위 항목 외의 파일을 만들지 않습니다.

## 저장소 구성과 커밋

저장소는 세 개입니다. 프론트와 백엔드를 따로 배포하고 권한도 따로 주기 위해 나눴습니다.

| 저장소                                                        | 위치     | 담는 것                     |
| ------------------------------------------------------------- | -------- | --------------------------- |
| [hair-log](https://github.com/amdg-kang/hair-log)             | 루트     | 스크립트, 지침, 편집기 설정 |
| [hair-log-front](https://github.com/amdg-kang/hair-log-front) | `front/` | 프론트 소스                 |
| [hair-log-back](https://github.com/amdg-kang/hair-log-back)   | `back/`  | 백엔드 소스 (아직 없음)     |

`front/`를 고쳤다면 커밋을 두 번 합니다. 순서를 지켜주세요.

```powershell
# 1. front 저장소에 커밋하고 올린다 (hair-log-front 로 올라감)
cd front
git status                 # 브랜치가 main 인지 확인
git add .
git commit -m "변경 내용"
git push

# 2. 루트로 돌아와 "front 가 새 커밋을 가리킨다"를 기록한다 (hair-log 로 올라감)
cd ..
git add front
git commit -m "front 최신 반영"
git push
```

2번을 빼먹으면 다른 PC는 예전 버전의 `front`를 받습니다.

다른 사람의 변경을 받을 때는 루트에서 아래를 실행합니다.

```powershell
git pull --recurse-submodules
```

## 작업 규칙 요약

대부분은 설정 파일이 자동으로 맞춰줍니다. 직접 신경 쓸 것은 많지 않습니다.

| 규칙                                | 자동 적용 방법                                  |
| ----------------------------------- | ----------------------------------------------- |
| 모든 파일은 UTF-8, 줄바꿈은 LF      | `.editorconfig`, `.gitattributes`, VS Code 설정 |
| `.ps1`만 UTF-8 BOM + CRLF           | 위와 같음                                       |
| 코드 스타일 (큰따옴표, 세미콜론 등) | VS Code에서 저장할 때 Prettier가 자동 포맷      |
| AI가 작성한 코드도 같은 스타일      | Claude Code 훅이 수정 직후 자동 포맷            |
| import는 `@/` 별칭                  | VS Code 자동 import 설정                        |

- 커밋 메시지는 한국어로 씁니다.
- 인증서(`front/certs/`), `node_modules/`, `dist/`는 커밋되지 않습니다.
- `.ps1` 파일을 메모장 등 다른 편집기로 고칠 때는 **UTF-8(BOM)** 으로 저장해야 합니다. BOM이 빠지면 한글 주석 때문에 스크립트가 오동작합니다.

## AI(Claude Code)로 작업할 때

- 지침은 저장소에 들어 있어서 따로 설정할 것이 없습니다. 이 폴더에서 Claude Code를 실행하면 자동으로 읽습니다.
  - 공통 지침: [.claude/CLAUDE.md](.claude/CLAUDE.md)
  - 프론트 지침: [front/CLAUDE.md](front/CLAUDE.md)
- 새 규칙이 생기면 AI의 개인 메모리가 아니라 이 지침 파일에 추가하고 커밋합니다. 그래야 다른 PC와 다른 사람에게도 적용됩니다.

## 자주 겪는 문제

| 증상                                 | 원인과 해결                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `front` 폴더가 비어 있음             | 서브모듈을 받지 않았습니다. `git submodule update --init`을 실행합니다.                          |
| `로컬 인증서가 없습니다`             | 위의 "로컬 HTTPS 설정"을 아직 하지 않았습니다.                                                   |
| `Port 443 is already in use`         | 다른 프로그램(IIS, 다른 로컬 웹서버 등)이 443 포트를 쓰고 있습니다. 그 프로그램을 종료합니다.    |
| 브라우저에서 사이트에 연결할 수 없음 | hosts 등록이 빠졌습니다. 위의 "로컬 HTTPS 설정"에서 hosts를 등록합니다.                          |
| 브라우저에 인증서 경고가 뜸          | Firefox는 Windows 인증서 저장소를 쓰지 않아 경고가 뜰 수 있습니다. Chrome이나 Edge를 씁니다.     |
| 화면은 뜨는데 API 호출이 502로 실패  | 로컬 백엔드가 떠 있지 않습니다. 프록시 대상은 `front/.env.localhost`의 `API_PROXY_TARGET`입니다. |
| `알 수 없는 mode` 오류               | `vite`를 직접 실행했습니다. `npm run dev`, `build:dev`, `build:prod`로 실행합니다.               |
