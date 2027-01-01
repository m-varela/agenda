// Salvamento automático: espera uma pausa na digitação e faz uma gravação por vez.

export class Salvador {
  #versao = 0; #salva = 0; #relogio = 0; #emCurso = null;

  /** gravar: função assíncrona que grava o estado atual. aoMudar: 'salvando' | 'salvo' | 'erro'. */
  constructor(gravar, aoMudar, espera = 1000, novaTentativa = 5000) {
    Object.assign(this, { gravar, aoMudar, espera, novaTentativa });
  }

  get pendente() { return this.#versao !== this.#salva; }

  alterar() {
    this.#versao++;
    this.aoMudar('salvando');
    this.#agendar(this.espera);
  }

  #agendar(ms) {
    clearTimeout(this.#relogio);
    this.#relogio = setTimeout(() => this.descarregar().catch(() => {}), ms);
  }

  /** Grava já tudo o que falta. Rejeita se a gravação falhar. */
  descarregar() {
    clearTimeout(this.#relogio);
    this.#emCurso ??= this.#gravarTudo().finally(() => { this.#emCurso = null; });
    return this.#emCurso;
  }

  async #gravarTudo() {
    while (this.pendente) {
      const v = this.#versao;
      this.aoMudar('salvando');
      try {
        await this.gravar();
      } catch (e) {
        this.aoMudar('erro');
        this.#agendar(this.novaTentativa);
        throw e;
      }
      this.#salva = v;
    }
    clearTimeout(this.#relogio);
    this.aoMudar('salvo');
  }
}
