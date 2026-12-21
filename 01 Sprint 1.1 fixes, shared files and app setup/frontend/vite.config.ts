// Website settings
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // send /api requests to the server on your computer
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: true } },
    // the website's files are spread over the numbered folders
    fs: { allow: ['../..'] },
  },
  // where the finished website is written
  build: { outDir: '../../dist/website', emptyOutDir: true },
})
