// Painel deslizante e diálogo de confirmação.
(() => {
  const painel = document.getElementById('painel');
  const dentro = document.getElementById('painel-dentro');
  const confirmar = document.getElementById('confirmar');

  const cliqueComum = (e) => e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
  const abrir = () => { if (!painel.open) painel.showModal(); };

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-fechar]') || e.target === painel) return painel.close();
    if (!cliqueComum(e)) return;

    const formulario = e.target.closest('a[data-painel]');
    if (formulario) {
      e.preventDefault();
      await htmx.ajax('GET', formulario.href, {
        target: dentro, select: '[data-conteudo-painel]', swap: 'innerHTML',
      });
      if (dentro.querySelector('form')) abrir();
      return;
    }

    const dia = e.target.closest('a[data-dia]');
    if (dia) {
      e.preventDefault();
      const copia = document.querySelector(dia.hash).cloneNode(true);
      copia.removeAttribute('id');
      copia.className = '';
      dentro.replaceChildren(copia);
      abrir();
    }
  });

  // Puxar para baixo fecha, no celular.
  const puxador = painel.querySelector('.painel-puxador');
  let inicio = null;
  puxador.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || !matchMedia('(max-width: 720px)').matches) return;
    inicio = { y: e.clientY, t: e.timeStamp };
    puxador.setPointerCapture(e.pointerId);
    painel.style.transition = 'none';
  });
  puxador.addEventListener('pointermove', (e) => {
    if (inicio) painel.style.translate = `0 ${Math.max(0, e.clientY - inicio.y)}px`;
  });
  const soltar = (e) => {
    if (!inicio) return;
    const distancia = e.clientY - inicio.y;
    const velocidade = distancia / Math.max(1, e.timeStamp - inicio.t);
    inicio = null;
    painel.style.transition = '';
    painel.offsetHeight; // aplica a transição antes de soltar a posição
    painel.style.translate = '';
    if (e.type === 'pointerup' && (distancia > 120 || velocidade > 0.6)) painel.close();
  };
  puxador.addEventListener('pointerup', soltar);
  puxador.addEventListener('pointercancel', soltar);

  document.addEventListener('htmx:confirm', (e) => {
    if (!e.detail.question) return;
    e.preventDefault();
    document.getElementById('confirmar-texto').textContent = e.detail.question;
    document.getElementById('confirmar-sim').textContent = e.detail.elt.dataset.confirmar || 'Confirmar';
    confirmar.returnValue = '';
    confirmar.showModal();
    confirmar.addEventListener('close', () => {
      if (confirmar.returnValue === 'sim') e.detail.issueRequest(true);
    }, { once: true });
  });
})();
