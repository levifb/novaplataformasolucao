from datetime import UTC, date, datetime, time
from unittest.mock import patch

from django.urls import reverse
from django.utils import timezone

from nucleo.testes import CasoBase

from .grade import dois_meses, ocorrencias, proximas_aulas
from .models import AulaCancelada, AulaExtra, HorarioAula, Recesso

MEET = 'https://meet.google.com/teste-n{}'.format


class AgendaBase(CasoBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()

        def horario(nivel, dia, inicio, fim, rotulo=''):
            return HorarioAula.objects.create(
                nivel=nivel, dia_semana=dia, hora_inicio=inicio, hora_fim=fim,
                rotulo=rotulo, link_meet=MEET(nivel.numero))

        cls.sabado = horario(cls.n1, 5, time(8), time(9, 40))
        cls.segunda = horario(cls.n1, 0, time(19, 20), time(21), 'Nível 1 avançado')
        cls.quarta = horario(cls.n2, 2, time(19, 20), time(21))
        cls.recesso = Recesso.objects.create(
            descricao='Férias de julho', inicio=date(2026, 7, 1), fim=date(2026, 7, 31))

    def as_horas(self, *quando):
        """Congela o relógio num horário UTC."""
        return patch.object(timezone, 'now', return_value=datetime(*quando, tzinfo=UTC))


class GradeTests(AgendaBase):
    def dias(self, de, ate, niveis=None):
        return [o.data.day for o in ocorrencias(niveis or [self.n1], de, ate)]

    def test_repete_a_grade_semanal(self):
        self.assertEqual(
            self.dias(date(2026, 6, 12), date(2026, 6, 30)), [13, 15, 20, 22, 27, 29])

    def test_recesso_suspende_a_grade_mas_nao_as_avulsas(self):
        AulaExtra.objects.create(
            nivel=self.n1, data=date(2026, 7, 6), hora_inicio=time(9), hora_fim=time(10))
        self.assertEqual(self.dias(date(2026, 7, 1), date(2026, 7, 31)), [6])

    def test_ordem_no_mesmo_dia(self):
        AulaExtra.objects.create(
            nivel=self.n1, data=date(2026, 6, 15), hora_inicio=time(7), hora_fim=time(8))
        lista = ocorrencias([self.n1], date(2026, 6, 15), date(2026, 6, 15))
        self.assertEqual([o.inicio for o in lista], [time(7), time(19, 20)])

    def test_dois_meses_de_hoje_em_diante(self):
        meses = dois_meses([self.n1], date(2026, 6, 12))['meses']
        self.assertEqual([(m['nome'], m['ano']) for m in meses], [('Junho', 2026), ('Julho', 2026)])
        junho = [d for semana in meses[0]['semanas'] for d in semana]
        self.assertEqual(junho[0]['data'].weekday(), 6)
        self.assertEqual([d['data'].day for d in junho if d['aulas']], [13, 15, 20, 22, 27, 29])
        self.assertEqual(meses[1]['recessos'], [self.recesso])

    def test_vira_o_ano(self):
        meses = dois_meses([self.n1], date(2026, 12, 31))['meses']
        self.assertEqual([(m['nome'], m['ano']) for m in meses],
                         [('Dezembro', 2026), ('Janeiro', 2027)])

    def test_proxima_aula(self):
        def proxima(*quando):
            return proximas_aulas([self.n1], datetime(*quando))

        antes = proxima(2026, 6, 13, 7)
        self.assertEqual(antes['proxima'].data, date(2026, 6, 13))
        self.assertFalse(antes['ao_vivo'])
        self.assertTrue(proxima(2026, 6, 13, 9)['ao_vivo'])
        self.assertEqual(proxima(2026, 6, 13, 9, 40)['proxima'].data, date(2026, 6, 15))
        AulaCancelada.objects.create(horario=self.segunda, data=date(2026, 6, 15))
        self.assertEqual(proxima(2026, 6, 13, 10)['proxima'].data, date(2026, 6, 20))

    def test_sem_aulas(self):
        self.assertIsNone(proximas_aulas([self.n3], datetime(2026, 6, 13))['proxima'])


class CalendarioTests(AgendaBase):
    def setUp(self):
        self.client.force_login(self.aluno)

    def test_links_de_todos_os_niveis(self):
        resp = self.client.get(reverse('calendario'))
        self.assertContains(resp, MEET(1))
        self.assertContains(resp, MEET(2))
        self.assertContains(resp, 'Nível 1 avançado')

    def test_dias_so_do_nivel_do_aluno(self):
        with self.as_horas(2026, 6, 12, 15):
            dias = self.client.get(reverse('calendario')).context['dias']
        self.assertEqual({o.nivel for d in dias for o in d['aulas']}, {self.n1})

    def test_hoje_e_o_dia_de_brasilia(self):
        # 22h de segunda em Brasília já é terça em UTC.
        with self.as_horas(2026, 6, 16, 1):
            resp = self.client.get(reverse('calendario'))
        self.assertEqual(resp.context['hoje'], date(2026, 6, 15))
        self.assertEqual(resp.context['dias'][0]['data'], date(2026, 6, 15))

    def test_inicio_mostra_a_proxima_aula(self):
        with self.as_horas(2026, 6, 15, 23):  # 20h em Brasília, durante a aula
            resp = self.client.get(reverse('home'))
        self.assertContains(resp, 'acontecendo agora')
        self.assertContains(resp, MEET(1))

    def test_botoes_so_para_professor(self):
        nova = reverse('nova_aula_calendario')
        self.assertNotContains(self.client.get(reverse('calendario')), nova)
        self.client.force_login(self.professor)
        self.assertContains(self.client.get(reverse('calendario')), nova)


class NovaAulaTests(AgendaBase):
    url = '/calendario/nova-aula/'

    def dados(self, **mudancas):
        return {'nivel': self.n2.pk, 'data': '2026-08-01', 'hora_inicio': '09:00',
                'hora_fim': '10:00', 'link_meet': '', **mudancas}

    def setUp(self):
        self.client.force_login(self.professor)

    def test_sem_link_herda_o_do_nivel(self):
        self.assertRedirects(self.client.post(self.url, self.dados()), reverse('calendario'))
        self.assertEqual(AulaExtra.objects.get().link_meet, MEET(2))

    def test_mantem_o_link_informado(self):
        self.client.post(self.url, self.dados(link_meet='https://meet.google.com/outro'))
        self.assertEqual(AulaExtra.objects.get().link_meet, 'https://meet.google.com/outro')

    def test_nivel_sem_link(self):
        self.client.post(self.url, self.dados(nivel=self.n3.pk))
        self.assertEqual(AulaExtra.objects.get().link_meet, '')

    def test_fim_antes_do_inicio(self):
        resp = self.client.post(self.url, self.dados(hora_fim='08:00'))
        self.assertContains(resp, 'depois do horário de início')
        self.assertFalse(AulaExtra.objects.exists())

    def test_dentro_do_painel_navega_pelo_cabecalho(self):
        resp = self.client.post(self.url, self.dados(), headers={'HX-Request': 'true'})
        self.assertEqual((resp.status_code, resp['HX-Redirect']), (204, reverse('calendario')))

    def test_aluno_nao_cadastra(self):
        self.client.force_login(self.aluno)
        self.assertRedirects(self.client.post(self.url, self.dados()), reverse('calendario'))
        self.assertFalse(AulaExtra.objects.exists())


class CancelamentoTests(AgendaBase):
    url = '/calendario/cancelar-aula/'

    def setUp(self):
        self.client.force_login(self.professor)

    def cancelar(self, data='2026-06-20', motivo='feriado'):
        return self.client.post(
            self.url, {'horario': self.sabado.pk, 'data': data, 'motivo': motivo})

    def test_cancela_e_aluno_ve_riscada_com_o_motivo(self):
        self.assertRedirects(self.cancelar(), reverse('calendario'))
        self.client.force_login(self.aluno)
        with self.as_horas(2026, 6, 19, 15):
            resp = self.client.get(reverse('calendario'))
        self.assertContains(resp, 'Aula cancelada: feriado')
        self.assertContains(resp, 'cal-aula cancelada', 1)

    def test_motivo_e_opcional(self):
        self.cancelar(motivo='')
        self.assertEqual(AulaCancelada.objects.get().motivo, '')

    def test_dia_da_semana_errado(self):
        self.assertContains(self.cancelar(data='2026-06-21'), 'outro dia da semana (sábado)')
        self.assertFalse(AulaCancelada.objects.exists())

    def test_nao_cancela_duas_vezes(self):
        self.cancelar()
        self.assertContains(self.cancelar(), 'já está cancelada')
        self.assertEqual(AulaCancelada.objects.count(), 1)

    def test_formulario_vem_preenchido_pelo_calendario(self):
        resp = self.client.get(self.url, {'horario': self.sabado.pk, 'data': '2026-06-20'})
        self.assertContains(resp, 'value="2026-06-20"')
        self.assertContains(resp, f'<option value="{self.sabado.pk}" selected>')

    def test_desfazer(self):
        self.cancelar()
        url = reverse('desfazer_cancelamento', args=[AulaCancelada.objects.get().pk])
        self.assertEqual(self.client.get(url).status_code, 405)
        self.client.force_login(self.aluno)
        self.assertEqual(self.client.post(url).status_code, 403)
        self.assertTrue(AulaCancelada.objects.exists())
        self.client.force_login(self.professor)
        self.assertRedirects(self.client.post(url), reverse('calendario'))
        self.assertFalse(AulaCancelada.objects.exists())

    def test_aluno_nao_cancela(self):
        self.client.force_login(self.aluno)
        self.cancelar()
        self.assertFalse(AulaCancelada.objects.exists())
