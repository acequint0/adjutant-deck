param(
  [ValidateSet("close", "minimize")]
  [string]$Mode = "close"
)

# Game mode helper for ADJUTANT DECK.
# Closes or minimizes common non-gaming apps. It never touches games, Steam,
# Explorer, the deck server, or the helper window.
# Chrome stays open when it shows Amazon Luna (luna.amazon.com), because Luna
# runs games as a Chrome tab. Other Chrome windows still close or minimize.

$ErrorActionPreference = "SilentlyContinue"

$appNames = @(
  "chrome", "msedge", "firefox", "brave", "opera", "vivaldi",
  "discord", "slack", "teams", "ms-teams", "zoom", "skype", "telegram", "whatsapp",
  "spotify", "itunes", "vlc",
  "winword", "excel", "powerpnt", "outlook", "onenote"
)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class AdjutantWin {
  public delegate bool EnumProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
}
"@

function Get-WindowTitle([IntPtr]$handle) {
  $sb = New-Object System.Text.StringBuilder 512
  [void][AdjutantWin]::GetWindowText($handle, $sb, 512)
  return $sb.ToString()
}

function Get-ProcessWindows([int]$processId) {
  $list = New-Object System.Collections.ArrayList
  $callback = [AdjutantWin+EnumProc]{
    param([IntPtr]$h, [IntPtr]$l)
    $owner = [uint32]0
    [void][AdjutantWin]::GetWindowThreadProcessId($h, [ref]$owner)
    if ($owner -eq $processId -and [AdjutantWin]::IsWindowVisible($h)) {
      $title = Get-WindowTitle $h
      if ($title -ne "") { [void]$list.Add(@{ Handle = $h; Title = $title }) }
    }
    return $true
  }
  [void][AdjutantWin]::EnumWindows($callback, [IntPtr]::Zero)
  return @($list)
}

function Test-LunaText([string]$text) {
  if ([string]::IsNullOrEmpty($text)) { return $false }
  return $text -match '(?i)(^|[^a-z])luna([^a-z]|$)'
}

function Test-LunaUrl([string]$url) {
  if ([string]::IsNullOrEmpty($url)) { return $false }
  return $url -match '(?i)luna\.amazon\.' -or $url -match '(?i)amazon\.[a-z.]+/(gp/)?luna([/?#]|$)'
}

# True when the Chrome window shows Amazon Luna. It checks the window title,
# the address bar URL (the active tab) and the titles of all open tabs.
function Test-LunaChromeWindow([IntPtr]$handle, [string]$title) {
  if (Test-LunaText $title) { return $true }
  $url = ""
  try {
    Add-Type -AssemblyName UIAutomationClient
    Add-Type -AssemblyName UIAutomationTypes
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
    if ($root -ne $null) {
      # URL of the active tab: the page Document value, else the address bar text.
      $doc = $root.FindFirst(
        [System.Windows.Automation.TreeScope]::Descendants,
        (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, "RootWebArea")))
      if ($doc -ne $null) {
        $value = $doc.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        if ($value -ne $null) { $url = [string]$value.Current.Value }
      }
      if (-not (Test-LunaUrl $url)) {
        $bar = $root.FindFirst(
          [System.Windows.Automation.TreeScope]::Descendants,
          (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, "Address and search bar")))
        if ($bar -ne $null) {
          $value = $bar.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
          if ($value -ne $null) { $url = [string]$value.Current.Value }
        }
      }
      $tabs = $root.FindAll(
        [System.Windows.Automation.TreeScope]::Descendants,
        (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::TabItem)))
      foreach ($tab in $tabs) {
        $name = [string]$tab.Current.Name
        if (Test-LunaText $name) { return $true }
      }
    }
  } catch { }
  return (Test-LunaUrl $url)
}

$targets = @(Get-Process | Where-Object {
  $appNames -contains $_.ProcessName.ToLower() -and $_.Id -ne $PID
})

$lunaKept = $false

if ($Mode -eq "minimize") {
  $count = 0
  foreach ($proc in $targets) {
    if ($proc.ProcessName.ToLower() -eq "chrome") {
      foreach ($win in (Get-ProcessWindows $proc.Id)) {
        if (Test-LunaChromeWindow $win.Handle $win.Title) { $lunaKept = $true; continue }
        [void][AdjutantWin]::ShowWindowAsync($win.Handle, 6)
        $count++
      }
      continue
    }
    try {
      if ($proc.HasExited) { continue }
      $handle = $proc.MainWindowHandle
      if ($handle -ne [IntPtr]::Zero) {
        [void][AdjutantWin]::ShowWindowAsync($handle, 6)
        $count++
      }
    } catch { }
  }
  $note = ""
  if ($lunaKept) { $note = " - LUNA STAYS OPEN" }
  Write-Output "MINIMIZED $count WINDOWS$note"
  exit 0
}

$closed = 0
foreach ($proc in $targets) {
  if ($proc.ProcessName.ToLower() -eq "chrome") {
    $wins = @(Get-ProcessWindows $proc.Id)
    # Child processes (renderer, GPU, utility) have no window. Leave them alone:
    # the browser process owns the windows, and a renderer may belong to Luna.
    if ($wins.Count -eq 0) { continue }
    $keep = @()
    $drop = @()
    foreach ($win in $wins) {
      if (Test-LunaChromeWindow $win.Handle $win.Title) { $keep += $win; $lunaKept = $true } else { $drop += $win }
    }
    if ($keep.Count -eq 0) {
      # No Luna window in this Chrome. Close it the normal way.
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
      continue
    }
    # Luna window stays. Close only the other Chrome windows. Never stop the
    # Chrome process here, because that would close Luna too.
    foreach ($win in $drop) {
      [void][AdjutantWin]::PostMessage($win.Handle, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
    }
    $deadline = (Get-Date).AddSeconds(3)
    while ((Get-Date) -lt $deadline) {
      $stillOpen = $false
      foreach ($win in $drop) { if ([AdjutantWin]::IsWindow($win.Handle)) { $stillOpen = $true } }
      if (-not $stillOpen) { break }
      Start-Sleep -Milliseconds 150
    }
    foreach ($win in $drop) {
      if (-not [AdjutantWin]::IsWindow($win.Handle)) { $closed++ }
    }
    continue
  }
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
$note = ""
if ($lunaKept) { $note = " - LUNA STAYS OPEN" }
Write-Output "CLOSED $closed APPS$note"
exit 0
