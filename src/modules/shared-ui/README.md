# Módulo — shared-ui

Componentes visuales reutilizables (placeholders, botones institucionales, etc.).
Sin reglas de negocio de un canal concreto.

## ConfirmDialog / useConfirm

Reemplazo con identidad institucional de `window.confirm()` (el diálogo nativo del
navegador — "localhost:5173 dice…" — no tiene marca y no puede estilizarse).
`ConfirmProvider` se monta una sola vez en `src/app/App.tsx`, envolviendo toda la app.

Uso en cualquier componente:

```tsx
import { useConfirm } from '@/modules/shared-ui'

function MiPanel() {
  const confirm = useConfirm()

  async function eliminar() {
    const ok = await confirm('¿Eliminar este registro?', {
      title: 'Eliminar registro',
      confirmLabel: 'Eliminar',
      danger: true, // botón de confirmar en rojo (mtps-danger) para acciones destructivas
    })
    if (!ok) return
    // ...continuar con la eliminación
  }
}
```

No uses `window.confirm()` / `window.alert()` en código nuevo — usa `useConfirm()`.
