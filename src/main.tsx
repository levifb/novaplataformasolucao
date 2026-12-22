import { StrictMode, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration, useLocation, useParams } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import './estilos/base.css'
import './estilos/pecas.css'
import './estilos/paginas.css'
import { Aula, Inicio, Materiais } from './paginas/Aulas.tsx'
import { Calendario } from './paginas/Calendario.tsx'
import { Comunidade, NovoPost, Post } from './paginas/Comunidade.tsx'
import { Entrar, Folha, SemAcesso, SenhaNova, SenhaPedir } from './paginas/Conta.tsx'
import { NaoEncontrada, Quebrou } from './paginas/NaoEncontrada.tsx'
import { Avisos } from './pecas/Avisos.tsx'
import { Carregando } from './pecas/basicas.tsx'
import { Topo } from './pecas/Topo.tsx'
import { ProvedorDeSessao, useSessao } from './sessao.tsx'

function Raiz() {
  const { pathname } = useLocation()
  const anterior = useRef(pathname)
  // Leitor de tela e teclado recomeçam no conteúdo da página nova.
  useEffect(() => {
    if (anterior.current === pathname) return
    anterior.current = pathname
    document.getElementById('conteudo')?.focus({ preventScroll: true })
  }, [pathname])
  return <><Outlet /><Avisos /><ScrollRestoration /></>
}

function SoLogado() {
  const { eu, erro, atualizar } = useSessao()
  const { pathname, search, hash } = useLocation()
  if (eu === undefined) {
    return erro ? (
      <Folha>
        <h1>A plataforma não respondeu</h1>
        <p>{erro}</p>
        <p><button type="button" className="botao" onClick={() => void atualizar()}>Tentar de novo</button></p>
      </Folha>
    ) : <Carregando />
  }
  if (!eu) {
    const de = pathname + search + hash
    return <Navigate to={de === '/' ? '/entrar' : `/entrar?next=${encodeURIComponent(de)}`} replace />
  }
  if (!eu.acesso) return <SemAcesso />
  return (
    <>
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <Topo />
      <main id="conteudo" tabIndex={-1}><Outlet /></main>
    </>
  )
}

/** Outra aula é outra página: nada da anterior pode sobrar na tela. */
const PorId = ({ de: Pagina }: { de: () => React.JSX.Element }) => <Pagina key={useParams().id} />

const admin = (nome: 'AdminInicio' | 'AdminLista' | 'AdminNovo' | 'AdminItem') => async () =>
  ({ Component: (await import('./paginas/Admin.tsx'))[nome] })

const rotas = createBrowserRouter([{
  Component: Raiz,
  ErrorBoundary: Quebrou,
  HydrateFallback: Carregando,
  children: [
    { path: '/entrar', Component: Entrar },
    { path: '/senha/esqueci', Component: SenhaPedir },
    { path: '/senha/nova/:chave', Component: SenhaNova },
    {
      Component: SoLogado,
      children: [
        { path: '/', Component: Inicio },
        { path: '/aula/:id', element: <PorId de={Aula} /> },
        { path: '/calendario', Component: Calendario },
        { path: '/materiais', Component: Materiais },
        { path: '/comunidade', Component: Comunidade },
        { path: '/comunidade/novo', Component: NovoPost },
        { path: '/comunidade/post/:id', element: <PorId de={Post} /> },
        { path: '/admin', lazy: admin('AdminInicio') },
        { path: '/admin/:recurso', lazy: admin('AdminLista') },
        { path: '/admin/:recurso/novo', lazy: admin('AdminNovo') },
        { path: '/admin/:recurso/:id', lazy: admin('AdminItem') },
        { path: '*', Component: NaoEncontrada },
      ],
    },
  ],
}])

createRoot(document.getElementById('raiz')!).render(
  <StrictMode><ProvedorDeSessao><RouterProvider router={rotas} /></ProvedorDeSessao></StrictMode>,
)
