import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  construirDirectorioNombres,
  formatearNombreRegistroCc,
  nombreDesdeUsuarioColaborador,
  normalizarNombreGuardado,
  resolverNombreColaborador,
} from '../src/core/colaboradores/nombreColaboradorRegistrado.ts'

const dir = construirDirectorioNombres([
  { uid: 'u1', email: 'agente01@mtps.gob.sv', nombres: 'Sonia Mirna', apellidos: 'Osegueda' },
  { uid: 'u2', email: 'agente02@mtps.gob.sv', nombres: 'Tatiana V.', apellidos: 'Rojas Castro' },
  { uid: 'u3', email: 'agente03@example.com', nombres: '', apellidos: '' },
])

test('formato del registro: NOMBRES APELLIDOS en mayúsculas', () => {
  assert.equal(formatearNombreRegistroCc('Sonia Mirna', 'Osegueda'), 'SONIA MIRNA OSEGUEDA')
  assert.equal(formatearNombreRegistroCc('  Ana ', ''), 'ANA')
  assert.equal(formatearNombreRegistroCc('', ''), '')
})

test('resuelve por uid, correo y usuario', () => {
  assert.equal(resolverNombreColaborador({ uid: 'u2' }, dir), 'TATIANA V. ROJAS CASTRO')
  assert.equal(resolverNombreColaborador({ email: 'Agente01@MTPS.gob.sv' }, dir), 'SONIA MIRNA OSEGUEDA')
  assert.equal(resolverNombreColaborador({ usuario: '@agente01' }, dir), 'SONIA MIRNA OSEGUEDA')
})

test('histórico «APELLIDOS, NOMBRES» se reordena; usuario del correo como último recurso', () => {
  assert.equal(normalizarNombreGuardado('OSEGUEDA, SONIA MIRNA'), 'SONIA MIRNA OSEGUEDA')
  assert.equal(
    resolverNombreColaborador({ email: 'agente09@mtps.gob.sv', nombreGuardado: 'OSEGUEDA, SONIA MIRNA' }, dir),
    'SONIA MIRNA OSEGUEDA'
  )
  assert.equal(resolverNombreColaborador({ email: 'agente09@mtps.gob.sv', nombreGuardado: 'AGENTE09' }, dir), 'AGENTE09')
  assert.equal(resolverNombreColaborador({ email: 'agente.diez@mtps.gob.sv' }, null), 'AGENTE DIEZ')
  assert.equal(nombreDesdeUsuarioColaborador('callcenter'), 'CALLCENTER')
})

test('el registro manda sobre el nombre guardado', () => {
  assert.equal(
    resolverNombreColaborador({ email: 'agente02@mtps.gob.sv', nombreGuardado: 'OTRO NOMBRE' }, dir),
    'TATIANA V. ROJAS CASTRO'
  )
})

test('usuario ambiguo (dos correos con el mismo usuario) no se usa', () => {
  const d = construirDirectorioNombres([
    { email: 'agente05@mtps.gob.sv', nombres: 'Uno', apellidos: 'A' },
    { email: 'agente05@example.com', nombres: 'Dos', apellidos: 'B' },
  ])
  assert.equal(d.porUsuario.has('agente05'), false)
  assert.equal(resolverNombreColaborador({ email: 'agente05@example.com' }, d), 'DOS B')
})

test('supervisión: nombreDesdeEmailSup delega en el helper compartido', () => {
  const src = readFileSync('src/modules/supervision/lib/gestionSupervisionCc.ts', 'utf8')
  assert.match(src, /return nombreDesdeUsuarioColaborador\(email\)/)
})

test('las pantallas migradas usan el helper compartido', () => {
  for (const f of [
    'src/modules/supervision/components/PanelInformeSemanalCc.tsx',
    'src/modules/supervision/components/PanelReportePausasCc.tsx',
    'src/modules/supervision/components/PanelConsultaGestionesCc.tsx',
    'src/modules/supervision/components/PanelKpiSemanalCc.tsx',
    'src/modules/supervision/components/PanelProductividadCc.tsx',
    'src/modules/supervision/components/PanelAgentesActivosCc.tsx',
    'src/modules/callcenter/components/PanelHistorialAgenteCc.tsx',
    'src/modules/callcenter/components/PanelTableroHibridoCc.tsx',
    'src/app/components/DashboardWidgets.tsx',
    'src/modules/alertas/components/AlertasModalLista.tsx',
    'src/modules/supervision/hooks/usePendientesSupervisorCc.ts',
  ]) {
    assert.match(readFileSync(f, 'utf8'), /useDirectorioNombresColaboradores/, f)
  }
})
