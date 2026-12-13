import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import tailwindcss from '@tailwindcss/vite'

// Keep the Start server and router plugins out of the component sandbox.
export default defineConfig({
  plugins: [svgr(), react(), tailwindcss()],
  optimizeDeps: { include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'] },
})
