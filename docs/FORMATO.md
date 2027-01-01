# Formato do arquivo `.agenda` (versão 1)

O mesmo arquivo é usado no dia a dia, no backup e na exportação, no Windows e no
Android. Números em big-endian.

| Posição | Tamanho | Campo |
|---|---|---|
| 0 | 8 | Assinatura `AGENDA27` (ASCII); é fixa e não tem relação com o ano |
| 8 | 2 | Versão do formato: 1 |
| 10 | 4 | Iterações do PBKDF2 |
| 14 | 16 | Salt aleatório |
| 30 | 12 | Nonce aleatório do AES-GCM |
| 42 | 16 | ID da agenda (UUID) |
| 58 | n | Conteúdo cifrado |
| 58+n | 16 | Etiqueta de autenticação do GCM |

## Criptografia

- Senha: normalizada em Unicode NFC e convertida para UTF-8.
- Chave: PBKDF2-HMAC-SHA-256, 1.000.000 de iterações, 256 bits, não extraível.
  Ao abrir, só são aceitas de 600.000 a 10.000.000 de iterações.
- Conteúdo: AES-256-GCM com etiqueta de 128 bits. Os 58 bytes do cabeçalho são
  autenticados como dados adicionais (AAD).
- O nonce é novo a cada gravação. O salt é novo ao trocar a senha.
- Qualquer falha gera o mesmo erro: "Senha incorreta ou arquivo corrompido".

## O que fica visível sem a senha

O nome da agenda (é o nome do arquivo), o tamanho, as datas do arquivo e o ID.
O ID é um número aleatório. Ele fica no cabeçalho para que a importação encontre
uma agenda repetida sem precisar da senha da que já existe. Também está dentro do
JSON, e os dois precisam ser iguais.

## Conteúdo (JSON em UTF-8)

```json
{
  "esquema": 1,
  "id": "uuid",
  "criadaEm": "2027-01-01T12:00:00.000Z",
  "modificadaEm": "2027-01-01T12:00:00.000Z",
  "bloqueioMinutos": 5,
  "anotacoes": [{
    "id": "uuid",
    "titulo": "texto",
    "data": "2027-01-01",
    "hora": "14:30 ou vazio",
    "descricao": "HTML restrito",
    "criadaEm": "...",
    "modificadaEm": "..."
  }]
}
```

Em `descricao` só existem `div`, `br`, `b`, `i`, `h3`, `ul`, `ol` e `li`. Listas de
tarefas são `<ul class="tarefas">` com `<li data-feita="true">` ou `"false"`. O
HTML é sanitizado de novo sempre que é exibido.

## Arquivos auxiliares

- `Nome.agenda.bak`: versão anterior, no mesmo formato criptografado.
- `*.tmp`: gravação em andamento, também já criptografada.
