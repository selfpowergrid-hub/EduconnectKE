import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import offline from './tools/offline/plugin.js'
import schoolComputer from './tools/school-computer/plugin.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [schoolComputer(), react(), offline()],
})
