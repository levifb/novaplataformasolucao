from datetime import date, timedelta

from django.test import SimpleTestCase
from django.urls import reverse

from nucleo.testes import CasoBase, arquivo_pdf

from .models import Aula, ComentarioAula, Material


class ListaTests(CasoBase):
    def setUp(self):
        self.client.force_login(self.aluno)

    def aula(self, titulo, nivel=None, **campos):
        return Aula.objects.create(
            titulo=titulo, nivel=nivel or self.n1, data=date(2026, 6, 10), **campos)

    def titulos(self, **filtros):
        return [a.titulo for a in self.client.get(reverse('home'), filtros).context['pagina']]

    def test_saudacao(self):
        self.assertContains(self.client.get('/'), 'Olá, Ana')
        self.client.force_login(self.professor)
        self.assertContains(self.client.get('/'), 'Olá, Professor(a) Levi')

    def test_aluno_ve_so_o_seu_nivel_e_professor_ve_todos(self):
        self.aula('Minha')
        self.aula('Alheia', self.n2)
        self.assertEqual(self.titulos(), ['Minha'])
        self.client.force_login(self.professor)
        self.assertCountEqual(self.titulos(), ['Minha', 'Alheia'])

    def test_filtro_por_nivel(self):
        self.aula('A')
        self.aula('B', self.n2)
        self.assertNotContains(self.client.get('/'), 'name="nivel"')
        self.client.force_login(self.professor)
        self.assertContains(self.client.get('/'), 'name="nivel"')
        self.assertEqual(self.titulos(nivel=2), ['B'])
        for invalido in ('', 'x', '²', '9' * 30):
            self.assertEqual(len(self.titulos(nivel=invalido)), 2)

    def test_filtro_nao_libera_nivel_alheio(self):
        self.aula('Alheia', self.n2)
        self.assertEqual(self.titulos(nivel=2), [])

    def test_busca_ignora_acento_e_maiuscula(self):
        self.aula('Álgebra e indução')
        self.aula('Grafos')
        for termo in ('álgebra', 'ALGEBRA', 'inducao', ' Indução '):
            with self.subTest(termo):
                self.assertEqual(self.titulos(q=termo), ['Álgebra e indução'])
        self.assertContains(self.client.get('/', {'q': 'nada'}), 'Nenhuma aula com')

    def test_ordem_e_paginacao_mantem_os_filtros(self):
        for i in range(12):
            Aula.objects.create(
                titulo=f'Aula {i}', nivel=self.n1, data=date(2026, 6, 1) + timedelta(days=i))
        resp = self.client.get('/', {'q': 'aula', 'nivel': 1})
        self.assertEqual(resp.context['pagina'][0].titulo, 'Aula 11')
        self.assertEqual(len(resp.context['pagina']), 10)
        self.assertContains(resp, '?nivel=1&amp;q=aula&amp;pagina=2')
        self.assertEqual(self.titulos(q='aula', pagina=2), ['Aula 1', 'Aula 0'])

    def test_mostra_o_que_ja_foi_publicado(self):
        self.aula('A', material=arquivo_pdf(), link_gravacao='https://drive.google.com/file/d/x/view')
        resp = self.client.get('/')
        self.assertContains(resp, 'material resolvido')
        self.assertContains(resp, 'gravação')


class AulaTests(CasoBase):
    def setUp(self):
        self.aula = Aula.objects.create(titulo='Grafos', nivel=self.n1, data=date(2026, 6, 10))
        self.client.force_login(self.aluno)

    def test_outro_nivel_da_404(self):
        alheia = Aula.objects.create(
            titulo='X', nivel=self.n2, data=date(2026, 6, 10), material=arquivo_pdf())
        self.assertEqual(self.client.get(alheia.get_absolute_url()).status_code, 404)
        self.assertEqual(
            self.client.get(reverse('arquivo_aula', args=[alheia.pk])).status_code, 404)

    def test_sem_nada_publicado(self):
        resp = self.client.get(self.aula.get_absolute_url())
        self.assertContains(resp, 'material resolvido ainda não foi publicado')
        self.assertContains(resp, 'gravação desta aula ainda não foi publicada')
        self.assertEqual(
            self.client.get(reverse('arquivo_aula', args=[self.aula.pk])).status_code, 404)

    def test_gravacao_e_material(self):
        self.aula.link_gravacao = 'https://drive.google.com/file/d/ABC-1_2/view?usp=sharing'
        self.aula.material = arquivo_pdf()
        self.aula.save()
        resp = self.client.get(self.aula.get_absolute_url())
        self.assertContains(resp, 'src="https://drive.google.com/file/d/ABC-1_2/preview"')
        self.assertIn('https://drive.google.com', resp['Content-Security-Policy'])
        pdf = self.client.get(reverse('arquivo_aula', args=[self.aula.pk]))
        self.assertEqual(pdf['Content-Type'], 'application/pdf')
        self.assertEqual(b''.join(pdf.streaming_content), b'%PDF-1.4 teste')


class DriveIdTests(SimpleTestCase):
    def test_extrai_o_id(self):
        casos = {
            'https://drive.google.com/file/d/ABC-1_2/view?usp=sharing': 'ABC-1_2',
            'https://drive.google.com/file/d/ABC': 'ABC',
            'https://drive.google.com/drive/folders/ABC': None,
            'https://outro.example/file/d/ABC/view': None,
            '': None,
        }
        for link, esperado in casos.items():
            with self.subTest(link):
                self.assertEqual(Aula(link_gravacao=link).drive_id, esperado)


class MateriaisTests(CasoBase):
    def setUp(self):
        self.meu = Material.objects.create(
            titulo='Lista', descricao='Paridade', nivel=self.n1, arquivo=arquivo_pdf())
        self.alheio = Material.objects.create(
            titulo='Outra', nivel=self.n2, arquivo=arquivo_pdf())
        self.client.force_login(self.aluno)

    def test_lista_so_do_nivel(self):
        resp = self.client.get(reverse('materiais'))
        self.assertContains(resp, 'Lista')
        self.assertNotContains(resp, 'Outra')

    def test_busca_na_descricao(self):
        resp = self.client.get(reverse('materiais'), {'q': 'paridade'})
        self.assertEqual(list(resp.context['pagina']), [self.meu])

    def test_pdf_so_para_quem_tem_o_nivel(self):
        self.assertEqual(
            self.client.get(reverse('arquivo_material', args=[self.meu.pk])).status_code, 200)
        self.assertEqual(
            self.client.get(reverse('arquivo_material', args=[self.alheio.pk])).status_code, 404)

    def test_arquivo_sumido_da_404(self):
        self.meu.arquivo.storage.delete(self.meu.arquivo.name)
        self.assertEqual(
            self.client.get(reverse('arquivo_material', args=[self.meu.pk])).status_code, 404)


class ComentarioTests(CasoBase):
    def setUp(self):
        self.aula = Aula.objects.create(titulo='Grafos', nivel=self.n1, data=date(2026, 6, 10))
        self.meu = ComentarioAula.objects.create(aula=self.aula, autor=self.aluno, texto='Dúvida')
        self.client.force_login(self.aluno)

    def test_comentar(self):
        resp = self.client.post(self.aula.get_absolute_url(), {'texto': ' <b>Oi</b> '}, follow=True)
        self.assertContains(resp, '&lt;b&gt;Oi&lt;/b&gt;')
        self.assertContains(resp, '2 comentários')

    def test_vazio_nao_entra(self):
        resp = self.client.post(self.aula.get_absolute_url(), {'texto': '  '}, follow=True)
        self.assertContains(resp, 'Escreva o comentário antes de enviar')
        self.assertEqual(self.aula.comentarios.count(), 1)

    def test_professor_e_identificado(self):
        ComentarioAula.objects.create(aula=self.aula, autor=self.professor, texto='Boa')
        self.assertContains(self.client.get(self.aula.get_absolute_url()), 'class="professor"', 1)

    def test_edita_so_o_proprio(self):
        self.assertRedirects(
            self.client.post(self.meu.url_editar(), {'texto': 'Nova'}),
            self.aula.get_absolute_url())
        for conta in (self.outro, self.professor):
            self.client.force_login(conta)
            self.assertEqual(
                self.client.post(self.meu.url_editar(), {'texto': 'X'}).status_code, 403)
        self.meu.refresh_from_db()
        self.assertEqual(self.meu.texto, 'Nova')

    def test_exclui_o_proprio_e_professor_exclui_qualquer_um(self):
        self.client.force_login(self.outro)
        self.assertEqual(self.client.post(self.meu.url_excluir()).status_code, 403)
        self.client.force_login(self.professor)
        self.client.post(self.meu.url_excluir())
        self.assertFalse(self.aula.comentarios.exists())
        proprio = ComentarioAula.objects.create(aula=self.aula, autor=self.aluno, texto='x')
        self.client.force_login(self.aluno)
        self.client.post(proprio.url_excluir())
        self.assertFalse(self.aula.comentarios.exists())

    def test_excluir_exige_post(self):
        self.assertEqual(self.client.get(self.meu.url_excluir()).status_code, 405)
