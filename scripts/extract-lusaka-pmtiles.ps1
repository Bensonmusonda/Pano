<#
.SYNOPSIS
  Extracts a self-hosted Lusaka metro PMTiles vector tile archive (< 20 MB, maxzoom=15)
  for Pano Milestone M0 (SET-1).

.DESCRIPTION
  Uses a cached standalone go-pmtiles Windows binary (or Docker protomaps/go-pmtiles if preferred)
  to extract Lusaka metro (bbox 28.05,-15.65,28.60,-15.20, maxzoom=15).
#>

param(
  [string]$SourceUrl = "",
  [string]$OutputDir = "$PSScriptRoot\..\backend\storage\tiles",
  [string]$OutputFile = "lusaka.pmtiles",
  [int]$MaxZoom = 15
)

$ErrorActionPreference = "Stop"

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$ResolvedDir = (Resolve-Path $OutputDir).Path
$TargetFile = Join-Path $ResolvedDir $OutputFile

if (-not $SourceUrl) {
  Write-Host "Discovering latest Protomaps daily planet build..." -ForegroundColor Cyan
  $Builds = Invoke-RestMethod -Uri "https://build-metadata.protomaps.dev/builds.json" -TimeoutSec 30
  $Latest = $Builds | Sort-Object -Property key -Descending | Select-Object -First 1
  if ($Latest -and $Latest.key) {
    $SourceUrl = "https://build.protomaps.com/$($Latest.key)"
  } else {
    throw "Could not resolve latest Protomaps build from build-metadata.protomaps.dev."
  }
}

$BinDir = Join-Path $PSScriptRoot "..\backend\storage\bin"
New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
$PmtilesExe = Join-Path (Resolve-Path $BinDir).Path "pmtiles.exe"

if (-not (Test-Path $PmtilesExe)) {
  Write-Host "Downloading standalone go-pmtiles CLI to $PmtilesExe..." -ForegroundColor Cyan
  $Release = Invoke-RestMethod -Uri "https://api.github.com/repos/protomaps/go-pmtiles/releases/latest" -TimeoutSec 30
  $Asset = $Release.assets | Where-Object { $_.name -match "Windows_x86_64\.zip$" } | Select-Object -First 1
  if (-not $Asset) {
    throw "Could not find Windows_x86_64.zip asset in protomaps/go-pmtiles release."
  }
  $ZipPath = Join-Path $BinDir "go-pmtiles.zip"
  Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath -UseBasicParsing
  Expand-Archive -Path $ZipPath -DestinationPath $BinDir -Force
  Remove-Item -LiteralPath $ZipPath -Force
}

Write-Host "Extracting Lusaka bbox (28.05,-15.65,28.60,-15.20, maxzoom=$MaxZoom)..." -ForegroundColor Cyan
Write-Host "  Source: $SourceUrl"
Write-Host "  Target: $TargetFile"

& $PmtilesExe extract $SourceUrl $TargetFile --bbox="28.05,-15.65,28.60,-15.20" --maxzoom=$MaxZoom
if ($LASTEXITCODE -ne 0) {
  throw "pmtiles extract failed with exit code $LASTEXITCODE"
}

Write-Host "`nVerifying PMTiles header:" -ForegroundColor Green
& $PmtilesExe show $TargetFile

$SizeMb = [math]::Round(((Get-Item $TargetFile).Length / 1MB), 2)
Write-Host "Done! $TargetFile ($SizeMb MB)" -ForegroundColor Green
