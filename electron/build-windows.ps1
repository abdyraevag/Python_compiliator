$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Python EDU IDE — Windows Setup.exe даярдоо" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "[1/5] Node.js текшерилүүдө..." -ForegroundColor Cyan
if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
    Write-Host "   Node.js табылган жок. Автоматтык орнотулууда..." -ForegroundColor Yellow
    if (Get-Command "winget" -ErrorAction SilentlyContinue) {
        winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User") + ";C:\Program Files\nodejs"
    }
    if (-not (Get-Command "node" -ErrorAction SilentlyContinue)) {
        Write-Host "Node.js LTS орнотуу зарыл: https://nodejs.org/" -ForegroundColor Red
        exit 1
    }
}
Write-Host ("   Даяр: Node.js " + (node -v)) -ForegroundColor Green

Write-Host "[2/5] Тиркеменин китепканалары орнотулууда..." -ForegroundColor Cyan
& npm.cmd install --legacy-peer-deps --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "npm install ийгиликсиз аяктады." }

Write-Host "[3/5] Electron жана Electron Builder даярдалууда..." -ForegroundColor Cyan
if (-not (Test-Path (Join-Path $ProjectRoot "node_modules\electron")) -or -not (Test-Path (Join-Path $ProjectRoot "node_modules\electron-builder"))) {
    & npm.cmd install --save-dev --legacy-peer-deps --no-audit --no-fund electron electron-builder
    if ($LASTEXITCODE -ne 0) { throw "Electron орнотуу ийгиликсиз аяктады." }
}

Write-Host "[4/5] Камтылган Python 3.12 (Turtle + Tkinter) даярдалууда..." -ForegroundColor Cyan
$RuntimePythonDir = Join-Path $ProjectRoot "runtime\python"
$PythonExe = Join-Path $RuntimePythonDir "python.exe"
$TkinterDir = Join-Path $RuntimePythonDir "Lib\tkinter"

if (-not (Test-Path $PythonExe) -or -not (Test-Path $TkinterDir)) {
    New-Item -ItemType Directory -Force -Path $RuntimePythonDir | Out-Null
    $InstallerUrl = "https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe"
    $TempInstaller = Join-Path $env:TEMP "python-3.12.8-amd64.exe"

    Invoke-WebRequest -Uri $InstallerUrl -OutFile $TempInstaller -UseBasicParsing
    $proc = Start-Process -FilePath $TempInstaller -ArgumentList @(
        "/quiet",
        "InstallAllUsers=0",
        "PrependPath=0",
        "AssociateFiles=0",
        "Shortcuts=0",
        "Include_tcltk=1",
        "Include_test=0",
        "Include_pip=0",
        "Include_doc=0",
        "Include_launcher=0",
        "TargetDir=$RuntimePythonDir"
    ) -Wait -PassThru
    Remove-Item -Force $TempInstaller -ErrorAction SilentlyContinue
    if ($proc.ExitCode -ne 0) {
        throw "CPython орнотуу ийгиликсиз аяктады (код: $($proc.ExitCode))."
    }
}

& $PythonExe -c "import tkinter, turtle"
if ($LASTEXITCODE -ne 0) { throw "CPython Tkinter/Turtle текшерүүсү өткөн жок." }
Write-Host "   Даяр: Python + Turtle + Tkinter" -ForegroundColor Green

Write-Host "[5/5] Setup.exe түзүлүп, компьютерге орнотулууда..." -ForegroundColor Cyan
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
& npm.cmd run dist:win
if ($LASTEXITCODE -ne 0) { throw "Windows Setup.exe түзүүдө ката кетти." }

$ReleaseDir = Join-Path $ProjectRoot "release"
$SetupExe = Get-ChildItem -Path $ReleaseDir -Filter "*Setup*.exe" | Select-Object -First 1

if ($SetupExe) {
    Write-Host ""
    Write-Host ("Setup.exe даяр: " + $SetupExe.FullName) -ForegroundColor Green
    Write-Host "Орнотуу автоматтык түрдө башталды..." -ForegroundColor Green
    Start-Process -FilePath $SetupExe.FullName -Wait
    Write-Host "Ийгиликтүү орнотулду!" -ForegroundColor Green
} else {
    throw "Setup.exe файлы табылган жок: $ReleaseDir"
}
