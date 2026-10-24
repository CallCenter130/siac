# Planta telefónica en el CSP

La planta interna de telefonía (softphone `agente.php`, extensiones físicas y tableros de cola) vive en la LAN. IP LAN de planta, ver configuración local. SIAC la embebe:

- Escritorio Call Center: iframe «Planta» (`EscritorioSplitPlantaCc`).
- Tablero híbrido: iframes de desempeño y de agentes (`PanelTableroHibridoCc`).

Por eso siguen en `frame-src`. Quitarlos deja el iframe en blanco en la LAN. La extensión MTPS-Chrome-Bridge 1.4.1 no usa este CSP: entra a esos hosts con sus propios permisos y hay que dejarla como está.

## Variables de build

| Variable | Uso |
| --- | --- |
| `VITE_PBX_AGENTE_URL` | iframe y enlace de `agente.php` |
| `VITE_PBX_ORIGEN` | origen de la planta (IP LAN de planta, ver configuración local) |
| `VITE_PBX_ORIGEN_ALT` | segundo host LAN (ver configuración local) |
| `VITE_PBX_DESEMPENO_URL` | iframe de desempeño |
| `VITE_PBX_AGENTES_URL` | iframe de agentes / cola |
| `SIAC_PBX_FRAME_ORIGINS` | orígenes de `frame-src`, separados por espacio |

Si una variable de build viene vacía, el front no incrusta una dirección (`src/core/pbxEnv.ts`). La pantalla muestra «Falta configurar en Mantenimiento → SIAC operativo» en el botón de planta y en los tableros, en lugar de un enlace vacío.

## Antes de fusionar

En Mantenimiento → SIAC operativo, confirmar o guardar estos cuatro campos del documento `configOperativo`. Si en producción están vacíos, el botón de planta y los tableros del CC quedan con el aviso y no abren:

- URL planta telefónica (`dmsAgenteUrl`)
- URL planta certificada (`plantaUrlCertificada`)
- Tablero de desempeño (`tableroDesempenoUrl`)
- Tablero de agentes (`tableroAgentesUrl`)

Una URL pública de tablero que no sea una IP privada puede seguir como respaldo en código. Estas cuatro, en la LAN, no van en el repositorio.

## CSP

El workflow de Hosting aplica el CSP con `node scripts/aplicarCspPbx.mjs` antes de `firebase deploy`. Hay que correr ese script también en un deploy manual y en el workflow que publica solo Hosting (`sync-identity-json.yml`), para que no salga el marcador `__SIAC_PBX_FRAME_SRC__`.

`SIAC_PBX_FRAME_ORIGINS` es la variable del repositorio (en Actions, `vars.SIAC_PBX_FRAME_ORIGINS`). Si viene vacía, `scripts/aplicarCspPbx.mjs` escribe el respaldo LAN en la cabecera CSP (`frame-src` y `connect-src`). Ese es el comportamiento actual: el iframe de la planta no se queda sin origen. El log del script no imprime orígenes: solo `origenes=<n> sha=<8 hex>`. Si la variable trae valor, el script emite `::add-mask::` antes de escribir `firebase.json`. El escáner permite esa IP solo en esa línea de `firebase.json` (`scripts/checks/ips-permitidas.json`, clave `cabeceras`). El resto del archivo sigue siendo hallazgo.

## Lo que debe hacer IT

Publicar un nombre interno con HTTPS, por ejemplo `https://pbx.<dominio interno>`, con certificado que las PCs del MTPS confíen, y un reverse proxy hacia la planta (incluido el puerto del tablero de agentes). Luego:

1. Variable de GitHub `SIAC_PBX_FRAME_ORIGINS` = `https://pbx.<dominio interno>`.
2. `VITE_PBX_AGENTE_URL`, `VITE_PBX_ORIGEN`, `VITE_PBX_DESEMPENO_URL` y `VITE_PBX_AGENTES_URL` apuntando a ese nombre.
3. En Mantenimiento, la URL certificada de planta pasa a `https://…`.
4. Nuevo build de Hosting. No hace falta otro Web App de GAS.

Hasta entonces el navegador en `https://siac-mtps.web.app` no puede embeber `http://` (contenido mixto). El iframe LAN sí funciona si SIAC se abre por HTTP en la red interna, y el bridge sigue leyendo `agente.php` directo.

## Riesgo que queda

Una dirección de red privada no se alcanza desde internet. Ponerla en el JavaScript publicado solo revela que existe un softphone en la LAN. Por eso el bundle no la trae. El puente de la extensión y el respaldo del CSP sí la nombran, y esas rutas están en `scripts/checks/ips-permitidas.json`.
