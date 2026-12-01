import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { assertSafeBuildOutput } from './build/safe-output.mjs'

// GitHub Pages has no server-side rewrite, so a hard refresh on a
// client-side route (e.g. /dryck) 404s. The standard workaround
// (https://github.com/rafgraph/spa-github-pages) is a 404.html that
// redirects to index.html with the intended path encoded in the
// query string; index.html then decodes it (see index.html). This
// only matters for the pages build — the real production build in
// docs/ is served by Apache via .htaccess, which already rewrites
// unknown paths to index.html.
function githubPagesSpaFallback() {
  let outputDirectory = ''
  return {
    configResolved(config: { root: string; build: { outDir: string } }) {
      outputDirectory = resolve(config.root, config.build.outDir)
    },
    name: 'github-pages-spa-fallback',
    apply: 'build' as const,
    closeBundle() {
      writeFileSync(
        resolve(outputDirectory, '404.html'),
        `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Redirecting…</title>
    <script>
      // pathSegmentsToKeep = 1 to preserve the /August-2.0/ repo path.
      var pathSegmentsToKeep = 1
      var l = window.location
      l.replace(
        l.protocol +
          '//' +
          l.hostname +
          (l.port ? ':' + l.port : '') +
          l.pathname
            .split('/')
            .slice(0, 1 + pathSegmentsToKeep)
            .join('/') +
          '/?/' +
          l.pathname
            .slice(1)
            .split('/')
            .slice(pathSegmentsToKeep)
            .join('/')
            .replace(/&/g, '~and~') +
          (l.search ? '&' + l.search.slice(1).replace(/&/g, '~and~') : '') +
          l.hash
      )
    </script>
  </head>
  <body></body>
</html>
`
      )
    },
  }
}

// 'pages' mode builds a standalone device-preview bundle for GitHub
// Pages (served from /August-2.0/, not the domain root) into its own
// output dir. Both modes keep docs/ untouched; standard builds use dist-vite/.
export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode !== 'pages') {
    const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
    let apiUrl: URL
    try { apiUrl = new URL(env.VITE_API_URL || '') } catch {
      throw new Error('Production build requires VITE_API_URL. Configure .env.production first.')
    }
    if (apiUrl.protocol !== 'https:') throw new Error('Production VITE_API_URL must use HTTPS.')
    if (!env.VITE_TENANT_SLUG || /your[_-]|replace-with/.test(env.VITE_TENANT_SLUG)) {
      throw new Error('Production build requires the actual VITE_TENANT_SLUG.')
    }
    if (env.VITE_USE_MOCK_DATA === 'true') throw new Error('Production builds must not use mock data.')
  }
  return ({
  plugins: [react(), { name: 'protect-project-documentation', configResolved(config) {
    if (config.command === 'build') assertSafeBuildOutput(resolve(config.root, config.build.outDir))
  } }, mode === 'pages' && githubPagesSpaFallback()],
  base: mode === 'pages' ? '/August-2.0/' : '/',
  server: { fs: { deny: ['**/.env', '**/.env.*', '**/*.{crt,pem}', '**/.git/**', '**/.local-cms/**', '**/.dev.vars', '**/.dev.vars.*'] } },
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'dist-vite',
    emptyOutDir: true,
  },
})
})
