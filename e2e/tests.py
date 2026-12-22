"""Testes no navegador. Rode com: python manage.py test e2e

Precisa do Chromium do Playwright: python -m playwright install chromium
"""

import os
from io import StringIO

from django.contrib.staticfiles.testing import StaticLiveServerTestCase
from django.core.cache import cache
from django.core.management import call_command
from django.test import override_settings, tag
from playwright.sync_api import expect, sync_playwright

from agenda.models import AulaCancelada, AulaExtra
from nucleo.management.commands.criar_demo import SENHA
from nucleo.models import Nivel
from nucleo.testes import MEDIA

os.environ['DJANGO_ALLOW_ASYNC_UNSAFE'] = 'true'  # o Playwright mantém um loop aberto
expect.set_options(timeout=5000)


class Navegador:
    tela = {}

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.playwright = sync_playwright().start()
        cls.chromium = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.chromium.close()
        cls.playwright.stop()
        super().tearDownClass()

    def setUp(self):
        cache.clear()
        # Este tipo de teste esvazia o banco no fim, inclusive o que veio de migração.
        for n in (1, 2, 3):
            Nivel.objects.get_or_create(numero=n, defaults={'nome': f'Nível {n}'})
        with override_settings(DEBUG=True):
            call_command('criar_demo', stdout=StringIO())
        self.contexto = self.chromium.new_context(locale='pt-BR', **self.tela)
        self.contexto.set_default_timeout(8000)
        self.p = self.contexto.new_page()
        self.problemas = []
        self.p.on('pageerror', lambda e: self.problemas.append(str(e)))
        self.p.on('console', lambda m: self.problemas.append(m.text) if m.type == 'error' else None)

    def tearDown(self):
        self.contexto.close()
        self.assertEqual(self.problemas, [])

    def ir(self, caminho):
        self.p.goto(self.live_server_url + caminho)

    def entrar(self, conta='aluno'):
        self.ir('/entrar/')
        self.p.get_by_label('Email').fill(f'{conta}@demo.test')
        self.p.get_by_label('Senha').fill(SENHA)
        self.p.get_by_role('button', name='Entrar').click()
        self.p.wait_for_url(self.live_server_url + '/')

    def conferir_largura(self):
        sobra = self.p.evaluate(
            'document.documentElement.scrollWidth - document.documentElement.clientWidth')
        self.assertLessEqual(sobra, 0, f'rolagem lateral em {self.p.url}')

    def test_troca_de_perfil_na_entrada(self):
        self.ir('/entrar/')
        self.p.get_by_role('link', name='Quero assinar').click()
        expect(self.p.get_by_text('As assinaturas ainda não abriram.')).to_be_visible()
        expect(self.p.get_by_label('Email')).to_be_hidden()
        self.assertIn('perfil=assinante', self.p.url)
        self.p.get_by_role('link', name='Sou aluno').click()
        expect(self.p.get_by_label('Email')).to_be_visible()

        # A faixa anda sempre para o mesmo lado: ida e volta somam uma volta inteira.
        faixa = self.p.locator('.infinito-corre')
        expect(faixa).to_have_css('stroke-dashoffset', '-154.5px')
        self.p.get_by_role('link', name='Sou aluno').click()
        self.p.wait_for_timeout(200)
        expect(faixa).to_have_css('stroke-dashoffset', '-154.5px')

    def test_filtra_e_busca_sem_recarregar(self):
        self.entrar('professor')
        self.p.evaluate('window.mesmaPagina = true')
        self.p.get_by_role('radio', name='Nível 3').click()
        expect(self.p.locator('#lista')).not_to_contain_text('Congruências')
        self.assertTrue(self.p.url.endswith('/?nivel=3'), self.p.url)
        marcador = self.p.locator('.segmentos .marcador')
        self.p.wait_for_timeout(700)
        alvo = self.p.locator('.segmentos label').nth(3).bounding_box()
        self.assertAlmostEqual(marcador.bounding_box()['x'], alvo['x'], delta=1)

        self.p.get_by_role('searchbox').fill('inversao')
        expect(self.p.locator('.linha')).to_have_count(1)
        expect(self.p.locator('.linha')).to_contain_text('Inversão')
        self.assertTrue(self.p.evaluate('window.mesmaPagina'))
        self.p.get_by_role('searchbox').fill('zzz')
        expect(self.p.locator('#lista')).to_contain_text('Nenhuma aula com "zzz"')

    def test_comenta_edita_e_exclui(self):
        self.entrar()
        self.p.get_by_role('link', name='Desigualdade das médias').click()
        expect(self.p.get_by_role('heading', level=1)).to_have_text('Desigualdade das médias')
        self.p.locator('#texto').fill('Entendi, obrigada!')
        self.p.get_by_role('button', name='Comentar').click()
        meu = self.p.locator('.comentario').last
        expect(meu).to_contain_text('Entendi, obrigada!')
        expect(self.p.locator('#avisos')).to_contain_text('Comentário enviado.')
        expect(self.p.locator('#texto')).to_have_value('')

        meu.get_by_role('link', name='Editar').click()
        expect(self.p.locator('#editar-texto')).to_be_focused()
        self.p.locator('#editar-texto').fill('Agora entendi.')
        self.p.get_by_role('button', name='Salvar').click()
        expect(self.p.locator('.comentario').last).to_contain_text('Agora entendi.')

        excluir = self.p.locator('.comentario').last.get_by_role('button', name='Excluir')
        excluir.click()
        self.p.get_by_role('button', name='Voltar').click()
        expect(self.p.locator('.comentario')).to_have_count(3)
        excluir.click()
        self.p.locator('#confirmar-sim').click()
        expect(self.p.locator('.comentario')).to_have_count(2)

    def test_calendario_desliza_e_abre_o_dia(self):
        self.entrar()
        self.ir('/calendario/')
        meses = self.p.locator('.cal .segmentos a')
        meses.nth(1).click()
        expect(meses.nth(1)).to_have_attribute('aria-current', 'true')
        self.assertFalse(meses.nth(0).get_attribute('aria-current'))
        dia = self.p.locator('#meses > section').nth(1).locator('td > a').first
        dia.click()
        painel = self.p.locator('#painel')
        expect(painel).to_be_visible()
        expect(painel.get_by_role('link', name='Entrar no Meet').first).to_be_visible()
        expect(painel.get_by_role('link', name='Cancelar')).to_have_count(0)
        self.p.keyboard.press('Escape')
        expect(painel).to_be_hidden()

    def test_professor_marca_cancela_e_desfaz(self):
        self.entrar('professor')
        self.ir('/calendario/')
        self.p.get_by_role('link', name='Nova aula').click()
        painel = self.p.locator('#painel')
        painel.get_by_label('Data').fill('2030-01-10')
        painel.get_by_label('Início').fill('10:00')
        painel.get_by_label('Fim').fill('09:00')
        painel.get_by_role('button', name='Cadastrar aula').click()
        expect(painel).to_contain_text('depois do horário de início')
        painel.get_by_label('Fim').fill('11:00')
        painel.get_by_role('button', name='Cadastrar aula').click()
        expect(self.p.locator('#avisos')).to_contain_text('Aula cadastrada.')
        self.assertTrue(AulaExtra.objects.filter(data='2030-01-10').exists())

        antes = AulaCancelada.objects.count()
        self.p.locator('.agenda').get_by_role('link', name='Cancelar').first.click()
        painel.get_by_label('Motivo').fill('feriado')
        painel.get_by_role('button', name='Cancelar esta aula').click()
        expect(self.p.locator('#avisos')).to_contain_text('Aula cancelada.')
        self.assertEqual(AulaCancelada.objects.count(), antes + 1)
        self.p.locator('.cancelamentos').get_by_role('button', name='Desfazer').first.click()
        expect(self.p.locator('#avisos')).to_contain_text('voltou ao calendário')
        self.assertEqual(AulaCancelada.objects.count(), antes)

    def test_professor_publica_post_com_anexo(self):
        self.entrar('professor')
        self.ir('/comunidade/novo/')
        self.p.get_by_label('Título').fill('Lista de férias')
        self.p.get_by_label('Texto').fill('Bom descanso.')
        self.p.get_by_label('Anexo').set_input_files(
            {'name': 'l.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4'})
        self.p.get_by_role('button', name='Publicar').click()
        expect(self.p.get_by_role('heading', level=1)).to_have_text('Lista de férias')
        link = self.p.get_by_role('link', name='Abrir anexo').get_attribute('href')
        resposta = self.contexto.request.get(self.live_server_url + link)
        self.assertEqual(resposta.headers['content-type'], 'application/pdf')

    def test_sessao_vencida_leva_ao_login(self):
        self.entrar('professor')
        self.contexto.clear_cookies()
        self.p.get_by_role('searchbox').fill('grafos')
        self.p.wait_for_url('**/entrar/**')

    def test_clique_logo_depois_de_trocar_de_pagina(self):
        self.entrar('professor')
        self.p.get_by_role('link', name='Materiais', exact=True).click()
        self.p.wait_for_url('**/materiais/')
        caixa = self.p.locator('.segmentos label').nth(2).bounding_box()
        self.p.mouse.click(caixa['x'] + 20, caixa['y'] + 20)
        expect(self.p.get_by_role('radio', name='Nível 2')).to_be_checked(timeout=300)

    def test_nada_estoura_a_largura(self):
        self.entrar('professor')
        for caminho in ('/', '/calendario/', '/materiais/', '/comunidade/', '/comunidade/novo/'):
            self.ir(caminho)
            self.conferir_largura()
            self.p.set_viewport_size({'width': 320, 'height': 568})
            self.conferir_largura()
            self.p.set_viewport_size(self.tela['viewport'])


@tag('pc')
@override_settings(MEDIA_ROOT=MEDIA)
class ComputadorTests(Navegador, StaticLiveServerTestCase):
    tela = {'viewport': {'width': 1280, 'height': 800}}

    def test_sem_javascript(self):
        self.contexto.close()
        self.contexto = self.chromium.new_context(java_script_enabled=False)
        self.p = self.contexto.new_page()
        self.entrar('professor')
        self.p.get_by_role('radio', name='Nível 2').check()
        self.p.get_by_role('searchbox').fill('potencia')
        self.p.get_by_role('button', name='Buscar').click()
        expect(self.p.locator('.linha')).to_have_count(1)
        self.p.locator('.linha').click()
        self.p.locator('#texto').fill('Sem JS')
        self.p.get_by_role('button', name='Comentar').click()
        expect(self.p.locator('.comentario')).to_contain_text('Sem JS')


@tag('celular')
@override_settings(MEDIA_ROOT=MEDIA)
class CelularTests(Navegador, StaticLiveServerTestCase):
    tela = {'viewport': {'width': 360, 'height': 740}, 'is_mobile': True, 'has_touch': True,
            'device_scale_factor': 2}

    def test_puxar_o_painel_para_baixo_fecha(self):
        self.entrar()
        self.ir('/calendario/')
        self.p.locator('.agenda-dia').first.wait_for()
        self.p.locator('.cal .segmentos a').nth(1).click()
        self.p.locator('#meses > section').nth(1).locator('td > a').first.click()
        self.p.wait_for_timeout(500)
        caixa = self.p.locator('.painel-puxador').bounding_box()
        x, y = caixa['x'] + caixa['width'] / 2, caixa['y'] + 12
        self.p.mouse.move(x, y)
        self.p.mouse.down()
        self.p.mouse.move(x, y + 200, steps=8)
        self.p.mouse.up()
        expect(self.p.locator('#painel')).to_be_hidden()
