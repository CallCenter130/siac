# Despliegue de `gas/` (Apps Script) con `scripts/deploy-gas.ps1`

Script de PowerShell 5.1 (Windows, sin instalar nada: usa Git for Windows, `clasp.cmd` y
`firebase.cmd` ya instalados) para subir `gas/` a la implementación (`deployment`) **existente**
del Web App `/exec`, sin tocar la copia de trabajo principal y sin crear una implementación
nueva (que cambiaría la URL).

## Por qué un worktree hermano

La copia principal (p. ej. `D:\2026\Clientes\mtps\TomaTurno`) puede estar en otra rama con
cambios sin commitear que no se pueden tocar. El script nunca hace `git checkout` ahí: usa un
**worktree** (`git worktree add`) en la carpeta hermana `..\TomaTurno-main`, al lado de la copia
principal, y deja ese worktree en `--detach` sobre la referencia a desplegar. `clasp push` y
`clasp deploy` corren desde ese worktree, no desde la copia principal.

Si ese worktree ya existe y tiene cambios sin commitear en archivos versionados, el script avisa
y aborta (para no pisar nada). La única excepción son `.clasp.json` y `.claspignore`: el script
los copia desde la copia principal si faltan o difieren, porque son config de despliegue, no
código.

## Requisitos en la PC del usuario

- Git for Windows (`git`), ya instalado.
- `clasp.cmd` con sesión iniciada (`clasp.cmd login`). El script nunca lee ni modifica
  `.clasprc.json`, cookies ni credenciales.
- `firebase.cmd` no lo usa este script (es solo para Hosting/rules); se menciona acá porque
  define el orden de despliegue cuando un PR cambia GAS y front a la vez (ver abajo).
- `.clasp.json` en la copia principal, con el `scriptId` del proyecto de Apps Script de
  SIAC. **No está en git.** Un `git pull` que traiga este cambio lo borra de la copia
  local. El script lo regenera si falta (ver abajo). `.claspignore`, si aplica, se
  sigue copiando cuando está en la copia principal.

## Uso

Desde la copia principal (`D:\2026\Clientes\mtps\TomaTurno`), en PowerShell:

```powershell
# Solo revisa que todo esté listo (fetch, worktree, commit a desplegar). No sube nada.
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -SoloVerificar

# Despliega lo que esté en origin/main, pide confirmación S/N.
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1

# Despliega el GAS de una rama de PR concreta (antes de fusionarla), sin pedir confirmación.
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -Ref origin/cursor/mi-rama-bc47 -Si

# Deployment id explícito en vez del archivo local.
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -DeploymentId AKfycb...
```

### Parámetros

| Parámetro | Qué hace |
|---|---|
| `-Ref <referencia>` | Referencia de git a desplegar (p. ej. `origin/main` o `origin/cursor/mi-rama-bc47`). Por defecto `origin/main`. |
| `-DeploymentId <id>` | Id de la implementación `/exec` **existente** a actualizar. Si no se pasa, se lee de `.deploy-gas.local.json`. Si no está en ningún lado, el script aborta: nunca inventa ni crea un deploymentId. |
| `-ScriptId <id>` | Id del proyecto de Apps Script. Sirve para regenerar `.clasp.json` cuando el archivo no está. Si no se pasa, se lee `scriptId` de `.deploy-gas.local.json`. Si queda vacío, el script aborta y no llama a clasp. |
| `-Si` | Salta la confirmación S/N antes de `clasp push` / `clasp deploy`. |
| `-SoloVerificar` | Hace los pasos 1 a 4 (fetch, worktree, copiar `.clasp.json`/`.claspignore`, mostrar el commit) y no sube nada. |

### `.deploy-gas.local.json`

Archivo local, **no versionado** (está en `.gitignore`), en la raíz de la copia principal, con el
id de la implementación `/exec` que ya existe en producción:

```json
{
  "deploymentId": "<id-de-la-implementacion-exec>",
  "scriptId": "<id-del-proyecto-apps-script>"
}
```

`scriptId` es el del proyecto de Apps Script (el mismo que antes vivía en `.clasp.json`
local). No se versiona.

## Si `git pull` borró `.clasp.json`

Ese archivo salió del índice y está en `.gitignore`. En la PC del dueño, el pull lo
elimina y el paso E3 (`clasp push`) no arranca hasta que vuelva a existir.

En esa PC no se cambia la política de ejecución de PowerShell. El script se corre
siempre así:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -ScriptId <id-del-proyecto-apps-script>
```

Equivalente, si `scriptId` ya está en `.deploy-gas.local.json` junto al `deploymentId`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1
```

El script, antes de copiar al worktree, escribe `.clasp.json` en la copia principal
(`rootDir`: `gas`) cuando el archivo falta o trae `scriptId` vacío. Si no hay
`-ScriptId` ni `scriptId` en el JSON local, aborta con «El scriptId no puede estar
vacio» y no llama a clasp. Si `.clasp.json` ya existe y su `scriptId` tiene valor, no
lo pisa.

Este id se consigue una sola vez desde el editor de Apps Script (Implementar → Administrar
implementaciones) o con `clasp.cmd deployments`, y se guarda en este archivo local para que el
script no tenga que pedirlo cada vez. **Nunca** se versiona porque es específico de cada copia de
trabajo y no hace falta compartirlo en el repo.

## Qué hace el script, paso a paso

1. `git fetch origin` en la copia principal.
2. Worktree hermano `..\TomaTurno-main` (`git worktree add --detach` si no existe) en
   `--detach` sobre la referencia resuelta. Si tiene cambios sin commitear en archivos
   versionados (que no sean `.clasp.json`/`.claspignore`), avisa y aborta.
3. Si `.clasp.json` falta o trae `scriptId` vacío, lo regenera en la copia principal
   desde `-ScriptId` o desde `scriptId` de `.deploy-gas.local.json`. Si no hay valor,
   aborta. Después copia `.clasp.json` y `.claspignore` al worktree si faltan o
   difieren (comparando hash SHA-256).
4. Muestra el commit (sha corto + título) que se va a subir y pide confirmación `S/N`
   (`-Si` la salta). Con `-SoloVerificar` el script termina acá, sin subir nada.
5. `clasp.cmd push --force` desde el worktree.
6. `clasp.cmd deploy --deploymentId <id> --description "<sha> <título>"` sobre la
   implementación **existente**. El script **nunca** corre `clasp deploy` sin
   `--deploymentId`: eso crearía una implementación nueva, con otra URL, y rompería la
   integración con el front. Después corre `clasp.cmd deployments` y confirma que el
   `deploymentId` sigue siendo el mismo, mostrando el número de versión nuevo (`@N`).
7. Si `clasp` no tiene sesión o falla la autenticación (`clasp push`/`clasp deploy`/
   `clasp deployments` devuelven código distinto de cero), el script se detiene y recuerda
   correr `clasp.cmd login`. No toca credenciales, cookies ni `.clasprc.json`.
8. Resumen final: sha del commit, id de la implementación, versión nueva y un recordatorio de
   correr a mano cualquier función de GAS que el PR requiera (p. ej. `fijarAuthModeSiac`,
   migraciones, seeds).

## Orden cuando un PR cambia GAS y front a la vez

Si un PR toca `gas/` **y** `src/`/Hosting, el GAS tiene que estar en la implementación `/exec`
**antes** de publicar el front nuevo (si el front llega primero, las acciones nuevas o cambiadas
reciben `No autorizado` hasta que el GAS alcance). Orden recomendado:

1. Con el PR todavía abierto, en la copia principal:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -Ref origin/<rama-del-PR>
   ```

   Esto sube el GAS del PR a la implementación `/exec` existente (misma URL), sin fusionar nada
   todavía.

2. Recién después, fusionar el PR a `main` (lo que dispara el workflow de Hosting/rules).

Si el PR solo toca `gas/` (sin cambios de front), el orden no importa tanto, pero igual conviene
desplegar el GAS antes de fusionar para probar en la implementación real.

## Solución de problemas

- **"clasp push devolvió código 1" / menciona sesión, credenciales o autenticación**: correr
  `clasp.cmd login` y volver a intentar. El script no toca `.clasprc.json`.
- **El worktree tiene cambios sin commitear**: revisar `..\TomaTurno-main` a mano (`git status`,
  `git diff`), descartar o guardar lo que haga falta, y volver a correr el script.
- **"Falta el deploymentId"**: crear `.deploy-gas.local.json` en la copia principal con el id de
  la implementación `/exec` actual, o pasar `-DeploymentId <id>`.
- **El deploymentId no aparece en `clasp.cmd deployments` después del deploy**: no asumir que
  salió bien; revisar manualmente en el editor de Apps Script (Implementar → Administrar
  implementaciones) antes de dar el despliegue por terminado.
