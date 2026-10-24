import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/**
 * `npm run dev:stable` → mode=stable: sin file-watch / sin HMR.
 * Uso en Call Center: evita que escrituras externas (Cursor/agente) tumben llamadas.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const stable = mode === 'stable'
  const upstream = String(env.ATUS_UPSTREAM_URL || '').trim()
  const banderaCruda = process.env.VITE_SIAC_ACCESO_GAS || env.VITE_SIAC_ACCESO_GAS || ''
  const banderaAcceso =
    String(banderaCruda).trim().toLowerCase() === 'true'
      ? 'bandera-acceso=true'
      : 'bandera-acceso=false'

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
    define: {
      __SIAC_BANDERA_ACCESO_MARCA__: JSON.stringify(banderaAcceso),
    },
    plugins: [
      react(),
      {
        name: 'siac-pdfobject-local',
        transform(code) {
          const cdn = 'https://cdnjs.cloudflare.com/ajax/libs/pdfobject/2.1.1/pdfobject.min.js'
          if (!code.includes(cdn)) return null
          return code.replaceAll(cdn, '/vendor/pdfobject-2.1.1.min.js')
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      proxy: atusProxy,
      // Modo operación CC: el navegador no se recarga solo.
      hmr: stable ? false : undefined,
      watch: stable
        ? {
            // Ignorar todo el árbol → cero reinicios por FS.
            ignored: ['**/*'],
          }
        : {
            ignored: [
              '**/dist/**',
              '**/.git/**',
              '**/node_modules/**',
              '**/.firebase/**',
              '**/firebase-debug.log',
              '**/coverage/**',
              '**/*.md',
              '**/docs/**',
              '**/gas/**',
              '**/infra/**',
              '**/scripts/**',
              '**/firestore.rules',
              '**/firestore.indexes.json',
              '**/.env.example',
              '**/.gitattributes',
              '**/src/vite-env.d.ts',
              '**/.vscode/**',
              '**/.cursor/**',
              '**/agent-transcripts/**',
              '**/tests/**',
            ],
          },
    },
  }
})
