# SPDX-License-Identifier: AGPL-3.0-or-later
# Startet alles, was Enki fuer ChatGPT braucht: Docker Desktop, den Server-Container
# und den ngrok-Tunnel zur festen Domain. Prueft danach mit dem Rauchtest.
#
#   start-enki.ps1           starten (ohne Neubau)
#   start-enki.ps1 -Build    nach Code-Aenderungen: Image neu bauen und starten
#   start-enki.ps1 -Stop     Tunnel und Container beenden
#
# Betriebsordner: Liegt unter %USERPROFILE%\enki-server eine compose.yaml samt .env
# (Elite Desk), laeuft der Container von dort. Nur dessen .env traegt das Secret, das im
# ChatGPT-Plugin eingetragen ist. Gebaut wird weiter hier im Projekt; das Image heisst in
# beiden Ordnern enki-allaboutyou-server:latest. Anderer Ort: -RunDir <Pfad>.
#
# Bewusst nur ASCII in diesem Skript: Windows PowerShell 5.1 liest Dateien ohne BOM
# als ANSI und wuerde Umlaute verstuemmeln.
param(
    [switch]$Build,
    [switch]$Stop,
    [string]$Domain = "",
    [string]$RunDir = ""
)

$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root

# Beim Start per Doppelklick fehlen oft frisch installierte Programme im PATH.
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
            [Environment]::GetEnvironmentVariable("Path", "User")

# Betriebsordner bestimmen; ohne ihn laeuft alles im Projekt wie bisher.
if (-not $RunDir) {
    $candidate = Join-Path $env:USERPROFILE "enki-server"
    if (Test-Path -LiteralPath (Join-Path $candidate "compose.yaml")) { $RunDir = $candidate }
}
if ($RunDir -and ((Resolve-Path -LiteralPath $RunDir).Path -eq (Resolve-Path -LiteralPath $root).Path)) { $RunDir = "" }
$runAt = $(if ($RunDir) { $RunDir } else { $root })
# docker compose immer im Betriebsordner, ausser beim Bauen.
function Dc { Push-Location -LiteralPath $runAt; try { docker compose @args } finally { Pop-Location } }

function Step($text) { Write-Host ""; Write-Host "== $text" -ForegroundColor Cyan }
function Ok($text)   { Write-Host "   OK  $text" -ForegroundColor Green }
function Fail($text) { Write-Host "   FEHLER  $text" -ForegroundColor Red }

# Domain aus .env (ENKI_NGROK_DOMAIN), sonst Vorgabe. Das Secret wird nie ausgegeben.
if (-not $Domain) {
    $Domain = "lionel-merest-tamar.ngrok-free.dev"
    if (Test-Path -LiteralPath (Join-Path $runAt ".env")) {
        $line = Get-Content -LiteralPath (Join-Path $runAt ".env") | Where-Object { $_ -match '^\s*ENKI_NGROK_DOMAIN\s*=' } | Select-Object -First 1
        if ($line) { $Domain = ($line -split "=", 2)[1].Trim() }
    }
}
$Domain = $Domain -replace '^https?://', '' -replace '/+$', ''
$health = "https://$Domain/healthz"

function Test-Tunnel {
    try {
        $r = Invoke-WebRequest -Uri $health -Headers @{ "ngrok-skip-browser-warning" = "1" } -TimeoutSec 10 -UseBasicParsing
        return ($r.StatusCode -eq 200)
    } catch { return $false }
}

# ---------------------------------------------------------------- Stoppen
if ($Stop) {
    Step "Enki wird beendet"
    $tunnels = Get-Process ngrok -ErrorAction SilentlyContinue
    if ($tunnels) { $tunnels | Stop-Process -Force; Ok "Tunnel beendet" } else { Ok "kein Tunnel aktiv" }
    Dc down 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { Ok "Container beendet" } else { Fail "docker compose down meldet Exit $LASTEXITCODE" }
    exit 0
}

# ---------------------------------------------------------------- Vorbedingungen
Step "Vorbedingungen"
if (-not (Test-Path -LiteralPath (Join-Path $runAt ".env"))) {
    Fail ".env fehlt in $runAt. Bitte nach README anlegen (ENKI_URL_SECRET), dann erneut starten."
    exit 1
}
Ok ".env vorhanden"
if ($RunDir) { Ok "Betriebsordner: $RunDir" }
if (-not (Get-Command ngrok -ErrorAction SilentlyContinue)) { Fail "ngrok nicht gefunden"; exit 1 }
Ok "ngrok gefunden"

# ---------------------------------------------------------------- Docker
Step "Docker"
docker info 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    $desktop = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
    if (-not (Test-Path -LiteralPath $desktop)) { Fail "Docker Desktop nicht gefunden: $desktop"; exit 1 }
    Write-Host "   Docker Desktop wird gestartet ..."
    Start-Process -FilePath $desktop
    $deadline = (Get-Date).AddSeconds(180)
    do {
        Start-Sleep -Seconds 3
        docker info 2>&1 | Out-Null
    } while ($LASTEXITCODE -ne 0 -and (Get-Date) -lt $deadline)
    if ($LASTEXITCODE -ne 0) { Fail "Docker-Engine nach 3 Minuten nicht bereit"; exit 1 }
}
Ok "Docker-Engine laeuft"

# ---------------------------------------------------------------- Container
Step ($(if ($Build) { "Container neu bauen und starten" } else { "Container starten" }))
if ($RunDir) {
    # Ein Container aus dem Projektordner wuerde Port 8000 belegen und das falsche Secret tragen.
    docker compose stop 2>&1 | Out-Null
    if ($Build) {
        docker compose build server 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) { Fail "docker compose build fehlgeschlagen (Exit $LASTEXITCODE)"; exit 1 }
        Dc up -d --force-recreate server 2>&1 | Out-Null
    } else { Dc up -d server 2>&1 | Out-Null }
} elseif ($Build) { Dc up -d --build 2>&1 | Out-Null } else { Dc up -d 2>&1 | Out-Null }
if ($LASTEXITCODE -ne 0) { Fail "docker compose up fehlgeschlagen (Exit $LASTEXITCODE)"; exit 1 }

$id = (Dc ps -q server).Trim()
$deadline = (Get-Date).AddSeconds(120)
do {
    Start-Sleep -Seconds 2
    $state = (docker inspect --format "{{.State.Health.Status}}" $id 2>$null)
} while ($state -ne "healthy" -and (Get-Date) -lt $deadline)
if ($state -ne "healthy") { Fail "Container nicht healthy (Status: $state)"; exit 1 }
Ok "Container healthy"

# ---------------------------------------------------------------- Tunnel
Step "Tunnel zu $Domain"
if (Test-Tunnel) {
    Ok "Tunnel laeuft bereits"
} else {
    Get-Process ngrok -ErrorAction SilentlyContinue | Stop-Process -Force
    # Eigenstaendiger Prozess, unabhaengig von diesem Fenster. --log=false: Der geheime
    # MCP-Pfad soll in keiner Protokolldatei landen.
    Start-Process -FilePath "ngrok" -WindowStyle Hidden `
        -ArgumentList @("http", "8000", "--url=https://$Domain", "--log=false")
    $deadline = (Get-Date).AddSeconds(45)
    do { Start-Sleep -Seconds 3 } while (-not (Test-Tunnel) -and (Get-Date) -lt $deadline)
    if (-not (Test-Tunnel)) { Fail "Tunnel antwortet nicht. Ist der ngrok-Authtoken eingerichtet?"; exit 1 }
    Ok "Tunnel gestartet"
}

# ---------------------------------------------------------------- Rauchtest
Step "Rauchtest"
$smoke = Dc exec -T server python /app/scripts/smoke_mcp.py 2>&1
if ($LASTEXITCODE -eq 0) {
    $smoke | ForEach-Object { Write-Host "   $_" }
    Ok "bestanden"
} else {
    Fail "Rauchtest fehlgeschlagen"
    exit 1
}

Write-Host ""
Write-Host "Enki ist bereit. In ChatGPT einen neuen Chat starten." -ForegroundColor Green
Write-Host "Nach Code-Aenderungen: im Plugin 'Refresh' klicken." -ForegroundColor Green
Write-Host "Beenden: 'Enki stoppen.cmd' oder start-enki.ps1 -Stop"
exit 0
