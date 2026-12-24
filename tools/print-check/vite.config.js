import process from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))

// Made-up settings. The project's own .env is never read here, so the sample
// school cannot know where the real database is.
process.env.VITE_SUPABASE_URL = 'https://sample.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'sample'

export default defineConfig({
  root: here,
  envDir: here,
  publicDir: '../../public',
  cacheDir: '../../node_modules/.vite-print-check',
  plugins: [react()],
  server: { port: 5199, fs: { allow: ['../..'] } },
})
