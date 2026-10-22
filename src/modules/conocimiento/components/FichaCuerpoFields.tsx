import { type ReactNode } from 'react'
import { CATALOGO_NORMATIVA } from '@/modules/normativa/lib/catalogoNormativa'
import {
  KB_CANALES,
  KB_CANAL_LABELS,
  KB_FAQ_AUDIENCIA,
  KB_REQUISITO_CLASE,
  newKbItemId,
  type KbCanal,
  type KbFaqAudiencia,
  type KbFicha,
  type KbVisibilidad,
} from '@/types/conocimiento'

type Props = {
  ficha: KbFicha
  onChange: (next: KbFicha) => void
  disabled: boolean
}

const FIELD = 'mt-1 w-full border border-mtps-line px-3 py-2 text-sm'
const LABEL = 'block text-xs font-semibold uppercase text-mtps-navy/70'

function visSelect(
  value: KbVisibilidad,
  onChange: (v: KbVisibilidad) => void,
  disabled: boolean,
  idSuffix: string
) {
  const fieldId = `fichacuerpofields-vis-${idSuffix}`
  return (
    <select id={fieldId} name={fieldId}
      className="border border-mtps-line px-2 py-1 text-xs"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value === 'PUBLICO' ? 'PUBLICO' : 'INTERNO')}
      title="Visible al ciudadano (público) o solo al funcionario"
    >
      <option value="PUBLICO">Público</option>
      <option value="INTERNO">Interno</option>
    </select>
  )
}

function Section({ n, title, hint, children }: { n: string; title: string; hint: string; children: ReactNode }) {
  return (
    <fieldset className="sm:col-span-2 space-y-2 border-t border-mtps-line pt-3">
      <legend className="text-xs font-semibold uppercase text-mtps-navy">
        {n}. {title}
      </legend>
      <p className="text-xs text-slate-500">{hint}</p>
      {children}
    </fieldset>
  )
}

export function FichaCuerpoFields({ ficha, onChange, disabled }: Props) {
  function patch(partial: Partial<KbFicha>) {
    onChange({ ...ficha, ...partial })
  }

  function toggleCanal(canal: KbCanal) {
    const on = ficha.canales.includes(canal)
    patch({
      canales: on ? ficha.canales.filter((c) => c !== canal) : [...ficha.canales, canal],
    })
  }

  return (
    <>
      <fieldset className="sm:col-span-2">
        <legend className="text-xs font-semibold uppercase text-mtps-navy">2. Canales</legend>
        <p className="text-xs text-slate-500">Dónde se ofrece: ventanilla, 130, correo o web.</p>
        <div className="mt-1 flex flex-wrap gap-3">
          {KB_CANALES.map((c) => (
            <label key={c} className="inline-flex items-center gap-1.5 text-sm">
              <input id={`fichacuerpofields-c-${c}`} name={`fichacuerpofields-c-${c}`}
                type="checkbox"
                className="accent-[rgb(var(--mtps-navy))]"
                checked={ficha.canales.includes(c)}
                disabled={disabled}
                onChange={() => toggleCanal(c)}
              />
              {KB_CANAL_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>

      <Section
        n="3"
        title="Requisitos"
        hint="Obligatorio, opcional o subsanable. No mezclar con documentos emitidos."
      >
        <ul className="space-y-2">
          {ficha.requisitos.map((r, i) => (
            <li key={r.requisitoId} className="grid gap-2 rounded border border-mtps-line p-2 sm:grid-cols-12">
              <input id={`fichacuerpofields-texto-${r.requisitoId}`} name={`fichacuerpofields-texto-${r.requisitoId}`}
                className={`${FIELD} mt-0 sm:col-span-6`}
                placeholder="Requisito"
                value={r.texto}
                disabled={disabled}
                onChange={(e) => {
                  const requisitos = ficha.requisitos.map((x, j) =>
                    j === i ? { ...x, texto: e.target.value } : x
                  )
                  patch({ requisitos })
                }}
              />
              <select id={`fichacuerpofields-clase-${r.requisitoId}`} name={`fichacuerpofields-clase-${r.requisitoId}`}
                className={`${FIELD} mt-0 sm:col-span-3`}
                value={r.clase}
                disabled={disabled}
                onChange={(e) => {
                  const requisitos = ficha.requisitos.map((x, j) =>
                    j === i ? { ...x, clase: e.target.value as typeof r.clase } : x
                  )
                  patch({ requisitos })
                }}
              >
                {KB_REQUISITO_CLASE.map((c) => (
                  <option key={c} value={c}>
                    {c === 'OBLIGATORIO' ? 'Obligatorio' : c === 'OPCIONAL' ? 'Opcional' : 'Subsanable'}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 sm:col-span-3">
                {visSelect(r.visibilidad, (v) => {
                  const requisitos = ficha.requisitos.map((x, j) =>
                    j === i ? { ...x, visibilidad: v } : x
                  )
                  patch({ requisitos })
                }, disabled, r.requisitoId)}
                <button
                  type="button"
                  className="text-xs text-red-800 underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => patch({ requisitos: ficha.requisitos.filter((_, j) => j !== i) })}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
          disabled={disabled}
          onClick={() =>
            patch({
              requisitos: [
                ...ficha.requisitos,
                {
                  requisitoId: newKbItemId('req'),
                  texto: '',
                  clase: 'OBLIGATORIO',
                  orden: ficha.requisitos.length,
                  visibilidad: 'PUBLICO',
                },
              ],
            })
          }
        >
          + Requisito
        </button>
      </Section>

      <Section
        n="4"
        title="Base legal"
        hint="Instrumento → artículo → disposición. Si no está validado, dejalo vacío o anotalo en notas internas."
      >
        <ul className="space-y-2">
          {ficha.legal.map((l, i) => (
            <li key={l.legalId} className="space-y-2 rounded border border-mtps-line p-2">
              <label className="block text-xs font-semibold text-mtps-navy/80">
                Corpus Normativa (enlace tipado)
                <select id={`fichacuerpofields-corpusfuente-${l.legalId}`} name={`fichacuerpofields-corpusfuente-${l.legalId}`}
                  className={`${FIELD} mt-0.5`}
                  value={l.corpusFuente || ''}
                  disabled={disabled}
                  onChange={(e) => {
                    const corpusFuente = e.target.value
                    const cat = CATALOGO_NORMATIVA.find((c) => c.id === corpusFuente)
                    const legal = ficha.legal.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            corpusFuente,
                            instrumento: cat?.titulo || x.instrumento,
                          }
                        : x
                    )
                    patch({ legal })
                  }}
                >
                  <option value="">— Texto libre —</option>
                  {CATALOGO_NORMATIVA.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} — {c.titulo}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                <input id={`fichacuerpofields-instrumento-${l.legalId}`} name={`fichacuerpofields-instrumento-${l.legalId}`}
                  className={`${FIELD} mt-0`}
                  placeholder="Instrumento (ley, acuerdo…)"
                  value={l.instrumento}
                  disabled={disabled}
                  onChange={(e) => {
                    const legal = ficha.legal.map((x, j) =>
                      j === i ? { ...x, instrumento: e.target.value } : x
                    )
                    patch({ legal })
                  }}
                />
                <input id={`fichacuerpofields-articulo-${l.legalId}`} name={`fichacuerpofields-articulo-${l.legalId}`}
                  className={`${FIELD} mt-0`}
                  placeholder="Artículo"
                  value={l.articulo}
                  disabled={disabled}
                  onChange={(e) => {
                    const legal = ficha.legal.map((x, j) =>
                      j === i ? { ...x, articulo: e.target.value } : x
                    )
                    patch({ legal })
                  }}
                />
                <input id={`fichacuerpofields-disposicion-${l.legalId}`} name={`fichacuerpofields-disposicion-${l.legalId}`}
                  className={`${FIELD} mt-0`}
                  placeholder="Disposición"
                  value={l.disposicion}
                  disabled={disabled}
                  onChange={(e) => {
                    const legal = ficha.legal.map((x, j) =>
                      j === i ? { ...x, disposicion: e.target.value } : x
                    )
                    patch({ legal })
                  }}
                />
              </div>
              <input id={`fichacuerpofields-relacionservicio-${l.legalId}`} name={`fichacuerpofields-relacionservicio-${l.legalId}`}
                className={`${FIELD} mt-0`}
                placeholder="Relación con este servicio"
                value={l.relacionServicio}
                disabled={disabled}
                onChange={(e) => {
                  const legal = ficha.legal.map((x, j) =>
                    j === i ? { ...x, relacionServicio: e.target.value } : x
                  )
                  patch({ legal })
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                {visSelect(l.visibilidad, (v) => {
                  const legal = ficha.legal.map((x, j) => (j === i ? { ...x, visibilidad: v } : x))
                  patch({ legal })
                }, disabled, l.legalId)}
                <button
                  type="button"
                  className="text-xs text-red-800 underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => patch({ legal: ficha.legal.filter((_, j) => j !== i) })}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
          disabled={disabled}
          onClick={() =>
            patch({
              legal: [
                ...ficha.legal,
                {
                  legalId: newKbItemId('leg'),
                  instrumento: '',
                  articulo: '',
                  disposicion: '',
                  corpusFuente: '',
                  relacionServicio: '',
                  driveFileId: '',
                  visibilidad: 'PUBLICO',
                },
              ],
            })
          }
        >
          + Instrumento
        </button>
      </Section>

      <Section
        n="5"
        title="Tiempo de respuesta"
        hint="Tiempo de atención o estimado del trámite. El plazo legal va aparte: no los mezcles."
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={LABEL}>
            Tiempo de respuesta (atención / estimado)
            <textarea id="fichacuerpofields-tiemporespuesta" name="fichacuerpofields-tiemporespuesta"
              className={FIELD}
              rows={2}
              value={ficha.tiempoRespuesta}
              disabled={disabled}
              onChange={(e) => patch({ tiempoRespuesta: e.target.value })}
            />
          </label>
          <label className={LABEL}>
            Plazo legal (si aplica)
            <textarea id="fichacuerpofields-plazolegal" name="fichacuerpofields-plazolegal"
              className={FIELD}
              rows={2}
              value={ficha.plazoLegal}
              disabled={disabled}
              onChange={(e) => patch({ plazoLegal: e.target.value })}
            />
          </label>
        </div>
      </Section>

      <Section n="6" title="Documentación requerida" hint="Lo que el ciudadano debe presentar.">
        <DocList ficha={ficha} tipo="REQUERIDO" disabled={disabled} onChange={onChange} />
      </Section>

      <Section n="7" title="Documentación que se emite" hint="Lo que recibe el ciudadano al cerrar el trámite.">
        <DocList ficha={ficha} tipo="EMITIDO" disabled={disabled} onChange={onChange} />
      </Section>

      <Section
        n="8"
        title="Descripción del proceso"
        hint="Quién recibe, revisa, procesa, autoriza y emite. Texto libre en esta etapa."
      >
        <textarea id="fichacuerpofields-procesotexto" name="fichacuerpofields-procesotexto"
          className={FIELD}
          rows={4}
          value={ficha.procesoTexto}
          disabled={disabled}
          onChange={(e) => patch({ procesoTexto: e.target.value })}
        />
      </Section>

      <Section
        n="9"
        title="Sistemas"
        hint="Qué puede consultar o registrar el 130 y qué no puede. Evita promesas que el perfil no permite."
      >
        <ul className="space-y-2">
          {ficha.sistemas.map((s, i) => (
            <li key={s.sistemaId} className="space-y-2 rounded border border-mtps-line p-2">
              <input id={`fichacuerpofields-nombre-${s.sistemaId}`} name={`fichacuerpofields-nombre-${s.sistemaId}`}
                className={`${FIELD} mt-0`}
                placeholder="Nombre del sistema"
                value={s.nombre}
                disabled={disabled}
                onChange={(e) => {
                  const sistemas = ficha.sistemas.map((x, j) =>
                    j === i ? { ...x, nombre: e.target.value } : x
                  )
                  patch({ sistemas })
                }}
              />
              <label className="inline-flex items-center gap-1.5 text-sm">
                <input id={`fichacuerpofields-puedecallcenter-${s.sistemaId}`} name={`fichacuerpofields-puedecallcenter-${s.sistemaId}`}
                  type="checkbox"
                  className="accent-[rgb(var(--mtps-navy))]"
                  checked={s.puedeCallCenter}
                  disabled={disabled}
                  onChange={(e) => {
                    const sistemas = ficha.sistemas.map((x, j) =>
                      j === i ? { ...x, puedeCallCenter: e.target.checked } : x
                    )
                    patch({ sistemas })
                  }}
                />
                El 130 puede operar en este sistema
              </label>
              <textarea id={`fichacuerpofields-nopuedecallcenter-${s.sistemaId}`} name={`fichacuerpofields-nopuedecallcenter-${s.sistemaId}`}
                className={`${FIELD} mt-0`}
                rows={2}
                placeholder="Qué no puede el Call Center"
                value={s.noPuedeCallCenter}
                disabled={disabled}
                onChange={(e) => {
                  const sistemas = ficha.sistemas.map((x, j) =>
                    j === i ? { ...x, noPuedeCallCenter: e.target.value } : x
                  )
                  patch({ sistemas })
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                {visSelect(s.visibilidad, (v) => {
                  const sistemas = ficha.sistemas.map((x, j) =>
                    j === i ? { ...x, visibilidad: v } : x
                  )
                  patch({ sistemas })
                }, disabled, s.sistemaId)}
                <button
                  type="button"
                  className="text-xs text-red-800 underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => patch({ sistemas: ficha.sistemas.filter((_, j) => j !== i) })}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
          disabled={disabled}
          onClick={() =>
            patch({
              sistemas: [
                ...ficha.sistemas,
                {
                  sistemaId: newKbItemId('sis'),
                  nombre: '',
                  puedeCallCenter: false,
                  noPuedeCallCenter: '',
                  notas: '',
                  visibilidad: 'INTERNO',
                },
              ],
            })
          }
        >
          + Sistema
        </button>
      </Section>

      <Section
        n="FAQ"
        title="Preguntas frecuentes"
        hint="Interna (agente) o ciudadana (texto que se puede leer al usuario). Doc 4 del §18."
      >
        <ul className="space-y-2">
          {ficha.faq.map((f, i) => (
            <li key={f.faqId} className="space-y-2 rounded border border-mtps-line p-2">
              <input id={`fichacuerpofields-pregunta-${f.faqId}`} name={`fichacuerpofields-pregunta-${f.faqId}`}
                className={`${FIELD} mt-0`}
                placeholder="Pregunta"
                value={f.pregunta}
                disabled={disabled}
                onChange={(e) => {
                  const faq = ficha.faq.map((x, j) => (j === i ? { ...x, pregunta: e.target.value } : x))
                  patch({ faq })
                }}
              />
              <textarea id={`fichacuerpofields-respuesta-${f.faqId}`} name={`fichacuerpofields-respuesta-${f.faqId}`}
                className={`${FIELD} mt-0`}
                rows={2}
                placeholder="Respuesta"
                value={f.respuesta}
                disabled={disabled}
                onChange={(e) => {
                  const faq = ficha.faq.map((x, j) => (j === i ? { ...x, respuesta: e.target.value } : x))
                  patch({ faq })
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <select id={`fichacuerpofields-audiencia-${f.faqId}`} name={`fichacuerpofields-audiencia-${f.faqId}`}
                  className="border border-mtps-line px-2 py-1 text-xs"
                  value={f.audiencia}
                  disabled={disabled}
                  onChange={(e) => {
                    const audiencia: KbFaqAudiencia =
                      e.target.value === 'CIUDADANA' ? 'CIUDADANA' : 'INTERNA'
                    const faq = ficha.faq.map((x, j) => (j === i ? { ...x, audiencia } : x))
                    patch({ faq })
                  }}
                >
                  {KB_FAQ_AUDIENCIA.map((a) => (
                    <option key={a} value={a}>
                      {a === 'CIUDADANA' ? 'Ciudadana' : 'Interna'}
                    </option>
                  ))}
                </select>
                {visSelect(f.visibilidad, (v) => {
                  const faq = ficha.faq.map((x, j) => (j === i ? { ...x, visibilidad: v } : x))
                  patch({ faq })
                }, disabled, f.faqId)}
                <button
                  type="button"
                  className="text-xs text-red-800 underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() => patch({ faq: ficha.faq.filter((_, j) => j !== i) })}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
          disabled={disabled}
          onClick={() =>
            patch({
              faq: [
                ...ficha.faq,
                {
                  faqId: newKbItemId('faq'),
                  pregunta: '',
                  respuesta: '',
                  audiencia: 'INTERNA',
                  visibilidad: 'INTERNO',
                },
              ],
            })
          }
        >
          + Pregunta
        </button>
      </Section>

      <Section
        n="Esc."
        title="Casos de escalamiento"
        hint="Cuándo el 130 no cierra solo y hacia quién deriva (doc 5 del §18)."
      >
        <ul className="space-y-2">
          {ficha.escalamiento.map((esc, i) => (
            <li key={esc.escalamientoId} className="grid gap-2 rounded border border-mtps-line p-2 sm:grid-cols-2">
              <textarea id={`fichacuerpofields-cuando-${esc.escalamientoId}`} name={`fichacuerpofields-cuando-${esc.escalamientoId}`}
                className={`${FIELD} mt-0`}
                rows={2}
                placeholder="Cuándo escalar"
                value={esc.cuando}
                disabled={disabled}
                onChange={(e) => {
                  const escalamiento = ficha.escalamiento.map((x, j) =>
                    j === i ? { ...x, cuando: e.target.value } : x
                  )
                  patch({ escalamiento })
                }}
              />
              <textarea id={`fichacuerpofields-hacia-${esc.escalamientoId}`} name={`fichacuerpofields-hacia-${esc.escalamientoId}`}
                className={`${FIELD} mt-0`}
                rows={2}
                placeholder="Hacia quién / área"
                value={esc.hacia}
                disabled={disabled}
                onChange={(e) => {
                  const escalamiento = ficha.escalamiento.map((x, j) =>
                    j === i ? { ...x, hacia: e.target.value } : x
                  )
                  patch({ escalamiento })
                }}
              />
              <div className="flex items-center gap-2 sm:col-span-2">
                {visSelect(esc.visibilidad, (v) => {
                  const escalamiento = ficha.escalamiento.map((x, j) =>
                    j === i ? { ...x, visibilidad: v } : x
                  )
                  patch({ escalamiento })
                }, disabled, esc.escalamientoId)}
                <button
                  type="button"
                  className="text-xs text-red-800 underline disabled:opacity-50"
                  disabled={disabled}
                  onClick={() =>
                    patch({ escalamiento: ficha.escalamiento.filter((_, j) => j !== i) })
                  }
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
          disabled={disabled}
          onClick={() =>
            patch({
              escalamiento: [
                ...ficha.escalamiento,
                {
                  escalamientoId: newKbItemId('esc'),
                  cuando: '',
                  hacia: '',
                  visibilidad: 'INTERNO',
                },
              ],
            })
          }
        >
          + Caso de escalamiento
        </button>
      </Section>
    </>
  )
}

function DocList({
  ficha,
  tipo,
  disabled,
  onChange,
}: {
  ficha: KbFicha
  tipo: 'REQUERIDO' | 'EMITIDO'
  disabled: boolean
  onChange: (next: KbFicha) => void
}) {
  const rows = ficha.documentos.filter((d) => d.tipo === tipo)
  function setDocs(nextTipoRows: typeof rows, rest = ficha.documentos.filter((d) => d.tipo !== tipo)) {
    onChange({ ...ficha, documentos: [...rest, ...nextTipoRows] })
  }
  return (
    <>
      <ul className="space-y-2">
        {rows.map((d, i) => (
          <li key={d.documentoId} className="grid gap-2 rounded border border-mtps-line p-2 sm:grid-cols-12">
            <input id={`fichacuerpofields-nombre-2-${d.documentoId}`} name={`fichacuerpofields-nombre-2-${d.documentoId}`}
              className={`${FIELD} mt-0 sm:col-span-5`}
              placeholder="Nombre del documento"
              value={d.nombre}
              disabled={disabled}
              onChange={(e) => {
                const next = rows.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x))
                setDocs(next)
              }}
            />
            <input id={`fichacuerpofields-notas-${d.documentoId}`} name={`fichacuerpofields-notas-${d.documentoId}`}
              className={`${FIELD} mt-0 sm:col-span-4`}
              placeholder="Notas"
              value={d.notas}
              disabled={disabled}
              onChange={(e) => {
                const next = rows.map((x, j) => (j === i ? { ...x, notas: e.target.value } : x))
                setDocs(next)
              }}
            />
            <div className="flex items-center gap-2 sm:col-span-3">
              {visSelect(d.visibilidad, (v) => {
                const next = rows.map((x, j) => (j === i ? { ...x, visibilidad: v } : x))
                setDocs(next)
              }, disabled, d.documentoId)}
              <button
                type="button"
                className="text-xs text-red-800 underline disabled:opacity-50"
                disabled={disabled}
                onClick={() => setDocs(rows.filter((_, j) => j !== i))}
              >
                Quitar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="text-xs font-semibold text-mtps-navy underline disabled:opacity-50"
        disabled={disabled}
        onClick={() =>
          setDocs([
            ...rows,
            {
              documentoId: newKbItemId(tipo === 'EMITIDO' ? 'emi' : 'reqd'),
              tipo,
              nombre: '',
              notas: '',
              visibilidad: 'PUBLICO',
            },
          ])
        }
      >
        + Documento
      </button>
    </>
  )
}
