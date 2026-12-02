<#
.SYNOPSIS
    Despliega gas/ (Apps Script SIAC) a la implementación /exec EXISTENTE, sin tocar la copia
    de trabajo principal ni crear una implementación nueva.

.DESCRIPTION
    Pensado para correr desde la copia principal (p. ej. D:\2026\Clientes\mtps\TomaTurno) aunque
    esa copia esté en otra rama con cambios sin commitear. El script nunca hace checkout en la
    copia principal: usa un worktree hermano "..\TomaTurno-main" (git worktree) para dejar ahí
    el commit que se va a subir con clasp.

    Pasos:
      1. git fetch origin (en la copia principal).
      2. Worktree hermano en --detach sobre -Ref (o origin/main si no se pasa -Ref). Si tiene
         cambios sin commitear en archivos versionados, avisa y aborta (excepto .clasp.json /
         .claspignore, que este script puede sobrescribir).
      3. Copia .clasp.json y .claspignore desde la copia principal al worktree si faltan o
         difieren.
      4. Muestra el commit (sha corto + título) que se va a subir y pide confirmación S/N
         (-Si la salta).
      5. clasp.cmd push --force (desde el worktree).
      6. clasp.cmd deploy --deploymentId <id> --description "<sha> <título>" sobre la
         implementación EXISTENTE (nunca clasp deploy sin --deploymentId, eso crearía una
         implementación nueva con otra URL). Verifica con clasp.cmd deployments que el id sigue
         igual y muestra el número de versión nuevo.
      7. Si clasp no tiene sesión o falla la autenticación, el script se detiene y pide correr
         clasp.cmd login. No lee ni modifica credenciales, cookies ni .clasprc.json.
      8. Resumen final: sha, versión nueva y recordatorio de funciones a correr a mano.

    Con -SoloVerificar el script hace los pasos 1 a 4 (fetch, worktree, copia de config, mostrar
    el commit) y para ahí: no pide confirmación, no corre clasp push ni clasp deploy.

.PARAMETER Ref
    Referencia de git a desplegar (p. ej. "origin/main" o "origin/cursor/mi-rama-bc47" para
    probar el GAS de un PR antes de fusionarlo). Por defecto "origin/main".

.PARAMETER DeploymentId
    Id de la implementación /exec EXISTENTE a actualizar. Si no se pasa, se lee de
    .deploy-gas.local.json (en la copia principal, no versionado). Si no está en ningún lado,
    el script aborta: nunca asume ni crea un deploymentId.

.PARAMETER ScriptId
    Id del proyecto de Apps Script. Si .clasp.json no está (git pull lo quita: ya no se
    versiona), el script lo regenera con este valor o con scriptId de .deploy-gas.local.json.
    Si el scriptId queda vacío, aborta y no llama a clasp.

.PARAMETER Si
    Salta la confirmación S/N antes de clasp push / clasp deploy.

.PARAMETER SoloVerificar
    Hace los pasos 1 a 4 (fetch, worktree, copia de .clasp.json/.claspignore, mostrar el commit)
    y no sube nada.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -SoloVerificar

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -Ref origin/cursor/mi-rama-bc47 -Si

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File scripts\deploy-gas.ps1 -ScriptId <id-del-proyecto-apps-script>
#>

#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$Ref,
    [string]$DeploymentId,
    [string]$ScriptId,
    [switch]$Si,
    [switch]$SoloVerificar
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Escribir-Paso {
    param([Parameter(Mandatory)][string]$Mensaje)
    Write-Host ("`n==> {0}" -f $Mensaje) -ForegroundColor Cyan
}

function Escribir-Aviso {
    param([Parameter(Mandatory)][string]$Mensaje)
    Write-Host $Mensaje -ForegroundColor Yellow
}

function Escribir-Error {
    param([Parameter(Mandatory)][string]$Mensaje)
    Write-Host $Mensaje -ForegroundColor Red
}

function Mostrar-RecordatorioLogin {
    Escribir-Error 'Si el error de arriba menciona sesion, credenciales o autenticacion:'
    Escribir-Error '  1. Corre: clasp.cmd login'
    Escribir-Error '  2. Vuelve a correr este script.'
    Escribir-Error 'Este script nunca lee ni modifica .clasprc.json, cookies ni credenciales.'
}

function ScriptId-Vacio {
    param($Valor)
    return [string]::IsNullOrWhiteSpace([string]$Valor)
}

function Leer-DeployLocal {
    param([Parameter(Mandatory)][string]$Ruta)
    if (-not (Test-Path -LiteralPath $Ruta)) { return $null }
    try {
        return Get-Content -LiteralPath $Ruta -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
        Escribir-Error "No se pudo leer ${Ruta}: $($_.Exception.Message)"
        exit 1
    }
}

function Asegurar-ClaspJson {
    param(
        [Parameter(Mandatory)][string]$Repo,
        [string]$ScriptIdParam,
        [string]$RutaDeployLocal
    )
    $rutaClasp = Join-Path $Repo '.clasp.json'
    if (Test-Path -LiteralPath $rutaClasp) {
        try {
            $existente = Get-Content -LiteralPath $rutaClasp -Raw -Encoding UTF8 | ConvertFrom-Json
        } catch {
            Escribir-Error "No se pudo leer ${rutaClasp}: $($_.Exception.Message)"
            exit 1
        }
        if (-not (ScriptId-Vacio $existente.scriptId)) { return }
    }

    $id = [string]$ScriptIdParam
    if (ScriptId-Vacio $id) {
        $local = Leer-DeployLocal -Ruta $RutaDeployLocal
        if ($local -and -not (ScriptId-Vacio $local.scriptId)) { $id = [string]$local.scriptId }
    }
    if (ScriptId-Vacio $id) {
        Escribir-Error 'Falta el scriptId. git pull ya no trae .clasp.json (no se versiona).'
        Escribir-Error 'Agrega "scriptId" en .deploy-gas.local.json o pasa -ScriptId.'
        Escribir-Error 'El scriptId no puede estar vacio. No se llama a clasp.'
        exit 1
    }
    $id = $id.Trim()
    if ($id -notmatch '^[A-Za-z0-9_-]+$') {
        Escribir-Error 'El scriptId no es valido. No se llama a clasp.'
        exit 1
    }

    $json = @"
{
  "scriptId": "$id",
  "rootDir": "gas",
  "scriptExtensions": [".js", ".gs"],
  "htmlExtensions": [".html"],
  "jsonExtensions": [".json"],
  "filePushOrder": [],
  "skipSubdirectories": false
}

"@
    [System.IO.File]::WriteAllText($rutaClasp, $json)
    Escribir-Paso "Se regenero .clasp.json en la copia principal. No se versiona."
}

$RepoPrincipal = Split-Path -Parent $PSScriptRoot
$CarpetaPadre = Split-Path -Parent $RepoPrincipal
$WorktreeDir = Join-Path $CarpetaPadre 'TomaTurno-main'
$ArchivoDeployLocal = Join-Path $RepoPrincipal '.deploy-gas.local.json'

$Referencia = 'origin/main'
if ($Ref) { $Referencia = $Ref }

try {
    # Paso 1: git fetch origin en la copia principal (no toca la rama actual del usuario).
    Escribir-Paso "git fetch origin (en $RepoPrincipal)"
    Push-Location $RepoPrincipal
    try {
        & git fetch origin
        if ($LASTEXITCODE -ne 0) { throw "git fetch origin devolvio codigo $LASTEXITCODE" }
    } finally {
        Pop-Location
    }

    # Paso 2: worktree hermano, --detach sobre la referencia resuelta.
    if (-not (Test-Path -LiteralPath $WorktreeDir)) {
        Escribir-Paso "Creando worktree en $WorktreeDir ($Referencia)"
        Push-Location $RepoPrincipal
        try {
            & git worktree add --detach $WorktreeDir $Referencia
            if ($LASTEXITCODE -ne 0) { throw "git worktree add devolvio codigo $LASTEXITCODE" }
        } finally {
            Pop-Location
        }
    } else {
        Escribir-Paso "Worktree existente: $WorktreeDir"
    }

    Push-Location $WorktreeDir
    try {
        $estado = @(& git status --porcelain)
        if ($LASTEXITCODE -ne 0) { throw "git status devolvio codigo $LASTEXITCODE" }

        $cambiosNoPermitidos = @()
        foreach ($linea in $estado) {
            if ([string]::IsNullOrWhiteSpace($linea)) { continue }
            if ($linea.StartsWith('??')) { continue } # no versionado, no bloquea
            $resto = $linea.Substring(3)
            if ($resto -match '-> (.+)$') {
                $archivo = $Matches[1]
            } else {
                $archivo = $resto
            }
            $archivo = $archivo.Trim().Trim('"')
            if ($archivo -eq '.clasp.json' -or $archivo -eq '.claspignore') { continue }
            $cambiosNoPermitidos += $linea
        }

        if ($cambiosNoPermitidos.Count -gt 0) {
            Escribir-Error "El worktree '$WorktreeDir' tiene cambios sin commitear en archivos versionados:"
            foreach ($linea in $cambiosNoPermitidos) { Escribir-Error "  $linea" }
            Escribir-Error 'Aborta. Revisa o descarta esos cambios en ese worktree antes de desplegar.'
            exit 1
        }

        Escribir-Paso "git checkout --detach $Referencia (en el worktree)"
        & git checkout --detach $Referencia
        if ($LASTEXITCODE -ne 0) { throw "git checkout --detach devolvio codigo $LASTEXITCODE" }
    } finally {
        Pop-Location
    }

    # Paso 3: si git pull borró .clasp.json, regenerarlo y copiarlo al worktree.
    Asegurar-ClaspJson -Repo $RepoPrincipal -ScriptIdParam $ScriptId -RutaDeployLocal $ArchivoDeployLocal

    # Paso 3b: copiar .clasp.json / .claspignore desde la copia principal si faltan o difieren.
    foreach ($nombreArchivo in @('.clasp.json', '.claspignore')) {
        $origenArchivo = Join-Path $RepoPrincipal $nombreArchivo
        $destinoArchivo = Join-Path $WorktreeDir $nombreArchivo

        if (-not (Test-Path -LiteralPath $origenArchivo)) {
            Escribir-Aviso "No existe $nombreArchivo en la copia principal; se omite la copia."
            continue
        }

        $debeCopiar = $false
        if (-not (Test-Path -LiteralPath $destinoArchivo)) {
            $debeCopiar = $true
        } else {
            $hashOrigen = (Get-FileHash -LiteralPath $origenArchivo -Algorithm SHA256).Hash
            $hashDestino = (Get-FileHash -LiteralPath $destinoArchivo -Algorithm SHA256).Hash
            if ($hashOrigen -ne $hashDestino) { $debeCopiar = $true }
        }

        if ($debeCopiar) {
            Escribir-Paso "Copiando $nombreArchivo al worktree"
            Copy-Item -LiteralPath $origenArchivo -Destination $destinoArchivo -Force
        }
    }

    # Paso 4: mostrar el commit a desplegar.
    Push-Location $WorktreeDir
    try {
        $ShaCorto = (& git log -1 --format='%h').Trim()
        if ($LASTEXITCODE -ne 0) { throw "git log devolvio codigo $LASTEXITCODE" }
        $Titulo = (& git log -1 --format='%s').Trim()
    } finally {
        Pop-Location
    }

    Escribir-Paso "Commit a desplegar: $ShaCorto $Titulo"

    if ($SoloVerificar) {
        Write-Host "`n-SoloVerificar: pasos 1 a 4 completados. No se corrió clasp push ni clasp deploy." -ForegroundColor Green
        exit 0
    }

    if (-not $Si) {
        $Respuesta = Read-Host "`n¿Confirmás subir este commit a Apps Script con clasp? (S/N)"
        if ($Respuesta -notmatch '^[sS]$') {
            Escribir-Aviso 'Cancelado por el usuario. No se corrió clasp push ni clasp deploy.'
            exit 1
        }
    }

    # Resolver el deploymentId de la implementación EXISTENTE a actualizar.
    $DeploymentIdResuelto = $DeploymentId
    if (-not $DeploymentIdResuelto) {
        if (Test-Path -LiteralPath $ArchivoDeployLocal) {
            try {
                $Config = Get-Content -LiteralPath $ArchivoDeployLocal -Raw | ConvertFrom-Json
                if ($Config.deploymentId) { $DeploymentIdResuelto = [string]$Config.deploymentId }
            } catch {
                Escribir-Error "No se pudo leer $ArchivoDeployLocal : $($_.Exception.Message)"
            }
        }
    }

    if (-not $DeploymentIdResuelto) {
        Escribir-Error 'Falta el deploymentId de la implementacion /exec EXISTENTE a actualizar.'
        Escribir-Error "Pasa -DeploymentId <id> o crea $ArchivoDeployLocal con:"
        Escribir-Error '  { "deploymentId": "<id-de-la-implementacion-exec>" }'
        Escribir-Error 'Este script nunca corre "clasp deploy" sin --deploymentId: eso crearia una'
        Escribir-Error 'implementacion nueva con otra URL, y no es lo que queremos.'
        exit 1
    }

    Push-Location $WorktreeDir
    try {
        # Paso 5: clasp push --force.
        Escribir-Paso 'clasp.cmd push --force'
        & clasp.cmd push --force
        $CodigoPush = $LASTEXITCODE
        if ($CodigoPush -ne 0) {
            Escribir-Error "clasp push devolvio codigo $CodigoPush."
            Mostrar-RecordatorioLogin
            exit $CodigoPush
        }

        # Paso 6: version nueva sobre la implementacion EXISTENTE. Nunca sin --deploymentId.
        $Descripcion = "$ShaCorto $Titulo"
        Escribir-Paso "clasp.cmd deploy --deploymentId $DeploymentIdResuelto"
        & clasp.cmd deploy --deploymentId $DeploymentIdResuelto --description $Descripcion
        $CodigoDeploy = $LASTEXITCODE
        if ($CodigoDeploy -ne 0) {
            Escribir-Error "clasp deploy devolvio codigo $CodigoDeploy."
            Mostrar-RecordatorioLogin
            exit $CodigoDeploy
        }

        Escribir-Paso 'Verificando implementaciones con clasp.cmd deployments'
        $SalidaDeployments = @(& clasp.cmd deployments)
        if ($LASTEXITCODE -ne 0) {
            Escribir-Error "clasp deployments devolvio codigo $LASTEXITCODE."
            Mostrar-RecordatorioLogin
            exit $LASTEXITCODE
        }
        $SalidaDeployments | ForEach-Object { Write-Host $_ }

        $LineaImplementacion = $SalidaDeployments | Where-Object { $_ -match [regex]::Escape($DeploymentIdResuelto) }
        if (-not $LineaImplementacion) {
            Escribir-Error "No se encontro el deploymentId $DeploymentIdResuelto entre las implementaciones listadas arriba."
            Escribir-Error 'Revisa manualmente en Apps Script antes de confirmar el despliegue como exitoso.'
            exit 1
        }

        $VersionNueva = $null
        foreach ($linea in $LineaImplementacion) {
            if ($linea -match '@(\d+)') { $VersionNueva = $Matches[1] }
        }
    } finally {
        Pop-Location
    }

    # Paso 8: resumen final.
    Write-Host "`n==================== RESUMEN ====================" -ForegroundColor Green
    Write-Host "Commit:          $ShaCorto $Titulo"
    Write-Host "DeploymentId:    $DeploymentIdResuelto (implementacion existente, misma URL /exec)"
    if ($VersionNueva) {
        Write-Host "Version nueva:   @$VersionNueva"
    } else {
        Write-Host 'Version nueva:   revisa la salida de "clasp.cmd deployments" de arriba.'
    }
    Write-Host 'Recordatorio: si este commit agrega o cambia funciones de GAS que haya que correr a'
    Write-Host 'mano (fijarAuthModeSiac, migraciones, seeds, etc.), ejecutalas ahora desde el editor'
    Write-Host 'de Apps Script antes de dar el despliegue por terminado.'
    Write-Host '==================================================='
} catch {
    Escribir-Error "Error: $($_.Exception.Message)"
    Mostrar-RecordatorioLogin
    exit 1
}
