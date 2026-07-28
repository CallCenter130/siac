import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const upstream = String(env.ATUS_UPSTREAM_URL || '').trim()

  let atusProxy: Record<string, object> | undefined
  if (upstream) {
    try {
      const u = new URL(upstream)
      atusProxy = {
        '/api/atus': {
          target: `${u.protocol}//${u.host}`,
          changeOrigin: true,
          secure: true,
          followRedirects: true,
          rewrite: (p: string) => {
            const q = p.includes('?') ? p.slice(p.indexOf('?')) : ''
            return `${u.pathname}${q}`
          },
        },
      }
    } catch {
      atusProxy = undefined
    }
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      proxy: atusProxy,
    },
  }
})
