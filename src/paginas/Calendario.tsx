import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { recurso, type NomeRecurso } from '../../comum/recursos.ts'
import type { Calendario as Dados, Dia, Horario, Mes, Registro } from '../../comum/tipos.ts'
import { DIAS, maiuscula, numeroDoDia, porExtenso, relativo } from '../../comum/datas.ts'
import { api, useDados } from '../api.ts'
import { agrupar } from '../pecas/agrupar.ts'
import { avisar } from '../pecas/Avisos.tsx'
import { Carregando, Falhou, plural, useTitulo } from '../pecas/basicas.tsx'
import { Formulario } from '../pecas/Formulario.tsx'
import { AbasDoTrilho } from '../pecas/Marcador.tsx'
import { Painel } from '../pecas/Painel.tsx'
import { useEu } from '../sessao.tsx'

type NoPainel =
  | { tipo: 'dia'; data: string }
  | { tipo: 'nova'; vez: number }
  | { tipo: 'cancelar'; vez: number; inicial?: Registro }

const SEMANA = [['dom', 'domingo'], ['seg', 'segunda'], ['ter', 'terça'], ['qua', 'quarta'], ['qui', 'quinta'], ['sex', 'sexta'], ['sáb', 'sábado']]

export function Calendario() {
  useTitulo('Calendário')
  const eu = useEu()
  const { hash } = useLocation()
  const { dados, erro, recarregar } = useDados<Dados>('/calendario')
  const [painel, setPainel] = useState<NoPainel | null>(null)
  const vez = useRef(0)
  const fechar = () => setPainel(null)

  // Quem vem da faixa de dias da página inicial cai no dia escolhido.
  const chegou = !!dados
  useEffect(() => {
    if (chegou && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [chegou, hash])

  async function desfazer(id: number) {
    try {
      await api('DELETE', `/admin/cancelamentos/${id}`)
      fechar()
      avisar('A aula voltou ao calendário.')
    } catch (e) { avisar((e as Error).message, true) }
    recarregar()
  }
  const cancelar = (inicial?: Registro) => setPainel({ tipo: 'cancelar', vez: ++vez.current, inicial })
  const salvar = (nome: NomeRecurso, sucesso: string) => async (r: Registro) => {
    await api('POST', `/admin/${nome}`, r)
    fechar()
    avisar(sucesso)
    recarregar()
  }

  const acoes = { professor: eu.professor, cancelar, desfazer }
  const aberto = painel?.tipo === 'dia' ? dados?.dias.find((d) => d.data === painel.data) : undefined
  return (
    <div className="largura pagina">
      <div className="cabeca">
        <h1>Calendário</h1>
        {eu.professor && (
          <div className="botoes">
            <button type="button" className="botao botao-leve" onClick={() => cancelar()}>Cancelar aula</button>
            <button type="button" className="botao" onClick={() => setPainel({ tipo: 'nova', vez: ++vez.current })}>Nova aula</button>
          </div>
        )}
      </div>
      {!dados ? (erro ? <Falhou erro={erro} tentar={recarregar} /> : <Carregando />) : (
        <>
          <div className="calendario">
            <Meses dados={dados} abrir={(data) => setPainel({ tipo: 'dia', data })} />
            <Meets horarios={dados.horarios} />
          </div>
          {dados.cancelamentos.length > 0 && (
            <section className="cancelamentos">
              <h2>Aulas canceladas</h2>
              <ul>
                {dados.cancelamentos.map((c) => (
                  <li key={c.id}>
                    <span>{maiuscula(porExtenso(c.data))}, {c.hora_inicio}, {c.nome}{c.motivo && `. Motivo: ${c.motivo}`}</span>
                    <button type="button" className="botao botao-leve" onClick={() => desfazer(c.id)}>Desfazer</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="agenda">
            <h2>Próximas aulas</h2>
            {dados.dias.map((d) => (
              <article key={d.data} id={`dia-${d.data}`} className={hash === `#dia-${d.data}` ? 'agenda-dia alvo' : 'agenda-dia'}>
                <AulasDoDia dia={d} hoje={dados.hoje} {...acoes} />
              </article>
            ))}
            {!dados.dias.length && <p className="vazio">Nenhuma aula marcada neste mês nem no próximo.</p>}
          </section>
        </>
      )}
      <Painel aberto={!!painel} fechar={fechar}>
        {painel?.tipo === 'nova' ? (
          <div key={painel.vez}>
            <h1>Nova aula</h1>
            <p className="intro">Aparece no calendário de todos os alunos do nível.</p>
            <Formulario campos={recurso('extras').campos} botao="Cadastrar aula"
              salvar={salvar('extras', 'Aula cadastrada no calendário.')} />
          </div>
        ) : painel?.tipo === 'cancelar' ? (
          <div key={painel.vez}>
            <h1>Cancelar aula</h1>
            <p className="intro">Cancela só a data escolhida. A aula fica riscada no calendário e dá para desfazer.</p>
            <Formulario campos={recurso('cancelamentos').campos} inicial={painel.inicial} botao="Cancelar esta aula" perigo
              salvar={salvar('cancelamentos', 'Aula cancelada. Os alunos veem o aviso no calendário.')} />
          </div>
        ) : aberto && dados ? <div><AulasDoDia dia={aberto} hoje={dados.hoje} {...acoes} /></div> : null}
      </Painel>
    </div>
  )
}

function Meses({ dados, abrir }: { dados: Dados; abrir: (data: string) => void }) {
  const trilho = useRef<HTMLDivElement>(null)
  const porDia = new Map(dados.dias.map((d) => [d.data, d]))
  return (
    <div className="cal">
      <AbasDoTrilho trilho={trilho} nomes={dados.meses.map((m) => m.nome)} rotulo="Mês" />
      <div className="meses" ref={trilho}>
        {dados.meses.map((m) => <UmMes key={m.id} m={m} hoje={dados.hoje} porDia={porDia} abrir={abrir} />)}
      </div>
    </div>
  )
}

function UmMes({ m, hoje, porDia, abrir }: { m: Mes; hoje: string; porDia: Map<string, Dia>; abrir: (data: string) => void }) {
  const curto = (d: string) => `${numeroDoDia(d)}/${d.slice(5, 7)}`
  return (
    <section aria-label={`${m.nome} de ${m.ano}`}>
      <table>
        <thead><tr>{SEMANA.map(([c, nome]) => <th key={c} abbr={nome}>{c}</th>)}</tr></thead>
        <tbody>
          {m.semanas.map((semana) => (
            <tr key={semana[0]}>
              {semana.map((d) => {
                if (!d.startsWith(m.id)) return <td key={d} className="fora" />
                const aulas = porDia.get(d)?.aulas
                const numero = <span className="cal-numero">{numeroDoDia(d)}</span>
                return (
                  <td key={d} className={d < hoje ? 'passado' : d === hoje ? 'hoje' : undefined}>
                    {aulas ? (
                      <a href={`#dia-${d}`} aria-label={`${porExtenso(d)}, ${plural(aulas.length, 'aula')}`}
                        onClick={(e) => { e.preventDefault(); abrir(d) }}>
                        {numero}
                        {aulas.map((a, i) => (
                          <span key={i} className={a.cancelamento ? 'cal-aula cancelada' : 'cal-aula'}>{a.inicio} <span>N{a.nivel}</span></span>
                        ))}
                      </a>
                    ) : numero}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {m.recessos.map((r) => (
        <p key={r.id} className="recesso">{r.descricao}, de {curto(r.inicio)} a {curto(r.fim)}: só acontecem as aulas marcadas no calendário.</p>
      ))}
    </section>
  )
}

function Meets({ horarios }: { horarios: Horario[] }) {
  const grupos = agrupar(horarios, (h) => h.nivel)
  return (
    <section className="meets">
      <h2>Links do Meet</h2>
      {grupos.map(([nivel, g]) => (
        <div key={nivel}>
          <h3>{nivel}</h3>
          <ul>
            {g.map((h) => (
              <li key={h.id}>
                <span>{maiuscula(DIAS[h.dia_semana])}, {h.hora_inicio} às {h.hora_fim}{h.rotulo && <><br /><small>{h.rotulo}</small></>}</span>
                {h.link_meet && (
                  <a href={h.link_meet} target="_blank" rel="noopener"
                    aria-label={`Entrar no Meet: ${h.rotulo || h.nivel}, ${DIAS[h.dia_semana]} às ${h.hora_inicio}`}>Entrar</a>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!grupos.length && <p className="vazio">Os horários das aulas ainda não foram cadastrados.</p>}
    </section>
  )
}

function AulasDoDia({ dia, hoje, professor, cancelar, desfazer }: {
  dia: Dia; hoje: string; professor: boolean; cancelar: (r: Registro) => void; desfazer: (id: number) => void
}) {
  return (
    <>
      <h3>{maiuscula(relativo(dia.data, hoje))}</h3>
      <ul>
        {dia.aulas.map((a, i) => {
          const horas = `${a.inicio} às ${a.fim}`
          return (
            <li key={i}>
              <span className="agenda-hora">{a.cancelamento ? <s>{horas}</s> : horas}</span>
              <span className="agenda-nome">
                {a.nome}
                {a.cancelamento && <><br /><small>Aula cancelada{a.cancelamento.motivo && `: ${a.cancelamento.motivo}`}</small></>}
              </span>
              {a.cancelamento ? professor && (
                <button type="button" className="botao-texto" onClick={() => desfazer(a.cancelamento!.id)}>Desfazer cancelamento</button>
              ) : (
                <span className="agenda-acoes">
                  {professor && a.horario_id && (
                    <button type="button" className="botao-texto" onClick={() => cancelar({ horario_id: a.horario_id, data: a.data })}>Cancelar</button>
                  )}
                  {a.link && <a href={a.link} target="_blank" rel="noopener">Entrar no Meet</a>}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
