import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  where
} from 'firebase/firestore';
import { auth, db, hasFirebaseKeys } from '../firebase';
import {
  CityDailyStat,
  CountryDailyStat,
  DailyListenerStat,
  SectionDailyStat,
  WhatsAppDriveSyncSummary,
  WhatsAppSyncedMessage,
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId || null
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type AnalyticsPeriodId = '1d' | '7d' | '15d' | '30d';

export const PERIOD_DAYS_MAP: Record<AnalyticsPeriodId, number> = {
  '1d': 1,
  '7d': 7,
  '15d': 15,
  '30d': 30,
};

export const SECTION_LABELS: Record<string, string> = {
  hero: 'Inicio / Reproductor',
  topvideos: 'Lo Más Viral',
  ribbons: 'Cintillos Destacados',
  podcast: 'Podcast / En Vivo',
  program: 'Programación',
  gallery: 'Galería',
  news: 'Noticias',
  clients: 'Aliados y Clientes',
  chat: 'Comunidad / Chat',
  contact: 'Contacto',
  tv_display: 'Pantalla TV',
};

export const getSectionDisplayName = (sectionId: string): string => {
  const clean = (sectionId || '').toLowerCase().trim();
  if (clean === 'donations') return SECTION_LABELS.chat;
  return SECTION_LABELS[clean] || sectionId;
};

const COUNTRY_NAME_FALLBACK: Record<string, string> = {
  VE: 'Venezuela',
  US: 'Estados Unidos',
  CO: 'Colombia',
  ES: 'España',
  MX: 'México',
  AR: 'Argentina',
  CL: 'Chile',
  PE: 'Perú',
  DO: 'República Dominicana',
  PA: 'Panamá',
  EC: 'Ecuador',
  CR: 'Costa Rica',
  GT: 'Guatemala',
  BO: 'Bolivia',
  PY: 'Paraguay',
  UY: 'Uruguay',
  CU: 'Cuba',
  PR: 'Puerto Rico',
  BR: 'Brasil',
  CA: 'Canadá',
  GB: 'Reino Unido',
  FR: 'Francia',
  IT: 'Italia',
  DE: 'Alemania',
  PT: 'Portugal',
  UN: 'Desconocido',
};

const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'America/Caracas': 'VE',
  'America/Bogota': 'CO',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Denver': 'US',
  'America/Los_Angeles': 'US',
  'America/Phoenix': 'US',
  'America/Detroit': 'US',
  'America/Indiana/Indianapolis': 'US',
  'Pacific/Honolulu': 'US',
  'America/Anchorage': 'US',
  'America/Mexico_City': 'MX',
  'America/Cancun': 'MX',
  'America/Monterrey': 'MX',
  'America/Tijuana': 'MX',
  'Europe/Madrid': 'ES',
  'Atlantic/Canary': 'ES',
  'America/Argentina/Buenos_Aires': 'AR',
  'America/Buenos_Aires': 'AR',
  'America/Santiago': 'CL',
  'America/Lima': 'PE',
  'America/Santo_Domingo': 'DO',
  'America/Panama': 'PA',
  'America/Guayaquil': 'EC',
  'America/Costa_Rica': 'CR',
  'America/Guatemala': 'GT',
  'America/La_Paz': 'BO',
  'America/Asuncion': 'PY',
  'America/Montevideo': 'UY',
  'America/Havana': 'CU',
  'America/Puerto_Rico': 'PR',
  'America/Sao_Paulo': 'BR',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'Europe/London': 'GB',
  'Europe/Paris': 'FR',
  'Europe/Rome': 'IT',
  'Europe/Berlin': 'DE',
  'Europe/Lisbon': 'PT',
};

export const COUNTRY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  VE: { lat: 8.0, lng: -66.0 },
  US: { lat: 39.8283, lng: -98.5795 },
  CO: { lat: 4.5709, lng: -74.2973 },
  ES: { lat: 40.4637, lng: -3.7492 },
  MX: { lat: 23.6345, lng: -102.5528 },
  AR: { lat: -38.4161, lng: -63.6167 },
  CL: { lat: -35.6751, lng: -71.543 },
  PE: { lat: -9.19, lng: -75.0152 },
  DO: { lat: 18.7357, lng: -70.1627 },
  PA: { lat: 8.538, lng: -80.7821 },
  EC: { lat: -1.8312, lng: -78.1834 },
  CR: { lat: 9.7489, lng: -83.7534 },
  GT: { lat: 15.7835, lng: -90.2308 },
  HN: { lat: 15.2, lng: -86.2419 },
  SV: { lat: 13.7942, lng: -88.8965 },
  NI: { lat: 12.8654, lng: -85.2072 },
  BO: { lat: -16.2902, lng: -63.5887 },
  PY: { lat: -23.4425, lng: -58.4438 },
  UY: { lat: -32.5228, lng: -55.7658 },
  CU: { lat: 21.5218, lng: -77.7812 },
  PR: { lat: 18.2208, lng: -66.5901 },
  BR: { lat: -14.235, lng: -51.9253 },
  CA: { lat: 56.1304, lng: -106.3468 },
  GB: { lat: 55.3781, lng: -3.436 },
  FR: { lat: 46.2276, lng: 2.2137 },
  IT: { lat: 41.8719, lng: 12.5674 },
  DE: { lat: 51.1657, lng: 10.4515 },
  PT: { lat: 39.3999, lng: -8.2245 },
  NL: { lat: 52.1326, lng: 5.2913 },
  BE: { lat: 50.5039, lng: 4.4699 },
  CH: { lat: 46.8182, lng: 8.2275 },
  SE: { lat: 60.1282, lng: 18.6435 },
  NO: { lat: 60.472, lng: 8.4689 },
  JP: { lat: 36.2048, lng: 138.2529 },
  AU: { lat: -25.2744, lng: 133.7751 },
  NZ: { lat: -40.9006, lng: 174.886 },
  AW: { lat: 12.5211, lng: -69.9683 },
  CW: { lat: 12.1696, lng: -68.99 },
  TT: { lat: 10.6918, lng: -61.2225 },
  JM: { lat: 18.1096, lng: -77.2975 },
  IE: { lat: 53.4129, lng: -8.2439 },
  AT: { lat: 47.5162, lng: 14.5501 },
  PL: { lat: 51.9194, lng: 19.1451 },
  RO: { lat: 45.9432, lng: 24.9668 },
  GR: { lat: 39.0742, lng: 21.8243 },
  TR: { lat: 38.9637, lng: 35.2433 },
  IL: { lat: 31.0461, lng: 34.8516 },
  AE: { lat: 23.4241, lng: 53.8478 },
  ZA: { lat: -30.5595, lng: 22.9375 },
  IN: { lat: 20.5937, lng: 78.9629 },
  PH: { lat: 12.8797, lng: 121.774 },
};

export const getCountryCoordinates = (
  code: string,
  customLat?: number,
  customLng?: number
): { lat: number; lng: number } | null => {
  if (
    typeof customLat === 'number' &&
    typeof customLng === 'number' &&
    Number.isFinite(customLat) &&
    Number.isFinite(customLng) &&
    (customLat !== 0 || customLng !== 0)
  ) {
    return { lat: customLat, lng: customLng };
  }
  const clean = (code || '').trim().toUpperCase();
  return COUNTRY_COORDINATES[clean] || null;
};

const sanitizeCityKey = (cityName: string): string =>
  (cityName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

export const countryCodeToFlagEmoji = (code: string): string => {
  const clean = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean) || clean === 'UN' || clean === 'XX' || clean === 'ZZ') {
    return '🌍';
  }
  try {
    return String.fromCodePoint(
      127397 + clean.charCodeAt(0),
      127397 + clean.charCodeAt(1)
    );
  } catch {
    return '🌍';
  }
};

export const getCountryFlagUrl = (code: string): string | null => {
  const clean = (code || '').trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(clean) || clean === 'un' || clean === 'xx' || clean === 'zz') {
    return null;
  }
  return `https://flagcdn.com/w40/${clean}.png`;
};

export const getCountryDisplayName = (code: string, fallback = ''): string => {
  const clean = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean) || clean === 'UN' || clean === 'XX' || clean === 'ZZ') {
    return fallback || 'Otros / Desconocido';
  }
  try {
    if (typeof Intl !== 'undefined' && Intl.DisplayNames) {
      const dn = new Intl.DisplayNames(['es'], { type: 'region' });
      const resolved = dn.of(clean);
      if (resolved && resolved !== clean) return resolved;
    }
  } catch {
    // Fallback below
  }
  return COUNTRY_NAME_FALLBACK[clean] || fallback || clean;
};

export const formatDurationHuman = (totalSeconds: number): string => {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec < 60) return `${sec}s`;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSecs = sec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return remSecs > 0 ? `${mins}m ${String(remSecs).padStart(2, '0')}s` : `${mins}m`;
};

export interface VisitorGeoInfo {
  code: string;
  name: string;
  city?: string;
  region?: string;
  lat?: number;
  lng?: number;
}

const GEO_SESSION_KEY = 'buenisima_visitor_geo_v2';
let geoDetectPromise: Promise<VisitorGeoInfo> | null = null;

export async function detectVisitorCountry(): Promise<VisitorGeoInfo> {
  if (typeof window === 'undefined') {
    return { code: 'UN', name: 'Desconocido' };
  }

  try {
    const cached = sessionStorage.getItem(GEO_SESSION_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as VisitorGeoInfo;
      if (parsed?.code && parsed.code !== 'UN') {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues
  }

  if (geoDetectPromise) return geoDetectPromise;

  geoDetectPromise = (async (): Promise<VisitorGeoInfo> => {
    let resolved: VisitorGeoInfo = { code: 'UN', name: 'Desconocido' };

    // 1. Try local Node backend GeoIP endpoint (fast, avoids browser blockers)
    try {
      const res = await fetch('/api/analytics/geo', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const data = await res.json();
        const code = String(data?.countryCode || '').toUpperCase();
        if (/^[A-Z]{2}$/.test(code) && code !== 'UN' && code !== 'XX') {
          const lat = Number.isFinite(Number(data?.lat)) ? Number(data.lat) : undefined;
          const lng = Number.isFinite(Number(data?.lng)) ? Number(data.lng) : undefined;
          const coords = getCountryCoordinates(code, lat, lng);
          resolved = {
            code,
            name: getCountryDisplayName(code, data?.countryName || ''),
            city: typeof data?.city === 'string' && data.city.trim() ? data.city.trim() : undefined,
            region: typeof data?.region === 'string' && data.region.trim() ? data.region.trim() : undefined,
            lat: coords?.lat,
            lng: coords?.lng,
          };
        }
      }
    } catch {
      // Continue to browser GeoIP fallback
    }

    // 2. Browser GeoIP fallback (works in static Netlify builds or fills missing city/coords)
    if (resolved.code === 'UN' || !resolved.city) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 2800);
        const res = await fetch('https://ipwho.is/', {
          signal: ctrl.signal,
          headers: { Accept: 'application/json' },
        });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json();
          const code = String(data?.country_code || '').toUpperCase();
          if (data?.success && /^[A-Z]{2}$/.test(code)) {
            const lat = Number.isFinite(Number(data?.latitude)) ? Number(data.latitude) : undefined;
            const lng = Number.isFinite(Number(data?.longitude)) ? Number(data.longitude) : undefined;
            const coords = getCountryCoordinates(code, lat, lng);
            resolved = {
              code,
              name: getCountryDisplayName(code, data?.country || ''),
              city: typeof data?.city === 'string' && data.city.trim() ? data.city.trim() : resolved.city,
              region: typeof data?.region === 'string' && data.region.trim() ? data.region.trim() : resolved.region,
              lat: coords?.lat,
              lng: coords?.lng,
            };
          }
        }
      } catch {
        // Fallback to timezone below
      }
    }

    // 3. Timezone / browser locale hint when running offline or behind local proxy
    if (resolved.code === 'UN') {
      try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
        const tzCode = TIMEZONE_TO_COUNTRY[tz];
        if (tzCode) {
          const coords = getCountryCoordinates(tzCode);
          resolved = {
            code: tzCode,
            name: getCountryDisplayName(tzCode),
            lat: coords?.lat,
            lng: coords?.lng,
          };
        } else if (navigator.language && navigator.language.includes('-')) {
          const langRegion = navigator.language.split('-')[1]?.toUpperCase();
          if (langRegion && /^[A-Z]{2}$/.test(langRegion)) {
            const coords = getCountryCoordinates(langRegion);
            resolved = {
              code: langRegion,
              name: getCountryDisplayName(langRegion),
              lat: coords?.lat,
              lng: coords?.lng,
            };
          }
        }
      } catch {
        // Ignore
      }
    }

    try {
      sessionStorage.setItem(GEO_SESSION_KEY, JSON.stringify(resolved));
    } catch {
      // Ignore
    }
    return resolved;
  })();

  return geoDetectPromise;
}

export const getLocalDateKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getDateKeysForPeriod = (daysCount: number): string[] => {
  const safeCount = Math.max(1, daysCount);
  const keys: string[] = [];
  const today = new Date();
  for (let i = safeCount - 1; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    keys.push(getLocalDateKey(dt));
  }
  return keys;
};

export const getLast7DateKeys = (): string[] => getDateKeysForPeriod(7);

/**
 * Records a unique browser session listener visit/play once per day-session in Firestore,
 * including detected visitor country.
 */
export async function recordListenerSession(source: 'visit' | 'play' = 'visit'): Promise<void> {
  if (!hasFirebaseKeys || !db || typeof window === 'undefined') return;
  const dateKey = getLocalDateKey();
  const storageKey = `buenisima_stat_${source}_${dateKey}`;
  try {
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, '1');
  } catch {
    // Ignore storage issues
  }

  let geo: VisitorGeoInfo = { code: 'UN', name: 'Desconocido' };
  try {
    geo = await detectVisitorCountry();
  } catch {
    // Ignore
  }

  let shouldIncrementCountrySession = false;
  const countrySessionKey = `buenisima_geo_session_${dateKey}`;
  try {
    if (!sessionStorage.getItem(countrySessionKey)) {
      sessionStorage.setItem(countrySessionKey, '1');
      shouldIncrementCountrySession = true;
    }
  } catch {
    shouldIncrementCountrySession = source === 'visit';
  }

  const path = `listener_stats/${dateKey}`;
  try {
    const ref = doc(db, 'listener_stats', dateKey);
    const payload: Record<string, unknown> = {
      date: dateKey,
      totalListeners: increment(1),
      peakListeners: increment(0),
      songRequests: increment(0),
      chatMessages: increment(0),
      updatedAt: new Date().toISOString()
    };

    if (geo.code) {
      const countryEntry: Record<string, unknown> = {
        code: geo.code,
        name: geo.name,
        sessions: increment(shouldIncrementCountrySession ? 1 : 0),
        seconds: increment(0),
      };
      const fallbackCoords = getCountryCoordinates(geo.code, geo.lat, geo.lng);
      if (fallbackCoords) {
        countryEntry.lat = fallbackCoords.lat;
        countryEntry.lng = fallbackCoords.lng;
      }
      if (
        geo.city &&
        typeof geo.lat === 'number' &&
        typeof geo.lng === 'number' &&
        Number.isFinite(geo.lat) &&
        Number.isFinite(geo.lng)
      ) {
        const cityKey = sanitizeCityKey(geo.city);
        if (cityKey) {
          countryEntry.cities = {
            [cityKey]: {
              key: cityKey,
              name: geo.city.slice(0, 60),
              ...(geo.region ? { region: geo.region.slice(0, 60) } : {}),
              lat: geo.lat,
              lng: geo.lng,
              sessions: increment(shouldIncrementCountrySession ? 1 : 0),
              seconds: increment(0),
            },
          };
        }
      }
      payload.countries = {
        [geo.code]: countryEntry,
      };
    }

    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    console.warn('Could not record listener session:', error);
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // Non-fatal telemetry failure shouldn't break playback
    }
  }
}

/**
 * Persists batched connection seconds per section and per country/city into Firestore `listener_stats/{dateKey}`.
 */
export async function recordEngagementBatch(
  sectionSeconds: Record<string, number>,
  sectionViews: Record<string, number>
): Promise<void> {
  if (!hasFirebaseKeys || !db || typeof window === 'undefined') return;

  const cleanSecEntries = Object.entries(sectionSeconds).filter(
    ([id, sec]) => id && Number.isFinite(sec) && sec > 0
  );
  const cleanViewEntries = Object.entries(sectionViews).filter(
    ([id, views]) => id && Number.isFinite(views) && views > 0
  );

  if (cleanSecEntries.length === 0 && cleanViewEntries.length === 0) return;

  const dateKey = getLocalDateKey();
  const totalDeltaSeconds = cleanSecEntries.reduce((sum, [, sec]) => sum + Math.round(sec), 0);

  let geo: VisitorGeoInfo = { code: 'UN', name: 'Desconocido' };
  try {
    geo = await detectVisitorCountry();
  } catch {
    // Non-fatal
  }

  const sectionsMap: Record<string, unknown> = {};
  const allSectionIds = new Set([
    ...cleanSecEntries.map(([id]) => id),
    ...cleanViewEntries.map(([id]) => id),
  ]);

  allSectionIds.forEach((secId) => {
    const sDelta = Math.round(sectionSeconds[secId] || 0);
    const vDelta = Math.round(sectionViews[secId] || 0);
    if (sDelta > 0 || vDelta > 0) {
      sectionsMap[secId] = {
        id: secId,
        seconds: increment(sDelta),
        views: increment(vDelta),
      };
    }
  });

  const payload: Record<string, unknown> = {
    date: dateKey,
    totalSeconds: increment(totalDeltaSeconds),
    sections: sectionsMap,
    updatedAt: new Date().toISOString(),
  };

  if (totalDeltaSeconds > 0 && geo.code) {
    const countryEntry: Record<string, unknown> = {
      code: geo.code,
      name: geo.name,
      sessions: increment(0),
      seconds: increment(totalDeltaSeconds),
    };
    const fallbackCoords = getCountryCoordinates(geo.code, geo.lat, geo.lng);
    if (fallbackCoords) {
      countryEntry.lat = fallbackCoords.lat;
      countryEntry.lng = fallbackCoords.lng;
    }
    if (
      geo.city &&
      typeof geo.lat === 'number' &&
      typeof geo.lng === 'number' &&
      Number.isFinite(geo.lat) &&
      Number.isFinite(geo.lng)
    ) {
      const cityKey = sanitizeCityKey(geo.city);
      if (cityKey) {
        countryEntry.cities = {
          [cityKey]: {
            key: cityKey,
            name: geo.city.slice(0, 60),
            ...(geo.region ? { region: geo.region.slice(0, 60) } : {}),
            lat: geo.lat,
            lng: geo.lng,
            sessions: increment(0),
            seconds: increment(totalDeltaSeconds),
          },
        };
      }
    }
    payload.countries = {
      [geo.code]: countryEntry,
    };
  }

  try {
    await setDoc(doc(db, 'listener_stats', dateKey), payload, { merge: true });
  } catch {
    // Non-fatal engagement telemetry failure
  }
}

/**
 * Helper controller to accumulate active section connection time safely and flush periodically.
 */
export function createSectionEngagementController() {
  let currentSection = 'hero';
  const pendingSeconds: Record<string, number> = {};
  const pendingViews: Record<string, number> = {};
  let lastTickMs = Date.now();
  let lastFlushMs = Date.now();

  const markSectionViewIfNew = (sectionId: string) => {
    if (!sectionId || typeof window === 'undefined') return;
    const dateKey = getLocalDateKey();
    const key = `buenisima_sec_view_${dateKey}_${sectionId}`;
    try {
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        pendingViews[sectionId] = (pendingViews[sectionId] || 0) + 1;
      }
    } catch {
      // Ignore
    }
  };

  const commitElapsed = () => {
    const now = Date.now();
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      lastTickMs = now;
      return;
    }
    const elapsedSec = Math.floor((now - lastTickMs) / 1000);
    if (elapsedSec > 0 && elapsedSec <= 60) {
      pendingSeconds[currentSection] = (pendingSeconds[currentSection] || 0) + elapsedSec;
      lastTickMs = now;
    } else if (elapsedSec > 60) {
      // Tab woke up after sleep; reset timer without inflating
      lastTickMs = now;
    }
  };

  const flush = async () => {
    commitElapsed();
    const secSnapshot = { ...pendingSeconds };
    const viewsSnapshot = { ...pendingViews };

    Object.keys(pendingSeconds).forEach((k) => delete pendingSeconds[k]);
    Object.keys(pendingViews).forEach((k) => delete pendingViews[k]);
    lastFlushMs = Date.now();

    await recordEngagementBatch(secSnapshot, viewsSnapshot);
  };

  const setActiveSection = (nextSection: string) => {
    if (!nextSection) return;
    commitElapsed();
    if (nextSection !== currentSection) {
      currentSection = nextSection;
    }
    markSectionViewIfNew(nextSection);
  };

  const tick = () => {
    commitElapsed();
    if (Date.now() - lastFlushMs >= 20000) {
      flush();
    }
  };

  markSectionViewIfNew(currentSection);

  return {
    setActiveSection,
    tick,
    flush,
  };
}

/**
 * Updates today's peak concurrent listener count when Icecast reports a higher count.
 */
export async function recordPeakListenerCount(liveCount: number): Promise<void> {
  if (!hasFirebaseKeys || !db || !Number.isFinite(liveCount) || liveCount <= 0) return;
  const dateKey = getLocalDateKey();
  const sessionPeakKey = `buenisima_peak_${dateKey}`;
  try {
    const prevLocalPeak = Number(sessionStorage.getItem(sessionPeakKey) || '0');
    if (liveCount <= prevLocalPeak) return;
    sessionStorage.setItem(sessionPeakKey, String(liveCount));
  } catch {
    // Ignore
  }

  try {
    const ref = doc(db, 'listener_stats', dateKey);
    const snap = await getDoc(ref);
    const currentPeak = snap.exists() ? Number(snap.data()?.peakListeners || 0) : 0;
    if (liveCount > currentPeak) {
      await setDoc(
        ref,
        {
          date: dateKey,
          peakListeners: liveCount,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Increments today's WhatsApp song request counter in Firestore.
 */
export async function recordSongRequestEvent(): Promise<void> {
  if (!hasFirebaseKeys || !db) return;
  const dateKey = getLocalDateKey();
  try {
    await setDoc(
      doc(db, 'listener_stats', dateKey),
      {
        date: dateKey,
        songRequests: increment(1),
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch {
    // Non-fatal
  }
}

export interface PeriodSessionSummary {
  periodId: AnalyticsPeriodId;
  label: string;
  daysCount: number;
  sessions: number;
  avgDailySessions: number;
  peakListeners: number;
  totalSeconds: number;
  avgSessionSeconds: number;
  songRequests: number;
  chatMessages: number;
  whatsappMessages: number;
}

export interface CitySummaryItem {
  key: string;
  name: string;
  region?: string;
  countryCode: string;
  countryName: string;
  flagEmoji: string;
  flagUrl: string | null;
  lat: number;
  lng: number;
  sessions: number;
  seconds: number;
  percentage: number;
}

export interface CountrySummaryItem {
  code: string;
  name: string;
  flagEmoji: string;
  flagUrl: string | null;
  sessions: number;
  seconds: number;
  percentage: number;
  lat: number | null;
  lng: number | null;
  cities: CitySummaryItem[];
}

export interface SectionSummaryItem {
  id: string;
  label: string;
  seconds: number;
  views: number;
  avgSecondsPerView: number;
  percentage: number;
}

export interface ListenerTrendsSummary {
  days: DailyListenerStat[]; // Full 30-day window (oldest -> newest)
  totalListeners7d: number;
  avgDailyListeners: number;
  peakListeners7d: number;
  totalSongRequests7d: number;
  totalChatMessages7d: number;
  totalWhatsappMessages7d: number;
  registeredOyentesCount: number;
  todayCount: number;
  yesterdayCount: number;
  trendPercent: number;
  periods: {
    daily: PeriodSessionSummary;
    days7: PeriodSessionSummary;
    days15: PeriodSessionSummary;
    monthly: PeriodSessionSummary;
  };
}

export interface PeriodViewAnalytics {
  period: PeriodSessionSummary;
  days: DailyListenerStat[];
  countries: CountrySummaryItem[];
  sections: SectionSummaryItem[];
  totalCountrySessions: number;
  totalSectionSeconds: number;
}

const buildPeriodSummary = (
  periodId: AnalyticsPeriodId,
  label: string,
  allDays: DailyListenerStat[]
): PeriodSessionSummary => {
  const daysCount = PERIOD_DAYS_MAP[periodId];
  const slice = allDays.slice(-daysCount);
  const sessions = slice.reduce((acc, d) => acc + d.totalListeners, 0);
  const peakListeners = slice.reduce((max, d) => Math.max(max, d.peakListeners), 0);
  const totalSeconds = slice.reduce((acc, d) => acc + Number(d.totalSeconds || 0), 0);
  const songRequests = slice.reduce((acc, d) => acc + d.songRequests, 0);
  const chatMessages = slice.reduce((acc, d) => acc + d.chatMessages, 0);
  const whatsappMessages = slice.reduce((acc, d) => acc + (d.whatsappMessages || 0), 0);

  return {
    periodId,
    label,
    daysCount,
    sessions,
    avgDailySessions: Math.round((sessions / daysCount) * 10) / 10,
    peakListeners,
    totalSeconds,
    avgSessionSeconds: sessions > 0 ? Math.round(totalSeconds / sessions) : 0,
    songRequests,
    chatMessages,
    whatsappMessages,
  };
};

export function sliceAnalyticsByPeriod(
  summary: ListenerTrendsSummary,
  periodId: AnalyticsPeriodId
): PeriodViewAnalytics {
  const daysCount = PERIOD_DAYS_MAP[periodId];
  const slice = summary.days.slice(-daysCount);

  const period =
    periodId === '1d'
      ? summary.periods.daily
      : periodId === '7d'
        ? summary.periods.days7
        : periodId === '15d'
          ? summary.periods.days15
          : summary.periods.monthly;

  // Aggregate countries and city points
  interface CountryAccEntry {
    code: string;
    name: string;
    sessions: number;
    seconds: number;
    lat?: number;
    lng?: number;
    cities: Map<string, { key: string; name: string; region?: string; lat: number; lng: number; sessions: number; seconds: number }>;
  }
  const countryAcc = new Map<string, CountryAccEntry>();

  slice.forEach((day) => {
    if (!day.countries) return;
    Object.entries(day.countries).forEach(([rawCode, entry]) => {
      const code = (entry?.code || rawCode || 'UN').toUpperCase();
      const prev: CountryAccEntry = countryAcc.get(code) || {
        code,
        name: getCountryDisplayName(code, entry?.name || ''),
        sessions: 0,
        seconds: 0,
        cities: new Map(),
      };
      prev.sessions += Number(entry?.sessions || 0);
      prev.seconds += Number(entry?.seconds || 0);
      if (entry?.name && prev.name === code) {
        prev.name = getCountryDisplayName(code, entry.name);
      }
      if (typeof entry?.lat === 'number' && typeof entry?.lng === 'number' && !prev.lat) {
        prev.lat = entry.lat;
        prev.lng = entry.lng;
      }
      if (entry?.cities && typeof entry.cities === 'object') {
        Object.entries(entry.cities).forEach(([cKey, cVal]) => {
          if (!cVal || typeof cVal !== 'object') return;
          const lat = Number(cVal.lat);
          const lng = Number(cVal.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
          const cityKey = cVal.key || cKey;
          const existingCity = prev.cities.get(cityKey) || {
            key: cityKey,
            name: String(cVal.name || cityKey),
            region: cVal.region,
            lat,
            lng,
            sessions: 0,
            seconds: 0,
          };
          existingCity.sessions += Number(cVal.sessions || 0);
          existingCity.seconds += Number(cVal.seconds || 0);
          prev.cities.set(cityKey, existingCity);
        });
      }
      countryAcc.set(code, prev);
    });
  });

  const totalCountrySessions = Array.from(countryAcc.values()).reduce(
    (sum, c) => sum + (c.sessions > 0 ? c.sessions : c.seconds > 0 ? 1 : 0),
    0
  );

  const countries: CountrySummaryItem[] = Array.from(countryAcc.values())
    .filter((c) => c.sessions > 0 || c.seconds > 0)
    .sort((a, b) => (b.sessions !== a.sessions ? b.sessions - a.sessions : b.seconds - a.seconds))
    .map((c) => {
      const effectiveSessions = c.sessions > 0 ? c.sessions : c.seconds > 0 ? 1 : 0;
      const flagEmoji = countryCodeToFlagEmoji(c.code);
      const flagUrl = getCountryFlagUrl(c.code);
      const cityList: CitySummaryItem[] = Array.from(c.cities.values())
        .filter((ct) => ct.sessions > 0 || ct.seconds > 0)
        .sort((a, b) => (b.sessions !== a.sessions ? b.sessions - a.sessions : b.seconds - a.seconds))
        .map((ct) => {
          const ctSessions = ct.sessions > 0 ? ct.sessions : 1;
          return {
            key: ct.key,
            name: ct.name,
            region: ct.region,
            countryCode: c.code,
            countryName: c.name,
            flagEmoji,
            flagUrl,
            lat: ct.lat,
            lng: ct.lng,
            sessions: ctSessions,
            seconds: ct.seconds,
            percentage:
              totalCountrySessions > 0 ? Math.round((ctSessions / totalCountrySessions) * 100) : 0,
          };
        });

      const resolvedCoords =
        getCountryCoordinates(c.code, c.lat, c.lng) ||
        (cityList.length > 0 ? { lat: cityList[0].lat, lng: cityList[0].lng } : null);

      return {
        code: c.code,
        name: c.name,
        flagEmoji,
        flagUrl,
        sessions: effectiveSessions,
        seconds: c.seconds,
        percentage:
          totalCountrySessions > 0 ? Math.round((effectiveSessions / totalCountrySessions) * 100) : 0,
        lat: resolvedCoords?.lat ?? null,
        lng: resolvedCoords?.lng ?? null,
        cities: cityList,
      };
    });

  // Aggregate sections
  const sectionAcc = new Map<string, { id: string; seconds: number; views: number }>();
  slice.forEach((day) => {
    if (!day.sections) return;
    Object.entries(day.sections).forEach(([rawId, entry]) => {
      const secId = rawId === 'donations' ? 'chat' : rawId;
      const prev = sectionAcc.get(secId) || { id: secId, seconds: 0, views: 0 };
      prev.seconds += Number(entry?.seconds || 0);
      prev.views += Number(entry?.views || 0);
      sectionAcc.set(secId, prev);
    });
  });

  const totalSectionSeconds = Array.from(sectionAcc.values()).reduce((sum, s) => sum + s.seconds, 0);

  const sections: SectionSummaryItem[] = Array.from(sectionAcc.values())
    .filter((s) => s.seconds > 0 || s.views > 0)
    .sort((a, b) => b.seconds - a.seconds)
    .map((s) => ({
      id: s.id,
      label: getSectionDisplayName(s.id),
      seconds: s.seconds,
      views: s.views,
      avgSecondsPerView: s.views > 0 ? Math.round(s.seconds / s.views) : s.seconds,
      percentage: totalSectionSeconds > 0 ? Math.round((s.seconds / totalSectionSeconds) * 100) : 0,
    }));

  return {
    period,
    days: slice,
    countries,
    sections,
    totalCountrySessions,
    totalSectionSeconds,
  };
}

/**
 * Pulls up to 30 days of listener trends (daily, 7d, 15d, monthly), countries, and section durations from Firestore.
 */
export async function fetchListenerAnalytics(windowDays = 30): Promise<ListenerTrendsSummary> {
  const safeDays = Math.max(30, windowDays);
  const dateKeys = getDateKeysForPeriod(safeDays);
  const startDate = dateKeys[0];

  const statsMap = new Map<string, DailyListenerStat>();
  for (const dk of dateKeys) {
    statsMap.set(dk, {
      date: dk,
      totalListeners: 0,
      peakListeners: 0,
      songRequests: 0,
      chatMessages: 0,
      whatsappMessages: 0,
      totalSeconds: 0,
      countries: {},
      sections: {},
      updatedAt: ''
    });
  }

  let registeredOyentesCount = 0;

  if (hasFirebaseKeys && db) {
    // 1. Fetch daily stats docs for the 30-day window
    const statsPath = 'listener_stats';
    try {
      const statsQ = query(
        collection(db, statsPath),
        where('date', '>=', startDate),
        orderBy('date', 'asc'),
        limit(60)
      );
      const snap = await getDocs(statsQ);
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Partial<DailyListenerStat>;
        const key = d.date || docSnap.id;
        if (statsMap.has(key)) {
          const sectionsObj: Record<string, SectionDailyStat> = {};
          if (d.sections && typeof d.sections === 'object') {
            Object.entries(d.sections).forEach(([secId, val]) => {
              if (val && typeof val === 'object') {
                sectionsObj[secId] = {
                  id: secId,
                  seconds: Number(val.seconds || 0),
                  views: Number(val.views || 0),
                };
              }
            });
          }

          const countriesObj: Record<string, CountryDailyStat> = {};
          if (d.countries && typeof d.countries === 'object') {
            Object.entries(d.countries).forEach(([code, val]) => {
              if (val && typeof val === 'object') {
                const citiesObj: Record<string, CityDailyStat> = {};
                if (val.cities && typeof val.cities === 'object') {
                  Object.entries(val.cities).forEach(([ck, cv]) => {
                    if (cv && typeof cv === 'object') {
                      const lat = Number(cv.lat);
                      const lng = Number(cv.lng);
                      if (Number.isFinite(lat) && Number.isFinite(lng)) {
                        citiesObj[ck] = {
                          key: String(cv.key || ck),
                          name: String(cv.name || ck),
                          region: cv.region ? String(cv.region) : undefined,
                          lat,
                          lng,
                          sessions: Number(cv.sessions || 0),
                          seconds: Number(cv.seconds || 0),
                        };
                      }
                    }
                  });
                }
                countriesObj[code] = {
                  code: String(val.code || code).toUpperCase(),
                  name: String(val.name || getCountryDisplayName(code)),
                  sessions: Number(val.sessions || 0),
                  seconds: Number(val.seconds || 0),
                  lat: typeof val.lat === 'number' ? val.lat : undefined,
                  lng: typeof val.lng === 'number' ? val.lng : undefined,
                  cities: Object.keys(citiesObj).length > 0 ? citiesObj : undefined,
                };
              }
            });
          }

          const sectionSecondsSum = Object.values(sectionsObj).reduce((acc, s) => acc + s.seconds, 0);
          statsMap.set(key, {
            date: key,
            totalListeners: Number(d.totalListeners || 0),
            peakListeners: Number(d.peakListeners || 0),
            songRequests: Number(d.songRequests || 0),
            chatMessages: Number(d.chatMessages || 0),
            whatsappMessages: Number(d.whatsappMessages || 0),
            totalSeconds: Number(d.totalSeconds || sectionSecondsSum || 0),
            countries: countriesObj,
            sections: sectionsObj,
            updatedAt: d.updatedAt || ''
          });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, statsPath);
    }

    // 2. Correlate real chat messages from the 30-day window in `messages` collection
    const messagesPath = 'messages';
    try {
      const startIso = new Date(`${startDate}T00:00:00.000Z`).toISOString();
      const msgQ = query(
        collection(db, messagesPath),
        where('timestamp', '>=', startIso),
        orderBy('timestamp', 'desc'),
        limit(1500)
      );
      const msgSnap = await getDocs(msgQ);
      const chatSendersByDay = new Map<string, Set<string>>();

      msgSnap.forEach((docSnap) => {
        const msg = docSnap.data() as { timestamp?: string; sender?: string; senderPhone?: string };
        if (!msg.timestamp) return;
        const dt = new Date(msg.timestamp);
        if (Number.isNaN(dt.getTime())) return;
        const key = getLocalDateKey(dt);
        const existing = statsMap.get(key);
        if (existing) {
          existing.chatMessages += 1;
          const senderKey = msg.senderPhone || msg.sender || docSnap.id;
          if (!chatSendersByDay.has(key)) chatSendersByDay.set(key, new Set());
          chatSendersByDay.get(key)!.add(senderKey);
        }
      });

      chatSendersByDay.forEach((senders, key) => {
        const existing = statsMap.get(key);
        if (existing && existing.totalListeners < senders.size) {
          existing.totalListeners = senders.size;
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, messagesPath);
    }

    // 3. Count unique registered listeners
    try {
      const oyentesSnap = await getDocs(query(collection(db, 'oyentes'), limit(500)));
      registeredOyentesCount = oyentesSnap.size;
    } catch {
      registeredOyentesCount = 0;
    }
  }

  const days = dateKeys.map((dk) => statsMap.get(dk)!);
  const dailySummary = buildPeriodSummary('1d', 'Hoy (Diario)', days);
  const days7Summary = buildPeriodSummary('7d', 'Últimos 7 Días', days);
  const days15Summary = buildPeriodSummary('15d', 'Últimos 15 Días', days);
  const monthlySummary = buildPeriodSummary('30d', 'Mensual (30 Días)', days);

  const todayCount = days[days.length - 1]?.totalListeners || 0;
  const yesterdayCount = days[days.length - 2]?.totalListeners || 0;
  const trendPercent =
    yesterdayCount === 0
      ? todayCount > 0
        ? 100
        : 0
      : Math.round(((todayCount - yesterdayCount) / yesterdayCount) * 100);

  return {
    days,
    totalListeners7d: days7Summary.sessions,
    avgDailyListeners: days7Summary.avgDailySessions,
    peakListeners7d: days7Summary.peakListeners,
    totalSongRequests7d: days7Summary.songRequests,
    totalChatMessages7d: days7Summary.chatMessages,
    totalWhatsappMessages7d: days7Summary.whatsappMessages,
    registeredOyentesCount,
    todayCount,
    yesterdayCount,
    trendPercent,
    periods: {
      daily: dailySummary,
      days7: days7Summary,
      days15: days15Summary,
      monthly: monthlySummary,
    },
  };
}

export async function fetchLast7DaysListenerTrends(): Promise<ListenerTrendsSummary> {
  return fetchListenerAnalytics(30);
}

const stripUndefined = <T extends Record<string, unknown>>(obj: T): T => {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) clean[k] = v;
  });
  return clean as T;
};

/**
 * Loads the last synced WhatsApp Drive summary from Firestore (`settings/whatsapp_sync_summary`).
 */
export async function loadWhatsAppSyncSummaryFromFirestore(): Promise<WhatsAppDriveSyncSummary | null> {
  if (!hasFirebaseKeys || !db) return null;
  const path = 'settings/whatsapp_sync_summary';
  try {
    const snap = await getDoc(doc(db, 'settings', 'whatsapp_sync_summary'));
    if (!snap.exists()) return null;
    return snap.data() as WhatsAppDriveSyncSummary;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Saves synchronized WhatsApp Drive summary and updates daily `listener_stats` counts in Firestore.
 */
export async function saveWhatsAppSyncToFirestore(summary: WhatsAppDriveSyncSummary): Promise<void> {
  if (!hasFirebaseKeys || !db) return;

  const sortedDates = Object.keys(summary.dailyCounts).sort().slice(-30);
  const boundedDailyCounts: WhatsAppDriveSyncSummary['dailyCounts'] = {};
  sortedDates.forEach((dk) => {
    boundedDailyCounts[dk] = summary.dailyCounts[dk];
  });

  const cleanSummary: WhatsAppDriveSyncSummary = {
    fileId: summary.fileId.slice(0, 256),
    fileName: summary.fileName.slice(0, 256),
    mimeType: summary.mimeType.slice(0, 150),
    detectedFormat: summary.detectedFormat,
    lastSyncedAt: summary.lastSyncedAt,
    syncedByEmail: summary.syncedByEmail ? summary.syncedByEmail.slice(0, 150) : '',
    totalMessages: summary.totalMessages,
    uniqueContacts: summary.uniqueContacts,
    songRequestsDetected: summary.songRequestsDetected,
    dailyCounts: boundedDailyCounts,
    recentMessages: summary.recentMessages.slice(0, 40).map((m) =>
      stripUndefined({
        id: m.id.slice(0, 80),
        timestampIso: m.timestampIso,
        dateKey: m.dateKey,
        timeLabel: m.timeLabel,
        sender: m.sender.slice(0, 100),
        phone: m.phone ? m.phone.slice(0, 40) : undefined,
        text: m.text.slice(0, 300),
        isSongRequest: Boolean(m.isSongRequest),
        location: m.location ? m.location.slice(0, 80) : undefined,
      })
    ),
  };

  const summaryPath = 'settings/whatsapp_sync_summary';
  try {
    await setDoc(doc(db, 'settings', 'whatsapp_sync_summary'), cleanSummary);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, summaryPath);
  }

  // Merge up to 30 days of WhatsApp Drive stats into `listener_stats/{dateKey}`
  const recentDates = Object.keys(boundedDailyCounts).sort().slice(-30);
  for (const dateKey of recentDates) {
    const metric = boundedDailyCounts[dateKey];
    if (!metric) continue;
    const statPath = `listener_stats/${dateKey}`;
    try {
      const statRef = doc(db, 'listener_stats', dateKey);
      const existingSnap = await getDoc(statRef);
      const existingData = existingSnap.exists() ? (existingSnap.data() as Partial<DailyListenerStat>) : {};
      const nextSongRequests = Math.max(Number(existingData.songRequests || 0), metric.songRequests);

      await setDoc(
        statRef,
        {
          date: dateKey,
          whatsappMessages: metric.messages,
          songRequests: nextSongRequests,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, statPath);
    }
  }
}

/**
 * Syncs unique WhatsApp contacts with valid phone numbers into the `oyentes` collection.
 */
export async function syncWhatsAppContactsToOyentes(messages: WhatsAppSyncedMessage[]): Promise<number> {
  if (!hasFirebaseKeys || !db) return 0;

  const uniqueByPhone = new Map<string, { name: string; phone: string; lastSeen: string }>();
  for (const msg of messages) {
    if (!msg.phone) continue;
    const digits = msg.phone.replace(/\D/g, '');
    if (digits.length < 7) continue;
    if (!uniqueByPhone.has(digits)) {
      uniqueByPhone.set(digits, {
        name: msg.sender || msg.phone,
        phone: msg.phone,
        lastSeen: msg.timestampIso,
      });
    }
    if (uniqueByPhone.size >= 100) break;
  }

  let synced = 0;
  for (const [digits, contact] of uniqueByPhone.entries()) {
    const docId = `wa_${digits}`;
    const path = `oyentes/${docId}`;
    try {
      await setDoc(
        doc(db, 'oyentes', docId),
        {
          name: contact.name.slice(0, 100),
          phone: contact.phone.slice(0, 40),
          lastSeen: contact.lastSeen,
          source: 'whatsapp-drive',
        },
        { merge: true }
      );
      synced += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return synced;
}
