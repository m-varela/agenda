import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../web/modelo.js';

test('calendário começa no domingo e abre na data certa', () => {
  const g = m.gradeDoMes(2027, 0);
  assert.equal(g.length, 42);
  assert.equal(g[0], '2026-12-27');
  assert.equal(g[5], '2027-01-01');
  assert.equal(m.dataInicial(new Date(2027, 4, 9)), '2027-05-09');
  assert.equal(m.dataInicial(new Date(2026, 4, 9)), '2027-01-01');
  assert.ok(m.dataValida('2028-02-29') && !m.dataValida('2027-02-29') && !m.dataValida('2027-13-01'));
});

test('busca em título e descrição ignora acentos, maiúsculas e marcação', () => {
  const a = { ...m.novaAnotacao('2027-01-02'), titulo: 'Café', descricao: '<div>A&amp;B <b>ne</b>gócio</div><div>fim</div>' };
  for (const t of ['CAFE', 'negocio', 'a&b', 'fim café']) assert.equal(m.buscar([a], t).length, 1, t);
  for (const t of ['', 'div', 'amp', 'outro']) assert.equal(m.buscar([a], t).length, 0, t);
});

test('nomes perigosos são recusados e nomes importados são ajustados', () => {
  for (const n of ['', '../x', 'a\\b', 'a:b', 'CON', 'nul.txt', 'a.', ' a', '.a', 'a\nb', 'x'.repeat(61)]) assert.ok(m.erroNoNome(n), n);
  assert.equal(m.erroNoNome('Família 2027'), '');
  assert.ok(m.erroNoNome('FAMÍLIA', ['família']));
  assert.equal(m.nomeLivre('Casa.agenda', ['casa']), 'Casa (2)');
  assert.equal(m.nomeLivre('../../x.agenda', []), 'x');
  assert.equal(m.nomeLivre('CON.agenda', []), 'Agenda importada');
});

test('validar recusa estruturas inesperadas e versões futuras', () => {
  const d = m.novaAgenda();
  m.validar(d);
  assert.throws(() => m.validar({ ...d, esquema: 2 }), /mais nova/);
  assert.throws(() => m.validar({ ...d, anotacoes: [{ ...m.novaAnotacao('2027-02-30') }] }), /inesperado/);
  assert.equal(m.validar({ ...d, bloqueioMinutos: 1e9 }).bloqueioMinutos, 5);
});
