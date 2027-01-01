import * as p from './plataforma.js';
import * as m from './modelo.js';
import { criarSessao, cifrar, decifrar, lerCabecalho } from './cripto.js';
import { Salvador } from './salvador.js';
import { Editor } from './editor.js';
import { el, perguntar, avisar, cancelarDialogo } from './dialogo.js';

const $ = (id) => document.getElementById(id);
const LIMITE_BUSCA = 200;
const MESES = Array.from({ length: 12 }, (_, i) => new Date(2027, i, 1).toLocaleDateString('pt-BR', { month: 'long' }));
const dataPorExtenso = (s, op = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Date(s + 'T12:00').toLocaleDateString('pt-BR', op);

// Estado da agenda aberta; null na tela inicial.
let aberta = null; // { nome, dados, sessao, salvador }
let dia = '', mes = null, nota = null, bloqueando = null;
let ultimaAtividade = Date.now();

const editor = new Editor($('editor'), $('barra'), () => alterou());
const tela = (t) => { document.body.dataset.tela = t; };
const telaAtual = () => document.body.dataset.tela;

/* ---------- Tela inicial ---------- */

async function mostrarAgendas() {
  const agendas = await p.listar();
  $('sem-agendas').hidden = agendas.length > 0;
  $('agendas').replaceChildren(...agendas.map((a) => el('li', {},
    el('button', { className: 'abrir', onclick: tarefa(() => abrir(a)) },
      el('strong', {}, a.nome), el('span', { className: 'suave pequeno' }, 'Alterada em ' + a.modificado.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))),
    el('button', { onclick: tarefa(() => opcoesDoArquivo(a)), ariaLabel: 'Opções de ' + a.nome }, '⋮'))));
  return agendas;
}

const nomes = async () => (await p.listar()).map((a) => a.nome);

const CAMPOS_SENHA = [
  { nome: 'senha', rotulo: 'Senha', tipo: 'password', dica: 'Recomendado: 12 ou mais caracteres.' },
  { nome: 'senha2', rotulo: 'Confirme a senha', tipo: 'password' },
];
const AVISO_SENHA = 'Não existe recuperação: se você esquecer a senha, o conteúdo estará perdido.';
const erroNaSenha = (v) => (!v.senha ? 'Informe uma senha' : v.senha.normalize('NFC') !== v.senha2.normalize('NFC') ? 'As senhas são diferentes' : '');

/** Senha curta é permitida, mas exige confirmar de propósito. */
function conferirSenhaNova() {
  let avisada = null;
  return (v) => {
    const erro = erroNaSenha(v);
    if (erro) return erro;
    if ([...v.senha].length < 12 && avisada !== v.senha) {
      avisada = v.senha;
      return 'Senha curta: é mais fácil de descobrir. Confirme de novo para usar mesmo assim.';
    }
    return '';
  };
}

async function criar() {
  const senhaOk = conferirSenhaNova();
  let nova;
  await perguntar({
    titulo: 'Nova agenda',
    textos: ['O nome fica visível sem a senha.', AVISO_SENHA],
    campos: [{ nome: 'nome', rotulo: 'Nome' }, ...CAMPOS_SENHA],
    botoes: [{ valor: 'criar', rotulo: 'Criar' }],
    conferir: async (v) => {
      const nome = v.nome.trim().normalize('NFC');
      const erro = m.erroNoNome(nome, await nomes()) || senhaOk(v);
      if (erro) return erro;
      const sessao = await criarSessao(v.senha), dados = m.novaAgenda();
      await p.gravar(nome, await cifrar(sessao, dados));
      nova = { nome, dados, sessao };
    },
  });
  if (nova) entrar(nova); else await mostrarAgendas();
}

async function abrir({ nome, temBackup }) {
  let r;
  const resposta = await perguntar({
    titulo: nome,
    campos: [{ nome: 'senha', rotulo: 'Senha', tipo: 'password' }],
    botoes: [{ valor: 'abrir', rotulo: 'Abrir' }, ...(temBackup ? [{ valor: 'backup', rotulo: 'Usar versão anterior', livre: true }] : [])],
    conferir: async (v) => {
      r = await decifrar(await p.ler(nome), v.senha);
      m.validar(r.dados);
    },
  });
  if (resposta?.botao === 'backup') return restaurar(nome);
  if (resposta) entrar({ nome, ...r });
}

async function restaurar(nome) {
  let r;
  const resposta = await perguntar({
    titulo: 'Usar a versão anterior',
    textos: ['Use isto se o arquivo atual não abrir. A versão anterior passa a ser a atual, e a atual vira o backup.'],
    campos: [{ nome: 'senha', rotulo: 'Senha', tipo: 'password' }],
    botoes: [{ valor: 'ok', rotulo: 'Restaurar' }],
    conferir: async (v) => {
      const bytes = await p.lerBackup(nome);
      r = await decifrar(bytes, v.senha);
      m.validar(r.dados);
      await p.gravar(nome, bytes);
    },
  });
  if (resposta) entrar({ nome, ...r });
}

async function opcoesDoArquivo({ nome }) {
  const r = await perguntar({
    titulo: nome, empilhar: true,
    botoes: [{ valor: 'exportar', rotulo: 'Exportar' }, { valor: 'renomear', rotulo: 'Renomear' }, { valor: 'excluir', rotulo: 'Excluir', classe: 'perigo' }],
  });
  if (r?.botao === 'exportar') await exportar(nome);
  if (r?.botao === 'renomear') {
    await perguntar({
      titulo: 'Renomear agenda', campos: [{ nome: 'nome', rotulo: 'Novo nome', valor: nome }], botoes: [{ valor: 'ok', rotulo: 'Renomear' }],
      conferir: async (v) => {
        const novo = v.nome.trim().normalize('NFC');
        if (novo === nome) return '';
        const erro = m.erroNoNome(novo, (await nomes()).filter((n) => n !== nome));
        if (erro) return erro;
        await p.renomear(nome, novo);
      },
    });
  }
  if (r?.botao === 'excluir') {
    await perguntar({
      titulo: 'Excluir agenda?', textos: [`"${nome}" e o backup dela serão apagados deste aparelho. Não é possível desfazer.`],
      botoes: [{ valor: 'ok', rotulo: 'Excluir para sempre', classe: 'perigo' }],
      conferir: async () => { await p.excluir(nome); },
    });
  }
  await mostrarAgendas();
}

async function exportar(nome) {
  if (await p.exportar(nome, await p.ler(nome))) {
    await avisar('Agenda exportada', 'O arquivo continua criptografado e abre com a senha atual da agenda.');
  }
}

async function importar() {
  const arq = await p.importar();
  if (!arq) return;
  const cab = lerCabecalho(arq.bytes);
  let r;
  const ok = await perguntar({
    titulo: 'Importar agenda', textos: [arq.arquivo],
    campos: [{ nome: 'senha', rotulo: 'Senha do arquivo', tipo: 'password' }],
    botoes: [{ valor: 'ok', rotulo: 'Continuar' }],
    conferir: async (v) => {
      r = await decifrar(arq.bytes, v.senha);
      m.validar(r.dados);
      // Se a senha for a mesma, mostra a data real da agenda que já existe.
      r.existente = (await p.listar()).find((a) => lerCabecalho(a.inicio)?.id === cab.id);
      if (r.existente) {
        r.data = await decifrar(await p.ler(r.existente.nome), v.senha).then((x) => new Date(x.dados.modificadaEm), () => r.existente.modificado);
      }
    },
  });
  if (!ok) return;

  const copiar = async () => p.gravar(m.nomeLivre(arq.arquivo, await nomes()), arq.bytes);
  if (!r.existente) await copiar();
  else {
    const f = (d) => d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
    const escolha = await perguntar({
      titulo: 'Esta agenda já existe', empilhar: true,
      textos: [`Neste aparelho: "${r.existente.nome}", modificada em ${f(r.data)}.`, `No arquivo: modificada em ${f(new Date(r.dados.modificadaEm))}.`,
        'Ao substituir, a versão deste aparelho vira o backup.'],
      botoes: [{ valor: 'duas', rotulo: 'Manter as duas' }, { valor: 'substituir', rotulo: 'Substituir' }],
      conferir: async (_, b) => {
        if (b === 'substituir') await p.gravar(r.existente.nome, arq.bytes);
        else {
          r.dados.id = crypto.randomUUID();
          arq.bytes = await cifrar(r.sessao, r.dados);
          await copiar();
        }
      },
    });
    if (!escolha) return;
  }
  await mostrarAgendas();
  await avisar('Agenda importada', 'Ela abre com a senha do arquivo importado.');
}

/* ---------- Agenda aberta ---------- */

function entrar({ nome, dados, sessao }) {
  aberta = { nome, dados, sessao };
  aberta.salvador = new Salvador(async () => {
    colherTexto();
    dados.modificadaEm = new Date().toISOString();
    await p.gravar(nome, await cifrar(aberta.sessao, dados));
  }, (e) => {
    $('estado').dataset.estado = e;
    $('estado').textContent = { salvando: 'Salvando', salvo: 'Salvo', erro: 'Erro ao salvar' }[e];
  });
  ultimaAtividade = Date.now();
  $('nome').textContent = nome;
  $('estado').textContent = '';
  $('busca').value = '';
  irPara(m.dataInicial(new Date()));
  fecharNota();
  tela('calendario');
}

function alterou() {
  if (!nota) return;
  if (!aberta.dados.anotacoes.includes(nota)) { aberta.dados.anotacoes.push(nota); desenharCalendario(); }
  nota.modificadaEm = new Date().toISOString();
  aberta.salvador.alterar();
}

/** Passa o texto do editor para os dados. Feito só ao salvar ou trocar, porque pode ser longo. */
function colherTexto() { if (nota && editor.campo) nota.descricao = editor.html(); }

function irPara(data) {
  dia = data;
  mes = new Date(+data.slice(0, 4), data.slice(5, 7) - 1, 1);
  desenharCalendario();
  desenharLista();
}

function desenharCalendario() {
  const hoje = m.dataLocal(new Date()), com = new Map();
  for (const a of aberta.dados.anotacoes) com.set(a.data, (com.get(a.data) ?? 0) + 1);
  $('mes').textContent = `${MESES[mes.getMonth()]} de ${mes.getFullYear()}`;
  const prefixo = m.dataLocal(mes).slice(0, 7);
  $('dias').replaceChildren(...m.gradeDoMes(mes.getFullYear(), mes.getMonth()).map((d) => {
    const n = com.get(d), b = el('button', { onclick: () => { $('busca').value = ''; fecharNota(); irPara(d); tela('dia'); } }, String(+d.slice(8)));
    b.disabled = !m.dataValida(d);
    b.classList.toggle('fora', !d.startsWith(prefixo));
    b.classList.toggle('hoje', d === hoje);
    b.classList.toggle('tem', !!n);
    b.setAttribute('aria-pressed', d === dia);
    b.setAttribute('aria-label', dataPorExtenso(d) + (n ? `, ${n} ${n > 1 ? 'anotações' : 'anotação'}` : ''));
    return b;
  }));
}

function desenharLista() {
  const termo = $('busca').value.trim();
  const todas = termo ? m.buscar(aberta.dados.anotacoes, termo) : m.doDia(aberta.dados.anotacoes, dia);
  $('titulo-lista').textContent = termo ? `${todas.length} ${todas.length === 1 ? 'resultado' : 'resultados'}` : dataPorExtenso(dia, { weekday: 'long', day: 'numeric', month: 'long' });
  $('anotacoes').replaceChildren(...todas.slice(0, LIMITE_BUSCA).map((a) => {
    const b = el('button', { onclick: () => abrirNota(a) }, el('strong', {}, a.titulo || 'Sem título'));
    const resumo = [termo && dataPorExtenso(a.data, { dateStyle: 'short' }), a.hora, m.textoDeHtml(a.descricao.slice(0, 400)).slice(0, 80)];
    b.append(el('span', { className: 'suave pequeno' }, resumo.filter(Boolean).join(' · ')));
    b.setAttribute('aria-current', a === nota);
    return el('li', {}, b);
  }));
  $('sem-anotacoes').textContent = todas.length > LIMITE_BUSCA ? `Mostrando as primeiras ${LIMITE_BUSCA}. Refine a busca.`
    : todas.length ? '' : termo ? 'Nada encontrado.' : 'Nenhuma anotação neste dia.';
}

function abrirNota(a) {
  fecharNota();
  if (a.data !== dia) irPara(a.data);
  nota = a;
  $('titulo').value = a.titulo;
  $('data').value = a.data;
  $('hora').value = a.hora;
  editor.abrir(a.descricao);
  $('sem-nota').hidden = true;
  $('com-nota').hidden = false;
  desenharLista();
  tela('nota');
}

function fecharNota() {
  colherTexto();
  nota = null;
  editor.fechar();
  $('titulo').value = $('data').value = $('hora').value = '';
  $('sem-nota').hidden = false;
  $('com-nota').hidden = true;
}

function novaNota() {
  $('busca').value = '';
  abrirNota(m.novaAnotacao(dia));
  $('titulo').focus();
}

async function excluirNota() {
  const alvo = nota;
  if (!await perguntar({ titulo: 'Excluir anotação?', textos: [alvo.titulo || 'Sem título'], botoes: [{ valor: 'ok', rotulo: 'Excluir', classe: 'perigo' }] })) return;
  fecharNota();
  const lista = aberta.dados.anotacoes, i = lista.indexOf(alvo);
  if (i >= 0) { lista.splice(i, 1); aberta.salvador.alterar(); }
  desenharCalendario();
  desenharLista();
  tela('dia');
}

async function opcoes() {
  const r = await perguntar({
    titulo: 'Opções', empilhar: true,
    botoes: [{ valor: 'exportar', rotulo: 'Exportar agenda' }, { valor: 'senha', rotulo: 'Trocar senha' }, { valor: 'tempo', rotulo: 'Bloqueio automático' }],
  });
  if (r?.botao === 'exportar') { await aberta.salvador.descarregar(); await exportar(aberta.nome); }
  if (r?.botao === 'senha') await trocarSenha();
  if (r?.botao === 'tempo') {
    const t = await perguntar({
      titulo: 'Bloqueio automático', botoes: [{ valor: 'ok', rotulo: 'Salvar' }],
      campos: [{ nome: 'min', rotulo: 'Bloquear depois de', valor: String(aberta.dados.bloqueioMinutos), opcoes: m.BLOQUEIOS.map((n) => [String(n), n === 1 ? '1 minuto' : n + ' minutos']) }],
    });
    if (t) { aberta.dados.bloqueioMinutos = +t.valores.min; aberta.salvador.alterar(); }
  }
}

async function trocarSenha() {
  const senhaOk = conferirSenhaNova();
  const r = await perguntar({
    titulo: 'Trocar senha', textos: [AVISO_SENHA, 'Cópias exportadas antes continuam abrindo com a senha antiga.'],
    campos: [{ nome: 'atual', rotulo: 'Senha atual', tipo: 'password' }, ...CAMPOS_SENHA.map((c) => ({ ...c, rotulo: c.nome === 'senha' ? 'Nova senha' : 'Confirme a nova senha' }))],
    botoes: [{ valor: 'ok', rotulo: 'Trocar' }],
    conferir: async (v) => {
      const erro = senhaOk(v);
      if (erro) return erro;
      await aberta.salvador.descarregar();
      try { await decifrar(await p.ler(aberta.nome), v.atual); } catch { return 'A senha atual está incorreta'; }
      const nova = await criarSessao(v.senha), antiga = aberta.sessao;
      aberta.sessao = nova;
      aberta.salvador.alterar();
      try { await aberta.salvador.descarregar(); } catch (e) { aberta.sessao = antiga; throw e; }
      // Segunda gravação: o backup também passa a usar a senha nova.
      aberta.salvador.alterar();
      await aberta.salvador.descarregar();
    },
  });
  if (r) await avisar('Senha trocada', 'Use a nova senha na próxima vez.');
}

/* ---------- Bloqueio ---------- */

/** Salva, apaga a tela e recarrega a página, o que descarta a chave, os textos e o histórico de desfazer. */
function bloquear() {
  if (!aberta) return Promise.resolve();
  bloqueando ??= salvarEBloquear().finally(() => { bloqueando = null; });
  return bloqueando;
}

async function salvarEBloquear() {
  await aberta.salvador.descarregar();
  window.name = aberta.nome;
  fecharNota();
  aberta = null;
  document.body.replaceChildren();
  location.reload();
}

function conferirInatividade() {
  const passou = Date.now() - ultimaAtividade;
  const vencido = aberta && (passou < 0 || passou >= aberta.dados.bloqueioMinutos * 60_000);
  if (vencido) bloquear().catch(() => {}); // se não conseguir salvar, tenta de novo em seguida
  return vencido;
}

/* ---------- Eventos ---------- */

/** Executa uma ação da tela e mostra os erros inesperados. */
function tarefa(f) {
  return async (...a) => {
    try { await f(...a); } catch (e) { await avisar('Não foi possível concluir', e.message); }
  };
}

function voltar() {
  if (cancelarDialogo()) return;
  const t = telaAtual();
  if (t === 'nota') { fecharNota(); desenharCalendario(); desenharLista(); tela('dia'); }
  else if (t === 'dia') { $('busca').value = ''; desenharLista(); tela('calendario'); }
  else p.sair();
}

function pesquisar() {
  desenharLista();
  if (telaAtual() === 'calendario' && $('busca').value.trim()) tela('dia');
}

$('criar').onclick = tarefa(criar);
$('importar').onclick = tarefa(importar);
$('voltar').onclick = voltar;
$('nova').onclick = novaNota;
$('opcoes').onclick = tarefa(opcoes);
$('bloquear').onclick = tarefa(bloquear);
$('excluir-nota').onclick = tarefa(excluirNota);
$('hoje').onclick = () => { $('busca').value = ''; fecharNota(); irPara(m.dataLocal(new Date())); };
document.querySelector('.navegacao').onclick = (e) => {
  const n = +e.target.dataset?.meses;
  if (!n) return;
  const novo = new Date(mes.getFullYear(), mes.getMonth() + n, 1);
  if (novo.getFullYear() >= m.ANO_MIN && novo.getFullYear() <= m.ANO_MAX) { mes = novo; desenharCalendario(); }
};
let esperaBusca;
$('busca').oninput = () => { clearTimeout(esperaBusca); esperaBusca = setTimeout(() => aberta && (colherTexto(), pesquisar()), 200); };
$('titulo').oninput = () => { nota.titulo = $('titulo').value; alterou(); desenharLista(); };
$('hora').oninput = () => { nota.hora = $('hora').value; alterou(); desenharLista(); };
$('data').onchange = () => {
  const d = $('data').value;
  if (!m.dataValida(d)) { $('data').value = nota.data; return; }
  nota.data = d;
  alterou();
  irPara(d);
};
$('semana').append(...['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d) => el('span', {}, d)));

document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.altKey || e.shiftKey) return;
  const k = e.key.toLowerCase();
  if (!'nfl'.includes(k)) return;
  e.preventDefault();
  if (document.querySelector('dialog[open]')) return;
  if (k === 'n') { if (aberta) novaNota(); else $('criar').click(); }
  if (k === 'f' && aberta) { if (telaAtual() === 'nota' && getComputedStyle($('busca')).display === 'none') voltar(); $('busca').focus(); $('busca').select(); }
  if (k === 'l') $('bloquear').click();
});
for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'input']) {
  addEventListener(t, () => { if (!conferirInatividade()) ultimaAtividade = Date.now(); }, { capture: true, passive: true });
}
for (const t of ['dragover', 'drop']) addEventListener(t, (e) => e.preventDefault());
setInterval(conferirInatividade, 5000);

const salvarJa = () => { aberta?.salvador.descarregar().catch(() => {}); };
const retomar = () => { if (!conferirInatividade()) document.body.classList.remove('oculto'); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { document.body.classList.toggle('oculto', !!aberta); salvarJa(); } else retomar();
});
p.aoEvento('pausar', salvarJa);
p.aoEvento('retomar', retomar);
p.aoEvento('voltar', voltar);
p.aoEvento('tema-claro', () => { document.documentElement.dataset.tema = 'claro'; });
p.aoEvento('tema-escuro', () => { document.documentElement.dataset.tema = 'escuro'; });
let perguntaFechar = false;
p.aoEvento('fechar', async () => {
  p.fechando();
  try { await aberta?.salvador.descarregar(); } catch {
    if (perguntaFechar) return;
    perguntaFechar = true;
    const r = await perguntar({ titulo: 'Erro ao salvar', textos: ['As últimas alterações não foram gravadas. Fechar mesmo assim?'], botoes: [{ valor: 'ok', rotulo: 'Fechar sem salvar', classe: 'perigo' }] });
    perguntaFechar = false;
    if (!r) return;
  }
  p.sair();
});

tarefa(async () => {
  const tema = await p.iniciar();
  if (tema) document.documentElement.dataset.tema = tema;
  const anterior = window.name;
  window.name = '';
  const a = (await mostrarAgendas()).find((x) => x.nome === anterior);
  if (a) await abrir(a);
})();
