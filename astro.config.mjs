import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, sep } from 'node:path'
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import { assertSafeBuildOutput } from './build/safe-output.mjs'

export default defineConfig({
  cacheDir: process.env.CMS_BUILD_CACHE_DIR || './.astro/cache',
  srcDir: './astro',
  publicDir: process.env.CMS_PUBLIC_DIR || './astro/public',
  outDir: './dist-astro',
  site: 'https://augustbistro.se',
  output: 'static',
  integrations: [react(), {
    name: 'protect-project-documentation',
    hooks: {
      'astro:config:done': ({ config }) => assertSafeBuildOutput(fileURLToPath(config.outDir)),
    },
  }],
  devToolbar: { enabled: false },
  vite: {
    cacheDir: process.env.CMS_BUILD_CACHE_DIR ? process.env.CMS_BUILD_CACHE_DIR + '/vite' : './.astro/vite-cache',
    define: { 'import.meta.env.PUBLIC_CMS_STORAGE': JSON.stringify('local-git') },
    preview: { proxy: {}, strictPort: true },
    server: {
      headers: { 'X-Frame-Options': 'DENY' },
      // Publishing generated HTML must not reload an open CMS editor.
      watch: { ignored: ['**/dist-astro/**', '**/dist-vite/**', '**/dist-pages/**', '**/.local-cms/**'] },
      proxy: { '/_cms': process.env.CMS_PROXY_TARGET || 'http://127.0.0.1:8787' },
      fs: {
        allow: [fileURLToPath(new URL('.', import.meta.url)), realpathSync(new URL('./node_modules', import.meta.url))],
        deny: ['**/.local-cms/**', '**/.git/**', '**/.env', '**/.env.*', '**/.dev.vars', '**/.dev.vars.*', '**/*.{crt,pem}'],
      },
    },
    plugins: [{
      name: 'block-private-local-files',
      configureServer(server) {
        const allowed = [resolve(fileURLToPath(new URL('.', import.meta.url))), realpathSync(new URL('./node_modules', import.meta.url))]
        server.middlewares.use((request, response, next) => {
          let pathname = (request.url || '').split('?')[0]
          try {
            for (let count = 0; count < 3; count++) {
              const decoded = decodeURIComponent(pathname)
              if (decoded === pathname) break
              pathname = decoded
            }
          } catch {
            response.writeHead(400).end()
            return
          }
          pathname = pathname.split(/[?#]/)[0]
          if (pathname.startsWith('/@fs/')) {
            const target = resolve('/', pathname.slice('/@fs/'.length))
            if (!allowed.some(root => target === root || target.startsWith(root + sep))) {
              response.writeHead(404, { 'Cache-Control': 'no-store' }).end()
              return
            }
          }
          if (/(?:^|[\\/])(?:\.local-cms|\.git|\.env(?:\.[^\\/]*)?|\.dev\.vars(?:\.[^\\/]*)?)(?:[\\/]|$)/i.test(pathname)) {
            response.writeHead(404, { 'Cache-Control': 'no-store' }).end()
            return
          }
          next()
        })
      },
    }, {
      name: 'centralize-home-css-order',
      enforce: 'pre',
      transform(source, id) {
        if (!/\/src\/.*\.jsx$/.test(id)) return
        // home.css imports these unchanged styles in the legacy cascade order.
        // Prevent component imports from moving duplicate sheets later in the build.
        return source.replace(/^import\s+['"][^'"]+\.css['"];?\s*$/gm, '')
      },
    }],
    // Keep the existing global cascade in exactly the original Vite order.
    build: { cssCodeSplit: false },
  },
})
