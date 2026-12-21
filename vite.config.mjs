import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync } from 'node:fs'

export default defineConfig({
  plugins: [react(),{ name:'pdf-cmaps',writeBundle(){cpSync('node_modules/pdfjs-dist/cmaps','dist/cmaps',{recursive:true})} }],
  server: {
    host: '127.0.0.1', port: 18692, strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:18691', changeOrigin: true } }
  }
})
