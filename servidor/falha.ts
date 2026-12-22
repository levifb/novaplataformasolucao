/** Erro que a pessoa deve ver. `campos` aponta o que corrigir no formulário. */
export class Falha extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 429
  campos?: Record<string, string>

  constructor(status: Falha['status'], mensagem: string, campos?: Record<string, string>) {
    super(mensagem)
    this.status = status
    this.campos = campos
  }
}

export const naoAchei = () => new Falha(404, 'Não encontramos o que você procura.')
export const proibido = () => new Falha(403, 'Você não tem permissão para fazer isso.')
