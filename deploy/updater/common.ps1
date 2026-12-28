# Funzioni condivise dagli script PowerShell dell'host Windows (installatore, agente di aggiornamento,
# update/backup/restore). Da includere con ". common.ps1": non esegue nulla da sola.
# Compatibile con Windows PowerShell 5.1 e PowerShell 7. Solo caratteri ASCII.

$script:Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

# Gli script che includono questo file ridefiniscono Write-PjLog per scrivere anche su file
function Write-PjLog {
    param([string]$Message)
    Write-Host $Message
}

function New-RandomBytes {
    param([int]$Count)
    $bytes = New-Object byte[] $Count
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return , $bytes
}

function New-RandomHex {
    param([int]$Bytes)
    return -join ((New-RandomBytes $Bytes) | ForEach-Object { $_.ToString('x2') })
}

# Password alfanumerica casuale (senza simboli: entra senza problemi in .env)
function New-RandomPassword {
    param([int]$Length)
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    $chars = New-Object System.Text.StringBuilder
    while ($chars.Length -lt $Length) {
        foreach ($b in (New-RandomBytes 64)) {
            # 248 = 62 * 4: scarta i valori che introdurrebbero una distorsione
            if ($b -lt 248 -and $chars.Length -lt $Length) { [void]$chars.Append($alphabet[$b % 62]) }
        }
    }
    return $chars.ToString()
}

# --- File .env (KEY=valore, una chiave per riga; le righe con # sono commenti) ---

function Get-EnvLines {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) { return @() }
    $text = [System.IO.File]::ReadAllText($Path)
    $lines = @($text -split "`r?`n")
    if ($lines.Count -gt 0 -and $lines[$lines.Count - 1] -eq '') { $lines = @($lines | Select-Object -First ($lines.Count - 1)) }
    return $lines
}

function Save-EnvLines {
    param([string]$Path, [string[]]$Lines)
    $tmp = "$Path.tmp"
    # LF e UTF-8 senza BOM (un BOM rovinerebbe la prima chiave)
    [System.IO.File]::WriteAllText($tmp, (($Lines -join "`n") + "`n"), $script:Utf8NoBom)
    if (Test-Path -LiteralPath $Path) { [System.IO.File]::Replace($tmp, $Path, [NullString]::Value) } else { [System.IO.File]::Move($tmp, $Path) }
}

function Get-EnvValue {
    param([string]$Path, [string]$Key)
    $value = $null
    foreach ($line in (Get-EnvLines $Path)) {
        if ($line.StartsWith("$Key=")) { $value = $line.Substring($Key.Length + 1) }
    }
    if ($null -eq $value) { return '' }
    if ($value -match '^"(.*)"$' -or $value -match "^'(.*)'$") { $value = $Matches[1] }
    return $value
}

function Test-EnvKey {
    param([string]$Path, [string]$Key)
    foreach ($line in (Get-EnvLines $Path)) { if ($line.StartsWith("$Key=")) { return $true } }
    return $false
}

function Set-EnvValue {
    param([string]$Path, [string]$Key, [string]$Value)
    $lines = New-Object System.Collections.ArrayList
    $done = $false
    foreach ($line in (Get-EnvLines $Path)) {
        if ($line.StartsWith("$Key=")) { [void]$lines.Add("$Key=$Value"); $done = $true } else { [void]$lines.Add($line) }
    }
    if (-not $done) { [void]$lines.Add("$Key=$Value") }
    Save-EnvLines $Path @($lines)
}

# Aggiunge a .env le chiavi attive di .env.example che mancano, con i valori di default non segreti; per le chiavi
# *_SECRET e *_PASSWORD vuote genera un valore casuale. Non modifica mai le chiavi esistenti. Restituisce i nomi aggiunti.
function Merge-EnvFile {
    param([string]$ExamplePath, [string]$EnvPath)
    $added = @()
    if (-not (Test-Path -LiteralPath $ExamplePath)) { return $added }
    $lines = New-Object System.Collections.ArrayList
    foreach ($line in (Get-EnvLines $EnvPath)) { [void]$lines.Add($line) }
    $existing = @{}
    foreach ($line in $lines) { if ($line -match '^([A-Z][A-Z0-9_]*)=') { $existing[$Matches[1]] = $true } }
    $header = $false
    foreach ($line in (Get-EnvLines $ExamplePath)) {
        if ($line -notmatch '^([A-Z][A-Z0-9_]*)=(.*)$') { continue }
        $key = $Matches[1]
        $value = $Matches[2]
        if ($existing.ContainsKey($key)) { continue }
        if ($value -eq '') {
            if ($key.EndsWith('_SECRET')) { $value = New-RandomHex 48 }
            elseif ($key.EndsWith('_PASSWORD')) { $value = New-RandomHex 24 }
        }
        if (-not $header) {
            [void]$lines.Add('')
            [void]$lines.Add('# --- Chiavi aggiunte automaticamente (valori di default da .env.example) ---')
            $header = $true
        }
        [void]$lines.Add("$key=$value")
        $existing[$key] = $true
        $added += $key
    }
    if ($added.Count -gt 0) { Save-EnvLines $EnvPath @($lines) }
    return $added
}

# --- Versioni ---

function Test-Semver {
    param([string]$Value)
    return ($Value -match '^\d+\.\d+\.\d+$')
}

# Primo X.Y.Z all'inizio di una stringa (es. "0.2.0-rc.1" -> "0.2.0"), altrimenti ''
function Get-SemverCore {
    param([string]$Value)
    if ($Value -match '^(\d+\.\d+\.\d+)') { return $Matches[1] }
    return ''
}

function Test-SemverGreater {
    param([string]$A, [string]$B)
    return ([version]$A) -gt ([version]$B)
}

# --- Percorsi e docker compose dell'installazione ---

function Initialize-PjPaths {
    param([string]$DefaultDir)
    $dir = $env:PJPLAN_DIR
    if (-not $dir) { $dir = $DefaultDir }
    if (-not (Test-Path -LiteralPath $dir -PathType Container)) { throw "Cartella di installazione non trovata: $dir" }
    $script:PjDir = (Resolve-Path -LiteralPath $dir).ProviderPath.TrimEnd('\')
    $script:EnvFile = Join-Path $script:PjDir '.env'
    $script:ComposeFile = Join-Path $script:PjDir 'docker-compose.yml'
}

# Valore di configurazione: variabile d'ambiente, poi .env, poi default
function Get-PjConfig {
    param([string]$Key, [string]$Default = '')
    $value = [Environment]::GetEnvironmentVariable($Key)
    if (-not $value) { $value = Get-EnvValue $script:EnvFile $Key }
    if (-not $value) { $value = $Default }
    return $value
}

# Cartella assoluta indicata da una chiave di .env (i percorsi relativi partono dalla cartella di installazione)
function Get-PjDirSetting {
    param([string]$Key, [string]$Default)
    $value = Get-PjConfig $Key $Default
    if ([System.IO.Path]::IsPathRooted($value)) { return $value.TrimEnd('\') }
    return (Join-Path $script:PjDir ($value -replace '^\.[\\/]', ''))
}

# Esegue un comando nativo; restituisce Code, StdOut (solo stdout) e Output (stdout + stderr).
# Con -Log le righe di output vanno al log.
function Invoke-Native {
    param([string]$File, [string[]]$Arguments, [switch]$Log)
    $old = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $all = New-Object System.Collections.ArrayList
    $out = New-Object System.Collections.ArrayList
    $code = 1
    try {
        & $File @Arguments 2>&1 | ForEach-Object {
            $text = "$_"
            [void]$all.Add($text)
            if ($_ -isnot [System.Management.Automation.ErrorRecord]) { [void]$out.Add($text) }
            if ($Log) { Write-PjLog ('  ' + $text) }
        }
        $code = $LASTEXITCODE
    }
    catch {
        [void]$all.Add($_.Exception.Message)
        if ($Log) { Write-PjLog ('  ' + $_.Exception.Message) }
        $code = 1
    }
    finally { $ErrorActionPreference = $old }
    return [pscustomobject]@{ Code = $code; StdOut = @($out); Output = @($all) }
}

function Get-ComposeBaseArguments {
    $base = @('compose', '--project-directory', $script:PjDir, '-f', $script:ComposeFile, '--env-file', $script:EnvFile)
    $project = [Environment]::GetEnvironmentVariable('PJPLAN_PROJECT')
    if ($project) { $base += @('-p', $project) }
    return $base
}

function Invoke-Compose {
    param([string[]]$ComposeArguments, [switch]$Log)
    $all = @(Get-ComposeBaseArguments) + $ComposeArguments
    return Invoke-Native 'docker' $all -Log:$Log
}

# JSON di GET /api/v1/health dall'interno del container dell'app (non passa dal proxy ne dai certificati)
function Get-PjAppHealth {
    $js = "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/v1/health').then(r=>r.text()).then(t=>{console.log(t)}).catch(()=>process.exit(1))"
    $r = Invoke-Compose @('exec', '-T', 'app', 'node', '-e', $js)
    if ($r.Code -ne 0) { return '' }
    return ($r.StdOut -join "`n")
}

function Get-PjAppVersion {
    $body = Get-PjAppHealth
    if ($body -match '"version"\s*:\s*"([^"]*)"') { return $Matches[1] }
    return ''
}

# "<stato>|<salute>|<riavvii>" (es. running|healthy|0) oppure "missing"
function Get-PjAppState {
    $r = Invoke-Compose @('ps', '-q', 'app')
    $cid = @($r.StdOut | Where-Object { $_ -match '^[0-9a-f]{12,64}$' } | Select-Object -First 1)
    if ($cid.Count -eq 0) { return 'missing' }
    $i = Invoke-Native 'docker' @('inspect', '-f', '{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}|{{.RestartCount}}', $cid[0])
    if ($i.Code -ne 0 -or $i.StdOut.Count -eq 0) { return 'missing' }
    return ($i.StdOut -join '').Trim()
}

# Attende che l'app sia healthy (e, con -Expected, che riporti quella versione). Restituisce $null se ok,
# altrimenti il motivo dell'errore.
function Wait-PjHealthy {
    param([int]$TimeoutSeconds, [string]$Expected = '')
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    $state = ''
    do {
        $state = Get-PjAppState
        $parts = $state.Split('|')
        $run = $parts[0]
        $health = ''
        if ($parts.Count -gt 1) { $health = $parts[1] }
        $restarts = 0
        if ($parts.Count -gt 2) { [void][int]::TryParse($parts[2], [ref]$restarts) }
        if ($run -eq 'exited' -or $run -eq 'dead') { return "the app container stopped (state: $run)" }
        if ($run -eq 'restarting' -or $restarts -ge 3) { return "the app container keeps restarting (restarts: $restarts)" }
        if ($health -eq 'healthy') {
            $version = Get-PjAppVersion
            if ($version) {
                if (-not $Expected -or $version -eq $Expected) { return $null }
                return "the app reports version '$version' instead of '$Expected'"
            }
        }
        Start-Sleep -Seconds 3
    } while ((Get-Date) -lt $deadline)
    return "the app did not become healthy within ${TimeoutSeconds}s (state: $state)"
}

# --- GitHub ---

function Get-GitHubHeaders {
    param([string]$Token)
    $headers = @{ 'User-Agent' = 'pjplan-installer'; 'Accept' = 'application/vnd.github+json' }
    if ($Token) { $headers['Authorization'] = "Bearer $Token" }
    return $headers
}

# Ultima release pubblicata (senza prerelease): X.Y.Z oppure $null
function Get-PjLatestRelease {
    param([string]$Repo, [string]$Token = '')
    try {
        $release = Invoke-RestMethod -UseBasicParsing -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers (Get-GitHubHeaders $Token) -TimeoutSec 60
        $tag = ([string]$release.tag_name).TrimStart('v')
        if (Test-Semver $tag) { return $tag }
    }
    catch { }
    return $null
}

# Scarica il bundle di deploy (zip) della versione indicata; con il token (repository privato) passa dall'API
function Save-PjBundle {
    param([string]$Repo, [string]$Version, [string]$OutFile, [string]$Token = '')
    $name = "pjplan-deploy-$Version.zip"
    if (-not $Token) {
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$Repo/releases/download/v$Version/$name" -OutFile $OutFile -TimeoutSec 600
        return
    }
    $release = Invoke-RestMethod -UseBasicParsing -Uri "https://api.github.com/repos/$Repo/releases/tags/v$Version" -Headers (Get-GitHubHeaders $Token) -TimeoutSec 60
    $asset = @($release.assets | Where-Object { $_.name -eq $name } | Select-Object -First 1)
    if ($asset.Count -eq 0) { throw "asset $name non trovato nella release v$Version" }
    $headers = Get-GitHubHeaders $Token
    $headers['Accept'] = 'application/octet-stream'
    Invoke-WebRequest -UseBasicParsing -Uri $asset[0].url -Headers $headers -OutFile $OutFile -TimeoutSec 600
}

# Estrae un bundle (zip) in $Dest solo se contiene esclusivamente le voci ammesse (niente percorsi assoluti o "..",
# mai .env, updater\ o backups\). Lancia un'eccezione con il motivo in caso di rifiuto.
function Expand-PjBundle {
    param([string]$ZipPath, [string]$Dest)
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $allowed = @('docker-compose.yml', 'docker-compose.build.yml', '.env.example', 'CHANGELOG.md', 'VERSION', 'deploy')
    $destFull = [System.IO.Path]::GetFullPath($Dest).TrimEnd('\') + '\'
    $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)
    try {
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName
            if ($name.StartsWith('/') -or $name.StartsWith('\') -or $name -match '(^|[\\/])\.\.([\\/]|$)' -or $name -match '^[A-Za-z]:') {
                throw "bundle rejected: unsafe path '$name'"
            }
            $top = ($name -split '[\\/]')[0]
            if ($allowed -notcontains $top) { throw "bundle rejected: unexpected entry '$name'" }
        }
        foreach ($entry in $zip.Entries) {
            if ($entry.FullName.EndsWith('/')) { continue }
            $target = [System.IO.Path]::GetFullPath((Join-Path $Dest ($entry.FullName -replace '/', '\')))
            if (-not $target.StartsWith($destFull, [System.StringComparison]::OrdinalIgnoreCase)) { throw "bundle rejected: unsafe path '$($entry.FullName)'" }
            $parent = Split-Path -Parent $target
            if (-not (Test-Path -LiteralPath $parent)) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
        }
    }
    finally { $zip.Dispose() }
}

# Copia il contenuto di $Source sopra $Dest (sovrascrive i file, non cancella nulla)
function Copy-PjTree {
    param([string]$Source, [string]$Dest)
    if (-not (Test-Path -LiteralPath $Dest)) { New-Item -ItemType Directory -Path $Dest -Force | Out-Null }
    Get-ChildItem -LiteralPath $Source -Force | ForEach-Object {
        if ($_.PSIsContainer) { Copy-PjTree $_.FullName (Join-Path $Dest $_.Name) }
        else { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $Dest $_.Name) -Force }
    }
}
