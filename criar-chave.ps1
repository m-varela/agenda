# Cria a chave que assina o APK (PKCS12), fora do repositório. Execute uma única vez.
param([string]$Chave = "$env:USERPROFILE\agenda2027-chave.p12")
$ErrorActionPreference = 'Stop'
if (Test-Path $Chave) { throw "Já existe uma chave em $Chave. Não a substitua: sem ela não é possível atualizar o app já instalado." }
$openssl = 'C:\Program Files\Git\mingw64\bin\openssl.exe', 'C:\Program Files\Git\usr\bin\openssl.exe' | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $openssl) { throw 'OpenSSL do Git não encontrado.' }

function Read-Senha($texto) { (New-Object Management.Automation.PSCredential 'x', (Read-Host $texto -AsSecureString)).GetNetworkCredential().Password }
$senha = Read-Senha 'Crie uma senha para a chave (mínimo de 12 caracteres, sem acentos)'
if ($senha.Length -lt 12 -or $senha -match '[^\x20-\x7e]') { throw 'Use pelo menos 12 caracteres, sem acentos.' }
if ($senha -cne (Read-Senha 'Repita a senha')) { throw 'As senhas são diferentes.' }

# A chave privada nunca fica em disco sem criptografia: o arquivo intermediário já usa a mesma senha.
$pem = "$Chave.pem"; $crt = "$Chave.crt"
try {
    $env:AGENDA_SENHA_CHAVE = $senha
    & $openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:4096 -aes-256-cbc -pass env:AGENDA_SENHA_CHAVE -out $pem -quiet
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar a chave.' }
    & $openssl req -x509 -new -key $pem -passin env:AGENDA_SENHA_CHAVE -days 36500 -sha256 -subj '/CN=Agenda 2027' -out $crt
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o certificado.' }
    & $openssl pkcs12 -export -inkey $pem -in $crt -name agenda2027 -passin env:AGENDA_SENHA_CHAVE -passout env:AGENDA_SENHA_CHAVE -out $Chave
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao gravar a chave.' }
} finally {
    Remove-Item Env:AGENDA_SENHA_CHAVE -ErrorAction SilentlyContinue
    Remove-Item $pem, $crt -ErrorAction SilentlyContinue
}
Write-Host "Chave criada: $Chave"
Write-Host 'Guarde uma cópia do arquivo e da senha em outro lugar. Sem os dois, não será possível atualizar o app no celular.'
