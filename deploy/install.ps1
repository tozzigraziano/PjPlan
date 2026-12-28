# Installatore di PjPlan per Windows (Docker Desktop). Idempotente: si puo rilanciare senza perdere dati ne segreti.
#
#   Da una PowerShell AMMINISTRATORE (non ISE), nella cartella estratta del bundle di deploy:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\install.ps1
#
# I file vengono copiati in C:\PjPlan (-InstallDir). Con -Version X.Y.Z scarica invece quel bundle da GitHub.
# Se un'opzione manca, l'installatore chiede (oppure usa il default con -Unattended).
#
# Parametri:
#   -InstallDir <cartella>     cartella di installazione, default C:\PjPlan (evita percorsi con spazi)
#   -Version <X.Y.Z|latest>    versione da scaricare da GitHub; default: quella del bundle in uso
#   -Source <cartella>         usa i file di una cartella locale (bundle estratto o checkout)
#   -Unattended                nessuna domanda: valori di default per quanto non indicato
#   -AdminEmail <email>        amministratore iniziale (default admin@example.com)
#   -AdminPassword <pwd>       password iniziale, minimo 8 caratteri; se manca ne genera una e la stampa UNA SOLA VOLTA
#   -HostName <nome|IP>        nome host o IP con cui gli utenti aprono l'app (default: IP della macchina)
#   -TlsMode <modo>            internal (default) | acme | dns | custom
#   -AcmeDnsDirective <dir>    solo con dns: direttiva del provider, es. "cloudflare TOKEN"
#   -HttpPort <n> -HttpsPort <n>   porte pubblicate, default 80 e 443
#   -BackupDir <cartella>      cartella dei backup, default <InstallDir>\backups
#   -BackupTime <HH:MM>        orario del backup notturno, default 03:00
#   -Image <nome> -Tag <tag>   immagine e tag (PJPLAN_IMAGE / PJPLAN_TAG), solo per immagini proprie o locali
#   -Repo <owner/nome> -UpdateToken <token>   repository delle release e token read-only per repository privati
#   -GhcrUser <utente> -GhcrToken <token>     docker login ghcr.io per un pacchetto privato (token read:packages)
#   -InstallDocker             se Docker manca, lo installa con winget (Docker Desktop; richiede riavvio e WSL2)
#   -NoFirewall                non crea le regole di Windows Firewall
#   -NoAgent                   non installa l'agente di aggiornamento (UPDATER_MODE=none)
#   -NoTask                    non crea l'Attivita pianificata dell'agente (lo avvii a mano o altrove)
#   -TaskUser <DOMINIO\utente> utente con cui parte l'agente al logon (default: utente corrente). Docker Desktop
#                              funziona solo con una sessione utente aperta: abilita "Start Docker Desktop when you
#                              sign in" e l'accesso automatico a Windows (o usa una VM Linux: vedi docs/install-windows.md)
#   -SkipStart                 prepara tutto ma non avvia lo stack
[CmdletBinding()]
param(
    [string]$InstallDir = 'C:\PjPlan',
    [string]$Version = '',
    [string]$Source = '',
    [switch]$Unattended,
    [string]$AdminEmail = '',
    [string]$AdminPassword = '',
    [string]$HostName = '',
    [ValidateSet('', 'internal', 'acme', 'dns', 'custom')][string]$TlsMode = '',
    [string]$AcmeDnsDirective = '',
    [int]$HttpPort = 0,
    [int]$HttpsPort = 0,
    [string]$BackupDir = '',
    [string]$BackupTime = '',
    [string]$Image = '',
    [string]$Tag = '',
    [string]$Repo = '',
    [string]$UpdateToken = '',
    [string]$GhcrUser = '',
    [string]$GhcrToken = '',
    [switch]$InstallDocker,
    [switch]$NoFirewall,
    [switch]$NoAgent,
    [switch]$NoTask,
    [string]$TaskUser = '',
    [switch]$SkipStart,
    [switch]$Help
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$script:SelfPath = $MyInvocation.MyCommand.Path
$script:SelfDir = Split-Path -Parent $script:SelfPath
if ($Help) {
    Get-Content -LiteralPath $script:SelfPath | Select-Object -Skip 1 -First 34 | ForEach-Object { $_ -replace '^# ?', '' }
    exit 0
}
if (-not (Test-Path -LiteralPath (Join-Path $script:SelfDir 'updater\common.ps1'))) {
    Write-Host 'Non trovo updater\common.ps1 accanto a install.ps1: lancia lo script dalla cartella deploy\ del bundle o del repository.'
    exit 1
}
. (Join-Path $script:SelfDir 'updater\common.ps1')

function Write-Step { param([string]$Text) Write-Host ''; Write-Host "==> $Text" }
function Stop-Install { param([string]$Text) Write-Host "ERRORE: $Text"; exit 1 }

# Le variabili d'ambiente con gli stessi nomi di .env fanno da default (come nell'installatore Linux)
function Get-EnvDefault { param([string]$Current, [string]$Name) if ($Current) { return $Current } return [string][Environment]::GetEnvironmentVariable($Name) }
$AdminEmail = Get-EnvDefault $AdminEmail 'ADMIN_EMAIL'
$AdminPassword = Get-EnvDefault $AdminPassword 'ADMIN_PASSWORD'
$HostName = Get-EnvDefault $HostName 'PJPLAN_HOST'
$TlsMode = Get-EnvDefault $TlsMode 'TLS_MODE'
$AcmeDnsDirective = Get-EnvDefault $AcmeDnsDirective 'ACME_DNS_DIRECTIVE'
$BackupDir = Get-EnvDefault $BackupDir 'BACKUP_DIR'
$BackupTime = Get-EnvDefault $BackupTime 'BACKUP_TIME'
$Image = Get-EnvDefault $Image 'PJPLAN_IMAGE'
$Tag = Get-EnvDefault $Tag 'PJPLAN_TAG'
$Repo = Get-EnvDefault $Repo 'GITHUB_REPO'
$UpdateToken = Get-EnvDefault $UpdateToken 'UPDATE_CHECK_TOKEN'
if ($HttpPort -eq 0 -and $env:HTTP_PORT) { $HttpPort = [int]$env:HTTP_PORT }
if ($HttpsPort -eq 0 -and $env:HTTPS_PORT) { $HttpsPort = [int]$env:HTTPS_PORT }
if (-not $Version -and $env:PJPLAN_VERSION) { $Version = $env:PJPLAN_VERSION }
if (-not $Source -and $env:PJPLAN_SOURCE) { $Source = $env:PJPLAN_SOURCE }
$Version = $Version.TrimStart('v')

$interactive = (-not $Unattended) -and [Environment]::UserInteractive -and ($Host.Name -ne 'Default Host')
function Read-Value {
    param([string]$Current, [string]$Prompt, [string]$Default)
    if ($Current) { return $Current }
    if ($interactive) {
        $answer = Read-Host "$Prompt [$Default]"
        if ($answer) { return $answer }
    }
    return $Default
}

# --- 1. Privilegi ---------------------------------------------------------------------------------------------
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$wantTask = (-not $NoAgent) -and (-not $NoTask)
if (-not $isAdmin -and ((-not $NoFirewall) -or $wantTask -or $InstallDocker)) {
    Stop-Install "servono i privilegi di amministratore (firewall, Attivita pianificata, installazione di Docker): riapri PowerShell con 'Esegui come amministratore' oppure usa -NoFirewall -NoTask."
}

# --- 2. Docker ---------------------------------------------------------------------------------------------------
Write-Step 'Verifica di Docker'
function Test-DockerEngine {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { return $false }
    return ((Invoke-Native 'docker' @('version', '--format', '{{.Server.Version}}')).Code -eq 0)
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    if ($InstallDocker) {
        if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { Stop-Install 'winget non disponibile: installa Docker Desktop a mano da https://www.docker.com/products/docker-desktop/ e rilancia.' }
        Write-Host 'Installo Docker Desktop con winget (richiede alcuni minuti)...'
        & winget install -e --id Docker.DockerDesktop --accept-package-agreements --accept-source-agreements
        Write-Host ''
        Write-Host 'Docker Desktop e stato installato. Ora:'
        Write-Host '  1. riavvia Windows se richiesto (WSL2 puo richiederlo);'
        Write-Host '  2. avvia Docker Desktop, accetta la licenza e attendi "Engine running";'
        Write-Host '  3. in Settings > General abilita "Start Docker Desktop when you sign in";'
        Write-Host '  4. rilancia questo installatore.'
        exit 3
    }
    Write-Host 'Docker non e installato. Installa Docker Desktop (con backend WSL2):'
    Write-Host '  winget install -e --id Docker.DockerDesktop     (poi riavvia e avvia Docker Desktop)'
    Write-Host '  oppure https://www.docker.com/products/docker-desktop/'
    Write-Host 'Puoi anche rilanciare questo script con -InstallDocker. Alternative senza Docker Desktop: docs/install-windows.md.'
    exit 3
}
if (-not (Test-DockerEngine)) {
    $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (Test-Path -LiteralPath $desktop) {
        Write-Host 'Il motore Docker non risponde: avvio Docker Desktop e attendo (massimo 3 minuti)...'
        Start-Process -FilePath $desktop
        $deadline = (Get-Date).AddMinutes(3)
        while (-not (Test-DockerEngine) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 5 }
    }
    if (-not (Test-DockerEngine)) { Stop-Install 'il motore Docker non risponde: avvia Docker Desktop, attendi "Engine running" e rilancia.' }
}
$composeVersion = ((Invoke-Native 'docker' @('compose', 'version', '--short')).StdOut -join '').Trim().TrimStart('v')
$composeCore = Get-SemverCore $composeVersion
if (-not $composeCore -or -not (($composeCore -eq '2.24.0') -or (Test-SemverGreater $composeCore '2.24.0'))) {
    Stop-Install "serve Docker Compose 2.24 o successivo (trovato: '$composeVersion'). Aggiorna Docker Desktop."
}
Write-Host "Docker $((Invoke-Native 'docker' @('version', '--format', '{{.Server.Version}}')).StdOut -join ''), Compose $composeVersion"

# --- 3. File di deploy ---------------------------------------------------------------------------------------
Write-Step "File di deploy in $InstallDir"
if (-not (Test-Path -LiteralPath $InstallDir)) { New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null }
$InstallDir = (Resolve-Path -LiteralPath $InstallDir).ProviderPath.TrimEnd('\')
if ($InstallDir -match '\s') { Write-Host "ATTENZIONE: il percorso contiene spazi: funziona, ma i bind mount di Docker Desktop sono piu affidabili senza." }
$env:PJPLAN_DIR = $InstallDir
Initialize-PjPaths $InstallDir

function Copy-Deploy {
    param([string]$Src)
    if (-not ((Test-Path -LiteralPath (Join-Path $Src 'docker-compose.yml')) -and (Test-Path -LiteralPath (Join-Path $Src 'deploy')))) { Stop-Install "$Src non contiene docker-compose.yml e deploy\." }
    if ((Resolve-Path -LiteralPath $Src).ProviderPath.TrimEnd('\') -ieq $InstallDir) { Write-Host 'I file sono gia nella cartella di installazione.'; return }
    foreach ($item in @('docker-compose.yml', 'docker-compose.build.yml', '.env.example', 'CHANGELOG.md', 'VERSION', 'deploy')) {
        $from = Join-Path $Src $item
        if (-not (Test-Path -LiteralPath $from)) { continue }
        if ((Get-Item -LiteralPath $from).PSIsContainer) { Copy-PjTree $from (Join-Path $InstallDir $item) }
        else { Copy-Item -LiteralPath $from -Destination (Join-Path $InstallDir $item) -Force }
    }
    $versionFile = Join-Path $Src 'VERSION'
    $package = Join-Path $Src 'package.json'
    if (-not (Test-Path -LiteralPath $versionFile) -and (Test-Path -LiteralPath $package)) {
        $v = (Get-Content -LiteralPath $package -Raw | ConvertFrom-Json).version
        [System.IO.File]::WriteAllText((Join-Path $InstallDir 'VERSION'), "$v`n", $script:Utf8NoBom)
    }
}

# Script shell, compose e .env.example con fine riga LF (un checkout Windows puo averli in CRLF)
function ConvertTo-LfFiles {
    $targets = @(Get-ChildItem -LiteralPath (Join-Path $InstallDir 'deploy') -Recurse -Filter '*.sh' -File)
    foreach ($name in @('docker-compose.yml', 'docker-compose.build.yml', '.env.example')) {
        $p = Join-Path $InstallDir $name
        if (Test-Path -LiteralPath $p) { $targets += Get-Item -LiteralPath $p }
    }
    $targets += @(Get-ChildItem -LiteralPath (Join-Path $InstallDir 'deploy') -Recurse -Filter '*.yml' -File)
    foreach ($f in $targets) {
        $text = [System.IO.File]::ReadAllText($f.FullName)
        if ($text.Contains("`r")) { [System.IO.File]::WriteAllText($f.FullName, $text.Replace("`r`n", "`n"), $script:Utf8NoBom) }
    }
}

$needFiles = $true
if (-not $Source -and -not $Version) {
    if ((Test-Path -LiteralPath $script:ComposeFile) -and (Test-Path -LiteralPath $script:EnvFile)) {
        Write-Host 'Installazione esistente: i file di deploy restano quelli attuali (usa -Version o -Source per aggiornarli).'
        $needFiles = $false
    }
    elseif (Test-Path -LiteralPath (Join-Path $script:SelfDir '..\docker-compose.yml')) { $Source = (Resolve-Path -LiteralPath (Join-Path $script:SelfDir '..')).ProviderPath }
    else { $Version = 'latest' }
}
if ($needFiles) {
    if ($Source) {
        Write-Host "Sorgente locale: $Source"
        Copy-Deploy $Source
    }
    else {
        $repoName = $Repo
        if (-not $repoName) { $repoName = Get-EnvValue $script:EnvFile 'GITHUB_REPO' }
        if (-not $repoName) { $repoName = 'tozzigraziano/PjPlan' }
        if ($Version -eq 'latest') {
            Write-Host "Cerco l'ultima release di $repoName..."
            $Version = Get-PjLatestRelease $repoName $UpdateToken
            if (-not $Version) { Stop-Install "impossibile leggere l'ultima release di $repoName (nessuna release pubblicata, rete o repository privato senza -UpdateToken)." }
        }
        if (-not (Test-Semver $Version)) { Stop-Install "versione non valida: $Version (usa X.Y.Z)." }
        $work = Join-Path ([System.IO.Path]::GetTempPath()) ('pjplan-install-' + [guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path (Join-Path $work 'x') -Force | Out-Null
        try {
            Write-Host "Scarico il bundle di deploy $Version da $repoName..."
            try { Save-PjBundle $repoName $Version (Join-Path $work 'bundle.zip') $UpdateToken } catch { Stop-Install "download del bundle pjplan-deploy-$Version.zip non riuscito: $($_.Exception.Message)" }
            try { Expand-PjBundle (Join-Path $work 'bundle.zip') (Join-Path $work 'x') } catch { Stop-Install "bundle non valido: $($_.Exception.Message)" }
            Copy-Deploy (Join-Path $work 'x')
        }
        finally { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
    }
    ConvertTo-LfFiles
}
$examplePath = Join-Path $InstallDir '.env.example'
if (-not (Test-Path -LiteralPath $examplePath)) { Stop-Install ".env.example mancante in $InstallDir." }

# --- 4. Configurazione (.env) ----------------------------------------------------------------------------------
Write-Step 'Configurazione (.env)'
$newEnv = -not (Test-Path -LiteralPath $script:EnvFile)
$finalEnvFile = $script:EnvFile
$generatedPassword = ''
if ($newEnv) {
    # Il nuovo .env si prepara in .env.new e si rinomina solo a configurazione completa: un errore a meta non lascia un .env incompleto
    $script:EnvFile = "$finalEnvFile.new"
    Remove-Item -LiteralPath $script:EnvFile -Force -ErrorAction SilentlyContinue
    Write-Host 'Creo .env con segreti casuali.'
    $defaultHost = ''
    try {
        $defaultHost = @([System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) | Where-Object { $_.AddressFamily -eq 'InterNetwork' -and -not $_.ToString().StartsWith('127.') -and -not $_.ToString().StartsWith('169.254.') } | ForEach-Object { $_.ToString() } | Select-Object -First 1)[0]
    }
    catch { }
    if (-not $defaultHost) { $defaultHost = [System.Net.Dns]::GetHostName() }
    $HostName = Read-Value $HostName 'Nome host o IP con cui gli utenti apriranno PjPlan' $defaultHost
    $TlsMode = Read-Value $TlsMode 'Modalita HTTPS (internal = CA interna, acme, dns, custom)' 'internal'
    if ($HttpPort -eq 0) { $HttpPort = [int](Read-Value '' 'Porta HTTP' '80') }
    if ($HttpsPort -eq 0) { $HttpsPort = [int](Read-Value '' 'Porta HTTPS' '443') }
    $AdminEmail = Read-Value $AdminEmail "Email dell'amministratore" 'admin@example.com'
    if (-not $AdminPassword -and $interactive) {
        $secure = Read-Host "Password dell'amministratore (invio = generata automaticamente)" -AsSecureString
        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try { $AdminPassword = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    }
    $BackupTime = Read-Value $BackupTime 'Orario del backup notturno (HH:MM)' '03:00'
    $BackupDir = Read-Value $BackupDir 'Cartella dei backup (meglio su un altro disco o una condivisione di rete)' (Join-Path $InstallDir 'backups')
    if (-not $AdminPassword) { $AdminPassword = New-RandomPassword 20; $generatedPassword = $AdminPassword }
    Copy-Item -LiteralPath $examplePath -Destination $script:EnvFile
    foreach ($key in @('POSTGRES_PASSWORD', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET')) {
        if (-not (Get-EnvValue $script:EnvFile $key)) {
            if ($key -eq 'POSTGRES_PASSWORD') { Set-EnvValue $script:EnvFile $key (New-RandomHex 24) } else { Set-EnvValue $script:EnvFile $key (New-RandomHex 48) }
        }
    }
    $tagDefault = 'latest'
    $versionFile = Join-Path $InstallDir 'VERSION'
    if (Test-Path -LiteralPath $versionFile) {
        $v = ([System.IO.File]::ReadAllText($versionFile)).Trim()
        if (Test-Semver $v) { $tagDefault = $v }
    }
    if (-not $Tag) { $Tag = $tagDefault }
}
else {
    Write-Host 'Esiste gia: non viene riscritto ne i segreti rigenerati. Aggiungo solo le chiavi nuove.'
    $added = @(Merge-EnvFile $examplePath $script:EnvFile)
    if ($added.Count -gt 0) { Write-Host "Chiavi aggiunte: $($added -join ' ')" }
}

if ($HostName -and $HostName -notmatch '^[A-Za-z0-9._:-]+$') { Stop-Install "nome host non valido: $HostName" }
if ($BackupTime -and $BackupTime -notmatch '^([01][0-9]|2[0-3]):[0-5][0-9]$') { Stop-Install "orario di backup non valido (HH:MM): $BackupTime" }
foreach ($port in @($HttpPort, $HttpsPort)) { if ($port -ne 0 -and ($port -lt 1 -or $port -gt 65535)) { Stop-Install "porta non valida: $port" } }
if ($AdminEmail -and $AdminEmail -notmatch '^[^\s@]+@[^\s@]+$') { Stop-Install "email non valida: $AdminEmail" }
if ($newEnv -and $AdminPassword.Length -lt 8) { Stop-Install "la password dell'amministratore deve avere almeno 8 caratteri." }

function Set-EnvIf { param([string]$Key, [string]$Value) if ($Value) { Set-EnvValue $script:EnvFile $Key $Value } }
Set-EnvIf 'PJPLAN_TAG' $Tag
Set-EnvIf 'PJPLAN_IMAGE' $Image
Set-EnvIf 'PJPLAN_HOST' $HostName
Set-EnvIf 'TLS_MODE' $TlsMode
Set-EnvIf 'ACME_DNS_DIRECTIVE' $AcmeDnsDirective
if ($HttpPort -ne 0) { Set-EnvValue $script:EnvFile 'HTTP_PORT' ([string]$HttpPort) }
if ($HttpsPort -ne 0) { Set-EnvValue $script:EnvFile 'HTTPS_PORT' ([string]$HttpsPort) }
Set-EnvIf 'ADMIN_EMAIL' $AdminEmail
if ($newEnv) { Set-EnvIf 'ADMIN_PASSWORD' $AdminPassword }
Set-EnvIf 'BACKUP_TIME' $BackupTime
# Un percorso diverso dal default (.\backups) va scritto con "/" (compose lo accetta sia con spazi sia con lettere di unita)
if ($BackupDir -and (($BackupDir.TrimEnd('\') -ine (Join-Path $InstallDir 'backups')) -or -not $newEnv)) { Set-EnvValue $script:EnvFile 'BACKUP_DIR' ($BackupDir -replace '\\', '/') }
Set-EnvIf 'GITHUB_REPO' $Repo
Set-EnvIf 'UPDATE_CHECK_TOKEN' $UpdateToken
if ($NoAgent) { Set-EnvValue $script:EnvFile 'UPDATER_MODE' 'none' }
elseif ($newEnv) { Set-EnvValue $script:EnvFile 'UPDATER_MODE' 'agent' }

# CORS_ORIGIN deve coincidere con l'URL che gli utenti digitano: lo ricalcola solo se host/porta sono stati indicati ora
if ($newEnv -or $HostName -or $HttpsPort -ne 0) {
    $h = Get-EnvValue $script:EnvFile 'PJPLAN_HOST'
    $p = Get-EnvValue $script:EnvFile 'HTTPS_PORT'
    if (-not $p) { $p = '443' }
    if ($p -eq '443') { Set-EnvValue $script:EnvFile 'CORS_ORIGIN' "https://$h" } else { Set-EnvValue $script:EnvFile 'CORS_ORIGIN' "https://${h}:$p" }
}

if ($newEnv) {
    Move-Item -LiteralPath $script:EnvFile -Destination $finalEnvFile -Force
    $script:EnvFile = $finalEnvFile
}
$hostV = Get-EnvValue $script:EnvFile 'PJPLAN_HOST'
$httpPortV = Get-EnvValue $script:EnvFile 'HTTP_PORT'; if (-not $httpPortV) { $httpPortV = '80' }
$httpsPortV = Get-EnvValue $script:EnvFile 'HTTPS_PORT'; if (-not $httpsPortV) { $httpsPortV = '443' }
$tlsV = Get-EnvValue $script:EnvFile 'TLS_MODE'; if (-not $tlsV) { $tlsV = 'internal' }
if ($tlsV -eq 'acme' -and $httpPortV -ne '80') { Write-Host 'ATTENZIONE: TLS_MODE=acme (HTTP-01) richiede HTTP_PORT=80 raggiungibile da Internet: con altre porte il certificato non verra emesso.' }
if ($tlsV -eq 'dns' -and -not (Get-EnvValue $script:EnvFile 'ACME_DNS_DIRECTIVE')) { Write-Host 'ATTENZIONE: TLS_MODE=dns richiede ACME_DNS_DIRECTIVE e un''immagine di Caddy con il plugin DNS (CADDY_IMAGE): vedi docs/deploy-overview.md.' }
Write-Host "Host: $hostV, HTTPS: $tlsV, porte: $httpPortV/$httpsPortV, CORS_ORIGIN: $(Get-EnvValue $script:EnvFile 'CORS_ORIGIN')"

# --- 5. Cartelle condivise ---------------------------------------------------------------------------------
Write-Step 'Cartelle di lavoro'
$updaterHostDir = Get-PjDirSetting 'PJPLAN_UPDATER_DIR' './updater'
$backupHostDir = Get-PjDirSetting 'BACKUP_DIR' './backups'
foreach ($d in @($updaterHostDir, $backupHostDir)) {
    if (-not (Test-Path -LiteralPath $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}
Write-Host "Aggiornamenti: $updaterHostDir"
Write-Host "Backup:        $backupHostDir"

# --- 6. Registry privato, firewall ---------------------------------------------------------------------------
if ($GhcrUser -and $GhcrToken) {
    Write-Step 'Accesso a ghcr.io'
    $GhcrToken | & docker login ghcr.io -u $GhcrUser --password-stdin
    if ($LASTEXITCODE -ne 0) { Stop-Install 'docker login ghcr.io non riuscito.' }
}

if (-not $NoFirewall) {
    Write-Step 'Windows Firewall'
    foreach ($rule in @(@('PjPlan HTTP', $httpPortV), @('PjPlan HTTPS', $httpsPortV))) {
        Get-NetFirewallRule -DisplayName $rule[0] -ErrorAction SilentlyContinue | Remove-NetFirewallRule
        New-NetFirewallRule -DisplayName $rule[0] -Direction Inbound -Protocol TCP -LocalPort ([int]$rule[1]) -Action Allow -Profile Domain, Private | Out-Null
        Write-Host "Regola '$($rule[0])': TCP $($rule[1]) (profili Dominio e Privato)."
    }
}
else { Write-Host 'Firewall: nessuna modifica (-NoFirewall).' }

# --- 7. Agente di aggiornamento (Attivita pianificata) ----------------------------------------------------
$updaterMode = Get-EnvValue $script:EnvFile 'UPDATER_MODE'
if (-not $NoAgent -and $updaterMode -eq 'agent' -and -not $NoTask) {
    Write-Step 'Agente di aggiornamento (Attivita pianificata "PjPlan Updater")'
    if (-not $TaskUser) { $TaskUser = "$env:USERDOMAIN\$env:USERNAME" }
    $agent = (Join-Path $InstallDir 'deploy\updater\updater.ps1') -replace "'", "''"
    $project = ''
    if ($env:PJPLAN_PROJECT) { $project = "`$env:PJPLAN_PROJECT='$($env:PJPLAN_PROJECT -replace "'", "''")'; " }
    # Il ciclo rilancia l'agente se esce (ad esempio dopo aver aggiornato il proprio script)
    $command = "$project`$env:PJPLAN_DIR='$($InstallDir -replace "'", "''")'; while (`$true) { & '$agent'; Start-Sleep -Seconds 5 }"
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$command`"" -WorkingDirectory $InstallDir
    $trigger = New-ScheduledTaskTrigger -AtLogOn -User $TaskUser
    $principalTask = New-ScheduledTaskPrincipal -UserId $TaskUser -LogonType Interactive -RunLevel Highest
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
    if (Get-ScheduledTask -TaskName 'PjPlan Updater' -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName 'PjPlan Updater' -Confirm:$false }
    Register-ScheduledTask -TaskName 'PjPlan Updater' -Action $action -Trigger $trigger -Principal $principalTask -Settings $settings -Description 'Agente di aggiornamento di PjPlan (esegue le richieste dell amministratore: backup, pull, riavvio, rollback).' | Out-Null
    Start-ScheduledTask -TaskName 'PjPlan Updater'
    Write-Host "Attivita pianificata installata e avviata (parte al logon di $TaskUser)."
    Write-Host 'Perche l''agente funzioni dopo un riavvio, Docker Desktop deve partire all''accesso (Settings > General > Start Docker Desktop when you sign in) e Windows deve accedere in automatico (oppure usa una VM Linux).'
}
elseif ($NoTask) { Write-Host 'Attivita pianificata non creata (-NoTask). Per eseguire gli aggiornamenti richiesti dall''app avvia a mano deploy\updater\updater.ps1.' }

# --- 8. Avvio e verifica ----------------------------------------------------------------------------------
if ($SkipStart) { Write-Host "Avvio saltato (-SkipStart). Quando vuoi: cd $InstallDir ; docker compose up -d"; exit 0 }
Write-Step 'Avvio dello stack (la prima volta scarica le immagini)'
$up = Invoke-Compose @('up', '-d') -Log
if ($up.Code -ne 0) { Stop-Install "docker compose up non riuscito: controlla il messaggio sopra (immagine non trovata? per un pacchetto privato usa -GhcrUser/-GhcrToken)." }
Write-Step "Attendo che l'app sia pronta (fino a 5 minuti)"
$err = Wait-PjHealthy 300 ''
if ($err) {
    Write-Host "ATTENZIONE: l'app non e diventata healthy: $err"
    Write-Host "Log: cd $InstallDir ; docker compose logs --tail 100 app"
    exit 1
}
Write-Host "App pronta: versione $(Get-PjAppVersion)."

$url = "https://$hostV"
if ($httpsPortV -ne '443') { $url = "${url}:$httpsPortV" }
$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
if ($curl) {
    $curlArgs = @('-ksS', '--max-time', '15')
    if ($hostV -notmatch '^[0-9.]+$' -and $hostV -notmatch ':') { $curlArgs += @('--resolve', "${hostV}:${httpsPortV}:127.0.0.1") }
    $body = (Invoke-Native $curl.Source ($curlArgs + "https://${hostV}:${httpsPortV}/api/v1/health")).StdOut -join ''
    if ($body -match '"status"') { Write-Host "Verifica HTTPS riuscita: $url/api/v1/health" }
    else { Write-Host "ATTENZIONE: il proxy HTTPS non risponde ancora su $url (con TLS_MODE=internal il primo certificato richiede qualche secondo): controlla docker compose logs caddy." }
}

Write-Host ''
Write-Host '=============================================================='
Write-Host ' PjPlan e installato'
Write-Host '=============================================================='
Write-Host " Indirizzo:        $url"
Write-Host " Amministratore:   $(Get-EnvValue $script:EnvFile 'ADMIN_EMAIL')"
if ($generatedPassword) {
    Write-Host " Password:         $generatedPassword"
    Write-Host "   (generata ora e mostrata UNA SOLA VOLTA: annotala e cambiala dall'app dopo il primo accesso)"
}
elseif ($newEnv) { Write-Host " Password:         quella indicata (cambiala dall'app dopo il primo accesso)" }
else { Write-Host ' Password:         invariata (installazione esistente)' }
if ($tlsV -eq 'internal') {
    Write-Host ''
    Write-Host ' HTTPS con CA interna: per evitare gli avvisi del browser installa il certificato radice su ogni PC.'
    Write-Host "   Scaricalo da http://${hostV}:${httpPortV}/pjplan-root-ca.crt  (istruzioni: docs/deploy-overview.md)"
    Write-Host '   Su Windows (PowerShell amministratore): certutil -addstore -f Root pjplan-root-ca.crt'
}
Write-Host ''
Write-Host " Cartella di installazione: $InstallDir"
Write-Host " Configurazione:            $($script:EnvFile) (segreti: non condividerla ne committarla)"
Write-Host " Backup (notturni):         $backupHostDir"
Write-Host " Richieste di aggiornamento: $updaterHostDir (log: update.log)"
Write-Host " Log dell'app:              cd $InstallDir ; docker compose logs -f app"
Write-Host " Aggiornare:                dall'app (amministratore) oppure $InstallDir\deploy\update.ps1"
Write-Host " Ricorda: copia i backup anche fuori da questa macchina (regola 3-2-1, docs/deploy-overview.md)."
Write-Host '=============================================================='
