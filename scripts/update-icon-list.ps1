<#
.SYNOPSIS
Icon 가이드의 아이콘 목록 데이터 만들기 (Lucide를 올린 뒤 실행)

.DESCRIPTION
설치된 lucide-react와 같은 버전의 Lucide 저장소에서 아이콘의 분류, 검색용 태그, 별칭, 그림(SVG 요소)을 모아
front/src/features/guide/front/component/iconList.json 으로 쓴다. lucide-react 패키지에는 분류와 태그가 없기 때문이다.
그림을 함께 담는 이유: lucide-react는 아이콘마다 파일이 나뉘어 있어, 목록이 아이콘 2천여 개를 그리면 파일 요청이 2천 번 넘게 일어난다.
이 JSON은 이 스크립트가 만드는 파일이므로 손으로 고치지 않는다.
  1. 설치된 lucide-react 버전 확인 (front/node_modules)
  2. 같은 버전의 Lucide 저장소 압축 파일 받기 (GitHub)
  3. 분류·태그·별칭·그림을 모아 JSON으로 쓰기
  4. Prettier로 포맷

.EXAMPLE
.\scripts\update-icon-list.ps1
#>

# 스크립트 오류 처리 정책
$ErrorActionPreference = 'Stop' # 한 단계라도 실패하면 즉시 중단

# 워크스페이스 경로 (이 스크립트는 <루트>/scripts 에 있다)
$awsRootPath = Split-Path -Parent $PSScriptRoot
$awsFrontPath = Join-Path $awsRootPath 'front'
$awsLucidePackageFile = Join-Path $awsFrontPath 'node_modules\lucide-react\package.json'
$awsIconListFile = Join-Path $awsFrontPath 'src\features\guide\front\component\iconList.json'

# 받은 압축 파일을 풀 임시 폴더. 끝나면 지운다
$awsTempPath = Join-Path ([IO.Path]::GetTempPath()) "aws-lucide-$PID"

# 진행 단계를 구분해서 출력
function Write-AwsStep {
    param([string]$Message)
    Write-Host ''
    Write-Host "==> $Message" -ForegroundColor Cyan
}

# 폴더 안의 JSON 파일을 모두 읽어 파일 이름(확장자 제외) → 내용으로 돌려준다
function Read-AwsJsonFolder {
    param([string]$Path)
    $map = @{}
    foreach ($file in Get-ChildItem -LiteralPath $Path -Filter '*.json') {
        $map[$file.BaseName] = [IO.File]::ReadAllText($file.FullName) | ConvertFrom-Json
    }
    return $map
}

# 아이콘 SVG 파일의 그림 요소(path, circle 등)를 { tag, attr } 목록으로 돌려준다
# 바깥 <svg>의 속성(크기, 선 굵기)은 모든 아이콘이 같으므로 담지 않는다
function Get-AwsIconNode {
    param([string]$SvgFile)
    [xml]$svg = [IO.File]::ReadAllText($SvgFile)
    foreach ($element in $svg.DocumentElement.ChildNodes) {
        # 주석과 빈 글자는 건너뛴다
        if ($element.NodeType -ne [Xml.XmlNodeType]::Element) {
            continue
        }

        $attr = [ordered]@{}
        foreach ($attribute in $element.Attributes) {
            $attr[$attribute.Name] = $attribute.Value
        }
        [ordered]@{ tag = $element.LocalName; attr = $attr }
    }
}

# 아이콘의 분류를 돌려준다. "$extends:아이콘"은 그 아이콘의 분류를 물려받는다는 뜻이므로 풀어서 넣는다
function Get-AwsIconCategory {
    param([hashtable]$IconMap, [string]$Name)
    foreach ($category in @($IconMap[$Name].categories)) {
        if ($category -like '$extends:*') {
            Get-AwsIconCategory -IconMap $IconMap -Name $category.Substring(9)
        }
        elseif ($category) {
            $category
        }
    }
}

# 아이콘의 검색용 태그를 돌려준다. "$group:이름"은 groups 폴더의 태그 묶음, "$extends:아이콘"은 그 아이콘의 태그이므로 풀어서 넣는다
function Get-AwsIconTag {
    param([hashtable]$IconMap, [hashtable]$GroupMap, [string]$Name)
    foreach ($tag in @($IconMap[$Name].tags)) {
        if ($tag -like '$group:*') {
            $GroupMap[$tag.Substring(7)].tags
        }
        elseif ($tag -like '$extends:*') {
            Get-AwsIconTag -IconMap $IconMap -GroupMap $GroupMap -Name $tag.Substring(9)
        }
        elseif ($tag) {
            $tag
        }
    }
}

Write-AwsStep '1/4 lucide-react 버전 확인'
if (-not (Test-Path -LiteralPath $awsLucidePackageFile)) {
    throw "lucide-react가 설치되어 있지 않습니다. front 폴더에서 npm install 을 먼저 실행합니다."
}
$awsLucideVersion = ([IO.File]::ReadAllText($awsLucidePackageFile) | ConvertFrom-Json).version
Write-Host "lucide-react $awsLucideVersion"

Write-AwsStep "2/4 Lucide 저장소 $awsLucideVersion 받기"
New-Item -ItemType Directory -Force -Path $awsTempPath | Out-Null
try {
    $archiveFile = Join-Path $awsTempPath 'lucide.tar.gz'

    # 저장소의 버전 태그와 lucide-react 버전이 같다
    $archiveUrl = "https://codeload.github.com/lucide-icons/lucide/tar.gz/refs/tags/$awsLucideVersion"
    Invoke-WebRequest -Uri $archiveUrl -OutFile $archiveFile -UseBasicParsing

    # Windows 기본 tar로 필요한 폴더만 푼다. Git Bash의 tar는 Windows 경로를 다르게 읽으므로 경로를 지정한다
    $repoName = "lucide-$awsLucideVersion"
    $tarExe = Join-Path $env:SystemRoot 'System32\tar.exe'
    & $tarExe -xzf $archiveFile -C $awsTempPath "$repoName/icons" "$repoName/categories" "$repoName/groups"
    if ($LASTEXITCODE -ne 0) {
        throw "압축을 풀지 못했습니다. ($archiveUrl)"
    }
    $repoPath = Join-Path $awsTempPath $repoName

    Write-AwsStep '3/4 분류·태그·별칭·그림 모으기'
    $categoryMap = Read-AwsJsonFolder (Join-Path $repoPath 'categories')
    $groupMap = Read-AwsJsonFolder (Join-Path $repoPath 'groups')
    $iconMap = Read-AwsJsonFolder (Join-Path $repoPath 'icons')

    $categoryList = foreach ($name in $categoryMap.Keys | Sort-Object) {
        [ordered]@{ name = $name; title = $categoryMap[$name].title }
    }

    $iconList = foreach ($name in $iconMap.Keys | Sort-Object) {
        $aliasList = foreach ($alias in @($iconMap[$name].aliases)) {
            # 별칭은 문자열이거나 { name, deprecated } 객체다
            if ($alias -is [string]) { $alias } elseif ($alias) { $alias.name }
        }

        [ordered]@{
            name         = $name
            categoryList = @(Get-AwsIconCategory -IconMap $iconMap -Name $name | Select-Object -Unique)
            tagList      = @(Get-AwsIconTag -IconMap $iconMap -GroupMap $groupMap -Name $name | Select-Object -Unique)
            aliasList    = @(@($aliasList) | Where-Object { $_ })
            nodeList     = @(Get-AwsIconNode -SvgFile (Join-Path $repoPath "icons\$name.svg"))
        }
    }

    $iconListData = [ordered]@{
        version      = $awsLucideVersion
        categoryList = @($categoryList)
        iconList     = @($iconList)
    }

    # BOM 없는 UTF-8로 쓴다. 줄바꿈과 들여쓰기는 다음 단계의 Prettier가 맞춘다
    $json = ConvertTo-Json -InputObject $iconListData -Depth 6 -Compress
    [IO.File]::WriteAllText($awsIconListFile, $json, (New-Object Text.UTF8Encoding($false)))
    Write-Host "분류 $(@($categoryList).Count)개, 아이콘 $(@($iconList).Count)개"
}
finally {
    Remove-Item -LiteralPath $awsTempPath -Recurse -Force -ErrorAction SilentlyContinue
}

Write-AwsStep '4/4 Prettier로 포맷'
Push-Location $awsFrontPath
try {
    npx prettier --write $awsIconListFile | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw 'Prettier 포맷에 실패했습니다.'
    }
}
finally {
    Pop-Location
}

Write-Host ''
Write-Host "완료: $awsIconListFile" -ForegroundColor Green
