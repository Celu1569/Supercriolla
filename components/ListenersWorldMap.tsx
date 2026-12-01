import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldCountriesTopo from 'world-atlas/countries-110m.json';
import {
  Compass,
  Globe2,
  Layers,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  Wifi,
  WifiOff,
  ZoomIn,
} from 'lucide-react';
import {
  CitySummaryItem,
  CountrySummaryItem,
  formatDurationHuman,
} from '../utils/listenerAnalytics';

export type MapPrecisionMode = 'countries' | 'cities';
export type MapEngineMode = 'leaflet' | 'svg';
export type FreeTileStyle = 'dark' | 'voyager' | 'osm' | 'satellite';

interface MapPinItem {
  id: string;
  kind: 'country' | 'city';
  title: string;
  subtitle: string;
  countryCode: string;
  countryName: string;
  flagEmoji: string;
  flagUrl: string | null;
  lat: number;
  lng: number;
  sessions: number;
  seconds: number;
  percentage: number;
  citiesBreakdown: CitySummaryItem[];
  isTop: boolean;
}

const TILE_PROVIDERS: Record<
  FreeTileStyle,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  dark: {
    label: 'Oscuro',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 18,
  },
  voyager: {
    label: 'Claro',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 18,
  },
  osm: {
    label: 'Calles',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 18,
  },
  satellite: {
    label: 'Satélite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxZoom: 17,
  },
};

const SVG_W = 1000;
const SVG_H = 500;
const LAT_MAX = 82;
const LAT_MIN = -58;

const projectLatLngToSvg = (lat: number, lng: number): { x: number; y: number } => {
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
  const clampedLng = Math.max(-180, Math.min(180, lng));
  const x = ((clampedLng + 180) / 360) * SVG_W;
  const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * SVG_H;
  return { x, y };
};

const ringToSvgPath = (ring: number[][]): string => {
  if (!ring || ring.length < 2) return '';
  let d = '';
  let prevLng: number | null = null;
  for (let i = 0; i < ring.length; i++) {
    const [lng, lat] = ring[i];
    const { x, y } = projectLatLngToSvg(lat, lng);
    const crossedAntimeridian = prevLng !== null && Math.abs(lng - prevLng) > 180;
    d += `${i === 0 || crossedAntimeridian ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    prevLng = lng;
  }
  return `${d}Z`;
};

const buildWorldSvgPaths = (): string[] => {
  try {
    const topo = worldCountriesTopo as unknown as Topology<{
      countries: GeometryCollection;
    }>;
    const geojson = feature(topo, topo.objects.countries);
    const paths: string[] = [];
    for (const feat of geojson.features) {
      const geom = feat.geometry;
      if (!geom) continue;
      let d = '';
      if (geom.type === 'Polygon') {
        for (const ring of geom.coordinates) {
          d += ringToSvgPath(ring);
        }
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          for (const ring of poly) {
            d += ringToSvgPath(ring);
          }
        }
      }
      if (d) paths.push(d);
    }
    return paths;
  } catch {
    return [];
  }
};

const WORLD_SVG_PATHS = buildWorldSvgPaths();

const escapeHtml = (str: string): string =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const MAP_ENGINE_STORAGE_KEY = 'buenisima_map_engine_v1';

interface ListenersWorldMapProps {
  countries: CountrySummaryItem[];
  periodLabel: string;
  selectedCountryCode: string | null;
  onSelectCountryCode: (code: string | null) => void;
}

export const ListenersWorldMap: React.FC<ListenersWorldMapProps> = ({
  countries,
  periodLabel,
  selectedCountryCode,
  onSelectCountryCode,
}) => {
  const [engine, setEngine] = useState<MapEngineMode>(() => {
    try {
      const saved = localStorage.getItem(MAP_ENGINE_STORAGE_KEY);
      if (saved === 'svg' || saved === 'leaflet') return saved;
    } catch {
      // Ignore storage error
    }
    return 'leaflet';
  });
  const [precisionMode, setPrecisionMode] = useState<MapPrecisionMode>('countries');
  const [tileStyle, setTileStyle] = useState<FreeTileStyle>('dark');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [tileErrorCount, setTileErrorCount] = useState(0);

  // SVG Offline Pan & Zoom state
  const [svgView, setSvgView] = useState<{ cx: number; cy: number; zoom: number }>({
    cx: SVG_W / 2,
    cy: SVG_H / 2,
    zoom: 1,
  });
  const [hoveredSvgPinId, setHoveredSvgPinId] = useState<string | null>(null);
  const svgDragRef = useRef<{ active: boolean; startX: number; startY: number; startCx: number; startCy: number }>({
    active: false,
    startX: 0,
    startY: 0,
    startCx: SVG_W / 2,
    startCy: SVG_H / 2,
  });

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Record<string, L.Marker>>({});
  const lastFittedSignatureRef = useRef<string>('');

  const handleEngineChange = (next: MapEngineMode) => {
    setEngine(next);
    setTileErrorCount(0);
    try {
      localStorage.setItem(MAP_ENGINE_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const cityPointsCount = useMemo(
    () => countries.reduce((sum, c) => sum + (c.cities?.length || 0), 0),
    [countries]
  );

  const pins: MapPinItem[] = useMemo(() => {
    const result: MapPinItem[] = [];
    if (precisionMode === 'cities' && cityPointsCount > 0) {
      countries.forEach((country, idx) => {
        if (country.cities && country.cities.length > 0) {
          country.cities.forEach((city, cIdx) => {
            result.push({
              id: `city-${country.code}-${city.key}`,
              kind: 'city',
              title: city.name,
              subtitle: city.region ? `${city.region}, ${country.name}` : country.name,
              countryCode: country.code,
              countryName: country.name,
              flagEmoji: country.flagEmoji,
              flagUrl: country.flagUrl,
              lat: city.lat,
              lng: city.lng,
              sessions: city.sessions,
              seconds: city.seconds,
              percentage: city.percentage,
              citiesBreakdown: [],
              isTop: idx === 0 && cIdx === 0,
            });
          });
        } else if (country.lat !== null && country.lng !== null) {
          result.push({
            id: `country-${country.code}`,
            kind: 'country',
            title: country.name,
            subtitle: `País (${country.code})`,
            countryCode: country.code,
            countryName: country.name,
            flagEmoji: country.flagEmoji,
            flagUrl: country.flagUrl,
            lat: country.lat,
            lng: country.lng,
            sessions: country.sessions,
            seconds: country.seconds,
            percentage: country.percentage,
            citiesBreakdown: country.cities || [],
            isTop: idx === 0,
          });
        }
      });
      return result;
    }

    countries.forEach((country, idx) => {
      if (country.lat === null || country.lng === null) return;
      result.push({
        id: `country-${country.code}`,
        kind: 'country',
        title: country.name,
        subtitle:
          country.cities.length > 0
            ? `${country.cities.length} ciudad(es) detectada(s) · ${country.code}`
            : `Código ISO: ${country.code}`,
        countryCode: country.code,
        countryName: country.name,
        flagEmoji: country.flagEmoji,
        flagUrl: country.flagUrl,
        lat: country.lat,
        lng: country.lng,
        sessions: country.sessions,
        seconds: country.seconds,
        percentage: country.percentage,
        citiesBreakdown: country.cities || [],
        isTop: idx === 0,
      });
    });

    return result;
  }, [countries, precisionMode, cityPointsCount]);

  const maxSessions = useMemo(
    () => pins.reduce((max, p) => Math.max(max, p.sessions), 1),
    [pins]
  );

  const selectedPin = useMemo(
    () => pins.find((p) => p.id === selectedPinId) || null,
    [pins, selectedPinId]
  );

  const fitAllPins = useCallback(() => {
    if (engine === 'svg') {
      if (pins.length === 0) {
        setSvgView({ cx: SVG_W / 2, cy: SVG_H / 2, zoom: 1 });
        return;
      }
      if (pins.length === 1) {
        const pt = projectLatLngToSvg(pins[0].lat, pins[0].lng);
        setSvgView({ cx: pt.x, cy: pt.y, zoom: pins[0].kind === 'city' ? 3.5 : 2.3 });
        return;
      }
      const pts = pins.map((p) => projectLatLngToSvg(p.lat, p.lng));
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const spanX = Math.max(120, (maxX - minX) * 1.45);
      const spanY = Math.max(80, (maxY - minY) * 1.45);
      const zoom = Math.max(1, Math.min(5, Math.min(SVG_W / spanX, SVG_H / spanY)));
      setSvgView({
        cx: (minX + maxX) / 2,
        cy: (minY + maxY) / 2,
        zoom,
      });
      return;
    }

    const map = leafletMapRef.current;
    if (!map || pins.length === 0) return;
    if (pins.length === 1) {
      map.setView([pins[0].lat, pins[0].lng], pins[0].kind === 'city' ? 8 : 5, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 8, animate: true });
  }, [engine, pins]);

  const zoomToPin = useCallback(
    (pin: MapPinItem) => {
      setSelectedPinId(pin.id);
      onSelectCountryCode(pin.countryCode);
      if (engine === 'svg') {
        const pt = projectLatLngToSvg(pin.lat, pin.lng);
        setSvgView({
          cx: pt.x,
          cy: pt.y,
          zoom: pin.kind === 'city' ? 4.5 : 3.0,
        });
        return;
      }
      const map = leafletMapRef.current;
      if (map) {
        map.setView([pin.lat, pin.lng], pin.kind === 'city' ? 10 : 5, { animate: true });
        markersByIdRef.current[pin.id]?.openPopup();
      }
    },
    [engine, onSelectCountryCode]
  );

  // Initialize / tear down Leaflet instance when engine === 'leaflet'
  useEffect(() => {
    if (engine !== 'leaflet') {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
        markersByIdRef.current = {};
      }
      return;
    }

    const container = mapContainerRef.current;
    if (!container || leafletMapRef.current) return;

    const map = L.map(container, {
      center: [14.5, -68.0],
      zoom: 3,
      minZoom: 2,
      maxZoom: 18,
      worldCopyJump: true,
      zoomControl: true,
    });

    const markersLayer = L.layerGroup().addTo(map);
    leafletMapRef.current = map;
    markersLayerRef.current = markersLayer;
    lastFittedSignatureRef.current = '';

    setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      markersByIdRef.current = {};
    };
  }, [engine]);

  // Update Leaflet tile layer when tileStyle or engine changes
  useEffect(() => {
    if (engine !== 'leaflet') return;
    const map = leafletMapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const provider = TILE_PROVIDERS[tileStyle];
    setTileErrorCount(0);
    const layer = L.tileLayer(provider.url, {
      attribution: provider.attribution,
      maxZoom: provider.maxZoom,
    });
    layer.on('tileerror', () => {
      setTileErrorCount((c) => c + 1);
    });
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [engine, tileStyle]);

  // Render / update Leaflet markers whenever pins or selection change
  useEffect(() => {
    if (engine !== 'leaflet') return;
    const map = leafletMapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersByIdRef.current = {};

    pins.forEach((pin) => {
      const isSelected = selectedPinId === pin.id;
      const ratio = maxSessions > 0 ? pin.sessions / maxSessions : 0.3;
      const scale = pin.isTop ? 1.06 : 0.92 + ratio * 0.14;

      const bg = isSelected
        ? '#fbbf24'
        : pin.kind === 'city'
          ? 'rgba(15, 23, 42, 0.95)'
          : 'rgba(2, 6, 23, 0.95)';
      const fg = isSelected ? '#020617' : '#ffffff';
      const border = isSelected
        ? '#ffffff'
        : pin.kind === 'city'
          ? 'rgba(52, 211, 153, 0.85)'
          : 'rgba(56, 189, 248, 0.85)';
      const badgeBg = isSelected
        ? '#020617'
        : pin.kind === 'city'
          ? 'rgba(16, 185, 129, 0.25)'
          : 'rgba(56, 189, 248, 0.25)';
      const badgeFg = isSelected
        ? '#fcd34d'
        : pin.kind === 'city'
          ? '#6ee7b7'
          : '#7dd3fc';

      const flagHtml = pin.flagUrl
        ? `<img src="${escapeHtml(pin.flagUrl)}" alt="${escapeHtml(pin.countryName)}" style="width:18px;height:13px;border-radius:3px;object-fit:cover;border:1px solid rgba(255,255,255,0.25);flex-shrink:0;" onerror="this.style.display='none'" />`
        : `<span style="font-size:14px;line-height:1;">${escapeHtml(pin.flagEmoji)}</span>`;

      const labelText = escapeHtml(pin.kind === 'city' ? pin.title : pin.countryCode);

      const html = `
        <div style="transform:translate(-50%,-50%) scale(${scale.toFixed(2)});display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:9999px;background:${bg};color:${fg};border:1.5px solid ${border};box-shadow:0 8px 20px rgba(0,0,0,0.45);font-family:system-ui,sans-serif;white-space:nowrap;cursor:pointer;">
          ${flagHtml}
          <span style="font-size:11px;font-weight:800;max-width:110px;overflow:hidden;text-overflow:ellipsis;">${labelText}</span>
          <span style="padding:2px 6px;border-radius:9999px;background:${badgeBg};color:${badgeFg};font-size:10px;font-weight:900;line-height:1;">${pin.sessions}</span>
        </div>
      `;

      const icon = L.divIcon({
        className: 'buenisima-leaflet-pin',
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([pin.lat, pin.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : pin.isTop ? 500 : Math.round(pin.sessions),
      });

      const citiesHtml =
        pin.citiesBreakdown.length > 0
          ? `
            <div style="border-top:1px solid #e2e8f0;padding-top:6px;margin-top:6px;">
              <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Ciudades registradas</div>
              ${pin.citiesBreakdown
                .slice(0, 5)
                .map(
                  (ct) => `
                  <div style="display:flex;justify-content:space-between;font-size:11px;color:#334155;margin-bottom:2px;">
                    <span style="font-weight:700;">${escapeHtml(ct.name)}</span>
                    <span style="color:#64748b;font-weight:700;">${ct.sessions} ses. · ${escapeHtml(formatDurationHuman(ct.seconds))}</span>
                  </div>`
                )
                .join('')}
            </div>
          `
          : '';

      const popupHtml = `
        <div style="min-width:210px;font-family:system-ui,sans-serif;color:#0f172a;">
          <div style="display:flex;align-items:center;gap:8px;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:8px;">
            ${
              pin.flagUrl
                ? `<img src="${escapeHtml(pin.flagUrl)}" alt="" style="width:26px;height:18px;border-radius:3px;object-fit:cover;border:1px solid #cbd5e1;" />`
                : `<span style="font-size:20px;">${escapeHtml(pin.flagEmoji)}</span>`
            }
            <div>
              <div style="font-size:13px;font-weight:900;line-height:1.2;">${escapeHtml(pin.title)}</div>
              <div style="font-size:11px;color:#64748b;">${escapeHtml(pin.subtitle)}</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;">
            <div style="background:#f1f5f9;border-radius:8px;padding:6px 8px;">
              <div style="font-size:9px;text-transform:uppercase;font-weight:800;color:#64748b;">Sesiones</div>
              <div style="font-weight:900;">${pin.sessions} <span style="color:#0284c7;font-size:11px;">(${pin.percentage}%)</span></div>
            </div>
            <div style="background:#f1f5f9;border-radius:8px;padding:6px 8px;">
              <div style="font-size:9px;text-transform:uppercase;font-weight:800;color:#64748b;">Tiempo Total</div>
              <div style="font-weight:900;">${escapeHtml(formatDurationHuman(pin.seconds))}</div>
            </div>
          </div>
          ${citiesHtml}
        </div>
      `;

      marker.bindPopup(popupHtml, { maxWidth: 280 });
      marker.on('click', () => {
        setSelectedPinId(pin.id);
        onSelectCountryCode(pin.countryCode);
      });

      marker.addTo(group);
      markersByIdRef.current[pin.id] = marker;

      if (isSelected) {
        marker.openPopup();
      }
    });

    const sig = pins.map((p) => p.id).join('|');
    if (pins.length > 0 && sig !== lastFittedSignatureRef.current) {
      lastFittedSignatureRef.current = sig;
      if (pins.length === 1) {
        map.setView([pins[0].lat, pins[0].lng], pins[0].kind === 'city' ? 8 : 5);
      } else {
        const bounds = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 7 });
      }
    }
  }, [engine, pins, maxSessions, selectedPinId, onSelectCountryCode]);

  // Sync external country selection into active pin + camera focus
  useEffect(() => {
    if (!selectedCountryCode) return;
    const match = pins.find((p) => p.countryCode === selectedCountryCode);
    if (match) {
      zoomToPin(match);
    }
  }, [selectedCountryCode, pins, zoomToPin]);

  // SVG ViewBox computation for zoom & pan
  const svgViewBox = useMemo(() => {
    const vw = SVG_W / svgView.zoom;
    const vh = SVG_H / svgView.zoom;
    const minX = Math.max(0, Math.min(SVG_W - vw, svgView.cx - vw / 2));
    const minY = Math.max(0, Math.min(SVG_H - vh, svgView.cy - vh / 2));
    return `${minX.toFixed(1)} ${minY.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`;
  }, [svgView]);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-svg-pin="true"]')) return;
    svgDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startCx: svgView.cx,
      startCy: svgView.cy,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgDragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPx = e.clientX - svgDragRef.current.startX;
    const dyPx = e.clientY - svgDragRef.current.startY;
    const scaleX = (SVG_W / svgView.zoom) / rect.width;
    const scaleY = (SVG_H / svgView.zoom) / rect.height;
    setSvgView((prev) => ({
      ...prev,
      cx: Math.max(0, Math.min(SVG_W, svgDragRef.current.startCx - dxPx * scaleX)),
      cy: Math.max(0, Math.min(SVG_H, svgDragRef.current.startCy - dyPx * scaleY)),
    }));
  };

  const handleSvgPointerUp = () => {
    svgDragRef.current.active = false;
  };

  const hoveredSvgPin = useMemo(
    () => pins.find((p) => p.id === hoveredSvgPinId) || null,
    [pins, hoveredSvgPinId]
  );

  return (
    <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
      {/* Map Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <MapPin size={19} className="text-amber-400" />
              <span>Mapa Geográfico de Oyentes — {periodLabel}</span>
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              100% Gratuito · Sin Límite de Cuota
            </span>
          </div>
          <p className="text-xs text-gray-400 mt-0.5">
            Cambia entre el mapa OpenStreetMap gratuito o el modo SVG ultra-ligero sin consumo de red para conexiones lentas.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Engine Mode Toggle: OpenStreetMap Gratis vs SVG Offline Bajo Consumo */}
          <div className="inline-flex bg-gray-950 p-1 rounded-xl border border-gray-800">
            <button
              type="button"
              onClick={() => handleEngineChange('leaflet')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                engine === 'leaflet'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Wifi size={13} />
              <span>OpenStreetMap Gratis</span>
            </button>
            <button
              type="button"
              onClick={() => handleEngineChange('svg')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                engine === 'svg'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <WifiOff size={13} />
              <span>Bajo Consumo (SVG)</span>
            </button>
          </div>

          {/* Precision Mode: Countries vs Cities */}
          <div className="inline-flex bg-gray-950 p-1 rounded-xl border border-gray-800">
            <button
              type="button"
              onClick={() => setPrecisionMode('countries')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                precisionMode === 'countries'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Globe2 size={13} />
              <span>Por Países</span>
            </button>
            <button
              type="button"
              onClick={() => setPrecisionMode('cities')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                precisionMode === 'cities'
                  ? 'bg-violet-500 text-white shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Compass size={13} />
              <span>Ciudades ({cityPointsCount})</span>
            </button>
          </div>

          {/* Tile Style Selector (shown in Leaflet mode) */}
          {engine === 'leaflet' && (
            <div className="inline-flex bg-gray-950 p-1 rounded-xl border border-gray-800">
              {(Object.keys(TILE_PROVIDERS) as FreeTileStyle[]).map((styleKey) => (
                <button
                  key={styleKey}
                  type="button"
                  onClick={() => setTileStyle(styleKey)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    tileStyle === styleKey ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {TILE_PROVIDERS[styleKey].label}
                </button>
              ))}
            </div>
          )}

          {/* Fit All Bounds */}
          <button
            type="button"
            disabled={pins.length === 0 && engine === 'leaflet'}
            onClick={() => {
              setSelectedPinId(null);
              onSelectCountryCode(null);
              fitAllPins();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-xs font-bold text-amber-300 transition-colors disabled:opacity-40"
          >
            <Maximize2 size={13} />
            <span>Ajustar Vista</span>
          </button>
        </div>
      </div>

      {/* Quick Focus Pills for Connected Countries */}
      {countries.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 flex-shrink-0 flex items-center gap-1">
            <Layers size={12} className="text-sky-400" />
            Enfocar:
          </span>
          {countries
            .filter((c) => c.lat !== null && c.lng !== null)
            .slice(0, 12)
            .map((c) => {
              const active = selectedCountryCode === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onSelectCountryCode(c.code);
                    const match = pins.find((p) => p.countryCode === c.code);
                    if (match) zoomToPin(match);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold flex-shrink-0 transition-all ${
                    active
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                      : 'bg-gray-950/70 text-gray-200 border-gray-800 hover:border-sky-500/40'
                  }`}
                >
                  {c.flagUrl ? (
                    <img
                      src={c.flagUrl}
                      alt={c.name}
                      className="w-4 h-3 rounded-[2px] object-cover"
                    />
                  ) : (
                    <span>{c.flagEmoji}</span>
                  )}
                  <span>{c.name}</span>
                  <span className={active ? 'text-slate-900 font-black' : 'text-sky-400'}>
                    ({c.sessions})
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {/* Tile slow/offline alert in Leaflet mode */}
      {engine === 'leaflet' && tileErrorCount >= 4 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-950/60 border border-amber-500/40 rounded-xl px-4 py-2.5 text-xs text-amber-200">
          <span>
            La conexión al servidor de mapas está lenta o interrumpida. Puedes activar el modo sin consumo de red.
          </span>
          <button
            type="button"
            onClick={() => handleEngineChange('svg')}
            className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex-shrink-0"
          >
            Cambiar a Bajo Consumo (SVG)
          </button>
        </div>
      )}

      {/* Map Viewport */}
      <div className="w-full h-[460px] lg:h-[520px] rounded-2xl overflow-hidden border border-gray-800 relative bg-slate-950">
        {engine === 'leaflet' ? (
          <div ref={mapContainerRef} className="w-full h-full z-0" />
        ) : (
          <div className="w-full h-full relative select-none bg-[radial-gradient(circle_at_50%_40%,#0f172a_0%,#020617_100%)]">
            {/* Offline SVG Zoom Controls */}
            <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSvgView((v) => ({ ...v, zoom: Math.min(6, +(v.zoom * 1.4).toFixed(2)) }))
                }
                title="Acercar mapa"
                className="w-8 h-8 rounded-lg bg-gray-900/90 hover:bg-gray-800 border border-gray-700 text-white flex items-center justify-center shadow-lg"
              >
                <Plus size={15} />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSvgView((v) => ({ ...v, zoom: Math.max(1, +(v.zoom / 1.4).toFixed(2)) }))
                }
                title="Alejar mapa"
                className="w-8 h-8 rounded-lg bg-gray-900/90 hover:bg-gray-800 border border-gray-700 text-white flex items-center justify-center shadow-lg"
              >
                <Minus size={15} />
              </button>
            </div>

            <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
              <WifiOff size={12} />
              <span>Modo Offline SVG · 0 KB de red</span>
            </div>

            <svg
              viewBox={svgViewBox}
              preserveAspectRatio="xMidYMid meet"
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerLeave={handleSvgPointerUp}
              className="w-full h-full cursor-grab active:cursor-grabbing"
              role="img"
              aria-label="Mapa mundial vectorial de oyentes"
            >
              {/* Subtle latitude/longitude grid */}
              {[-40, -20, 0, 20, 40, 60].map((lat) => {
                const { y } = projectLatLngToSvg(lat, 0);
                return (
                  <line
                    key={`lat-${lat}`}
                    x1={0}
                    y1={y}
                    x2={SVG_W}
                    y2={y}
                    stroke={lat === 0 ? 'rgba(56,189,248,0.16)' : 'rgba(148,163,184,0.08)'}
                    strokeWidth={0.6 / svgView.zoom}
                    strokeDasharray="3 3"
                  />
                );
              })}
              {[-120, -60, 0, 60, 120].map((lng) => {
                const { x } = projectLatLngToSvg(0, lng);
                return (
                  <line
                    key={`lng-${lng}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={SVG_H}
                    stroke="rgba(148,163,184,0.08)"
                    strokeWidth={0.6 / svgView.zoom}
                    strokeDasharray="3 3"
                  />
                );
              })}

              {/* Accurate Local Natural Earth Countries Vector Polygons */}
              <g>
                {WORLD_SVG_PATHS.map((d, i) => (
                  <path
                    key={i}
                    d={d}
                    fill="#1e293b"
                    stroke="#334155"
                    strokeWidth={0.65 / svgView.zoom}
                  />
                ))}
              </g>

              {/* Listener Pins */}
              {pins.map((pin) => {
                const pt = projectLatLngToSvg(pin.lat, pin.lng);
                const isSelected = selectedPinId === pin.id;
                const ratio = maxSessions > 0 ? pin.sessions / maxSessions : 0.3;
                const radius = (5.5 + ratio * 6.5) / svgView.zoom;
                const pinFill = isSelected
                  ? '#fbbf24'
                  : pin.kind === 'city'
                    ? '#34d399'
                    : '#38bdf8';

                return (
                  <g
                    key={pin.id}
                    data-svg-pin="true"
                    transform={`translate(${pt.x}, ${pt.y})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      zoomToPin(pin);
                    }}
                    onMouseEnter={() => setHoveredSvgPinId(pin.id)}
                    onMouseLeave={() => setHoveredSvgPinId(null)}
                    className="cursor-pointer"
                  >
                    {pin.isTop && (
                      <circle
                        r={radius * 1.9}
                        fill={pinFill}
                        opacity={0.22}
                      >
                        <animate
                          attributeName="r"
                          values={`${radius * 1.3};${radius * 2.4};${radius * 1.3}`}
                          dur="2.2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.35;0.05;0.35"
                          dur="2.2s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    )}
                    <circle
                      r={radius}
                      fill={pinFill}
                      stroke="#ffffff"
                      strokeWidth={(isSelected ? 2 : 1.2) / svgView.zoom}
                    />
                    <text
                      y={-radius - 4 / svgView.zoom}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize={10 / svgView.zoom}
                      fontWeight="800"
                      style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
                    >
                      {pin.kind === 'city' ? pin.title : `${pin.flagEmoji} ${pin.countryCode}`} ({pin.sessions})
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Offline SVG Selected / Hovered Detail Overlay */}
            {(selectedPin || hoveredSvgPin) && (
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 z-20 bg-gray-950/95 backdrop-blur-md border border-gray-700 rounded-2xl p-3.5 shadow-2xl text-xs">
                {(() => {
                  const active = selectedPin || hoveredSvgPin!;
                  return (
                    <>
                      <div className="flex items-center justify-between gap-2 border-b border-gray-800 pb-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-lg leading-none">{active.flagEmoji}</span>
                          <div className="min-w-0">
                            <div className="font-black text-white truncate">{active.title}</div>
                            <div className="text-[11px] text-gray-400 truncate">{active.subtitle}</div>
                          </div>
                        </div>
                        {selectedPin && (
                          <button
                            type="button"
                            onClick={() => setSelectedPinId(null)}
                            className="text-[11px] font-bold text-gray-400 hover:text-white px-2 py-0.5 rounded bg-gray-800"
                          >
                            Cerrar
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div className="bg-gray-900 rounded-lg px-2.5 py-1.5">
                          <div className="text-[10px] text-gray-400 uppercase font-bold">Sesiones</div>
                          <div className="text-sm font-black text-amber-400">
                            {active.sessions} <span className="text-sky-400 text-[11px]">({active.percentage}%)</span>
                          </div>
                        </div>
                        <div className="bg-gray-900 rounded-lg px-2.5 py-1.5">
                          <div className="text-[10px] text-gray-400 uppercase font-bold">Tiempo</div>
                          <div className="text-sm font-black text-white">
                            {formatDurationHuman(active.seconds)}
                          </div>
                        </div>
                      </div>
                      {active.citiesBreakdown.length > 0 && (
                        <div className="border-t border-gray-800 pt-2 mb-2 space-y-1 max-h-20 overflow-y-auto">
                          {active.citiesBreakdown.slice(0, 4).map((ct) => (
                            <div key={ct.key} className="flex justify-between text-[11px] text-gray-300">
                              <span className="truncate font-semibold">{ct.name}</span>
                              <span className="text-emerald-300 font-bold ml-2">
                                {ct.sessions} ses. · {formatDurationHuman(ct.seconds)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => zoomToPin(active)}
                        className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                      >
                        <ZoomIn size={13} />
                        <span>Acercar esta zona</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}

        {pins.length === 0 && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-20 bg-gray-950/90 backdrop-blur-md border border-gray-700 rounded-xl px-4 py-3 text-xs text-gray-200 shadow-xl pointer-events-none">
            <strong className="text-amber-400 block mb-0.5">Sin pines geográficos en este período</strong>
            A medida que los oyentes se conecten, aparecerán aquí sus marcadores con país, ciudad y tiempo de escucha.
          </div>
        )}
      </div>
    </div>
  );
};
