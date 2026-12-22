import { expect, pdf, semRolagemLateral, test } from './base.ts'

test('troca de perfil na entrada', async ({ page: p }) => {
  await p.goto('/entrar')
  await p.getByRole('link', { name: 'Quero assinar' }).click()
  await expect(p.getByText('As assinaturas ainda não abriram.')).toBeVisible()
  await expect(p.getByLabel('Email')).toBeHidden()
  await expect(p).toHaveURL(/perfil=assinante/)
  await p.getByRole('link', { name: 'Sou aluno' }).click()
  await expect(p.getByLabel('Email')).toBeVisible()

  // A faixa anda sempre para o mesmo lado: ida e volta somam uma volta inteira.
  const faixa = p.locator('.infinito-corre')
  await expect(faixa).toHaveCSS('stroke-dashoffset', '-154.5px')
  await p.getByRole('link', { name: 'Sou aluno' }).click()
  await p.waitForTimeout(200)
  await expect(faixa).toHaveCSS('stroke-dashoffset', '-154.5px')
})

test('login errado avisa, e o certo leva à página pedida', async ({ page: p }) => {
  await p.goto('/materiais/')
  await expect(p).toHaveURL(/entrar\?next=%2Fmateriais/)
  await p.getByLabel('Email').fill('aluno@demo.test')
  await p.getByLabel('Senha').fill('errada')
  await p.getByRole('button', { name: 'Entrar' }).click()
  await expect(p.getByRole('alert')).toHaveText('Email ou senha incorretos.')
  await p.getByLabel('Senha').fill('solucao-demo')
  await p.getByRole('button', { name: 'Entrar' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Materiais')
})

test('o endereço de volta não leva para outro site', async ({ page: p, entrar }) => {
  await entrar()
  for (const fora of ['https://mal.example/', '//mal.example', '/.//mal.example', '/\\mal.example', 'javascript:alert(1)']) {
    await p.goto(`/entrar?next=${encodeURIComponent(fora)}`)
    await expect(p.locator('.ola')).toBeVisible()
    expect(new URL(p.url()).pathname, fora).toBe('/')
  }
})

test('assinante vê só o aviso', async ({ page: p, entrar }) => {
  await entrar('assinante')
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('A área de assinantes ainda não abriu')
  await p.getByRole('button', { name: 'Sair' }).click()
  await expect(p.getByLabel('Email')).toBeVisible()
})

test('filtra e busca sem recarregar', async ({ page: p, entrar }) => {
  await entrar('professor')
  await p.getByRole('radio', { name: 'Nível 3' }).click()
  await expect(p.locator('.linha').first()).toBeVisible()
  await expect(p.locator('.lista')).not.toContainText('Congruências')
  await expect(p).toHaveURL(/\/\?nivel=3$/)
  await p.waitForTimeout(700)
  const alvo = await p.locator('.segmentos label').nth(3).boundingBox()
  expect((await p.locator('.marcador').boundingBox())!.x).toBeCloseTo(alvo!.x, 0)

  await p.getByRole('searchbox').fill('inversao')
  await expect(p.locator('.linha')).toHaveCount(1)
  await expect(p.locator('.linha')).toContainText('Inversão')
  await p.getByRole('searchbox').fill('zzz')
  await expect(p.locator('.lista')).toContainText('Nenhuma aula com "zzz"')
  await p.getByRole('link', { name: 'Aulas', exact: true }).click()
  await expect(p.getByRole('searchbox')).toHaveValue('')
  await expect(p.locator('.linha')).toHaveCount(10)
  await p.getByRole('link', { name: 'Próxima' }).click()
  await expect(p.getByText('Página 2 de 2')).toBeVisible()
  await p.goBack()
  await expect(p.getByText('Página 1 de 2')).toBeVisible()
})

test('comenta, edita e exclui', async ({ page: p, entrar }) => {
  await entrar()
  await p.getByRole('link', { name: 'Contagem dupla' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Contagem dupla')
  const campo = p.getByLabel('Ficou com dúvida em alguma passagem?')
  await campo.fill('Entendi, obrigada!')
  await p.getByRole('button', { name: 'Comentar' }).click()
  const meu = p.locator('.comentario')
  await expect(meu).toContainText('Entendi, obrigada!')
  await expect(p.locator('#avisos')).toContainText('Comentário enviado.')
  await expect(campo).toHaveValue('')

  await meu.getByRole('button', { name: 'Editar' }).click()
  await expect(p.getByLabel('Texto do comentário')).toBeFocused()
  await p.getByLabel('Texto do comentário').fill('Agora entendi.')
  await p.getByRole('button', { name: 'Salvar' }).click()
  await expect(meu).toContainText('Agora entendi.')

  await meu.getByRole('button', { name: 'Excluir' }).click()
  await p.getByRole('button', { name: 'Voltar' }).click()
  await expect(meu).toHaveCount(1)
  await meu.getByRole('button', { name: 'Excluir' }).click()
  await p.locator('.confirmar').getByRole('button', { name: 'Excluir' }).click()
  await expect(meu).toHaveCount(0)
})

test('o calendário desliza e abre o dia', async ({ page: p, entrar }) => {
  await entrar()
  await p.getByRole('link', { name: 'Calendário' }).click()
  const meses = p.locator('.cal .segmentos a')
  await meses.nth(1).click()
  await expect(meses.nth(1)).toHaveAttribute('aria-current', 'true')
  await expect(meses.nth(0)).not.toHaveAttribute('aria-current')
  await p.locator('.meses > section').nth(1).locator('td > a').first().click()
  const painel = p.locator('.painel')
  await expect(painel).toBeVisible()
  await expect(painel.locator('.agenda-hora').first()).toBeVisible()
  await expect(painel.getByRole('button', { name: 'Cancelar' })).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(painel).toBeHidden()
})

test('a faixa de dias leva ao dia no calendário', async ({ page: p, entrar }) => {
  await entrar()
  await p.locator('.faixa a').nth(2).click()
  await expect(p.locator('.agenda-dia.alvo')).toBeInViewport()
})

test('professor marca, cancela e desfaz', async ({ page: p, entrar }) => {
  await entrar('professor')
  await p.getByRole('link', { name: 'Calendário' }).click()
  await p.getByRole('button', { name: 'Nova aula' }).click()
  const painel = p.locator('.painel')
  await painel.getByLabel('Nível').selectOption('Nível 3')
  await painel.getByLabel('Data').fill('2030-01-10')
  await painel.getByLabel('Início').fill('10:00')
  await painel.getByLabel('Fim').fill('09:00')
  await painel.getByRole('button', { name: 'Cadastrar aula' }).click()
  await expect(painel).toContainText('depois do horário de início')
  await expect(painel.getByLabel('Fim')).toBeFocused()
  await painel.getByLabel('Fim').fill('11:00')
  await painel.getByRole('button', { name: 'Cadastrar aula' }).click()
  await expect(p.locator('#avisos')).toContainText('Aula cadastrada')
  await expect(painel).toBeHidden()

  const canceladas = p.locator('.cancelamentos li')
  await expect(canceladas).toHaveCount(1)
  await p.locator('.agenda').getByRole('button', { name: 'Cancelar', exact: true }).first().click()
  await painel.getByLabel('Motivo').fill('feriado')
  await painel.getByRole('button', { name: 'Cancelar esta aula' }).click()
  await expect(canceladas).toHaveCount(2)
  await canceladas.filter({ hasText: 'feriado' }).getByRole('button', { name: 'Desfazer' }).click()
  await expect(p.locator('#avisos')).toContainText('voltou ao calendário')
  await expect(canceladas).toHaveCount(1)
})

test('professor publica post com anexo', async ({ page: p, entrar }) => {
  await entrar('professor')
  await p.goto('/comunidade/novo')
  await p.getByLabel('Título').fill('Lista de férias')
  await p.getByLabel('Texto').fill('Bom descanso.')
  await p.locator('input[type=file]').nth(1).setInputFiles(pdf('ferias.pdf'))
  await expect(p.getByText('ferias.pdf')).toBeVisible()
  await p.getByRole('button', { name: 'Publicar' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Lista de férias')
  const link = await p.getByRole('link', { name: 'Abrir anexo' }).getAttribute('href')
  const r = await p.request.get(link!)
  expect(r.headers()['content-type']).toBe('application/pdf')
})

test('professor cadastra, troca e apaga um material', async ({ page: p, entrar }, info) => {
  const titulo = `Apostila ${info.project.name}`
  await entrar('professor')
  await p.getByRole('link', { name: 'Administração' }).click()
  await expect(p.getByRole('link', { name: 'Alunos' })).toHaveCount(0)
  await p.locator('.admin-grupo').getByRole('link', { name: 'Materiais', exact: true }).click()
  await p.getByRole('link', { name: 'Novo material' }).click()
  await p.getByLabel('Título').fill(titulo)
  await p.getByLabel('Nível').selectOption('Nível 2')
  await p.locator('input[type=file]').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nada') })
  await expect(p.getByRole('alert')).toBeVisible()
  await p.locator('input[type=file]').setInputFiles(pdf())
  await expect(p.getByText('lista.pdf')).toBeVisible()
  await p.getByRole('button', { name: 'Salvar material' }).click()
  await p.getByRole('link', { name: titulo }).click()
  await expect(p.getByLabel('Título')).toHaveValue(titulo)
  await p.getByLabel('Título').fill(`${titulo} nova`)
  await p.getByRole('button', { name: 'Salvar material' }).click()
  await p.getByRole('link', { name: `${titulo} nova` }).click()
  await p.getByRole('button', { name: 'Apagar' }).click()
  await p.locator('.confirmar').getByRole('button', { name: 'Apagar' }).click()
  await expect(p.locator('#avisos')).toContainText('Apagado.')
  await expect(p.getByRole('link', { name: titulo })).toHaveCount(0)
})

test('aluno novo cria a senha pelo link e entra', async ({ page: p, entrar, browser, plataforma }, info) => {
  const email = `nova-${info.project.name}@demo.test`
  await entrar('admin')
  await p.goto('/admin/alunos/novo')
  await p.getByLabel('Nome', { exact: true }).fill('Nina')
  await p.getByLabel('Email').fill(email)
  await p.getByLabel('Nível 1').check()
  await p.getByRole('button', { name: 'Salvar aluno' }).click()
  const link = await p.getByLabel('Link para criar a senha').inputValue()

  const outro = await browser.newPage({ baseURL: plataforma.url })
  await outro.goto(new URL(link).pathname)
  await outro.getByLabel('Nova senha', { exact: true }).fill('Polinomio#26')
  await outro.getByLabel('Nova senha, de novo').fill('Polinomio#27')
  await outro.getByRole('button', { name: 'Salvar senha' }).click()
  await expect(outro.getByRole('alert')).toHaveText('As duas senhas não são iguais.')
  await outro.getByLabel('Nova senha, de novo').fill('Polinomio#26')
  await outro.getByRole('button', { name: 'Salvar senha' }).click()
  await outro.getByRole('link', { name: 'Entrar' }).click()
  await outro.getByLabel('Email').fill(email)
  await outro.getByLabel('Senha').fill('Polinomio#26')
  await outro.getByRole('button', { name: 'Entrar' }).click()
  await expect(outro.locator('.ola')).toHaveText('Olá, Nina')
  await outro.goto(new URL(link).pathname)
  await expect(outro.getByRole('heading', { level: 1 })).toHaveText('Este link não vale mais')
  await outro.close()
})

test('sem email ligado, a senha esquecida manda falar com o professor', async ({ page: p }) => {
  await p.goto('/entrar')
  await p.getByRole('link', { name: 'Esqueci minha senha' }).click()
  await p.getByLabel('Email').fill('aluno@demo.test')
  await p.getByRole('button', { name: 'Receber link' }).click()
  await expect(p.getByRole('heading', { level: 1 })).toHaveText('Peça o link ao professor')
})

test('sessão vencida leva ao login', async ({ page: p, entrar, context }) => {
  await entrar('professor')
  await context.clearCookies()
  await p.getByRole('searchbox').fill('grafos')
  await expect(p).toHaveURL(/\/entrar/)
})

test('página que não existe e aula de outro nível', async ({ page: p, entrar }) => {
  await entrar()
  for (const url of ['/nada', '/aula/1', '/comunidade/post/9999', '/admin']) {
    await p.goto(url)
    await expect(p.getByRole('heading', { level: 1 })).toHaveText('Página não encontrada')
  }
})

test('clique logo depois de trocar de página', async ({ page: p, entrar }) => {
  await entrar('professor')
  await p.locator('.linha').first().click()
  await expect(p.getByRole('heading', { level: 1 })).toBeVisible()
  await p.getByRole('link', { name: 'Todas as aulas' }).click()
  await p.waitForURL('**/')
  const caixa = await p.locator('.segmentos label').nth(2).boundingBox()
  await p.mouse.click(caixa!.x + 20, caixa!.y + 20)
  await expect(p.getByRole('radio', { name: 'Nível 2' })).toBeChecked({ timeout: 300 })
})

test('nada estoura a largura, nem em 320 px', async ({ page: p, entrar }) => {
  await entrar('admin')
  const tela = p.viewportSize()!
  const paginas = ['/', '/aula/6', '/calendario', '/materiais', '/comunidade', '/comunidade/post/1', '/comunidade/novo',
    '/admin', '/admin/horarios', '/admin/alunos/1', '/admin/materiais/novo', '/admin/extras/novo']
  for (const url of paginas) {
    await p.goto(url)
    await expect(p.locator('main h1')).toBeVisible()
    await expect(p.locator('.carregando-curva')).toHaveCount(0)
    await semRolagemLateral(p)
    await p.setViewportSize({ width: 320, height: 568 })
    await semRolagemLateral(p)
    await p.setViewportSize(tela)
  }
})

test('puxar o painel para baixo fecha', async ({ page: p, entrar }, info) => {
  test.skip(info.project.name !== 'celular', 'só no celular')
  await entrar()
  await p.goto('/calendario')
  await p.locator('.cal .segmentos a').nth(1).click()
  await p.locator('.meses > section').nth(1).locator('td > a').first().click()
  await p.waitForTimeout(500)
  const caixa = (await p.locator('.painel-puxador').boundingBox())!
  const [x, y] = [caixa.x + caixa.width / 2, caixa.y + 12]
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x, y + 200, { steps: 8 })
  await p.mouse.up()
  await expect(p.locator('.painel')).toBeHidden()
})
