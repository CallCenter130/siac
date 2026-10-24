# F0-SEG2 — limpieza del historial de git

**No ejecutar este procedimiento** salvo confirmación explícita de quien administra el repositorio. Es destructivo. Este documento no es un workflow y no se lanza solo.

## Qué sobrescribe

- Los SHA de todas las ramas y de todos los tags.
- Los pull requests abiertos quedan huérfanos (sus commits dejan de existir en las ramas).
- Hay que volver a clonar cada worktree.
- Los enlaces a commits (revisiones, comentarios, despliegues apuntados por SHA) dejan de resolver.

## Precondiciones

- No hay pull requests abiertos que deban conservarse.
- Los merges están congelados mientras dura la operación.
- Quien administra el repositorio desactiva, de forma temporal y él mismo, la protección de `main` antes del push y la restaura al terminar.

## Dónde ejecutarlo

En un Codespace o en un job que la persona lance a mano. En la PC de trabajo no se instala software (`git-filter-repo`, BFG ni Java de más).

## Respaldo

Clonar un espejo fuera del worktree de trabajo y guardarlo fuera del repositorio:

```
git clone --mirror <url-del-repo> siac-espejo.git
```

No borrar ese espejo hasta comprobar el resultado.

## Reescritura

Con `git filter-repo` (alternativa: BFG). El archivo de reemplazo de texto vive fuera del repo y no se versiona.

```
git filter-repo --invert-paths --path InformacionAgente.md --replace-text <archivo fuera del repo>
```

`--invert-paths` quita `InformacionAgente.md` de todos los commits. `--replace-text` sustituye, en el historial, los literales listados en ese archivo externo. No pegar esos literales en el repositorio, en el PR ni en este documento.

## Verificación

En el clon ya reescrito:

```
git log --all -S "InformacionAgente" --oneline
```

Esa búsqueda no debe mostrar el archivo. Después, el escáner:

```
node scripts/checks/anti-datos-personales.mjs
```

Tiene que terminar sin hallazgos. Si queda alguno, no se publica.

## Publicación

Solo después de la verificación, y con la protección de rama desactivada por la persona:

```
git push --force --all
git push --force --tags
```

Eso reescribe ramas y tags. No forma parte de este PR.

## Caché de GitHub

Abrir un ticket a GitHub Support pidiendo purga de cachés y de `refs/pull/*`. Sin esa purga, los commits viejos pueden seguir descargándose por la API de pull requests aunque ya no estén en las ramas.

## Worktrees

Después del push, cada copia local queda inservible. Hay que borrarla y clonarla de nuevo. No reutilizar `TomaTurno`, `TomaTurno-main`, `TomaTurno-seg`, `TomaTurno-marcas` ni `TomaTurno-seg2-pii` sobre el historial viejo.
