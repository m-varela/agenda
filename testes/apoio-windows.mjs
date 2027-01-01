// Abre o .exe e o controla pela porta de depuração do WebView2, como um usuário faria.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';

export const exe = fileURLToPath(new URL('../dist/Agenda2027.exe', import.meta.url));

export async function iniciarApp(raiz) {
  const porta = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(exe, ['--pasta', raiz], { env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${porta}` } });
  const fim = new Promise((r) => proc.on('exit', r));
  let alvo;
  for (let i = 0; i < 100 && !alvo; i++) {
    await esperar(100);
    alvo = await fetch(`http://127.0.0.1:${porta}/json`).then((r) => r.json()).then((l) => l.find((x) => x.url.startsWith('https://agenda.invalid')), () => null);
  }
  assert.ok(alvo, 'o aplicativo não abriu');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  let n = 0;
  const pend = new Map(), erros = [];
  ws.onmessage = ({ data }) => {
    const r = JSON.parse(data);
    if (r.method === 'Runtime.exceptionThrown') erros.push(r.params.exceptionDetails.exception?.description ?? r.params.exceptionDetails.text);
    if (r.method === 'Log.entryAdded' && r.params.entry.level === 'error') erros.push(r.params.entry.text + ' ' + (r.params.entry.url ?? ''));
    if (r.id) { pend.get(r.id)(r); pend.delete(r.id); }
  };
  const cdp = (method, params = {}) => new Promise((r, x) => {
    pend.set(++n, (m) => (m.error ? x(new Error(method + ': ' + m.error.message)) : r(m.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable');
  const js = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const ate = async (expressao, limite = 10000) => {
    for (const t = Date.now(); Date.now() - t < limite; await esperar(40)) if (await js(`!!(${expressao})`).catch(() => false)) return;
    throw new Error('Tempo esgotado: ' + expressao + '\nTela: ' + await js('document.body.innerText'));
  };
  const app = {
    cdp, js, ate, erros, fim, proc,
    clicar: async (expressao, dx = null) => {
      await ate(expressao);
      const p = await js(`(() => { const e = ${expressao}; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.left + (${dx} ?? r.width / 2), r.top + r.height / 2]; })()`);
      for (const type of ['mousePressed', 'mouseReleased']) await cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
    },
    escrever: (text) => cdp('Input.insertText', { text }),
    tecla: async (key, code, vk, modifiers = 0, text) => {
      await cdp('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers, text });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
    },
    enter: () => app.tecla('Enter', 'Enter', 13, 0, '\r'),
    ctrl: (l) => app.tecla(l, 'Key' + l.toUpperCase(), l.toUpperCase().charCodeAt(0), 2),
    botao: (texto) => app.clicar(`[...(document.querySelector('dialog[open]') ?? document).querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(texto)} || b.getAttribute('aria-label') === ${JSON.stringify(texto)})`),
    campo: async (nome, valor) => { await app.clicar(`document.querySelector('dialog [name=${nome}]')`); await js(`document.querySelector('dialog [name=${nome}]').select()`); await app.escrever(valor); },
    salvo: () => ate(`document.getElementById('estado').textContent === 'Salvo'`),
    foto: async (nome) => {
      if (!process.env.CAPTURAS) return;
      await writeFile(join(process.env.CAPTURAS, nome + '.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    },
  };
  await ate(`!document.getElementById("sem-agendas").hidden || document.querySelector("#agendas li")`);
  return app;
}
