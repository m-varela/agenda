// Reconstrói o HTML só com os elementos permitidos. O DOMParser cria um documento
// inerte: não executa scripts nem carrega mídia. Nada do original é reaproveitado.

const TROCA = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', UL: 'ul', OL: 'ol', LI: 'li', BR: 'br',
  H1: 'h3', H2: 'h3', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3' };
for (const t of ['P', 'DIV', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE',
  'NAV', 'ADDRESS', 'TR', 'DT', 'DD', 'FIGCAPTION']) TROCA[t] = 'div';

const DESCARTAR = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'IFRAME', 'FRAME', 'FRAMESET', 'OBJECT', 'EMBED',
  'APPLET', 'IMG', 'PICTURE', 'VIDEO', 'AUDIO', 'SOURCE', 'TRACK', 'CANVAS', 'MAP', 'HEAD', 'TITLE', 'META', 'LINK', 'BASE',
  'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'DATALIST', 'PORTAL']);

function copiar(origem, destino, colagem) {
  for (const n of origem.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = colagem && !n.parentElement?.closest('pre') ? n.data.replace(/[ \t\r\n]+/g, ' ') : n.data;
      if (t) destino.append(t);
    } else if (n.nodeType === Node.ELEMENT_NODE && n.namespaceURI === 'http://www.w3.org/1999/xhtml' && !DESCARTAR.has(n.tagName)) {
      let tag = TROCA[n.tagName];
      if (colagem && /^(b|i)$|^$/.test(tag ?? '')) {
        // Editores online marcam negrito e itálico por estilo. Lê o atributo, porque a CSP desativa n.style.
        const estilo = n.getAttribute('style') ?? '', peso = /font-weight:\s*(\w+)/i.exec(estilo)?.[1];
        if (tag === 'b' && (peso === 'normal' || peso === '400')) tag = undefined;
        else if (!tag && (peso === 'bold' || +peso >= 600)) tag = 'b';
        else if (!tag && /font-style:\s*italic/i.test(estilo)) tag = 'i';
      }
      if (!tag) { copiar(n, destino, colagem); continue; }
      const e = document.createElement(tag);
      if (tag === 'ul' && n.classList.contains('tarefas')) e.className = 'tarefas';
      if (tag === 'li' && n.parentElement?.matches('ul.tarefas')) e.dataset.feita = String(n.dataset.feita === 'true');
      if (tag !== 'br') copiar(n, e, colagem);
      destino.append(e);
    }
  }
}

/** Recebe texto HTML ou um elemento; devolve um fragmento seguro. */
export function sanitizar(origem, colagem = false) {
  const f = document.createDocumentFragment();
  copiar(typeof origem === 'string' ? new DOMParser().parseFromString(origem, 'text/html').body : origem, f, colagem);
  return f;
}

export function paraHtml(fragmento) {
  const d = document.createElement('div');
  d.append(fragmento);
  return d.innerHTML;
}

export function textoParaHtml(texto) {
  const f = document.createDocumentFragment();
  for (const linha of texto.split(/\r\n?|\n/)) {
    const d = document.createElement('div');
    d.append(linha || document.createElement('br'));
    f.append(d);
  }
  // Uma única linha entra no meio do texto, sem criar parágrafo.
  if (f.childNodes.length === 1) f.replaceChildren(...f.firstChild.childNodes);
  return paraHtml(f);
}
