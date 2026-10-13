$ErrorActionPreference = 'Stop'

$conceptRoot = $PSScriptRoot
$html = [Uri]::new((Join-Path $conceptRoot 'concepts.html')).AbsoluteUri
$chromiumRoot = Join-Path $env:LOCALAPPDATA 'ms-playwright'
$chromium = Get-ChildItem -LiteralPath $chromiumRoot -Directory -Filter 'chromium_headless_shell-*' |
  Sort-Object Name -Descending |
  ForEach-Object { Join-Path $_.FullName 'chrome-headless-shell-win64\chrome-headless-shell.exe' } |
  Where-Object { Test-Path -LiteralPath $_ } |
  Select-Object -First 1
if (-not $chromium) { throw 'No Playwright Chromium headless shell is installed.' }

$formats = @(
  @{ Name = 'feed'; Width = 1080; Height = 1350 },
  @{ Name = 'story'; Width = 1080; Height = 1920 }
)
foreach ($direction in @('scoreboard', 'poster', 'clubhouse')) {
  foreach ($theme in @('dark', 'light')) {
    foreach ($format in $formats) {
      $name = "$direction-$theme-$($format.Name).png"
      $output = Join-Path $conceptRoot $name
      $url = "$html`?direction=$direction&theme=$theme&format=$($format.Name)"
      & $chromium --headless --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 `
        "--window-size=$($format.Width),$($format.Height)" "--screenshot=$output" $url
      if ($LASTEXITCODE -ne 0) { throw "Chromium failed while rendering $name" }
    }
  }
}
