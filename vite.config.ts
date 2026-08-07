import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 'pages' mode builds a standalone device-preview bundle for GitHub
// Pages (served from /August-2.0/, not the domain root) into its own
// output dir, so it never touches docs/ — the real, git-tracked
// production build that Inleed FTP deploys from.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'pages' ? '/August-2.0/' : '/',
  build: {
    outDir: mode === 'pages' ? 'dist-pages' : 'docs',
    emptyOutDir: true,
  },
}))
