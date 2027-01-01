# Roteiro de testes manuais

Os testes automáticos cobrem a criptografia, a lógica, o `.exe` e a gravação de
arquivos do Android. **O app Android em si só pode ser conferido em um celular.**

## Android

Use primeiro o `Agenda2027-teste.apk`, com dados sem importância.

1. [ ] Ative o modo avião. Instale e abra o app: a tela inicial aparece.
2. [ ] Em Informações do app > Permissões, nenhuma permissão é listada.
3. [ ] Crie uma agenda. A senha é pedida duas vezes e abre em poucos segundos.
4. [ ] Crie uma anotação com acentos, emojis, negrito, subtítulo e tarefas.
       O estado muda para "Salvo".
5. [ ] Com um texto longo, o teclado não cobre a linha que está sendo escrita.
6. [ ] O botão Voltar vai do editor para o dia, depois para o calendário e então
       sai do app, sem perder texto. Ele também fecha diálogos.
7. [ ] Escreva algo e, em menos de 1 segundo, vá para a tela inicial do celular.
       Encerre o app, abra de novo: o texto está lá.
8. [ ] Gire a tela e troque entre tema claro e escuro: o app continua aberto e as
       cores mudam.
9. [ ] Em Opções, escolha bloqueio de 1 minuto. Saia do app por mais de 1 minuto e
       volte: a senha é pedida e o conteúdo não aparece antes.
10. [ ] Na tela de aplicativos recentes, o conteúdo não aparece (Android 13+).
11. [ ] Copie um texto com imagem de um site e cole: só o texto entra.
12. [ ] Exporte para Downloads. Importe o mesmo arquivo: aparecem as três opções.
13. [ ] Toque em Exportar e cancele o seletor: nada acontece.

## Entre as plataformas

1. [ ] Importe no celular `testes/exemplo.agenda` (senha `exemplo-2027`).
2. [ ] Exporte uma agenda no Windows e importe no Android: conteúdo igual.
3. [ ] Altere no Android, exporte e importe no Windows, com "Substituir": as datas
       fazem sentido e a alteração aparece.

## Windows

1. [ ] Com a internet desligada, abra o `.exe` e crie uma agenda.
2. [ ] Escreva e feche a janela imediatamente. Abra de novo: o texto está lá.
3. [ ] Abra o `.exe` duas vezes: a segunda só traz a primeira janela para a frente.
4. [ ] Selecione texto com imagem em um site, copie e cole: só o texto entra.
5. [ ] Deixe parado por 5 minutos: a agenda é bloqueada.
6. [ ] Se usar dois monitores com escalas diferentes, mova a janela entre eles.
7. [ ] Abra um arquivo `.agenda` no Bloco de Notas: nenhum texto é legível.
