import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ehRecurso, recurso, type NomeRecurso } from '../../comum/recursos.ts'
import type { ArquivoEnviado, ItemAdmin, Registro } from '../../comum/tipos.ts'
import { api, useDados } from '../api.ts'
import { avisar, confirmar } from '../pecas/Avisos.tsx'
import { Carregando, Falhou, useTitulo } from '../pecas/basicas.tsx'
import { Formulario } from '../pecas/Formulario.tsx'
import { Lista } from '../pecas/Lista.tsx'
import { useEu, useSessao } from '../sessao.tsx'
import { NaoEncontrada } from './NaoEncontrada.tsx'

const GRUPOS: { nome: string; itens: NomeRecurso[] }[] = [
  { nome: 'Conteúdo', itens: ['aulas', 'materiais', 'posts', 'comentarios'] },
  { nome: 'Calendário', itens: ['horarios', 'extras', 'cancelamentos', 'recessos'] },
  { nome: 'Pessoas e níveis', itens: ['alunos', 'professores', 'niveis'] },
]

export function AdminInicio() {
  useTitulo('Administração')
  const eu = useEu()
  if (!eu.professor) return <NaoEncontrada />
  return (
    <div className="largura pagina estreita">
      <h1>Administração</h1>
      {GRUPOS.map((g) => {
        const itens = g.itens.filter((n) => eu.admin || !recurso(n).restrito)
        return itens.length > 0 && (
          <section key={g.nome} className="admin-grupo">
            <h2>{g.nome}</h2>
            <ul>
              {itens.map((n) => (
                <li key={n}><Link to={`/admin/${n}`}>
                  <span className="linha-titulo">{recurso(n).plural}</span>
                  {recurso(n).ajuda && <span className="linha-meta">{recurso(n).ajuda}</span>}
                </Link></li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function useRecurso() {
  const eu = useEu()
  const nome = useParams().recurso ?? ''
  if (!eu.professor || !ehRecurso(nome) || (recurso(nome).restrito && !eu.admin)) return null
  return { nome, r: recurso(nome) }
}

export function AdminLista() {
  const achado = useRecurso()
  useTitulo(achado?.r.plural ?? 'Página não encontrada')
  if (!achado) return <NaoEncontrada />
  const { nome, r } = achado
  return (
    <div className="largura pagina leitura">
      <Link className="voltar" to="/admin">Administração</Link>
      <div className="cabeca">
        <h1>{r.plural}</h1>
        {r.novo && <Link className="botao" to={nome === 'posts' ? '/comunidade/novo' : `/admin/${nome}/novo`}>{r.novo}</Link>}
      </div>
      {r.ajuda && <p className="intro">{r.ajuda}</p>}
      <Lista<ItemAdmin> key={nome} url={`/admin/${nome}`} rotulo="Buscar" niveis={false}>
        {(itens, busca) => (
          <ul className="admin-lista">
            {itens.map((i) => (
              <li key={i.id}><Link to={`/admin/${nome}/${i.id}`}>
                <span className="linha-titulo">{i.titulo || i.detalhe}</span>
                {i.titulo && i.detalhe && <span className="linha-meta">{i.detalhe}</span>}
              </Link></li>
            ))}
            {!itens.length && <li className="vazio">{busca ? `Nada encontrado com "${busca}".` : 'Nada cadastrado ainda.'}</li>}
          </ul>
        )}
      </Lista>
    </div>
  )
}

interface Convite { link?: string; enviado?: boolean }

export function AdminNovo() {
  const achado = useRecurso()
  const { atualizar } = useSessao()
  const ir = useNavigate()
  useTitulo(achado?.r.novo ?? 'Página não encontrada')
  if (!achado || achado.r.semCriar) return <NaoEncontrada />
  const { nome, r } = achado
  return (
    <div className="largura pagina estreita">
      <Link className="voltar" to={`/admin/${nome}`}>{r.plural}</Link>
      <h1>{r.novo}</h1>
      <Formulario campos={r.campos} botao={r.salvar} salvar={async (dados) => {
        const { id, ...convite } = await api<{ id: number } & Convite>('POST', `/admin/${nome}`, dados)
        if (nome === 'niveis') await atualizar()
        avisar(convite.enviado ? 'Conta criada. O link para criar a senha foi por email.' : 'Salvo.')
        if (convite.link && !convite.enviado) await ir(`/admin/${nome}/${id}`, { replace: true, state: convite })
        else await ir(`/admin/${nome}`, { replace: true })
      }} />
    </div>
  )
}

export function AdminItem() {
  const achado = useRecurso()
  const { id } = useParams()
  useTitulo(achado ? `Editar: ${achado.r.plural}` : 'Página não encontrada')
  return achado ? <Editar key={`${achado.nome}${id}`} nome={achado.nome} id={id!} /> : <NaoEncontrada />
}

function Editar({ nome, id }: { nome: NomeRecurso; id: string }) {
  const r = recurso(nome)
  const ir = useNavigate()
  const { eu, atualizar } = useSessao()
  const convite = useLocation().state as Convite | null
  const { dados, erro, recarregar } = useDados<{ registro: Registro; arquivos: ArquivoEnviado[] }>(`/admin/${nome}/${id}`)
  const [link, setLink] = useState(convite?.link)
  if (erro?.status === 404) return <NaoEncontrada />

  const pessoa = nome === 'alunos' || nome === 'professores'
  const minha = nome === 'professores' && Number(id) === eu?.id

  async function apagar() {
    if (!(await confirmar('Apagar de vez? Não dá para desfazer.', 'Apagar'))) return
    try {
      await api('DELETE', `/admin/${nome}/${id}`)
      if (nome === 'niveis') await atualizar()
      avisar('Apagado.')
      await ir(`/admin/${nome}`, { replace: true })
    } catch (e) { avisar((e as Error).message, true) }
  }
  return (
    <div className="largura pagina estreita">
      <Link className="voltar" to={`/admin/${nome}`}>{r.plural}</Link>
      <h1>{pessoa && dados ? String(dados.registro.nome) : 'Editar'}</h1>
      {!dados ? (erro ? <Falhou erro={erro} tentar={recarregar} /> : <Carregando />) : (
        <>
          {link ? <LinkDeSenha link={link} /> : pessoa && (
            <p className="intro">
              <button type="button" className="botao-texto" onClick={async () => {
                try {
                  setLink((await api<{ link: string }>('POST', `/admin/${nome}/${id}/link`, {})).link)
                } catch (e) { avisar((e as Error).message, true) }
              }}>Gerar link para criar outra senha</button>
            </p>
          )}
          <Formulario campos={r.campos} inicial={dados.registro} arquivos={dados.arquivos}
            botao={nome === 'posts' ? 'Salvar post' : ['cancelamentos', 'extras'].includes(nome) ? 'Salvar' : r.salvar}
            salvar={async (novo) => {
              await api('PUT', `/admin/${nome}/${id}`, novo)
              if (nome === 'niveis' || minha) await atualizar()
              avisar('Salvo.')
              await ir(`/admin/${nome}`)
            }} />
          {!minha && (
            <div className="zona-apagar">
              <button type="button" className="botao botao-leve" onClick={apagar}>
                {nome === 'cancelamentos' ? 'Apagar e trazer a aula de volta' : 'Apagar'}
              </button>
              {pessoa && <p className="campo-ajuda">Os comentários e posts da pessoa são apagados junto. Para só bloquear a entrada, desmarque "Conta ativa".</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function LinkDeSenha({ link }: { link: string }) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <div className="link-senha">
      <p>Mande este link para a pessoa criar a senha. Ele vale por 3 dias e funciona uma vez.</p>
      <input ref={campo} readOnly value={link} aria-label="Link para criar a senha" onFocus={(e) => e.target.select()} />
      <button type="button" className="botao" onClick={() => {
        navigator.clipboard.writeText(link).then(() => avisar('Link copiado.'), () => campo.current?.select())
      }}>Copiar link</button>
    </div>
  )
}
