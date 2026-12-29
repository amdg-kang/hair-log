<#
.SYNOPSIS
새 PC 초기 설정 (저장소를 처음 받은 뒤 한 번만 실행)

.DESCRIPTION
git 으로 옮길 수 없는 PC별 설정을 한 번에 처리한다. 여러 번 실행해도 안전하다.
  1. 서브모듈(front, back) 내려받기
  2. Node.js 버전 확인
  3. mkcert 설치 및 로컬 루트 인증서 등록 (Windows 보안 경고 창에서 "예")
  4. 로컬 HTTPS 인증서 생성 (front/certs)
  5. hosts 파일에 local.aws.amdg.kr 등록 (관리자 권한 창에서 "예")
  6. 프론트 의존성 설치 (npm install)

.EXAMPLE
.\scripts\setup-aws.ps1
#>

# 스크립트 오류 처리 정책
$ErrorActionPreference = 'Stop' # 준비 단계가 실패하면 즉시 중단

# 로컬 개발 도메인과 필요한 최소 Node.js 버전
$awsLocalDomain = 'local.aws.amdg.kr'
$awsMinNodeVersion = [version]'22.12.0'

# 워크스페이스 경로 (이 스크립트는 <루트>/scripts 에 있다)
$awsRootPath = Split-Path -Parent $PSScriptRoot
$awsFrontPath = Join-Path $awsRootPath 'front'
$awsCertsPath = Join-Path $awsFrontPath 'certs'
$awsCertFile = Join-Path $awsCertsPath "$awsLocalDomain.pem"
$awsKeyFile = Join-Path $awsCertsPath "$awsLocalDomain-key.pem"

# 진행 단계를 구분해서 출력
function Write-AwsStep {
    param([string]$Message)
    Write-Host ''
    Write-Host "==> $Message" -ForegroundColor Cyan
}

# mkcert 실행 파일 위치 탐색 (PATH → winget 설치 위치 순)
function Find-AwsMkcert {
    $command = Get-Command mkcert.exe -ErrorAction SilentlyContinue
    if ($command) {
        return $command.Source
    }

    $packages = Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
    if (Test-Path -LiteralPath $packages) {
        $found = Get-ChildItem -LiteralPath $packages -Recurse -Filter 'mkcert*.exe' -ErrorAction SilentlyContinue |
            Select-Object -First 1
        if ($found) {
            return $found.FullName
        }
    }

    return $null
}

# 아직 받지 않은 서브모듈만 내려받는다
# 이미 받은 서브모듈은 건드리지 않는다. 다시 맞추면 작업 중인 커밋에서 벗어날 수 있다
function Initialize-AwsSubmodule {
    param([string]$Name)

    $path = Join-Path $awsRootPath $Name
    if (Test-Path -LiteralPath (Join-Path $path '.git')) {
        Write-Host "${Name}: 이미 있습니다. 건너뜁니다."
        return
    }

    & git -C $awsRootPath submodule update --init -- $Name
    if ($LASTEXITCODE -ne 0) {
        throw "서브모듈 $Name 을 받지 못했습니다. 해당 저장소의 접근 권한을 확인하세요."
    }

    # 서브모듈은 브랜치가 아닌 특정 커밋 상태로 받아진다
    # 그 커밋이 main 의 최신이면 바로 작업할 수 있게 main 브랜치로 바꿔 둔다
    $head = & git -C $path rev-parse HEAD
    $main = & git -C $path rev-parse --verify --quiet origin/main
    if ($main -and ($head -eq $main)) {
        & git -C $path checkout --quiet main
        Write-Host "${Name}: 받았습니다. (main)"
    }
    else {
        Write-Host "${Name}: 받았습니다. 워크스페이스가 가리키는 커밋이 main 최신과 다릅니다. 수정하기 전에 브랜치를 확인하세요."
    }
}

# 1. 서브모듈 내려받기
Write-AwsStep '1/6 서브모듈(front, back) 내려받기'
$awsModulesFile = Join-Path $awsRootPath '.gitmodules'
if (Test-Path -LiteralPath $awsModulesFile -PathType Leaf) {
    # .gitmodules 에 등록된 경로를 읽는다. 출력 형식: "submodule.front.path front"
    $awsModuleLines = & git config --file $awsModulesFile --get-regexp '^submodule\..*\.path$'
    foreach ($awsModuleLine in $awsModuleLines) {
        Initialize-AwsSubmodule -Name ($awsModuleLine -split '\s+', 2)[1]
    }
}
else {
    Write-Host '등록된 서브모듈이 없습니다. 건너뜁니다.'
}

# 프론트 프로젝트가 있는지 확인
if (-not (Test-Path -LiteralPath (Join-Path $awsFrontPath 'package.json') -PathType Leaf)) {
    throw 'front/package.json 을 찾을 수 없습니다. 스크립트는 <워크스페이스>/scripts 에 있어야 합니다.'
}

# 2. Node.js 버전 확인
Write-AwsStep '2/6 Node.js 버전 확인'
$awsNodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $awsNodeCommand) {
    throw "Node.js 가 없습니다. $awsMinNodeVersion 이상을 설치한 뒤 다시 실행하세요. (https://nodejs.org)"
}
$awsNodeVersion = [version]((& $awsNodeCommand.Source -v).TrimStart('v'))
if ($awsNodeVersion -lt $awsMinNodeVersion) {
    throw "Node.js $awsNodeVersion 은 너무 낮습니다. $awsMinNodeVersion 이상이 필요합니다."
}
Write-Host "Node.js $awsNodeVersion"

# 3. mkcert 설치 및 로컬 루트 인증서 등록
Write-AwsStep '3/6 mkcert 설치 및 로컬 루트 인증서 등록'
$awsMkcert = Find-AwsMkcert
if (-not $awsMkcert) {
    $awsWinget = Get-Command winget.exe -ErrorAction SilentlyContinue
    if (-not $awsWinget) {
        throw 'mkcert 와 winget 이 모두 없습니다. mkcert 를 직접 설치한 뒤 다시 실행하세요. (https://github.com/FiloSottile/mkcert)'
    }
    & $awsWinget.Source install --id FiloSottile.mkcert -e --accept-source-agreements --accept-package-agreements --disable-interactivity
    $awsMkcert = Find-AwsMkcert
    if (-not $awsMkcert) {
        throw 'mkcert 설치에 실패했습니다.'
    }
}
Write-Host "mkcert: $awsMkcert"

# Windows 인증서 저장소에 로컬 루트 인증서 등록 (이미 등록돼 있으면 그대로 통과)
# Java 저장소 등록 실패 메시지는 브라우저 접속과 무관하므로 무시해도 된다
& $awsMkcert -install

# 4. 로컬 HTTPS 인증서 생성
Write-AwsStep '4/6 로컬 HTTPS 인증서 생성'
if ((Test-Path -LiteralPath $awsCertFile -PathType Leaf) -and (Test-Path -LiteralPath $awsKeyFile -PathType Leaf)) {
    Write-Host '이미 있습니다. 건너뜁니다.'
}
else {
    New-Item -ItemType Directory -Force -Path $awsCertsPath | Out-Null
    & $awsMkcert -cert-file $awsCertFile -key-file $awsKeyFile $awsLocalDomain localhost 127.0.0.1 ::1
    if ($LASTEXITCODE -ne 0) {
        throw '인증서 생성에 실패했습니다.'
    }
}

# 5. hosts 파일 등록
Write-AwsStep "5/6 hosts 파일에 $awsLocalDomain 등록"
$awsHostsFile = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
$awsHostsPattern = '^\s*127\.0\.0\.1\s+(.*\s)?' + [regex]::Escape($awsLocalDomain) + '(\s|$)'
if (Select-String -LiteralPath $awsHostsFile -Pattern $awsHostsPattern -Quiet) {
    Write-Host '이미 등록돼 있습니다. 건너뜁니다.'
}
else {
    # hosts 파일은 관리자 권한이 필요하므로 권한 상승 창(UAC)을 띄워 한 줄만 추가한다
    $awsHostsScript = "Add-Content -LiteralPath '$awsHostsFile' -Encoding ascii -Value ""``r``n# aws front local``r``n127.0.0.1``t$awsLocalDomain"""
    $awsEncoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($awsHostsScript))
    Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList "-NoProfile -EncodedCommand $awsEncoded"

    if (-not (Select-String -LiteralPath $awsHostsFile -Pattern $awsHostsPattern -Quiet)) {
        throw "hosts 등록에 실패했습니다. 관리자 권한으로 $awsHostsFile 에 '127.0.0.1 $awsLocalDomain' 을 직접 추가하세요."
    }
    Write-Host '등록했습니다.'
}

# 6. 프론트 의존성 설치
Write-AwsStep '6/6 프론트 의존성 설치 (npm install)'
$awsNpmCommand = Get-Command npm.cmd -ErrorAction Stop
Push-Location -LiteralPath $awsFrontPath
try {
    & $awsNpmCommand.Source install
    if ($LASTEXITCODE -ne 0) {
        throw 'npm install 에 실패했습니다.'
    }
}
finally {
    Pop-Location
}

Write-Host ''
Write-Host '설정 완료. 이제 .\start-aws.ps1 로 실행하세요.' -ForegroundColor Green
