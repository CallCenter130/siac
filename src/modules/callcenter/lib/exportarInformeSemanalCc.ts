[... earlier output omitted: 1333 lines, 40701 characters dropped from the start ...]
      rightShown,
      right.color,
      right.emptyText
    )
    y += cardH + 3.8
  }

  // Par 1: Día | Hora
  drawBarListPair(
    {
      titulo: 'Gestión por Día',
      items: inf.captura.porDia.map((d) => ({
        label: `${d.label} (${d.fecha})`,
        count: d.count,
        pct: d.pct,
      })),
      color: PDF_COLORS.NAVY,
    },
    {
      titulo: 'Gestión por Hora (El Salvador)',
      items: inf.captura.porHora.map((h) => ({
        label: h.label,
        count: h.count,
        pct: h.pct,
      })),
      color: PDF_COLORS.NAVY,
    }
  )

  // Par 2: Tipo de Asesoría | Top Motivos
  drawBarListPair(
    {
      titulo: 'Gestión por Tipo de Asesoría / Servicio',
      items: inf.captura.porTipoServicio,
      color: PDF_COLORS.NAVY,
    },
    {
      titulo: 'Top Motivos de Asesoría',
      items: inf.captura.topMotivosAsesoria,
      color: PDF_COLORS.BLUE_BAR,
      emptyText: 'Sin motivos de asesoría registrados en el período.',
    }
  )

  // Par 3: Sexo | Canal de Contacto
  drawBarListPair(
    {
      titulo: 'Gestión por Sexo',
      items: inf.captura.porSexo,
      color: PDF_COLORS.INDIGO_BAR,
    },
    {
      titulo: 'Gestión por Canal de Contacto',
      items: inf.captura.porCanal,
      color: PDF_COLORS.SKY_BAR,
    }
  )

  // 2C. Matriz Gestión por Colaborador × Día
  y += 1
  checkPage(26)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.2)
  setColor(PDF_COLORS.NAVY)
  doc.text('GESTIÓN POR COLABORADOR', margin, y + 3)
  y += 5

  const fechasAll = inf.captura.porColaborador.fechas
  // Mostrar hasta 14 columnas diarias cómodamente (en un rango estándar Jue-Mié son 7)
  const fechasCols = fechasAll.slice(0, 14)
  const numW = 7
  const totalColW = 16
  const colabNameW = fechasCols.length > 9 ? 44 : 56
  const fechaAreaW = contentW - numW - colabNameW - totalColW
  const fechaColW = fechasCols.length > 0 ? fechaAreaW / fechasCols.length : 0

  const drawColabHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(fechasCols.length > 9 ? 5.8 : 6.6)
    setColor(PDF_COLORS.SLATE_700)
    doc.text('#', margin + 2.5, y + 4.3)
    doc.text('COLABORADOR', margin + numW + 1.5, y + 4.3)
    fechasCols.forEach((f, idx) => {
      const cx = margin + numW + colabNameW + idx * fechaColW + fechaColW - 1.5
      const lbl =
        fechasCols.length > 9 ? f.slice(5).replace('-', '/') : etiquetaDiaCorto(f)
      doc.text(lbl.toUpperCase(), cx, y + 4.3, { align: 'right' })
    })
    setColor(PDF_COLORS.NAVY)
    doc.text('TOTAL', margin + contentW - 2.5, y + 4.3, { align: 'right' })
    y += 6.2
  }

  drawColabHeader()

  if (inf.captura.porColaborador.filas.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 9, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin gestiones registradas en el período.', margin + contentW / 2, y + 5.7, {
      align: 'center',
    })
    y += 11
  } else {
    inf.captura.porColaborador.filas.forEach((row, idx) => {
      if (checkPage(5.4)) {
        drawColabHeader()
      }
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      // Fondo suave columna Total
      setFill(PDF_COLORS.MIST)
      doc.rect(margin + contentW - totalColW, y + 0.1, totalColW - 0.1, 5.0, 'F')

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(String(idx + 1), margin + 2.5, y + 3.6)

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.SLATE_800)
      doc.text(
        truncText(doc, row.nombre, colabNameW - 3),
        margin + numW + 1.5,
        y + 3.6
      )

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      fechasCols.forEach((f, fIdx) => {
        const cx = margin + numW + colabNameW + fIdx * fechaColW + fechaColW - 1.5
        doc.text(String(row.porDia[f] || 0), cx, y + 3.6, { align: 'right' })
      })

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.NAVY)
      doc.text(fmtNum(row.total), margin + contentW - 2.5, y + 3.6, { align: 'right' })
      y += 5.2
    })

    // Fila TOTAL
    if (checkPage(6.2)) {
      drawColabHeader()
    }
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.3)
    doc.rect(margin, y, contentW, 5.8, 'FD')
    setFill(PDF_COLORS.MIST)
    doc.rect(margin + contentW - totalColW, y + 0.1, totalColW - 0.1, 5.6, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('TOTAL', margin + numW + 1.5, y + 4.0)
    fechasCols.forEach((f, fIdx) => {
      const cx = margin + numW + colabNameW + fIdx * fechaColW + fechaColW - 1.5
      doc.text(
        fmtNum(inf.captura.porColaborador.totalesDia[f] || 0),
        cx,
        y + 4.0,
        { align: 'right' }
      )
    })
    doc.text(
      fmtNum(inf.captura.porColaborador.totalGeneral),
      margin + contentW - 2.5,
      y + 4.0,
      { align: 'right' }
    )
    y += 8.5
  }

  // 2D. Gráfico Promedio diario por colaborador (Más alto vs. Más bajo) + KPI exigido
  const promediosColab = resumirPromediosColaboradorCc(
    inf.captura.porColaborador.filas,
    inf.captura.porColaborador.fechas,
    {
      soloDiasHabiles: opts?.soloDiasHabiles ?? true,
      excluirMaxGestiones: opts?.excluirMaxGestiones ?? 0,
    }
  )

  if (promediosColab.ranking.length > 0) {
    const kpiMeta =
      opts?.kpiExigidoMeta ??
      (() => {
        const res = calcularMetaDiariaLlamadasCc({
          modo: 'AUTO_RANGO',
          manualUmbral: 0,
          totalLlamadasPlanta: inf.planta.totalLlamadas,
          totalLlamadasSiac: 0,
          totalGestiones: promediosColab.totalEquipo,
          dias: promediosColab.diasPeriodo,
          agentesActivos: promediosColab.ranking.length,
          colaboradoresEvaluados: COLABORADORES_EVALUADOS_DEFAULT,
          pisoGestionesDia: PISO_GESTIONES_DIA_DEFAULT,
        })
        return {
          metaPorAgenteDia: res.metaPorAgenteDia,
          fuente: res.fuente,
          totalRecibidas: res.totalRecibidas,
          dias: res.dias,
          agentesActivos: res.agentesActivos,
          metaPorDemanda: res.metaPorDemanda,
          pisoGestionesDia: res.pisoGestionesDia,
          pisoAplicado: res.pisoAplicado,
          modo: res.modo,
        }
      })()

    const headerPromH = 38
    checkPage(headerPromH + 22)

    // Tarjeta contenedora superior (Título, KPI exigido, y tarjetas Más alto / Más bajo)
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)

    // Encabezado + KPI badge
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.2)
    setColor(PDF_COLORS.NAVY)
    doc.text(
      'PROMEDIO DIARIO POR COLABORADOR (MÁS ALTO VS. MÁS BAJO)',
      margin,
      y + 3
    )

    const baseTexto =
      promediosColab.soloDiasHabiles && promediosColab.diasHabiles > 0
        ? `${promediosColab.diasPeriodo} días hábiles L–V (${promediosColab.diasCalendario} cal., sin Sáb–Dom)`
        : `${promediosColab.diasPeriodo} días calendario`
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      pdfSafeText(
        `Base: ${baseTexto} · Equipo: ${promediosColab.promedioEquipoDiarioTotal} gest./día (${promediosColab.promedioEquipo} gest./día por gestor)`
      ),
      margin,
      y + 7.2
    )

    // Caja KPI exigido al colaborador
    const kpiBoxW = 72
    const kpiBoxX = margin + contentW - kpiBoxW
    setFill(PDF_COLORS.MIST)
    setDraw(PDF_COLORS.NAVY)
    doc.setLineWidth(0.25)
    doc.roundedRect(kpiBoxX, y, kpiBoxW, 11.5, 1.5, 1.5, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('KPI EXIGIDO AL COLABORADOR', kpiBoxX + kpiBoxW - 2.5, y + 3.8, {
      align: 'right',
    })
    doc.setFontSize(8.8)
    doc.text(
      `${kpiMeta.metaPorAgenteDia} gest./día`,
      kpiBoxX + kpiBoxW - 2.5,
      y + 8,
      { align: 'right' }
    )
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.9)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      pdfSafeText(
        `${kpiMeta.fuente}: ${describirFormulaMetaKpiCc({
          modo: kpiMeta.modo ?? 'AUTO_RANGO',
          totalRecibidas: kpiMeta.totalRecibidas,
          dias: kpiMeta.dias,
          agentesActivos: kpiMeta.agentesActivos,
          metaPorAgenteDia: kpiMeta.metaPorAgenteDia,
          metaPorDemanda: kpiMeta.metaPorDemanda,
          pisoGestionesDia: kpiMeta.pisoGestionesDia,
          pisoAplicado: kpiMeta.pisoAplicado,
        })}`
      ),
      kpiBoxX + kpiBoxW - 2.5,
      y + 10.6,
      { align: 'right' }
    )

    y += 14

    // Dos tarjetas: Más alto (verde) y Más bajo (ámbar)
    const halfW = (contentW - 3.5) / 2
    const hlH = 15.5
    if (promediosColab.masAlto) {
      setFill(PDF_COLORS.EMERALD_BG)
      setDraw(PDF_COLORS.EMERALD_LINE)
      doc.setLineWidth(0.25)
      doc.roundedRect(margin, y, halfW, hlH, 1.6, 1.6, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.EMERALD_TEXT)
      doc.text('PROMEDIO DIARIO MÁS ALTO', margin + 3, y + 4.5)

      doc.setFontSize(9.5)
      setColor(PDF_COLORS.SLATE_900)
      doc.text(
        truncText(doc, promediosColab.masAlto.nombre, halfW - 28),
        margin + 3,
        y + 10
      )
      doc.setFontSize(11)
      setColor(PDF_COLORS.EMERALD_TEXT)
      doc.text(
        `${promediosColab.masAlto.promedioDiario} /día`,
        margin + halfW - 3,
        y + 10,
        { align: 'right' }
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${fmtNum(promediosColab.masAlto.total)} gestiones · ${promediosColab.masAlto.diasActivos} día(s) con actividad`,
        margin + 3,
        y + 13.7
      )
    }

    if (promediosColab.masBajo) {
      const rx = margin + halfW + 3.5
      setFill(PDF_COLORS.AMBER_BG)
      setDraw(PDF_COLORS.AMBER_LINE)
      doc.setLineWidth(0.25)
      doc.roundedRect(rx, y, halfW, hlH, 1.6, 1.6, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.5)
      setColor(PDF_COLORS.AMBER_TEXT)
      doc.text('PROMEDIO DIARIO MÁS BAJO', rx + 3, y + 4.5)

      doc.setFontSize(9.5)
      setColor(PDF_COLORS.SLATE_900)
      doc.text(
        truncText(doc, promediosColab.masBajo.nombre, halfW - 28),
        rx + 3,
        y + 10
      )
      doc.setFontSize(11)
      setColor(PDF_COLORS.AMBER_TEXT)
      doc.text(
        `${promediosColab.masBajo.promedioDiario} /día`,
        rx + halfW - 3,
        y + 10,
        { align: 'right' }
      )
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${fmtNum(promediosColab.masBajo.total)} gestiones · ${promediosColab.masBajo.diasActivos} día(s) con actividad`,
        rx + 3,
        y + 13.7
      )
    }

    y += hlH + 4

    // Ranking de barras horizontales por colaborador
    const metaReq = kpiMeta.metaPorAgenteDia || 0
    const maxProm = Math.max(
      0.1,
      metaReq,
      ...promediosColab.ranking.map((r) => r.promedioDiario)
    )

    promediosColab.ranking.forEach((r, idx) => {
      checkPage(8.5)
      const esMax = promediosColab.masAlto?.email === r.email
      const esMin =
        promediosColab.ranking.length > 1 &&
        promediosColab.masBajo?.email === r.email
      const cumpleKpi = metaReq > 0 ? r.promedioDiario >= metaReq : true

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.2)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(`${idx + 1}.`, margin, y + 3)

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.SLATE_800)
      const nombreClip = truncText(doc, r.nombre, 78)
      doc.text(nombreClip, margin + 6, y + 3)

      let badgeX = margin + 8 + doc.getTextWidth(nombreClip)
      const drawMiniBadge = (txt: string, bg: Rgb, fg: Rgb) => {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(5.8)
        const bw = doc.getTextWidth(txt) + 3.2
        setFill(bg)
        doc.roundedRect(badgeX, y + 0.1, bw, 3.6, 0.8, 0.8, 'F')
        setColor(fg)
        doc.text(txt, badgeX + 1.6, y + 2.8)
        badgeX += bw + 1.5
      }

      if (esMax) {
        drawMiniBadge('Más alto', PDF_COLORS.EMERALD_BG, PDF_COLORS.EMERALD_TEXT)
      }
      if (esMin) {
        drawMiniBadge('Más bajo', PDF_COLORS.AMBER_BG, PDF_COLORS.AMBER_TEXT)
      }
      if (metaReq > 0) {
        drawMiniBadge(
          cumpleKpi ? `Sobre KPI (${metaReq})` : `Bajo KPI (${metaReq})`,
          cumpleKpi ? PDF_COLORS.MIST : PDF_COLORS.ROSE_BG,
          cumpleKpi ? PDF_COLORS.NAVY : PDF_COLORS.ROSE_TEXT
        )
      }

      // Valores a la derecha
      const totalStr = ` (${fmtNum(r.total)} total)`
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      setColor(PDF_COLORS.SLATE_400)
      doc.text(totalStr, margin + contentW, y + 3, { align: 'right' })
      const totStrW = doc.getTextWidth(totalStr)

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      setColor(PDF_COLORS.NAVY)
      doc.text(`${r.promedioDiario} /día`, margin + contentW - totStrW, y + 3, {
        align: 'right',
      })

      // Barra de progreso
      const barY = y + 4.3
      setFill(PDF_COLORS.BG_TRACK)
      doc.roundedRect(margin, barY, contentW, 2.3, 1, 1, 'F')
      const barFillW = Math.max(3, (r.promedioDiario / maxProm) * contentW)
      setFill(
        esMax
          ? PDF_COLORS.EMERALD
          : esMin
            ? PDF_COLORS.AMBER
            : PDF_COLORS.NAVY
      )
      doc.roundedRect(margin, barY, barFillW, 2.3, 1, 1, 'F')

      y += 8.2
    })
    y += 3
  }

  // =====================================================================
  // SECCIÓN 3: ESTADÍSTICO DE PAUSAS Y ESTADOS DE CALIFICACIÓN
  // =====================================================================
  const rp = inf.pausas
  const totalPausasSeg = rp.porColaborador.reduce(
    (s, col) => s + col.tiempoPausasSeg,
    0
  )
  const totalCorreoBuzonSeg = rp.porColaborador.reduce(
    (s, col) => s + col.tiempoCorreoBuzonSeg,
    0
  )
  const cumplimientoPausasPct =
    rp.total === 0
      ? 100
      : Math.round(((Math.max(0, rp.total - rp.excedidas)) / rp.total) * 1000) / 10

  drawSectionHeader(
    '3. ESTADÍSTICO DE PAUSAS Y ESTADOS DE CALIFICACIÓN',
    `Consolidado semanal de pausas bloqueantes (Alimentación, Baño, Descanso, Capacitación, Misión Oficial, Clínica) y estados de calificación (En Correo / En Buzón). ${NOTA_EXCESO_PAUSAS_CC}`
  )

  const gap5 = 2.4
  const kpi5W = (contentW - gap5 * 4) / 5
  const kpi5H = 16.5
  checkPage(kpi5H + 4)

  drawKpiCard(margin, y, kpi5W, kpi5H, 'Total registros', fmtNum(rp.total), {
    subText: `Acumulado: ${fmtDuracionSeg(rp.tiempoTotalSeg)}`,
  })
  drawKpiCard(
    margin + (kpi5W + gap5) * 1,
    y,
    kpi5W,
    kpi5H,
    'Pausas bloq.',
    fmtNum(rp.pausasBloqueantes),
    {
      valueColor: PDF_COLORS.SLATE_800,
      subText: `Tiempo: ${fmtDuracionSeg(totalPausasSeg)}`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 2,
    y,
    kpi5W,
    kpi5H,
    'En Correo / Buzón',
    fmtNum(rp.calificaciones),
    {
      valueColor: PDF_COLORS.NAVY,
      subText: `Tiempo: ${fmtDuracionSeg(totalCorreoBuzonSeg)}`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 3,
    y,
    kpi5W,
    kpi5H,
    'Pausas excedidas',
    fmtNum(rp.excedidas),
    {
      valueColor: rp.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.EMERALD_TEXT,
      subText: `Cumplimiento: ${cumplimientoPausasPct}%`,
    }
  )
  drawKpiCard(
    margin + (kpi5W + gap5) * 4,
    y,
    kpi5W,
    kpi5H,
    'Prom. / registro',
    fmtDuracionSeg(rp.tiempoPromedioSeg),
    {
      valueColor: PDF_COLORS.SLATE_800,
      subText: `En curso: ${rp.enCurso}`,
      fontSizeVal: 11.5,
    }
  )
  y += kpi5H + 4

  // Tabla: Por tipo de pausa / estado
  const drawPausaTipoHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('POR TIPO DE PAUSA / ESTADO', margin + 2.5, y + 4.3)
    y += 6.2

    setFill(PDF_COLORS.BG_SOFT)
    doc.rect(margin, y, contentW, 5.4, 'FD')
    doc.setFontSize(6.5)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('PAUSA / ESTADO', margin + 2.5, y + 3.8)
    doc.text('CANT.', margin + 122, y + 3.8, { align: 'right' })
    doc.text('EXCED.', margin + 144, y + 3.8, { align: 'right' })
    doc.text('T. TOTAL', margin + 170, y + 3.8, { align: 'right' })
    doc.text('PROM.', margin + contentW - 2.5, y + 3.8, { align: 'right' })
    y += 5.4
  }

  checkPage(18)
  drawPausaTipoHeader()
  if (rp.porTipo.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin pausas registradas en el período.', margin + contentW / 2, y + 5.2, {
      align: 'center',
    })
    y += 10.5
  } else {
    rp.porTipo.forEach((t, idx) => {
      if (checkPage(5.4)) drawPausaTipoHeader()
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.SLATE_800)
      const catTag = t.categoria === 'CALIFICACION' ? 'Calificación' : 'Bloqueante'
      doc.text(truncText(doc, `${t.label} (${catTag})`, 104), margin + 2.5, y + 3.6)

      setColor(PDF_COLORS.NAVY)
      doc.text(String(t.cantidad), margin + 122, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', t.excedidas > 0 ? 'bold' : 'normal')
      setColor(t.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.SLATE_500)
      doc.text(String(t.excedidas), margin + 144, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(fmtDuracionSeg(t.tiempoTotalSeg), margin + 170, y + 3.6, {
        align: 'right',
      })
      doc.text(fmtDuracionSeg(t.promedioSeg), margin + contentW - 2.5, y + 3.6, {
        align: 'right',
      })
      y += 5.2
    })
    y += 3.5
  }

  // Tabla: Pausas por colaborador
  const drawPausaColabHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6.2, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.NAVY)
    doc.text('PAUSAS POR COLABORADOR', margin + 2.5, y + 4.3)
    y += 6.2

    setFill(PDF_COLORS.BG_SOFT)
    doc.rect(margin, y, contentW, 5.4, 'FD')
    doc.setFontSize(6.5)
    setColor(PDF_COLORS.SLATE_500)
    doc.text('COLABORADOR', margin + 2.5, y + 3.8)
    doc.text('PAUSAS', margin + 114, y + 3.8, { align: 'right' })
    doc.text('CORREO/BUZÓN', margin + 148, y + 3.8, { align: 'right' })
    doc.text('EXCED.', margin + 167, y + 3.8, { align: 'right' })
    doc.text('TIEMPO TOTAL', margin + contentW - 2.5, y + 3.8, { align: 'right' })
    y += 5.4
  }

  checkPage(18)
  drawPausaColabHeader()
  if (rp.porColaborador.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    setColor(PDF_COLORS.SLATE_400)
    doc.text(
      'Sin actividad de pausas por colaborador.',
      margin + contentW / 2,
      y + 5.2,
      { align: 'center' }
    )
    y += 10.5
  } else {
    rp.porColaborador.forEach((c, idx) => {
      if (checkPage(5.4)) drawPausaColabHeader()
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, 5.2, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.SLATE_800)
      doc.text(truncText(doc, c.nombre, 78), margin + 2.5, y + 3.6)

      doc.setFont('helvetica', 'normal')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(
        `${c.pausasBloqueantes} (${fmtDuracionSeg(c.tiempoPausasSeg)})`,
        margin + 114,
        y + 3.6,
        { align: 'right' }
      )
      doc.text(
        `${c.calificaciones} (${fmtDuracionSeg(c.tiempoCorreoBuzonSeg)})`,
        margin + 148,
        y + 3.6,
        { align: 'right' }
      )

      doc.setFont('helvetica', c.excedidas > 0 ? 'bold' : 'normal')
      setColor(c.excedidas > 0 ? PDF_COLORS.ROSE_TEXT : PDF_COLORS.SLATE_500)
      doc.text(String(c.excedidas), margin + 167, y + 3.6, { align: 'right' })

      doc.setFont('helvetica', 'bold')
      setColor(PDF_COLORS.NAVY)
      doc.text(fmtDuracionSeg(c.tiempoTotalSeg), margin + contentW - 2.5, y + 3.6, {
        align: 'right',
      })
      y += 5.2
    })
    y += 4
  }

  // =====================================================================
  // SECCIÓN 4: COMENTARIOS DEL INFORME (INCIDENTES Y PISO)
  // =====================================================================
  drawSectionHeader(
    '4. COMENTARIOS DEL INFORME (INCIDENTES Y PISO)',
    `Consolidado desde Incidentes (formulario semanal) y Piso (Checklists, Flash intradía y Huddle) · ${inf.comentariosUnificados.length} registro(s).`
  )

  const comCols = [
    { key: 'origen', label: 'ORIGEN', w: 16 },
    { key: 'folio', label: 'FOLIO / SEM.', w: 23 },
    { key: 'fecha', label: 'FECHA', w: 17 },
    { key: 'cat', label: 'CATEGORÍA / KPI', w: 27 },
    { key: 'prio', label: 'PRIO.', w: 10 },
    { key: 'ag', label: 'AGENTE(S)', w: 23 },
    { key: 'desc', label: 'DESCRIPCIÓN', w: 38 },
    { key: 'acc', label: 'ACCIÓN / IMPACTO', w: 26 },
    { key: 'est', label: 'ESTADO', w: contentW - 180 },
  ] as const

  const drawComHeader = () => {
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(margin, y, contentW, 6, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.1)
    setColor(PDF_COLORS.SLATE_700)
    let cx = margin
    for (const col of comCols) {
      doc.text(col.label, cx + 1.5, y + 4.1)
      cx += col.w
    }
    y += 6
  }

  checkPage(16)
  drawComHeader()

  if (inf.comentariosUnificados.length === 0) {
    setFill(PDF_COLORS.WHITE)
    setDraw(PDF_COLORS.LINE)
    doc.rect(margin, y, contentW, 8.5, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text(
      'Sin comentarios de Incidentes ni Piso en este período.',
      margin + contentW / 2,
      y + 5.5,
      { align: 'center' }
    )
    y += 10
  } else {
    doc.setFontSize(6.3)
    inf.comentariosUnificados.forEach((com, idx) => {
      doc.setFont('helvetica', 'normal')
      const accionTexto =
        com.impactoMetricas && com.impactoMetricas !== '—'
          ? `${com.accion}\nImpacto: ${com.impactoMetricas}${
              com.requiereEscalamiento === 'Si' ? ' · Escalar' : ''
            }`
          : com.accion

      const cells: string[][] = [
        doc.splitTextToSize(pdfSafeText(com.origen), comCols[0].w - 2.5),
        doc.splitTextToSize(
          pdfSafeText(`${com.folio}\nSem ${com.semanaNum}`),
          comCols[1].w - 2.5
        ),
        doc.splitTextToSize(pdfSafeText(com.fecha), comCols[2].w - 2.5),
        doc.splitTextToSize(
          pdfSafeText(
            com.kpiAfectado && com.kpiAfectado !== '—'
              ? `${com.categoria}\n${com.kpiAfectado}`
              : com.categoria
          ),
          comCols[3].w - 2.5
        ),
        doc.splitTextToSize(pdfSafeText(com.prioridad), comCols[4].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.agentes), comCols[5].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.descripcion), comCols[6].w - 2.5),
        doc.splitTextToSize(pdfSafeText(accionTexto), comCols[7].w - 2.5),
        doc.splitTextToSize(pdfSafeText(com.estado), comCols[8].w - 2.5),
      ]

      const maxLinesCell = Math.max(1, ...cells.map((c) => c.length))
      const rowH = Math.max(6, maxLinesCell * 3.1 + 2.4)

      if (checkPage(rowH + 1)) {
        drawComHeader()
      }

      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.WHITE)
      setDraw(PDF_COLORS.LINE_SOFT)
      doc.setLineWidth(0.18)
      doc.rect(margin, y, contentW, rowH, 'FD')

      let cx = margin
      cells.forEach((lines, cIdx) => {
        if (cIdx === 0 || cIdx === 1 || cIdx === 4) {
          doc.setFont('helvetica', 'bold')
          setColor(cIdx === 0 || cIdx === 1 ? PDF_COLORS.NAVY : PDF_COLORS.SLATE_800)
        } else {
          doc.setFont('helvetica', 'normal')
          setColor(PDF_COLORS.SLATE_700)
        }
        doc.text(lines, cx + 1.5, y + 3.6)
        cx += comCols[cIdx].w
      })

      y += rowH
    })
  }

  // =====================================================================
  // SECCIÓN 5: QUEJAS
  // =====================================================================
  const quejas = inf.quejas
  y += 4
  drawSectionHeader(
    '5. QUEJAS',
    `Quejas registradas en SIAC (tipo de servicio «Buzón de quejas») en el período del informe · ${quejas.total} queja(s) incluida(s)${typeof quejas.totalRegistradas === 'number' && quejas.totalRegistradas !== quejas.total ? ` de ${quejas.totalRegistradas} registrada(s)` : ''}. Solo se incluyen las quejas ya revisadas (aprobadas o monitoreadas). Una queja con varios motivos cuenta en cada motivo.`
  )
  {
    const nota = quejas.excluidas ? notaExcluidasQuejasCc(quejas.excluidas) : ''
    const aviso = !quejas.revisionDisponible && quejas.total > 0
      ? 'No se pudo leer el estado de revisión: se muestran todas las quejas registradas.'
      : nota
    if (aviso) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.AMBER_TEXT)
      const lines = doc.splitTextToSize(pdfSafeText(aviso), contentW) as string[]
      doc.text(lines, margin, y + 2)
      y += lines.length * 3.2 + 2
    }
  }

  const drawMiniTabla = (
    x: number,
    w: number,
    titulo: string,
    col: string,
    filas: Array<{ key: string; label: string; count: number; pct: number }>
  ): number => {
    let yy = y
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.NAVY)
    doc.text(pdfSafeText(titulo), x, yy + 3)
    yy += 4.5
    setFill(PDF_COLORS.BG_SOFT)
    setDraw(PDF_COLORS.LINE)
    doc.setLineWidth(0.25)
    doc.rect(x, yy, w, 5.5, 'FD')
    doc.setFontSize(6.3)
    setColor(PDF_COLORS.SLATE_700)
    doc.text(col, x + 1.5, yy + 3.8)
    doc.text('CANT.', x + w - 16, yy + 3.8, { align: 'right' })
    doc.text('%', x + w - 2, yy + 3.8, { align: 'right' })
    yy += 5.5
    doc.setFont('helvetica', 'normal')
    if (filas.length === 0) {
      doc.rect(x, yy, w, 6, 'D')
      setColor(PDF_COLORS.SLATE_400)
      doc.text('Sin quejas en este período.', x + w / 2, yy + 4, { align: 'center' })
      yy += 6
    }
    for (const f of filas) {
      const lines: string[] = doc.splitTextToSize(pdfSafeText(f.label), w - 22)
      const h = Math.max(5, lines.length * 3 + 2)
      doc.rect(x, yy, w, h, 'D')
      setColor(PDF_COLORS.SLATE_700)
      doc.text(lines, x + 1.5, yy + 3.4)
      doc.text(String(f.count), x + w - 16, yy + 3.4, { align: 'right' })
      doc.text(`${f.pct.toLocaleString('es-SV', { maximumFractionDigits: 1 })} %`, x + w - 2, yy + 3.4, { align: 'right' })
      yy += h
    }
    return yy
  }

  checkPage(30)
  {
    const gap = 4
    const w = (contentW - gap) / 2
    const y1 = drawMiniTabla(margin, w, 'Por dirección denunciada', 'DIRECCIÓN', quejas.porDireccion)
    const y2 = drawMiniTabla(margin + w + gap, w, 'Por motivo', 'MOTIVO', quejas.porMotivo)
    y = Math.max(y1, y2) + 5
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  setColor(PDF_COLORS.NAVY)
  checkPage(16)
  doc.text('Detalle de las quejas', margin, y + 3)
  y += 5
  if (quejas.revisionDisponible && quejas.total > 0) {
    const rcp = quejas.revisionConteo
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.8)
    setColor(PDF_COLORS.SLATE_700)
    const txt = `Revisión de calidad: aprobadas ${rcp.APROBADA} · monitoreadas ${rcp.MONITOREADA} · con datos incompletos ${quejas.incompletas}`
    doc.text(pdfSafeText(txt), margin, y + 2)
    y += 5
  }
  if (quejas.detalle.length === 0) {
    doc.rect(margin, y, contentW, 8, 'D')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    setColor(PDF_COLORS.SLATE_400)
    doc.text('Sin quejas en este período.', margin + contentW / 2, y + 5.2, { align: 'center' })
    y += 10
  } else {
    const LH = 3.1
    // Escribe texto completo, con ajuste de línea y salto de página línea por línea (nunca se recorta).
    const escribir = (texto: string, x: number, w: number, bold = false, color: Rgb = PDF_COLORS.SLATE_700) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal')
      doc.setFontSize(6.6)
      setColor(color)
      const lines = doc.splitTextToSize(pdfSafeText(texto), w) as string[]
      for (const ln of lines) {
        checkPage(LH + 1)
        doc.text(ln, x, y + 2.4)
        y += LH
      }
    }
    quejas.detalle.forEach((d, idx) => {
      checkPage(34)
      // Encabezado de la queja: fondo suave
      setFill(idx % 2 === 1 ? PDF_COLORS.BG_SOFT : PDF_COLORS.MIST)
      setDraw(PDF_COLORS.LINE)
      doc.setLineWidth(0.2)
      doc.rect(margin, y, contentW, 6.4, 'FD')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      setColor(PDF_COLORS.NAVY)
      doc.text(pdfSafeText(`${idx + 1}. ${d.fechaSv}${d.hora ? ' ' + d.hora : ''}`), margin + 1.5, y + 4.3)
      // Ticket completo en una sola línea (se reduce la letra hasta que quepa)
      doc.setFont('courier', 'normal')
      let fs = 7
      const maxTicketW = 62
      doc.setFontSize(fs)
      while (fs > 4.5 && doc.getTextWidth(d.ticket || '—') > maxTicketW) {
        fs -= 0.3
        doc.setFontSize(fs)
      }
      setColor(PDF_COLORS.SLATE_800)
      doc.text(d.ticket || '—', margin + 34, y + 4.3)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6.6)
      const estadoTxt = d.estadoRevision ? LABEL_ESTADO_REVISION_QUEJA[d.estadoRevision] : 'Revisión no disponible'
      setColor(d.estadoRevision === 'APROBADA' ? PDF_COLORS.EMERALD_TEXT : d.estadoRevision === 'PENDIENTE_REVISION' ? PDF_COLORS.AMBER_TEXT : PDF_COLORS.NAVY)
      doc.text(pdfSafeText(estadoTxt), pageW - margin - 1.5, y + 4.3, { align: 'right' })
      y += 7.2
      const w = contentW - 3
      const x = margin + 1.5
      escribir(`Dirección: ${d.direccion}${d.sede ? ` · Sede: ${d.sede}` : ''}`, x, w, true)
      escribir(`Motivos: ${d.motivos.length ? d.motivos.join(' · ') : '—'}`, x, w)
      escribir(`Canal / servicio: ${d.canal || '—'} / ${d.tipoServicio || '—'} · Colaborador: ${d.colaborador || '—'}`, x, w)
      if (d.datosFaltantes.length) escribir(`Datos incompletos: falta ${d.datosFaltantes.join(', ')}`, x, w, true, PDF_COLORS.ROSE_TEXT)
      escribir('Resumen / comentario del usuario:', x, w, true, PDF_COLORS.SLATE_500)
      escribir(d.resumen || '—', x + 2, w - 2)
      escribir('Comentario del agente:', x, w, true, PDF_COLORS.SLATE_500)
      escribir(d.comentarioColaborador || '—', x + 2, w - 2)
      const r = d.revision
      if (r) {
        escribir(
          `Revisión: ${LABEL_ESTADO_REVISION_QUEJA[r.estado]} · ${r.revisadoPorNombre || r.revisadoPorEmail}${r.revisadoEn ? ' · ' + fechaHoraSvLegible(r.revisadoEn) : ''}`,
          x, w, true, PDF_COLORS.SLATE_500
        )
        if (r.comentario) escribir(`Comentario del supervisor: ${r.comentario}`, x + 2, w - 2)
        if (r.resultado) escribir(`Resultado de Monitoreo: ${LABEL_RESULTADO_MONITOREO_QUEJA[r.resultado]}${r.observacionMonitoreo ? ' — ' + r.observacionMonitoreo : ''}`, x + 2, w - 2)
        if (r.modificadaTrasRevision) escribir('Modificada después de esta revisión: conviene revisarla de nuevo.', x + 2, w - 2, true, PDF_COLORS.AMBER_TEXT)
      } else if (d.estadoRevision) {
        escribir('Sin revisión del supervisor todavía.', x, w, false, PDF_COLORS.AMBER_TEXT)
      }
      y += 2.5
    })
  }

  // Pie de página en todas las páginas
  const totalPages = doc.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    setDraw(PDF_COLORS.LINE_SOFT)
    doc.setLineWidth(0.25)
    doc.line(margin, pageH - 10, pageW - margin, pageH - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    setColor(PDF_COLORS.SLATE_500)
    doc.text(
      `Ministerio de Trabajo y Previsión Social · SIAC Call Center 130 · Semana #${inf.semanaNum}`,
      margin,
      pageH - 6
    )
    doc.text(`Página ${i} de ${totalPages}`, pageW - margin, pageH - 6, {
      align: 'right',
    })
  }

  doc.save(`INFORME_SEMANAL_CC_${inf.desde}_${inf.hasta}.pdf`)
}
