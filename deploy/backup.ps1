# Backup immediato di PjPlan (database + allegati) nella cartella dei backup (BACKUP_DIR, default .\backups).
#
#   .\deploy\backup.ps1                  crea pjplan-backup-<data>.tar
#   .\deploy\backup.ps1 -Tag nome        aggiunge un'etichetta al nome (es. prima-di-una-modifica)
#
# Il backup notturno automatico lo fa gia il servizio "backup" dello stack: questo script serve per copie extra.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy\), PJPLAN_PROJECT.
[CmdletBinding()]
param(
    [string]$Tag = ''
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'updater\common.ps1')
Initialize-PjPaths (Join-Path $PSScriptRoot '..')
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'docker non trovato.'; exit 1 }

$composeArgs = @('run', '--rm', '-T', 'backup', '/app/deploy/backup/backup.sh')
if ($Tag) {
    if ($Tag -notmatch '^[A-Za-z0-9._-]+$') { Write-Host 'Il tag puo contenere solo lettere, numeri, punto, trattino e underscore.'; exit 2 }
    $composeArgs += @('--tag', $Tag)
}
$r = Invoke-Compose $composeArgs -Log
if ($r.Code -ne 0) { exit 1 }

$dir = Get-PjDirSetting 'BACKUP_DIR' './backups'
Write-Host ''
Write-Host "Backup disponibili in ${dir}:"
Get-ChildItem -LiteralPath $dir -Filter 'pjplan-backup-*.tar' | Sort-Object Name | ForEach-Object { Write-Host ('  {0}  ({1} byte)' -f $_.Name, $_.Length) }
Write-Host ''
Write-Host 'Ricorda: una copia sulla stessa macchina non basta. Copia la cartella dei backup anche altrove (vedi docs/deploy-overview.md).'
