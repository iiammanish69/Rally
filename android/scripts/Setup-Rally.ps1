# Run locally on Windows 11. No private values are passed in command arguments.
[CmdletBinding()]
param([switch]$LocalOnly)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$repo = 'iiammanish69/Rally'
$branch = 'android/twa-v1.0.0'
$environmentName = 'rally-android-signing'
$api = "repos/$repo/environments/$environmentName"
$directory = Join-Path $env:LOCALAPPDATA 'RALLY-Signing'
$store = Join-Path $directory 'rally-release.p12'
$der = Join-Path $directory 'rally-public.der'
$association = Join-Path $directory 'assetlinks.json'
$tool = (Get-Command keytool.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if (!$LocalOnly) {
    $gh = (Get-Command gh.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    if ($env:GH_DEBUG) { throw 'Disable GH_DEBUG before configuring signing.' }
    $env:GH_HOST = 'github.com'
    $env:GH_PROMPT_DISABLED = '1'
    $me = & $gh api user | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $me.login -ne 'iiammanish69') {
        throw 'Run gh auth login --hostname github.com --web as the repository owner.'
    }
}

function Read-StorePassword([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        $secure.Dispose()
    }
}

function Invoke-StoreTool([string]$Arguments) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $tool
    $info.UseShellExecute = $false
    $info.Arguments = $Arguments + ' -storetype PKCS12 -storepass:env RALLY_LOCAL_PASSWORD -alias rally -keystore "' + $store + '"'
    $info.EnvironmentVariables['RALLY_LOCAL_PASSWORD'] = $password
    $proc = [Diagnostics.Process]::Start($info)
    try {
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) { throw 'Keytool failed. Check the password and JDK. No existing key was replaced.' }
    } finally { $proc.Dispose(); $info.EnvironmentVariables.Remove('RALLY_LOCAL_PASSWORD') }
}

function Set-EnvironmentSecret([string]$Name, [string]$Value) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $gh
    $info.Arguments = "secret set $Name --repo github.com/$repo --env $environmentName"
    $info.UseShellExecute = $false
    $info.RedirectStandardInput = $true
    $proc = [Diagnostics.Process]::Start($info)
    try {
        $proc.StandardInput.Write($Value)
        $proc.StandardInput.Close()
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) { throw "GitHub could not store $Name. Rerun with the same key." }
    } finally { $proc.Dispose() }
}

function Get-GitHubJson([string]$Path) {
    $result = & $gh api $Path
    if ($LASTEXITCODE -ne 0) { throw "Could not read $Path." }
    return ($result | ConvertFrom-Json)
}

function Send-GitHubJson([string]$Method, [string]$Path, [hashtable]$Body) {
    $Body | ConvertTo-Json -Depth 8 -Compress | & $gh api --method $Method $Path --input - --silent
    if ($LASTEXITCODE -ne 0) { throw "Could not configure $Path." }
}

New-Item -ItemType Directory -Path $directory -Force | Out-Null
if (Test-Path (Join-Path $directory '.git')) { throw 'Keep the signing folder outside Git.' }
$existing = Test-Path -LiteralPath $store
if (!$existing) {
    if (Test-Path -LiteralPath $der) { throw 'Restore your original keystore from backup before continuing.' }
    Write-Host 'First release only. If you already have a RALLY release key, stop and restore it first.'
    Write-Host 'Save a new random password of at least 20 characters in your password manager.'
} else { Write-Host 'Using the existing release keystore. It will not be replaced.' }
$password = $null
try {
    $password = Read-StorePassword 'Keystore password (hidden)'
    if ($password -cnotmatch '^[!-~]{20,128}$') { throw 'Use 20 to 128 printable ASCII characters without spaces.' }
    if (!$existing) {
        if ($password -cne (Read-StorePassword 'Confirm password (hidden)')) { throw 'Passwords do not match.' }
        Invoke-StoreTool '-genkeypair -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 10000 -dname "CN=RALLY, O=Orbitat"'
    }
    $tempCert = Join-Path $directory ([Guid]::NewGuid().ToString() + '.der')
    try {
        Invoke-StoreTool ('-exportcert -file "' + $tempCert + '"')
        $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($tempCert)
        if ($cert.Subject -match 'Android Debug' -or $cert.NotAfter -lt (Get-Date) -or $cert.NotBefore -gt (Get-Date)) {
            throw 'A current, non-debug certificate is required.'
        }
        $hex = (Get-FileHash -Algorithm SHA256 -LiteralPath $tempCert).Hash
        $pin = $hex -replace '(..)(?=.)','$1:'
        if ((Test-Path -LiteralPath $der) -and (Get-FileHash -Algorithm SHA256 -LiteralPath $der).Hash -ne $hex) {
            throw 'The public certificate differs from the backup. No secrets were changed.'
        }
        [IO.File]::Copy($tempCert,$der,$true)
    } finally { Remove-Item -LiteralPath $tempCert -ErrorAction SilentlyContinue }
    $statement = @{ relation = @('delegate_permission/common.handle_all_urls')
        target = @{ namespace = 'android_app'; package_name = 'in.orbitat.rally'; sha256_cert_fingerprints = @($pin) } }
    $json = ConvertTo-Json -InputObject @($statement) -Depth 6
    [IO.File]::WriteAllText($association, $json, [Text.UTF8Encoding]::new($false))
    Write-Host "PUBLIC SHA-256: $pin"
    Write-Host "Public file to share: $association"
    Write-Host "Keep private and back up twice: $store"
    if ($LocalOnly) { return }

    # Use a dedicated environment. Refuse to weaken or repurpose existing rules.
    $list = Get-GitHubJson "repos/$repo/environments?per_page=100"
    if ($list.total_count -gt 100) { throw 'Review existing environments before proceeding.' }
    if (!($list.environments | Where-Object { $_.name -eq $environmentName })) {
        Send-GitHubJson 'PUT' $api @{ reviewers = @(@{ type = 'User'; id = $me.id })
            prevent_self_review = $false
            deployment_branch_policy = @{ protected_branches = $false; custom_branch_policies = $true } }
    }
    $remote = Get-GitHubJson $api
    $review = @($remote.protection_rules | Where-Object { $_.type -eq 'required_reviewers' })
    if ($review.Count -ne 1 -or $review[0].reviewers.Count -ne 1 -or
        $review[0].reviewers[0].type -ne 'User' -or $review[0].reviewers[0].reviewer.id -ne $me.id -or
        !$remote.deployment_branch_policy.custom_branch_policies) {
        throw 'Signing environment protections differ. No signing secrets were uploaded.'
    }
    $policyPath = "$api/deployment-branch-policies"
    $policies = Get-GitHubJson $policyPath
    if ($policies.total_count -eq 0) {
        Send-GitHubJson 'POST' $policyPath @{ name = $branch; type = 'branch' }
        $policies = Get-GitHubJson $policyPath
    }
    if ($policies.total_count -ne 1 -or $policies.branch_policies[0].name -ne $branch -or
        $policies.branch_policies[0].type -ne 'branch') { throw 'Unexpected signing branch rules. Stopping.' }
    $vars = Get-GitHubJson "$api/variables"
    $saved = @($vars.variables | Where-Object { $_.name -eq 'RALLY_SIGNING_SHA256' })
    $stored = Get-GitHubJson "$api/secrets"
    if ($saved.Count -eq 0) {
        if ($stored.total_count -ne 0) { throw 'Existing secrets have no pinned certificate. Review before changing.' }
        Send-GitHubJson 'POST' "$api/variables" @{ name = 'RALLY_SIGNING_SHA256'; value = $pin }
    }
    if ((Get-GitHubJson "$api/variables/RALLY_SIGNING_SHA256").value -cne $pin) {
        throw 'The GitHub signing fingerprint differs. Do not replace your original key.'
    }
    Set-EnvironmentSecret 'RALLY_KEYSTORE_BASE64' ([Convert]::ToBase64String([IO.File]::ReadAllBytes($store)))
    Set-EnvironmentSecret 'RALLY_STORE_PASSWORD' $password
    $names = @((Get-GitHubJson "$api/secrets").secrets | ForEach-Object { $_.name })
    if ($names -notcontains 'RALLY_KEYSTORE_BASE64' -or $names -notcontains 'RALLY_STORE_PASSWORD') {
        throw 'Missing signing secrets. Retry with the same keystore.'
    }
    Write-Host 'GitHub signing setup complete. Share only assetlinks.json or the PUBLIC SHA-256.'
} finally { $password = $null }
