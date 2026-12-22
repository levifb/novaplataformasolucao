(() => {
  // Avisos somem sozinhos; os de erro ficam até a próxima ação.
  const avisos = document.getElementById('avisos');
  function agendarSaida() {
    avisos.querySelectorAll('.aviso:not(.aviso-erro, [data-sai])').forEach((aviso) => {
      aviso.dataset.sai = '';
      setTimeout(() => aviso.classList.add('saindo'), 4500);
      setTimeout(() => aviso.remove(), 5000);
    });
  }
  new MutationObserver(agendarSaida).observe(avisos, { childList: true });
  agendarSaida();

  function avisarErro(texto) {
    const p = document.createElement('p');
    p.className = 'aviso aviso-erro';
    p.textContent = texto;
    avisos.replaceChildren(p);
  }
  document.addEventListener('htmx:sendError', () =>
    avisarErro('Sem conexão. Confira a internet e tente de novo.'));
  document.addEventListener('htmx:responseError', () =>
    avisarErro('A plataforma não conseguiu concluir. Recarregue a página e tente de novo.'));

  // Sessão vencida: o servidor manda para o login, que não cabe num pedaço da página.
  document.addEventListener('htmx:beforeSwap', (e) => {
    if (new URL(e.detail.xhr.responseURL).pathname === '/entrar/') {
      e.detail.shouldSwap = false;
      location.reload();
    }
  });

  document.addEventListener('htmx:configRequest', (e) => {
    if (!e.detail.elt.matches('[data-filtros]')) return;
    for (const nome of ['nivel', 'q']) {
      if (!e.detail.parameters[nome]) delete e.detail.parameters[nome];
    }
  });

  // O título clicado na lista vira o título da página seguinte.
  document.addEventListener('click', (e) => {
    const titulo = e.target.closest('a')?.querySelector('.linha-titulo');
    if (!titulo) return;
    document.querySelectorAll('.linha-titulo').forEach((t) => { t.style.viewTransitionName = ''; });
    titulo.style.viewTransitionName = 'titulo';
  });

  // Tela de entrada: os dois laços do infinito.
  const infinito = document.querySelector('.infinito');
  infinito?.addEventListener('click', (e) => {
    const link = e.target.closest('a[data-ir]');
    if (!link || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const lado = link.dataset.ir;
    if (lado === infinito.dataset.lado) return;
    const giro = parseFloat(getComputedStyle(infinito).getPropertyValue('--giro'));
    infinito.style.setProperty('--giro', giro - 50);
    infinito.dataset.lado = lado;
    infinito.querySelectorAll('a').forEach((a) => {
      if (a === link) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.folha-dupla section').forEach((s) => { s.inert = s.dataset.de !== lado; });
    history.replaceState(null, '', link.href);
  });

  // Faixa de dias: arrastar com o mouse (no toque o navegador já rola).
  document.querySelectorAll('[data-arrastar]').forEach((faixa) => {
    let de = null;
    let moveu = false;
    faixa.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      de = { x: e.clientX, rolagem: faixa.scrollLeft };
      moveu = false;
    });
    addEventListener('pointermove', (e) => {
      if (!de) return;
      if (Math.abs(e.clientX - de.x) > 5) {
        moveu = true;
        faixa.classList.add('arrastando');
      }
      if (moveu) faixa.scrollLeft = de.rolagem - (e.clientX - de.x);
    });
    addEventListener('pointerup', () => {
      de = null;
      faixa.classList.remove('arrastando');
    });
    faixa.addEventListener('dragstart', (e) => e.preventDefault());
    faixa.addEventListener('click', (e) => { if (moveu) e.preventDefault(); }, true);
  });
})();
