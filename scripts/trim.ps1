param(
  [ValidateSet("close", "minimize")]
  [string]$Mode = "close"
)

# Game mode helper for ADJUTANT DECK.
# Closes or minimizes common non-gaming apps. It never touches games, Steam,
# Explorer, the deck server, or the helper window.

$ErrorActionPreference = "SilentlyContinue"

$appNames = @(
  "chrome", "msedge", "firefox", "brave", "opera", "vivaldi",
  "discord", "slack", "teams", "ms-teams", "zoom", "skype", "telegram", "whatsapp",
  "spotify", "itunes", "vlc",
  "winword", "excel", "powerpnt", "outlook", "onenote"
)

$targets = @(Get-Process | Where-Object {
  $appNames -contains $_.ProcessName.ToLower() -and $_.Id -ne $PID
})

if ($Mode -eq "minimize") {
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class AdjutantWin {
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
}
"@
  $count = 0
  foreach ($proc in $targets) {
    try {
      if ($proc.HasExited) { continue }
      $handle = $proc.MainWindowHandle
      if ($handle -ne [IntPtr]::Zero) {
        [void][AdjutantWin]::ShowWindowAsync($handle, 6)
        $count++
      }
    } catch { }
  }
  Write-Output "MINIMIZED $count WINDOWS"
  exit 0
}

$closed = 0
foreach ($proc in $targets) {
  try {
    if ($proc.HasExited) { continue }
  } catch { continue }
  $done = $false
  try {
    if ($proc.MainWindowHandle -ne [IntPtr]::Zero) {
      [void]$proc.CloseMainWindow()
      if ($proc.WaitForExit(3000)) { $done = $true }
    }
  } catch { }
  if (-not $done) {
    try {
      if (-not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue }
    } catch { }
  }
  $closed++
}
Write-Output "CLOSED $closed APPS"
exit 0
