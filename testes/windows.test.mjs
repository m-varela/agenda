// Testa o .exe de verdade, em uma pasta temporária. Compile antes com build-windows.ps1.
// Para guardar imagens das telas: defina a variável CAPTURAS com o caminho de uma pasta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { decifrar } from '../web/cripto.js';
import { exe, iniciarApp } from './apoio-windows.mjs';

const SENHA = 'correta cavalo bateria';

test('aplicativo Windows de ponta a ponta', { skip: !existsSync(exe) && 'compile o .exe primeiro', timeout: 120000 }, async (t) => {
  const raiz = await mkdtemp(join(tmpdir(), 'agenda-teste-'));
  const arq = (nome) => join(raiz, 'Agendas', nome);
  const abrirArquivo = async (nome, senha = SENHA) => (await decifrar(new Uint8Array(await readFile(arq(nome))), senha)).dados;
  let app = await iniciarApp(raiz);
  t.after(async () => { app.proc.kill(); await esperar(500); await rm(raiz, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); });
  const erroDoDialogo = (texto) => app.ate(`document.querySelector('dialog .erro')?.textContent.includes(${JSON.stringify(texto)})`);
  const irParaJaneiro = async () => { // de 2027, para o teste não depender do dia em que roda
    const d = new Date(), n = (2027 - d.getFullYear()) * 12 - d.getMonth();
    for (let i = 0; i < Math.abs(n); i++) await app.js(`document.querySelector('[data-meses="${Math.sign(n)}"]').click()`);
    assert.equal(await app.js(`document.getElementById('mes').textContent`), 'janeiro de 2027');
  };
  let falhou = false; // as etapas dependem umas das outras: para na primeira falha
  const passo = (nome, f) => t.test(nome, { skip: falhou, timeout: 40000 }, async () => { try { await f(); } catch (e) { falhou = true; throw e; } });
  const editar = () => `import('./sanitizar.js').then((s) => s.paraHtml(s.sanitizar(document.querySelector('.texto'))))`; // como seria salvo

  await passo('cria uma agenda e confere a senha', async () => {
    await app.foto('1-inicio');
    const segunda = spawn(exe, ['--pasta', raiz]); // não pode haver duas janelas na mesma pasta
    assert.equal(await Promise.race([new Promise((r) => segunda.on('exit', r)), esperar(5000, 'continuou aberta')]), 0);
    await app.botao('Nova agenda');
    await app.campo('nome', 'a/b'); await app.enter(); await erroDoDialogo('Não use');
    await app.campo('nome', 'Família'); await app.campo('senha', 'curta'); await app.campo('senha2', 'outra'); await app.enter(); await erroDoDialogo('diferentes');
    await app.campo('senha2', 'curta'); await app.enter(); await erroDoDialogo('Senha curta');
    await app.campo('senha', SENHA); await app.campo('senha2', SENHA); await app.foto('2-nova'); await app.enter();
    await app.ate(`document.body.dataset.tela === 'calendario'`);
    const hoje = new Date();
    assert.equal(await app.js(`document.querySelector('#dias [aria-pressed=true]').classList.contains('hoje')`), true, 'abre no dia atual');
    assert.equal(await app.js(`document.getElementById('mes').textContent`), `${hoje.toLocaleDateString('pt-BR', { month: 'long' })} de ${hoje.getFullYear()}`);
    assert.deepEqual(await readdir(join(raiz, 'Agendas')), ['Família.agenda']);
  });

  await passo('escreve com formatação, tarefas e desfazer, e salva sozinho', async () => {
    await irParaJaneiro();
    await app.clicar(`[...document.querySelectorAll('#dias button:not(.fora)')][14]`);
    await app.ctrl('n');
    await app.escrever('Viagem à praia 😀');
    await app.clicar(`document.querySelector('.texto')`);
    await app.escrever('Comprar ');
    await app.botao('Negrito'); await app.escrever('passagens'); await app.botao('Negrito');
    await app.enter();
    await app.botao('Lista de tarefas'); await app.escrever('Mala'); await app.enter(); await app.escrever('Protetor'); 
    await app.clicar(`document.querySelectorAll('.texto li')[0]`, 8);
    await app.ate(`document.querySelector('.texto li').dataset.feita === 'true'`);
    await app.salvo();
    const nota = (await abrirArquivo('Família.agenda')).anotacoes[0];
    assert.equal(nota.titulo, 'Viagem à praia 😀');
    assert.equal(nota.data, '2027-01-15');
    assert.match(nota.descricao, /Comprar <b>passagens<\/b>/);
    assert.match(nota.descricao, /<ul class="tarefas"><li data-feita="true">Mala<\/li><li data-feita="false">Protetor<\/li><\/ul>/);
    assert.ok(await app.js(`document.querySelectorAll('#dias .tem').length === 1`));
    await app.foto('3-editor');

    const antes = await app.js(editar());
    await app.js(`getSelection().selectAllChildren(document.querySelector('.texto')), getSelection().collapseToEnd()`);
    await app.escrever(' XYZ'); assert.notEqual(await app.js(editar()), antes);
    await app.botao('Desfazer'); assert.equal(await app.js(`document.querySelector('.texto').textContent.includes('XYZ')`), false);
    await app.botao('Refazer'); assert.equal(await app.js(`document.querySelector('.texto').textContent.includes('XYZ')`), true);
    await app.botao('Desfazer');
  });

  await passo('subtítulo e listas ligam e desligam', async () => {
    await app.ctrl('n'); await app.escrever('Formatos'); await app.clicar(`document.querySelector('.texto')`);
    await app.escrever('linha');
    await app.botao('Subtítulo'); assert.match(await app.js(editar()), /^<h3>linha<\/h3>$/);
    await app.botao('Subtítulo'); assert.doesNotMatch(await app.js(editar()), /h3/);
    for (const [b, re] of [['Lista numerada', /<ol><li>linha/], ['Lista com marcadores', /<ul><li>linha/], ['Lista de tarefas', /<ul class="tarefas"><li data-feita="false">linha/], ['Lista com marcadores', /<ul><li>linha/]]) {
      await app.botao(b); assert.match(await app.js(editar()), re);
    }
    await app.botao('Lista com marcadores'); assert.doesNotMatch(await app.js(editar()), /<li/);
    await app.botao('Itálico'); await app.escrever('!'); assert.match(await app.js(editar()), /<i>!/);
    // Desfazer não pode trazer conteúdo da anotação anterior.
    await app.clicar(`document.querySelectorAll('#anotacoes button')[0]`);
    const antes = await app.js(editar());
    await app.clicar(`document.querySelector('.texto')`);
    await app.ctrl('z'); await app.ctrl('z');
    assert.equal(await app.js(editar()), antes);
  });

  await passo('colar remove mídia, scripts e estilos', async () => {
    await app.ctrl('n'); await app.escrever('Colagem'); await app.clicar(`document.querySelector('.texto')`);
    const colar = (tipo, v) => app.js(`(() => { const d = new DataTransfer(); d.setData(${JSON.stringify(tipo)}, ${JSON.stringify(v)}); document.querySelector('.texto').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()`);
    await colar('text/html', `<p style="color:red" onclick="window.x=1">um <strong>dois</strong> <span style="font-style:italic">três</span></p>
      <img src="https://exemplo.invalid/a.png" onerror="window.x=1"><script>window.x=1</script><style>*{}</style><svg onload="window.x=1"><a>s</a></svg>
      <iframe src="https://exemplo.invalid"></iframe><a href="javascript:window.x=1">link</a><h1>Título</h1><math><mi>m</mi></math>`);
    const html = await app.js(editar());
    assert.match(html, /um <b>dois<\/b> <i>três<\/i>/);
    assert.match(html, /<h3>Título<\/h3>/);
    assert.doesNotMatch(html, /img|script|<style|svg|iframe|href|onclick|onerror|color|math/);
    await colar('text/plain', '<img src=x onerror=window.x=1>\nlinha 2');
    assert.equal(await app.js(`document.querySelectorAll('.texto img').length`), 0);
    assert.equal(await app.js('window.x'), undefined);
    await app.salvo();
    // Conteúdo malicioso vindo do próprio arquivo também é limpo ao exibir.
    const r = await app.js(`import('./sanitizar.js').then((s) => s.paraHtml(s.sanitizar('<ul class="tarefas x"><li data-feita="true" onclick="a()">ok<input autofocus onfocus="a()"></li></ul><form><noscript><p title="</noscript><img src=x onerror=a()>">')))`);
    assert.doesNotMatch(r, /onclick|onfocus|input|img|form|noscript/);
  });

  await passo('busca, calendário e Ctrl+F', async () => {
    await app.ctrl('f'); await app.escrever('PASSAGENS praia');
    await app.ate(`document.getElementById('titulo-lista').textContent === '1 resultado'`);
    await app.clicar(`document.querySelector('#anotacoes button')`);
    assert.equal(await app.js(`document.getElementById('titulo').value`), 'Viagem à praia 😀');
    await app.clicar(`document.querySelector('[data-meses="12"]')`);
    await app.clicar(`document.querySelector('[data-meses="-1"]')`);
    assert.equal(await app.js(`document.getElementById('mes').textContent`), 'dezembro de 2027');
    await app.js(`document.getElementById('busca').value = '', document.getElementById('busca').dispatchEvent(new Event('input'))`);
  });

  await passo('texto longo salva e reabre igual', async () => {
    await app.ctrl('n'); await app.escrever('Longa');
    await app.js(`(() => { const c = document.querySelector('.texto'); c.replaceChildren(...Array.from({ length: 20000 }, () => Object.assign(document.createElement('div'), { textContent: 'ção 😀 palavra '.repeat(4) }))); c.dispatchEvent(new InputEvent('input')); })()`);
    await app.ate(`document.getElementById('estado').textContent === 'Salvando'`); await app.salvo();
    const d = await abrirArquivo('Família.agenda');
    assert.ok(d.anotacoes.find((a) => a.titulo === 'Longa').descricao.length > 1_000_000);
    await app.botao('Excluir'); await app.botao('Excluir'); await app.salvo(); // deixa as próximas etapas mais rápidas
    assert.ok(!(await abrirArquivo('Família.agenda')).anotacoes.some((a) => a.titulo === 'Longa'));
  });

  const abrirComSenha = async (senha) => { await app.campo('senha', senha); await app.enter(); };

  await passo('Ctrl+L salva, bloqueia e limpa; senha errada não abre', async () => {
    await app.js(`window.marca = 1`);
    await app.ctrl('n'); await app.escrever('Última hora');
    await app.ctrl('l');
    await app.ate(`window.marca === undefined && document.querySelector('dialog[open] [name=senha]')`);
    assert.equal(await app.js(`document.getElementById('agenda').innerText.includes('praia') || document.getElementById('titulo').value`), '');
    await abrirComSenha('errada'); await erroDoDialogo('Senha incorreta ou arquivo corrompido');
    await app.foto('4-senha');
    await abrirComSenha(SENHA); await app.ate(`document.body.dataset.tela === 'calendario'`);
    await app.ctrl('f'); await app.escrever('ultima hora'); await app.ate(`document.getElementById('titulo-lista').textContent === '1 resultado'`);
  });

  await passo('troca a senha; backup também usa a nova', async () => {
    await app.botao('Opções'); await app.botao('Trocar senha');
    await app.campo('atual', 'errada'); await app.campo('senha', 'nova senha bem longa'); await app.campo('senha2', 'nova senha bem longa'); await app.enter();
    await erroDoDialogo('A senha atual está incorreta');
    await app.campo('atual', SENHA); await app.enter();
    await app.ate(`document.querySelector('dialog h2')?.textContent === 'Senha trocada'`); await app.botao('Fechar');
    for (const f of ['Família.agenda', 'Família.agenda.bak']) {
      await assert.rejects(abrirArquivo(f)); await abrirArquivo(f, 'nova senha bem longa');
    }
  });

  await passo('bloqueia sozinho após 5 minutos, salvando antes', async () => {
    await app.ctrl('n'); await app.escrever('Antes de dormir');
    await app.js(`(() => { window.marca = 1; const a = Date.now; Date.now = () => a() + 301000; })()`);
    await app.ate(`window.marca === undefined && document.querySelector('dialog[open] [name=senha]')`);
    const d = await abrirArquivo('Família.agenda', 'nova senha bem longa');
    assert.ok(d.anotacoes.some((a) => a.titulo === 'Antes de dormir'));
    await app.botao('Cancelar');
  });

  // Os seletores nativos são trocados por respostas prontas; o resto do caminho é o real.
  const simular = (op, resposta) => app.js(`(() => {
    const w = chrome.webview, original = w.postMessage.bind(w);
    w.postMessage = (t) => { const [id, o, a, b] = t.split('\\n'); if (o !== ${JSON.stringify(op)}) return original(t);
      window.enviado = b; w.postMessage = original; w.dispatchEvent(new MessageEvent('message', { data: id + '\\nok\\n' + ${JSON.stringify(resposta)} })); };
  })()`);
  const importar = async (nome, bytes, senha) => {
    await simular('importar', nome + '\n' + Buffer.from(bytes).toString('base64'));
    await app.botao('Importar arquivo'); await app.campo('senha', senha); await app.enter();
  };
  const tituloDialogo = (x) => app.ate(`document.querySelector('dialog h2')?.textContent === ${JSON.stringify(x)}`);

  await passo('exporta e importa: nova, substituir e manter as duas', async () => {
    await simular('exportar', '1');
    await app.botao('Opções de Família'); await app.botao('Exportar'); await tituloDialogo('Agenda exportada'); await app.botao('Fechar');
    const exportado = Buffer.from(await app.js('window.enviado'), 'base64');
    assert.ok(exportado.equals(await readFile(arq('Família.agenda'))));

    const exemplo = await readFile(new URL('exemplo.agenda', import.meta.url));
    await importar('exemplo.agenda', exemplo, 'errada'); await erroDoDialogo('Senha incorreta ou arquivo corrompido');
    await abrirComSenha('exemplo-2027'); await tituloDialogo('Agenda importada'); await app.botao('Fechar');
    assert.ok(exemplo.equals(await readFile(arq('exemplo.agenda'))));

    await importar('Família.agenda', exportado, 'nova senha bem longa'); await tituloDialogo('Esta agenda já existe');
    await app.foto('5-conflito');
    await app.botao('Manter as duas'); await tituloDialogo('Agenda importada'); await app.botao('Fechar');
    const a = await abrirArquivo('Família.agenda', 'nova senha bem longa'), b = await abrirArquivo('Família (2).agenda', 'nova senha bem longa');
    assert.notEqual(a.id, b.id); assert.deepEqual(a.anotacoes, b.anotacoes);

    const antes = await readFile(arq('exemplo.agenda'));
    await importar('outro.agenda', exemplo, 'exemplo-2027'); await tituloDialogo('Esta agenda já existe'); await app.botao('Substituir'); await tituloDialogo('Agenda importada'); await app.botao('Fechar');
    assert.ok(antes.equals(await readFile(arq('exemplo.agenda.bak'))));
    assert.ok(!existsSync(arq('outro.agenda')));
  });

  await passo('arquivo corrompido: recupera pela versão anterior; renomeia e exclui', async () => {
    const b = await readFile(arq('exemplo.agenda')); b[b.length - 1] ^= 1; await writeFile(arq('exemplo.agenda'), b);
    await app.clicar(`[...document.querySelectorAll('.abrir')].find((x) => x.textContent.startsWith('exemplo'))`);
    await abrirComSenha('exemplo-2027'); await erroDoDialogo('Senha incorreta ou arquivo corrompido');
    await app.botao('Usar versão anterior'); await tituloDialogo('Usar a versão anterior'); await abrirComSenha('exemplo-2027');
    await app.ate(`document.body.dataset.tela === 'calendario'`);
    await app.ctrl('l'); await app.ate(`document.querySelector('dialog[open] [name=senha]')`); await app.botao('Cancelar');
    await app.botao('Opções de exemplo'); await app.botao('Renomear'); await app.campo('nome', 'família'); await app.enter(); await erroDoDialogo('Já existe');
    await app.campo('nome', 'Trabalho'); await app.enter();
    await app.ate(`document.getElementById('agendas').innerText.includes('Trabalho')`);
    assert.ok(existsSync(arq('Trabalho.agenda')) && existsSync(arq('Trabalho.agenda.bak')));
    await app.botao('Opções de Trabalho'); await app.botao('Excluir'); await tituloDialogo('Excluir agenda?'); await app.botao('Excluir para sempre');
    await app.ate(`!document.getElementById('agendas').innerText.includes('Trabalho')`);
    assert.deepEqual((await readdir(join(raiz, 'Agendas'))).sort(), ['Família (2).agenda', 'Família.agenda', 'Família.agenda.bak']);
  });

  await passo('a casca recusa nomes perigosos, texto puro, rede e navegação externa', async () => {
    const pedir = (op, a, b = '') => app.js(`new Promise((r) => { const f = (e) => { if (e.data.startsWith('t\\n')) { chrome.webview.removeEventListener('message', f); r(e.data); } }; chrome.webview.addEventListener('message', f); chrome.webview.postMessage(${JSON.stringify(`t\n${op}\n${a}\n${b}`)}); })`);
    for (const n of ['../x', '..\\x', 'C:x', 'NUL', '', 'a.']) assert.match(await pedir('ler', n), /^t\nerro\nNome/);
    assert.match(await pedir('gravar', 'x', Buffer.from('texto puro '.repeat(20)).toString('base64')), /^t\nerro\nConteúdo recusado/);
    assert.match(await pedir('executar', 'x'), /erro/);
    const n = app.erros.length;
    assert.equal(await app.js(`fetch('https://example.com').then(() => 'abriu', () => 'bloqueado')`), 'bloqueado');
    await app.js(`void (location.href = 'https://example.com/')`); await esperar(300);
    assert.equal(await app.js('location.origin'), 'https://agenda.invalid');
    app.erros.length = n; // as tentativas acima geram avisos esperados
  });

  await passo('layout de celular: uma tela por vez, voltar e alvos de 44 px', async () => {
    await app.cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
    await app.clicar(`[...document.querySelectorAll('.abrir')].find((x) => x.textContent.startsWith('FamíliaA'))`); await abrirComSenha('nova senha bem longa');
    await app.ate(`document.body.dataset.tela === 'calendario'`);
    const pequenos = `[...document.querySelectorAll('button, input, select')].filter((e) => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 42)).map((e) => e.id + e.textContent + e.offsetWidth + 'x' + e.offsetHeight)`;
    const larga = 'document.documentElement.scrollWidth > innerWidth';
    for (const tela of ['calendario', 'dia', 'nota']) {
      if (tela === 'dia') await irParaJaneiro();
      if (tela === 'dia') await app.clicar(`[...document.querySelectorAll('#dias button:not(.fora)')][14]`);
      if (tela === 'nota') await app.clicar(`document.querySelector('#anotacoes button')`);
      await app.ate(`document.body.dataset.tela === '${tela}'`);
      assert.deepEqual(await app.js(pequenos), [], tela); assert.equal(await app.js(larga), false);
      assert.equal(await app.js(`['calendario', 'lista', 'nota'].filter((i) => document.getElementById(i).offsetParent).length`), 1);
      await app.foto('6-celular-' + tela);
    }
    await app.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await app.foto('7-celular-escuro');
    await app.cdp('Emulation.setEmulatedMedia', { features: [] });
    await app.clicar(`document.getElementById('titulo')`); await app.escrever('Mudou ');
    await app.botao('Voltar'); await app.botao('Voltar');
    assert.equal(await app.js('document.body.dataset.tela'), 'calendario');
    await app.cdp('Emulation.clearDeviceMetricsOverride');
  });

  await passo('fechar salva o que falta e nada fica em claro no disco', async () => {
    await app.ctrl('n'); await app.escrever('TextoSecretoFinal');
    spawn('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${app.proc.pid}).CloseMainWindow()`]);
    await app.fim;
    const d = await abrirArquivo('Família.agenda', 'nova senha bem longa');
    assert.ok(d.anotacoes.some((a) => a.titulo === 'TextoSecretoFinal'));
    await esperar(1500); // o navegador embutido termina de gravar os arquivos dele
    const agulhas = ['TextoSecretoFinal', 'passagens', 'Viagem', SENHA, 'nova senha bem longa'].flatMap((s) => [Buffer.from(s), Buffer.from(s, 'utf16le')]);
    let n = 0;
    for (const f of await readdir(raiz, { recursive: true })) {
      const c = join(raiz, f);
      if (!(await stat(c)).isFile()) continue;
      const b = await readFile(c); n++;
      for (const a of agulhas) assert.ok(!b.includes(a), `${a} em claro em ${f}`);
    }
    assert.ok(n > 5);
    // A CSP bloqueia estilos que o navegador tenta aplicar sozinho ao formatar; isso é desejado.
    assert.deepEqual(app.erros.filter((e) => !e.startsWith('Applying inline style')), []);
  });
});
