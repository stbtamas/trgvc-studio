param(
  [string]$InstallDir = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
if ((Split-Path -Leaf $InstallDir).ToLowerInvariant() -eq 'resources') {
  $InstallDir = Split-Path -Parent $InstallDir
}
# Always store user .env in writable %APPDATA% so installing into C:\Program Files never hits Access Denied
$ConfigDir = if ($env:APPDATA) {
  Join-Path $env:APPDATA 'VEXORA Studio by TRGVC'
} else {
  $InstallDir
}
New-Item -ItemType Directory -Path $ConfigDir -Force | Out-Null
$EnvPath = Join-Path $ConfigDir '.env'
$EnvLocalPath = Join-Path $ConfigDir '.env.local'
$LegacyInstallEnvPath = Join-Path $InstallDir '.env'
$StopScript = Join-Path $PSScriptRoot 'stop.ps1'
$LaunchScript = Join-Path $PSScriptRoot 'launch.ps1'
$ApiKeyHelpUrl = 'https://aistudio.google.com/apikey'

function Sanitize-EnvSecret([string]$Raw) {
  if ([string]::IsNullOrWhiteSpace($Raw)) { return '' }
  # Strip BOM, invisible zero-width Unicode chars, and line breaks / control chars so a pasted value can never inject extra .env lines
  $clean = ($Raw -replace '[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]', '' -replace '[\r\n\x00-\x1F\x7F]', '' -replace '\u00A0', ' ').Trim()
  if ($clean -match '[\u2022*]') { return '' }
  # Strip surrounding quotes / prefixes if user copied export GEMINI_API_KEY="..." or Bearer ... or "..."
  if ($clean -match '^(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|API_KEY)\s*=\s*(.+)$') {
    $clean = $Matches[1].Trim()
  }
  $clean = ($clean -replace '^Bearer\s+', '').Trim()
  $clean = $clean.Trim('"', "'", '`', [char]0x201C, [char]0x201D, [char]0x2018, [char]0x2019, ',', ';')
  $clean = ($clean -replace '\s+', '')
  return $clean
}

function Test-GeminiApiKeyLive([string]$CandidateKey) {
  $clean = Sanitize-EnvSecret $CandidateKey
  if ([string]::IsNullOrWhiteSpace($clean)) {
    return @{ Status = 'invalid'; Message = 'Key is empty or contains masked characters.' }
  }
  if ($clean.Length -ge 60 -and ($clean.Length % 2 -eq 0) -and ($clean.Substring(0, $clean.Length / 2) -eq $clean.Substring($clean.Length / 2))) {
    return @{ Status = 'invalid'; Message = "Key appears pasted twice ($($clean.Length) chars). Clear the box and paste once." }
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
      $prefixHint = if (-not $clean.StartsWith('AIza')) { " Keys from aistudio.google.com/apikey normally start with 'AIza' (yours starts with '$($clean.Substring(0, [Math]::Min(4, $clean.Length)))')." } else { '' }
      return @{ Status = 'invalid'; Message = "Google rejected this key (API_KEY_INVALID, $($clean.Length) chars).$prefixHint Check aistudio.google.com/apikey for a valid unrestricted key." }
    }
    if ($statusCode -eq 403 -or $bodyText -match 'PERMISSION_DENIED') {
      return @{ Status = 'invalid'; Message = 'Google denied access (PERMISSION_DENIED). Ensure Generative Language API is enabled and remove HTTP-referrer restrictions.' }
    }
    return @{ Status = 'offline'; Message = 'Could not reach Google to test right now (offline/firewall); key can still be saved.' }
  }
}

function Is-PlaceholderKey([string]$Val) {
  if ([string]::IsNullOrWhiteSpace($Val)) { return $true }
  $upper = $Val.Trim().ToUpperInvariant()
  return ($upper -eq 'MY_GEMINI_API_KEY' -or $upper -eq 'YOUR_GEMINI_API_KEY' -or $upper -eq 'YOUR_API_KEY' -or $upper -eq 'REPLACE_ME')
}

function Read-ExistingGeminiKey([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return '' }
  $foundKey = ''
  try {
    $rawText = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    $rawText = $rawText -replace '^\uFEFF', ''
    $lines = $rawText -split "\r?\n"
    foreach ($line in $lines) {
      $t = ($line -replace '^\uFEFF', '').Trim()
      if (-not $t -or $t.StartsWith('#')) { continue }
      $t = $t -replace '^export\s+', ''
      $eq = $t.IndexOf('=')
      if ($eq -le 0) { continue }
      $k = ($t.Substring(0, $eq) -replace '^\uFEFF', '').Trim()
      if ($k -eq 'GEMINI_API_KEY') {
        $v = Sanitize-EnvSecret ($t.Substring($eq + 1))
        if (-not (Is-PlaceholderKey $v)) {
          $foundKey = $v
        }
      }
    }
  } catch {}
  return $foundKey
}

function Format-MaskedKey([string]$Key) {
  if ([string]::IsNullOrWhiteSpace($Key)) { return '' }
  if ($Key.Length -le 8) { return ('*' * $Key.Length) }
  return ($Key.Substring(0, 4) + '******' + $Key.Substring($Key.Length - 4))
}

function Write-GeminiKeyLineToFile([string]$Path, [string]$NewLine, [bool]$CreateFromExample) {
  $rawLines = @()
  if (Test-Path -LiteralPath $Path) {
    $rawText = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', ''
    $rawLines = $rawText -split "\r?\n"
  } elseif ($CreateFromExample) {
    $exampleCandidates = @(
      (Join-Path $InstallDir 'resources\.env.example'),
      (Join-Path $InstallDir '.env.example')
    )
    foreach ($examplePath in $exampleCandidates) {
      if (Test-Path -LiteralPath $examplePath) {
        $rawText = [System.IO.File]::ReadAllText($examplePath, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', ''
        $rawLines = $rawText -split "\r?\n"
        break
      }
    }
  } else {
    return
  }

  # Strip BOMs and deduplicate ALL GEMINI_API_KEY lines so only one authoritative line remains
  $outLines = New-Object System.Collections.Generic.List[string]
  $inserted = $false
  foreach ($rawLine in $rawLines) {
    $cleanLine = ($rawLine -replace '^\uFEFF', '')
    if ($cleanLine -match '^\s*(?:export\s+)?GEMINI_API_KEY\s*=') {
      if (-not $inserted) {
        $outLines.Add($NewLine)
        $inserted = $true
      }
    } else {
      $outLines.Add($cleanLine)
    }
  }
  if (-not $inserted -and $CreateFromExample) {
    $outLines.Add($NewLine)
  }

  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllLines($Path, $outLines.ToArray(), $utf8NoBom)
}

function Save-GeminiKeyToDotEnv([string]$Path, [string]$KeyValue) {
  $clean = Sanitize-EnvSecret $KeyValue
  $escaped = $clean.Replace('\', '\\').Replace('"', '\"')
  $newLine = "GEMINI_API_KEY=`"$escaped`""
  Write-GeminiKeyLineToFile -Path $Path -NewLine $newLine -CreateFromExample $true
  # Keep .env.local in sync if present so an older .env.local can never shadow .env
  if (Test-Path -LiteralPath $EnvLocalPath) {
    Write-GeminiKeyLineToFile -Path $EnvLocalPath -NewLine $newLine -CreateFromExample $false
  }
  # Also keep legacy install folder .env in sync if it still exists on disk
  $legacyEnv = Join-Path $env:LOCALAPPDATA 'Programs\VEXORA-TRGVC\.env'
  if ((Test-Path -LiteralPath $legacyEnv) -and ($legacyEnv -ne $Path)) {
    try { Write-GeminiKeyLineToFile -Path $legacyEnv -NewLine $newLine -CreateFromExample $false } catch {}
  }
}

function Restart-VexoraStudio {
  $nativeExe = Join-Path $InstallDir 'VEXORA Studio by TRGVC.exe'
  if (Test-Path -LiteralPath $StopScript) {
    try {
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $StopScript | Out-Null
    } catch {}
  }
  $stopDeadline = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $stopDeadline) {
    $stillRunning = Get-Process -Name 'VEXORA Studio by TRGVC' -ErrorAction SilentlyContinue
    if (-not $stillRunning) { break }
    Start-Sleep -Milliseconds 250
  }
  if (Test-Path -LiteralPath $nativeExe) {
    Start-Process -FilePath $nativeExe -WorkingDirectory $InstallDir | Out-Null
  } elseif (Test-Path -LiteralPath $LaunchScript) {
    Start-Process -FilePath 'powershell.exe' -ArgumentList @(
      '-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass',
      '-File', "`"$LaunchScript`""
    ) -WorkingDirectory $InstallDir -WindowStyle Hidden | Out-Null
  }
}

# Fallback to interactive console mode if Windows Forms is unavailable
try {
  Add-Type -AssemblyName System.Windows.Forms
  Add-Type -AssemblyName System.Drawing
  [System.Windows.Forms.Application]::EnableVisualStyles()
} catch {
  $existing = Read-ExistingGeminiKey $EnvPath
  Write-Host 'VEXORA Studio by TRGVC - Configure Gemini API Key' -ForegroundColor Cyan
  if ($existing) {
    Write-Host ("Current key: " + (Format-MaskedKey $existing)) -ForegroundColor Green
  } else {
    Write-Host 'Current status: Not configured' -ForegroundColor Yellow
  }
  Write-Host "Get a key at: $ApiKeyHelpUrl" -ForegroundColor Gray
  $sec = Read-Host 'Paste Gemini API key (leave blank to cancel)' -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try {
    $plain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
  $clean = Sanitize-EnvSecret $plain
  if ($clean) {
    Save-GeminiKeyToDotEnv -Path $EnvPath -KeyValue $clean
    Write-Host '[OK] Saved to .env. Restarting VEXORA Studio by TRGVC...' -ForegroundColor Green
    Restart-VexoraStudio
  }
  exit 0
}

$bgDark      = [System.Drawing.Color]::FromArgb(24, 24, 24)
$surfaceDark = [System.Drawing.Color]::FromArgb(31, 31, 31)
$inputDark   = [System.Drawing.Color]::FromArgb(37, 37, 37)
$borderCol   = [System.Drawing.Color]::FromArgb(58, 58, 58)
$accentCyan  = [System.Drawing.Color]::FromArgb(38, 128, 235)
$textPrimary = [System.Drawing.Color]::FromArgb(235, 235, 235)
$textMuted   = [System.Drawing.Color]::FromArgb(150, 150, 150)
$textOk      = [System.Drawing.Color]::FromArgb(52, 211, 153)
$textWarn    = [System.Drawing.Color]::FromArgb(251, 191, 36)
$textDanger  = [System.Drawing.Color]::FromArgb(248, 113, 113)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'VEXORA Studio by TRGVC - Configure Gemini API Key'
$form.ClientSize = New-Object System.Drawing.Size(540, 344)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.BackColor = $bgDark
$form.ForeColor = $textPrimary

$iconPath = Join-Path $PSScriptRoot 'vexora-studio-by-trgvc.ico'
if (-not (Test-Path -LiteralPath $iconPath)) {
  $iconPath = Join-Path $InstallDir 'windows\vexora-studio-by-trgvc.ico'
}
if (-not (Test-Path -LiteralPath $iconPath)) {
  $iconPath = Join-Path $InstallDir 'windows\vexora-trgvc.ico'
}
if (Test-Path -LiteralPath $iconPath) {
  try { $form.Icon = New-Object System.Drawing.Icon($iconPath) } catch {}
}

$lblTitle = New-Object System.Windows.Forms.Label
$lblTitle.Text = 'Gemini API Key Setup'
$lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 13, [System.Drawing.FontStyle]::Bold)
$lblTitle.ForeColor = $textPrimary
$lblTitle.Location = New-Object System.Drawing.Point(24, 18)
$lblTitle.AutoSize = $true
$form.Controls.Add($lblTitle)

$lblDesc = New-Object System.Windows.Forms.Label
$lblDesc.Text = 'Enables AI Auto-Generate Lyrics & AI Creative Studio inside VEXORA Studio by TRGVC. Saved privately in your user AppData folder and applied immediately.'
$lblDesc.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$lblDesc.ForeColor = $textMuted
$lblDesc.Location = New-Object System.Drawing.Point(24, 46)
$lblDesc.Size = New-Object System.Drawing.Size(492, 34)
$form.Controls.Add($lblDesc)

# Current status box
$statusPanel = New-Object System.Windows.Forms.Panel
$statusPanel.Location = New-Object System.Drawing.Point(24, 88)
$statusPanel.Size = New-Object System.Drawing.Size(492, 44)
$statusPanel.BackColor = $surfaceDark
$statusPanel.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$form.Controls.Add($statusPanel)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Font = New-Object System.Drawing.Font('Consolas', 8.5)
$lblStatus.Location = New-Object System.Drawing.Point(10, 6)
$lblStatus.Size = New-Object System.Drawing.Size(470, 32)
$statusPanel.Controls.Add($lblStatus)

function Refresh-KeyStatusBanner {
  $currentKey = Read-ExistingGeminiKey $EnvLocalPath
  $keySrc = 'AppData .env.local'
  if (-not $currentKey) {
    $currentKey = Read-ExistingGeminiKey $EnvPath
    $keySrc = 'AppData .env'
  }
  if (-not $currentKey -and (Test-Path -LiteralPath $LegacyInstallEnvPath)) {
    $currentKey = Read-ExistingGeminiKey $LegacyInstallEnvPath
    $keySrc = 'Install .env'
  }
  if (-not $currentKey) {
    $userEnvKey = Sanitize-EnvSecret ([Environment]::GetEnvironmentVariable('GEMINI_API_KEY', 'User'))
    if (-not [string]::IsNullOrWhiteSpace($userEnvKey) -and -not (Is-PlaceholderKey $userEnvKey)) {
      $currentKey = $userEnvKey
      $keySrc = 'Windows User env'
    }
  }
  if ($currentKey) {
    $lblStatus.Text = "Status: Active (" + (Format-MaskedKey $currentKey) + " | $($currentKey.Length) chars | $keySrc)"
    $lblStatus.ForeColor = $textOk
  } else {
    $lblStatus.Text = 'Status: Not configured (optional - offline studio works without a key)'
    $lblStatus.ForeColor = $textWarn
  }
}
Refresh-KeyStatusBanner

# Key input label + Get Key link
$lblInput = New-Object System.Windows.Forms.Label
$lblInput.Text = 'Paste your Gemini API Key:'
$lblInput.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$lblInput.ForeColor = $textPrimary
$lblInput.Location = New-Object System.Drawing.Point(24, 142)
$lblInput.AutoSize = $true
$form.Controls.Add($lblInput)

$lnkGetKey = New-Object System.Windows.Forms.LinkLabel
$lnkGetKey.Text = 'Get a free key at Google AI Studio'
$lnkGetKey.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$lnkGetKey.LinkColor = $accentCyan
$lnkGetKey.ActiveLinkColor = $textPrimary
$lnkGetKey.VisitedLinkColor = $accentCyan
$lnkGetKey.Location = New-Object System.Drawing.Point(296, 143)
$lnkGetKey.Size = New-Object System.Drawing.Size(200, 18)
$lnkGetKey.TextAlign = [System.Drawing.ContentAlignment]::TopRight
$lnkGetKey.Add_LinkClicked({
  try { Start-Process $ApiKeyHelpUrl } catch {}
})
$form.Controls.Add($lnkGetKey)

$txtKey = New-Object System.Windows.Forms.TextBox
$txtKey.Location = New-Object System.Drawing.Point(24, 166)
$txtKey.Size = New-Object System.Drawing.Size(392, 26)
$txtKey.BackColor = $inputDark
$txtKey.ForeColor = $textPrimary
$txtKey.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$txtKey.Font = New-Object System.Drawing.Font('Consolas', 10)
$txtKey.UseSystemPasswordChar = $true
$form.Controls.Add($txtKey)

$btnPaste = New-Object System.Windows.Forms.Button
$btnPaste.Text = 'Paste'
$btnPaste.Location = New-Object System.Drawing.Point(424, 165)
$btnPaste.Size = New-Object System.Drawing.Size(72, 27)
$btnPaste.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnPaste.BackColor = $surfaceDark
$btnPaste.ForeColor = $textPrimary
$btnPaste.FlatAppearance.BorderColor = $borderCol
$btnPaste.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnPaste.Add_Click({
  try {
    if ([System.Windows.Forms.Clipboard]::ContainsText()) {
      $txtKey.Text = Sanitize-EnvSecret ([System.Windows.Forms.Clipboard]::GetText())
      $txtKey.SelectionStart = $txtKey.TextLength
    }
  } catch {}
})
$form.Controls.Add($btnPaste)

$chkShow = New-Object System.Windows.Forms.CheckBox
$chkShow.Text = 'Show key characters'
$chkShow.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkShow.ForeColor = $textMuted
$chkShow.Location = New-Object System.Drawing.Point(24, 198)
$chkShow.AutoSize = $true
$chkShow.Add_CheckedChanged({
  $txtKey.UseSystemPasswordChar = -not $chkShow.Checked
})
$form.Controls.Add($chkShow)

$chkRestart = New-Object System.Windows.Forms.CheckBox
$chkRestart.Text = 'Restart VEXORA Studio after saving (optional - applies live)'
$chkRestart.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkRestart.ForeColor = $textMuted
$chkRestart.Checked = $false
$chkRestart.Location = New-Object System.Drawing.Point(190, 206)
$chkRestart.AutoSize = $true
$form.Controls.Add($chkRestart)

$lblFeedback = New-Object System.Windows.Forms.Label
$lblFeedback.Text = "Saved location: $EnvPath"
$lblFeedback.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblFeedback.ForeColor = $textMuted
$lblFeedback.Location = New-Object System.Drawing.Point(24, 234)
$lblFeedback.Size = New-Object System.Drawing.Size(492, 42)
$form.Controls.Add($lblFeedback)

# Footer buttons
$btnRemove = New-Object System.Windows.Forms.Button
$btnRemove.Text = 'Remove Key'
$btnRemove.Location = New-Object System.Drawing.Point(24, 286)
$btnRemove.Size = New-Object System.Drawing.Size(96, 32)
$btnRemove.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnRemove.BackColor = $surfaceDark
$btnRemove.ForeColor = $textDanger
$btnRemove.FlatAppearance.BorderColor = $borderCol
$btnRemove.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnRemove.Add_Click({
  Save-GeminiKeyToDotEnv -Path $EnvPath -KeyValue ''
  $txtKey.Text = ''
  Refresh-KeyStatusBanner
  $lblFeedback.Text = 'Gemini API key cleared from AppData .env.'
  $lblFeedback.ForeColor = $textWarn
  if ($chkRestart.Checked) {
    Restart-VexoraStudio
  }
})
$form.Controls.Add($btnRemove)

$btnTest = New-Object System.Windows.Forms.Button
$btnTest.Text = 'Test Key'
$btnTest.Location = New-Object System.Drawing.Point(128, 286)
$btnTest.Size = New-Object System.Drawing.Size(86, 32)
$btnTest.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnTest.BackColor = $surfaceDark
$btnTest.ForeColor = $accentCyan
$btnTest.FlatAppearance.BorderColor = $borderCol
$btnTest.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnTest.Add_Click({
  $candidate = Sanitize-EnvSecret $txtKey.Text
  if ([string]::IsNullOrWhiteSpace($candidate)) {
    $candidate = Read-ExistingGeminiKey $EnvLocalPath
    if (-not $candidate) { $candidate = Read-ExistingGeminiKey $EnvPath }
  }
  if ([string]::IsNullOrWhiteSpace($candidate)) {
    $lblFeedback.Text = 'Paste a Gemini API key above (or save one first) to test it.'
    $lblFeedback.ForeColor = $textWarn
    return
  }
  $lblFeedback.Text = 'Testing key with Google Gemini API...'
  $lblFeedback.ForeColor = $textMuted
  $form.Refresh()
  $check = Test-GeminiApiKeyLive -CandidateKey $candidate
  $lblFeedback.Text = $check.Message
  if ($check.Status -eq 'valid') {
    $lblFeedback.ForeColor = $textOk
  } elseif ($check.Status -eq 'invalid') {
    $lblFeedback.ForeColor = $textDanger
  } else {
    $lblFeedback.ForeColor = $textWarn
  }
})
$form.Controls.Add($btnTest)

$btnClose = New-Object System.Windows.Forms.Button
$btnClose.Text = 'Close'
$btnClose.Location = New-Object System.Drawing.Point(258, 286)
$btnClose.Size = New-Object System.Drawing.Size(78, 32)
$btnClose.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnClose.BackColor = $surfaceDark
$btnClose.ForeColor = $textMuted
$btnClose.FlatAppearance.BorderColor = $borderCol
$btnClose.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnClose.Add_Click({ $form.Close() })
$form.Controls.Add($btnClose)

$btnSave = New-Object System.Windows.Forms.Button
$btnSave.Text = 'Save && Apply'
$btnSave.Location = New-Object System.Drawing.Point(344, 286)
$btnSave.Size = New-Object System.Drawing.Size(172, 32)
$btnSave.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnSave.BackColor = $accentCyan
$btnSave.ForeColor = [System.Drawing.Color]::White
$btnSave.FlatAppearance.BorderSize = 0
$btnSave.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$btnSave.Add_Click({
  $clean = Sanitize-EnvSecret $txtKey.Text
  if ([string]::IsNullOrWhiteSpace($clean) -or (Is-PlaceholderKey $clean)) {
    $lblFeedback.Text = 'Please paste a valid Gemini API key first (or click Remove Key to clear).'
    $lblFeedback.ForeColor = $textWarn
    return
  }

  $lblFeedback.Text = 'Verifying key with Google Gemini API...'
  $lblFeedback.ForeColor = $textMuted
  $form.Refresh()
  $verify = Test-GeminiApiKeyLive -CandidateKey $clean
  if ($verify.Status -eq 'invalid') {
    $lblFeedback.Text = $verify.Message
    $lblFeedback.ForeColor = $textDanger
    return
  }

  try {
    Save-GeminiKeyToDotEnv -Path $EnvPath -KeyValue $clean
    $txtKey.Text = ''
    Refresh-KeyStatusBanner
    if ($chkRestart.Checked) {
      $lblFeedback.Text = "$($verify.Message) Restarting VEXORA Studio..."
      $lblFeedback.ForeColor = $textOk
      $form.Refresh()
      Restart-VexoraStudio
      Start-Sleep -Milliseconds 600
      $form.Close()
    } else {
      $lblFeedback.Text = "$($verify.Message) Saved to .env!"
      $lblFeedback.ForeColor = $textOk
    }
  } catch {
    $lblFeedback.Text = "Could not save .env: $($_.Exception.Message)"
    $lblFeedback.ForeColor = $textDanger
  }
})
$form.Controls.Add($btnSave)

$form.AcceptButton = $btnSave
$form.CancelButton = $btnClose
[void]$form.ShowDialog()
