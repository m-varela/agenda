# Agenda

Agenda pessoal para Windows e Android. Cada agenda é um arquivo criptografado,
aberto com senha. Não há login, servidor, nuvem, telemetria nem atualização
automática. O app Android não pede nenhuma permissão, nem a de internet.

## Usar

- **Windows:** abra `Agenda.exe`. Não precisa instalar. Como ele não tem
  assinatura digital paga, o SmartScreen pode mostrar um aviso em outro PC.
- **Android (8 ou mais novo):** copie o `.apk` para o celular, abra e autorize a
  instalação. O "Android System WebView" precisa ser da versão 92 ou mais nova.

Para levar uma agenda de um aparelho ao outro, use **Exportar** em um e
**Importar arquivo** no outro. Não há sincronização automática.

Atalhos: `Ctrl+N` nova anotação, `Ctrl+F` busca, `Ctrl+L` bloquear,
`Ctrl+Enter` marca a tarefa.

## Cuidados

- **Não existe recuperação de senha.** Sem ela, o conteúdo está perdido.
- O nome da agenda fica visível sem a senha.
- Exporte cópias de vez em quando. No Android, desinstalar o app ou limpar os
  dados dele apaga as agendas.
- O app guarda uma única versão anterior, a da última gravação. Ela serve para
  recuperar um arquivo danificado, não para voltar a dias anteriores.
- Ao trocar a senha, as cópias exportadas antes continuam com a senha antiga.
- Se o Android congelar o app em segundo plano, o bloqueio por tempo acontece
  assim que ele voltar, antes de mostrar o conteúdo.

## Onde ficam os arquivos

- Windows: `%LOCALAPPDATA%\Agenda\Agendas`. Os dados da versão 1.0, que ficavam
  em `Agenda2027`, são trazidos na primeira abertura. Para usar outra pasta:
  `Agenda.exe --pasta "D:\Minha pasta"`.
- Android: área interna do app, inacessível a outros apps.

## Compilar

Tudo é local e offline. Nada é baixado.

```powershell
powershell -ExecutionPolicy Bypass -File .\build-windows.ps1
```

Usa o compilador C# que já vem no Windows e gera `dist\Agenda.exe`.

Para o Android, crie a chave de assinatura uma única vez:

```powershell
powershell -ExecutionPolicy Bypass -File .\criar-chave.ps1
```

Ela fica em `%USERPROFILE%\agenda-chave.p12`, fora do repositório. **Guarde uma
cópia do arquivo e da senha.** Sem os dois, não dá para atualizar o app já
instalado; seria preciso desinstalar, o que apaga as agendas do celular.

```powershell
powershell -ExecutionPolicy Bypass -File .\build-android.ps1
```

Gera `dist\Agenda.apk`. Requer o Android SDK (build-tools 35.0.0 e
android-35) e um JDK 11 ou superior; o script encontra o do Minecraft ou o
indicado em `JAVA_HOME`. Com `-Conferir`, só
verifica se tudo compila, sem pedir a chave nem gerar o APK.

Antes de publicar uma nova versão, aumente `versionCode` em
`android/AndroidManifest.xml`.

## Testar

```powershell
node --test "testes/*.test.mjs"
```

O teste do Windows abre o `.exe` de verdade em uma pasta temporária. O roteiro
manual está em [docs/TESTES.md](docs/TESTES.md) e o formato do arquivo, em
[docs/FORMATO.md](docs/FORMATO.md).

## Estrutura

- `web/`: interface, criptografia e lógica, iguais nas duas plataformas
- `windows/` e `android/`: cascas que só movimentam bytes já criptografados
- `testes/`: testes automáticos e um arquivo de exemplo (senha `exemplo-2027`)
