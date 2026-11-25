param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA Studio by TRGVC')
)

$ErrorActionPreference = 'Stop'
$installScript = Join-Path $PSScriptRoot 'install.ps1'
$ApiKeyHelpUrl = 'https://aistudio.google.com/apikey'

if (-not (Test-Path -LiteralPath $installScript)) {
  throw "Installer script missing: $installScript"
}

function Sanitize-SetupApiKey([string]$Raw) {
  if ([string]::IsNullOrWhiteSpace($Raw)) { return '' }
  $clean = ($Raw -replace '[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]', '' -replace '[\r\n\x00-\x1F\x7F]', '' -replace '\u00A0', ' ').Trim()
  if ($clean -match '[•*]') { return '' }
  if ($clean -match '^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$') {
    $clean = $Matches[1].Trim()
  }
  $clean = ($clean -replace '^Bearer\s+', '').Trim()
  $clean = $clean.Trim('"', "'", '`', [char]0x201C, [char]0x201D, [char]0x2018, [char]0x2019, ',', ';')
  $clean = ($clean -replace '\s+', '')
  $upper = $clean.ToUpperInvariant()
  if ($upper -eq 'MY_GEMINI_API_KEY' -or $upper -eq 'YOUR_GEMINI_API_KEY' -or $upper -eq 'YOUR_API_KEY' -or $upper -eq 'REPLACE_ME') {
    return ''
  }
  return $clean
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Test-SetupGeminiKeyLive([string]$CandidateKey) {
  $clean = Sanitize-SetupApiKey $CandidateKey
  if ([string]::IsNullOrWhiteSpace($clean)) {
    return @{ Status = 'invalid'; Message = 'Key is empty or contains masked/placeholder characters.' }
  }
  if ($clean.Length -ge 60 -and ($clean.Length % 2 -eq 0) -and ($clean.Substring(0, $clean.Length / 2) -eq $clean.Substring($clean.Length / 2))) {
    return @{ Status = 'invalid'; Message = "Key appears pasted twice ($($clean.Length) chars). Clear and paste once." }
  }
  try {
    $headers = @{ 'x-goog-api-key' = $clean; 'User-Agent' = 'VEXORA-Studio-by-TRGVC' }
    $resp = Invoke-WebRequest -Uri 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1' -Headers $headers -UseBasicParsing -TimeoutSec 8 -ErrorAction Stop
    if ($resp.StatusCode -eq 200) {
      return @{ Status = 'valid'; Message = "Verified OK with Google Gemini API ($($clean.Length) chars)." }
    }
    return @{ Status = 'unknown'; Message = "Unexpected status $($resp.StatusCode) while testing key." }
  } catch {
    $statusCode = 0
    $bodyText = ''
    try {
      if ($_.Exception.Response) {
        $statusCode = [int]$_.Exception.Response.StatusCode
        $stream = $_.Exception.Response.GetResponseStream()
        if ($stream) {
          $sr = New-Object System.IO.StreamReader($stream)
          $bodyText = $sr.ReadToEnd()
          $sr.Close()
        }
      }
    } catch {}
    if ($statusCode -eq 400 -or $statusCode -eq 401 -or $bodyText -match 'API_KEY_INVALID|API key not valid') {
      return @{ Status = 'invalid'; Message = "Google rejected this key (API_KEY_INVALID, $($clean.Length) chars). Create an unrestricted key at aistudio.google.com/apikey." }
    }
    if ($statusCode -eq 403 -or $bodyText -match 'PERMISSION_DENIED') {
      return @{ Status = 'invalid'; Message = 'Google denied access (PERMISSION_DENIED). Enable Generative Language API and remove HTTP-referrer restrictions.' }
    }
    return @{ Status = 'offline'; Message = 'Could not reach Google right now (offline/firewall); key will still be saved.' }
  }
}

function Test-HasSavedGeminiKey([string]$TargetDir) {
  $candidateDirs = @(
    $TargetDir,
    (Join-Path $env:LOCALAPPDATA 'Programs\VEXORA-TRGVC'),
    (Join-Path $env:LOCALAPPDATA 'Programs\SIGNAL-TRGVC')
  )
  foreach ($dir in $candidateDirs) {
    $envFile = Join-Path $dir '.env'
    if (-not (Test-Path -LiteralPath $envFile)) { continue }
    try {
      $rawText = [System.IO.File]::ReadAllText($envFile, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', ''
      $lines = $rawText -split "\r?\n"
      foreach ($line in $lines) {
        $t = ($line -replace '^\uFEFF', '').Trim()
        if (-not $t -or $t.StartsWith('#')) { continue }
        $t = $t -replace '^export\s+', ''
        if ($t -match '^GEMINI_API_KEY\s*=\s*(.+)$') {
          $val = Sanitize-SetupApiKey $Matches[1]
          if (-not [string]::IsNullOrWhiteSpace($val)) { return $true }
        }
      }
    } catch {}
  }
  return $false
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

$bgDark      = [System.Drawing.Color]::FromArgb(24, 24, 24)
$surfaceDark = [System.Drawing.Color]::FromArgb(31, 31, 31)
$inputDark   = [System.Drawing.Color]::FromArgb(37, 37, 37)
$borderCol   = [System.Drawing.Color]::FromArgb(58, 58, 58)
$accentCyan  = [System.Drawing.Color]::FromArgb(38, 128, 235)
$textPrimary = [System.Drawing.Color]::FromArgb(235, 235, 235)
$textMuted   = [System.Drawing.Color]::FromArgb(150, 150, 150)
$textError   = [System.Drawing.Color]::FromArgb(248, 113, 113)
$textOk      = [System.Drawing.Color]::FromArgb(52, 211, 153)

$hasExistingKey = Test-HasSavedGeminiKey $InstallDir

$form = New-Object System.Windows.Forms.Form
$form.Text = 'VEXORA Studio by TRGVC v2.0.0 — Windows Setup'
$form.ClientSize = New-Object System.Drawing.Size(560, 424)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $true
$form.BackColor = $bgDark
$form.ForeColor = $textPrimary

# Shared Header
$lblBrand = New-Object System.Windows.Forms.Label
$lblBrand.Text = 'VEXORA Studio by TRGVC'
$lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
$lblBrand.ForeColor = $textPrimary
$lblBrand.Location = New-Object System.Drawing.Point(24, 18)
$lblBrand.AutoSize = $true
$form.Controls.Add($lblBrand)

$lblSub = New-Object System.Windows.Forms.Label
$lblSub.Text = 'Native Windows Desktop Application (VEXORA Studio by TRGVC.exe · No Browser) · v2.0.0'
$lblSub.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$lblSub.ForeColor = $textMuted
$lblSub.Location = New-Object System.Drawing.Point(24, 46)
$lblSub.AutoSize = $true
$form.Controls.Add($lblSub)

# ==============================================================================
# STEP 1: Native Setup Options + Optional Gemini API Key (1-Click Ready)
# ==============================================================================
$setupPanel = New-Object System.Windows.Forms.Panel
$setupPanel.Location = New-Object System.Drawing.Point(0, 74)
$setupPanel.Size = New-Object System.Drawing.Size(560, 350)
$setupPanel.BackColor = $bgDark
$form.Controls.Add($setupPanel)

$apiCard = New-Object System.Windows.Forms.Panel
$apiCard.Location = New-Object System.Drawing.Point(24, 6)
$apiCard.Size = New-Object System.Drawing.Size(512, 168)
$apiCard.BackColor = $surfaceDark
$apiCard.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$setupPanel.Controls.Add($apiCard)

$lblApiHeading = New-Object System.Windows.Forms.Label
$lblApiHeading.Text = 'Gemini API Key (Optional — for AI Creative Studio & Lyrics)'
$lblApiHeading.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
$lblApiHeading.ForeColor = $textPrimary
$lblApiHeading.Location = New-Object System.Drawing.Point(14, 12)
$lblApiHeading.AutoSize = $true
$apiCard.Controls.Add($lblApiHeading)

$lnkGetKey = New-Object System.Windows.Forms.LinkLabel
$lnkGetKey.Text = 'Get a free key'
$lnkGetKey.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$lnkGetKey.LinkColor = $accentCyan
$lnkGetKey.ActiveLinkColor = $textPrimary
$lnkGetKey.VisitedLinkColor = $accentCyan
$lnkGetKey.Location = New-Object System.Drawing.Point(398, 13)
$lnkGetKey.Size = New-Object System.Drawing.Size(98, 18)
$lnkGetKey.TextAlign = [System.Drawing.ContentAlignment]::TopRight
$lnkGetKey.Add_LinkClicked({
  try { Start-Process $ApiKeyHelpUrl } catch {}
})
$apiCard.Controls.Add($lnkGetKey)

$lblApiNote = New-Object System.Windows.Forms.Label
if ($hasExistingKey) {
  $lblApiNote.Text = 'An existing Gemini API key is already saved. Leave blank to keep it, or paste a new key below to replace it.'
  $lblApiNote.ForeColor = $textOk
} else {
  $lblApiNote.Text = 'Paste your key now to enable AI Auto-Lyrics, Lyria Music, Live Voice, Video & Image Lab — or skip for 100% offline desktop studio use.'
  $lblApiNote.ForeColor = $textMuted
}
$lblApiNote.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$lblApiNote.Location = New-Object System.Drawing.Point(14, 36)
$lblApiNote.Size = New-Object System.Drawing.Size(482, 34)
$apiCard.Controls.Add($lblApiNote)

$txtApiKey = New-Object System.Windows.Forms.TextBox
$txtApiKey.Location = New-Object System.Drawing.Point(14, 78)
$txtApiKey.Size = New-Object System.Drawing.Size(404, 26)
$txtApiKey.BackColor = $inputDark
$txtApiKey.ForeColor = $textPrimary
$txtApiKey.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$txtApiKey.Font = New-Object System.Drawing.Font('Consolas', 10)
$txtApiKey.UseSystemPasswordChar = $true
$apiCard.Controls.Add($txtApiKey)

$btnPasteKey = New-Object System.Windows.Forms.Button
$btnPasteKey.Text = 'Paste'
$btnPasteKey.Location = New-Object System.Drawing.Point(426, 77)
$btnPasteKey.Size = New-Object System.Drawing.Size(70, 27)
$btnPasteKey.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnPasteKey.BackColor = $bgDark
$btnPasteKey.ForeColor = $textPrimary
$btnPasteKey.FlatAppearance.BorderColor = $borderCol
$btnPasteKey.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnPasteKey.Add_Click({
  try {
    if ([System.Windows.Forms.Clipboard]::ContainsText()) {
      $txtApiKey.Text = Sanitize-SetupApiKey ([System.Windows.Forms.Clipboard]::GetText())
      $txtApiKey.SelectionStart = $txtApiKey.TextLength
    }
  } catch {}
})
$apiCard.Controls.Add($btnPasteKey)

$chkShowKey = New-Object System.Windows.Forms.CheckBox
$chkShowKey.Text = 'Show key characters'
$chkShowKey.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkShowKey.ForeColor = $textMuted
$chkShowKey.Location = New-Object System.Drawing.Point(14, 112)
$chkShowKey.AutoSize = $true
$chkShowKey.Add_CheckedChanged({
  $txtApiKey.UseSystemPasswordChar = -not $chkShowKey.Checked
})
$apiCard.Controls.Add($chkShowKey)

$btnTestSetupKey = New-Object System.Windows.Forms.Button
$btnTestSetupKey.Text = 'Test Key'
$btnTestSetupKey.Location = New-Object System.Drawing.Point(426, 108)
$btnTestSetupKey.Size = New-Object System.Drawing.Size(70, 24)
$btnTestSetupKey.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnTestSetupKey.BackColor = $bgDark
$btnTestSetupKey.ForeColor = $accentCyan
$btnTestSetupKey.FlatAppearance.BorderColor = $borderCol
$btnTestSetupKey.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$btnTestSetupKey.Add_Click({
  $candidate = Sanitize-SetupApiKey $txtApiKey.Text
  if ([string]::IsNullOrWhiteSpace($candidate)) {
    $lblLaterTip.Text = 'Paste a Gemini API key above to verify it before installing.'
    $lblLaterTip.ForeColor = $textMuted
    return
  }
  $lblLaterTip.Text = 'Testing key with Google Gemini API...'
  $lblLaterTip.ForeColor = $textMuted
  $form.Refresh()
  $check = Test-SetupGeminiKeyLive -CandidateKey $candidate
  $lblLaterTip.Text = $check.Message
  if ($check.Status -eq 'valid') {
    $lblLaterTip.ForeColor = $textOk
  } elseif ($check.Status -eq 'invalid') {
    $lblLaterTip.ForeColor = $textError
  } else {
    $lblLaterTip.ForeColor = $textMuted
  }
})
$apiCard.Controls.Add($btnTestSetupKey)

$lblLaterTip = New-Object System.Windows.Forms.Label
$lblLaterTip.Text = 'You can also add or change your key anytime later via Start Menu > VEXORA Studio by TRGVC > Configure Gemini API Key.'
$lblLaterTip.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblLaterTip.ForeColor = $textMuted
$lblLaterTip.Location = New-Object System.Drawing.Point(14, 136)
$lblLaterTip.Size = New-Object System.Drawing.Size(482, 26)
$apiCard.Controls.Add($lblLaterTip)

$lblInstallLoc = New-Object System.Windows.Forms.Label
$lblInstallLoc.Text = 'Install destination folder:'
$lblInstallLoc.Font = New-Object System.Drawing.Font('Segoe UI', 8.5, [System.Drawing.FontStyle]::Bold)
$lblInstallLoc.ForeColor = $textPrimary
$lblInstallLoc.Location = New-Object System.Drawing.Point(24, 184)
$lblInstallLoc.AutoSize = $true
$setupPanel.Controls.Add($lblInstallLoc)

$txtInstallDir = New-Object System.Windows.Forms.TextBox
$txtInstallDir.Text = $InstallDir
$txtInstallDir.Location = New-Object System.Drawing.Point(24, 206)
$txtInstallDir.Size = New-Object System.Drawing.Size(418, 26)
$txtInstallDir.BackColor = $inputDark
$txtInstallDir.ForeColor = $textPrimary
$txtInstallDir.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$txtInstallDir.Font = New-Object System.Drawing.Font('Consolas', 9)
$setupPanel.Controls.Add($txtInstallDir)

$btnBrowseDir = New-Object System.Windows.Forms.Button
$btnBrowseDir.Text = 'Browse...'
$btnBrowseDir.Location = New-Object System.Drawing.Point(450, 205)
$btnBrowseDir.Size = New-Object System.Drawing.Size(86, 27)
$btnBrowseDir.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnBrowseDir.BackColor = $surfaceDark
$btnBrowseDir.ForeColor = $textPrimary
$btnBrowseDir.FlatAppearance.BorderColor = $borderCol
$btnBrowseDir.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnBrowseDir.Add_Click({
  $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
  $dlg.Description = 'Choose where to install VEXORA Studio by TRGVC'
  $dlg.ShowNewFolderButton = $true
  if (-not [string]::IsNullOrWhiteSpace($txtInstallDir.Text)) {
    $dlg.SelectedPath = $txtInstallDir.Text
  }
  if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK -and -not [string]::IsNullOrWhiteSpace($dlg.SelectedPath)) {
    $txtInstallDir.Text = $dlg.SelectedPath
  }
  $dlg.Dispose()
})
$setupPanel.Controls.Add($btnBrowseDir)

$chkDesktopShortcut = New-Object System.Windows.Forms.CheckBox
$chkDesktopShortcut.Text = 'Create Desktop shortcut'
$chkDesktopShortcut.Checked = $true
$chkDesktopShortcut.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkDesktopShortcut.ForeColor = $textMuted
$chkDesktopShortcut.Location = New-Object System.Drawing.Point(24, 244)
$chkDesktopShortcut.AutoSize = $true
$setupPanel.Controls.Add($chkDesktopShortcut)

$chkLaunchAfter = New-Object System.Windows.Forms.CheckBox
$chkLaunchAfter.Text = 'Launch VEXORA Studio by TRGVC after install'
$chkLaunchAfter.Checked = $true
$chkLaunchAfter.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkLaunchAfter.ForeColor = $textMuted
$chkLaunchAfter.Location = New-Object System.Drawing.Point(224, 244)
$chkLaunchAfter.AutoSize = $true
$setupPanel.Controls.Add($chkLaunchAfter)

$btnCancelSetup = New-Object System.Windows.Forms.Button
$btnCancelSetup.Text = 'Cancel'
$btnCancelSetup.Location = New-Object System.Drawing.Point(24, 290)
$btnCancelSetup.Size = New-Object System.Drawing.Size(96, 36)
$btnCancelSetup.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnCancelSetup.BackColor = $surfaceDark
$btnCancelSetup.ForeColor = $textMuted
$btnCancelSetup.FlatAppearance.BorderColor = $borderCol
$btnCancelSetup.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnCancelSetup.Add_Click({
  $script:installExitCode = 0
  $form.Close()
})
$setupPanel.Controls.Add($btnCancelSetup)

$btnStartInstall = New-Object System.Windows.Forms.Button
$btnStartInstall.Text = 'Install VEXORA Studio by TRGVC'
$btnStartInstall.Location = New-Object System.Drawing.Point(312, 290)
$btnStartInstall.Size = New-Object System.Drawing.Size(224, 36)
$btnStartInstall.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnStartInstall.BackColor = $accentCyan
$btnStartInstall.ForeColor = [System.Drawing.Color]::White
$btnStartInstall.FlatAppearance.BorderSize = 0
$btnStartInstall.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Bold)
$setupPanel.Controls.Add($btnStartInstall)

# ==============================================================================
# STEP 2: Live Installation Progress Panel
# ==============================================================================
$progressPanel = New-Object System.Windows.Forms.Panel
$progressPanel.Location = New-Object System.Drawing.Point(0, 74)
$progressPanel.Size = New-Object System.Drawing.Size(560, 350)
$progressPanel.BackColor = $bgDark
$progressPanel.Visible = $false
$form.Controls.Add($progressPanel)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Text = 'Preparing VEXORA Studio by TRGVC installation...'
$lblStatus.Font = New-Object System.Drawing.Font('Segoe UI', 9.5, [System.Drawing.FontStyle]::Regular)
$lblStatus.ForeColor = $accentCyan
$lblStatus.Location = New-Object System.Drawing.Point(24, 12)
$lblStatus.Size = New-Object System.Drawing.Size(428, 22)
$progressPanel.Controls.Add($lblStatus)

$lblPct = New-Object System.Windows.Forms.Label
$lblPct.Text = '5%'
$lblPct.Font = New-Object System.Drawing.Font('Consolas', 9.5, [System.Drawing.FontStyle]::Bold)
$lblPct.ForeColor = $textPrimary
$lblPct.Location = New-Object System.Drawing.Point(478, 12)
$lblPct.Size = New-Object System.Drawing.Size(58, 22)
$lblPct.TextAlign = [System.Drawing.ContentAlignment]::TopRight
$progressPanel.Controls.Add($lblPct)

$trackPanel = New-Object System.Windows.Forms.Panel
$trackPanel.Location = New-Object System.Drawing.Point(24, 40)
$trackPanel.Size = New-Object System.Drawing.Size(512, 12)
$trackPanel.BackColor = $surfaceDark
$trackPanel.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$progressPanel.Controls.Add($trackPanel)

$fillPanel = New-Object System.Windows.Forms.Panel
$fillPanel.Location = New-Object System.Drawing.Point(0, 0)
$fillPanel.Size = New-Object System.Drawing.Size(24, 10)
$fillPanel.BackColor = $accentCyan
$trackPanel.Controls.Add($fillPanel)

$txtLog = New-Object System.Windows.Forms.TextBox
$txtLog.Location = New-Object System.Drawing.Point(24, 64)
$txtLog.Size = New-Object System.Drawing.Size(512, 210)
$txtLog.Multiline = $true
$txtLog.ReadOnly = $true
$txtLog.ScrollBars = [System.Windows.Forms.ScrollBars]::Vertical
$txtLog.BackColor = $surfaceDark
$txtLog.ForeColor = $textMuted
$txtLog.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$txtLog.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$progressPanel.Controls.Add($txtLog)

$lblFooter = New-Object System.Windows.Forms.Label
$lblFooter.Text = "Installing to: $InstallDir"
$lblFooter.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblFooter.ForeColor = $textMuted
$lblFooter.Location = New-Object System.Drawing.Point(24, 298)
$lblFooter.Size = New-Object System.Drawing.Size(390, 22)
$progressPanel.Controls.Add($lblFooter)

$btnAction = New-Object System.Windows.Forms.Button
$btnAction.Text = 'Installing...'
$btnAction.Enabled = $false
$btnAction.Location = New-Object System.Drawing.Point(426, 292)
$btnAction.Size = New-Object System.Drawing.Size(110, 32)
$btnAction.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnAction.BackColor = $surfaceDark
$btnAction.ForeColor = $textMuted
$btnAction.FlatAppearance.BorderColor = $borderCol
$btnAction.Add_Click({ $form.Close() })
$progressPanel.Controls.Add($btnAction)

$liveLogFile = Join-Path $env:TEMP ("vexora-install-live-" + $PID + ".log")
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

$pollTimer = New-Object System.Windows.Forms.Timer
$pollTimer.Interval = 250
$pollTimer.Add_Tick({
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

  if ($script:autoCloseCountdown -gt 0) {
    $script:autoCloseCountdown--
    if ($script:autoCloseCountdown -eq 0) {
      $pollTimer.Stop()
      $form.Close()
    }
    return
  }

  if ($script:childProc -and $script:childProc.HasExited) {
    $script:installExitCode = $script:childProc.ExitCode
    if ($script:installExitCode -eq 0) {
      Update-ProgressVisual 100
      $lblStatus.Text = 'VEXORA Studio by TRGVC installed and launching!'
      $lblStatus.ForeColor = $textOk
      $fillPanel.BackColor = $textOk
      $btnAction.Text = 'Done'
      $btnAction.Enabled = $true
      $btnAction.BackColor = $accentCyan
      $btnAction.ForeColor = $bgDark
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

$btnStartInstall.Add_Click({
  $enteredKey = Sanitize-SetupApiKey $txtApiKey.Text
  if (-not [string]::IsNullOrWhiteSpace($enteredKey)) {
    $lblLaterTip.Text = 'Verifying Gemini API key with Google...'
    $lblLaterTip.ForeColor = $textMuted
    $form.Refresh()
    $verify = Test-SetupGeminiKeyLive -CandidateKey $enteredKey
    if ($verify.Status -eq 'invalid') {
      $lblLaterTip.Text = $verify.Message
      $lblLaterTip.ForeColor = $textError
      return
    }
  }
  $txtApiKey.Text = ''

  $chosenDir = ($txtInstallDir.Text -replace '["\r\n\x00-\x1F\x7F]', '').Trim()
  if (-not [string]::IsNullOrWhiteSpace($chosenDir)) {
    $InstallDir = $chosenDir
  }
  $lblFooter.Text = "Installing to: $InstallDir"

  $setupPanel.Visible = $false
  $progressPanel.Visible = $true
  $form.AcceptButton = $null

  Set-Content -Path $liveLogFile -Value '' -Encoding UTF8

  $extraFlags = ''
  if (-not $chkDesktopShortcut.Checked) {
    $extraFlags += ' -NoDesktopShortcut'
  }
  if (-not $chkLaunchAfter.Checked) {
    $extraFlags += ' -SkipLaunch'
  }

  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$installScript`" -Unattended -InstallDir `"$InstallDir`" -LiveLogPath `"$liveLogFile`"$extraFlags"
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $false
  $psi.RedirectStandardError = $false
  # Pass optional Gemini API key strictly via child-process environment variable (never CLI args or logs)
  if (-not [string]::IsNullOrWhiteSpace($enteredKey)) {
    $psi.EnvironmentVariables['VEXORA_SETUP_GEMINI_KEY'] = $enteredKey
  } elseif ($psi.EnvironmentVariables.ContainsKey('VEXORA_SETUP_GEMINI_KEY')) {
    $psi.EnvironmentVariables.Remove('VEXORA_SETUP_GEMINI_KEY')
  }

  $script:childProc = [System.Diagnostics.Process]::Start($psi)
  $pollTimer.Start()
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

$form.AcceptButton = $btnStartInstall
[void]$form.ShowDialog()
exit $script:installExitCode
