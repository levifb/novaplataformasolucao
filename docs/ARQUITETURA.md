# Arquitetura

Django 6.1 com páginas montadas no servidor, SQLite e um pouco de JavaScript próprio. O htmx troca pedaços da página (busca, filtros, comentários). Não há etapa de build: o que está em `static/` é o que o navegador recebe.

```
config/      settings e urls
nucleo/      níveis, regra de acesso, busca, comentários, entrega de arquivos
contas/      usuários, login, senha, boas-vindas
aulas/       aulas gravadas e materiais
agenda/      grade semanal, avulsas, cancelamentos, recessos
comunidade/  posts
templates/   todas as páginas
static/      css, js, fontes, imagens
e2e/         testes no navegador
```

As dependências vão numa direção: `nucleo` não conhece os outros apps, `contas` conhece `nucleo`, e os apps de conteúdo conhecem os dois. A exceção é a página inicial (em `aulas`), que consulta `agenda` para mostrar a próxima aula.

## Onde fica cada regra

- Quem vê o quê: `nucleo/acesso.py`. As views pedem `Modelo.objects.visiveis_para(usuario)` e não repetem a regra.
- Login obrigatório: `LoginRequiredMiddleware`, do Django. Uma página nova já nasce fechada; para abrir, precisa de `login_not_required`.
- Arquivos: `nucleo/arquivos.py`. Nada em `media/` é servido direto. Em produção, não crie o mapeamento de `/media/` no servidor web.
- Que aulas acontecem em que dia: `agenda/grade.py`. A função `ocorrencias` junta grade, avulsas, cancelamentos e recessos; calendário e página inicial usam a mesma lista.
- Permissões do professor: `contas/signals.py`, reaplicadas a cada `migrate`.

## Os dois perfis

`Usuario.perfil` já existe, com `aluno` e `assinante`. Professor continua sendo quem tem `is_staff`.

| | Aluno do curso | Assinante |
|---|---|---|
| Quem é | assiste às aulas ao vivo toda semana | comprou acesso ao conteúdo gravado |
| Como entra | o curso cadastra | compra e recebe o acesso sozinho |
| Vê | seus níveis, calendário, Meet, comunidade | a definir; nada por enquanto |
| Até quando | enquanto a conta estiver ativa | até a validade da compra |

A coluna `perfil` entrou agora porque mexer no modelo de usuário com alunos reais no banco dá trabalho. O resto espera. Hoje uma conta de assinante consegue entrar, mas só encontra um aviso de que a área ainda não abriu.

O que falta para vender:

1. Um modelo `Assinatura` (usuário, início, validade, identificador do pagamento), num app `assinaturas`.
2. `pode_ver_conteudo` e `niveis_visiveis`, em `nucleo/acesso.py`, passam a consultar a validade.
3. Checkout num gateway (Mercado Pago ou Asaas). Um webhook assinado cria a conta ou estende a validade, e precisa aceitar a mesma notificação duas vezes sem duplicar.
4. Vídeo fora do Google Drive. Quem recebe o link do Drive pode repassar. Panda Video, Vimeo e Bunny Stream restringem por domínio.
5. Decidir se o assinante vê o calendário, o Meet e a comunidade. Palpite: comunidade sim, Meet não.
6. Termos de uso, política de privacidade e regra de cancelamento.
7. Hospedagem que permita chamar a API do gateway. O plano gratuito do PythonAnywhere limita as conexões de saída.

## Limites conhecidos

- O contador de erros de login fica na memória de cada processo. Com um processo só, como no PythonAnywhere gratuito, funciona. Com vários, precisa de um cache compartilhado.
- A busca compara os textos em Python. Vai bem com centenas de itens; com dezenas de milhares, é hora de outro banco.
- A gravação no Drive depende da permissão do arquivo. Quem copiar o link abre fora da plataforma, como na versão antiga.

## Skills usadas

`frontend-design`, `kill-ai-slop`, `web-design-guidelines` e `humanizar`, já instaladas. Também existem pacotes de Django e htmx, como [saaspegasus/django-skills](https://github.com/saaspegasus/django-skills) e [LVTD-LLC/skills](https://github.com/LVTD-LLC/skills). Não foram instalados; leia o conteúdo antes, se quiser usar.
