import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      host: true,
      port: parseInt(env.PORT) || 5173,
      allowedHosts: true,
      proxy: {
        '/api': {
          target: env.API_TARGET || 'http://localhost:3000',
          changeOrigin: true,
        }
      }
    }
  }
})
