# Ripristino guidato di PjPlan da un backup (database + allegati). SOSTITUISCE i dati correnti.
#
#   .\deploy\restore.ps1                          elenca i backup disponibili
#   .\deploy\restore.ps1 -Latest                  ripristina il piu recente
#   .\deploy\restore.ps1 pjplan-backup-XXXX.tar   ripristina un archivio della cartella dei backup
#   Opzioni: -Yes (nessuna conferma), -NoSafetyBackup (non crea il backup "pre-restore" dei dati attuali)
#
# Procedura: backup di sicurezza dei dati attuali (se l'app e attiva) -> stop dell'app -> restore -> avvio dell'app.
# Su una macchina nuova: installa PjPlan (install.ps1), copia gli archivi (.tar e .sha256) nella cartella dei backup
# e lancia questo script.
# Variabili: PJPLAN_DIR (cartella di installazione, default: quella che contiene deploy\), PJPLAN_PROJECT.
[CmdletBinding()]
param(
    [Parameter(Position = 0)][string]$Archive = '',
    [switch]$Latest,
    [switch]$Yes,
    [switch]$NoSafetyBackup
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'updater\common.ps1')
Initialize-PjPaths (Join-Path $PSScriptRoot '..')
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'docker non trovato.'; exit 1 }

$dir = Get-PjDirSetting 'BACKUP_DIR' './backups'
if (-not (Test-Path -LiteralPath $dir -PathType Container)) { Write-Host "Cartella dei backup non trovata: $dir"; exit 1 }
$archives = @(Get-ChildItem -LiteralPath $dir -Filter 'pjplan-backup-*.tar' | Sort-Object Name)
Write-Host "Backup disponibili in $dir (dal piu vecchio al piu recente):"
if ($archives.Count -eq 0) { Write-Host '  (nessuno)' }
foreach ($a in $archives) { Write-Host ('  {0}  {1} byte' -f $a.Name, $a.Length) }
if (-not $Latest -and -not $Archive) { Write-Host ''; Write-Host "Indica l'archivio da ripristinare oppure -Latest."; exit 0 }
if ($archives.Count -eq 0) { exit 1 }

if ($Latest) { $name = $archives[$archives.Count - 1].Name }
else {
    $name = Split-Path -Leaf $Archive
    if (-not (Test-Path -LiteralPath (Join-Path $dir $name))) { Write-Host "Archivio non trovato nella cartella dei backup: $name"; exit 1 }
}
if ($name -notmatch '^pjplan-backup-[A-Za-z0-9._-]+\.tar$') { Write-Host "Nome di archivio non valido: $name"; exit 1 }
Write-Host ''
Write-Host "Archivio da ripristinare: $name"

if (-not $Yes) {
    Write-Host "ATTENZIONE: database e allegati attuali verranno SOSTITUITI con il contenuto dell'archivio."
    $answer = Read-Host 'Scrivi RIPRISTINA per continuare'
    if ($answer -cne 'RIPRISTINA') { Write-Host 'Annullato.'; exit 1 }
}

$running = Invoke-Compose @('ps', '-q', '--status', 'running', 'app')
$isRunning = @($running.StdOut | Where-Object { $_ -match '^[0-9a-f]{12,64}$' }).Count -gt 0
if (-not $NoSafetyBackup -and $isRunning) {
    Write-Host 'Backup di sicurezza dei dati attuali (pre-restore)...'
    $b = Invoke-Compose @('run', '--rm', '-T', 'backup', '/app/deploy/backup/backup.sh', '--tag', 'pre-restore') -Log
    if ($b.Code -ne 0) { Write-Host 'ATTENZIONE: backup di sicurezza non riuscito: si procede comunque.' }
}

Write-Host "Fermo l'app..."
if ((Invoke-Compose @('stop', 'app') -Log).Code -ne 0) { exit 1 }
Write-Host 'Ripristino...'
$r = Invoke-Compose @('run', '--rm', '-T', 'restore', '--yes', $name) -Log
if ($r.Code -ne 0) {
    Write-Host "Ripristino NON riuscito: l'app resta ferma. Controlla il messaggio sopra (il database viene ripristinato in una transazione sola, quindi in caso di errore e rimasto invariato)."
    exit 1
}
Write-Host "Avvio l'app..."
if ((Invoke-Compose @('up', '-d') -Log).Code -ne 0) { exit 1 }
$err = Wait-PjHealthy 180 ''
if ($err) { Write-Host "L'app non e diventata 'healthy' entro 180 secondi: $err. Controlla i log (docker compose logs app)."; exit 1 }
Write-Host "Ripristino completato: l'app e di nuovo attiva (versione $(Get-PjAppVersion))."
