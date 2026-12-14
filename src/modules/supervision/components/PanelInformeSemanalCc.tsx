[... earlier output omitted: 1011 lines, 42826 characters dropped from the start ...]
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiCap.mujeresAtendidas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  No contestan
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {kpiCap.noContestan.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-mtps-mist/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-mtps-navy">
                  Usuarios atendidos
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {kpiCap.usuariosAtendidos.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Asesorías
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.asesorias.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Denuncias (Inspección)
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.denuncias.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Quejas
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.quejas.toLocaleString('es-SV')}
                </p>
              </div>
              <div className="rounded-lg border border-mtps-line bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Otras (Conmutador / CR / Alcaldía)
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-800">
                  {kpiCap.otras.toLocaleString('es-SV')}
                </p>
              </div>
            </div>

            {/* Gestión por Zona Geográfica */}
            <div>
              <h4 className="mb-3 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                Gestión por Zona Geográfica
              </h4>
              <MapaElSalvadorZonasCc
                zonas={informe.captura.porZona}
                fueraSv={informe.captura.fueraSv}
                sinZona={informe.captura.sinZona}
              />
            </div>

            {/* Desglose Día y Hora (lado a lado) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Día"
                items={informe.captura.porDia.map((d) => ({
                  key: d.fecha,
                  label: `${d.label} (${d.fecha})`,
                  count: d.count,
                  pct: d.pct,
                }))}
              />
              <BarListCard
                titulo="Gestión por Hora (El Salvador)"
                items={informe.captura.porHora.map((h) => ({
                  key: String(h.hora),
                  label: h.label,
                  count: h.count,
                  pct: h.pct,
                }))}
              />
            </div>

            {/* Tipo de Asesoría / Servicio y Top Motivos (uno al lado del otro) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Tipo de Asesoría / Servicio"
                items={informe.captura.porTipoServicio}
                barColor="bg-mtps-navy"
              />
              <BarListCard
                titulo="Top Motivos de Asesoría"
                items={informe.captura.topMotivosAsesoria}
                emptyText="Sin motivos de asesoría registrados en el período."
                barColor="bg-blue-600"
              />
            </div>

            {/* Sexo y Canal de Contacto (abajo de los anteriores, uno al lado del otro) */}
            <div className="grid gap-4 lg:grid-cols-2">
              <BarListCard
                titulo="Gestión por Sexo"
                items={informe.captura.porSexo}
                barColor="bg-indigo-600"
              />
              <BarListCard
                titulo="Gestión por Canal de Contacto"
                items={informe.captura.porCanal}
                barColor="bg-sky-700"
              />
            </div>

            {/* Matriz Gestión por Colaborador × Día */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Gestión por Colaborador
                </h4>
                <span className="text-[11px] text-slate-500">
                  Haz clic en un colaborador para filtrar todo el informe
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <table className="w-full min-w-[640px] text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <tr className="border-b border-mtps-line">
                      <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">
                        #
                      </th>
                      <th className="sticky left-8 bg-slate-50 px-3 py-2 text-left">
                        Colaborador
                      </th>
                      {informe.captura.porColaborador.fechas.map((f) => (
                        <th key={f} className="px-2.5 py-2 text-right tabular-nums">
                          {etiquetaDiaCorto(f)}
                        </th>
                      ))}
                      <th className="bg-mtps-mist/60 px-3 py-2 text-right text-mtps-navy">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {informe.captura.porColaborador.filas.length === 0 ? (
                      <tr>
                        <td
                          colSpan={informe.captura.porColaborador.fechas.length + 3}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin gestiones registradas en el período.
                        </td>
                      </tr>
                    ) : (
                      informe.captura.porColaborador.filas.map((row, idx) => (
                        <tr key={row.email} className="hover:bg-slate-50">
                          <td className="sticky left-0 bg-white px-3 py-2 tabular-nums text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="sticky left-8 bg-white px-3 py-2 font-medium text-slate-800">
                            <button
                              type="button"
                              onClick={() =>
                                setColaboradorSel((prev) =>
                                  prev === row.email ? 'TODOS' : row.email
                                )
                              }
                              className="text-left hover:text-mtps-navy hover:underline"
                              title={`${row.nombre} (${row.email})`}
                            >
                              {row.nombre}
                            </button>
                          </td>
                          {informe.captura.porColaborador.fechas.map((f) => (
                            <td
                              key={f}
                              className="px-2.5 py-2 text-right tabular-nums text-slate-700"
                            >
                              {row.porDia[f] || 0}
                            </td>
                          ))}
                          <td className="bg-mtps-mist/40 px-3 py-2 text-right font-bold tabular-nums text-mtps-navy">
                            {row.total.toLocaleString('es-SV')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {informe.captura.porColaborador.filas.length > 0 && (
                    <tfoot className="border-t-2 border-mtps-line bg-slate-50 font-bold text-mtps-navy">
                      <tr>
                        <td className="sticky left-0 bg-slate-50 px-3 py-2" />
                        <td className="sticky left-8 bg-slate-50 px-3 py-2 uppercase">
                          Total
                        </td>
                        {informe.captura.porColaborador.fechas.map((f) => (
                          <td key={f} className="px-2.5 py-2 text-right tabular-nums">
                            {(
                              informe.captura.porColaborador.totalesDia[f] || 0
                            ).toLocaleString('es-SV')}
                          </td>
                        ))}
                        <td className="bg-mtps-mist px-3 py-2 text-right tabular-nums">
                          {informe.captura.porColaborador.totalGeneral.toLocaleString(
                            'es-SV'
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Gráfico abajo de Gestión por Colaborador: Promedio más alto y más bajo */}
              {promediosColaborador && promediosColaborador.ranking.length > 0 && (
                <div className="mt-4 rounded-lg border border-mtps-line bg-white p-4">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-wide text-mtps-navy">
                        Promedio diario por colaborador (más alto vs. más bajo)
                      </h5>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Base:{' '}
                        <strong>
                          {promediosColaborador.diasPeriodo}{' '}
                          {promediosColaborador.soloDiasHabiles &&
                          promediosColaborador.diasHabiles > 0
                            ? `días hábiles L–V (${promediosColaborador.diasCalendario} cal., sin Sáb–Dom)`
                            : 'días calendario'}
                        </strong>{' '}
                        · Equipo:{' '}
                        <strong className="text-mtps-navy">
                          {promediosColaborador.promedioEquipoDiarioTotal} gest./día
                        </strong>{' '}
                        ({promediosColaborador.promedioEquipo} gest./día por gestor)
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={soloDiasHabilesColab}
                            onChange={(e) => setSoloDiasHabilesColab(e.target.checked)}
                            className="h-3.5 w-3.5 accent-mtps-navy"
                          />
                          Solo días hábiles L–V
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={excluirResidualesColab}
                            onChange={(e) => setExcluirResidualesColab(e.target.checked)}
                            className="h-3.5 w-3.5 accent-mtps-navy"
                          />
                          Excluir filas inactivas/prueba (≤2 gest.)
                        </label>
                      </div>
                    </div>
                    {kpiExigidoColaborador && (
                      <div className="rounded-lg border border-mtps-navy/25 bg-mtps-mist/55 px-3 py-1.5 text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-mtps-navy">
                          KPI exigido al colaborador
                        </p>
                        <p className="text-sm font-bold tabular-nums text-mtps-navy">
                          {kpiExigidoColaborador.metaPorAgenteDia} gest./día
                          <span className="ml-1.5 text-[11px] font-normal text-slate-600">
                            ({kpiExigidoColaborador.fuente}:{' '}
                            {describirFormulaMetaKpiCc(kpiExigidoColaborador)})
                          </span>
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mb-4 grid gap-3 sm:grid-cols-2">
                    {promediosColaborador.masAlto && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                          Promedio diario más alto
                        </p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {promediosColaborador.masAlto.nombre}
                          </span>
                          <span className="shrink-0 text-lg font-bold tabular-nums text-emerald-700">
                            {promediosColaborador.masAlto.promedioDiario} /día
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                          {promediosColaborador.masAlto.total.toLocaleString('es-SV')} gestiones ·{' '}
                          {promediosColaborador.masAlto.diasActivos} día(s) con actividad
                        </p>
                      </div>
                    )}

                    {promediosColaborador.masBajo && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                          Promedio diario más bajo
                        </p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-bold text-slate-900">
                            {promediosColaborador.masBajo.nombre}
                          </span>
                          <span className="shrink-0 text-lg font-bold tabular-nums text-amber-800">
                            {promediosColaborador.masBajo.promedioDiario} /día
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-slate-600">
                          {promediosColaborador.masBajo.total.toLocaleString('es-SV')} gestiones ·{' '}
                          {promediosColaborador.masBajo.diasActivos} día(s) con actividad
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {(() => {
                      const metaReq = kpiExigidoColaborador?.metaPorAgenteDia ?? 0
                      const maxProm = Math.max(
                        0.1,
                        metaReq,
                        ...promediosColaborador.ranking.map((r) => r.promedioDiario)
                      )
                      return promediosColaborador.ranking.map((r, idx) => {
                        const esMax =
                          promediosColaborador.masAlto?.email === r.email
                        const esMin =
                          promediosColaborador.ranking.length > 1 &&
                          promediosColaborador.masBajo?.email === r.email
                        const cumpleKpi = metaReq > 0 ? r.promedioDiario >= metaReq : true
                        const widthPct = Math.max(
                          3,
                          Math.round((r.promedioDiario / maxProm) * 100)
                        )
                        const barCls = esMax
                          ? 'bg-emerald-600'
                          : esMin
                            ? 'bg-amber-600'
                            : 'bg-mtps-navy'
                        return (
                          <div key={r.email} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                                <span className="w-4 shrink-0 tabular-nums text-[11px] text-slate-400">
                                  {idx + 1}.
                                </span>
                                <span className="truncate" title={r.nombre}>{r.nombre}</span>
                                {esMax && (
                                  <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Más alto
                                  </span>
                                )}
                                {esMin && (
                                  <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                    Más bajo
                                  </span>
                                )}
                                {metaReq > 0 && (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      cumpleKpi
                                        ? 'bg-sky-50 text-mtps-navy'
                                        : 'bg-rose-50 text-rose-800'
                                    }`}
                                  >
                                    {cumpleKpi ? `Sobre KPI (${metaReq})` : `Bajo KPI (${metaReq})`}
                                  </span>
                                )}
                              </span>
                              <span className="shrink-0 tabular-nums text-slate-600">
                                <strong className="font-semibold text-mtps-navy">
                                  {r.promedioDiario} /día
                                </strong>{' '}
                                <span className="text-[11px] text-slate-400">
                                  ({r.total} total)
                                </span>
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${barCls} transition-all`}
                                style={{ width: `${widthPct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })
                    })()}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* SECCIÓN 3: ESTADÍSTICO DE PAUSAS */}
          <section className="space-y-4 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="border-b border-mtps-line pb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                3. Estadístico de Pausas y Estados de Calificación
              </h3>
              <p className="text-xs text-slate-500">
                Consolidado semanal de pausas bloqueantes (Alimentación, Baño,
                Descanso, Capacitación, Misión Oficial, Clínica) y estados de
                calificación (En Correo / En Buzón). {NOTA_EXCESO_PAUSAS_CC}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Total registros
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-mtps-navy">
                  {resPausas.total.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Acumulado: {fmtDuracionSeg(resPausas.tiempoTotalSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pausas bloqueantes
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {resPausas.pausasBloqueantes.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Tiempo: {fmtDuracionSeg(totalesPausasTiempo.pausasSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  En Correo / Buzón
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-blue-800">
                  {resPausas.calificaciones.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Tiempo: {fmtDuracionSeg(totalesPausasTiempo.correoBuzonSeg)}
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pausas excedidas
                </p>
                <p
                  className={`mt-1 text-2xl font-bold tabular-nums ${
                    resPausas.excedidas > 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {resPausas.excedidas.toLocaleString('es-SV')}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  Cumplimiento: {cumplimientoPausasPct}%
                </p>
              </div>

              <div className="rounded-lg border border-mtps-line bg-slate-50/60 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Promedio por registro
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-800">
                  {fmtDuracionSeg(resPausas.tiempoPromedioSeg)}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  En curso: {resPausas.enCurso}
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Estadístico por tipo de pausa */}
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <div className="border-b border-mtps-line bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Por tipo de pausa / estado
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-2 text-left">Pausa / Estado</th>
                      <th className="px-2 py-2 text-right">Cant.</th>
                      <th className="px-2 py-2 text-right">Exced.</th>
                      <th className="px-2 py-2 text-right">T. Total</th>
                      <th className="px-3 py-2 text-right">Prom.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resPausas.porTipo.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin pausas registradas en el período.
                        </td>
                      </tr>
                    ) : (
                      resPausas.porTipo.map((t) => (
                        <tr key={t.tipo} className="hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <span className="font-medium text-slate-800">
                              {t.label}
                            </span>
                            <span className="ml-1.5 text-[10px] uppercase text-slate-400">
                              {t.categoria === 'CALIFICACION'
                                ? 'Calificación'
                                : 'Bloqueante'}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                            {t.cantidad}
                          </td>
                          <td
                            className={`px-2 py-2 text-right tabular-nums ${
                              t.excedidas > 0
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {t.excedidas}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {fmtDuracionSeg(t.tiempoTotalSeg)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                            {fmtDuracionSeg(t.promedioSeg)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Estadístico de pausas por colaborador */}
              <div className="overflow-x-auto rounded-lg border border-mtps-line">
                <div className="border-b border-mtps-line bg-slate-50 px-3 py-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                  Pausas por colaborador
                </div>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50/60 text-[11px] font-semibold uppercase text-slate-500">
                    <tr className="border-b border-mtps-line">
                      <th className="px-3 py-2 text-left">Colaborador</th>
                      <th className="px-2 py-2 text-right">Pausas</th>
                      <th className="px-2 py-2 text-right">Correo/Buzón</th>
                      <th className="px-2 py-2 text-right">Exced.</th>
                      <th className="px-3 py-2 text-right">Tiempo total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {resPausas.porColaborador.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-6 text-center text-slate-400"
                        >
                          Sin actividad de pausas por colaborador.
                        </td>
                      </tr>
                    ) : (
                      resPausas.porColaborador.map((c) => (
                        <tr key={c.email} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-medium text-slate-800" title={c.nombre}>
                            {c.nombre}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {c.pausasBloqueantes}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({fmtDuracionSeg(c.tiempoPausasSeg)})
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                            {c.calificaciones}{' '}
                            <span className="text-[10px] text-slate-400">
                              ({fmtDuracionSeg(c.tiempoCorreoBuzonSeg)})
                            </span>
                          </td>
                          <td
                            className={`px-2 py-2 text-right tabular-nums ${
                              c.excedidas > 0
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {c.excedidas}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-mtps-navy">
                            {fmtDuracionSeg(c.tiempoTotalSeg)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* SECCIÓN 4: COMENTARIOS DEL INFORME (INCIDENTES + PISO) */}
          <section className="space-y-3 rounded-xl border border-mtps-line bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mtps-line pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy">
                  4. Comentarios del Informe (Incidentes y Piso)
                </h3>
                <p className="text-xs text-slate-500">
                  Consolidado automático desde <strong>Incidentes</strong> (formulario semanal `?page=comentarios`) y <strong>Piso</strong> (Checklists, Flash intradía y Huddle) ·{' '}
                  {totalComentarios} registro{totalComentarios === 1 ? '' : 's'}.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded border border-mtps-line text-[11px]">
                  {(['TODOS', 'Incidentes', 'Piso'] as const).map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => {
                        setOrigenComentarios(op)
                        setPaginaComentarios(1)
                      }}
                      className={`px-2.5 py-1 font-medium ${
                        origenComentarios === op
                          ? 'bg-mtps-navy text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {op === 'TODOS' ? 'Todos' : op}
                    </button>
                  ))}
                </div>
                {maxPagCom > 1 && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <button
                      type="button"
                      disabled={paginaComentarios <= 1}
                      onClick={() => setPaginaComentarios((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                    >
                      Anterior
                    </button>
                    <span className="tabular-nums">
                      Página {paginaComentarios} / {maxPagCom}
                    </span>
                    <button
                      type="button"
                      disabled={paginaComentarios >= maxPagCom}
                      onClick={() =>
                        setPaginaComentarios((p) => Math.min(maxPagCom, p + 1))
                      }
                      className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40"
                    >
                      Siguiente
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-mtps-line">
              <table className="w-full min-w-[920px] text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  <tr className="border-b border-mtps-line">
                    <th className="px-3 py-2 text-left">Origen</th>
                    <th className="px-3 py-2 text-left">Folio / Sem.</th>
                    <th className="px-3 py-2 text-left">Fecha</th>
                    <th className="px-3 py-2 text-left">Categoría / KPI</th>
                    <th className="px-2 py-2 text-left">Prio.</th>
                    <th className="px-2 py-2 text-left">Turno</th>
                    <th className="px-3 py-2 text-left">Agente(s)</th>
                    <th className="px-3 py-2 text-left">Descripción</th>
                    <th className="px-3 py-2 text-left">Acción / Impacto</th>
                    <th className="px-2 py-2 text-left">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {comentariosPagina.length === 0 ? (
                    <tr>
                      <td
                        colSpan={10}
                        className="px-4 py-6 text-center text-slate-400"
                      >
                        Sin comentarios de Incidentes ni Piso en este período.
                      </td>
                    </tr>
                  ) : (
                    comentariosPagina.map((com) => (
                      <tr key={com.id} className="align-top hover:bg-slate-50">
                        <td className="px-3 py-2 whitespace-nowrap font-semibold text-mtps-navy">
                          {com.origen}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                          <div className="font-semibold text-mtps-navy">{com.folio}</div>
                          <div className="text-[10px] text-slate-400">
                            Sem {com.semanaNum}
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums text-slate-700">
                          {com.fecha}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          <div className="font-medium">{com.categoria}</div>
                          {com.kpiAfectado && com.kpiAfectado !== '—' && (
                            <div className="text-[11px] text-slate-400">
                              {com.kpiAfectado}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 font-semibold text-slate-800">
                          {com.prioridad}
                        </td>
                        <td className="px-2 py-2 text-slate-600">
                          {com.turno}
                        </td>
                        <td className="px-3 py-2 text-slate-700">
                          {com.agentes}
                        </td>
                        <td className="max-w-xs px-3 py-2 text-slate-700">
                          {com.descripcion}
                        </td>
                        <td className="max-w-xs px-3 py-2 text-slate-600">
                          <div>{com.accion}</div>
                          {com.impactoMetricas && com.impactoMetricas !== '—' && (
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Impacto: {com.impactoMetricas}
                              {com.requiereEscalamiento === 'Si' ? ' · Escalar' : ''}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap text-slate-600">
                          {com.estado}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

            {/* 5. Quejas */}
            <SeccionQuejasInformeCc quejas={informe.quejas} />
        </>
      )}

      {/* Modal Planta Telefónica (Ingreso manual / respaldo Sheet) */}
      {modalPlantaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-planta-semanal-titulo"
        >
          <form
            onSubmit={guardarManualPlanta}
            className="w-full max-w-md rounded-xl border border-mtps-line bg-white p-5 shadow-xl"
          >
            <h3
              id="modal-planta-semanal-titulo"
              className="font-display text-sm font-bold uppercase tracking-wide text-mtps-navy"
            >
              Datos de Planta Telefónica ({desde} a {hasta})
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Si aún no has actualizado el Google Sheet{' '}
              <code>tbl_transacciones</code> o deseas ajustar los totales mostrados en
              este informe, ingrésalos aquí.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Contestadas
                </span>
                <input
                  type="number"
                  min={0}
                  value={formPlanta.contestadas}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      contestadas: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  No contestadas
                </span>
                <input
                  type="number"
                  min={0}
                  value={formPlanta.noContestadas}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      noContestadas: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Duración prom. (seg)
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formPlanta.duracionPromedioSeg}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      duracionPromedioSeg: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label>
                <span className="mb-1 block font-semibold text-slate-600">
                  Total operación (horas)
                </span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={formPlanta.totalOperacionHoras}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      totalOperacionHoras: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
              <label className="col-span-2">
                <span className="mb-1 block font-semibold text-slate-600">
                  Nivel de servicio (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={formPlanta.nivelServicioPct}
                  onChange={(e) =>
                    setFormPlanta((s) => ({
                      ...s,
                      nivelServicioPct: Number(e.target.value) || 0,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 tabular-nums"
                />
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-mtps-line pt-3">
              {plantaManual ? (
                <button
                  type="button"
                  onClick={restaurarPlantaSheet}
                  className="text-xs font-medium text-rose-700 hover:underline"
                >
                  Usar datos del Sheet / Snapshots
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalPlantaOpen(false)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-mtps-navy px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
                >
                  Guardar valores
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
