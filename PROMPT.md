# Projeto: Agenda 2027 (offline, criptografada, sem instalar nada)

Construa uma agenda pessoal simples e leve para Windows (.exe) e Android (.apk).
Cada agenda é um arquivo criptografado aberto com senha, como no KeePass. Não há
login, cadastro, servidor, nuvem, telemetria nem atualização automática.
Interface em português do Brasil.

Esta pasta já é um repositório Git ligado a https://github.com/m-varela/agenda
(privado e ainda vazio). Use-o; não crie outro.

## REGRA PRINCIPAL: NÃO BAIXAR NADA NO MEU COMPUTADOR

- Não instale programas, SDKs, toolchains, pacotes, extensões ou bibliotecas.
- Proibido: npm install, npx que baixe pacotes, pip install, cargo install,
  rustup target add, rustup update, winget, scoop install e equivalentes.
- Não usar GitHub Actions nem outro serviço de compilação na nuvem. O .exe e o
  .apk são gerados neste computador, somente com o que já existe nele.
- Os scripts de compilação não acessam a internet e não usam Gradle, NuGet,
  npm ou Cargo.
- Se algo faltar, procure uma alternativa com o que existe. Se não houver, PARE
  e me explique. Não baixe por conta própria.
- Não altere meus outros projetos nem programas. As ferramentas de outros
  programas (como o JDK do Minecraft) são usadas de onde estão, só para leitura.

## 1. Arquitetura

- web/: toda a interface e a lógica, em HTML, CSS e JavaScript puros (módulos
  ES). Sem framework, npm ou bundler. É compartilhada pelas duas plataformas.
- windows/: casca mínima em C# (Windows Forms) que carrega web/ no WebView2.
  Compilar com o csc.exe do .NET Framework 4, que já vem no Windows. Declarar à
  mão só as interfaces COM necessárias do WebView2. Embutir web/ e o
  WebView2Loader.dll no .exe, para gerar um único arquivo.
- android/: casca mínima em Java com o WebView do sistema, carregando a mesma
  web/. Sem bibliotecas de terceiros.
- web/plataforma.js: interface única para listar, ler, gravar, excluir, exportar
  e importar arquivos, com uma implementação para cada casca.

As cascas só movimentam bytes já criptografados. Nunca recebem senha ou texto.

## 2. Ambiente (verificado em 01/01/2027)

Testado em pasta temporária, sem instalar nem baixar nada:
- Tauri/Rust: descartado. Faltam o linker MSVC e o Windows SDK.
- Windows: um .exe mínimo em C# abriu o WebView2 em contexto seguro
  (https://agenda.invalid, interceptado) e executou PBKDF2 e AES-GCM.
- Android: um APK mínimo foi compilado, assinado e verificado, sem permissões.
  Ainda não foi testado em um celular.

Ferramentas já existentes que serão usadas:
- csc.exe: C:\Windows\Microsoft.NET\Framework64\v4.0.30319 (aceita só C# 5)
- WebView2Loader.dll: crate webview2-com-sys 0.38.2, em ~/.cargo/registry.
  Guardar uma cópia em windows/, com a origem e a licença anotadas.
- Android SDK: %LOCALAPPDATA%\Android\Sdk, build-tools 35.0.0 e android-35
- JDK 21: %APPDATA%\.minecraft\runtime\java-runtime-delta. O script deve aceitar
  outro JDK 11 ou superior e mostrar erro claro se não encontrar nenhum.
- OpenSSL do Git e Node 22

## 3. Funcionalidades

Agendas:
- Criar quantas eu quiser, cada uma com nome e senha próprios
- Abrir, bloquear, renomear, trocar senha e excluir com confirmação
- Avisar que o nome da agenda fica visível sem a senha

Calendário:
- Visão mensal; abre no dia atual se for 2027, senão em janeiro de 2027
- Navegação livre entre meses e anos, botão "Hoje", semana começa no domingo
- Indicar os dias que têm anotações

Anotações:
- Várias por dia, com título, data, horário opcional e descrição
- Descrição sem limite de tamanho imposto pelo app
- Negrito, itálico, subtítulo, lista com marcadores, lista numerada, caixas de
  tarefas clicáveis, desfazer e refazer
- Editor próprio e simples com contenteditable
- Ao colar, aceitar só a formatação permitida e remover mídia, scripts e estilos
- Nunca inserir HTML não sanitizado na página
- Salvar sozinho 1 segundo após parar de digitar, mostrando "Salvando", "Salvo"
  ou "Erro ao salvar"
- Busca por título e descrição com a agenda aberta

Fora do escopo: imagens, áudio, anexos, sincronização, notificações, biometria.

## 4. Arquivo criptografado (.agenda)

O arquivo de uso diário e o exportado têm o mesmo formato nas duas plataformas.

- Usar somente a Web Crypto API (crypto.subtle), já presente no WebView.
  Não escrever algoritmos próprios.
- Garantir que a página rode em contexto seguro nas duas plataformas.
- Chave: PBKDF2-HMAC-SHA-256 com 1.000.000 de iterações e salt aleatório de
  16 bytes. Gerar a CryptoKey como não extraível.
- Conteúdo: JSON em UTF-8 criptografado com AES-256-GCM.
- Cabeçalho: assinatura mágica, versão, iterações, salt e nonce. Autenticar o
  cabeçalho inteiro como dados adicionais (AAD).
- Nonce aleatório de 12 bytes, novo a CADA gravação. Nunca reutilizar.
- Salt novo ao trocar a senha.
- Ao abrir, aceitar apenas iterações entre 600.000 e 10.000.000.
- Normalizar a senha em Unicode NFC.
- Erro único: "Senha incorreta ou arquivo corrompido".
- O JSON tem versão de esquema, ID da agenda e, em cada anotação, ID e datas de
  criação e modificação.
- Nunca gravar senha ou texto puro em disco, localStorage, IndexedDB ou logs.
- Documentar em docs/FORMATO.md.

Gravação segura: escrever em arquivo temporário já criptografado, sincronizar
com o disco, substituir de forma atômica e manter um backup criptografado da
versão anterior. Fazer uma gravação por vez.

## 5. Exportar e importar

- Exportar: salvar o que estiver pendente e deixar o usuário escolher o destino
  no seletor nativo. O arquivo usa a senha atual da agenda.
- Importar: escolher o arquivo, pedir a senha, validar e só então copiar.
- Se já existir agenda com o mesmo ID, mostrar as datas de modificação e
  oferecer "Substituir" (com backup), "Manter as duas" (novo ID) ou "Cancelar".
- Android: usar ACTION_CREATE_DOCUMENT e ACTION_OPEN_DOCUMENT, tratando URIs
  content://, sem pedir acesso amplo ao armazenamento.

## 6. Privacidade

- APK sem a permissão INTERNET; servir web/ de dentro do app interceptando as
  requisições do WebView.
- CSP bloqueando qualquer conexão externa. Nenhuma fonte, ícone ou script
  externo.
- Bloquear navegação para fora do app e limitar a ponte nativa às operações
  necessárias, validando nomes de arquivo.
- Backup automático do Android desativado.
- Bloqueio após 5 minutos de inatividade, configurável, contando segundo plano.
  Salvar antes de bloquear; depois descartar a chave e limpar a tela.
- Ao criar a senha: confirmar, recomendar 12 ou mais caracteres e avisar que não
  existe recuperação.

## 7. Interface

- Limpa e rápida, com tema claro e escuro conforme o sistema
- Computador: calendário à esquerda, anotações e editor à direita
- Celular: uma tela por vez, toques de pelo menos 44 px; o teclado não pode
  cobrir o texto; o botão Voltar volta uma tela sem perder dados
- Atalhos: Ctrl+N nova, Ctrl+F busca, Ctrl+L bloquear

## 8. Compilação

Tudo local e offline, com a saída em dist/ (fora do Git).

Windows: script build-windows.ps1 que gera um .exe portátil com o csc.exe.

Android: script build-android.ps1, sem Gradle, nesta ordem: aapt2, javac, d8,
zipalign e apksigner.
- Gerar um APK de release assinado
- A compilação deve falhar se o APK tiver a permissão INTERNET
- Criar a chave de assinatura no meu PC com o OpenSSL que vem no Git, em formato
  PKCS12, fora do repositório, e me orientar a fazer um backup
- Pedir a senha da chave ao compilar; nunca gravá-la em arquivo ou log

Nunca enviar ao repositório chaves, senhas ou arquivos .agenda reais.
Não fazer push sem minha confirmação.

## 9. Testes

Usar apenas node --test, sem pacotes:
- Ida e volta preserva acentos, emojis e 1 milhão de caracteres
- Senha errada falha
- Alterar 1 byte do cabeçalho ou do conteúdo faz a abertura falhar
- Duas gravações geram nonces diferentes
- Arquivo vazio, truncado ou com iterações inválidas falha sem travar
- Trocar a senha invalida a antiga no arquivo atual
- Um arquivo .agenda de exemplo sempre continua abrindo

Criar docs/TESTES.md com um roteiro manual para Windows e Android.

## 10. Forma de trabalho

1. Verificação do ambiente (concluída) e plano (esperar aprovação)
2. Formato, criptografia e testes
3. Interface e versão Windows
4. Exportação, importação e bloqueio
5. Casca Android e build-android.ps1
6. README e verificação final

Em cada etapa, rode os testes, corrija as falhas e faça um commit local. Não diga
que algo funciona sem ter testado; informe o que eu preciso testar no celular.

Pronto quando: o .exe e o .apk abrem em modo avião, uma agenda do Windows abre
no Android e vice-versa, nenhum texto aparece em claro nos arquivos, os testes
passam e nada foi baixado ou instalado no meu computador.

Comece pela etapa 2, depois que eu aprovar o plano.
