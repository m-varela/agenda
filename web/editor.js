import { sanitizar, paraHtml, textoParaHtml } from './sanitizar.js';

const cmd = (nome, valor) => document.execCommand(nome, false, valor);

/** Editor com contenteditable. Um elemento novo a cada anotação evita misturar o histórico de desfazer. */
export class Editor {
  constructor(area, barra, aoAlterar) {
    Object.assign(this, { area, barra, aoAlterar, campo: null });
    barra.addEventListener('mousedown', (e) => e.preventDefault()); // não perder a seleção
    barra.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && this.campo) { this.executar(b.dataset.cmd); }
    });
    document.addEventListener('selectionchange', () => this.#marcarBotoes());
  }

  abrir(html) {
    const c = document.createElement('div');
    c.className = 'texto';
    c.contentEditable = 'true';
    c.spellcheck = false;
    c.setAttribute('role', 'textbox');
    c.setAttribute('aria-multiline', 'true');
    c.setAttribute('aria-label', 'Descrição');
    c.dataset.dica = 'Escreva aqui…';
    c.append(sanitizar(html));
    c.addEventListener('input', (e) => this.#aoDigitar(e));
    c.addEventListener('paste', (e) => this.#colar(e));
    c.addEventListener('mousedown', (e) => { if (this.#tarefaEm(e)) e.preventDefault(); });
    c.addEventListener('click', (e) => { const li = this.#tarefaEm(e); if (li) this.#alternar(li); });
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.ctrlKey) {
        const li = this.#noCursor('ul.tarefas > li');
        if (li) { e.preventDefault(); this.#alternar(li); }
      }
    });
    this.area.replaceChildren(c);
    this.campo = c;
    this.#vazio();
    cmd('styleWithCSS', false);
    cmd('defaultParagraphSeparator', 'div');
  }

  fechar() { this.area.replaceChildren(); this.campo = null; }

  html() {
    return this.campo.textContent || this.campo.querySelector('li') ? paraHtml(sanitizar(this.campo)) : '';
  }

  executar(nome) {
    this.campo.focus();
    const lista = this.#noCursor('ul, ol');
    const tarefas = lista?.matches('ul.tarefas');
    if (nome === 'h3') cmd('formatBlock', this.#noCursor('h3') ? 'div' : 'h3');
    else if (nome === 'tarefas') {
      if (tarefas) cmd('insertUnorderedList');
      else {
        if (!lista?.matches('ul')) cmd('insertUnorderedList');
        this.#noCursor('ul')?.classList.add('tarefas');
      }
    } else if (nome === 'insertUnorderedList' && tarefas) lista.removeAttribute('class');
    else cmd(nome);
    this.#alterado();
  }

  #noCursor(seletor) {
    const n = getSelection().anchorNode;
    const e = (n?.nodeType === Node.TEXT_NODE ? n.parentElement : n)?.closest?.(seletor);
    return e && this.campo?.contains(e) && e !== this.campo ? e : null;
  }

  #tarefaEm(e) {
    const li = e.target.closest?.('ul.tarefas > li');
    return li && e.clientX < li.getBoundingClientRect().left + parseFloat(getComputedStyle(li).paddingLeft) ? li : null;
  }

  #alternar(li) { li.dataset.feita = String(li.dataset.feita !== 'true'); this.#alterado(); }

  #aoDigitar(e) {
    // O navegador copia o atributo ao dividir o item; a tarefa nova começa desmarcada.
    if (e.inputType === 'insertParagraph') this.#noCursor('ul.tarefas > li')?.removeAttribute('data-feita');
    this.#alterado();
  }

  #colar(e) {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html');
    const limpo = html ? paraHtml(sanitizar(html, true)) : textoParaHtml(e.clipboardData.getData('text/plain'));
    if (limpo) cmd('insertHTML', limpo);
  }

  #alterado() { this.#vazio(); this.#marcarBotoes(); this.aoAlterar(); }

  #vazio() {
    this.campo.classList.toggle('vazio', !this.campo.textContent && !this.campo.querySelector('li, h3'));
  }

  #marcarBotoes() {
    if (!this.campo?.contains(getSelection().anchorNode)) return;
    const lista = this.#noCursor('ul, ol');
    const ativo = {
      bold: document.queryCommandState('bold'), italic: document.queryCommandState('italic'), h3: !!this.#noCursor('h3'),
      insertUnorderedList: !!lista?.matches('ul:not(.tarefas)'), insertOrderedList: !!lista?.matches('ol'),
      tarefas: !!lista?.matches('ul.tarefas'),
    };
    for (const b of this.barra.querySelectorAll('button')) {
      if (b.dataset.cmd in ativo) b.setAttribute('aria-pressed', ativo[b.dataset.cmd]);
    }
  }
}
