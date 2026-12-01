import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import react from '@astrojs/react'
import { assertSafeBuildOutput } from './build/safe-output.mjs'

export default defineConfig({
  srcDir: './astro',
  publicDir: './astro/public',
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
    plugins: [{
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
