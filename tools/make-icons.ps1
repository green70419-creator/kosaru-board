# tools/icon.html から、ホーム画面用のアイコン画像（PNG）を作る
# 使い方（PowerShell）: .\tools\make-icons.ps1
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$root = Split-Path $PSScriptRoot -Parent
$src  = "file:///" + ((Join-Path $PSScriptRoot "icon.html") -replace '\\','/')
$tmp  = Join-Path $env:TEMP "kosaru-icon-profile"
foreach ($s in 180, 192, 512) {
  $name = if ($s -eq 180) { "apple-touch-icon.png" } else { "icon-$s.png" }
  $out  = Join-Path $root "docs\$name"
  & $edge --headless=new --disable-gpu --hide-scrollbars --user-data-dir="$tmp" --force-device-scale-factor=1 `
    --window-size="$s,$s" --virtual-time-budget=8000 --screenshot="$out" "$src`?s=$s" 2>$null | Out-Null
  Write-Output "created: docs\$name"
}
