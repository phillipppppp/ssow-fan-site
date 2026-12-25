# ============================================================
# The login for the SSoW indexer, for Whale World's gate.
#
#   Double-click tools/world-login.cmd: a small window asks for the
#   name and the password. Windows encrypts them for your user account
#   and keeps them outside of this folder, so they can never get into
#   the repo or OneDrive. Nobody sees them in a chat.
#
#   -Read    for tools/world-phone.js: hands them to the gate
#   -Forget  deletes them again
# ============================================================

param([switch]$Read, [switch]$Forget)

$file = Join-Path $env:LOCALAPPDATA 'whale-world\indexer.xml'

if ($Read) {
    if (Test-Path $file) {
        $login = (Import-Clixml $file).GetNetworkCredential()
        @{ user = $login.UserName; password = $login.Password } | ConvertTo-Json -Compress
    }
    exit
}
if ($Forget) {
    if (Test-Path $file) { Remove-Item $file }
    Write-Host 'The login is deleted.'
    exit
}

$login = $null
try { $login = Get-Credential -Message 'Name and password for indexer.secretsocietyofwhales.com' } catch { }
if (-not $login -or -not $login.UserName -or $login.Password.Length -eq 0) { Write-Host 'Nothing was saved.'; exit }
New-Item -ItemType Directory -Force (Split-Path $file) | Out-Null
$login | Export-Clixml $file
Write-Host 'Saved, only for you on this computer. Start Whale World again to use it.'
