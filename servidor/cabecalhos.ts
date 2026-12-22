/** Vão em todas as páginas, na Vercel e no computador. */
export const CABECALHOS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' https://*.private.blob.vercel-storage.com",
    // O PDF vai do navegador direto para o armazenamento da Vercel.
    "connect-src 'self' https://vercel.com",
    'frame-src https://drive.google.com',
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '),
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}
