"""Captura as telas em tamanho de computador e de celular, para revisar o visual.

Uso: python e2e/fotos.py http://127.0.0.1:8000  (com os dados de criar_demo)
"""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

PASTA = Path(__file__).parent / 'capturas'
TELAS = {'pc': (1280, 800), 'cel': (390, 844)}


def main(base):
    PASTA.mkdir(exist_ok=True)
    with sync_playwright() as p:
        navegador = p.chromium.launch()
        for nome, (largura, altura) in TELAS.items():
            pagina = navegador.new_page(
                viewport={'width': largura, 'height': altura}, has_touch=nome == 'cel')
            pagina.on('console', lambda m: print('console:', m.type, m.text))
            pagina.on('pageerror', lambda e: print('erro:', e))

            def foto(arquivo, inteira=True, nome=nome, pagina=pagina):
                pagina.wait_for_timeout(1100)
                pagina.screenshot(path=PASTA / f'{nome}-{arquivo}.png', full_page=inteira)

            pagina.goto(f'{base}/entrar/')
            foto('entrar')
            pagina.click('[data-ir=assinante]')
            pagina.wait_for_timeout(300)
            pagina.screenshot(path=PASTA / f'{nome}-entrar-meio.png')
            foto('entrar-assinante')
            pagina.click('[data-ir=aluno]')
            pagina.fill('#id_username', 'professor@demo.test')
            pagina.fill('#id_password', 'solucao-demo')
            pagina.click('.folha button')
            pagina.wait_for_url(f'{base}/')
            foto('home')
            for caminho in ('calendario', 'materiais', 'comunidade', 'comunidade/novo'):
                pagina.goto(f'{base}/{caminho}/')
                foto(caminho.replace('/', '-'))
            pagina.goto(f'{base}/comunidade/')
            pagina.click('.posts a >> nth=0')
            foto('post')
            pagina.goto(f'{base}/?q=medias')
            pagina.click('.linha')
            foto('aula')
            pagina.goto(f'{base}/calendario/')
            pagina.click('.cal td > a >> nth=0')
            foto('painel-dia', False)
            pagina.click('.painel-fechar')
            pagina.click('text=Nova aula')
            foto('painel-nova', False)
            pagina.close()
        navegador.close()


if __name__ == '__main__':
    main(sys.argv[1].rstrip('/'))
