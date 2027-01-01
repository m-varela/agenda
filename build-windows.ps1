# Gera dist\Agenda2027.exe com o compilador C# que já vem no Windows. Não usa a internet.
$ErrorActionPreference = 'Stop'
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "Compilador não encontrado: $csc. Ele faz parte do .NET Framework 4, incluído no Windows." }

$saida = Join-Path $PSScriptRoot 'dist'
$exe = Join-Path $saida 'Agenda2027.exe'
New-Item -ItemType Directory -Force $saida | Out-Null

$opcoes = @('/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', '/codepage:65001', '/utf8output',
    "/out:$exe", "/win32icon:$PSScriptRoot\windows\agenda.ico", "/win32manifest:$PSScriptRoot\windows\app.manifest",
    '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
    "/resource:$PSScriptRoot\windows\WebView2Loader.dll,WebView2Loader.dll")
foreach ($f in Get-ChildItem "$PSScriptRoot\web" -File) { $opcoes += "/resource:$($f.FullName),web/$($f.Name)" }
& $csc $opcoes "$PSScriptRoot\windows\Programa.cs" "$PSScriptRoot\windows\Armazem.cs" "$PSScriptRoot\windows\Interop.cs"
if ($LASTEXITCODE -ne 0) { throw 'A compilação falhou.' }

$h = (Get-FileHash $exe -Algorithm SHA256).Hash
Write-Host "Pronto: $exe ($([math]::Round((Get-Item $exe).Length / 1KB)) KB)"
Write-Host "SHA-256: $h"
