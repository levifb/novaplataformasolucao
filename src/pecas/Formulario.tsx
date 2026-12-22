import { useId, useRef, useState } from 'react'
import type { Campo } from '../../comum/recursos.ts'
import type { ArquivoEnviado, Calendario, Registro, Valor } from '../../comum/tipos.ts'
import { DIAS, maiuscula } from '../../comum/datas.ts'
import { enviarArquivo, ErroApi, useDados } from '../api.ts'
import { useEu } from '../sessao.tsx'

export function Formulario({ campos, inicial = {}, arquivos = [], botao, perigo, salvar }: {
  campos: Campo[]; inicial?: Registro; arquivos?: ArquivoEnviado[]
  botao: string; perigo?: boolean; salvar: (dados: Registro) => Promise<void>
}) {
  const [dados, setDados] = useState<Registro>(() => Object.fromEntries(
    campos.map((c) => [c.nome, inicial[c.nome] ?? c.padrao ?? (c.tipo === 'niveis' ? [] : c.tipo === 'sim' ? false : '')])))
  const [erros, setErros] = useState<Record<string, string>>({})
  const [geral, setGeral] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [enviando, setEnviando] = useState(0)
  const form = useRef<HTMLFormElement>(null)

  async function enviar() {
    setOcupado(true)
    setErros({})
    setGeral('')
    try {
      await salvar(dados)
    } catch (e) {
      const { campos: doServidor = {}, message } = e as ErroApi
      setErros(doServidor)
      // Erro em campo que não está neste formulário também precisa aparecer.
      const fora = Object.entries(doServidor).filter(([n]) => !campos.some((c) => c.nome === n)).map(([, t]) => t)
      setGeral(fora.join(' ') || (Object.keys(doServidor).length ? '' : message))
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    } finally {
      setOcupado(false)
    }
  }
  const montar = (c: Campo) => (
    <CampoDe key={c.nome} campo={c} valor={dados[c.nome] ?? null} erro={erros[c.nome]}
      arquivo={arquivos.find((a) => a.id === dados[c.nome])}
      ocupar={(sim) => setEnviando((n) => n + (sim ? 1 : -1))}
      mudar={(v) => setDados((d) => ({ ...d, [c.nome]: v }))} />
  )
  return (
    <form ref={form} className="formulario" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
      {geral && <p className="campo-erro" role="alert">{geral}</p>}
      {campos.map((c, i) => {
        if (c.nome === 'hora_inicio') return <div key="horas" className="lado-a-lado">{montar(c)}{montar(campos[i + 1])}</div>
        return c.nome === 'hora_fim' ? null : montar(c)
      })}
      <button className={perigo ? 'botao botao-perigo' : 'botao'} disabled={ocupado || enviando > 0}>
        {enviando > 0 ? 'Enviando arquivo' : botao}
      </button>
    </form>
  )
}

interface PropsCampo {
  campo: Campo; valor: Valor; erro?: string; arquivo?: ArquivoEnviado
  mudar: (v: Valor) => void; ocupar: (sim: boolean) => void
}

function CampoDe(p: PropsCampo) {
  const { campo: c, valor, erro, mudar } = p
  const id = useId()
  const eu = useEu()
  const comum = {
    id, required: c.obrigatorio, 'aria-invalid': erro ? true : undefined,
    'aria-describedby': [c.ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(' ') || undefined,
  }
  const rodape = (
    <>
      {c.ajuda && <p className="campo-ajuda" id={`${id}-ajuda`}>{c.ajuda}</p>}
      {erro && <p className="campo-erro" id={`${id}-erro`}>{erro}</p>}
    </>
  )
  const texto = typeof valor === 'string' ? valor : valor === null ? '' : String(valor)

  if (c.tipo === 'sim') {
    return (
      <div>
        <label className="marcar">
          <input {...comum} type="checkbox" checked={valor === true} onChange={(e) => mudar(e.target.checked)} />
          <span>{c.rotulo}</span>
        </label>
        {rodape}
      </div>
    )
  }
  if (c.tipo === 'niveis') {
    const marcados = Array.isArray(valor) ? valor : []
    return (
      <fieldset className="opcoes">
        <legend>{c.rotulo}</legend>
        {eu.niveis.map((n) => (
          <label key={n.id} className="marcar">
            <input type="checkbox" checked={marcados.includes(n.id)}
              onChange={(e) => mudar(e.target.checked ? [...marcados, n.id] : marcados.filter((x) => x !== n.id))} />
            <span>{n.nome}</span>
          </label>
        ))}
        {rodape}
      </fieldset>
    )
  }

  let entrada
  switch (c.tipo) {
    case 'longo':
      entrada = <textarea {...comum} rows={6} maxLength={c.max} value={texto} onChange={(e) => mudar(e.target.value)} />
      break
    case 'pdf': case 'imagem':
      entrada = <Arquivo {...p} comum={comum} />
      break
    case 'horario':
      entrada = <EscolhaDeHorario comum={comum} valor={texto} mudar={mudar} />
      break
    case 'nivel': case 'dia': case 'perfil': {
      const opcoes: [string | number, string][] = c.tipo === 'nivel' ? eu.niveis.map((n) => [n.id, n.nome])
        : c.tipo === 'dia' ? DIAS.map((d, i) => [i, maiuscula(d)])
          : [['aluno', 'Aluno do curso'], ['assinante', 'Assinante']]
      entrada = (
        <select {...comum} value={texto} onChange={(e) => {
          const v = e.target.value
          mudar(v === '' ? null : c.tipo === 'perfil' ? v : Number(v))
        }}>
          {(c.vazio || texto === '') && <option value="" disabled={!c.vazio}>{c.vazio ?? 'Escolha'}</option>}
          {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
        </select>
      )
      break
    }
    default: {
      const tipos = { texto: 'text', email: 'email', senha: 'password', link: 'url', numero: 'number', data: 'date', hora: 'time' }
      entrada = (
        <input {...comum} type={tipos[c.tipo]} maxLength={c.max} value={texto}
          autoComplete={c.tipo === 'senha' ? 'new-password' : 'off'}
          min={c.tipo === 'numero' ? 1 : undefined}
          onChange={(e) => mudar(c.tipo === 'numero' && e.target.value ? Number(e.target.value) : e.target.value)} />
      )
    }
  }
  return (
    <div className={erro ? 'campo campo-com-erro' : 'campo'}>
      <label htmlFor={id}>{c.rotulo}</label>
      {entrada}
      {rodape}
    </div>
  )
}

type Comum = { id: string; required?: boolean; 'aria-invalid'?: boolean; 'aria-describedby'?: string }

function EscolhaDeHorario({ comum, valor, mudar }: { comum: Comum; valor: string; mudar: (v: Valor) => void }) {
  const { dados } = useDados<Calendario>('/calendario')
  return (
    <select {...comum} value={dados ? valor : ''} onChange={(e) => mudar(Number(e.target.value))}>
      {(!valor || !dados) && <option value="" disabled>{dados ? 'Escolha' : 'Carregando'}</option>}
      {dados?.horarios.map((h) => (
        <option key={h.id} value={h.id}>
          {`${h.rotulo || h.nivel}, ${DIAS[h.dia_semana]} às ${h.hora_inicio}`}
        </option>
      ))}
    </select>
  )
}

function Arquivo({ campo: c, valor, arquivo, mudar, ocupar, comum }: PropsCampo & { comum: Comum }) {
  const eu = useEu()
  const [enviado, setEnviado] = useState<ArquivoEnviado>()
  const [andamento, setAndamento] = useState<number>()
  const [erro, setErro] = useState('')
  const atual = enviado?.id === valor ? enviado : arquivo

  async function escolher(f: File) {
    setErro('')
    setAndamento(0)
    ocupar(true)
    try {
      const novo = await enviarArquivo(f, eu.envio, setAndamento)
      setEnviado(novo)
      mudar(novo.id)
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setAndamento(undefined)
      ocupar(false)
    }
  }
  return (
    <div className="envio">
      <input {...comum} type="file" required={c.obrigatorio && !valor}
        accept={c.tipo === 'pdf' ? 'application/pdf,.pdf' : 'image/jpeg,image/png,image/gif,image/webp'}
        disabled={andamento !== undefined}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void escolher(f)
        }} />
      <label htmlFor={comum.id} className="botao botao-leve">{atual ? 'Trocar arquivo' : 'Escolher arquivo'}</label>
      {atual && <span className="envio-nome">{atual.nome}</span>}
      {atual && !c.obrigatorio && <button type="button" className="botao-texto" onClick={() => mudar(null)}>Remover</button>}
      {andamento !== undefined && <progress value={andamento} aria-label="Envio do arquivo" />}
      {erro && <p className="campo-erro" role="alert">{erro}</p>}
    </div>
  )
}
