import {
  formatDurationHuman,
  getLocalDateKey,
  ListenerTrendsSummary,
  PeriodViewAnalytics,
} from './listenerAnalytics';

const triggerFileDownload = (content: string, filename: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

const csvCell = (val: unknown): string => {
  const str = String(val ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export function downloadAnalyticsCsv(
  summary: ListenerTrendsSummary,
  view: PeriodViewAnalytics,
  stationName: string
): void {
  const dateStamp = getLocalDateKey();
  const rows: string[] = [];

  rows.push(['REPORTE DE AUDIENCIA Y ESTADÍSTICAS', stationName].map(csvCell).join(','));
  rows.push(['Período seleccionado', view.period.label].map(csvCell).join(','));
  rows.push(['Generado el', new Date().toLocaleString('es-ES')].map(csvCell).join(','));
  rows.push('');

  rows.push(['RESUMEN DE SESIONES POR PERÍODO', 'Sesiones', 'Promedio Diario', 'Pico Simultáneo', 'Tiempo Total Conectado', 'Promedio por Sesión'].map(csvCell).join(','));
  const allPeriods = [
    summary.periods.daily,
    summary.periods.days7,
    summary.periods.days15,
    summary.periods.monthly,
  ];
  allPeriods.forEach((p) => {
    rows.push(
      [
        p.label,
        p.sessions,
        p.avgDailySessions,
        p.peakListeners,
        formatDurationHuman(p.totalSeconds),
        formatDurationHuman(p.avgSessionSeconds),
      ]
        .map(csvCell)
        .join(',')
    );
  });
  rows.push('');

  rows.push(['PAÍSES CONECTADOS', 'Código ISO', 'Sesiones', 'Tiempo Conectado', 'Segundos', 'Participación (%)'].map(csvCell).join(','));
  if (view.countries.length === 0) {
    rows.push(['Sin datos de país registrados aún en este período', '', 0, '0s', 0, '0%'].map(csvCell).join(','));
  } else {
    view.countries.forEach((c) => {
      rows.push(
        [
          `${c.flagEmoji} ${c.name}`,
          c.code,
          c.sessions,
          formatDurationHuman(c.seconds),
          c.seconds,
          `${c.percentage}%`,
        ]
          .map(csvCell)
          .join(',')
      );
    });
  }
  rows.push('');

  rows.push(['TIEMPO DE CONEXIÓN POR SECCIÓN', 'ID Sección', 'Vistas / Visitas', 'Tiempo Total', 'Segundos', 'Promedio por Visita', 'Participación (%)'].map(csvCell).join(','));
  if (view.sections.length === 0) {
    rows.push(['Sin datos por sección registrados aún en este período', '', 0, '0s', 0, '0s', '0%'].map(csvCell).join(','));
  } else {
    view.sections.forEach((s) => {
      rows.push(
        [
          s.label,
          s.id,
          s.views,
          formatDurationHuman(s.seconds),
          s.seconds,
          formatDurationHuman(s.avgSecondsPerView),
          `${s.percentage}%`,
        ]
          .map(csvCell)
          .join(',')
      );
    });
  }
  rows.push('');

  rows.push(['DESGLOSE DIARIO', 'Sesiones / Oyentes', 'Pico Simultáneo', 'Tiempo Conectado', 'Segundos', 'WhatsApp (Drive)', 'Pedidos WhatsApp', 'Mensajes Chat'].map(csvCell).join(','));
  view.days.forEach((d) => {
    rows.push(
      [
        d.date,
        d.totalListeners,
        d.peakListeners,
        formatDurationHuman(d.totalSeconds || 0),
        d.totalSeconds || 0,
        d.whatsappMessages || 0,
        d.songRequests,
        d.chatMessages,
      ]
        .map(csvCell)
        .join(',')
    );
  });

  // UTF-8 BOM for clean Spanish characters in Excel
  const csvContent = '\uFEFF' + rows.join('\r\n');
  triggerFileDownload(
    csvContent,
    `estadisticas-${view.period.periodId}-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function downloadAnalyticsJson(
  summary: ListenerTrendsSummary,
  view: PeriodViewAnalytics,
  stationName: string
): void {
  const dateStamp = getLocalDateKey();
  const payload = {
    stationName,
    generatedAt: new Date().toISOString(),
    selectedPeriod: view.period,
    sessionSummaryByPeriod: summary.periods,
    registeredOyentesCount: summary.registeredOyentesCount,
    countries: view.countries,
    sections: view.sections,
    dailyBreakdown: view.days,
  };

  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `estadisticas-${view.period.periodId}-${dateStamp}.json`,
    'application/json;charset=utf-8;'
  );
}

const escapeHtml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function downloadAnalyticsHtmlReport(
  summary: ListenerTrendsSummary,
  view: PeriodViewAnalytics,
  stationName: string
): void {
  const dateStamp = getLocalDateKey();
  const periodsRows = [
    summary.periods.daily,
    summary.periods.days7,
    summary.periods.days15,
    summary.periods.monthly,
  ]
    .map(
      (p) => `<tr>
        <td><strong>${escapeHtml(p.label)}</strong></td>
        <td>${p.sessions}</td>
        <td>${p.avgDailySessions}</td>
        <td>${p.peakListeners}</td>
        <td>${escapeHtml(formatDurationHuman(p.totalSeconds))}</td>
        <td>${escapeHtml(formatDurationHuman(p.avgSessionSeconds))}</td>
      </tr>`
    )
    .join('');

  const countryRows =
    view.countries.length === 0
      ? '<tr><td colspan="4">Sin datos de país registrados aún en este período.</td></tr>'
      : view.countries
          .map(
            (c) => `<tr>
              <td>${escapeHtml(c.flagEmoji)} ${escapeHtml(c.name)} (${escapeHtml(c.code)})</td>
              <td>${c.sessions}</td>
              <td>${escapeHtml(formatDurationHuman(c.seconds))}</td>
              <td>${c.percentage}%</td>
            </tr>`
          )
          .join('');

  const sectionRows =
    view.sections.length === 0
      ? '<tr><td colspan="5">Sin datos de secciones registrados aún en este período.</td></tr>'
      : view.sections
          .map(
            (s) => `<tr>
              <td>${escapeHtml(s.label)}</td>
              <td>${s.views}</td>
              <td>${escapeHtml(formatDurationHuman(s.seconds))}</td>
              <td>${escapeHtml(formatDurationHuman(s.avgSecondsPerView))}</td>
              <td>${s.percentage}%</td>
            </tr>`
          )
          .join('');

  const dayRows = view.days
    .map(
      (d) => `<tr>
        <td>${escapeHtml(d.date)}</td>
        <td>${d.totalListeners}</td>
        <td>${d.peakListeners}</td>
        <td>${escapeHtml(formatDurationHuman(d.totalSeconds || 0))}</td>
        <td>${d.whatsappMessages || 0}</td>
        <td>${d.songRequests}</td>
        <td>${d.chatMessages}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Reporte de Audiencia - ${escapeHtml(stationName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    h1 { margin: 0 0 4px; font-size: 24px; }
    .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
    h2 { font-size: 16px; margin: 28px 0 10px; border-bottom: 2px solid #e2e8f0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .print-btn { padding: 8px 14px; background: #0f172a; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-weight: 700; margin-bottom: 20px; }
    @media print { .print-btn { display: none; } }
  </style>
</head>
<body>
  <button class="print-btn" onclick="window.print()">Imprimir / Guardar PDF</button>
  <h1>${escapeHtml(stationName)} — Reporte de Audiencia (${escapeHtml(view.period.label)})</h1>
  <div class="meta">Generado el ${escapeHtml(new Date().toLocaleString('es-ES'))} · Directorio de oyentes registrados: ${summary.registeredOyentesCount}</div>

  <h2>Resumen de Sesiones (Diario, 7 días, 15 días, Mensual)</h2>
  <table>
    <thead><tr><th>Período</th><th>Sesiones</th><th>Promedio Diario</th><th>Pico Máximo</th><th>Tiempo Total</th><th>Promedio/Sesión</th></tr></thead>
    <tbody>${periodsRows}</tbody>
  </table>

  <h2>Países Conectados</h2>
  <table>
    <thead><tr><th>País</th><th>Sesiones</th><th>Tiempo Conectado</th><th>Participación</th></tr></thead>
    <tbody>${countryRows}</tbody>
  </table>

  <h2>Tiempo de Conexión por Secciones</h2>
  <table>
    <thead><tr><th>Sección</th><th>Visitas</th><th>Tiempo Total</th><th>Promedio/Visita</th><th>Participación</th></tr></thead>
    <tbody>${sectionRows}</tbody>
  </table>

  <h2>Desglose Diario (${escapeHtml(view.period.label)})</h2>
  <table>
    <thead><tr><th>Fecha</th><th>Sesiones</th><th>Pico</th><th>Tiempo Conectado</th><th>WhatsApp Drive</th><th>Pedidos</th><th>Chat</th></tr></thead>
    <tbody>${dayRows}</tbody>
  </table>
</body>
</html>`;

  triggerFileDownload(
    html,
    `reporte-audiencia-${view.period.periodId}-${dateStamp}.html`,
    'text/html;charset=utf-8;'
  );
}
