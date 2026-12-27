import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// base './' so the static build works on GitHub Pages under /<repo>/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
