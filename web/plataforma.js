// Única ligação com as cascas. Só passam por aqui nomes de arquivo e bytes já
// criptografados. As duas cascas usam o mesmo protocolo de texto:
//   pedido:   id \n operação \n argumento 1 \n argumento 2
//   resposta: id \n ok|erro \n conteúdo        evento: 0 \n evento \n nome

const pedidos = new Map();
const ouvintes = new Map();
const windows = globalThis.chrome?.webview;
const android = globalThis.PonteNativa;

function receber(texto) {
  const a = texto.indexOf('\n'), b = texto.indexOf('\n', a + 1);
  const id = texto.slice(0, a), tipo = texto.slice(a + 1, b), conteudo = texto.slice(b + 1);
  if (tipo === 'evento') return ouvintes.get(conteudo)?.();
  const p = pedidos.get(id);
  pedidos.delete(id);
  if (tipo === 'ok') p?.resolve(conteudo); else p?.reject(new Error(conteudo));
}

if (windows) windows.addEventListener('message', (e) => receber(e.data));
else globalThis.receberDaPonte = receber;

function pedir(op, a = '', b = '') {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    pedidos.set(id, { resolve, reject });
    const texto = `${id}\n${op}\n${a}\n${b}`;
    if (windows) windows.postMessage(texto);
    else if (android) android.enviar(texto);
    else reject(new Error('Abra esta página pelo aplicativo'));
  });
}

function paraBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
function deBase64(s) {
  const t = atob(s), b = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
  return b;
}

/** Eventos: 'pausar', 'retomar', 'voltar', 'fechar', 'tema-claro', 'tema-escuro'. */
export const aoEvento = (nome, f) => ouvintes.set(nome, f);

/** Informa o tema ('claro', 'escuro' ou '' para seguir o navegador). */
export const iniciar = () => pedir('iniciar');

/** [{ nome, modificado: Date, temBackup, inicio: bytes do cabeçalho }] */
export async function listar() {
  const t = await pedir('listar');
  return t.split('\n').filter(Boolean).map((l) => {
    const [nome, ms, backup, inicio] = l.split('\t');
    return { nome, modificado: new Date(+ms), temBackup: backup === '1', inicio: deBase64(inicio) };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
export const ler = async (nome) => deBase64(await pedir('ler', nome));
export const lerBackup = async (nome) => deBase64(await pedir('lerBackup', nome));
export const gravar = (nome, bytes) => pedir('gravar', nome, paraBase64(bytes));
export const renomear = (nome, novo) => pedir('renomear', nome, novo);
export const excluir = (nome) => pedir('excluir', nome);
/** Abre o seletor nativo. Devolve false se o usuário cancelar. */
export const exportar = async (nome, bytes) => (await pedir('exportar', nome, paraBase64(bytes))) === '1';
/** Abre o seletor nativo. Devolve { arquivo, bytes } ou null se cancelar. */
export async function importar() {
  const t = await pedir('importar');
  const i = t.indexOf('\n');
  return i < 0 ? null : { arquivo: t.slice(0, i), bytes: deBase64(t.slice(i + 1)) };
}
/** Avisa a casca que o pedido de fechar foi recebido e está sendo tratado. */
export const fechando = () => pedir('fechando');
/** Fecha a janela (Windows) ou deixa o app em segundo plano (Android). */
export const sair = () => pedir('sair');
