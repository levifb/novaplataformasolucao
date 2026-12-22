import { defineConfig, devices } from '@playwright/test'

// Cada processo de teste sobe a própria plataforma, com banco em memória.
export default defineConfig({
  testDir: 'testes/navegador',
  outputDir: 'node_modules/.cache/playwright',
  fullyParallel: true,
  workers: 6,
  timeout: 30_000,
  use: { locale: 'pt-BR', trace: 'retain-on-failure' },
  projects: [
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    {
      name: 'celular',
      use: { browserName: 'chromium', viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
})
