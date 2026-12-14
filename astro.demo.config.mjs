// Cloudflare Workers build of the live Supabase view, for the protected demo.
import { defineConfig } from 'astro/config'
import cloudflare from '@astrojs/cloudflare'
import { fileURLToPath } from 'node:url'
import live from './astro.live.config.mjs'

// Build the administration pages for the Supabase CMS.
process.env.CMS_SUPABASE = '1'

const sanitizer = fileURLToPath(new URL('./astro/live/sanitizeHtml.worker.mjs', import.meta.url))

export default defineConfig({
  ...live,
  outDir: './dist-demo',
  session: false,
  adapter: cloudflare({ configPath: './wrangler.demo.jsonc', imageService: 'passthrough', prerenderEnvironment: 'node' }),
  vite: {
    ...live.vite,
    plugins: [...live.vite.plugins, {
      // DOMPurify needs a DOM. Swap the sanitizer on the server only; the browser keeps it.
      name: 'worker-sanitizer',
      enforce: 'pre',
      resolveId(source) {
        if (this.environment?.name !== 'client' && /\/sanitizeHtml(\.js)?$/.test(source)) return sanitizer
      },
    }],
  },
})
