param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA-TRGVC')
)

$ErrorActionPreference = 'Stop'
$installScript = Join-Path $PSScriptRoot 'install.ps1'

if (-not (Test-Path -LiteralPath $installScript)) {
  throw "Installer script missing: $installScript"
}

# Fallback cleanly to unattended console mode if Windows Forms is unavailable
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [System.Windows.Forms.Application]::EnableVisualStyles()
} catch {
  & $installScript -Unattended -InstallDir $InstallDir
  exit $LASTEXITCODE
}

$bgDark      = [System.Drawing.Color]::FromArgb(11, 14, 22)
$surfaceDark = [System.Drawing.Color]::FromArgb(18, 22, 34)
$borderCol   = [System.Drawing.Color]::FromArgb(38, 48, 70)
$accentCyan  = [System.Drawing.Color]::FromArgb(0, 216, 255)
$textPrimary = [System.Drawing.Color]::FromArgb(245, 246, 250)
$textMuted   = [System.Drawing.Color]::FromArgb(152, 162, 184)
$textError   = [System.Drawing.Color]::FromArgb(255, 107, 129)
$textOk      = [System.Drawing.Color]::FromArgb(52, 211, 153)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'VEXORA by TRGVC — Windows Installer'
$form.ClientSize = New-Object System.Drawing.Size(520, 290)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $true
$form.BackColor = $bgDark
$form.ForeColor = $textPrimary

# Header
$lblBrand = New-Object System.Windows.Forms.Label
$lblBrand.Text = 'VEXORA by TRGVC'
$lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
$lblBrand.ForeColor = $textPrimary
$lblBrand.Location = New-Object System.Drawing.Point(24, 20)
$lblBrand.AutoSize = $true
$form.Controls.Add($lblBrand)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = 'Audio Visualizer & Lyric Video Studio — Automatic 1-Click Setup'
$lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$lblSub.ForeColor = $textMuted
$lblSub.Location = New-Object System.Drawing.Point(24, 48)
$lblSub.AutoSize = $true
$form.Controls.Add($lblSub)

# Status label
$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = 'Preparing VEXORA Studio installation...'
$lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Regular)
$lblStatus.ForeColor = $accentCyan
$lblStatus.Location = New-Object System.Drawing.Point(24, 86)
$lblStatus.Size = New-Object System.Drawing.Size(410, 22)
$form.Controls.Add($lblStatus)

# Percentage label
$lblPct = New-Object System.Windows.Forms.Label
$lblPct.Text = '5%'
$lblPct.Font = New-Object System.Drawing.Font('Consolas', 9.5, [System.Drawing.FontStyle]::Bold)
$lblPct.ForeColor = $textPrimary
$lblPct.Location = New-Object System.Drawing.Point(440, 86)
$lblPct.Size = New-Object System.Drawing.Size(56, 22)
$lblPct.TextAlign = [System.Drawing.ContentAlignment]::TopRight
$form.Controls.Add($lblPct)

# Custom crisp dark progress track + cyan fill
$trackPanel = New-Object System.Windows.Forms.Panel
$trackPanel.Location = New-Object System.Drawing.Point(24, 114)
$trackPanel.Size = New-Object System.Drawing.Size(472, 12)
$trackPanel.BackColor = $surfaceDark
$trackPanel.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$form.Controls.Add($trackPanel)

$fillPanel = New-Object System.Windows.Forms.Panel
$fillPanel.Location = New-Object System.Drawing.Point(0, 0)
$fillPanel.Size = New-Object System.Drawing.Size(24, 10)
$fillPanel.BackColor = $accentCyan
$trackPanel.Controls.Add($fillPanel)

# Live activity log box
$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Location = New-Object System.Drawing.Point(24, 138)
$txtLog.Size = New-Object System.Drawing.Size(472, 96)
$txtLog.Multiline = $true
$txtLog.ReadOnly = $true
$txtLog.ScrollBars = [System.Windows.Forms.ScrollBars]::Vertical
$txtLog.BackColor = $surfaceDark
$txtLog.ForeColor = $textMuted
$txtLog.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$txtLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$form.Controls.Add($txtLog)

# Footer note
$lblFooter = New-Object System.Windows.Forms.Label
$lblFooter.Text = "Installing to: $InstallDir"
$lblFooter.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblFooter.ForeColor = $textMuted
$lblFooter.Location = New-Object System.Drawing.Point(24, 248)
$lblFooter.Size = New-Object System.Drawing.Size(350, 22)
$form.Controls.Add($lblFooter)

# Action button (hidden/disabled until finished or error)
$btnAction = New-Object System.Windows.Forms.Button
$btnAction.Text = 'Installing...'
$btnAction.Enabled = $false
$btnAction.Location = New-Object System.Drawing.Point(386, 242)
$btnAction.Size = New-Object System.Drawing.Size(110, 30)
$btnAction.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnAction.BackColor = $surfaceDark
$btnAction.ForeColor = $textMuted
$btnAction.FlatAppearance.BorderColor = $borderCol
$btnAction.Add_Click({ $form.Close() })
$form.Controls.Add($btnAction)

# Launch install.ps1 -Unattended as a non-blocking child process writing to a live log file
$liveLogFile = Join-Path $env:TEMP ("vexora-install-live-" + $PID + ".log")
Set-Content -Path $liveLogFile -Value '' -Encoding UTF8

$script:childProc = $null
$script:lastLineCount = 0
$script:currentPct = 5
$script:autoCloseCountdown = -1
$script:installExitCode = 0

function Update-ProgressVisual([int]$pct) {
  $clamped = [Math]::Max(2, [Math]::Min(100, $pct))
  $script:currentPct = $clamped
  $lblPct.Text = "$clamped%"
  $fillWidth = [int][Math]::Round(($trackPanel.ClientSize.Width * $clamped) / 100.0)
  $fillPanel.Size = New-Object System.Drawing.Size([Math]::Max(8, $fillWidth), $trackPanel.ClientSize.Height)
}

$form.Add_Shown({
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$installScript`" -Unattended -InstallDir `"$InstallDir`" -LiveLogPath `"$liveLogFile`""
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $false
  $psi.RedirectStandardError = $false
  $script:childProc = [System.Diagnostics.Process]::Start($psi)
  $pollTimer.Start()
})

$pollTimer = New-Object System.Windows.Forms.Timer
$pollTimer.Interval = 250
$pollTimer.Add_Tick({
  # Read any newly written lines from the live log file
  if (Test-Path -LiteralPath $liveLogFile) {
    try {
      $fs = [IO.File]::Open($liveLogFile, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
      $sr = New-Object IO.StreamReader($fs)
      $content = $sr.ReadToEnd()
      $sr.Close()
      $fs.Close()

      $lines = $content -split "\r?\n"
      if ($lines.Count -gt $script:lastLineCount) {
        for ($i = $script:lastLineCount; $i -lt $lines.Count; $i++) {
          $line = $lines[$i].Trim()
          if (-not $line) { continue }
          if ($line -match '^\[PROGRESS\s+(\d+)\]\s*(.+)$') {
            $pct = [int]$Matches[1]
            $msg = $Matches[2].Trim()
            Update-ProgressVisual $pct
            $lblStatus.Text = $msg
            $txtLog.AppendText("$msg`r`n")
          } else {
            $txtLog.AppendText("$line`r`n")
          }
        }
        $script:lastLineCount = $lines.Count
        $txtLog.SelectionStart = $txtLog.TextLength
        $txtLog.ScrollToCaret()
      }
    } catch {}
  }

  # Handle auto-close countdown after successful installation
  if ($script:autoCloseCountdown -gt 0) {
    $script:autoCloseCountdown--
    if ($script:autoCloseCountdown -eq 0) {
      $pollTimer.Stop()
      $form.Close()
    }
    return
  }

  # Check if child installer finished
  if ($script:childProc -and $script:childProc.HasExited) {
    $script:installExitCode = $script:childProc.ExitCode
    if ($script:installExitCode -eq 0) {
      Update-ProgressVisual 100
      $lblStatus.Text = 'VEXORA Studio installed and launching!'
      $lblStatus.ForeColor = $textOk
      $fillPanel.BackColor = $textOk
      $btnAction.Text = 'Done'
      $btnAction.Enabled = $true
      $btnAction.BackColor = $accentCyan
      $btnAction.ForeColor = $bgDark
      # Automatically close installer window after ~2.5 seconds once Studio launches
      $script:autoCloseCountdown = 10
    } else {
      $pollTimer.Stop()
      $lblStatus.Text = 'Installation encountered an error. See details below.'
      $lblStatus.ForeColor = $textError
      $fillPanel.BackColor = $textError
      $btnAction.Text = 'Close'
      $btnAction.Enabled = $true
      $btnAction.BackColor = $surfaceDark
      $btnAction.ForeColor = $textPrimary
    }
  }
})

$form.Add_FormClosed({
  $pollTimer.Stop()
  if ($script:childProc -and -not $script:childProc.HasExited) {
    try { $script:childProc.Kill() } catch {}
  }
  if (Test-Path -LiteralPath $liveLogFile) {
    Remove-Item -LiteralPath $liveLogFile -Force -ErrorAction SilentlyContinue
  }
})

[void]$form.ShowDialog()
exit $script:installExitCode
