// Dados da agenda e funções puras (sem tela), testáveis no Node.

export const ESQUEMA = 1;
export const BLOQUEIO_PADRAO = 5;
export const BLOQUEIOS = [1, 2, 5, 10, 15, 30, 60];
export const ANO_MIN = 1900;
export const ANO_MAX = 2199;

const agora = () => new Date().toISOString();

export function novaAgenda() {
  const t = agora();
  return { esquema: ESQUEMA, id: crypto.randomUUID(), criadaEm: t, modificadaEm: t, bloqueioMinutos: BLOQUEIO_PADRAO, anotacoes: [] };
}

export function novaAnotacao(data) {
  const t = agora();
  return { id: crypto.randomUUID(), titulo: '', data, hora: '', descricao: '', criadaEm: t, modificadaEm: t };
}

export function dataValida(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m || +m[1] < ANO_MIN || +m[1] > ANO_MAX) return false;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3];
}

const instanteValido = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s));

/** Confere a estrutura depois de decifrar; lança erro se algo não servir. */
export function validar(d) {
  if (d.esquema > ESQUEMA) throw new Error('Esta agenda foi criada por uma versão mais nova do aplicativo');
  const ok = d.esquema === ESQUEMA && instanteValido(d.criadaEm) && instanteValido(d.modificadaEm) &&
    Array.isArray(d.anotacoes) && d.anotacoes.every((a) => a && typeof a === 'object' &&
      typeof a.id === 'string' && typeof a.titulo === 'string' && typeof a.descricao === 'string' &&
      typeof a.data === 'string' && dataValida(a.data) && /^(|([01]\d|2[0-3]):[0-5]\d)$/.test(a.hora) &&
      instanteValido(a.criadaEm) && instanteValido(a.modificadaEm));
  if (!ok) throw new Error('O conteúdo da agenda está em um formato inesperado');
  if (!BLOQUEIOS.includes(d.bloqueioMinutos)) d.bloqueioMinutos = BLOQUEIO_PADRAO;
  return d;
}

export const dataLocal = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const dataInicial = (hoje) => (hoje.getFullYear() === 2027 ? dataLocal(hoje) : '2027-01-01');

/** 42 datas (6 semanas), começando no domingo. Mês de 0 a 11. */
export function gradeDoMes(ano, mes) {
  const inicio = 1 - new Date(ano, mes, 1).getDay();
  return Array.from({ length: 42 }, (_, i) => dataLocal(new Date(ano, mes, inicio + i)));
}

export const doDia = (anotacoes, data) => anotacoes.filter((a) => a.data === data)
  .sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99') || a.criadaEm.localeCompare(b.criadaEm));

/** Texto simples a partir do HTML já sanitizado (só para busca e resumo). */
export function textoDeHtml(html) {
  const e = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"' };
  return html.replace(/<\/?[bi]>/g, '').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|nbsp|quot);/g, (_, n) => e[n]).replace(/\s+/g, ' ').trim();
}

export const simplificar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function buscar(anotacoes, termo) {
  const partes = simplificar(termo).split(/\s+/).filter(Boolean);
  if (!partes.length) return [];
  return anotacoes.filter((a) => {
    const t = simplificar(a.titulo + ' ' + textoDeHtml(a.descricao));
    return partes.every((p) => t.includes(p));
  }).sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));
}

/** Devolve uma mensagem de erro, ou '' se o nome servir nas duas plataformas. */
export function erroNoNome(nome, existentes = []) {
  if (!nome) return 'Informe um nome';
  if (nome.length > 60) return 'Use no máximo 60 caracteres';
  if (/[\\/:*?"<>|\p{Cc}\p{Cs}]/u.test(nome)) return 'Não use os caracteres \\ / : * ? " < > |';
  if (/^[.\s]|[.\s]$/.test(nome)) return 'O nome não pode começar nem terminar com ponto ou espaço';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(nome)) return 'Este nome é reservado pelo Windows';
  const igual = nome.toLowerCase();
  return existentes.some((n) => n.toLowerCase() === igual) ? 'Já existe uma agenda com este nome' : '';
}

/** Ajusta o nome de um arquivo importado e evita repetição. */
export function nomeLivre(arquivo, existentes) {
  let base = arquivo.normalize('NFC').replace(/\.agenda(\.\w+)?$/i, '').replace(/[\\/:*?"<>|\p{Cc}\p{Cs}]/gu, ' ')
    .trim().slice(0, 50).replace(/^[.\s]+|[.\s\p{Cs}]+$/gu, '');
  if (erroNoNome(base)) base = 'Agenda importada';
  let nome = base;
  for (let i = 2; erroNoNome(nome, existentes); i++) nome = `${base} (${i})`;
  return nome;
}
