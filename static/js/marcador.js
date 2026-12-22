// Marcador que desliza até a opção ativa de um .segmentos.
// Com data-trilho, segue a rolagem do elemento indicado, dedo incluído.
(() => {
  function montar(grupo) {
    const marca = document.createElement('span');
    marca.className = 'marcador';
    marca.setAttribute('aria-hidden', 'true');
    grupo.prepend(marca);

    const itens = [...grupo.querySelectorAll(':scope > label, :scope > a')];
    const ativo = () =>
      itens.find((i) => i.matches('[aria-current]') || i.querySelector(':checked')) ?? itens[0];

    function por(x, largura) {
      marca.style.translate = `${x}px`;
      marca.style.width = `${largura}px`;
    }
    const irPara = (item) => por(item.offsetLeft, item.offsetWidth);

    const trilho = grupo.dataset.trilho && document.querySelector(grupo.dataset.trilho);
    if (trilho) seguir(trilho, itens, por);
    else {
      irPara(ativo());
      grupo.addEventListener('change', () => {
        marca.classList.add('anima');
        irPara(ativo());
      });
      new ResizeObserver(() => {
        marca.classList.remove('anima');
        irPara(ativo());
      }).observe(grupo);
      // Voltar no navegador pode restaurar outra opção marcada.
      addEventListener('pageshow', () => irPara(ativo()));
    }
  }

  function seguir(trilho, itens, por) {
    const calmo = matchMedia('(prefers-reduced-motion: reduce)');

    function atualizar() {
      const posicao = trilho.scrollLeft / trilho.clientWidth;
      const i = Math.min(Math.max(Math.floor(posicao), 0), itens.length - 1);
      const a = itens[i];
      const b = itens[i + 1] ?? a;
      const t = Math.min(Math.max(posicao - i, 0), 1);
      por(
        a.offsetLeft + (b.offsetLeft - a.offsetLeft) * t,
        a.offsetWidth + (b.offsetWidth - a.offsetWidth) * t,
      );
      itens.forEach((item, n) => {
        const visivel = n === Math.round(posicao);
        item.toggleAttribute('aria-current', visivel);
        if (visivel) item.setAttribute('aria-current', 'true');
        // O mês fora da tela não recebe foco pelo teclado.
        trilho.children[n].inert = !visivel;
      });
    }

    itens.forEach((item, n) => item.addEventListener('click', (e) => {
      e.preventDefault();
      trilho.scrollTo({ left: n * trilho.clientWidth, behavior: calmo.matches ? 'auto' : 'smooth' });
    }));
    trilho.addEventListener('scroll', atualizar, { passive: true });
    new ResizeObserver(atualizar).observe(trilho);
    atualizar();
  }

  document.querySelectorAll('[data-marcador]').forEach(montar);
})();
