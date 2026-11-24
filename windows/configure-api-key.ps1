param(
  [string]$InstallDir = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$EnvPath = Join-Path $InstallDir '.env'
$StopScript = Join-Path $PSScriptRoot 'stop.ps1'
$LaunchScript = Join-Path $PSScriptRoot 'launch.ps1'
$ApiKeyHelpUrl = 'https://aistudio.google.com/apikey'

function Sanitize-EnvSecret([string]$Raw) {
  if ([string]::IsNullOrWhiteSpace($Raw)) { return '' }
  # Strip BOM and line breaks / control chars so a pasted value can never inject extra .env lines
  $clean = ($Raw -replace '^\uFEFF', '' -replace '[\r\n\x00-\x1F\x7F]', '').Trim()
  # Strip surrounding quotes if user copied export GEMINI_API_KEY="..." or GEMINI_API_KEY="..." or "..."
  if ($clean -match '^(?:export\s+)?GEMINI_API_KEY\s*=\s*(.+)$') {
    $clean = $Matches[1].Trim()
  }
  $clean = $clean.Trim('"').Trim("'").Trim()
  return $clean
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
  return ($Key.Substring(0, 4) + '••••••' + $Key.Substring($Key.Length - 4))
}

function Save-GeminiKeyToDotEnv([string]$Path, [string]$KeyValue) {
  $clean = Sanitize-EnvSecret $KeyValue
  $escaped = $clean.Replace('\', '\\').Replace('"', '\"')
  $newLine = "GEMINI_API_KEY=`"$escaped`""

  $rawLines = @()
  if (Test-Path -LiteralPath $Path) {
    $rawText = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', ''
    $rawLines = $rawText -split "\r?\n"
  } else {
    $examplePath = Join-Path $InstallDir '.env.example'
    if (Test-Path -LiteralPath $examplePath) {
      $rawText = [System.IO.File]::ReadAllText($examplePath, [System.Text.Encoding]::UTF8) -replace '^\uFEFF', ''
      $rawLines = $rawText -split "\r?\n"
    }
  }

  # Strip BOMs and deduplicate ALL GEMINI_API_KEY lines so only one authoritative line remains
  $outLines = New-Object System.Collections.Generic.List[string]
  $inserted = $false
  foreach ($rawLine in $rawLines) {
    $cleanLine = ($rawLine -replace '^\uFEFF', '')
    if ($cleanLine -match '^\s*(?:export\s+)?GEMINI_API_KEY\s*=') {
      if (-not $inserted) {
        $outLines.Add($newLine)
        $inserted = $true
      }
    } else {
      $outLines.Add($cleanLine)
    }
  }
  if (-not $inserted) {
    $outLines.Add($newLine)
  }

  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllLines($Path, $outLines.ToArray(), $utf8NoBom)
}

function Restart-VexoraStudio {
  $port = if ($env:PORT) { $env:PORT } else { '3000' }
  $healthUrl = "http://localhost:$port/api/health"
  if (Test-Path -LiteralPath $StopScript) {
    try {
      & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $StopScript | Out-Null
    } catch {}
  }
  # Wait up to 5 seconds for previous server instance to actually close port before relaunching
  $stopDeadline = (Get-Date).AddSeconds(5)
  while ((Get-Date) -lt $stopDeadline) {
    try {
      $probe = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 1 -ErrorAction Stop
      if ($probe.StatusCode -eq 200) {
        Start-Sleep -Milliseconds 250
        continue
      }
    } catch {
      break
    }
  }
  if (Test-Path -LiteralPath $LaunchScript) {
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
  Write-Host 'VEXORA by TRGVC — Configure Gemini API Key' -ForegroundColor Cyan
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
    Write-Host '[OK] Saved to .env. Restarting VEXORA Studio...' -ForegroundColor Green
    Restart-VexoraStudio
  }
  exit 0
}

$bgDark      = [System.Drawing.Color]::FromArgb(11, 14, 22)
$surfaceDark = [System.Drawing.Color]::FromArgb(18, 22, 34)
$inputDark   = [System.Drawing.Color]::FromArgb(12, 16, 26)
$borderCol   = [System.Drawing.Color]::FromArgb(42, 54, 78)
$accentCyan  = [System.Drawing.Color]::FromArgb(0, 216, 255)
$textPrimary = [System.Drawing.Color]::FromArgb(245, 246, 250)
$textMuted   = [System.Drawing.Color]::FromArgb(152, 162, 184)
$textOk      = [System.Drawing.Color]::FromArgb(52, 211, 153)
$textWarn    = [System.Drawing.Color]::FromArgb(251, 191, 36)
$textDanger  = [System.Drawing.Color]::FromArgb(248, 113, 113)

$form = New-Object System.Windows.Forms.Form
$form.Text = 'VEXORA by TRGVC — Configure Gemini API Key'
$form.ClientSize = New-Object System.Drawing.Size(520, 326)
$form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.BackColor = $bgDark
$form.ForeColor = $textPrimary

$iconPath = Join-Path $InstallDir 'windows\vexora-trgvc.ico'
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
$lblDesc.Text = 'Enables AI Auto-Generate Lyrics inside VEXORA Studio. Saved locally in your private .env file and never shared.'
$lblDesc.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$lblDesc.ForeColor = $textMuted
$lblDesc.Location = New-Object System.Drawing.Point(24, 46)
$lblDesc.Size = New-Object System.Drawing.Size(472, 34)
$form.Controls.Add($lblDesc)

# Current status box
$statusPanel = New-Object System.Windows.Forms.Panel
$statusPanel.Location = New-Object System.Drawing.Point(24, 88)
$statusPanel.Size = New-Object System.Drawing.Size(472, 38)
$statusPanel.BackColor = $surfaceDark
$statusPanel.BorderStyle = [System.Windows.Forms.BorderStyle]::FixedSingle
$form.Controls.Add($statusPanel)

$lblStatus = New-Object System.Windows.Forms.Label
$lblStatus.Font = New-Object System.Drawing.Font('Consolas', 9)
$lblStatus.Location = New-Object System.Drawing.Point(12, 10)
$lblStatus.Size = New-Object System.Drawing.Size(448, 18)
$statusPanel.Controls.Add($lblStatus)

function Refresh-KeyStatusBanner {
  $currentKey = Read-ExistingGeminiKey $EnvPath
  if ($currentKey) {
    $lblStatus.Text = "Status: Active  (" + (Format-MaskedKey $currentKey) + ")"
    $lblStatus.ForeColor = $textOk
  } else {
    $lblStatus.Text = 'Status: Not configured (optional — offline studio works without a key)'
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
$chkRestart.Text = 'Restart VEXORA Studio automatically after saving'
$chkRestart.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$chkRestart.ForeColor = $textMuted
$chkRestart.Checked = $true
$chkRestart.Location = New-Object System.Drawing.Point(200, 198)
$chkRestart.AutoSize = $true
$form.Controls.Add($chkRestart)

$lblFeedback = New-Object System.Windows.Forms.Label
$lblFeedback.Text = "Saved location: $EnvPath"
$lblFeedback.Font = New-Object System.Drawing.Font('Segoe UI', 8)
$lblFeedback.ForeColor = $textMuted
$lblFeedback.Location = New-Object System.Drawing.Point(24, 232)
$lblFeedback.Size = New-Object System.Drawing.Size(472, 24)
$form.Controls.Add($lblFeedback)

# Footer buttons
$btnRemove = New-Object System.Windows.Forms.Button
$btnRemove.Text = 'Remove Key'
$btnRemove.Location = New-Object System.Drawing.Point(24, 272)
$btnRemove.Size = New-Object System.Drawing.Size(102, 32)
$btnRemove.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnRemove.BackColor = $surfaceDark
$btnRemove.ForeColor = $textDanger
$btnRemove.FlatAppearance.BorderColor = $borderCol
$btnRemove.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
$btnRemove.Add_Click({
  Save-GeminiKeyToDotEnv -Path $EnvPath -KeyValue ''
  $txtKey.Text = ''
  Refresh-KeyStatusBanner
  $lblFeedback.Text = 'Gemini API key cleared from .env.'
  $lblFeedback.ForeColor = $textWarn
  if ($chkRestart.Checked) {
    Restart-VexoraStudio
  }
})
$form.Controls.Add($btnRemove)

$btnClose = New-Object System.Windows.Forms.Button
$btnClose.Text = 'Close'
$btnClose.Location = New-Object System.Drawing.Point(240, 272)
$btnClose.Size = New-Object System.Drawing.Size(82, 32)
$btnClose.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnClose.BackColor = $surfaceDark
$btnClose.ForeColor = $textMuted
$btnClose.FlatAppearance.BorderColor = $borderCol
$btnClose.Font = New-Object System.Drawing.Font('Segoe UI', 9)
$btnClose.Add_Click({ $form.Close() })
$form.Controls.Add($btnClose)

$btnSave = New-Object System.Windows.Forms.Button
$btnSave.Text = 'Save & Apply'
$btnSave.Location = New-Object System.Drawing.Point(330, 272)
$btnSave.Size = New-Object System.Drawing.Size(166, 32)
$btnSave.FlatStyle = [System.Windows.Forms.FlatStyle]::Flat
$btnSave.BackColor = $accentCyan
$btnSave.ForeColor = $bgDark
$btnSave.FlatAppearance.BorderSize = 0
$btnSave.Font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold)
$btnSave.Add_Click({
  $clean = Sanitize-EnvSecret $txtKey.Text
  if ([string]::IsNullOrWhiteSpace($clean) -or (Is-PlaceholderKey $clean)) {
    $lblFeedback.Text = 'Please paste a valid Gemini API key first (or click Remove Key to clear).'
    $lblFeedback.ForeColor = $textWarn
    return
  }

  try {
    Save-GeminiKeyToDotEnv -Path $EnvPath -KeyValue $clean
    $txtKey.Text = ''
    Refresh-KeyStatusBanner
    if ($chkRestart.Checked) {
      $lblFeedback.Text = 'Saved! Restarting VEXORA Studio with your Gemini API key...'
      $lblFeedback.ForeColor = $textOk
      $form.Refresh()
      Restart-VexoraStudio
      Start-Sleep -Milliseconds 600
      $form.Close()
    } else {
      $lblFeedback.Text = 'Saved to .env! Restart VEXORA Studio whenever you are ready.'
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
