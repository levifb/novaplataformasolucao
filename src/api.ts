import { useCallback, useEffect, useState } from 'react'
import type { ArquivoEnviado } from '../comum/tipos.ts'

export class ErroApi extends Error {
  status: number
  campos: Record<string, string>

  constructor(status: number, mensagem: string, campos: Record<string, string> = {}) {
    super(mensagem)
    this.status = status
    this.campos = campos
  }
}

let aoPerderSessao = () => {}
export const quandoPerderSessao = (f: () => void) => { aoPerderSessao = f }

export async function api<T = unknown>(metodo: string, url: string, dados?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api${url}`, {
      method: metodo,
      headers: dados === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: dados === undefined ? undefined : JSON.stringify(dados),
    })
  } catch {
    throw new ErroApi(0, 'Sem conexão. Confira a internet e tente de novo.')
  }
  const corpo = await r.json().catch(() => null)
  if (r.ok) {
    // Qualquer mudança pode afetar várias listas: na próxima visita, todas buscam de novo.
    if (metodo !== 'GET') guardados.clear()
    return corpo as T
  }
  if (r.status === 401) aoPerderSessao()
  throw new ErroApi(r.status, corpo?.erro ?? 'A plataforma não respondeu. Tente de novo em instantes.', corpo?.campos)
}

const guardados = new Map<string, unknown>()
export const esquecerTudo = () => guardados.clear()

/**
 * Busca dados. Voltar a uma página mostra na hora o que já veio e atualiza por
 * trás; trocar o filtro mantém a lista anterior na tela até a nova chegar.
 */
export function useDados<T>(url: string) {
  const [estado, setEstado] = useState<{ url: string; dados?: T; erro?: ErroApi }>(
    () => ({ url, dados: guardados.get(url) as T | undefined }))
  const [vez, setVez] = useState(0)

  useEffect(() => {
    let vale = true
    api<T>('GET', url).then(
      (dados) => {
        guardados.set(url, dados)
        if (vale) setEstado({ url, dados })
      },
      (erro: ErroApi) => {
        if (vale) setEstado((e) => ({ url, erro, dados: e.url === url ? e.dados : undefined }))
      },
    )
    return () => { vale = false }
  }, [url, vez])

  const recarregar = useCallback(() => setVez((v) => v + 1), [])
  const pronto = estado.url === url
  return {
    dados: pronto ? estado.dados : (guardados.get(url) as T | undefined) ?? estado.dados,
    erro: pronto ? estado.erro : undefined,
    carregando: !pronto && !guardados.has(url),
    recarregar,
  }
}

/** Manda o arquivo e devolve o registro dele, para guardar no formulário. */
export async function enviarArquivo(arquivo: File, modo: 'blob' | 'direto', progresso: (fracao: number) => void) {
  const { caminho, tipo, autorizacao } = await api<{ caminho: string; tipo: string; autorizacao: string }>(
    'POST', '/envios', { nome: arquivo.name, tamanho: arquivo.size })
  if (modo === 'blob') {
    const { put } = await import('@vercel/blob/client')
    try {
      await put(caminho, arquivo, {
        access: 'private', token: autorizacao, contentType: tipo,
        onUploadProgress: ({ loaded, total }) => progresso(loaded / total),
      })
    } catch {
      throw new ErroApi(0, 'O envio do arquivo falhou. Confira a internet e tente de novo.')
    }
  } else {
    const r = await fetch(`/api/envios/direto?caminho=${caminho}`, { method: 'PUT', body: arquivo })
    if (!r.ok) throw new ErroApi(r.status, 'O envio do arquivo falhou. Tente de novo.')
  }
  return api<ArquivoEnviado>('POST', '/envios/pronto', { caminho, nome: arquivo.name })
}
