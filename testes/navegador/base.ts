import { expect, test as cru, type Page } from '@playwright/test'
import { subir } from '../../servidor/local.ts'
import { SENHA_DEMO } from '../../servidor/demo.ts'

type Plataforma = Awaited<ReturnType<typeof subir>> & { url: string }

export const test = cru.extend<{ entrar: (conta?: string) => Promise<void> }, { plataforma: Plataforma }>({
  plataforma: [async ({}, usar, info) => {
    const porta = 8800 + info.parallelIndex
    const p = await subir({ porta, memoria: true })
    await usar({ ...p, url: `http://localhost:${porta}` })
    p.fechar()
  }, { scope: 'worker', timeout: 60_000 }],
  baseURL: async ({ plataforma }, usar) => usar(plataforma.url),
  // Todo teste também falha se a página der erro no console.
  page: async ({ page }, usar) => {
    const problemas: string[] = []
    page.on('pageerror', (e) => problemas.push(String(e)))
    page.on('console', (m) => {
      // O navegador registra sozinho toda resposta 4xx; as esperadas são conferidas em cada teste.
      if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problemas.push(m.text())
    })
    await usar(page)
    expect(problemas).toEqual([])
  },
  entrar: async ({ page }, usar) => usar(async (conta = 'aluno') => {
    await page.goto('/entrar')
    await page.getByLabel('Email').fill(`${conta}@demo.test`)
    await page.getByLabel('Senha').fill(SENHA_DEMO)
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.locator('.topo, .folha:not(.folha-dupla)')).toBeVisible()
  }),
})
export { expect }

export const pdf = (nome = 'lista.pdf') => ({ name: nome, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })

export async function semRolagemLateral(p: Page) {
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(sobra, `rolagem lateral em ${p.url()}`).toBeLessThanOrEqual(0)
}
