# Aggiornamento manuale di PjPlan su Windows (stessa procedura dell'agente, senza passare dall'app).
#
#   .\deploy\update.ps1              aggiorna all'ultima release pubblicata
#   .\deploy\update.ps1 1.2.3        aggiorna a una versione precisa
#   Opzioni: -Yes (nessuna conferma), -Force (consente anche versioni uguali o precedenti, solo a mano),
#            -NoBackup (SCONSIGLIATO: salta il backup di sicurezza)
#
# Esegue: backup -> download del bundle di deploy -> cambio di PJPLAN_TAG -> pull -> up -d -> health check, con
# rollback automatico (tag e file di deploy precedenti) se qualcosa fallisce. Serve Docker in esecuzione.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy\), PJPLAN_PROJECT.
[CmdletBinding()]
param(
    [Parameter(Position = 0)][string]$Version = 'latest',
    [switch]$Yes,
    [switch]$Force,
    [switch]$NoBackup
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'updater\common.ps1')
Initialize-PjPaths (Join-Path $PSScriptRoot '..')
$env:PJPLAN_DIR = $script:PjDir

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'docker non trovato.'; exit 1 }

$target = $Version.TrimStart('v')
$current = Get-PjAppVersion
if ($target -eq 'latest') {
    $repo = Get-PjConfig 'GITHUB_REPO' 'tozzigraziano/PjPlan'
    Write-Host "Cerco l'ultima release di $repo..."
    $target = Get-PjLatestRelease $repo (Get-PjConfig 'UPDATE_CHECK_TOKEN' '')
    if (-not $target) {
        Write-Host "Impossibile leggere l'ultima release da GitHub (rete, repository privato senza UPDATE_CHECK_TOKEN?)."
        Write-Host 'Indica la versione a mano: .\deploy\update.ps1 X.Y.Z'
        exit 1
    }
}
if (-not (Test-Semver $target)) { Write-Host "Versione non valida: '$target' (usa X.Y.Z oppure latest)."; exit 2 }

$shown = $current
if (-not $shown) { $shown = "sconosciuta (l'app non risponde)" }
Write-Host "Versione in uso: $shown"
Write-Host "Versione di destinazione: $target"
if ($current -and -not $Force) {
    $core = Get-SemverCore $current
    if ($core -and -not (Test-SemverGreater $target $core)) {
        Write-Host "La versione $target non risulta piu recente di ${current}: niente da fare (usa -Force per forzare)."
        exit 0
    }
}

if (-not $Yes) {
    Write-Host "L'app restera indisponibile per qualche decina di secondi. Prima dell'aggiornamento viene creato un backup."
    $answer = Read-Host 'Procedere? [s/N]'
    if ($answer -notmatch '^(s|si|y|yes)$') { Write-Host 'Annullato.'; exit 1 }
}

$agentArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'updater\updater.ps1'), '-Apply', $target)
if ($Force) { $agentArgs += '-Force' }
if ($NoBackup) { $agentArgs += '-NoBackup' }
& (Get-Process -Id $PID).Path @agentArgs
exit $LASTEXITCODE
