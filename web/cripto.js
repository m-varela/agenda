// Formato .agenda: veja docs/FORMATO.md. Usa somente a Web Crypto API.

export const ITERACOES = 1_000_000;
export const ITERACOES_MIN = 600_000;
export const ITERACOES_MAX = 10_000_000;
export const TAM_CABECALHO = 58;
const TAM_TAG = 16;
const VERSAO = 1;
const MAGICA = new TextEncoder().encode('AGENDA27');

export class ErroAbertura extends Error {
  constructor() { super('Senha incorreta ou arquivo corrompido'); this.name = 'ErroAbertura'; }
}

function idParaBytes(id) {
  if (!/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) throw new Error('ID inválido');
  return Uint8Array.from(id.replaceAll('-', '').match(/../g), (h) => parseInt(h, 16));
}

function bytesParaId(b) {
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

async function derivar(senha, salt, iteracoes) {
  const base = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iteracoes },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Cria a chave de uma agenda nova (ou de uma troca de senha), sempre com salt novo. */
export async function criarSessao(senha, iteracoes = ITERACOES) {
  if (!senha) throw new Error('Informe uma senha');
  if (!(iteracoes >= ITERACOES_MIN && iteracoes <= ITERACOES_MAX)) throw new Error('Iterações inválidas');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { chave: await derivar(senha, salt, iteracoes), salt, iteracoes };
}

/** Lê os campos públicos do cabeçalho. Devolve null se não for um .agenda aceitável. */
export function lerCabecalho(bytes) {
  if (bytes.length < TAM_CABECALHO || MAGICA.some((b, i) => bytes[i] !== b)) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const iteracoes = v.getUint32(10);
  if (v.getUint16(8) !== VERSAO || iteracoes < ITERACOES_MIN || iteracoes > ITERACOES_MAX) return null;
  return { iteracoes, salt: bytes.slice(14, 30), nonce: bytes.slice(30, 42), id: bytesParaId(bytes.subarray(42, 58)) };
}

export async function cifrar(sessao, dados) {
  const cab = new Uint8Array(TAM_CABECALHO);
  const v = new DataView(cab.buffer);
  const nonce = crypto.getRandomValues(new Uint8Array(12)); // novo a cada gravação
  cab.set(MAGICA, 0);
  v.setUint16(8, VERSAO);
  v.setUint32(10, sessao.iteracoes);
  cab.set(sessao.salt, 14);
  cab.set(nonce, 30);
  cab.set(idParaBytes(dados.id), 42);
  const corpo = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: cab, tagLength: 128 },
    sessao.chave, new TextEncoder().encode(JSON.stringify(dados)));
  const saida = new Uint8Array(TAM_CABECALHO + corpo.byteLength);
  saida.set(cab);
  saida.set(new Uint8Array(corpo), TAM_CABECALHO);
  return saida;
}

/** Abre um arquivo. Qualquer falha gera o mesmo erro, sem revelar o motivo. */
export async function decifrar(bytes, senha) {
  const cab = lerCabecalho(bytes);
  if (!cab || !senha || bytes.length < TAM_CABECALHO + TAM_TAG) throw new ErroAbertura();
  try {
    const chave = await derivar(senha, cab.salt, cab.iteracoes);
    const claro = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: cab.nonce, additionalData: bytes.slice(0, TAM_CABECALHO), tagLength: 128 },
      chave, bytes.slice(TAM_CABECALHO));
    const dados = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(claro));
    if (dados.id !== cab.id) throw new ErroAbertura();
    return { dados, sessao: { chave, salt: cab.salt, iteracoes: cab.iteracoes } };
  } catch {
    throw new ErroAbertura();
  }
}
