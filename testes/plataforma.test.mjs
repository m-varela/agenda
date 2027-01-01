import test from 'node:test';
import assert from 'node:assert/strict';

test('ponte no Android: bytes, eventos, erros e cancelamento', async () => {
  const enviados = [];
  const respostas = {
    ler: () => 'ok\n' + Buffer.from([0, 255, 10]).toString('base64'),
    gravar: () => 'erro\ndisco\ncheio',
    listar: () => 'ok\nB\t2000\t0\tAA==\na\t1000\t1\t\n',
    importar: () => 'ok\n',
    exportar: () => 'ok\n1',
  };
  globalThis.PonteNativa = { enviar: (t) => { enviados.push(t); const [id, op] = t.split('\n'); queueMicrotask(() => globalThis.receberDaPonte(`${id}\n${respostas[op]()}`)); } };
  const p = await import('../web/plataforma.js');
  assert.deepEqual(await p.ler('x'), new Uint8Array([0, 255, 10]));
  const grande = crypto.getRandomValues(new Uint8Array(65000));
  await assert.rejects(p.gravar('x', grande), /disco\ncheio/);
  assert.ok(Buffer.from(enviados.at(-1).split('\n')[3], 'base64').equals(Buffer.from(grande)));
  assert.deepEqual((await p.listar()).map((a) => [a.nome, +a.modificado, a.temBackup, a.inicio.length]), [['a', 1000, true, 0], ['B', 2000, false, 1]]);
  assert.equal(await p.importar(), null);
  assert.equal(await p.exportar('x', grande), true);
  let voltou = 0;
  p.aoEvento('voltar', () => voltou++);
  globalThis.receberDaPonte('0\nevento\nvoltar');
  assert.equal(voltou, 1);
});
