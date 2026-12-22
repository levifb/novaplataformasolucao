# Arquitetura

Um site em React que conversa com uma API em `/api`, tudo no mesmo endereço e no mesmo repositório.

```
comum/       o que os dois lados usam: tipos, datas, campos da administração
servidor/    API (Hono), regras, banco, arquivos, email
src/         telas (React)
  paginas/     uma por área do site
  pecas/       partes reaproveitadas
  estilos/     CSS puro, sem biblioteca
scripts/     montagem para a Vercel e importação de dados
testes/      servidor (Vitest) e navegador (Playwright)
```

| | No ar | No computador e nos testes |
|---|---|---|
| Banco | Neon (Postgres), São Paulo | PGlite, o Postgres dentro do Node |
| Arquivos | Vercel Blob, privado | pasta `.local/arquivos` |
| Email | SMTP, se configurado | desligado |
| Servidor | uma função na Vercel, `servidor/vercel.ts` | `servidor/local.ts` |

`criarApp`, em `servidor/app.ts`, recebe banco, arquivos, email e relógio prontos. Por isso os testes rodam o servidor de verdade, com outro Postgres embaixo e com a data que quiserem.

## Onde fica cada regra

- Quem vê o quê: `podeVerConteudo` e `niveisDe`, em `servidor/contas.ts`, e a condição `VISIVEL`, em `servidor/app.ts`. Toda consulta de conteúdo passa por ela.
- Login obrigatório: o middleware `portaria`. As rotas declaradas depois dele já nascem fechadas, e um teste falha se alguém criar uma rota sem colocá-la na lista conferida.
- Arquivos: o servidor confere o acesso e devolve um endereço assinado, que abre só aquele arquivo e vence em 10 minutos.
- Envio de arquivo: o navegador manda direto para o Blob, com autorização para um caminho só. Depois o servidor confere tamanho e conteúdo antes de aceitar.
- Que aulas acontecem em que dia: `servidor/grade.ts`. Calendário e página inicial usam a mesma função.
- Administração: `comum/recursos.ts` lista os campos de cada coisa. O formulário e a validação saem dessa lista.
- Banco: `servidor/migracoes.ts`. Para mudar uma tabela, acrescente um item no fim.

## Segurança

A sessão é um código sorteado, num cookie que o JavaScript não lê; o banco guarda só o hash. Vale 14 dias e se renova com o uso. Trocar a senha ou desativar a conta derruba as sessões. Senhas ficam em scrypt. As que vieram do Django são aceitas e convertidas no primeiro login.

Dez erros de senha em 15 minutos bloqueiam o IP. Pedidos de outro site são recusados pelo cabeçalho `Origin`. Os cabeçalhos de proteção estão em `servidor/cabecalhos.ts`.

## Os dois perfis

`usuario.perfil` já existe, com `aluno` e `assinante`. Professor é quem tem `professor`; superusuário, `admin`.

| | Aluno do curso | Assinante |
|---|---|---|
| Quem é | assiste às aulas ao vivo toda semana | comprou acesso ao conteúdo gravado |
| Como entra | o curso cadastra | compra e recebe o acesso sozinho |
| Vê | seus níveis, calendário, Meet, comunidade | a definir; nada por enquanto |
| Até quando | enquanto a conta estiver ativa | até a validade da compra |

Hoje uma conta de assinante consegue entrar, mas só encontra um aviso de que a área ainda não abriu.

O que falta para vender:

1. Uma tabela `assinatura` (usuário, início, validade, identificador do pagamento).
2. `podeVerConteudo` e `niveisDe` passam a consultar a validade.
3. Checkout num gateway (Mercado Pago ou Asaas). Um webhook assinado cria a conta ou estende a validade, e precisa aceitar a mesma notificação duas vezes sem duplicar.
4. Vídeo fora do Google Drive. Quem recebe o link do Drive pode repassar. Panda Video, Vimeo e Bunny Stream restringem por domínio.
5. Decidir se o assinante vê o calendário, o Meet e a comunidade. Palpite: comunidade sim, Meet não.
6. Termos de uso, política de privacidade e regra de cancelamento.
7. Plano pago na Vercel, que o uso comercial exige.

## Limites conhecidos

- O banco gratuito do Neon dorme sem uso, e a primeira visita depois disso demora um pouco mais.
- A busca lê a tabela inteira. Vai bem com milhares de itens; acima disso, crie um índice de texto.
- A gravação no Drive depende da permissão do arquivo. Quem copiar o link abre fora da plataforma, como na versão antiga.
- Quem recebe o endereço assinado de um PDF consegue abri-lo até ele vencer.
- Dois navegadores salvando o mesmo item na Administração: vale o último.
