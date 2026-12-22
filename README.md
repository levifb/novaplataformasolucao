# Plataforma Curso Solução

Site do Curso Solução, de preparação para olimpíadas de matemática. Alunos encontram ali a próxima aula ao vivo, as gravações, os materiais em PDF, o calendário e os avisos dos professores.

No ar em https://plataforma-solucao.vercel.app

React, TypeScript e Vite na tela; uma API em TypeScript (Hono) com Postgres atrás. Refeita do zero em dezembro de 2026, a partir da [versão anterior](https://github.com/levifb/plataformasolucao).

- [O que ela faz](docs/FUNCIONALIDADES.md)
- [Como o código está organizado](docs/ARQUITETURA.md), com o plano para vender acesso a quem não é aluno
- [Design](docs/DESIGN.md)

## Rodar no computador

Precisa do Node 24. Não precisa de conta em serviço nenhum: o banco roda dentro do próprio Node.

```bash
npm install
npm start
```

Abra http://localhost:8787. Na primeira vez, o banco nasce com contas e conteúdo inventados: `aluno`, `dois-niveis`, `assinante`, `professor` e `admin`, todos `@demo.test`, com a senha `solucao-demo`. Tudo fica na pasta `.local/`; apague a pasta para recomeçar.

Para mexer nas telas e ver a mudança na hora, use dois terminais: `npm run servidor` e `npm run dev`. O endereço passa a ser http://localhost:5173.

## Uso no dia a dia

O professor entra com a própria conta e usa os botões de cada página. O resto fica em Administração. Alunos, professores, níveis e a edição de posts só aparecem para superusuários.

Ao cadastrar um aluno, a plataforma manda um email com o link para criar a senha. Enquanto o envio de email não estiver configurado, o link aparece na tela para o superusuário copiar e mandar. "Gerar link para criar outra senha", na página de cada pessoa, resolve o caso de quem esqueceu.

## Testes

```bash
npx playwright install chromium   # só na primeira vez

npm test                          # tudo
npm run teste:servidor            # regras e acesso
npm run teste:navegador           # telas, em computador e celular
```

Rode tudo antes de cada push: o que entra no `main` vai para o ar.

## Publicar

Cada push no `main` publica na Vercel (projeto `plataforma-solucao`). A montagem aplica as migrações do banco e só depois a versão nova entra no ar. Se a montagem falhar, continua valendo a anterior.

O banco é o Neon e os arquivos ficam no Vercel Blob, em modo privado, os dois ligados ao projeto pela aba Storage. As variáveis estão explicadas em [.env.exemplo](.env.exemplo).

O plano gratuito da Vercel não permite uso comercial. Antes de cobrar pela plataforma, passe para o Pro.

### Trazer os dados da plataforma antiga

Com o `.env.local` preenchido (`vercel env pull .env.local`) e uma pasta com `db.sqlite3` e `media/`:

```bash
npm run importar -- "C:/caminho/da/pasta"
```

Só funciona com o banco vazio. Com `--substituir` no fim, apaga tudo o que está no ar e põe os dados da pasta no lugar. Senhas e ids continuam os mesmos e ninguém recebe email.

O repositório é público. Links do Meet, dados de alunos, bancos e PDFs não podem entrar nele.
