import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as esperar } from 'node:timers/promises';
import { Salvador } from '../web/salvador.js';

test('espera a pausa, faz uma gravação por vez e não perde alterações feitas durante a gravação', async () => {
  let valor = 0, gravado, juntas = 0, maximo = 0, vezes = 0;
  const estados = [];
  const s = new Salvador(async () => {
    vezes++; maximo = Math.max(maximo, ++juntas);
    const v = valor; await esperar(30); gravado = v; juntas--;
  }, (e) => estados.push(e), 40);
  for (valor = 1; valor < 5; valor++) { s.alterar(); await esperar(5); }
  assert.equal(vezes, 0);
  await esperar(50);
  valor = 9; s.alterar();
  await Promise.all([s.descarregar(), s.descarregar()]);
  assert.deepEqual([gravado, maximo, vezes, s.pendente, estados.at(-1)], [9, 1, 2, false, 'salvo']);
});

test('avisa o erro, mantém pendente e tenta de novo', async () => {
  let falhar = true;
  const estados = [];
  const s = new Salvador(async () => { if (falhar) throw new Error('disco cheio'); }, (e) => estados.push(e), 5, 20);
  s.alterar();
  await assert.rejects(s.descarregar(), /disco cheio/);
  assert.ok(s.pendente && estados.at(-1) === 'erro');
  falhar = false;
  await esperar(60);
  assert.ok(!s.pendente && estados.at(-1) === 'salvo');
});
