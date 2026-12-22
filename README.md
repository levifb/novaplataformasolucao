# Plataforma Curso Solução

Site do Curso Solução, de preparação para olimpíadas de matemática. Alunos encontram ali a próxima aula ao vivo, as gravações, os materiais em PDF, o calendário e os avisos dos professores.

Refeita do zero em dezembro de 2026, a partir da [versão anterior](https://github.com/levifb/plataformasolucao).

- [O que ela faz](docs/FUNCIONALIDADES.md)
- [Como o código está organizado](docs/ARQUITETURA.md), com o plano para vender acesso a quem não é aluno
- [Design](docs/DESIGN.md)

## Rodar no computador

Precisa de Python 3.12 ou mais novo.

```bash
python -m venv .venv
.venv\Scripts\activate          # no Linux ou Mac: source .venv/bin/activate
pip install -r requirements.txt
copy .env.exemplo .env          # no Linux ou Mac: cp
python manage.py migrate
```

Depois escolha um dos dois:

```bash
# dados inventados, para mexer à vontade
python manage.py criar_demo

# ou os dados da plataforma antiga (pasta com db.sqlite3 e media/)
python manage.py importar_legado "../Plataforma Solução"
```

E suba o site em http://127.0.0.1:8000:

```bash
python manage.py runserver
```

O `criar_demo` mostra no terminal as contas criadas e a senha. A importação mantém as senhas antigas, não envia email e pode ser repetida sem duplicar nada. Para começar com o banco vazio, crie sua conta com `python manage.py createsuperuser`.

## Uso no dia a dia

O professor entra com a própria conta e usa os botões de cada página. "Nova aula" e "Novo material" abrem o painel de administração; aula no calendário, cancelamento e post são feitos no próprio site.

Alunos, professores, níveis e a edição de posts ficam em Administração, só para superusuários. O aluno cadastrado recebe um email com o link para criar a senha.

## Testes

```bash
pip install -r requirements-dev.txt
python -m playwright install chromium

python manage.py test           # servidor, alguns segundos
python manage.py test e2e       # navegador, tela de computador e de celular
sh e2e/rodar.sh                 # tudo, em paralelo
```

O GitHub roda tudo a cada push.

## Publicar no PythonAnywhere

1. Clone o repositório num console Bash e instale: `pip3.13 install --user -r requirements.txt`.
2. Copie `.env.exemplo` para `.env` e preencha o bloco de produção, com `DEBUG=False`. Sem `SECRET_KEY`, o site não sobe.
3. Rode `python3.13 manage.py migrate` e `python3.13 manage.py collectstatic --noinput`.
4. Na aba Web, crie o app com configuração manual e deixe o arquivo WSGI assim:

   ```python
   import sys
   sys.path.insert(0, '/home/SEUUSUARIO/novaplataformasolucao')
   from config.wsgi import application
   ```

5. Em Static files, aponte `/static/` para a pasta `staticfiles`. Não crie um mapeamento para `media`: os PDFs passariam a abrir sem login.
6. Ligue "Force HTTPS" e recarregue.

Se já houver uma versão antiga no servidor, copie o `db.sqlite3` e a pasta `media/` dela antes de qualquer coisa e traga os dados com `importar_legado`.

Para atualizar: `git pull`, `migrate`, `collectstatic` e recarregar. Copie o `db.sqlite3` antes de migrar.

O `.env`, o banco e a pasta `media/` ficam fora do git. O repositório é público, então links do Meet e dados de alunos não podem entrar no código.
