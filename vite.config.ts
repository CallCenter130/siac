import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

/**
 * `npm run dev:stable` → mode=stable: sin file-watch / sin HMR.
 * Uso en Call Center: evita que escrituras externas (Cursor/agente) tumben llamadas.
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Nada con forma de secreto entra al bundle: todo VITE_* termina en el JS público.
  // La Web API GAS autentica con el ID token de Firebase (sin token compartido).
  const secretoEnBundle = /^VITE_[A-Z0-9_]*(TOKEN|SECRET|PASSWORD|PASSWD|PRIVATE|CREDENTIAL)/
  const vitesSecretas = Object.keys({ ...env, ...process.env }).filter(
    (k) => secretoEnBundle.test(k) && String(process.env[k] ?? env[k] ?? '').trim() !== ''
  )
  if (vitesSecretas.length) {
    throw new Error(
      'Variables VITE_* con forma de secreto no permitidas (irían al bundle público): ' + vitesSecretas.join(', ')
    )
  }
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

  const siacGasUrl = String(process.env.VITE_SIAC_GAS_URL || env.VITE_SIAC_GAS_URL || '').trim()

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
      {
        name: 'siac-gas-dev-proxy',
        configureServer(server) {
          if (!siacGasUrl) return
          server.middlewares.use('/api/siac-gas', (req, res, next) => {
            if (req.method !== 'POST') return next()
            const chunks: Buffer[] = []
            req.on('data', (chunk: Buffer) => chunks.push(chunk))
            req.on('end', () => {
              const rawBody = Buffer.concat(chunks).toString('utf8')
              void fetch(siacGasUrl, {
                method: 'POST',
                redirect: 'follow',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: rawBody,
              })
                .then(async (upstreamRes) => {
                  const text = await upstreamRes.text()
                  res.statusCode = upstreamRes.status
                  res.setHeader(
                    'Content-Type',
                    upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8'
                  )
                  res.end(text)
                })
                .catch((err) => {
                  res.statusCode = 502
                  res.setHeader('Content-Type', 'application/json; charset=utf-8')
                  res.end(
                    JSON.stringify({
                      ok: false,
                      success: false,
                      message: err instanceof Error ? err.message : 'Fallo de red hacia GAS SIAC',
                    })
                  )
                })
            })
          })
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
      // Modo operación CC o DISABLE_HMR: el navegador no se recarga solo.
      hmr: stable || process.env.DISABLE_HMR === 'true' ? false : undefined,
      watch:
        stable || process.env.DISABLE_HMR === 'true'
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
