import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Clock,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Flame,
  Globe,
  Layers,
  Loader2,
  MessageCircle,
  MessageSquare,
  Radio,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import {
  AnalyticsPeriodId,
  fetchListenerAnalytics,
  formatDurationHuman,
  ListenerTrendsSummary,
  sliceAnalyticsByPeriod,
} from '../utils/listenerAnalytics';
import {
  downloadAnalyticsCsv,
  downloadAnalyticsHtmlReport,
  downloadAnalyticsJson,
} from '../utils/analyticsExport';
import { useConfig } from '../context/ConfigContext';
import { WhatsAppDriveSyncCard } from './WhatsAppDriveSyncCard';
import { ListenersWorldMap } from './ListenersWorldMap';

type ChartMetric =
  | 'totalListeners'
  | 'connectionMinutes'
  | 'peakListeners'
  | 'whatsappMessages'
  | 'engagement';

const PERIOD_OPTIONS: { id: AnalyticsPeriodId; label: string; shortLabel: string }[] = [
  { id: '1d', label: 'Hoy (Diario)', shortLabel: 'Diario' },
  { id: '7d', label: '7 Días', shortLabel: '7 Días' },
  { id: '15d', label: '15 Días', shortLabel: '15 Días' },
  { id: '30d', label: 'Mensual (30 Días)', shortLabel: 'Mensual' },
];

const formatShortDay = (isoDate: string): { weekday: string; shortDate: string } => {
  try {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekday = dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
    const shortDate = dt.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' }).replace('.', '');
    return {
      weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
      shortDate
    };
  } catch {
    return { weekday: isoDate, shortDate: '' };
  }
};

export const ListenerTrendsDashboard: React.FC = () => {
  const { config } = useConfig();
  const [summary, setSummary] = useState<ListenerTrendsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [periodId, setPeriodId] = useState<AnalyticsPeriodId>('7d');
  const [metric, setMetric] = useState<ChartMetric>('totalListeners');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(null);
  const [liveTrackInfo, setLiveTrackInfo] = useState<{ title: string; artist: string; listeners?: number } | null>(null);

  const loadTrends = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchListenerAnalytics(30);
      setSummary(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudieron cargar las estadísticas de Firestore.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLiveStatus = useCallback(async () => {
    try {
      const streamUrl = config.general.streamUrl || 'https://redradioypc.com:8011/live';
      const res = await fetch(`/api/metadata?url=${encodeURIComponent(streamUrl)}&_t=${Date.now()}`, {
        headers: { Accept: 'application/json' }
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = await res.json();
        if (data?.title) {
          setLiveTrackInfo({
            title: data.title,
            artist: data.artist || config.general.stationName,
            listeners: typeof data.listeners === 'number' ? data.listeners : undefined
          });
        }
      }
    } catch {
      // Optional live indicator
    }
  }, [config.general.streamUrl, config.general.stationName]);

  useEffect(() => {
    loadTrends();
    loadLiveStatus();
  }, [loadTrends, loadLiveStatus]);

  const activeView = useMemo(() => {
    if (!summary) return null;
    return sliceAnalyticsByPeriod(summary, periodId);
  }, [summary, periodId]);

  const days = activeView?.days || [];

  const getMetricValue = (idx: number): number => {
    const d = days[idx];
    if (!d) return 0;
    if (metric === 'connectionMinutes') return Math.round(((d.totalSeconds || 0) / 60) * 10) / 10;
    if (metric === 'peakListeners') return d.peakListeners;
    if (metric === 'whatsappMessages') return d.whatsappMessages || 0;
    if (metric === 'engagement') return d.songRequests + d.chatMessages + (d.whatsappMessages || 0);
    return d.totalListeners;
  };

  const values = days.map((_, i) => getMetricValue(i));
  const rawMax = Math.max(...values, 0);
  const yMax = rawMax === 0 ? 10 : Math.ceil(rawMax * 1.2);
  const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

  const svgW = 780;
  const svgH = 260;
  const padL = 46;
  const padR = 24;
  const padT = 24;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (idx: number) => {
    if (days.length <= 1) return padL + plotW / 2;
    return padL + (idx / (days.length - 1)) * plotW;
  };
  const getY = (val: number) => {
    if (yMax <= 0) return padT + plotH;
    return padT + plotH - (val / yMax) * plotH;
  };

  const linePoints = days.map((_, i) => ({ x: getX(i), y: getY(values[i]), val: values[i] }));
  const polylinePath =
    linePoints.length > 1
      ? linePoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    linePoints.length > 1
      ? `${polylinePath} L ${linePoints[linePoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${linePoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const activeMetricColor =
    metric === 'connectionMinutes'
      ? { stroke: '#38bdf8', fillStart: 'rgba(56, 189, 248, 0.35)', fillEnd: 'rgba(56, 189, 248, 0.0)', bar: 'rgba(56, 189, 248, 0.18)', label: 'Minutos Conectados' }
      : metric === 'peakListeners'
        ? { stroke: '#34d399', fillStart: 'rgba(52, 211, 153, 0.35)', fillEnd: 'rgba(52, 211, 153, 0.0)', bar: 'rgba(52, 211, 153, 0.18)', label: 'Pico Simultáneo' }
        : metric === 'whatsappMessages'
          ? { stroke: '#22c55e', fillStart: 'rgba(34, 197, 94, 0.35)', fillEnd: 'rgba(34, 197, 94, 0.0)', bar: 'rgba(34, 197, 94, 0.18)', label: 'WhatsApp Drive' }
          : metric === 'engagement'
            ? { stroke: '#a78bfa', fillStart: 'rgba(167, 139, 250, 0.35)', fillEnd: 'rgba(167, 139, 250, 0.0)', bar: 'rgba(167, 139, 250, 0.18)', label: 'Pedidos + Chat + WA' }
            : { stroke: '#fbbf24', fillStart: 'rgba(251, 191, 36, 0.35)', fillEnd: 'rgba(251, 191, 36, 0.0)', bar: 'rgba(251, 191, 36, 0.18)', label: 'Sesiones / Oyentes' };

  const activeDay = hoveredIdx !== null ? days[hoveredIdx] : null;
  const stationTitle = config.general.stationName || 'BUENÍSIMA 98.7 FM';

  const handleDownload = (format: 'csv' | 'json' | 'html') => {
    if (!summary || !activeView) return;
    if (format === 'csv') {
      downloadAnalyticsCsv(summary, activeView, stationTitle);
      setDownloadNotice(`CSV (${activeView.period.label}) descargado para Excel.`);
    } else if (format === 'json') {
      downloadAnalyticsJson(summary, activeView, stationTitle);
      setDownloadNotice(`Archivo JSON (${activeView.period.label}) descargado.`);
    } else {
      downloadAnalyticsHtmlReport(summary, activeView, stationTitle);
      setDownloadNotice(`Reporte HTML/PDF (${activeView.period.label}) descargado.`);
    }
    setDownloadMenuOpen(false);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  const periodCards = summary
    ? [
        {
          id: '1d' as AnalyticsPeriodId,
          title: 'Sesiones Diarias (Hoy)',
          value: summary.periods.daily.sessions,
          sub: `${formatDurationHuman(summary.periods.daily.totalSeconds)} conect.`,
          badge: `${summary.trendPercent >= 0 ? `+${summary.trendPercent}%` : `${summary.trendPercent}%`} vs ayer`,
          positive: summary.trendPercent >= 0,
          accent: 'from-amber-500/20 to-orange-500/10 border-amber-500/40 text-amber-400',
        },
        {
          id: '7d' as AnalyticsPeriodId,
          title: 'Sesiones (7 Días)',
          value: summary.periods.days7.sessions,
          sub: `Prom: ${summary.periods.days7.avgDailySessions}/día · ${formatDurationHuman(summary.periods.days7.totalSeconds)}`,
          badge: `Pico ${summary.periods.days7.peakListeners}`,
          positive: true,
          accent: 'from-sky-500/20 to-blue-500/10 border-sky-500/40 text-sky-400',
        },
        {
          id: '15d' as AnalyticsPeriodId,
          title: 'Sesiones (15 Días)',
          value: summary.periods.days15.sessions,
          sub: `Prom: ${summary.periods.days15.avgDailySessions}/día · ${formatDurationHuman(summary.periods.days15.totalSeconds)}`,
          badge: `Pico ${summary.periods.days15.peakListeners}`,
          positive: true,
          accent: 'from-violet-500/20 to-fuchsia-500/10 border-violet-500/40 text-violet-400',
        },
        {
          id: '30d' as AnalyticsPeriodId,
          title: 'Sesiones Mensuales (30 Días)',
          value: summary.periods.monthly.sessions,
          sub: `Prom: ${summary.periods.monthly.avgDailySessions}/día · ${formatDurationHuman(summary.periods.monthly.totalSeconds)}`,
          badge: `Pico ${summary.periods.monthly.peakListeners}`,
          positive: true,
          accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/40 text-emerald-400',
        },
      ]
    : [];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header + Period Selector + Export Downloads */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-gray-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 flex items-center justify-center shadow-lg">
              <BarChart3 size={21} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-white tracking-tight">Dashboard de Audiencia</h2>
              <p className="text-xs sm:text-sm text-gray-400">
                Sesiones diarias, 7, 15 y 30 días, países conectados y tiempo por sección en tiempo real.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {liveTrackInfo && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-gray-900 border border-emerald-500/30 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-gray-400">Al Aire:</span>
              <span className="font-bold text-white truncate max-w-[160px]">{liveTrackInfo.title}</span>
              {typeof liveTrackInfo.listeners === 'number' && (
                <span className="ml-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold">
                  {liveTrackInfo.listeners} en vivo
                </span>
              )}
            </div>
          )}

          {/* Download Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={!summary || !activeView}
              onClick={() => setDownloadMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors shadow-lg disabled:opacity-50"
            >
              <Download size={15} />
              <span>Descargar Estadísticas</span>
            </button>

            {downloadMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-gray-900 border border-gray-700 shadow-2xl p-2 z-30 space-y-1">
                <button
                  type="button"
                  onClick={() => handleDownload('csv')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-gray-800 text-left text-xs font-bold text-white transition-colors"
                >
                  <FileSpreadsheet size={16} className="text-emerald-400 flex-shrink-0" />
                  <div>
                    <div>Descargar CSV (Excel)</div>
                    <div className="text-[10px] font-normal text-gray-400">
                      Períodos, países, secciones y días
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('html')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-gray-800 text-left text-xs font-bold text-white transition-colors"
                >
                  <FileText size={16} className="text-amber-400 flex-shrink-0" />
                  <div>
                    <div>Reporte HTML / PDF</div>
                    <div className="text-[10px] font-normal text-gray-400">
                      Tablas listas para imprimir o PDF
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload('json')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-gray-800 text-left text-xs font-bold text-white transition-colors"
                >
                  <FileJson size={16} className="text-sky-400 flex-shrink-0" />
                  <div>
                    <div>Exportar JSON</div>
                    <div className="text-[10px] font-normal text-gray-400">
                      Datos estructurados completos
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              loadTrends();
              loadLiveStatus();
            }}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 border border-gray-700 text-sm font-bold text-white transition-colors disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {downloadNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0" />
          <span>{downloadNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-200 text-sm flex items-start gap-3">
          <AlertTriangle size={18} className="text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Error al consultar Firestore</p>
            <p className="text-xs text-red-300/90 mt-1 break-all">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Multi-Period Sessions Summary Cards: Daily / 7d / 15d / Monthly (30d) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loading && !summary
          ? PERIOD_OPTIONS.map((p) => (
              <div key={p.id} className="bg-gray-900/80 border border-gray-800 rounded-2xl p-5 shadow-lg animate-pulse">
                <div className="h-3 w-28 bg-gray-800 rounded mb-4" />
                <div className="h-8 w-16 bg-gray-800 rounded mb-3" />
                <div className="h-3 w-36 bg-gray-800 rounded" />
              </div>
            ))
          : periodCards.map((card) => {
              const isSelected = periodId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => {
                    setPeriodId(card.id);
                    setHoveredIdx(null);
                  }}
                  className={`text-left rounded-2xl p-5 border transition-all shadow-lg bg-gradient-to-br ${
                    isSelected
                      ? `${card.accent} ring-2 ring-amber-400/60 scale-[1.01]`
                      : 'from-gray-900/90 to-gray-900/60 border-gray-800 hover:border-gray-600'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-300">
                      {card.title}
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-amber-400">
                      <Users size={16} />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-3xl font-black text-white">{card.value}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        card.positive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {card.id === '1d' &&
                        (card.positive ? <TrendingUp size={11} /> : <TrendingDown size={11} />)}
                      <span>{card.badge}</span>
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">{card.sub}</p>
                </button>
              );
            })}
      </div>

      {/* Period Filter Tabs + Selected Period Detailed KPIs */}
      {activeView && (
        <div className="bg-gray-900/70 border border-gray-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400 mr-1">
              Ver estadísticas de:
            </span>
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPeriodId(opt.id);
                  setHoveredIdx(null);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  periodId === opt.id
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl px-3 py-2">
              <div className="text-gray-400 flex items-center gap-1">
                <Clock size={12} className="text-sky-400" />
                <span>Tiempo Total</span>
              </div>
              <div className="text-sm font-black text-white mt-0.5">
                {formatDurationHuman(activeView.period.totalSeconds)}
              </div>
            </div>
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl px-3 py-2">
              <div className="text-gray-400 flex items-center gap-1">
                <Activity size={12} className="text-amber-400" />
                <span>Prom / Sesión</span>
              </div>
              <div className="text-sm font-black text-white mt-0.5">
                {formatDurationHuman(activeView.period.avgSessionSeconds)}
              </div>
            </div>
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl px-3 py-2">
              <div className="text-gray-400 flex items-center gap-1">
                <Flame size={12} className="text-emerald-400" />
                <span>Pico En Vivo</span>
              </div>
              <div className="text-sm font-black text-white mt-0.5">
                {activeView.period.peakListeners}
              </div>
            </div>
            <div className="bg-gray-950/70 border border-gray-800 rounded-xl px-3 py-2">
              <div className="text-gray-400 flex items-center gap-1">
                <MessageCircle size={12} className="text-violet-400" />
                <span>Interacciones</span>
              </div>
              <div className="text-sm font-black text-white mt-0.5">
                {activeView.period.whatsappMessages +
                  activeView.period.songRequests +
                  activeView.period.chatMessages}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Google Map of Listeners by Country & City */}
      <ListenersWorldMap
        countries={activeView?.countries || []}
        periodLabel={activeView?.period.label || 'Últimos 7 Días'}
        selectedCountryCode={selectedCountryCode}
        onSelectCountryCode={setSelectedCountryCode}
      />

      {/* Countries Connected (with Flags) & Section Connection Time */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Countries Card */}
        <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-6 shadow-xl flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-gray-800">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Globe size={18} className="text-sky-400" />
                <span>Países Conectados ({activeView?.period.label || '7 Días'})</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Haz clic en un país para enfocarlo en el mapa con sus ciudades y duración de conexión.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {activeView?.countries.length ?? 0} país(es)
            </span>
          </div>

          {loading && !activeView ? (
            <div className="py-10 flex items-center justify-center text-gray-400 text-xs">
              <Loader2 size={20} className="animate-spin mr-2 text-sky-400" />
              Cargando países...
            </div>
          ) : !activeView || activeView.countries.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">
              Aún no hay sesiones con país registrado en este período. A medida que los oyentes se conecten, aparecerán aquí sus banderas y tiempos de conexión.
            </div>
          ) : (
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {activeView.countries.map((c) => {
                const isSelected = selectedCountryCode === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setSelectedCountryCode(isSelected ? null : c.code)}
                    className={`w-full text-left rounded-2xl p-3.5 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-sky-950/50 border-amber-400/80 ring-1 ring-amber-400/40'
                        : 'bg-gray-950/60 border-gray-800/90 hover:border-sky-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {c.flagUrl ? (
                          <img
                            src={c.flagUrl}
                            alt={c.name}
                            className="w-7 h-5 rounded object-cover border border-white/15 flex-shrink-0 shadow-sm"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : null}
                        <span className="text-xl leading-none" aria-hidden="true">
                          {c.flagEmoji}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{c.name}</div>
                          <div className="text-[11px] text-gray-400">
                            Código: <span className="font-mono text-gray-300">{c.code}</span> · Tiempo:{' '}
                            <strong className="text-sky-300">{formatDurationHuman(c.seconds)}</strong>
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className="text-sm font-black text-white">{c.sessions} ses.</div>
                        <div className="text-[11px] font-bold text-sky-400">{c.percentage}%</div>
                      </div>
                    </div>

                    {c.cities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {c.cities.slice(0, 4).map((ct) => (
                          <span
                            key={ct.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-900 border border-gray-800 text-[10px] text-emerald-300 font-semibold"
                          >
                            <span>{ct.name}</span>
                            <span className="text-gray-400">({ct.sessions})</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-cyan-400 rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(4, c.percentage)}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Section Connection Time Card */}
        <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-6 shadow-xl flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-gray-800">
            <div>
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Layers size={18} className="text-amber-400" />
                <span>Tiempo de Conexión por Secciones</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Permanencia acumulada de oyentes en cada sección (Web, App Móvil y Pantalla TV).
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              {formatDurationHuman(activeView?.totalSectionSeconds ?? 0)}
            </span>
          </div>

          {loading && !activeView ? (
            <div className="py-10 flex items-center justify-center text-gray-400 text-xs">
              <Loader2 size={20} className="animate-spin mr-2 text-amber-400" />
              Cargando secciones...
            </div>
          ) : !activeView || activeView.sections.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">
              Aún no se registran tiempos por sección en este período. La medición se actualiza automáticamente mientras los visitantes navegan por cada sección.
            </div>
          ) : (
            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {activeView.sections.map((sec) => (
                <div
                  key={sec.id}
                  className="bg-gray-950/60 border border-gray-800/90 rounded-2xl p-3.5 hover:border-amber-500/30 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{sec.label}</div>
                      <div className="text-[11px] text-gray-400">
                        {sec.views} visita(s) · Promedio:{' '}
                        <strong className="text-gray-200">{formatDurationHuman(sec.avgSecondsPerView)}</strong>/visita
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-black text-amber-400">
                        {formatDurationHuman(sec.seconds)}
                      </div>
                      <div className="text-[11px] font-bold text-gray-400">{sec.percentage}%</div>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(4, sec.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp & Google Drive Messaging Sync */}
      <WhatsAppDriveSyncCard onSynced={loadTrends} />

      {/* Main Chart Card: Listener Trends for Selected Period */}
      <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-6 shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <TrendingUp size={20} className="text-amber-400" />
              <span>Tendencia de Audiencia — {activeView?.period.label || 'Últimos 7 Días'}</span>
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Datos sincronizados de <code className="text-amber-300">listener_stats</code> y{' '}
              <code className="text-amber-300">messages</code> en Firestore.
            </p>
          </div>

          <div className="inline-flex bg-gray-950 p-1 rounded-xl border border-gray-800 flex-wrap gap-0.5">
            <button
              type="button"
              onClick={() => setMetric('totalListeners')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                metric === 'totalListeners' ? 'bg-amber-500 text-slate-950 shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              Sesiones
            </button>
            <button
              type="button"
              onClick={() => setMetric('connectionMinutes')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                metric === 'connectionMinutes' ? 'bg-sky-500 text-slate-950 shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              Minutos Conectados
            </button>
            <button
              type="button"
              onClick={() => setMetric('peakListeners')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                metric === 'peakListeners' ? 'bg-emerald-500 text-slate-950 shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              Pico En Vivo
            </button>
            <button
              type="button"
              onClick={() => setMetric('whatsappMessages')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                metric === 'whatsappMessages' ? 'bg-green-500 text-slate-950 shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              WhatsApp Drive
            </button>
            <button
              type="button"
              onClick={() => setMetric('engagement')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                metric === 'engagement' ? 'bg-violet-500 text-white shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              Interacción Total
            </button>
          </div>
        </div>

        {loading && !summary ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-gray-400">
            <Loader2 size={32} className="animate-spin text-amber-400 mb-3" />
            <p className="text-sm font-medium">Consultando estadísticas de los últimos 30 días en Firestore...</p>
          </div>
        ) : (
          <div className="relative">
            {activeDay && hoveredIdx !== null && (
              <div className="mb-3 sm:mb-0 sm:absolute sm:top-2 sm:right-4 z-10 bg-gray-950/95 border border-gray-700 rounded-xl px-3.5 py-2.5 shadow-xl text-xs pointer-events-none">
                <div className="font-black text-white mb-1 flex items-center gap-1.5">
                  <Calendar size={12} className="text-amber-400" />
                  <span>{formatShortDay(activeDay.date).weekday} · {activeDay.date}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                  <span className="text-gray-400">Sesiones:</span>
                  <span className="font-bold text-amber-400 text-right">{activeDay.totalListeners}</span>
                  <span className="text-gray-400">Tiempo Conectado:</span>
                  <span className="font-bold text-sky-400 text-right">{formatDurationHuman(activeDay.totalSeconds || 0)}</span>
                  <span className="text-gray-400">Pico en vivo:</span>
                  <span className="font-bold text-emerald-400 text-right">{activeDay.peakListeners}</span>
                  <span className="text-gray-400">WhatsApp (Drive):</span>
                  <span className="font-bold text-green-400 text-right">{activeDay.whatsappMessages || 0}</span>
                  <span className="text-gray-400">Pedidos + Chat:</span>
                  <span className="font-bold text-violet-400 text-right">{activeDay.songRequests + activeDay.chatMessages}</span>
                </div>
              </div>
            )}

            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full min-w-[560px] h-[260px] select-none overflow-visible"
                role="img"
                aria-label="Gráfica de tendencia de sesiones y audiencia"
              >
                <defs>
                  <linearGradient id="listenerTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={activeMetricColor.fillStart} />
                    <stop offset="100%" stopColor={activeMetricColor.fillEnd} />
                  </linearGradient>
                </defs>

                {yTicks.map((tick, i) => {
                  const y = getY(tick);
                  return (
                    <g key={i}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="rgba(255,255,255,0.07)"
                        strokeDasharray={i === 0 ? undefined : '4 4'}
                      />
                      <text
                        x={padL - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#9ca3af"
                        fontSize="11"
                        fontWeight="600"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {linePoints.map((pt, idx) => {
                  const barW = days.length > 20 ? 14 : days.length > 10 ? 22 : 34;
                  const barH = Math.max(2, padT + plotH - pt.y);
                  return (
                    <rect
                      key={`bar-${idx}`}
                      x={pt.x - barW / 2}
                      y={pt.y}
                      width={barW}
                      height={barH}
                      rx={Math.min(6, barW / 2)}
                      fill={hoveredIdx === idx ? activeMetricColor.fillStart : activeMetricColor.bar}
                      className="transition-all duration-200"
                    />
                  );
                })}

                {areaPath && <path d={areaPath} fill="url(#listenerTrendAreaGrad)" />}

                {polylinePath && (
                  <path
                    d={polylinePath}
                    fill="none"
                    stroke={activeMetricColor.stroke}
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {hoveredIdx !== null && linePoints[hoveredIdx] && (
                  <line
                    x1={linePoints[hoveredIdx].x}
                    y1={padT}
                    x2={linePoints[hoveredIdx].x}
                    y2={padT + plotH}
                    stroke="rgba(255,255,255,0.22)"
                    strokeDasharray="3 3"
                  />
                )}

                {linePoints.map((pt, idx) => {
                  const day = days[idx];
                  const { weekday, shortDate } = formatShortDay(day.date);
                  const isToday = idx === days.length - 1;
                  const isHovered = hoveredIdx === idx;
                  const showXLabel =
                    days.length <= 10 ||
                    isToday ||
                    idx === 0 ||
                    idx % (days.length > 20 ? 4 : 2) === 0;
                  const hitW = days.length > 20 ? 22 : 44;

                  return (
                    <g
                      key={day.date}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={pt.x - hitW / 2}
                        y={padT}
                        width={hitW}
                        height={plotH + padB}
                        fill="transparent"
                      />

                      {(pt.val > 0 && (days.length <= 15 || isHovered || isToday)) && (
                        <text
                          x={pt.x}
                          y={pt.y - 10}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="10.5"
                          fontWeight="800"
                        >
                          {pt.val}
                        </text>
                      )}

                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHovered ? 6.5 : days.length > 20 ? 3.5 : 5}
                        fill="#0f172a"
                        stroke={activeMetricColor.stroke}
                        strokeWidth={isHovered ? 3 : 2.2}
                      />

                      {showXLabel && (
                        <>
                          <text
                            x={pt.x}
                            y={padT + plotH + 18}
                            textAnchor="middle"
                            fill={isToday ? '#fbbf24' : '#e5e7eb'}
                            fontSize="10.5"
                            fontWeight={isToday ? '800' : '600'}
                          >
                            {isToday ? 'Hoy' : weekday}
                          </text>
                          <text
                            x={pt.x}
                            y={padT + plotH + 32}
                            textAnchor="middle"
                            fill="#6b7280"
                            fontSize="9.5"
                          >
                            {shortDate}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Daily Breakdown Table */}
      <div className="bg-gray-900/80 border border-gray-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <Radio size={16} className="text-amber-400" />
            <span>Desglose Diario — {activeView?.period.label || 'Últimos 7 Días'}</span>
          </h4>
          <span className="text-xs text-gray-400">
            Directorio de oyentes registrados: <strong className="text-white">{summary?.registeredOyentesCount ?? 0}</strong>
          </span>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-gray-950 z-10">
              <tr className="border-b border-gray-800 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                <th className="px-5 py-3">Fecha</th>
                <th className="px-5 py-3">Sesiones</th>
                <th className="px-5 py-3">Tiempo Conexión</th>
                <th className="px-5 py-3">Pico</th>
                <th className="px-5 py-3">WhatsApp (Drive)</th>
                <th className="px-5 py-3">Pedidos</th>
                <th className="px-5 py-3">Chat</th>
                <th className="px-5 py-3 w-40">Actividad</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/70 text-sm">
              {[...days].reverse().map((day) => {
                const { weekday, shortDate } = formatShortDay(day.date);
                const isToday = day.date === days[days.length - 1]?.date;
                const maxDayListeners = Math.max(...days.map((d) => d.totalListeners), 1);
                const barPct = Math.round((day.totalListeners / maxDayListeners) * 100);

                return (
                  <tr key={day.date} className="hover:bg-gray-800/40 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-white whitespace-nowrap">
                      <span className="font-bold">{isToday ? 'Hoy' : weekday}</span>{' '}
                      <span className="text-gray-400 text-xs">({shortDate})</span>
                    </td>
                    <td className="px-5 py-3.5 font-bold text-amber-400">{day.totalListeners}</td>
                    <td className="px-5 py-3.5 text-sky-300 font-semibold whitespace-nowrap">
                      {formatDurationHuman(day.totalSeconds || 0)}
                    </td>
                    <td className="px-5 py-3.5 text-emerald-400 font-semibold">{day.peakListeners}</td>
                    <td className="px-5 py-3.5 text-green-400 font-bold">{day.whatsappMessages || 0}</td>
                    <td className="px-5 py-3.5 text-gray-200">{day.songRequests}</td>
                    <td className="px-5 py-3.5 text-violet-300">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare size={13} className="opacity-70" />
                        <span>{day.chatMessages}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-orange-500 rounded-full transition-all duration-500"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
