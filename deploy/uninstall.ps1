# Disinstalla PjPlan da questa macchina (Windows).
#
#   .\deploy\uninstall.ps1 [-InstallDir C:\PjPlan] [-Yes] [-Purge]
#
# Senza -Purge ferma e rimuove i container, l'Attivita pianificata "PjPlan Updater" e le regole del firewall, ma
# CONSERVA i dati: volumi Docker (database, allegati, certificati), .env e cartella dei backup. Con -Purge elimina
# anche i volumi Docker (database e allegati: IRRECUPERABILI se non hai un backup altrove). Non rimuove mai la
# cartella di installazione, i backup ne Docker Desktop: se vuoi cancellarli, il comando e stampato alla fine.
[CmdletBinding()]
param(
    [string]$InstallDir = '',
    [switch]$Yes,
    [switch]$Purge
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'updater\common.ps1')
if (-not $InstallDir) { $InstallDir = Join-Path $PSScriptRoot '..' }
$env:PJPLAN_DIR = $InstallDir
Initialize-PjPaths $InstallDir
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'docker non trovato.'; exit 1 }
$backupDir = Get-PjDirSetting 'BACKUP_DIR' './backups'

Write-Host "Installazione: $($script:PjDir)"
if ($Purge) { Write-Host "ATTENZIONE: -Purge ELIMINA i volumi Docker (database, allegati, certificati). I backup in $backupDir restano." }
else { Write-Host 'I dati (volumi Docker, .env, backup) vengono conservati.' }
if (-not $Yes) {
    if ($Purge) {
        $answer = Read-Host 'Scrivi ELIMINA TUTTO per continuare'
        if ($answer -cne 'ELIMINA TUTTO') { Write-Host 'Annullato.'; exit 1 }
    }
    else {
        $answer = Read-Host 'Procedere? [s/N]'
        if ($answer -notmatch '^(s|si|y|yes)$') { Write-Host 'Annullato.'; exit 1 }
    }
}

$task = Get-ScheduledTask -TaskName 'PjPlan Updater' -ErrorAction SilentlyContinue
if ($task) {
    Write-Host "Rimuovo l'Attivita pianificata PjPlan Updater..."
    Stop-ScheduledTask -TaskName 'PjPlan Updater' -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName 'PjPlan Updater' -Confirm:$false
}
foreach ($name in @('PjPlan HTTP', 'PjPlan HTTPS')) {
    $rule = Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue
    if ($rule) { Write-Host "Rimuovo la regola firewall '$name'..."; $rule | Remove-NetFirewallRule }
}

Write-Host 'Fermo e rimuovo i container...'
$down = @('--profile', 'tools', 'down', '--remove-orphans')
if ($Purge) { $down += '--volumes' }
$r = Invoke-Compose $down -Log
if ($r.Code -ne 0) { exit 1 }

Write-Host ''
Write-Host "Fatto. Restano: $($script:PjDir) (file di deploy e .env), i backup in $backupDir e Docker Desktop."
Write-Host "Per cancellare anche questi: Remove-Item -Recurse -Force '$($script:PjDir)', '$backupDir'"
