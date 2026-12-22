export interface Correio {
  ligado: boolean
  enviar(para: string, assunto: string, corpo: string): Promise<boolean>
}

export const semCorreio: Correio = { ligado: false, enviar: async () => false }

export function correioSmtp(amb: NodeJS.ProcessEnv): Correio {
  if (!amb.EMAIL_HOST) return semCorreio
  return {
    ligado: true,
    async enviar(to, subject, text) {
      try {
        const { createTransport } = await import('nodemailer')
        await createTransport({
          host: amb.EMAIL_HOST, port: Number(amb.EMAIL_PORT || 587), requireTLS: true,
          connectionTimeout: 15_000,
          auth: { user: amb.EMAIL_HOST_USER, pass: amb.EMAIL_HOST_PASSWORD },
        }).sendMail({ from: amb.DEFAULT_FROM_EMAIL || amb.EMAIL_HOST_USER, to, subject, text })
        return true
      } catch (erro) {
        // O corpo leva link de senha: só o motivo vai para o log.
        console.error(`Falha ao enviar o email "${subject}":`, erro instanceof Error ? erro.message : erro)
        return false
      }
    },
  }
}

export const boasVindas = (nome: string, link: string, site: string) => ({
  assunto: 'Bem-vindo(a) ao Curso Solução!',
  corpo: `Olá, ${nome}!

Sua conta na plataforma do Curso Solução foi criada com este email.

Para criar a sua senha (ou trocar a que você recebeu), acesse:
${link}
(o link vale por 3 dias)

Se o link expirar, peça outro em "Esqueci minha senha":
${site}/senha/esqueci/

Depois é só entrar: ${site}

Bons estudos!
Curso Solução, Olimpíadas de Matemática`,
})

export const trocaDeSenha = (nome: string, link: string) => ({
  assunto: 'Redefinição de senha do Curso Solução',
  corpo: `Olá, ${nome}!

Recebemos um pedido para trocar a senha da sua conta na plataforma do Curso Solução.

Para criar outra senha, acesse:

${link}

Se não foi você, ignore este email. Sua senha continua a mesma.

Curso Solução, Olimpíadas de Matemática`,
})
