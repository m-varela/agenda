import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { criarSessao, cifrar, decifrar, lerCabecalho, ErroAbertura, ITERACOES, TAM_CABECALHO } from '../web/cripto.js';
import { novaAgenda, novaAnotacao, validar } from '../web/modelo.js';

const MIN = 600_000; // mínimo aceito, para os testes rodarem mais rápido
const falha = (bytes, senha = 'senha') => assert.rejects(decifrar(bytes, senha), (e) =>
  e instanceof ErroAbertura && e.message === 'Senha incorreta ou arquivo corrompido');
function agenda(texto = 'segredo') {
  const d = novaAgenda();
  d.anotacoes.push({ ...novaAnotacao('2027-03-15'), titulo: 'Reunião', descricao: texto });
  return d;
}

test('ida e volta preserva acentos, emojis e 1 milhão de caracteres', async () => {
  const d = agenda('ação çãõ é 😀👩‍👩‍👧 \ud800 ' + 'á😀b\n'.repeat(200_000));
  assert.ok(d.anotacoes[0].descricao.length >= 1_000_000);
  const s = await criarSessao('sênha 😀');
  assert.equal(s.iteracoes, ITERACOES);
  assert.equal(s.chave.extractable, false);
  const r = await decifrar(await cifrar(s, d), 'sênha 😀');
  assert.deepEqual(validar(r.dados), d);
  assert.equal(r.sessao.chave.extractable, false);
});

test('senha errada ou vazia falha; NFC e NFD são equivalentes', async () => {
  const b = await cifrar(await criarSessao('caf\u00e9', MIN), agenda());
  await Promise.all([falha(b, 'cafe'), falha(b, ''), decifrar(b, 'cafe\u0301')]);
});

test('alterar 1 byte de qualquer campo faz a abertura falhar', async () => {
  const b = await cifrar(await criarSessao('senha', MIN), agenda());
  await Promise.all([0, 9, 13, 14, 29, 30, 41, 42, 57, TAM_CABECALHO, b.length - 17, b.length - 1].map((i) => {
    const c = b.slice(); c[i] ^= 1;
    return falha(c);
  }));
  await decifrar(b, 'senha');
});

test('duas gravações geram nonces e conteúdos diferentes, sem texto em claro', async () => {
  const s = await criarSessao('senha', MIN), d = agenda('TEXTOCLARO');
  const a = await cifrar(s, d), b = await cifrar(s, d);
  assert.notDeepEqual(lerCabecalho(a).nonce, lerCabecalho(b).nonce);
  assert.notDeepEqual(a.slice(TAM_CABECALHO), b.slice(TAM_CABECALHO));
  assert.ok(!Buffer.from(a).includes('TEXTOCLARO'));
});

test('arquivo vazio, truncado ou com iterações inválidas falha sem travar', async () => {
  const b = await cifrar(await criarSessao('senha', MIN), agenda());
  await Promise.all([0, 1, 8, TAM_CABECALHO - 1, TAM_CABECALHO, TAM_CABECALHO + 15, b.length - 1].map((n) => falha(b.slice(0, n))));
  const t = performance.now();
  for (const it of [0, 1, 599_999, 10_000_001, 0xffffffff]) {
    const c = b.slice(); new DataView(c.buffer).setUint32(10, it);
    await falha(c);
  }
  assert.ok(performance.now() - t < 200, 'não deve derivar chave com iterações inválidas');
});

test('trocar a senha invalida a antiga e gera salt novo', async () => {
  const d = agenda(), s1 = await criarSessao('antiga', MIN), s2 = await criarSessao('nova', MIN);
  assert.notDeepEqual(s1.salt, s2.salt);
  const b = await cifrar(s2, d);
  await falha(b, 'antiga');
  assert.deepEqual((await decifrar(b, 'nova')).dados, d);
});

test('o arquivo de exemplo continua abrindo', async () => {
  const b = new Uint8Array(await readFile(new URL('exemplo.agenda', import.meta.url)));
  const { dados } = await decifrar(b, 'exemplo-2027');
  validar(dados);
  assert.equal(dados.anotacoes[0].titulo, 'Anotação de exemplo 😀');
});
