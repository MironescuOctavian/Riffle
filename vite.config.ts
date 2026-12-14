import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The export worker splits its code (pdf-lib, fonts), which needs modules.
  worker: { format: 'es' },
})
