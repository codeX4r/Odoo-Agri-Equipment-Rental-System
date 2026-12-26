import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The pages and the API share one address, so the session cookie works without CORS. A host must forward /api too.
const proxy = { '/api': process.env.API_URL ?? 'http://localhost:4000' }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The demo data lives in docs/, outside this folder.
  server: { proxy, fs: { allow: ['.', '../docs/wireframes'] } },
  preview: { proxy },
})
