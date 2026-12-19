# ADJUTANT DECK — Windows installer
# From the web:   irm https://raw.githubusercontent.com/acequint0/adjutant-deck/main/install.ps1 | iex
# From a folder:  powershell -NoProfile -ExecutionPolicy Bypass -File install.ps1
$ErrorActionPreference = 'Stop'

$RepoZip = 'https://github.com/acequint0/adjutant-deck/archive/refs/heads/main.zip'
$RepoGit = 'https://github.com/acequint0/adjutant-deck.git'
$AppDir  = Join-Path $env:LOCALAPPDATA 'AdjutantDeck'

function Write-Step($text) { Write-Host "==> $text" -ForegroundColor Cyan }

function Find-Bun {
  $cmd = Get-Command bun -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $fallback = Join-Path $env:USERPROFILE '.bun\bin\bun.exe'
  if (Test-Path $fallback) { return $fallback }
  return $null
}

# 1. Get the files
$here = $null
if ($PSScriptRoot) { $here = $PSScriptRoot }
if ($here -and (Test-Path (Join-Path $here 'src\index.ts'))) {
  $AppDir = $here
  Write-Step "Using the project folder: $AppDir"
} elseif (Test-Path (Join-Path $AppDir 'src\index.ts')) {
  Write-Step "Project folder already at $AppDir"
} else {
  Write-Step "Downloading ADJUTANT DECK to $AppDir"
  if (Get-Command git -ErrorAction SilentlyContinue) {
    $parent = Split-Path $AppDir -Parent
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    git clone --depth 1 $RepoGit $AppDir
  } else {
    $zip = Join-Path $env:TEMP 'adjutant-deck-main.zip'
    $tmp = Join-Path $env:TEMP 'adjutant-deck-unpack'
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
    Invoke-WebRequest -Uri $RepoZip -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $parent = Split-Path $AppDir -Parent
    if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
    Move-Item -Path (Join-Path $tmp 'adjutant-deck-main') -Destination $AppDir
    Remove-Item $zip -Force -ErrorAction SilentlyContinue
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
Set-Location $AppDir

# 2. Install Bun if it is missing
$bun = Find-Bun
if (-not $bun) {
  Write-Step 'Installing Bun'
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "irm bun.sh/install.ps1 | iex"
  $bun = Find-Bun
}
if (-not $bun) {
  Write-Host 'Bun was not found. Open a new terminal and run install.cmd again.' -ForegroundColor Red
  exit 1
}
Write-Step "Bun: $bun"

# 3. Install dependencies and build the helper window
Write-Step 'Installing dependencies'
& $bun install
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Step 'Building the helper window'
& $bun run build:companion
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 4. Add the project folder to the user PATH so M-Adjutant works anywhere
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
if ($null -eq $userPath) { $userPath = '' }
$parts = @($userPath -split ';' | Where-Object { $_ -ne '' })
if ($parts -notcontains $AppDir) {
  [Environment]::SetEnvironmentVariable('Path', (($parts + $AppDir) -join ';'), 'User')
  Write-Step "Added to your user PATH: $AppDir"
} else {
  Write-Step 'Project folder is already on your user PATH'
}

Write-Host ''
Write-Host 'ADJUTANT DECK is installed.' -ForegroundColor Green
Write-Host '  Open a new terminal and type:  M-Adjutant'
Write-Host '  Then open:                     http://127.0.0.1:8777'
Write-Host '  Phone URL:                     printed by M-Adjutant (allow port 8777 in Windows Firewall)'
