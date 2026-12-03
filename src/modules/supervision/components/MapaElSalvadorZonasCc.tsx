import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  DEPT_SHAPES_SV,
  type ConteoZonaSv,
} from '@/modules/callcenter/lib/informeSemanalCc'

type Props = {
  zonas: ConteoZonaSv[]
  fueraSv?: number
  sinZona?: number
}

type ModoMapa = 'osm' | 'svg'

/**
 * Coordenadas aproximadas del centroide de cada uno de los 14 departamentos de El Salvador.
 */
const DEPT_COORDS: Record<string, [number, number]> = {
  'SV-AH': [13.86, -89.9],
  'SV-SA': [14.08, -89.56],
  'SV-SO': [13.7, -89.68],
  'SV-CH': [14.12, -89.05],
  'SV-LI': [13.63, -89.37],
  'SV-SS': [13.75, -89.18],
  'SV-CU': [13.82, -89.01],
  'SV-CA': [13.88, -88.68],
  'SV-PA': [13.48, -88.97],
  'SV-SV': [13.63, -88.74],
  'SV-US': [13.38, -88.45],
  'SV-SM': [13.55, -88.24],
  'SV-MO': [13.78, -88.1],
  'SV-UN': [13.54, -87.84],
}

const SV_BOUNDS: L.LatLngBoundsExpression = [
  [13.08, -90.18],
  [14.48, -87.64],
]

// Geometría compartida de los 14 departamentos importada desde DEPT_SHAPES_SV

function colorIntensidad(count: number, max: number): string {
  if (!count || max <= 0) return '#e2e8f0'
  const r = count / max
  if (r >= 0.75) return '#0f2d6b'
  if (r >= 0.45) return '#1d4ed8'
  if (r >= 0.2) return '#3b82f6'
  if (r >= 0.06) return '#60a5fa'
  return '#bfdbfe'
}

export function MapaElSalvadorZonasCc({
  zonas,
  fueraSv = 0,
  sinZona = 0,
}: Props) {
  const [modoMapa, setModoMapa] = useState<ModoMapa>('osm')
  const [hoverIso, setHoverIso] = useState<string | null>(null)
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map())

  const byIso = useMemo(() => new Map(zonas.map((z) => [z.iso, z])), [zonas])
  const maxCount = useMemo(() => Math.max(1, ...zonas.map((z) => z.count)), [zonas])
  const hovered = hoverIso ? byIso.get(hoverIso) : undefined

  // Inicializar mapa interactivo gratuito (OpenStreetMap directo según Leaflet oficial, sin API key)
  useEffect(() => {
    if (modoMapa !== 'osm' || !mapContainerRef.current) return

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
      minZoom: 7,
      maxZoom: 12,
      attributionControl: true,
    })

    const osmTiles = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }
    )

    let fallbackUsed = false
    osmTiles.on('tileerror', () => {
      if (fallbackUsed) return
      fallbackUsed = true
      const arcgisLight = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 16,
          attribution: '&copy; Esri &copy; OpenStreetMap',
        }
      )
      arcgisLight.addTo(map)
    })

    osmTiles.addTo(map)
    map.fitBounds(SV_BOUNDS, { padding: [14, 14] })

    const layerGroup = L.layerGroup().addTo(map)
    mapRef.current = map
    layerGroupRef.current = layerGroup

    // Asegurar tamaño correcto tras renderizado
    const timer = window.setTimeout(() => map.invalidateSize(), 60)

    const markersMap = markersRef.current
    return () => {
      window.clearTimeout(timer)
      markersMap.clear()
      layerGroup.clearLayers()
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
    }
  }, [modoMapa])

  // Dibujar / actualizar burbujas proporcionales de los 14 departamentos
  useEffect(() => {
    if (modoMapa !== 'osm') return
    const layerGroup = layerGroupRef.current
    if (!layerGroup) return

    layerGroup.clearLayers()
    markersRef.current.clear()

    for (const z of zonas) {
      const coords = DEPT_COORDS[z.iso]
      if (!coords) continue
      const isZero = z.count <= 0
      const radius = isZero ? 4 : 6 + Math.sqrt(z.count / maxCount) * 20

      const marker = L.circleMarker(coords, {
        radius,
        color: isZero ? '#94a3b8' : '#2563eb',
        weight: isZero ? 1 : 1.5,
        opacity: isZero ? 0.65 : 0.9,
        fillColor: isZero ? '#cbd5e1' : '#3b82f6',
        fillOpacity: isZero ? 0.25 : 0.48,
      })

      marker.bindTooltip(
        `<div style="font-size:11px;line-height:1.3"><strong>${z.label}</strong><br/>${z.count.toLocaleString('es-SV')} gestiones (${z.pct}%)</div>`,
        { direction: 'top', opacity: 0.95 }
      )

      marker.on('mouseover', () => setHoverIso(z.iso))
      marker.on('mouseout', () =>
        setHoverIso((prev) => (prev === z.iso ? null : prev))
      )
      marker.on('click', () => setHoverIso(z.iso))

      marker.addTo(layerGroup)
      markersRef.current.set(z.iso, marker)
    }
  }, [zonas, maxCount, modoMapa])

  // Sincronizar resaltado tabla ↔ burbujas Leaflet
  useEffect(() => {
    if (modoMapa !== 'osm') return
    for (const [iso, marker] of markersRef.current.entries()) {
      const info = byIso.get(iso)
      const isZero = !info || info.count <= 0
      const isHover = hoverIso === iso
      marker.setStyle({
        color: isHover ? '#0f2d6b' : isZero ? '#94a3b8' : '#2563eb',
        weight: isHover ? 2.5 : isZero ? 1 : 1.5,
        fillColor: isHover ? '#1d4ed8' : isZero ? '#cbd5e1' : '#3b82f6',
        fillOpacity: isHover ? 0.72 : isZero ? 0.25 : 0.48,
      })
      if (isHover) {
        marker.bringToFront()
      }
    }
  }, [hoverIso, byIso, modoMapa])

  const centrarMapa = () => {
    mapRef.current?.fitBounds(SV_BOUNDS, { padding: [14, 14] })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-6">
        <div className="rounded-lg border border-mtps-line bg-slate-50/70 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              <span className="font-semibold uppercase tracking-wide text-mtps-navy">
                Mapa departamental (El Salvador)
              </span>
              <p className="text-[11px] tabular-nums text-slate-600">
                {hovered
                  ? `${hovered.label}: ${hovered.count.toLocaleString('es-SV')} (${hovered.pct}%)`
                  : modoMapa === 'osm'
                    ? 'Pase el cursor sobre una burbuja o departamento'
                    : 'Pase el cursor sobre un departamento'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {modoMapa === 'osm' && (
                <button
                  type="button"
                  onClick={centrarMapa}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  title="Restablecer vista completa de El Salvador"
                >
                  Centrar SV
                </button>
              )}
              <div className="flex rounded border border-mtps-line bg-white text-[11px]">
                <button
                  type="button"
                  onClick={() => setModoMapa('osm')}
                  className={`px-2 py-0.5 font-medium ${
                    modoMapa === 'osm'
                      ? 'bg-mtps-navy text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Burbujas (OSM)
                </button>
                <button
                  type="button"
                  onClick={() => setModoMapa('svg')}
                  className={`px-2 py-0.5 font-medium ${
                    modoMapa === 'svg'
                      ? 'bg-mtps-navy text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Coroplético SVG
                </button>
              </div>
            </div>
          </div>

          {modoMapa === 'osm' ? (
            <div className="siac-osm-light relative z-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
              <div
                ref={mapContainerRef}
                className="h-[268px] w-full"
                aria-label="Mapa interactivo de El Salvador con burbujas por departamento"
              />
            </div>
          ) : (
            <svg
              viewBox="0 0 620 295"
              className="h-auto w-full select-none"
              role="img"
              aria-label="Distribución geográfica por departamento de El Salvador"
            >
              {DEPT_SHAPES_SV.map((shape) => {
                const info = byIso.get(shape.iso)
                const count = info?.count || 0
                const fill = colorIntensidad(count, maxCount)
                const isHover = hoverIso === shape.iso
                const darkText = !count || count / maxCount < 0.2
                return (
                  <g
                    key={shape.iso}
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setHoverIso(shape.iso)}
                    onMouseLeave={() => setHoverIso(null)}
                  >
                    <path
                      d={shape.path}
                      fill={fill}
                      stroke={isHover ? '#0f172a' : '#ffffff'}
                      strokeWidth={isHover ? 2.4 : 1.5}
                      strokeLinejoin="round"
                    />
                    {count > 0 ? (
                      <text
                        x={shape.cx}
                        y={shape.cy + 4}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill={darkText ? '#0f2d6b' : '#ffffff'}
                        style={{
                          fontVariantNumeric: 'tabular-nums',
                          pointerEvents: 'none',
                        }}
                      >
                        {count}
                      </text>
                    ) : null}
                  </g>
                )
              })}
            </svg>
          )}

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            {modoMapa === 'osm' ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-full border border-blue-600 bg-blue-500/50" />
                  Menor volumen
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-4 w-4 rounded-full border border-blue-600 bg-blue-500/50" />
                  Mayor volumen (sin costo de API)
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span>Menor</span>
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#e2e8f0]" />
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#bfdbfe]" />
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#60a5fa]" />
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#3b82f6]" />
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#1d4ed8]" />
                <span className="inline-block h-2.5 w-4 rounded-sm bg-[#0f2d6b]" />
                <span>Mayor</span>
              </div>
            )}
            {(fueraSv > 0 || sinZona > 0) && (
              <span className="tabular-nums">
                {fueraSv > 0 ? `Extranjero: ${fueraSv}` : ''}
                {fueraSv > 0 && sinZona > 0 ? ' · ' : ''}
                {sinZona > 0 ? `Sin especificar: ${sinZona}` : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="lg:col-span-6">
        <div className="max-h-[340px] overflow-y-auto rounded-lg border border-mtps-line bg-white">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr className="border-b border-mtps-line">
                <th className="px-3 py-2">Departamento</th>
                <th className="px-3 py-2 text-right">Gestiones</th>
                <th className="w-36 px-3 py-2">Participación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {zonas.map((z) => {
                const barW = maxCount > 0 ? Math.round((z.count / maxCount) * 100) : 0
                const isHover = hoverIso === z.iso
                return (
                  <tr
                    key={z.iso}
                    onMouseEnter={() => setHoverIso(z.iso)}
                    onMouseLeave={() => setHoverIso(null)}
                    className={isHover ? 'bg-blue-50/70' : 'hover:bg-slate-50'}
                  >
                    <td className="px-3 py-1.5 font-medium text-slate-800">
                      {z.label}
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-mtps-navy">
                      {z.count.toLocaleString('es-SV')}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-mtps-navy transition-all"
                            style={{ width: `${barW}%` }}
                          />
                        </div>
                        <span className="w-11 text-right text-[11px] tabular-nums text-slate-500">
                          {z.pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {fueraSv > 0 && (
                <tr className="bg-slate-50/50">
                  <td className="px-3 py-1.5 font-medium text-slate-600">
                    Extranjero / Troncal intl.
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-700">
                    {fueraSv.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-1.5 text-right text-[11px] text-slate-400">
                    —
                  </td>
                </tr>
              )}
              {sinZona > 0 && (
                <tr className="bg-slate-50/50">
                  <td className="px-3 py-1.5 text-slate-500">
                    Sin departamento registrado
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-600">
                    {sinZona.toLocaleString('es-SV')}
                  </td>
                  <td className="px-3 py-1.5 text-right text-[11px] text-slate-400">
                    —
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
