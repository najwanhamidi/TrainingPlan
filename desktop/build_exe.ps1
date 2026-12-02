# Optional standalone Windows .exe builder using uv + PyInstaller
$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "Building EvergreenRunPlanner.exe with uv + PyInstaller..."
uv run --with pyinstaller pyinstaller `
  --noconfirm `
  --onefile `
  --windowed `
  --name "EvergreenRunPlanner" `
  --add-data "index.html;." `
  --add-data "manifest.json;." `
  --add-data "sw.js;." `
  --add-data "css;css" `
  --add-data "js;js" `
  --add-data "assets;assets" `
  desktop/app.py

Write-Host "Done! Executable created at: $RepoRoot\dist\EvergreenRunPlanner.exe"
