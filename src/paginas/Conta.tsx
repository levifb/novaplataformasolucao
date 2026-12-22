import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { api, type ErroApi } from '../api.ts'
import { avisar } from '../pecas/Avisos.tsx'
import { Carregando, useTitulo } from '../pecas/basicas.tsx'
import { CURVA, LACO_ALUNO, LACO_ASSINANTE } from '../pecas/curva.ts'
import { useSessao } from '../sessao.tsx'

export function Folha({ children, curva }: { children: ReactNode; curva?: ReactNode }) {
  return (
    <div className="entrada">
      <main id="conteudo" className="entrada-dentro" tabIndex={-1}>
        <Link className="entrada-logo" to={curva ? '/entrar' : '/'}>
          <img src="/logosolucao.png" width="300" height="117" alt="Curso Solução" />
        </Link>
        {curva}
        {curva ? children : <div className="folha">{children}</div>}
      </main>
    </div>
  )
}

type Lado = 'aluno' | 'assinante'

/** Só caminhos daqui: `?next=` vem de fora. */
export function destino(next: string | null) {
  try {
    const u = new URL(next ?? '/', location.origin)
    if (u.origin === location.origin && !u.pathname.startsWith('//')) return u.pathname + u.search + u.hash
  } catch { /* endereço inválido */ }
  return '/'
}

export function Entrar() {
  useTitulo('Entrar')
  const { eu, atualizar } = useSessao()
  const [params, setParams] = useSearchParams()
  const lado: Lado = params.get('perfil') === 'assinante' ? 'assinante' : 'aluno'
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  if (eu) return <Navigate to={destino(params.get('next'))} replace />

  async function entrar(f: FormData) {
    setOcupado(true)
    setErro('')
    try {
      await api('POST', '/entrar', { email: f.get('email'), senha: f.get('senha') })
      await atualizar()
    } catch (e) {
      setErro((e as Error).message)
    } finally { setOcupado(false) }
  }

  return (
    <Folha curva={
      <div className="entrada-curva">
        <Infinito lado={lado} ir={(l) => setParams((p) => { p.set('perfil', l); return p }, { replace: true })} />
        <p>Preparação para olimpíadas de matemática</p>
      </div>
    }>
      <div className="folha folha-dupla" data-lado={lado}>
        <section data-de="aluno" inert={lado !== 'aluno'}>
          <h1>Entrar</h1>
          <form className="formulario" onSubmit={(e) => { e.preventDefault(); void entrar(new FormData(e.currentTarget)) }}>
            {erro && <p className="campo-erro" role="alert">{erro}</p>}
            <div className="campo">
              <label htmlFor="email">Email</label>
              <input type="email" name="email" id="email" autoComplete="username" spellCheck={false} required />
            </div>
            <div className="campo">
              <label htmlFor="senha">Senha</label>
              <input type="password" name="senha" id="senha" autoComplete="current-password" required />
            </div>
            <button className="botao botao-grande" disabled={ocupado}>Entrar</button>
          </form>
          <p><Link to="/senha/esqueci">Esqueci minha senha</Link></p>
        </section>
        <section data-de="assinante" inert={lado !== 'assinante'}>
          <h1>Para quem não é aluno do curso</h1>
          <p>Estamos preparando uma área com aulas gravadas e materiais para quem quer estudar sem frequentar as aulas ao vivo.</p>
          <p>As assinaturas ainda não abriram.</p>
        </section>
      </div>
    </Folha>
  )
}

const LADOS: { lado: Lado; pequena: string; grande: string }[] = [
  { lado: 'aluno', pequena: 'Sou', grande: 'aluno' },
  { lado: 'assinante', pequena: 'Quero', grande: 'assinar' },
]

function Infinito({ lado, ir }: { lado: Lado; ir: (l: Lado) => void }) {
  const nav = useRef<HTMLElement>(null)
  // Cada laço são 50. Sempre soma, para girar no mesmo sentido.
  const [giro, setGiro] = useState<number>()
  return (
    <nav ref={nav} className="infinito" data-lado={lado} aria-label="Como você quer entrar"
      style={giro === undefined ? undefined : { '--giro': giro } as CSSProperties}>
      <svg viewBox="0 0 640 300" aria-hidden="true">
        <path className="laco" data-de="aluno" d={LACO_ALUNO} />
        <path className="laco" data-de="assinante" d={LACO_ASSINANTE} />
        <path className="infinito-base" d={CURVA} />
        <path className="infinito-corre" pathLength="100" d={CURVA} />
      </svg>
      {LADOS.map((l) => (
        <a key={l.lado} href={`?perfil=${l.lado}`} data-ir={l.lado} aria-current={l.lado === lado || undefined}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey) return
            e.preventDefault()
            if (l.lado === lado) return
            setGiro(parseFloat(getComputedStyle(nav.current!).getPropertyValue('--giro')) - 50)
            ir(l.lado)
          }}><span>{l.pequena}</span> <span>{l.grande}</span></a>
      ))}
    </nav>
  )
}

export function SemAcesso() {
  useTitulo('Área de assinantes')
  const { eu, sair } = useSessao()
  return (
    <Folha>
      <h1>A área de assinantes ainda não abriu</h1>
      <p>Sua conta ({eu?.email}) está criada, mas ainda não há aulas liberadas para assinantes. Se você é aluno do curso, avise o professor para corrigir o seu perfil.</p>
      <p><button type="button" className="botao" onClick={() => sair().catch((e: Error) => avisar(e.message, true))}>Sair</button></p>
    </Folha>
  )
}

export function SenhaPedir() {
  useTitulo('Recuperar senha')
  const [resposta, setResposta] = useState<'enviado' | 'desligado'>()
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const voltar = <p><Link to="/entrar">Voltar para o login</Link></p>

  if (resposta === 'enviado') {
    return (
      <Folha>
        <h1>Confira seu email</h1>
        <p>Se houver uma conta com o email informado, o link chega em alguns minutos. Olhe também a caixa de spam.</p>
        {voltar}
      </Folha>
    )
  }
  if (resposta === 'desligado') {
    return (
      <Folha>
        <h1>Peça o link ao professor</h1>
        <p>A plataforma ainda não envia emails. O professor consegue gerar um link para você criar outra senha.</p>
        {voltar}
      </Folha>
    )
  }
  return (
    <Folha>
      <h1>Recuperar senha</h1>
      <p>Informe o email da sua conta. Você recebe um link para criar outra senha.</p>
      <form className="formulario" onSubmit={async (e) => {
        e.preventDefault()
        const email = new FormData(e.currentTarget).get('email')
        setOcupado(true)
        try {
          const { correio } = await api<{ correio: boolean }>('POST', '/senha/pedir', { email })
          setResposta(correio ? 'enviado' : 'desligado')
        } catch (falha) {
          setErro((falha as Error).message)
        } finally { setOcupado(false) }
      }}>
        {erro && <p className="campo-erro" role="alert">{erro}</p>}
        <div className="campo">
          <label htmlFor="email">Email</label>
          <input type="email" name="email" id="email" autoComplete="email" spellCheck={false} required />
        </div>
        <button className="botao botao-grande" disabled={ocupado}>Receber link</button>
      </form>
      {voltar}
    </Folha>
  )
}

export function SenhaNova() {
  useTitulo('Nova senha')
  const { chave } = useParams()
  const [estado, setEstado] = useState<'vendo' | 'vale' | 'venceu' | 'salva'>('vendo')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    api('GET', `/senha/${chave}`).then(() => setEstado('vale'), (e: ErroApi) => {
      if (e.status === 404) setEstado('venceu')
      else { setErro(e.message); setEstado('vale') }
    })
  }, [chave])

  if (estado === 'vendo') return <Folha><Carregando /></Folha>
  if (estado === 'venceu') {
    return (
      <Folha>
        <h1>Este link não vale mais</h1>
        <p>Ele já foi usado ou passou do prazo.</p>
        <p><Link className="botao" to="/senha/esqueci">Pedir outro link</Link></p>
      </Folha>
    )
  }
  if (estado === 'salva') {
    return (
      <Folha>
        <h1>Senha salva</h1>
        <p>Entre com o seu email e a senha nova.</p>
        <p><Link className="botao" to="/entrar">Entrar</Link></p>
      </Folha>
    )
  }
  return (
    <Folha>
      <h1>Criar nova senha</h1>
      <form className="formulario" onSubmit={async (e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        if (f.get('senha') !== f.get('de-novo')) { setErro('As duas senhas não são iguais.'); return }
        setErro('')
        setOcupado(true)
        try {
          await api('POST', `/senha/${chave}`, { senha: f.get('senha') })
          setEstado('salva')
        } catch (falha) {
          if ((falha as ErroApi).status === 404) setEstado('venceu')
          else setErro((falha as Error).message)
        } finally { setOcupado(false) }
      }}>
        {erro && <p className="campo-erro" role="alert">{erro}</p>}
        <div className="campo">
          <label htmlFor="senha">Nova senha</label>
          <input type="password" name="senha" id="senha" autoComplete="new-password" aria-describedby="senha-ajuda" required />
          <p className="campo-ajuda" id="senha-ajuda">Use 8 caracteres ou mais. Não pode ser só números nem uma senha comum.</p>
        </div>
        <div className="campo">
          <label htmlFor="de-novo">Nova senha, de novo</label>
          <input type="password" name="de-novo" id="de-novo" autoComplete="new-password" required />
        </div>
        <button className="botao botao-grande" disabled={ocupado}>Salvar senha</button>
      </form>
    </Folha>
  )
}
