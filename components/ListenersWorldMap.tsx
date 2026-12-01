/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Globe2,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Moon,
  Radio,
  Sun,
  ZoomIn,
} from 'lucide-react';
import {
  CitySummaryItem,
  CountrySummaryItem,
  formatDurationHuman,
} from '../utils/listenerAnalytics';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

export type MapPrecisionMode = 'countries' | 'cities';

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

interface ListenerMarkerProps {
  pin: MapPinItem;
  isSelected: boolean;
  maxSessions: number;
  onSelect: (pin: MapPinItem) => void;
  onCloseInfo: () => void;
  onZoomToPin: (pin: MapPinItem) => void;
}

const ListenerMarkerWithInfo: React.FC<ListenerMarkerProps> = ({
  pin,
  isSelected,
  maxSessions,
  onSelect,
  onCloseInfo,
  onZoomToPin,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const ratio = maxSessions > 0 ? pin.sessions / maxSessions : 0.3;
  const scaleFactor = pin.isTop ? 1.08 : 0.92 + ratio * 0.16;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: pin.lat, lng: pin.lng }}
        zIndex={isSelected ? 1000 : pin.isTop ? 500 : Math.round(pin.sessions)}
        title={`${pin.title}: ${pin.sessions} sesiones`}
        onClick={() => onSelect(pin)}
      >
        <div
          style={{ transform: `scale(${scaleFactor.toFixed(2)})` }}
          className={`group relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border shadow-xl transition-all cursor-pointer select-none ${
            isSelected
              ? 'bg-amber-400 text-slate-950 border-white ring-4 ring-amber-400/40'
              : pin.kind === 'city'
                ? 'bg-slate-900/95 text-white border-emerald-400/80 hover:border-white hover:bg-slate-800'
                : 'bg-slate-950/95 text-white border-sky-400/80 hover:border-amber-400 hover:bg-slate-900'
          }`}
        >
          {pin.isTop && !isSelected && (
            <span className="absolute -inset-1 rounded-full border border-amber-400/60 animate-ping pointer-events-none" />
          )}
          {pin.flagUrl ? (
            <img
              src={pin.flagUrl}
              alt={pin.countryName}
              className="w-5 h-3.5 rounded-[3px] object-cover border border-white/25 flex-shrink-0"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <span className="text-sm leading-none">{pin.flagEmoji}</span>
          )}
          <span className="text-[11px] font-black tracking-tight whitespace-nowrap max-w-[110px] truncate">
            {pin.kind === 'city' ? pin.title : pin.countryCode}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
              isSelected
                ? 'bg-slate-950 text-amber-300'
                : pin.kind === 'city'
                  ? 'bg-emerald-500/25 text-emerald-300'
                  : 'bg-sky-500/25 text-sky-300'
            }`}
          >
            {pin.sessions}
          </span>
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={290} onCloseClick={onCloseInfo}>
          <div className="p-1 text-slate-900 min-w-[220px]">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 mb-2">
              {pin.flagUrl ? (
                <img
                  src={pin.flagUrl}
                  alt={pin.countryName}
                  className="w-7 h-5 rounded object-cover border border-slate-300 flex-shrink-0"
                />
              ) : (
                <span className="text-xl">{pin.flagEmoji}</span>
              )}
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900 leading-tight truncate">
                  {pin.title}
                </div>
                <div className="text-[11px] font-medium text-slate-500 truncate">
                  {pin.subtitle}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs mb-2.5">
              <div className="bg-slate-100 rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] uppercase font-bold text-slate-500">Sesiones</div>
                <div className="text-sm font-black text-slate-900">
                  {pin.sessions}{' '}
                  <span className="text-[11px] font-bold text-sky-600">({pin.percentage}%)</span>
                </div>
              </div>
              <div className="bg-slate-100 rounded-lg px-2.5 py-1.5">
                <div className="text-[10px] uppercase font-bold text-slate-500">Tiempo Total</div>
                <div className="text-sm font-black text-slate-900">
                  {formatDurationHuman(pin.seconds)}
                </div>
              </div>
            </div>

            {pin.citiesBreakdown.length > 0 && (
              <div className="border-t border-slate-200 pt-2 mb-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Ciudades registradas
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {pin.citiesBreakdown.slice(0, 5).map((ct) => (
                    <div
                      key={ct.key}
                      className="flex items-center justify-between text-[11px] text-slate-700"
                    >
                      <span className="truncate font-semibold">{ct.name}</span>
                      <span className="text-slate-500 font-bold ml-2 whitespace-nowrap">
                        {ct.sessions} ses. · {formatDurationHuman(ct.seconds)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onZoomToPin(pin)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <ZoomIn size={13} />
              <span>Acercar esta zona</span>
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapViewportControllerProps {
  pins: MapPinItem[];
  focusedCountryCode: string | null;
  fitNonce: number;
  zoomTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
}

const MapViewportController: React.FC<MapViewportControllerProps> = ({
  pins,
  focusedCountryCode,
  fitNonce,
  zoomTarget,
}) => {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  const fitAllPins = useCallback(() => {
    if (!map || pins.length === 0 || !coreLib?.LatLngBounds) {
      return;
    }
    if (pins.length === 1) {
      map.panTo({ lat: pins[0].lat, lng: pins[0].lng });
      map.setZoom(pins[0].kind === 'city' ? 8 : 5);
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    pins.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, { top: 56, right: 48, bottom: 48, left: 48 });
  }, [map, pins, coreLib]);

  useEffect(() => {
    if (fitNonce > 0) {
      fitAllPins();
    }
  }, [fitNonce, fitAllPins]);

  useEffect(() => {
    if (!map || !zoomTarget) return;
    map.panTo({ lat: zoomTarget.lat, lng: zoomTarget.lng });
    map.setZoom(zoomTarget.zoom);
  }, [map, zoomTarget]);

  useEffect(() => {
    if (!map || !focusedCountryCode) return;
    const match = pins.find((p) => p.countryCode === focusedCountryCode);
    if (match) {
      map.panTo({ lat: match.lat, lng: match.lng });
      map.setZoom(match.kind === 'city' ? 8 : 5);
    }
  }, [map, focusedCountryCode, pins]);

  return null;
};

interface ListenersWorldMapProps {
  countries: CountrySummaryItem[];
  periodLabel: string;
  selectedCountryCode: string | null;
  onSelectCountryCode: (code: string | null) => void;
}

const ListenersMapCanvas: React.FC<ListenersWorldMapProps> = ({
  countries,
  periodLabel,
  selectedCountryCode,
  onSelectCountryCode,
}) => {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();

  const [precisionMode, setPrecisionMode] = useState<MapPrecisionMode>('countries');
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');
  const [colorScheme, setColorScheme] = useState<'DARK' | 'LIGHT'>('DARK');
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [fitNonce, setFitNonce] = useState(0);
  const [zoomTarget, setZoomTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);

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

  // Sync external country click into active InfoWindow pin
  useEffect(() => {
    if (!selectedCountryCode) return;
    const match = pins.find((p) => p.countryCode === selectedCountryCode);
    if (match) {
      setSelectedPinId(match.id);
    }
  }, [selectedCountryCode, pins]);

  // Trigger fit bounds when pins appear for the first time
  useEffect(() => {
    if (isLoaded && pins.length > 0 && fitNonce === 0) {
      setFitNonce(1);
    }
  }, [isLoaded, pins.length, fitNonce]);

  const handleSelectPin = useCallback(
    (pin: MapPinItem) => {
      setSelectedPinId(pin.id);
      onSelectCountryCode(pin.countryCode);
    },
    [onSelectCountryCode]
  );

  const handleZoomToPin = useCallback((pin: MapPinItem) => {
    setZoomTarget({
      lat: pin.lat,
      lng: pin.lng,
      zoom: pin.kind === 'city' ? 10 : 6,
      nonce: Date.now(),
    });
  }, []);

  const isFailed =
    loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
      {/* Map Header & Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-gray-800 pb-4">
        <div>
          <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <MapPin size={19} className="text-amber-400" />
            <span>Mapa Geográfico de Oyentes — {periodLabel}</span>
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Visualiza con precisión los países y ciudades desde donde sintonizan la emisora. Haz clic en cualquier marcador para ver detalles o acercar la zona.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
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
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Compass size={13} />
              <span>Precisión Ciudades ({cityPointsCount})</span>
            </button>
          </div>

          {/* Map Type Toggle */}
          <div className="inline-flex bg-gray-950 p-1 rounded-xl border border-gray-800">
            <button
              type="button"
              onClick={() => setMapTypeId('roadmap')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mapTypeId === 'roadmap' ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Mapa
            </button>
            <button
              type="button"
              onClick={() => setMapTypeId('hybrid')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mapTypeId === 'hybrid' ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Satélite
            </button>
            <button
              type="button"
              onClick={() => setMapTypeId('terrain')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mapTypeId === 'terrain' ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              Relieve
            </button>
          </div>

          {/* Color Scheme Toggle */}
          <button
            type="button"
            onClick={() => setColorScheme((prev) => (prev === 'DARK' ? 'LIGHT' : 'DARK'))}
            title={colorScheme === 'DARK' ? 'Cambiar a mapa claro' : 'Cambiar a mapa oscuro'}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-950 hover:bg-gray-800 border border-gray-800 text-xs font-bold text-gray-300 transition-colors"
          >
            {colorScheme === 'DARK' ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-sky-400" />}
            <span>{colorScheme === 'DARK' ? 'Claro' : 'Oscuro'}</span>
          </button>

          {/* Fit All Bounds */}
          <button
            type="button"
            disabled={pins.length === 0}
            onClick={() => {
              setSelectedPinId(null);
              onSelectCountryCode(null);
              setFitNonce((n) => n + 1);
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
                    if (c.lat !== null && c.lng !== null) {
                      setZoomTarget({
                        lat: c.lat,
                        lng: c.lng,
                        zoom: c.cities.length > 0 && precisionMode === 'cities' ? 8 : 5,
                        nonce: Date.now(),
                      });
                    }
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

      {/* Explicit Sized Map Container (CF2) */}
      <div className="w-full h-[460px] lg:h-[520px] rounded-2xl overflow-hidden border border-gray-800 relative bg-gray-950">
        {isFailed ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gray-950/90 z-10">
            <Radio size={32} className="text-amber-400 mb-3" />
            <p className="text-sm font-bold text-white">No se pudo cargar Google Maps en este momento</p>
            <p className="text-xs text-gray-400 mt-1 max-w-md">
              Verifica tu conexión a internet o los límites de cuota de tu clave de Google Maps Platform.
            </p>
          </div>
        ) : !isLoaded ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-950/80 z-10 pointer-events-none">
            <Loader2 size={28} className="animate-spin text-amber-400 mb-2" />
            <span className="text-xs font-semibold text-gray-300">Cargando mapa mundial...</span>
          </div>
        ) : null}

        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: 14.5, lng: -68.0 }}
          defaultZoom={3}
          mapTypeId={mapTypeId}
          colorScheme={colorScheme}
          gestureHandling="greedy"
          streetViewControl={false}
          fullscreenControl={true}
          mapTypeControl={false}
          style={{ width: '100%', height: '100%' }}
        >
          <MapViewportController
            pins={pins}
            focusedCountryCode={selectedCountryCode}
            fitNonce={fitNonce}
            zoomTarget={zoomTarget}
          />

          {pins.map((pin) => (
            <ListenerMarkerWithInfo
              key={pin.id}
              pin={pin}
              isSelected={selectedPinId === pin.id}
              maxSessions={maxSessions}
              onSelect={handleSelectPin}
              onCloseInfo={() => setSelectedPinId(null)}
              onZoomToPin={handleZoomToPin}
            />
          ))}
        </GoogleMap>

        {isLoaded && pins.length === 0 && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm bg-gray-950/90 backdrop-blur-md border border-gray-700 rounded-xl px-4 py-3 text-xs text-gray-200 shadow-xl">
            <strong className="text-amber-400 block mb-0.5">Sin pines geográficos en este período</strong>
            A medida que los oyentes se conecten, aparecerán aquí sus marcadores con país, ciudad y tiempo de escucha.
          </div>
        )}
      </div>
    </div>
  );
};

export const ListenersWorldMap: React.FC<ListenersWorldMapProps> = (props) => {
  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className="bg-gray-900/90 border border-gray-800 rounded-3xl p-6 shadow-xl text-center">
        <MapPin size={28} className="text-amber-400 mx-auto mb-2" />
        <h3 className="text-base font-black text-white">Mapa Geográfico de Oyentes</h3>
        <p className="text-xs text-gray-400 mt-1">
          Configura la variable <code className="text-amber-300">VITE_GOOGLE_MAPS_API_KEY</code> para visualizar el mapa interactivo de Google Maps.
        </p>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['marker']}
      language="es"
      region="VE"
    >
      <ListenersMapCanvas {...props} />
    </APIProvider>
  );
};
