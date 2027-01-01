/** Cria um elemento: el('button', { className: 'x', onclick: f }, 'texto'). */
export function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}

/**
 * Mostra um diálogo e devolve { botao, valores }, ou null se for cancelado.
 * campos: [{ nome, rotulo, tipo, valor, opcoes, dica }]   botoes: [{ valor, rotulo, classe, livre }]
 * conferir(valores, botao): pode ser assíncrona; se devolver texto, mostra como erro e mantém aberto.
 * Um botão "livre" não passa pela conferência.
 */
export function perguntar({ titulo, textos = [], campos = [], botoes, conferir, empilhar = false }) {
  return new Promise((resolve) => {
    let ocupado = false;
    const erro = el('p', { className: 'erro' });
    erro.setAttribute('role', 'alert');
    const entradas = campos.map((c) => {
      const entrada = c.opcoes
        ? el('select', {}, ...c.opcoes.map(([v, r]) => el('option', { value: v, selected: v === c.valor }, r)))
        : el('input', { type: c.tipo ?? 'text', value: c.valor ?? '', autocomplete: c.tipo === 'password' ? 'new-password' : 'off', spellcheck: false });
      entrada.name = c.nome;
      return entrada;
    });
    const fim = (r) => {
      for (const i of entradas) i.value = '';
      d.close();
      d.remove();
      resolve(r);
    };
    const escolher = async (b) => {
      if (ocupado) return;
      const valores = Object.fromEntries(entradas.map((i) => [i.name, i.value]));
      if (conferir && !b.livre) {
        ocupado = true;
        erro.textContent = '';
        d.classList.add('ocupado');
        const m = await Promise.resolve().then(() => conferir(valores, b.valor)).catch((e) => e.message);
        ocupado = false;
        d.classList.remove('ocupado');
        if (m) { erro.textContent = m; entradas[0]?.focus(); entradas[0]?.select?.(); return; }
      }
      fim({ botao: b.valor, valores });
    };
    const forma = el('form', { onsubmit: (e) => { e.preventDefault(); escolher(botoes[0]); } },
      el('h2', {}, titulo),
      ...textos.map((t) => el('p', {}, t)),
      ...campos.map((c, i) => el('label', {}, c.rotulo, entradas[i], ...(c.dica ? [el('small', {}, c.dica)] : []))),
      erro,
      el('div', { className: empilhar ? 'botoes empilhados' : 'botoes' },
        ...botoes.map((b, i) => el('button', { type: i ? 'button' : 'submit', className: b.classe ?? (i || empilhar ? '' : 'principal'),
          onclick: i ? () => escolher(b) : null }, b.rotulo)),
        el('button', { type: 'button', className: 'cancelar', onclick: () => ocupado || fim(null) }, botoes.length ? 'Cancelar' : 'Fechar')));
    const d = el('dialog', { oncancel: (e) => { e.preventDefault(); if (!ocupado) fim(null); } }, forma);
    document.body.append(d);
    d.showModal();
    (entradas[0] ?? forma.querySelector('button.cancelar')).focus();
  });
}

/** Fecha o diálogo aberto, se houver. Devolve true se havia um. */
export function cancelarDialogo() {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  d?.querySelector('.cancelar').click();
  return !!d;
}

export const avisar = (titulo, ...textos) => perguntar({ titulo, textos, botoes: [] });
