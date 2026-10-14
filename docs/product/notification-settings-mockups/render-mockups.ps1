$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$themes = @{
  light = @{
    Background = '#EAF0ED'; Panel = '#FFFFFF'; Raised = '#E1E8E4'; Foreground = '#16221D'
    Muted = '#596760'; Divider = '#D9DEDB'; Border = '#A0A8A4'; Primary = '#1D7635'; OnPrimary = '#FAFDFB'
  }
  dark = @{
    Background = '#0F1612'; Panel = '#242E29'; Raised = '#35403B'; Foreground = '#EEF3F0'
    Muted = '#9BA8A1'; Divider = '#2A312D'; Border = '#404743'; Primary = '#77D787'; OnPrimary = '#0F1612'
  }
}

function Color([string] $value) { [System.Drawing.ColorTranslator]::FromHtml($value) }
function Brush([string] $value) { [System.Drawing.SolidBrush]::new((Color $value)) }
function Pen([string] $value, [float] $width = 1) { [System.Drawing.Pen]::new((Color $value), $width) }
function Font([float] $size, [System.Drawing.FontStyle] $style = [System.Drawing.FontStyle]::Regular) {
  [System.Drawing.Font]::new('Segoe UI', $size, $style, [System.Drawing.GraphicsUnit]::Pixel)
}

function RoundedPath([float] $x, [float] $y, [float] $width, [float] $height, [float] $radius) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $diameter = $radius * 2
  $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
  $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
  $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  $path
}

function DrawText($graphics, [string] $text, $font, $brush, [float] $x, [float] $y, [float] $width, [float] $height, [string] $alignment = 'Near') {
  $format = [System.Drawing.StringFormat]::new()
  $format.Alignment = [System.Drawing.StringAlignment]::$alignment
  $format.LineAlignment = [System.Drawing.StringAlignment]::Near
  $format.Trimming = [System.Drawing.StringTrimming]::EllipsisWord
  $graphics.DrawString($text, $font, $brush, [System.Drawing.RectangleF]::new($x, $y, $width, $height), $format)
  $format.Dispose(); $font.Dispose()
}

function DrawStatus($graphics, $theme) {
  $fg = Brush $theme.Foreground
  DrawText $graphics '9:41' (Font 13 ([System.Drawing.FontStyle]::Bold)) $fg 20 14 80 20
  DrawText $graphics '5G  Wi-Fi  100%' (Font 11 ([System.Drawing.FontStyle]::Bold)) $fg 250 14 120 20 'Far'
  $fg.Dispose()
}

function DrawSwitch($graphics, $theme, [float] $x, [float] $y) {
  $track = RoundedPath $x $y 48 28 14
  $trackBrush = Brush $theme.Primary
  $graphics.FillPath($trackBrush, $track)
  $thumb = Brush $theme.OnPrimary
  $graphics.FillEllipse($thumb, $x + 23, $y + 3, 22, 22)
  $track.Dispose(); $trackBrush.Dispose(); $thumb.Dispose()
}

function DrawGroup($graphics, $theme, [string] $title, [float] $y, [object[]] $rows, [string] $note = '') {
  $muted = Brush $theme.Muted
  DrawText $graphics $title (Font 11 ([System.Drawing.FontStyle]::Bold)) $muted 26 $y 338 18
  $cardY = $y + 23
  $height = 0
  foreach ($row in $rows) { $height += $row.Height }
  $path = RoundedPath 16 $cardY 358 $height 12
  $panel = Brush $theme.Panel
  $border = Pen $theme.Border 1
  $graphics.FillPath($panel, $path)
  $graphics.DrawPath($border, $path)
  $cursor = $cardY
  for ($index = 0; $index -lt $rows.Count; $index++) {
    $row = $rows[$index]
    if ($index -gt 0) {
      $divider = Pen $theme.Divider 1
      $graphics.DrawLine($divider, 28, $cursor, 374, $cursor)
      $divider.Dispose()
    }
    $titleBrush = Brush $theme.Foreground
    $detailBrush = Brush $theme.Muted
    $titleStyle = if ($row.Bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
    DrawText $graphics $row.Title (Font 16 $titleStyle) $titleBrush 28 ($cursor + 10) 260 23
    if ($row.Detail) { DrawText $graphics $row.Detail (Font 12) $detailBrush 28 ($cursor + 34) 272 ($row.Height - 37) }
    if ($row.Switch) { DrawSwitch $graphics $theme 310 ($cursor + (($row.Height - 28) / 2)) }
    if ($row.Summary) { DrawText $graphics $row.Summary (Font 14) $detailBrush 276 ($cursor + (($row.Height - 19) / 2)) 66 20 'Far' }
    if ($row.Chevron) { DrawText $graphics '>' (Font 18) $detailBrush 346 ($cursor + (($row.Height - 23) / 2)) 14 26 'Far' }
    if ($row.Required) {
      $primary = Brush $theme.Primary
      DrawText $graphics 'Required' (Font 12 ([System.Drawing.FontStyle]::Bold)) $primary 300 ($cursor + 13) 60 20 'Far'
      $primary.Dispose()
    }
    $titleBrush.Dispose(); $detailBrush.Dispose()
    $cursor += $row.Height
  }
  if ($note) { DrawText $graphics $note (Font 12) $muted 26 ($cardY + $height + 7) 338 34 }
  $muted.Dispose(); $path.Dispose(); $panel.Dispose(); $border.Dispose()
  $cardY + $height + $(if ($note) { 47 } else { 17 })
}

function RenderNotifications($theme, [string] $output) {
  $bitmap = [System.Drawing.Bitmap]::new(390, 844)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
  $graphics.Clear((Color $theme.Background))
  DrawStatus $graphics $theme
  $primary = Brush $theme.Primary; $foreground = Brush $theme.Foreground; $muted = Brush $theme.Muted
  DrawText $graphics '< Account' (Font 15 ([System.Drawing.FontStyle]::Bold)) $primary 16 53 86 28
  DrawText $graphics 'Notifications' (Font 20 ([System.Drawing.FontStyle]::Bold)) $foreground 102 50 186 30 'Center'
  $y = 96
  $y = DrawGroup $graphics $theme 'ALL NOTIFICATIONS' $y @(
    @{ Title = 'Match notifications'; Detail = 'Turn off every optional match and squad alert.'; Height = 74; Switch = $true; Bold = $true }
  ) 'Everything is on by default, matching today.'
  $y = DrawGroup $graphics $theme 'CHOOSE WHAT REACHES YOU' $y @(
    @{ Title = 'Match calls & reminders'; Detail = 'New balls, lock status, lineups and kickoff reminders.'; Height = 68; Switch = $true },
    @{ Title = 'Check-in'; Detail = 'Prompts to check in when you arrive.'; Height = 62; Switch = $true },
    @{ Title = 'Squad asks & pings'; Detail = 'Near-target updates and asks from organisers.'; Height = 66; Switch = $true },
    @{ Title = 'Results & ratings'; Detail = "Scores, MVP and ratings when they're ready."; Height = 66; Switch = $true },
    @{ Title = 'Squad admin'; Detail = 'Invitations, guest requests and squad changes.'; Height = 66; Switch = $true }
  )
  DrawGroup $graphics $theme 'ALWAYS ON' $y @(
    @{ Title = 'Cancellations & handovers'; Detail = 'When a ball is called off or you become its host.'; Height = 65; Required = $true },
    @{ Title = 'Account & safety'; Detail = 'Security, account and service notices.'; Height = 61; Required = $true }
  ) 'Required notices are rare and cannot be switched off.' | Out-Null
  DrawText $graphics 'DESIGN CHECKPOINT - NOT IMPLEMENTATION' (Font 9) $muted 140 824 234 14 'Far'
  $primary.Dispose(); $foreground.Dispose(); $muted.Dispose()
  $bitmap.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose(); $bitmap.Dispose()
}

function RenderAccount($theme, [string] $output) {
  $bitmap = [System.Drawing.Bitmap]::new(390, 844)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
  $graphics.Clear((Color $theme.Background))
  DrawStatus $graphics $theme
  $foreground = Brush $theme.Foreground; $muted = Brush $theme.Muted; $primary = Brush $theme.Primary; $onPrimary = Brush $theme.OnPrimary
  DrawText $graphics 'Account' (Font 30 ([System.Drawing.FontStyle]::Bold)) $foreground 20 54 350 44
  $graphics.FillEllipse($primary, 20, 112, 48, 48)
  DrawText $graphics 'KM' (Font 17 ([System.Drawing.FontStyle]::Bold)) $onPrimary 20 124 48 24 'Center'
  DrawText $graphics 'Kwame Mensah' (Font 21 ([System.Drawing.FontStyle]::Bold)) $foreground 80 111 196 28
  DrawText $graphics 'Player mode' (Font 13) $muted 80 140 140 20
  DrawText $graphics 'Sign out' (Font 14) $muted 300 126 60 20 'Far'
  $y = 184
  $y = DrawGroup $graphics $theme 'YOUR DETAILS' $y @(
    @{ Title = 'Profile details'; Detail = 'Name, nickname, shirt and positions'; Height = 66; Chevron = $true }
  )
  $y = DrawGroup $graphics $theme 'NOTIFICATIONS' $y @(
    @{ Title = 'Notifications'; Detail = 'Choose match, check-in, squad and result alerts.'; Height = 72; Summary = 'All on'; Chevron = $true },
    @{ Title = 'Browser alerts'; Detail = 'On for this browser'; Height = 64; Switch = $true }
  )
  $y = DrawGroup $graphics $theme 'PRIVACY' $y @(
    @{ Title = 'Public profile'; Detail = 'Let players outside your squads find you.'; Height = 66; Switch = $true },
    @{ Title = 'Let opponents rate me'; Detail = 'Include opponents in your player rating.'; Height = 66; Switch = $true }
  )
  DrawGroup $graphics $theme 'MATCHES' $y @(
    @{ Title = 'Default lineup view'; Detail = 'See both teams'; Height = 64; Chevron = $true }
  ) | Out-Null
  DrawText $graphics 'DESIGN CHECKPOINT - NOT IMPLEMENTATION' (Font 9) $muted 140 824 234 14 'Far'
  $foreground.Dispose(); $muted.Dispose(); $primary.Dispose(); $onPrimary.Dispose()
  $bitmap.Save($output, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose(); $bitmap.Dispose()
}

foreach ($themeName in @('light', 'dark')) {
  $theme = $themes[$themeName]
  RenderAccount $theme (Join-Path $PSScriptRoot "account-$themeName.png")
  RenderNotifications $theme (Join-Path $PSScriptRoot "notifications-$themeName.png")
}
