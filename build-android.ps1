# Gera dist\Agenda2027.apk assinado, sem Gradle e sem internet.
#   .\build-android.ps1          usa a sua chave (veja criar-chave.ps1) e pede a senha
#   .\build-android.ps1 -Teste   gera dist\Agenda2027-teste.apk com uma chave descartável;
#                                instala ao lado do app definitivo, com outro nome de pacote
param([string]$Chave = "$env:USERPROFILE\agenda2027-chave.p12", [switch]$Teste)
$ErrorActionPreference = 'Stop'

$sdk = "$env:LOCALAPPDATA\Android\Sdk"
$bt = "$sdk\build-tools\35.0.0"
$androidJar = "$sdk\platforms\android-35\android.jar"
foreach ($f in "$bt\aapt2.exe", "$bt\aapt.exe", "$bt\zipalign.exe", "$bt\lib\d8.jar", "$bt\lib\apksigner.jar", $androidJar) {
    if (-not (Test-Path $f)) { throw "Não encontrado: $f" }
}

# Qualquer JDK 11 ou superior serve. Nada é instalado nem alterado.
$candidatos = @()
if ($env:JAVA_HOME) { $candidatos += "$env:JAVA_HOME\bin" }
$candidatos += "$env:APPDATA\.minecraft\runtime\java-runtime-delta\windows\java-runtime-delta\bin", "$env:APPDATA\.minecraft\runtime\java-runtime-beta\windows\java-runtime-beta\bin"
$candidatos += @(Get-Command javac -ErrorAction SilentlyContinue | ForEach-Object { Split-Path $_.Source })
$candidatos += @(Get-Item 'C:\Program Files\Java\jdk*\bin', 'C:\Program Files\Eclipse Adoptium\jdk*\bin', 'C:\Program Files\Android\Android Studio\jbr\bin' -ErrorAction SilentlyContinue | ForEach-Object FullName)
$jdk = $null
foreach ($c in $candidatos) {
    if ((Test-Path "$c\javac.exe") -and (Test-Path "$c\java.exe") -and ((& "$c\javac.exe" -version | Out-String) -match 'javac (\d+)') -and [int]$Matches[1] -ge 11) { $jdk = $c; break }
}
if (-not $jdk) { throw 'Nenhum JDK 11 ou superior encontrado. Defina JAVA_HOME com a pasta de um que já exista neste computador.' }

function Invoke-Etapa($nome, $programa, [string[]]$argumentos) {
    & $programa $argumentos
    if ($LASTEXITCODE -ne 0) { throw "Falhou: $nome" }
}

$raiz = $PSScriptRoot
$dist = Join-Path $raiz 'dist'
$t = Join-Path $dist 'android-tmp'
if (Test-Path $t) { Remove-Item -Recurse -Force $t }
New-Item -ItemType Directory -Force "$t\classes", "$t\testes", "$t\dex" | Out-Null
$apk = Join-Path $dist $(if ($Teste) { 'Agenda2027-teste.apk' } else { 'Agenda2027.apk' })
if (Test-Path $apk) { Remove-Item $apk }

try {
    $fontes = @(Get-ChildItem "$raiz\android\src" -Recurse -Filter *.java | ForEach-Object FullName)
    Invoke-Etapa 'javac' "$jdk\javac.exe" (@('-Xlint:all,-options,-deprecation', '-Werror', '--release', '8', '-encoding', 'UTF-8', '-cp', $androidJar, '-d', "$t\classes") + $fontes)
    Invoke-Etapa 'javac (testes)' "$jdk\javac.exe" @('-Xlint:-options', '--release', '8', '-encoding', 'UTF-8', '-cp', "$t\classes", '-d', "$t\testes", "$raiz\android\testes\TesteArmazem.java")
    Invoke-Etapa 'testes do Armazem' "$jdk\java.exe" @('-Dsun.jnu.encoding=UTF-8', '-cp', "$t\classes;$t\testes", 'local.agenda2027.TesteArmazem', "$t\dados")

    Invoke-Etapa 'aapt2 compile' "$bt\aapt2.exe" @('compile', '--dir', "$raiz\android\res", '-o', "$t\res.zip")
    $link = @('link', '-o', "$t\base.apk", '-I', $androidJar, '--manifest', "$raiz\android\AndroidManifest.xml", '-A', "$raiz\web")
    if ($Teste) { $link += '--rename-manifest-package', 'local.agenda2027.teste' }
    Invoke-Etapa 'aapt2 link' "$bt\aapt2.exe" ($link + "$t\res.zip")

    $classes = @(Get-ChildItem "$t\classes" -Recurse -Filter *.class | ForEach-Object FullName)
    Invoke-Etapa 'd8' "$jdk\java.exe" (@('-cp', "$bt\lib\d8.jar", 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', $androidJar, '--output', "$t\dex") + $classes)
    Push-Location "$t\dex"
    try { Invoke-Etapa 'aapt add' "$bt\aapt.exe" @('add', "$t\base.apk", 'classes.dex') | Out-Null } finally { Pop-Location }
    Invoke-Etapa 'zipalign' "$bt\zipalign.exe" @('-f', '-p', '4', "$t\base.apk", "$t\alinhado.apk")

    # Nenhuma permissão é aceita, em especial INTERNET.
    $permissoes = (& "$bt\aapt.exe" dump permissions "$t\alinhado.apk") -match 'permission'
    if ($LASTEXITCODE -ne 0) { throw 'Não foi possível ler as permissões do APK.' }
    if ($permissoes) { throw "O APK pede permissões e não será gerado: $permissoes" }

    if ($Teste) {
        $Chave = "$t\teste.p12"
        $env:AGENDA_SENHA_CHAVE = [guid]::NewGuid().ToString('N')
        $openssl = 'C:\Program Files\Git\mingw64\bin\openssl.exe'
        Invoke-Etapa 'openssl' $openssl @('genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-aes-256-cbc', '-pass', 'env:AGENDA_SENHA_CHAVE', '-out', "$t\k.pem", '-quiet')
        Invoke-Etapa 'openssl' $openssl @('req', '-x509', '-new', '-key', "$t\k.pem", '-passin', 'env:AGENDA_SENHA_CHAVE', '-days', '365', '-subj', '/CN=Teste', '-out', "$t\c.pem")
        Invoke-Etapa 'openssl' $openssl @('pkcs12', '-export', '-inkey', "$t\k.pem", '-in', "$t\c.pem", '-passin', 'env:AGENDA_SENHA_CHAVE', '-passout', 'env:AGENDA_SENHA_CHAVE', '-out', $Chave)
    } else {
        if (-not (Test-Path $Chave)) { throw "Chave não encontrada: $Chave. Execute antes o criar-chave.ps1, ou use -Teste." }
        $env:AGENDA_SENHA_CHAVE = (New-Object Management.Automation.PSCredential 'x', (Read-Host 'Senha da chave de assinatura' -AsSecureString)).GetNetworkCredential().Password
    }
    Invoke-Etapa 'assinatura' "$jdk\java.exe" @('-jar', "$bt\lib\apksigner.jar", 'sign', '--ks', $Chave, '--ks-type', 'PKCS12', '--ks-pass', 'env:AGENDA_SENHA_CHAVE', '--v4-signing-enabled', 'false', '--out', "$t\assinado.apk", "$t\alinhado.apk")
    Invoke-Etapa 'verificação da assinatura' "$jdk\java.exe" @('-jar', "$bt\lib\apksigner.jar", 'verify', "$t\assinado.apk")
    Move-Item "$t\assinado.apk" $apk
} finally {
    Remove-Item Env:AGENDA_SENHA_CHAVE -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force $t -ErrorAction SilentlyContinue
}
Write-Host "Pronto: $apk ($([math]::Round((Get-Item $apk).Length / 1KB)) KB, sem permissões)"
Write-Host "SHA-256: $((Get-FileHash $apk -Algorithm SHA256).Hash)"
