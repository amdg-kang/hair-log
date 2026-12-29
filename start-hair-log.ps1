<#
.SYNOPSIS
프론트 로컬 개발 서버 실행 (https://local.hair-log.kr)

.DESCRIPTION
처음 받은 PC라면 먼저 README.md 의 "로컬 HTTPS 설정"을 한 번 한다.

.EXAMPLE
.\start-hair-log.ps1
#>

# 스크립트 오류 처리 정책
$ErrorActionPreference = 'Stop' # 경로 탐색이나 실행 준비에 실패하면 즉시 중단

# 워크스페이스 루트 (이 스크립트는 루트에 있다)
$awsRootPath = $PSScriptRoot

# 프론트 개발 서버 대상 경로
$awsFrontPath = Join-Path $awsRootPath 'front' # 터미널 위치와 무관한 프로젝트 경로

# 프론트 프로젝트가 있는지 확인
if (-not (Test-Path -LiteralPath (Join-Path $awsFrontPath 'package.json') -PathType Leaf)) {

    # 잘못된 위치에 복사한 스크립트가 다른 프로젝트를 실행하지 않도록 중단
    throw 'front/package.json 을 찾을 수 없습니다. 스크립트는 워크스페이스 루트에 있어야 합니다.'
}

# 로컬 HTTPS 인증서가 있는지 확인 (PC마다 README.md 의 "로컬 HTTPS 설정"으로 생성)
if (-not (Test-Path -LiteralPath (Join-Path $awsFrontPath 'certs\local.hair-log.kr.pem') -PathType Leaf)) {

    throw '로컬 인증서가 없습니다. README.md 의 "로컬 HTTPS 설정"을 먼저 하세요.'
}

# 프론트 개발 서버 실행 도구
$awsNpmCommand = Get-Command npm.cmd -ErrorAction Stop # 실행 정책 영향을 피하는 Windows npm 명령

# npm 스크립트가 front 프로젝트를 기준으로 실행되도록 작업 폴더 변경
Push-Location -LiteralPath $awsFrontPath

try {

    # 의존성이 설치되지 않은 경우 먼저 설치
    if (-not (Test-Path -LiteralPath 'node_modules' -PathType Container)) {

        & $awsNpmCommand.Source install

        # 설치 실패 시 개발 서버를 띄우지 않고 중단
        if ($LASTEXITCODE -ne 0) {
            throw 'npm install 에 실패했습니다.'
        }
    }

    # package.json에 정의된 dev 명령으로 localhost 환경 사용 (.env.localhost, 포트 443, 브라우저 자동 실행)
    & $awsNpmCommand.Source run dev

    # 개발 서버 실행 결과
    $awsExitCode = $LASTEXITCODE # 터미널이나 자동화에 전달할 npm 종료 코드
}
finally {

    # 정상 종료나 오류 발생 후에도 원래 작업 폴더로 복귀
    Pop-Location
}

# npm의 성공 또는 실패 상태를 스크립트 결과로 반환
exit $awsExitCode
