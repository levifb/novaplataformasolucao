import { createHash, pbkdf2, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derivar = promisify<string, Buffer, number, object, Buffer>(scrypt)
const derivarDjango = promisify(pbkdf2)
const CUSTO = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 }

export async function cifrar(senha: string) {
  const sal = randomBytes(16)
  const chave = await derivar(senha.normalize('NFKC'), sal, 32, CUSTO)
  return `scrypt$${sal.toString('base64')}$${chave.toString('base64')}`
}

const igual = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b)

export const ehAntiga = (guardada: string) => guardada.startsWith('pbkdf2_sha256$')

export async function confere(senha: string, guardada: string) {
  const partes = guardada.split('$')
  if (ehAntiga(guardada)) {
    // Contas trazidas do Django. Trocam de formato no primeiro login.
    const [, voltas, sal, chave] = partes
    const certa = Buffer.from(chave, 'base64')
    return igual(await derivarDjango(senha, sal, Number(voltas), certa.length, 'sha256'), certa)
  }
  if (partes[0] !== 'scrypt') {
    // Conta sem senha ou que não existe: gasta o mesmo tempo, para não revelar qual é o caso.
    await derivar(senha, randomBytes(16), 32, CUSTO)
    return false
  }
  const certa = Buffer.from(partes[2], 'base64')
  return igual(await derivar(senha.normalize('NFKC'), Buffer.from(partes[1], 'base64'), 32, CUSTO), certa)
}

const COMUNS = new Set([
  'password', 'password1', 'password123', '123456789a', 'qwertyuiop', 'qwerty123', 'abcd1234', 'abc12345',
  'senha123', 'senha1234', 'senha12345', 'minhasenha', 'mudar123', 'brasil123', 'flamengo', 'corinthians',
  'palmeiras', 'matematica', 'iloveyou', 'a1b2c3d4', 'q1w2e3r4', '1q2w3e4r', '1q2w3e4r5t', 'olimpiada',
  'cursosolucao', 'solucao123', 'futebol123', 'aaaaaaaa', 'princesa', 'superman', 'football', 'sunshine',
])

/** Devolve o motivo da recusa, ou null. */
export function senhaFraca(senha: string, dados: string[] = []) {
  if (senha.length < 8) return 'Use pelo menos 8 caracteres.'
  if (senha.length > 200) return 'Use no máximo 200 caracteres.'
  if (/^\d+$/.test(senha)) return 'Misture letras com os números.'
  const s = senha.toLowerCase()
  if (COMUNS.has(s)) return 'Essa senha é muito comum. Escolha outra.'
  if (dados.some((d) => d.length > 3 && s.includes(d.toLowerCase()))) {
    return 'A senha está parecida com o seu nome ou email.'
  }
  return null
}

export const novaChave = () => randomBytes(32).toString('base64url')
/** O banco guarda só o resumo: quem ler a tabela não consegue usar as chaves. */
export const resumo = (chave: string) => createHash('sha256').update(chave).digest('base64url')
