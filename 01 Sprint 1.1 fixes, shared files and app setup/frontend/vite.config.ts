// Website settings
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import settings from '../package.json' with { type: 'json' }

export default defineConfig({
  plugins: [react()],
  // the tools are installed in folder 01, so every folder's files use that copy
  resolve: { dedupe: Object.keys(settings.dependencies) },
  server: {
    // send /api requests to the server on your computer
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: true } },
    // the website's files are spread over the numbered folders
    fs: { allow: ['../..'] },
  },
  // where the finished website is written
  build: { outDir: '../dist/website', emptyOutDir: true },
})
