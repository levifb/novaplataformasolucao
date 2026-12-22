import { Link, useLocation } from 'react-router'
import { avisar } from './Avisos.tsx'
import { Marcador } from './Marcador.tsx'
import { useSessao } from '../sessao.tsx'

const MENU = [
  { para: '/', nome: 'Aulas', dentro: /^\/$|^\/aula\// },
  { para: '/calendario', nome: 'Calendário', dentro: /^\/calendario/ },
  { para: '/materiais', nome: 'Materiais', dentro: /^\/materiais/ },
  { para: '/comunidade', nome: 'Comunidade', dentro: /^\/comunidade/ },
]

export function Topo() {
  const { pathname } = useLocation()
  const { eu, sair } = useSessao()
  const ativo = MENU.find((m) => m.dentro.test(pathname))
  return (
    <header className="topo">
      <div className="topo-dentro">
        <Link to="/" className="topo-logo"><img src="/logosolucao.png" width="300" height="117" alt="Curso Solução, início" /></Link>
        <nav className="nav" aria-label="Principal">
          <Marcador classe="nav-marca" chave={ativo?.para ?? ''} />
          {MENU.map((m) => (
            <Link key={m.para} to={m.para} data-ativo={m === ativo || undefined}
              aria-current={m === ativo ? 'page' : undefined}>{m.nome}</Link>
          ))}
        </nav>
        <div className="topo-conta">
          {eu?.professor && (
            <Link to="/admin" aria-current={pathname.startsWith('/admin') ? 'page' : undefined}>Administração</Link>
          )}
          <button type="button" onClick={() => sair().catch((e: Error) => avisar(e.message, true))}>Sair</button>
        </div>
      </div>
    </header>
  )
}
