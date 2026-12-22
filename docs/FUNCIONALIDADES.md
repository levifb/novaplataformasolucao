# Funcionalidades

Tudo o que a plataforma antiga fazia, levantado lendo o código dela (Django 6.0, pasta `Plataforma Solução`) em 22/12/2026. A última coluna diz qual teste confere o item na versão nova.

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
| [x] | Login por email | `contas.tests.LoginTests` |
| [x] | 10 erros de senha em 15 minutos bloqueiam o IP; um acerto zera a conta | `contas.tests.LoginTests` |
| [x] | "Esqueci minha senha" por email, com a mesma resposta para email que não existe | `contas.tests.SenhaTests` |
| [x] | Aluno novo recebe boas-vindas com link para criar a senha; professor não recebe | `contas.tests.BoasVindasTests` |
| [x] | Sessão de 2 semanas, renovada a cada visita | configuração |
| [x] | Toda página exige login | `nucleo.tests.PortasFechadasTests` |

## Aulas

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Lista da mais nova para a mais antiga, 10 por página | `aulas.tests.ListaTests` |
| [x] | Filtro por nível, quando a pessoa tem mais de um | `aulas.tests.ListaTests` |
| [x] | Busca pelo título, somada ao filtro e mantida na paginação | `aulas.tests.ListaTests` |
| [x] | A lista mostra quem já tem gravação e material resolvido | `aulas.tests.ListaTests` |
| [x] | Gravação do Google Drive dentro da página, com link para abrir no Drive | `aulas.tests.AulaTests` |
| [x] | PDF do material resolvido, ou aviso de que ainda não saiu | `aulas.tests.AulaTests` |
| [x] | Comentários, com identificação de professor | `aulas.tests.ComentarioTests` |

## Materiais

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Lista com descrição e PDF, 10 por página | `aulas.tests.MateriaisTests` |
| [x] | Filtro por nível e busca em título e descrição | `aulas.tests.MateriaisTests` |

## Calendário

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Mês atual e o seguinte, só com aulas de hoje em diante | `agenda.tests.GradeTests` |
| [x] | Grade semanal fixa por nível, com rótulo ("Nível 1 avançado") | `agenda.tests.GradeTests` |
| [x] | Aula avulsa em data específica | `agenda.tests.NovaAulaTests` |
| [x] | Aula avulsa sem link usa o Meet do nível | `agenda.tests.NovaAulaTests` |
| [x] | Cancelar uma data da grade, com motivo opcional; aparece riscada | `agenda.tests.CancelamentoTests` |
| [x] | Desfazer o cancelamento | `agenda.tests.CancelamentoTests` |
| [x] | Recesso suspende a grade, mas não as aulas avulsas | `agenda.tests.GradeTests` |
| [x] | Links do Meet de todos os níveis, para qualquer aluno | `agenda.tests.CalendarioTests` |

## Comunidade

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Posts de um nível ou de todos | `comunidade.tests.ListaTests` |
| [x] | Filtro por nível (posts gerais continuam aparecendo) e busca em título e texto | `comunidade.tests.ListaTests` |
| [x] | Post com imagem e PDF opcionais | `comunidade.tests.PublicarTests` |
| [x] | Comentários, que o autor pode desligar | `comunidade.tests.ComentarioTests` |

## Painel de administração

| | Funcionalidade | Teste |
|---|---|---|
| [x] | Alunos e professores em telas separadas | `contas.tests.PainelTests` |
| [x] | Professor criado no painel já entra no grupo com as permissões certas | `contas.tests.PainelTests` |
| [x] | Horários, avulsas, cancelamentos e recessos editáveis | `contas.tests.PainelTests` |

## O que mudou de propósito

- Os PDFs e imagens só abrem para quem está logado e tem aquele nível. Antes, bastava ter o link.
- "Hoje" segue o horário de Brasília. Antes, das 21h à meia-noite, o calendário já pulava para o dia seguinte.
- A busca ignora acento e maiúscula. No SQLite, "álgebra" não encontrava "Álgebra".
- O upload confere o conteúdo do arquivo, além da extensão.
- Com `DEBUG=False`, o site não sobe sem `SECRET_KEY`.
- A página inicial abre com a próxima aula e o botão do Meet. Antes era preciso ir ao calendário.
- Os horários e links reais saíram do código. Vêm do banco, pelo painel ou pela importação.

## Para depois

- Perfil assinante: venda, validade do acesso e catálogo gravado. O desenho está em [ARQUITETURA.md](ARQUITETURA.md).
- Aviso por email quando sair gravação ou material novo.
- Aviso de resposta em comentário.
- Listas de problemas com entrega.
- Registro de presença.
