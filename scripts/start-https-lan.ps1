param(
  [string]$LanAddress,
  [ValidateRange(1, 65535)][int]$Port = 3443,
  [string]$BackendUrl = 'http://127.0.0.1:3000'
)

$ErrorActionPreference = 'Stop'
Import-Module PKI -ErrorAction Stop
if (-not (Get-PSDrive -Name Cert -ErrorAction SilentlyContinue)) {
  throw 'The Windows certificate provider is unavailable. Run this script from PowerShell 7.'
}

if (-not $LanAddress) {
  $LanAddress = Get-NetIPConfiguration |
    Where-Object { $_.NetAdapter.Status -eq 'Up' -and $_.IPv4Address -and $_.IPv4DefaultGateway } |
    Select-Object -First 1 -ExpandProperty IPv4Address |
    Select-Object -ExpandProperty IPAddress
}
$parsedAddress = $null
if (-not [System.Net.IPAddress]::TryParse($LanAddress, [ref]$parsedAddress) -or
    $parsedAddress.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) {
  throw 'LanAddress must be a valid IPv4 address assigned to this computer.'
}
$localAddresses = Get-NetIPAddress -AddressFamily IPv4 | Select-Object -ExpandProperty IPAddress
if ($LanAddress -notin $localAddresses) { throw "LanAddress $LanAddress is not assigned to this computer." }

$localDirectory = Join-Path (Split-Path $PSScriptRoot -Parent) '..\.local\https'
New-Item -ItemType Directory -Path $localDirectory -Force | Out-Null
$rootSubject = 'CN=EthnoVigil Local Recipe CA'
$root = Get-ChildItem Cert:\CurrentUser\My |
  Where-Object { $_.Subject -eq $rootSubject -and $_.NotAfter -gt (Get-Date).AddDays(30) } |
  Sort-Object NotAfter -Descending | Select-Object -First 1
if (-not $root) {
  $root = New-SelfSignedCertificate -Type Custom -Subject $rootSubject -FriendlyName 'EthnoVigil Local Recipe CA' `
    -CertStoreLocation Cert:\CurrentUser\My -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 `
    -KeyExportPolicy Exportable -KeyUsage CertSign, CRLSign, DigitalSignature `
    -TextExtension @('2.5.29.19={critical}{text}ca=1&pathlength=1') -NotAfter (Get-Date).AddYears(2)
}

$leafSubject = "CN=$LanAddress"
$leaf = Get-ChildItem Cert:\CurrentUser\My |
  Where-Object { $_.Subject -eq $leafSubject -and $_.Issuer -eq $root.Subject -and $_.NotAfter -gt (Get-Date).AddDays(7) } |
  Sort-Object NotAfter -Descending | Select-Object -First 1
if (-not $leaf) {
  $leaf = New-SelfSignedCertificate -Type Custom -Subject $leafSubject -FriendlyName "EthnoVigil LAN $LanAddress" `
    -Signer $root -CertStoreLocation Cert:\CurrentUser\My -KeyAlgorithm RSA -KeyLength 2048 `
    -HashAlgorithm SHA256 -KeyExportPolicy Exportable -KeyUsage DigitalSignature, KeyEncipherment `
    -TextExtension @("2.5.29.17={text}ipaddress=$LanAddress", '2.5.29.19={critical}{text}ca=0', '2.5.29.37={text}1.3.6.1.5.5.7.3.1') `
    -NotAfter (Get-Date).AddMonths(6)
}

$caPath = Join-Path $localDirectory 'ethnovigil-local-ca.cer'
$pfxPath = Join-Path $localDirectory 'ethnovigil-lan.pfx'
Export-Certificate -Cert $root -FilePath $caPath -Force | Out-Null
$passwordText = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$password = ConvertTo-SecureString $passwordText -AsPlainText -Force
Export-PfxCertificate -Cert $leaf -FilePath $pfxPath -Password $password -Force | Out-Null

$env:ETHNOVIGIL_HTTPS_HOST = $LanAddress
$env:ETHNOVIGIL_HTTPS_PORT = [string]$Port
$env:ETHNOVIGIL_BACKEND_URL = $BackendUrl
$env:ETHNOVIGIL_TLS_PFX_PATH = $pfxPath
$env:ETHNOVIGIL_TLS_PFX_PASSWORD = $passwordText

Write-Host "Certificate authority: $caPath"
Write-Host "Android API URL: https://${LanAddress}:$Port/api"
Write-Host 'Press Ctrl+C to stop the HTTPS proxy.'
& node (Join-Path $PSScriptRoot 'https-lan-proxy.mjs')
