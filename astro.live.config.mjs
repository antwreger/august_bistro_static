// Local view that renders the public pages from Supabase on every request.
// Separate from astro.config.mjs so the static and beta builds are unaffected.
// No deployment adapter yet: run with `npm run dev:public`, not `astro build`.
import { defineConfig } from 'astro/config'
import base from './astro.config.mjs'

export default defineConfig({
  ...base,
  output: 'server',
  integrations: [...base.integrations, {
    name: 'august-published-content',
    hooks: {
      'astro:config:setup': ({ addMiddleware, injectRoute }) => {
        addMiddleware({ entrypoint: new URL('./astro/live/middleware.js', import.meta.url), order: 'pre' })
        injectRoute({ pattern: '/images/cms/[name]', entrypoint: './astro/live/image.js' })
      },
    },
  }],
  vite: {
    ...base.vite,
    define: { ...base.vite.define, 'import.meta.env.PUBLIC_CONTENT_SOURCE': JSON.stringify('supabase') },
  },
})
