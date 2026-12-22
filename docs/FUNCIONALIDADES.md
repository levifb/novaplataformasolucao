# Funcionalidades

Tudo o que a plataforma antiga fazia, levantado lendo o código dela (Django 6.0, pasta `Plataforma Solução`) em 22/12/2026. A última coluna diz onde está o teste de cada item, em `testes/servidor` (arquivo: grupo). Os caminhos principais também são percorridos num navegador, em `testes/navegador`.

Situação: `[x]` pronto, `[ ]` falta.

## Quem é quem

| | Aluno | Professor | Superusuário |
|---|---|---|---|
| Vê aulas, materiais e posts | dos seus níveis | todos | todos |
| Comenta | sim | sim | sim |
| Edita comentário | só o próprio | só o próprio | só o próprio na página; qualquer um no painel |
| Exclui comentário | só o próprio | qualquer um | qualquer um |
| Publica post | não | sim | sim |
| Marca e cancela aula | não | sim | sim |
| Cadastra aula e material (painel) | não | sim | sim |
| Edita ou apaga post (painel) | não | não | sim |
| Cadastra aluno, professor e nível | não | não | sim |

Níveis: 1 (6º e 7º ano), 2 (8º e 9º ano) e 3 (Ensino Médio). Já nascem no banco.

## Conta

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Login por email | contas: login |
| [x] | 10 erros de senha em 15 minutos bloqueiam o IP; um acerto zera a conta | contas: login |
| [x] | "Esqueci minha senha" por email, com a mesma resposta para email que não existe | contas: senha esquecida |
| [x] | Aluno novo recebe boas-vindas com link para criar a senha; sem email configurado, o link aparece para o superusuário mandar | admin: contas |
| [x] | Sessão de 2 semanas, renovada a cada visita | contas: sessão |
| [x] | Toda página exige login | conteudo: portas fechadas |

## Aulas

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Lista da mais nova para a mais antiga, 10 por página | conteudo: aulas |
| [x] | Filtro por nível, quando a pessoa tem mais de um | conteudo: aulas |
| [x] | Busca pelo título, somada ao filtro e mantida na paginação | conteudo: aulas |
| [x] | A lista mostra quem já tem gravação e material resolvido | conteudo: aulas |
| [x] | Gravação do Google Drive dentro da página, com link para abrir no Drive | conteudo: aulas |
| [x] | PDF do material resolvido, ou aviso de que ainda não saiu | conteudo: aulas |
| [x] | Comentários, com identificação de professor | conteudo: comentários |

## Materiais

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Lista com descrição e PDF, 10 por página | conteudo: arquivos; navegador |
| [x] | Filtro por nível e busca em título e descrição | conteudo: arquivos; navegador |

## Calendário

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Mês atual e o seguinte, só com aulas de hoje em diante | agenda: grade |
| [x] | Grade semanal fixa por nível, com rótulo ("Nível 1 avançado") | agenda: grade |
| [x] | Aula avulsa em data específica | agenda: aula avulsa |
| [x] | Aula avulsa sem link usa o Meet do nível | agenda: aula avulsa |
| [x] | Cancelar uma data da grade, com motivo opcional; aparece riscada | agenda: calendário |
| [x] | Desfazer o cancelamento | agenda: calendário |
| [x] | Recesso suspende a grade, mas não as aulas avulsas | agenda: grade |
| [x] | Links do Meet de todos os níveis, para qualquer aluno | agenda: calendário |

## Comunidade

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Posts de um nível ou de todos | conteudo: comunidade |
| [x] | Filtro por nível (posts gerais continuam aparecendo) e busca em título e texto | conteudo: comunidade |
| [x] | Post com imagem e PDF opcionais | conteudo: comunidade |
| [x] | Comentários, que o autor pode desligar | conteudo: comentários |

## Painel de administração

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Alunos e professores em telas separadas | admin: contas |
| [x] | Professor criado no painel já entra com as permissões certas | admin: contas |
| [x] | Horários, avulsas, cancelamentos e recessos editáveis | admin: conteúdo |

## O que mudou de propósito

- Os PDFs e imagens só abrem para quem está logado e tem aquele nível. Antes, bastava ter o link.
- "Hoje" segue o horário de Brasília. Antes, das 21h à meia-noite, o calendário já pulava para o dia seguinte.
- A busca ignora acento e maiúscula. No SQLite, "álgebra" não encontrava "Álgebra".
- O upload confere o conteúdo do arquivo, além da extensão.
- A Administração tem o visual do resto do site e funciona no celular.
- Trocar ou apagar um item apaga também o PDF dele.
- A página inicial abre com a próxima aula e o botão do Meet. Antes era preciso ir ao calendário.
- Os horários e links reais saíram do código. Vêm do banco, pelo painel ou pela importação.

## Para depois

- Perfil assinante: venda, validade do acesso e catálogo gravado. O desenho está em [ARQUITETURA.md](ARQUITETURA.md).
- Aviso por email quando sair gravação ou material novo.
- Aviso de resposta em comentário.
- Listas de problemas com entrega.
- Registro de presença.
