# Planta telefónica en el CSP

`172.16.0.1` y `172.16.8.1` son el servidor interno de telefonía (softphone `agente.php`, extensiones físicas y tableros de cola). SIAC los embebe:

- Escritorio Call Center: iframe «Planta» (`EscritorioSplitPlantaCc`).
- Tablero híbrido: iframes de desempeño y de agentes (`PanelTableroHibridoCc`).

Por eso siguen en `frame-src`. Quitarlos deja el iframe en blanco en la LAN. La extensión MTPS-Chrome-Bridge 1.4.1 no usa este CSP: entra a esos hosts con sus propios permisos y hay que dejarla como está.

## Variables de build

| Variable | Uso |
| --- | --- |
| `VITE_PBX_AGENTE_URL` | iframe y enlace de `agente.php` |
| `VITE_PBX_ORIGEN` | origen de la planta (hoy `http://172.16.0.1`) |
| `VITE_PBX_ORIGEN_ALT` | segundo host LAN (`http://172.16.8.1`) |
| `VITE_PBX_DESEMPENO_URL` | iframe de desempeño |
| `VITE_PBX_AGENTES_URL` | iframe de agentes / cola |
| `SIAC_PBX_FRAME_ORIGINS` | orígenes de `frame-src`, separados por espacio |

Si una variable viene vacía, el front usa el host LAN (`src/core/pbxEnv.ts`) para no romper el softphone. El workflow de Hosting aplica el CSP con `node scripts/aplicarCspPbx.mjs` antes de `firebase deploy`. Hay que correr ese script también en un deploy manual.

## Lo que debe hacer IT

Publicar un nombre interno con HTTPS, por ejemplo `https://pbx.<dominio interno>`, con certificado que las PCs del MTPS confíen, y un reverse proxy hacia la planta (incluido el puerto del tablero de agentes). Luego:

1. Variable de GitHub `SIAC_PBX_FRAME_ORIGINS` = `https://pbx.<dominio interno>`.
2. `VITE_PBX_AGENTE_URL`, `VITE_PBX_ORIGEN`, `VITE_PBX_DESEMPENO_URL` y `VITE_PBX_AGENTES_URL` apuntando a ese nombre.
3. En Mantenimiento, la URL certificada de planta pasa a `https://…`.
4. Nuevo build de Hosting. No hace falta otro Web App de GAS.

Hasta entonces el navegador en `https://siac-mtps.web.app` no puede embeber `http://` (contenido mixto). El iframe LAN sí funciona si SIAC se abre por HTTP en la red interna, y el bridge sigue leyendo `agente.php` directo.

## Riesgo que queda

Las direcciones `172.16.0.0/12` no son alcanzables desde internet. Dejarlas en el CSP o en el JS solo revela que existe un softphone en la LAN. No abre la planta hacia afuera.
