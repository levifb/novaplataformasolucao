import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import type { AulaDetalhe, AulaResumo, Inicio as DadosInicio, Material } from '../../comum/tipos.ts'
import { DIAS, diaDaSemana, momento, nomeDoMes, numeroDoDia, porExtenso, relativo } from '../../comum/datas.ts'
import { useDados } from '../api.ts'
import { agrupar } from '../pecas/agrupar.ts'
import { Carregando, Falhou, LinkDeTitulo, Meta, useTitulo } from '../pecas/basicas.tsx'
import { Comentarios } from '../pecas/Comentarios.tsx'
import { Lista } from '../pecas/Lista.tsx'
import { useEu } from '../sessao.tsx'
import { NaoEncontrada } from './NaoEncontrada.tsx'

export function Inicio() {
  useTitulo()
  const eu = useEu()
  const { dados, erro, recarregar } = useDados<DadosInicio>('/inicio')
  const p = dados?.proxima
  return (
    <>
      <section className="proxima">
        <div className="largura">
          <h1 className="ola">Olá, {eu.professor && 'Professor(a) '}{eu.nome}</h1>
          {p ? (
            <div className="proxima-aula">
              <div>
                <p className="proxima-chamada">{dados.ao_vivo ? `${p.nome}, acontecendo agora` : `Próxima aula: ${p.nome}`}</p>
                <p className="proxima-quando">{relativo(p.data, dados.hoje)} <span>{p.inicio} às {p.fim}</span></p>
              </div>
              {p.link
                ? <a className="botao botao-verde botao-grande" href={p.link} target="_blank" rel="noopener">Entrar no Meet</a>
                : <p>O link do Meet ainda não foi cadastrado.</p>}
            </div>
          ) : dados ? (
            <p className="proxima-chamada">Nenhuma aula marcada para os próximos meses. Quando houver, ela aparece aqui.</p>
          ) : erro ? (
            <p className="proxima-chamada">{erro.message} <button type="button" className="botao-claro" onClick={recarregar}>Tentar de novo</button></p>
          ) : <div className="proxima-espera" />}
        </div>
        {!!dados?.proximos_dias.length && (
          <Faixa>
            {dados.proximos_dias.map((d) => (
              <li key={d.data}>
                <Link to={`/calendario#dia-${d.data}`}>
                  <span className="faixa-dia">{numeroDoDia(d.data)}</span>
                  <span className="faixa-semana">{DIAS[diaDaSemana(d.data)]}, {nomeDoMes(d.data).slice(0, 3).toLowerCase()}</span>
                  {d.aulas.map((a, i) => (
                    <span key={i} className="faixa-aula">
                      {a.cancelamento ? <><s>{a.inicio} {a.nome}</s> cancelada</> : `${a.inicio} ${a.nome}`}
                    </span>
                  ))}
                </Link>
              </li>
            ))}
          </Faixa>
        )}
      </section>

      <section className="largura">
        <div className="cabeca">
          <h2>Aulas anteriores</h2>
          {eu.professor && <Link className="botao" to="/admin/aulas/novo">Nova aula</Link>}
        </div>
        <Lista<AulaResumo> url="/aulas" rotulo="Buscar aula pelo título">
          {(aulas, busca) => aulas.length
            ? agrupar(aulas, (a) => a.data.slice(0, 7)).map(([mes, doMes]) => (
              <section key={mes} className="mes">
                <h3>{nomeDoMes(`${mes}-01`)} <span>{mes.slice(0, 4)}</span></h3>
                <ul>
                  {doMes.map((a) => (
                    <li key={a.id}>
                      <LinkDeTitulo classe="linha" para={`/aula/${a.id}`} titulo={a.titulo}
                        antes={<time dateTime={a.data}>{numeroDoDia(a.data)}</time>}>
                        <Meta itens={[a.nivel, a.gravacao && 'gravação', a.material && 'material resolvido']} />
                      </LinkDeTitulo>
                    </li>
                  ))}
                </ul>
              </section>
            ))
            : <p className="vazio">{busca ? `Nenhuma aula com "${busca}" no título.` : 'As aulas aparecem aqui depois que acontecem.'}</p>}
        </Lista>
      </section>
    </>
  )
}

/** Arrasta com o mouse. No toque, o navegador já rola. */
function Faixa({ children }: { children: ReactNode }) {
  const faixa = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const f = faixa.current!
    let de: { x: number; rolagem: number } | null = null
    let moveu = false
    const apertar = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      de = { x: e.clientX, rolagem: f.scrollLeft }
      moveu = false
    }
    const mover = (e: PointerEvent) => {
      if (!de) return
      if (Math.abs(e.clientX - de.x) > 5) { moveu = true; f.classList.add('arrastando') }
      if (moveu) f.scrollLeft = de.rolagem - (e.clientX - de.x)
    }
    const soltar = () => { de = null; f.classList.remove('arrastando') }
    const semArrasto = (e: Event) => e.preventDefault()
    // Antes do React: soltar o arrasto em cima de um dia não é clicar nele.
    const clicar = (e: Event) => { if (moveu) { e.preventDefault(); e.stopPropagation() } }
    f.addEventListener('pointerdown', apertar)
    f.addEventListener('dragstart', semArrasto)
    f.addEventListener('click', clicar, true)
    addEventListener('pointermove', mover)
    addEventListener('pointerup', soltar)
    return () => {
      f.removeEventListener('pointerdown', apertar)
      f.removeEventListener('dragstart', semArrasto)
      f.removeEventListener('click', clicar, true)
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', soltar)
    }
  }, [])
  return <ul ref={faixa} className="faixa" tabIndex={0} aria-label="Próximos dias de aula">{children}</ul>
}

export function Aula() {
  const { id } = useParams()
  const { dados: aula, erro, recarregar } = useDados<AulaDetalhe>(`/aulas/${id}`)
  const daLista = useLocation().state as { titulo?: string } | null
  const titulo = aula?.titulo ?? daLista?.titulo ?? ''
  useTitulo(titulo)
  if (erro?.status === 404) return <NaoEncontrada />
  return (
    <div className="largura pagina">
      <Link className="voltar" to="/" viewTransition>Todas as aulas</Link>
      <h1 className="titulo-viaja">{titulo}</h1>
      {!aula ? (erro ? <Falhou erro={erro} tentar={recarregar} /> : <Carregando />) : (
        <>
          <p className="intro">{aula.nivel}, {porExtenso(aula.data)} de {aula.data.slice(0, 4)}</p>
          <div className="aula">
            <div className="aula-video">
              {aula.drive_id ? (
                <iframe src={`https://drive.google.com/file/d/${aula.drive_id}/preview`} title={`Gravação: ${aula.titulo}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
              ) : (
                <p className="aula-sem-video">{aula.link_gravacao
                  ? 'Esta gravação abre fora da plataforma.' : 'A gravação desta aula ainda não foi publicada.'}</p>
              )}
            </div>
            <aside className="aula-arquivos" aria-label="Arquivos da aula">
              {aula.link_gravacao && (
                <a className="botao botao-leve" href={aula.link_gravacao} target="_blank" rel="noopener">
                  {aula.drive_id ? 'Abrir gravação no Drive' : 'Abrir gravação'}
                </a>
              )}
              {aula.material
                ? <a className="botao" href={`/api/arquivo/aula/${aula.id}`} target="_blank">Abrir material resolvido</a>
                : <p>O material resolvido ainda não foi publicado.</p>}
            </aside>
            <Comentarios url={`/aulas/${aula.id}`} lista={aula.comentarios} aberto dica="Ficou com dúvida em alguma passagem?"
              recarregar={recarregar} />
          </div>
        </>
      )}
    </div>
  )
}

export function Materiais() {
  useTitulo('Materiais')
  const eu = useEu()
  return (
    <div className="largura pagina">
      <div className="cabeca">
        <h1>Materiais</h1>
        {eu.professor && <Link className="botao" to="/admin/materiais/novo">Novo material</Link>}
      </div>
      <p className="intro">Listas e apostilas para usar antes da aula. A versão resolvida fica na página de cada aula.</p>
      <Lista<Material> url="/materiais" rotulo="Buscar por título ou descrição">
        {(itens, busca) => (
          <ul className="materiais">
            {itens.map((m) => (
              <li key={m.id}>
                <div>
                  <h2>{m.titulo}</h2>
                  <Meta itens={[m.nivel, momento(m.criado_em).dia]} />
                  {m.descricao && <p className="texto">{m.descricao}</p>}
                </div>
                <a className="botao botao-leve" href={`/api/arquivo/material/${m.id}`} target="_blank"
                  aria-label={`Abrir PDF de ${m.titulo}`}>Abrir PDF</a>
              </li>
            ))}
            {!itens.length && <li className="vazio">{busca ? `Nenhum material com "${busca}".` : 'Ainda não há material para o seu nível.'}</li>}
          </ul>
        )}
      </Lista>
    </div>
  )
}
