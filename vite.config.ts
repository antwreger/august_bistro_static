import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/august_bistro_react/', // repo name
  plugins: [react()],
  build: {
    outDir: 'docs',
    emptyOutDir: true,
  },
})