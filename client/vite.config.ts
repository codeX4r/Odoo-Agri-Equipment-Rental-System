import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The demo data lives in docs/, outside this folder.
  server: { fs: { allow: ['.', '../docs/wireframes'] } },
})
