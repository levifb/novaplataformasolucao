import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { recurso } from '../../comum/recursos.ts'
import type { PostDetalhe, PostResumo } from '../../comum/tipos.ts'
import { momento } from '../../comum/datas.ts'
import { api, useDados } from '../api.ts'
import { avisar } from '../pecas/Avisos.tsx'
import { Carregando, Falhou, LinkDeTitulo, Meta, plural, useTitulo } from '../pecas/basicas.tsx'
import { Comentarios } from '../pecas/Comentarios.tsx'
import { Formulario } from '../pecas/Formulario.tsx'
import { Lista } from '../pecas/Lista.tsx'
import { useEu } from '../sessao.tsx'
import { NaoEncontrada } from './NaoEncontrada.tsx'

export function Comunidade() {
  useTitulo('Comunidade')
  const eu = useEu()
  return (
    <div className="largura pagina">
      <div className="cabeca">
        <h1>Comunidade</h1>
        {eu.professor && <Link className="botao" to="/comunidade/novo">Novo post</Link>}
      </div>
      <Lista<PostResumo> url="/posts" rotulo="Buscar por título ou texto">
        {(posts, busca) => (
          <ul className="posts">
            {posts.map((p) => (
              <li key={p.id}>
                <LinkDeTitulo para={`/comunidade/post/${p.id}`} titulo={p.titulo}>
                  <span className="post-resumo">{p.resumo}</span>
                  <Meta itens={[
                    p.professor ? `${p.autor}, professor(a)` : p.autor, momento(p.criado_em).dia, p.nivel ?? 'Todos os níveis',
                    (p.aberto || p.comentarios > 0) && plural(p.comentarios, 'comentário'),
                  ]} />
                </LinkDeTitulo>
              </li>
            ))}
            {!posts.length && <li className="vazio">{busca ? `Nenhum post com "${busca}".` : 'Os avisos dos professores aparecem aqui.'}</li>}
          </ul>
        )}
      </Lista>
    </div>
  )
}

export function Post() {
  const { id } = useParams()
  const { dados: post, erro, recarregar } = useDados<PostDetalhe>(`/posts/${id}`)
  const daLista = useLocation().state as { titulo?: string } | null
  const titulo = post?.titulo ?? daLista?.titulo ?? ''
  useTitulo(titulo)
  if (erro?.status === 404) return <NaoEncontrada />
  const quando = post && momento(post.criado_em)
  return (
    <div className="largura pagina leitura">
      <Link className="voltar" to="/comunidade" viewTransition>Comunidade</Link>
      <article>
        <h1 className="titulo-viaja">{titulo}</h1>
        {post && quando && (
          <>
            <p className="intro">
              {post.autor}{post.professor && ', professor(a)'}, {quando.dia} {quando.hora}, para {(post.nivel ?? 'Todos os níveis').toLowerCase()}
            </p>
            <div className="texto">{post.texto}</div>
            {post.imagem && (
              <a className="post-imagem" href={`/api/arquivo/imagem/${post.id}`} target="_blank">
                <img src={`/api/arquivo/imagem/${post.id}`} alt={`Imagem do post: ${post.titulo}`} />
              </a>
            )}
            {post.anexo && <p><a className="botao" href={`/api/arquivo/anexo/${post.id}`} target="_blank">Abrir anexo em PDF</a></p>}
          </>
        )}
      </article>
      {post ? (
        <Comentarios url={`/posts/${post.id}`} lista={post.comentarios} aberto={post.aberto} dica="Escreva um comentário" recarregar={recarregar} />
      ) : erro ? <Falhou erro={erro} tentar={recarregar} /> : <Carregando />}
    </div>
  )
}

export function NovoPost() {
  useTitulo('Novo post')
  const eu = useEu()
  const ir = useNavigate()
  if (!eu.professor) return <NaoEncontrada />
  return (
    <div className="largura pagina estreita">
      <Link className="voltar" to="/comunidade">Comunidade</Link>
      <h1>Novo post</h1>
      <Formulario campos={recurso('posts').campos} botao="Publicar" salvar={async (dados) => {
        const { id } = await api<{ id: number }>('POST', '/posts', dados)
        avisar('Post publicado.')
        await ir(`/comunidade/post/${id}`, { replace: true })
      }} />
    </div>
  )
}
