from django.urls import reverse

from nucleo.testes import CasoBase, arquivo_pdf

from .models import Comentario, Post


class ComunidadeBase(CasoBase):
    def setUp(self):
        self.client.force_login(self.aluno)

    def post(self, titulo='Aviso', nivel=None, **campos):
        return Post.objects.create(
            titulo=titulo, texto=campos.pop('texto', 'texto'), autor=self.professor,
            nivel=nivel, **campos)


class ListaTests(ComunidadeBase):
    def titulos(self, **filtros):
        resp = self.client.get(reverse('comunidade'), filtros)
        return {p.titulo for p in resp.context['pagina']}

    def test_posts_do_nivel_e_gerais(self):
        self.post('Geral')
        self.post('Meu', self.n1)
        self.post('Alheio', self.n2)
        self.assertEqual(self.titulos(), {'Geral', 'Meu'})

    def test_filtro_mantem_os_gerais(self):
        self.post('Geral')
        self.post('N1', self.n1)
        self.post('N2', self.n2)
        self.client.force_login(self.professor)
        self.assertEqual(self.titulos(nivel=2), {'Geral', 'N2'})

    def test_busca_no_texto(self):
        self.post('A', texto='indução forte')
        self.post('B')
        self.assertEqual(self.titulos(q='inducao'), {'A'})

    def test_mais_novos_primeiro(self):
        for titulo in 'ABC':
            self.post(titulo)
        resp = self.client.get(reverse('comunidade'))
        self.assertEqual([p.titulo for p in resp.context['pagina']], ['C', 'B', 'A'])

    def test_conta_comentarios(self):
        post = self.post()
        for _ in range(2):
            Comentario.objects.create(post=post, autor=self.aluno, texto='x')
        self.assertContains(self.client.get(reverse('comunidade')), '2 comentários')

    def test_outro_nivel_da_404(self):
        self.assertEqual(
            self.client.get(self.post(nivel=self.n2).get_absolute_url()).status_code, 404)


class PublicarTests(ComunidadeBase):
    def publicar(self, **mudancas):
        return self.client.post(reverse('novo_post'), {
            'nivel': '', 'titulo': 'Novo', 'texto': 'corpo', 'comentarios_habilitados': 'on',
            **mudancas})

    def test_aluno_nao_publica(self):
        self.assertRedirects(self.publicar(), reverse('comunidade'))
        self.assertFalse(Post.objects.exists())

    def test_professor_publica_para_todos(self):
        self.client.force_login(self.professor)
        resp = self.publicar()
        post = Post.objects.get()
        self.assertRedirects(resp, post.get_absolute_url())
        self.assertIsNone(post.nivel)
        self.assertEqual(post.autor_id, self.professor.pk)

    def test_imagem_e_pdf_abrem_so_para_o_nivel(self):
        self.client.force_login(self.professor)
        self.publicar(
            nivel=self.n2.pk, imagem=arquivo_pdf('i.png', b'\x89PNG...'), arquivo=arquivo_pdf())
        pk = Post.objects.get().pk
        urls = [reverse('imagem_post', args=[pk]), reverse('anexo_post', args=[pk])]
        pagina = self.client.get(Post.objects.get().get_absolute_url())
        for url in urls:
            self.assertContains(pagina, url)
            self.assertEqual(self.client.get(url).status_code, 200)
        self.client.force_login(self.aluno)
        for url in urls:
            self.assertEqual(self.client.get(url).status_code, 404)

    def test_recusa_arquivo_disfarcado(self):
        self.client.force_login(self.professor)
        resp = self.publicar(
            imagem=arquivo_pdf('x.png', b'<script>'), arquivo=arquivo_pdf('x.html'))
        self.assertContains(resp, 'Envie uma imagem')
        self.assertContains(resp, 'Envie um arquivo PDF.')
        self.assertFalse(Post.objects.exists())


class ComentarioTests(ComunidadeBase):
    def test_comentar_editar_excluir(self):
        post = self.post()
        self.client.post(post.get_absolute_url(), {'texto': 'Oi'})
        comentario = post.comentarios.get()
        self.client.post(comentario.url_editar(), {'texto': 'Olá'})
        comentario.refresh_from_db()
        self.assertEqual(comentario.texto, 'Olá')
        self.client.force_login(self.outro)
        self.assertEqual(
            self.client.post(comentario.url_editar(), {'texto': 'x'}).status_code, 403)
        self.assertEqual(self.client.post(comentario.url_excluir()).status_code, 403)
        self.client.force_login(self.professor)
        self.assertRedirects(
            self.client.post(comentario.url_excluir()), post.get_absolute_url())
        self.assertFalse(post.comentarios.exists())

    def test_post_fechado_nao_aceita_mas_mostra_os_antigos(self):
        post = self.post(comentarios_habilitados=False)
        Comentario.objects.create(post=post, autor=self.outro, texto='Antigo')
        resp = self.client.post(post.get_absolute_url(), {'texto': 'Oi'}, follow=True)
        self.assertContains(resp, 'Os comentários estão desativados neste post.')
        self.assertContains(resp, 'Antigo')
        self.assertNotContains(resp, '<textarea')
        self.assertEqual(post.comentarios.count(), 1)

    def test_nao_mexe_em_comentario_de_post_de_outro_nivel(self):
        comentario = Comentario.objects.create(
            post=self.post(nivel=self.n2), autor=self.aluno, texto='x')
        self.assertEqual(self.client.post(comentario.url_excluir()).status_code, 404)
