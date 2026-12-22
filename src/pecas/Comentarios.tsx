import { useId, useState } from 'react'
import type { Comentario } from '../../comum/tipos.ts'
import { momento } from '../../comum/datas.ts'
import { api } from '../api.ts'
import { avisar, confirmar } from './Avisos.tsx'
import { plural } from './basicas.tsx'

export function Comentarios({ url, lista, aberto, dica, recarregar }: {
  url: string; lista: Comentario[]; aberto: boolean; dica: string; recarregar: () => void
}) {
  return (
    <section className="comentarios">
      <h2>{lista.length ? plural(lista.length, 'comentário') : 'Comentários'}</h2>
      <ol>{lista.map((c) => <Item key={c.id} c={c} recarregar={recarregar} />)}</ol>
      {aberto ? (
        <Escrever rotulo={dica} linhas={3} botao="Comentar" salvar={async (texto) => {
          await api('POST', `${url}/comentarios`, { texto })
          avisar('Comentário enviado.')
          recarregar()
        }} />
      ) : <p className="comentarios-fechados">Os comentários estão desativados neste post.</p>}
    </section>
  )
}

function Item({ c, recarregar }: { c: Comentario; recarregar: () => void }) {
  const [editando, setEditando] = useState(false)
  const { dia, hora } = momento(c.criado_em)

  async function excluir() {
    if (!(await confirmar('Excluir este comentário?', 'Excluir'))) return
    try {
      await api('DELETE', `/comentarios/${c.id}`)
      avisar('Comentário excluído.')
      recarregar()
    } catch (e) { avisar((e as Error).message, true) }
  }
  return (
    <li className="comentario">
      <p className="comentario-autor">
        <strong>{c.autor}</strong>{c.professor && <> <span className="professor">Professor</span></>}{' '}
        <time dateTime={c.criado_em}>{dia} {hora}</time>
      </p>
      <div className="comentario-corpo">
        {editando ? (
          <Escrever rotulo="Texto do comentário" escondido linhas={4} botao="Salvar" inicial={c.texto}
            cancelar={() => setEditando(false)} salvar={async (texto) => {
              await api('PUT', `/comentarios/${c.id}`, { texto })
              avisar('Comentário alterado.')
              setEditando(false)
              recarregar()
            }} />
        ) : (
          <>
            <p className="texto">{c.texto}</p>
            {(c.editavel || c.excluivel) && (
              <div className="comentario-acoes">
                {c.editavel && <button type="button" className="editar" onClick={() => setEditando(true)}>Editar</button>}
                {c.excluivel && <button type="button" onClick={excluir}>Excluir</button>}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  )
}

function Escrever({ rotulo, escondido, linhas, botao, inicial = '', cancelar, salvar }: {
  rotulo: string; escondido?: boolean; linhas: number; botao: string; inicial?: string
  cancelar?: () => void; salvar: (texto: string) => Promise<void>
}) {
  const id = useId()
  const [texto, setTexto] = useState(inicial)
  const [ocupado, setOcupado] = useState(false)
  return (
    <form className="comentar" onSubmit={async (e) => {
      e.preventDefault()
      setOcupado(true)
      try {
        await salvar(texto)
        setTexto('')
      } catch (erro) {
        avisar((erro as Error).message, true)
      } finally { setOcupado(false) }
    }}>
      <label htmlFor={id} className={escondido ? 'so-leitor' : undefined}>{rotulo}</label>
      <textarea id={id} rows={linhas} maxLength={5000} required autoFocus={!!cancelar} value={texto}
        onChange={(e) => setTexto(e.target.value)} />
      {cancelar ? (
        <div className="botoes">
          <button className="botao" disabled={ocupado}>{botao}</button>
          <button type="button" className="botao botao-leve" onClick={cancelar}>Cancelar</button>
        </div>
      ) : <button className="botao" disabled={ocupado}>{botao}</button>}
    </form>
  )
}
