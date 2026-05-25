param(
  [switch]$Help
)

if ($Help) {
  Write-Host "Usage: powershell -ExecutionPolicy Bypass -File scripts/setup-gemini-env.ps1"
  Write-Host "Prompts for GEMINI_API_KEY without echoing it and writes ignored local .env."
  exit 0
}

$ErrorActionPreference = "Stop"
$envPath = Join-Path (Get-Location) ".env"
$examplePath = Join-Path (Get-Location) ".env.example"
$defaultModel = "gemini-3-flash-preview"

function Convert-SecureStringToPlainText([Security.SecureString]$secure) {
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
  }
  finally {
    if ($bstr -ne [IntPtr]::Zero) {
      [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
  }
}

function Redact-Key([string]$value) {
  if ([string]::IsNullOrWhiteSpace($value)) { return "<empty>" }
  if ($value.Length -le 8) { return "<redacted>" }
  return ($value.Substring(0, 4) + "..." + $value.Substring($value.Length - 4))
}

function Set-EnvValue([string]$text, [string]$key, [string]$value) {
  $cleanValue = $value -replace '[\r\n]', ''
  $line = '{0}={1}' -f $key, $cleanValue
  $lines = New-Object System.Collections.Generic.List[string]
  if ($text.Length -gt 0) {
    foreach ($current in ($text -split '\r?\n')) { $lines.Add($current) }
  }

  $updated = $false
  for ($i = 0; $i -lt $lines.Count; $i++) {
    if (-not $updated -and $lines[$i].StartsWith("$key=")) {
      $lines[$i] = $line
      $updated = $true
    }
  }
  if (-not $updated) { $lines.Add($line) }

  while ($lines.Count -gt 0 -and $lines[$lines.Count - 1] -eq "") {
    $lines.RemoveAt($lines.Count - 1)
  }
  return (($lines -join "`n") + "`n")
}

$secureKey = Read-Host "Paste rotated GEMINI_API_KEY (hidden, not printed)" -AsSecureString
$key = Convert-SecureStringToPlainText $secureKey

if ([string]::IsNullOrWhiteSpace($key)) {
  throw "GEMINI_API_KEY is empty."
}
if ($key -match "replace-with|your-|example|placeholder") {
  throw "GEMINI_API_KEY still looks like a placeholder."
}
if ($key -notmatch "^AIza[0-9A-Za-z_-]{20,}$") {
  Write-Warning "Key does not match the usual Gemini API key prefix/pattern; writing it anyway for verification."
}

if (Test-Path $envPath) {
  $envText = Get-Content -Raw -Encoding UTF8 $envPath
}
elseif (Test-Path $examplePath) {
  $envText = Get-Content -Raw -Encoding UTF8 $examplePath
}
else {
  $envText = "PORT=8200`nGEMINI_MODEL=$defaultModel`n"
}

$envText = Set-EnvValue $envText "GEMINI_API_KEY" $key
$envText = Set-EnvValue $envText "GEMINI_MODEL" $defaultModel
Set-Content -Path $envPath -Value $envText -Encoding UTF8 -NoNewline

Write-Host ("ok: wrote .env with GEMINI_API_KEY=" + (Redact-Key $key) + " and GEMINI_MODEL=$defaultModel")
Write-Host "next: npm run check:gemini"
