# Agente di aggiornamento di PjPlan per Windows (Attivita pianificata "PjPlan Updater").
#
# Modalita:
#   updater.ps1                       demone: heartbeat ogni 10 s in <updater>\agent.json e, ogni 5 s, controlla
#                                     <updater>\request.json (scritta dall'app) ed esegue l'aggiornamento richiesto
#   updater.ps1 -Once                 un solo ciclo: scrive l'heartbeat ed elabora l'eventuale richiesta, poi esce
#   updater.ps1 -Apply X.Y.Z [-Force] [-NoBackup]
#                                     esegue l'aggiornamento senza passare dal file di richiesta (usato da update.ps1)
#
# Procedura: validazione -> backup -> download del bundle di deploy -> cambio di PJPLAN_TAG -> pull -> up -d ->
# health check -> ok. Se un passo dopo il backup fallisce: rollback del tag e dei file di deploy precedenti
# (il ripristino del backup NON e automatico: lo schema cambia solo in modo additivo).
#
# Sicurezza: il contenuto di request.json non viene mai eseguito ne usato per comporre comandi: si accetta solo un id
# uuid e una target_version X.Y.Z (maggiore della versione in uso); l'unica chiave di .env modificata e PJPLAN_TAG.
#
# Variabili (d'ambiente o in .env): PJPLAN_DIR (cartella di installazione, default: due livelli sopra questo
# script), PJPLAN_PROJECT (nome del progetto compose), PJPLAN_UPDATER_DIR, GITHUB_REPO, UPDATE_CHECK_TOKEN,
# PJPLAN_BUNDLE_DIR (cartella locale con pjplan-deploy-X.Y.Z.zip: usata al posto del download),
# PJPLAN_HEALTH_TIMEOUT (secondi, default 180).
[CmdletBinding()]
param(
    [switch]$Once,
    [switch]$HandleRequest,
    [string]$Apply = '',
    [switch]$Force,
    [switch]$NoBackup,
    [switch]$Help
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$script:AgentVersion = '1'
$script:SelfPath = $MyInvocation.MyCommand.Path
$script:SelfDir = Split-Path -Parent $script:SelfPath
. (Join-Path $script:SelfDir 'common.ps1')

$script:UuidRe = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
$script:LogFile = $null
$script:ReqId = ''
$script:FromVersion = ''
$script:ToVersion = ''
$script:StartedAt = ''
$script:FinishedAt = $null
$script:RolledBack = $false
$script:Snapshotted = $false
$script:CurrentStep = 'backup'
$script:LockStream = $null

function Get-IsoNow { return (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') }

function Write-PjLog {
    param([string]$Message)
    $line = "$(Get-IsoNow) [updater] $Message"
    Write-Host $line
    if ($script:LogFile) {
        try { [System.IO.File]::AppendAllText($script:LogFile, $line + "`r`n", $script:Utf8NoBom) } catch { }
    }
}

# Scrittura atomica (file temporaneo nella stessa cartella + rename); riprova se il file e momentaneamente in uso
function Write-JsonAtomic {
    param([string]$Path, $Object)
    $json = ($Object | ConvertTo-Json -Compress -Depth 4) + "`n"
    $tmp = "$Path.tmp"
    for ($i = 0; $i -lt 8; $i++) {
        try {
            [System.IO.File]::WriteAllText($tmp, $json, $script:Utf8NoBom)
            if (Test-Path -LiteralPath $Path) { [System.IO.File]::Replace($tmp, $Path, [NullString]::Value) } else { [System.IO.File]::Move($tmp, $Path) }
            return
        }
        catch { Start-Sleep -Milliseconds 200 }
    }
    Write-PjLog "WARNING: cannot write $Path"
}

function Write-Heartbeat {
    Write-JsonAtomic (Join-Path $script:UpdaterDir 'agent.json') ([ordered]@{
            last_seen     = Get-IsoNow
            agent_version = $script:AgentVersion
            platform      = 'windows'
        })
}

function Set-UpdateStatus {
    param([string]$State, [string]$Step, [string]$Message)
    $script:CurrentStep = $Step
    $finished = $null
    if ($State -ne 'running') { $finished = $script:FinishedAt }
    Write-JsonAtomic (Join-Path $script:UpdaterDir 'status.json') ([ordered]@{
            id           = $script:ReqId
            state        = $State
            step         = $Step
            message      = $Message
            from_version = $script:FromVersion
            to_version   = $script:ToVersion
            started_at   = $script:StartedAt
            finished_at  = $finished
            rolled_back  = $script:RolledBack
        })
    Write-PjLog "status: $State/$Step - $Message"
}

# Stato finale (ok|failed) + riga in history.jsonl
function Complete-Update {
    param([string]$State, [string]$Step, [string]$Message)
    $script:FinishedAt = Get-IsoNow
    Set-UpdateStatus $State $Step $Message
    $entry = [ordered]@{
        event       = 'finished'
        id          = $script:ReqId
        state       = $State
        rolled_back = $script:RolledBack
        at          = $script:FinishedAt
        message     = $Message
    }
    try { [System.IO.File]::AppendAllText((Join-Path $script:UpdaterDir 'history.jsonl'), (($entry | ConvertTo-Json -Compress) + "`n"), $script:Utf8NoBom) }
    catch { Write-PjLog 'WARNING: cannot write history.jsonl' }
}

function Initialize-Rotation {
    if ($script:LogFile -and (Test-Path -LiteralPath $script:LogFile)) {
        if ((Get-Item -LiteralPath $script:LogFile).Length -gt 2097152) {
            Move-Item -LiteralPath $script:LogFile -Destination "$($script:LogFile).1" -Force -ErrorAction SilentlyContinue
        }
    }
}

function Initialize-Config {
    Initialize-PjPaths (Join-Path $script:SelfDir '..\..')
    $script:UpdaterDir = Get-PjDirSetting 'PJPLAN_UPDATER_DIR' './updater'
    $script:StateDir = Join-Path $script:PjDir '.update-state'
    $script:LogFile = Join-Path $script:UpdaterDir 'update.log'
    $timeout = 180
    if (-not [int]::TryParse((Get-PjConfig 'PJPLAN_HEALTH_TIMEOUT' '180'), [ref]$timeout)) { $timeout = 180 }
    $script:HealthTimeout = $timeout
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'docker not found in PATH' }
    foreach ($d in @($script:UpdaterDir, $script:StateDir)) {
        if (-not (Test-Path -LiteralPath $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
    }
    # Le richieste e gli aggiornamenti partono sempre dalla cartella di installazione (mai da deploy\, che puo essere sostituita)
    Set-Location -LiteralPath $script:PjDir
}

# Un solo aggiornamento alla volta: blocco esclusivo su un file (si libera da solo se il processo muore)
function Get-UpdateLock {
    try {
        $script:LockStream = [System.IO.File]::Open((Join-Path $script:StateDir 'update.lock'), [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
        return $true
    }
    catch { return $false }
}

function Remove-UpdateLock {
    if ($script:LockStream) { $script:LockStream.Dispose(); $script:LockStream = $null }
}

# Hash della sezione "configs:" del compose (le modifiche richiedono di ricreare caddy)
function Get-ConfigsHash {
    param([string]$Path)
    $text = ''
    if (Test-Path -LiteralPath $Path) {
        $lines = @(Get-EnvLines $Path)
        $index = [array]::IndexOf($lines, 'configs:')
        if ($index -ge 0) { $text = ($lines[$index..($lines.Count - 1)] -join "`n") }
    }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($sha.ComputeHash($script:Utf8NoBom.GetBytes($text))) } finally { $sha.Dispose() }
}

function Get-CurrentVersion {
    $v = Get-PjAppVersion
    if (-not $v) {
        $versionFile = Join-Path $script:PjDir 'VERSION'
        if (Test-Path -LiteralPath $versionFile) { $v = ([System.IO.File]::ReadAllText($versionFile)).Trim() }
    }
    if (-not $v) {
        $tag = Get-EnvValue $script:EnvFile 'PJPLAN_TAG'
        if (Test-Semver $tag) { $v = $tag }
    }
    return $v
}

# Scarica (o copia dalla cartella locale PJPLAN_BUNDLE_DIR) il bundle della versione di destinazione in
# .update-state\download. Restituisce il percorso dello zip oppure $null se non disponibile.
function Get-Bundle {
    $dir = Join-Path $script:StateDir 'download'
    if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $file = Join-Path $dir "pjplan-deploy-$($script:ToVersion).zip"
    $localDir = [Environment]::GetEnvironmentVariable('PJPLAN_BUNDLE_DIR')
    if ($localDir) {
        $source = Join-Path $localDir "pjplan-deploy-$($script:ToVersion).zip"
        if (-not (Test-Path -LiteralPath $source)) { return $null }
        Copy-Item -LiteralPath $source -Destination $file
        return $file
    }
    $repo = Get-PjConfig 'GITHUB_REPO' 'tozzigraziano/PjPlan'
    if ($repo -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
        Write-PjLog 'WARNING: invalid GITHUB_REPO, skipping the bundle download'
        return $null
    }
    try {
        Save-PjBundle $repo $script:ToVersion $file (Get-PjConfig 'UPDATE_CHECK_TOKEN' '')
        return $file
    }
    catch {
        Write-PjLog "bundle download failed: $($_.Exception.Message)"
        return $null
    }
}

$script:SnapshotFiles = @('docker-compose.yml', 'docker-compose.build.yml', '.env', '.env.example', 'CHANGELOG.md', 'VERSION')

function Save-Snapshot {
    $prev = Join-Path $script:StateDir 'prev'
    if (Test-Path -LiteralPath $prev) { Remove-Item -LiteralPath $prev -Recurse -Force }
    New-Item -ItemType Directory -Path $prev -Force | Out-Null
    foreach ($f in $script:SnapshotFiles) {
        $src = Join-Path $script:PjDir $f
        if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $prev $f) -Force }
    }
    Copy-PjTree (Join-Path $script:PjDir 'deploy') (Join-Path $prev 'deploy')
    $state = @("id=$($script:ReqId)", "from=$($script:FromVersion)", "to=$($script:ToVersion)", "started=$($script:StartedAt)")
    [System.IO.File]::WriteAllText((Join-Path $script:StateDir 'state'), (($state -join "`n") + "`n"), $script:Utf8NoBom)
    $script:Snapshotted = $true
}

function Clear-StateMarker {
    $marker = Join-Path $script:StateDir 'state'
    if (Test-Path -LiteralPath $marker) { Remove-Item -LiteralPath $marker -Force }
}

# Ripristina file di deploy, .env e tag precedenti e riavvia lo stack; $true = stack ripristinato e sano
function Restore-Previous {
    $prev = Join-Path $script:StateDir 'prev'
    if (-not (Test-Path -LiteralPath $prev)) { Write-PjLog 'ERROR: no snapshot of the previous state'; return $false }
    $cfgFailed = Get-ConfigsHash $script:ComposeFile
    foreach ($f in $script:SnapshotFiles) {
        $dest = Join-Path $script:PjDir $f
        $src = Join-Path $prev $f
        if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination $dest -Force }
        elseif ((Test-Path -LiteralPath $dest) -and $f -ne '.env') { Remove-Item -LiteralPath $dest -Force }
    }
    if (Test-Path -LiteralPath (Join-Path $prev 'deploy')) { Copy-PjTree (Join-Path $prev 'deploy') (Join-Path $script:PjDir 'deploy') }
    Write-PjLog "Restored previous files and PJPLAN_TAG=$(Get-EnvValue $script:EnvFile 'PJPLAN_TAG')"
    $r = Invoke-Compose @('up', '-d', '--remove-orphans') -Log
    if ($r.Code -ne 0) { Write-PjLog 'ERROR: docker compose up failed during the rollback'; return $false }
    $cfgPrev = Get-ConfigsHash $script:ComposeFile
    if ($cfgFailed -ne $cfgPrev) {
        $c = Invoke-Compose @('up', '-d', '--force-recreate', '--no-deps', 'caddy') -Log
        if ($c.Code -ne 0) { Write-PjLog 'WARNING: caddy could not be recreated' }
    }
    $expected = ''
    if (Test-Semver $script:FromVersion) { $expected = $script:FromVersion }
    $err = Wait-PjHealthy $script:HealthTimeout $expected
    if ($err) { Write-PjLog "  $err"; return $false }
    return $true
}

function Invoke-Rollback {
    param([string]$Step, [string]$Reason)
    Set-UpdateStatus 'running' 'rollback' "Update failed at step $Step ($Reason): restoring the previous version"
    $ok = $false
    try { $ok = Restore-Previous } catch { Write-PjLog "ERROR during the rollback: $($_.Exception.Message)" }
    Clear-StateMarker
    if ($ok) {
        $script:RolledBack = $true
        $was = $script:FromVersion
        if (-not $was) { $was = 'the previous version' }
        Complete-Update 'failed' 'rollback' "Update failed at step $Step ($Reason). Rolled back to $was."
    }
    else {
        $script:RolledBack = $false
        Complete-Update 'failed' 'rollback' "Update failed at step $Step ($Reason) and the automatic rollback failed: manual intervention needed, see update.log."
    }
}

# Errore in un passo: prima dello snapshot non si e toccato nulla; dopo, si fa il rollback
function Stop-Update {
    param([string]$Step, [string]$Reason)
    Write-PjLog "FAILED at step ${Step}: $Reason"
    if ($script:Snapshotted) { Invoke-Rollback $Step $Reason }
    else { Complete-Update 'failed' $Step "$Reason Nothing was changed." }
}

function Invoke-UpdateSteps {
    param([string]$Target, [bool]$ForceUpdate, [bool]$SkipBackup)
    $script:ToVersion = $Target
    $script:StartedAt = Get-IsoNow
    $script:FinishedAt = $null
    $script:RolledBack = $false
    $script:Snapshotted = $false
    Initialize-Rotation
    $script:FromVersion = Get-CurrentVersion
    Write-PjLog "Update $($script:ReqId): $(if ($script:FromVersion) { $script:FromVersion } else { 'unknown' }) -> $Target"

    if (-not (Test-Semver $Target)) { Complete-Update 'failed' 'backup' 'Rejected: target version must be X.Y.Z.'; return $false }
    $core = Get-SemverCore $script:FromVersion
    if (-not $ForceUpdate -and $core -and -not (Test-SemverGreater $Target $core)) {
        Complete-Update 'failed' 'backup' "Rejected: version $Target is not newer than the running version $($script:FromVersion)."
        return $false
    }

    # 1. Backup: se fallisce non si tocca nulla
    if ($SkipBackup) { Write-PjLog 'WARNING: backup skipped on request' }
    else {
        Set-UpdateStatus 'running' 'backup' 'Creating the pre-update backup'
        $r = Invoke-Compose @('run', '--rm', '-T', 'backup', '/app/deploy/backup/backup.sh', '--tag', "pre-update-$Target") -Log
        if ($r.Code -ne 0) { Complete-Update 'failed' 'backup' 'Backup failed: nothing was changed.'; return $false }
    }

    # 2. Bundle di deploy (compose, script, .env.example) della versione di destinazione
    Set-UpdateStatus 'running' 'download' "Downloading the deploy bundle for $Target"
    $stage = Join-Path $script:StateDir 'download\x'
    $zip = Get-Bundle
    $bundle = $false
    if ($zip) {
        New-Item -ItemType Directory -Path $stage -Force | Out-Null
        try { Expand-PjBundle $zip $stage }
        catch { Complete-Update 'failed' 'download' "Invalid deploy bundle: $($_.Exception.Message). Nothing was changed."; return $false }
        $bundleVersion = ''
        if (Test-Path -LiteralPath (Join-Path $stage 'VERSION')) { $bundleVersion = ([System.IO.File]::ReadAllText((Join-Path $stage 'VERSION'))).Trim() }
        if ($bundleVersion -ne $Target -or -not (Test-Path -LiteralPath (Join-Path $stage 'docker-compose.yml')) -or -not (Test-Path -LiteralPath (Join-Path $stage 'deploy\updater\updater.ps1'))) {
            Complete-Update 'failed' 'download' "The deploy bundle does not match version $Target. Nothing was changed."
            return $false
        }
        $bundle = $true
    }
    else { Write-PjLog "WARNING: deploy bundle for $Target not available: continuing with the existing docker-compose.yml" }

    # 3. Da qui in poi un errore provoca il rollback
    $cfgOld = Get-ConfigsHash $script:ComposeFile
    Save-Snapshot
    Write-PjLog "Previous state saved (PJPLAN_TAG=$(Get-EnvValue $script:EnvFile 'PJPLAN_TAG'))"
    if ($bundle) {
        Copy-PjTree $stage $script:PjDir
        $added = @(Merge-EnvFile (Join-Path $script:PjDir '.env.example') $script:EnvFile)
        if ($added.Count -gt 0) { Write-PjLog "Added new keys to .env: $($added -join ' ')" }
    }
    $cfgNew = Get-ConfigsHash $script:ComposeFile
    Set-EnvValue $script:EnvFile 'PJPLAN_TAG' $Target

    Set-UpdateStatus 'running' 'pull' 'Fetching the images'
    $cfg = Invoke-Compose @('config', '--images')
    if ($cfg.Code -ne 0) { Stop-Update 'pull' "invalid compose configuration: $($cfg.Output | Select-Object -Last 1)"; return $false }
    $missing = $false
    foreach ($image in @($cfg.StdOut | Where-Object { $_ } | Sort-Object -Unique)) {
        $have = Invoke-Native 'docker' @('image', 'inspect', $image)
        if ($have.Code -eq 0) { Write-PjLog "Image already present: $image"; continue }
        $pull = Invoke-Native 'docker' @('pull', $image) -Log
        if ($pull.Code -ne 0) { $missing = $true; Write-PjLog "ERROR: cannot pull $image" }
    }
    if ($missing) { Stop-Update 'pull' 'an image could not be pulled'; return $false }

    Set-UpdateStatus 'running' 'restart' 'Restarting the stack'
    $up = Invoke-Compose @('up', '-d', '--remove-orphans') -Log
    if ($up.Code -ne 0) { Stop-Update 'restart' 'docker compose up failed'; return $false }
    if ($cfgOld -ne $cfgNew) {
        Write-PjLog 'Proxy configuration changed: recreating caddy'
        $c = Invoke-Compose @('up', '-d', '--force-recreate', '--no-deps', 'caddy') -Log
        if ($c.Code -ne 0) { Write-PjLog 'WARNING: caddy could not be recreated' }
    }

    Set-UpdateStatus 'running' 'health' 'Waiting for the app to become healthy'
    $err = Wait-PjHealthy $script:HealthTimeout $Target
    if ($err) { Stop-Update 'health' $err; return $false }

    Clear-StateMarker
    $dl = Join-Path $script:StateDir 'download'
    if (Test-Path -LiteralPath $dl) { Remove-Item -LiteralPath $dl -Recurse -Force -ErrorAction SilentlyContinue }
    $was = $script:FromVersion
    if (-not $was) { $was = 'the previous version' }
    Complete-Update 'ok' 'done' "Updated from $was to $Target."
    return $true
}

function Invoke-Update {
    param([string]$Target, [bool]$ForceUpdate, [bool]$SkipBackup)
    try { return (Invoke-UpdateSteps $Target $ForceUpdate $SkipBackup) }
    catch {
        Stop-Update $script:CurrentStep "unexpected error: $($_.Exception.Message)"
        return $false
    }
}

function Get-JsonString {
    param([string]$Text, [string]$Name)
    if ($Text -match ('"' + $Name + '"\s*:\s*"([^"]*)"')) { return $Matches[1] }
    return ''
}

function Deny-Request {
    param([string]$Reason)
    Write-PjLog "Request rejected: $Reason"
    $script:RolledBack = $false
    $script:StartedAt = Get-IsoNow
    $script:FromVersion = ''
    $script:ToVersion = ''
    Complete-Update 'failed' 'backup' "Request rejected: $Reason"
    $proc = Join-Path $script:UpdaterDir 'request.processing.json'
    try { Move-Item -LiteralPath $proc -Destination (Join-Path $script:UpdaterDir 'request.rejected.json') -Force } catch { Remove-Item -LiteralPath $proc -Force -ErrorAction SilentlyContinue }
}

function Invoke-RequestHandling {
    $req = Join-Path $script:UpdaterDir 'request.json'
    $proc = Join-Path $script:UpdaterDir 'request.processing.json'
    if (-not (Test-Path -LiteralPath $req)) { return $true }
    if (-not (Get-UpdateLock)) { Write-PjLog 'Another update is running: the request stays pending'; return $true }
    try {
        $script:ReqId = 'invalid'
        $item = Get-Item -LiteralPath $req -Force
        if ($item.PSIsContainer -or ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint)) {
            Remove-Item -LiteralPath $req -Force -Recurse -ErrorAction SilentlyContinue
            Write-PjLog 'Request rejected: not a regular file'
            return $true
        }
        Move-Item -LiteralPath $req -Destination $proc -Force
        if ((Get-Item -LiteralPath $proc).Length -gt 8192) { Deny-Request 'file too large'; return $false }
        $text = [System.IO.File]::ReadAllText($proc)
        $script:ReqId = Get-JsonString $text 'id'
        $version = Get-JsonString $text 'target_version'
        $by = (Get-JsonString $text 'requested_by') -replace '[^A-Za-z0-9._+@-]', ''
        if ($script:ReqId -notmatch $script:UuidRe) { $script:ReqId = 'invalid'; Deny-Request 'id is not a uuid'; return $false }
        if (-not (Test-Semver $version)) { Deny-Request 'target_version must match X.Y.Z'; return $false }
        Write-PjLog "Request $($script:ReqId) accepted (requested by $(if ($by) { $by } else { 'unknown' }))"
        $ok = [bool](@(Invoke-Update $version $false $false) | Select-Object -Last 1)
        Remove-Item -LiteralPath $proc -Force -ErrorAction SilentlyContinue
        return $ok
    }
    finally { Remove-UpdateLock }
}

# Se l'agente e stato interrotto durante un aggiornamento (riavvio, crash): ripristina lo stato precedente
function Restore-Interrupted {
    $marker = Join-Path $script:StateDir 'state'
    if (-not (Test-Path -LiteralPath $marker)) { return }
    if (-not (Get-UpdateLock)) { return }
    try {
        $kv = @{}
        foreach ($line in (Get-EnvLines $marker)) { if ($line -match '^([a-z]+)=(.*)$') { $kv[$Matches[1]] = $Matches[2] } }
        $script:ReqId = [string]$kv['id']
        $script:FromVersion = [string]$kv['from']
        $script:ToVersion = [string]$kv['to']
        $script:StartedAt = [string]$kv['started']
        Write-PjLog "Found an interrupted update ($($script:ReqId)): rolling back"
        Invoke-Rollback 'agent' 'the agent was interrupted during the update'
        Remove-Item -LiteralPath (Join-Path $script:UpdaterDir 'request.processing.json') -Force -ErrorAction SilentlyContinue
    }
    finally { Remove-UpdateLock }
}

function Start-Daemon {
    $selfHash = (Get-FileHash -LiteralPath $script:SelfPath -Algorithm SHA256).Hash
    Write-PjLog "PjPlan update agent $($script:AgentVersion) started (install dir: $($script:PjDir), updater dir: $($script:UpdaterDir))"
    Restore-Interrupted
    $lastBeat = [DateTime]::MinValue
    $hostExe = (Get-Process -Id $PID).Path
    while ($true) {
        if (((Get-Date) - $lastBeat).TotalSeconds -ge 10) { Write-Heartbeat; $lastBeat = Get-Date }
        if (Test-Path -LiteralPath (Join-Path $script:UpdaterDir 'request.json')) {
            # L'aggiornamento gira in un processo figlio: il demone continua a scrivere l'heartbeat nel frattempo
            $child = Start-Process -FilePath $hostExe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $script:SelfPath + '"'), '-HandleRequest') -WorkingDirectory $script:PjDir -WindowStyle Hidden -PassThru
            while (-not $child.HasExited) {
                if (((Get-Date) - $lastBeat).TotalSeconds -ge 10) { Write-Heartbeat; $lastBeat = Get-Date }
                Start-Sleep -Seconds 5
            }
            # Il bundle puo aver sostituito questo script: esce e il lanciatore dell'attivita lo riavvia aggiornato
            if ((Get-FileHash -LiteralPath $script:SelfPath -Algorithm SHA256).Hash -ne $selfHash) {
                Write-PjLog 'Agent script changed: restarting'
                exit 0
            }
        }
        Start-Sleep -Seconds 5
    }
}

if ($Help) {
    Get-Content -LiteralPath $script:SelfPath | Select-Object -Skip 1 -First 21 | ForEach-Object { $_ -replace '^# ?', '' }
    exit 0
}

try {
    Initialize-Config
}
catch {
    Write-Host "ERROR: $($_.Exception.Message)"
    exit 1
}

if ($Apply) {
    if (-not (Test-Semver $Apply)) { Write-Host 'Usage: updater.ps1 -Apply X.Y.Z [-Force] [-NoBackup]'; exit 2 }
    if (-not (Get-UpdateLock)) { Write-Host 'Another update is already running.'; exit 1 }
    try {
        $script:ReqId = [guid]::NewGuid().ToString()
        $ok = [bool](@(Invoke-Update $Apply ([bool]$Force) ([bool]$NoBackup)) | Select-Object -Last 1)
    }
    finally { Remove-UpdateLock }
    if ($ok) { exit 0 } else { exit 1 }
}
elseif ($HandleRequest) {
    $ok = [bool](@(Invoke-RequestHandling) | Select-Object -Last 1)
    if ($ok) { exit 0 } else { exit 1 }
}
elseif ($Once) {
    Write-Heartbeat
    Restore-Interrupted
    $ok = [bool](@(Invoke-RequestHandling) | Select-Object -Last 1)
    if ($ok) { exit 0 } else { exit 1 }
}
else {
    Start-Daemon
}
