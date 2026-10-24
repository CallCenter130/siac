/**
 * Valor efectivo de VITE_SIAC_ACCESO_GAS para el build de Hosting.
 * Imprime bandera_acceso_efectiva. No imprime secretos.
 * Con --dist comprueba que el JS publicado lleve la marca bandera-acceso=.
 * Con --github-env deja el valor normalizado para los pasos siguientes.
 */
import { appendFileSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export function normalizarBandera(raw) {
  const flag = String(raw ?? '').trim().toLowerCase()
  if (!flag) return 'false'
  if (flag !== 'true' && flag !== 'false') {
    throw new Error('VITE_SIAC_ACCESO_GAS solo admite true o false.')
  }
  return flag
}

export function textoTieneMarca(texto, flag) {
  const marca = `bandera-acceso=${flag}`
  const otra = flag === 'true' ? 'bandera-acceso=false' : 'bandera-acceso=true'
  return texto.includes(marca) && !texto.includes(otra)
}

function leerJs(dir) {
  let texto = ''
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    const st = statSync(ruta)
    if (st.isDirectory()) texto += leerJs(ruta)
    else if (nombre.endsWith('.js')) texto += readFileSync(ruta, 'utf8')
  }
  return texto
}

function args() {
  return new Set(process.argv.slice(2))
}

function main() {
  const flag = normalizarBandera(process.env.VITE_SIAC_ACCESO_GAS)
  const opciones = args()
  if (opciones.has('--valor')) {
    console.error(`bandera_acceso_efectiva=${flag}`)
    process.stdout.write(flag)
  } else {
    console.log(`bandera_acceso_efectiva=${flag}`)
  }
  if (opciones.has('--github-env') && process.env.GITHUB_ENV) {
    appendFileSync(process.env.GITHUB_ENV, `VITE_SIAC_ACCESO_GAS=${flag}\n`)
  }
  if (opciones.has('--dist')) {
    const dir = process.env.SIAC_DIST || 'dist'
    const texto = leerJs(dir)
    if (texto.includes('import.meta.env.VITE_SIAC_ACCESO_GAS')) {
      throw new Error('El bundle conserva el nombre de la variable. Vite no la sustituyó.')
    }
    if (!textoTieneMarca(texto, flag)) {
      throw new Error(`El bundle no contiene bandera-acceso=${flag}.`)
    }
    console.log(`bundle_bandera_acceso=${flag}`)
  }
}

const esCli = process.argv[1] && process.argv[1].endsWith('verificar-bandera-acceso.mjs')
if (esCli) {
  try {
    main()
  } catch (err) {
    console.error(err instanceof Error ? err.message : 'bandera inválida')
    process.exit(1)
  }
}
