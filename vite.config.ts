import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { aiHelper } from './server/ask'

export default defineConfig({
  plugins: [react(), aiHelper()],
  server: { port: 5173, strictPort: true },
})
