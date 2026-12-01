import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, BellRing, X, ExternalLink, Sparkles, Radio, Gift, Megaphone, Newspaper, CheckCircle2, Smartphone } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { useConfig } from '../context/ConfigContext';
import { LivePushNotification, PushCategory } from '../types';
import { resolveDirectImageUrl } from '../utils/imageUrl';

const LAST_SEEN_PUSH_KEY = 'buenisima_last_seen_push_id';
const PROMPT_DISMISSED_AT_KEY = 'buenisima_push_prompt_dismissed_at';
const FALLBACK_PNG_ICON = '/images/pwa-192x192.png';

interface LivePushManagerProps {
  onNavigateSection?: (sectionId: string) => void;
}

const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const sanitizePushIcon = (rawUrl?: string): string => {
  const resolved = rawUrl ? resolveDirectImageUrl(rawUrl) : '';
  if (!resolved || resolved.toLowerCase().endsWith('.svg')) {
    return FALLBACK_PNG_ICON;
  }
  return resolved;
};

const playNotificationChime = () => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 warm radio chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.38);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context blocks before user gesture
  }
};

const getCategoryMeta = (category?: PushCategory, customBadge?: string) => {
  switch (category) {
    case 'contest':
      return {
        label: customBadge || 'CONCURSO',
        icon: Gift,
        accent: 'from-amber-500 to-orange-500',
        badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
        ringClass: 'border-amber-500/40'
      };
    case 'promo':
      return {
        label: customBadge || 'PROMO',
        icon: Sparkles,
        accent: 'from-emerald-500 to-teal-500',
        badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
        ringClass: 'border-emerald-500/40'
      };
    case 'news':
      return {
        label: customBadge || 'NOTICIA',
        icon: Newspaper,
        accent: 'from-sky-500 to-blue-600',
        badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
        ringClass: 'border-sky-500/40'
      };
    case 'alert':
      return {
        label: customBadge || 'AVISO',
        icon: Megaphone,
        accent: 'from-violet-500 to-fuchsia-600',
        badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-400/40',
        ringClass: 'border-violet-500/40'
      };
    case 'live':
    default:
      return {
        label: customBadge || 'EN VIVO',
        icon: Radio,
        accent: 'from-rose-600 to-red-500',
        badgeClass: 'bg-red-500/20 text-red-300 border-red-400/40',
        ringClass: 'border-red-500/40'
      };
  }
};

export const LivePushManager: React.FC<LivePushManagerProps> = ({ onNavigateSection }) => {
  const { config } = useConfig();
  const pushConfig = config.pushNotifications;
  const isEnabled = pushConfig?.enabled !== false;

  const isIOS =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone));

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const [promptDismissed, setPromptDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const ts = localStorage.getItem(PROMPT_DISMISSED_AT_KEY);
      if (!ts) return false;
      const ageMs = Date.now() - Number(ts);
      return ageMs < 24 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  });

  const [visibleToast, setVisibleToast] = useState<LivePushNotification | null>(null);
  const [optInSuccessBanner, setOptInSuccessBanner] = useState(false);
  const [optInErrorMsg, setOptInErrorMsg] = useState('');
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [isWebPushSynced, setIsWebPushSynced] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const triggeredIdsRef = useRef<Set<string>>(new Set());
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);

  const ensureServiceWorker = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
      if (swRegRef.current) return swRegRef.current;
      const existing = await navigator.serviceWorker.getRegistration('/');
      const reg = existing || (await navigator.serviceWorker.register('/sw.js', { scope: '/' }));
      swRegRef.current = reg;
      return reg;
    } catch (err) {
      console.warn('Service Worker registration error:', err);
      return null;
    }
  }, []);

  // Register Service Worker on mount
  useEffect(() => {
    if (!isEnabled) return;
    ensureServiceWorker();
  }, [isEnabled, ensureServiceWorker]);

  // Sync Web Push subscription (VAPID) with backend server
  const syncWebPushSubscription = useCallback(async (): Promise<boolean> => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      return false;
    }

    try {
      const reg = (await ensureServiceWorker()) || (await navigator.serviceWorker.ready);
      if (!reg || !reg.pushManager) return false;

      const keyRes = await fetch('/api/push/vapid-public-key', {
        headers: { Accept: 'application/json' },
      });
      const contentType = keyRes.headers.get('content-type') || '';
      if (!keyRes.ok || !contentType.includes('application/json')) {
        return false;
      }
      const { publicKey } = await keyRes.json();
      if (!publicKey) return false;

      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      let subscription = await reg.pushManager.getSubscription();

      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      }

      if (!subscription) return false;

      const subRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          userAgent: navigator.userAgent,
        }),
      });

      if (subRes.ok) {
        setIsWebPushSynced(true);
        return true;
      }
    } catch (err) {
      console.warn('Web Push subscription sync warning:', err);
    }
    return false;
  }, [ensureServiceWorker]);

  // Auto-sync subscription for users who already granted notification permission
  useEffect(() => {
    if (!isEnabled) return;
    if (permission === 'granted') {
      syncWebPushSubscription();
    }
  }, [isEnabled, permission, syncWebPushSubscription]);

  // Show OS notification via ServiceWorkerRegistration.showNotification (works on Android & iOS PWA; avoids mobile `new Notification` Illegal constructor)
  const showOsNotification = useCallback(
    async (
      title: string,
      options: {
        body: string;
        icon?: string;
        badge?: string;
        image?: string;
        tag?: string;
        actionUrl?: string;
        pushId?: string;
      }
    ) => {
      if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
        return;
      }

      const safeIcon = sanitizePushIcon(options.icon);
      const swOptions: NotificationOptions & { renotify?: boolean; vibrate?: number[]; image?: string } = {
        body: options.body,
        icon: safeIcon,
        badge: FALLBACK_PNG_ICON,
        tag: options.tag || options.pushId || 'buenisima-live',
        renotify: true,
        vibrate: [200, 100, 200],
        data: {
          url: options.actionUrl || '/',
          pushId: options.pushId,
        },
      };

      if (options.image && options.image.startsWith('http')) {
        swOptions.image = options.image;
      }

      try {
        if ('serviceWorker' in navigator) {
          const reg = (await ensureServiceWorker()) || (await navigator.serviceWorker.ready);
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, swOptions);
            return;
          }
        }
      } catch (err) {
        console.warn('SW showNotification fallback:', err);
      }

      // Desktop-only fallback when Service Worker is unavailable
      try {
        const nativeNotif = new Notification(title, {
          body: options.body,
          icon: safeIcon,
          badge: FALLBACK_PNG_ICON,
          tag: options.tag,
        });
        nativeNotif.onclick = () => {
          window.focus();
          if (options.actionUrl) {
            if (options.actionUrl.startsWith('#') && onNavigateSection) {
              onNavigateSection(options.actionUrl.replace('#', ''));
            } else {
              window.open(options.actionUrl, '_blank', 'noopener,noreferrer');
            }
          }
          nativeNotif.close();
        };
      } catch {
        // Mobile browsers without SW throw Illegal constructor on `new Notification`
      }
    },
    [ensureServiceWorker, onNavigateSection]
  );

  const triggerNotification = useCallback(
    (incoming: LivePushNotification | null | undefined, fromServiceWorkerPush = false) => {
      if (!isEnabled || !incoming || !incoming.active || !incoming.id || !incoming.title) return;

      // Prevent duplicate triggers for the same push ID in this browser/session
      if (triggeredIdsRef.current.has(incoming.id)) return;
      try {
        const lastSeenId = localStorage.getItem(LAST_SEEN_PUSH_KEY);
        if (lastSeenId === incoming.id) {
          triggeredIdsRef.current.add(incoming.id);
          return;
        }
      } catch {
        // Ignore storage errors
      }

      // Skip notifications older than 24h on initial page load
      if (incoming.sentAt) {
        const ageMs = Date.now() - new Date(incoming.sentAt).getTime();
        if (!Number.isNaN(ageMs) && ageMs > 24 * 60 * 60 * 1000) {
          triggeredIdsRef.current.add(incoming.id);
          return;
        }
      }

      triggeredIdsRef.current.add(incoming.id);
      try {
        localStorage.setItem(LAST_SEEN_PUSH_KEY, incoming.id);
      } catch {
        // Ignore
      }

      setVisibleToast(incoming);

      if (incoming.playSound !== false && pushConfig?.playSound !== false) {
        playNotificationChime();
      }

      // When triggered from Firestore/Socket while app is open, also fire SW OS notification unless SW Push already showed it
      if (!fromServiceWorkerPush && permission === 'granted') {
        showOsNotification(incoming.title, {
          body: incoming.message,
          icon: incoming.imageUrl || pushConfig?.defaultIconUrl || config.navigation.logoUrl,
          image: incoming.imageUrl ? resolveDirectImageUrl(incoming.imageUrl) : undefined,
          tag: incoming.id,
          pushId: incoming.id,
          actionUrl: incoming.actionUrl,
        });
      }
    },
    [isEnabled, permission, pushConfig?.playSound, pushConfig?.defaultIconUrl, config.navigation.logoUrl, showOsNotification]
  );

  // Listen to messages from Service Worker (push received in background / notification clicked)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data) return;
      if (data.type === 'PUSH_RECEIVED' && data.payload) {
        triggerNotification({ ...data.payload, active: true }, true);
      } else if (data.type === 'NAVIGATE_SECTION' && data.section && onNavigateSection) {
        onNavigateSection(data.section);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [triggerNotification, onNavigateSection]);

  // 1. Watch Firestore realtime config.pushNotifications.activeNotification
  useEffect(() => {
    if (!isEnabled) {
      setVisibleToast(null);
      return;
    }
    if (pushConfig?.activeNotification) {
      triggerNotification(pushConfig.activeNotification);
    }
  }, [isEnabled, pushConfig?.activeNotification, triggerNotification]);

  // 2. Listen to Socket.IO real-time relay (for instant live cabin alerts)
  useEffect(() => {
    if (!isEnabled) return;
    let socket: Socket | null = null;
    try {
      socket = io({
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 3000,
        reconnectionAttempts: 5
      });

      socket.on('connect', () => {
        socket?.emit('get-live-push');
      });

      socket.on('live-push', (payload: LivePushNotification) => {
        triggerNotification(payload);
      });

      socket.on('live-push-cleared', () => {
        setVisibleToast(null);
      });
    } catch {
      // Static fallback gracefully uses Firestore onSnapshot
    }

    return () => {
      if (socket) socket.disconnect();
    };
  }, [isEnabled, triggerNotification]);

  // 3. Auto-hide timer for active in-page toast (pauses on hover)
  useEffect(() => {
    if (autoHideTimerRef.current) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    if (!visibleToast || isHovered) return;

    const seconds = visibleToast.durationSeconds || pushConfig?.defaultDurationSeconds || 18;
    autoHideTimerRef.current = setTimeout(() => {
      setVisibleToast(null);
    }, Math.max(5, seconds) * 1000);

    return () => {
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
    };
  }, [visibleToast, isHovered, pushConfig?.defaultDurationSeconds]);

  const handleRequestPermission = async () => {
    setOptInErrorMsg('');
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermission('unsupported');
      if (isIOS && !isStandalone) {
        setOptInErrorMsg('En iPhone/iPad: toca Compartir → "Agregar a pantalla de inicio" para activar alertas.');
      }
      return;
    }

    setIsSubscribing(true);
    try {
      await ensureServiceWorker();
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        setPromptDismissed(true);
        await syncWebPushSubscription();
        setOptInSuccessBanner(true);
        playNotificationChime();
        await showOsNotification(config.general.stationName || 'Buenísima 98.7 FM', {
          body: '¡Alertas activadas en tu dispositivo! Recibirás estrenos, concursos y avisos en vivo.',
          icon: pushConfig?.defaultIconUrl || config.navigation.logoUrl,
          tag: 'buenisima-optin-welcome',
          actionUrl: '#hero',
        });
        setTimeout(() => setOptInSuccessBanner(false), 5000);
      } else if (result === 'denied') {
        setPromptDismissed(true);
        setOptInErrorMsg('Permiso bloqueado en tu navegador. Actívalo en Configuración del sitio.');
      }
    } catch {
      setOptInErrorMsg('No se pudieron activar las notificaciones en este navegador.');
    } finally {
      setIsSubscribing(false);
    }
  };

  const handleDismissPrompt = () => {
    setPromptDismissed(true);
    try {
      localStorage.setItem(PROMPT_DISMISSED_AT_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  };

  const handleActionClick = (url?: string) => {
    if (!url) return;
    if (url.startsWith('#')) {
      const targetId = url.replace('#', '');
      if (onNavigateSection) {
        onNavigateSection(targetId);
      } else {
        const el = document.getElementById(targetId);
        el?.scrollIntoView({ behavior: 'smooth' });
      }
      setVisibleToast(null);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  if (!isEnabled) return null;

  const showIOSInstallHint = isIOS && !isStandalone && permission === 'unsupported';

  const showOptInCard =
    pushConfig?.showOptInPrompt !== false &&
    (permission === 'default' || showIOSInstallHint) &&
    !promptDismissed;

  const showFloatingBell =
    !showOptInCard &&
    !visibleToast &&
    (permission === 'default' || permission === 'granted' || Boolean(pushConfig?.activeNotification?.active));

  const categoryMeta = getCategoryMeta(visibleToast?.category, visibleToast?.badgeText);
  const CategoryIcon = categoryMeta.icon;

  return (
    <>
      {/* 1. Live In-Page Push Toast Card (Bottom Right) */}
      {visibleToast && (
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[95] w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-[#0b1120]/95 backdrop-blur-xl border ${categoryMeta.ringClass} shadow-[0_20px_50px_rgba(0,0,0,0.65)] text-white overflow-hidden animate-fade-in-up`}
          role="status"
          aria-live="polite"
        >
          <div className={`h-1 w-full bg-gradient-to-r ${categoryMeta.accent}`} />
          <div className="p-4">
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <span className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${categoryMeta.badgeClass}`}>
                <CategoryIcon size={11} className={visibleToast.category === 'live' ? 'animate-pulse' : ''} />
                <span>{categoryMeta.label}</span>
              </span>
              <button
                type="button"
                onClick={() => setVisibleToast(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Cerrar notificación"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex items-start gap-3">
              {visibleToast.imageUrl ? (
                <img
                  src={resolveDirectImageUrl(visibleToast.imageUrl)}
                  alt={visibleToast.title}
                  className="w-14 h-14 rounded-xl object-cover flex-shrink-0 border border-white/10"
                />
              ) : (
                <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${categoryMeta.accent} flex items-center justify-center flex-shrink-0 shadow-md`}>
                  <BellRing size={20} className="text-white" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <h4 className="font-black text-sm sm:text-base text-white leading-snug mb-1">
                  {visibleToast.title}
                </h4>
                <p className="text-xs text-gray-300 leading-relaxed whitespace-pre-line">
                  {visibleToast.message}
                </p>
              </div>
            </div>

            {visibleToast.actionUrl && (
              <div className="mt-3 pt-2.5 border-t border-white/10 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleActionClick(visibleToast.actionUrl)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r ${categoryMeta.accent} hover:brightness-110 transition-all shadow-md`}
                >
                  <span>{visibleToast.actionLabel || 'Ver Ahora'}</span>
                  <ExternalLink size={12} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Opt-in Confirmation Toast */}
      {optInSuccessBanner && (
        <div className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-[95] bg-emerald-950/95 border border-emerald-500/40 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 max-w-xs animate-fade-in-up">
          <CheckCircle2 size={20} className="text-emerald-400 flex-shrink-0" />
          <p className="text-xs font-medium">
            {isWebPushSynced
              ? '¡Alertas móviles activadas! Te llegarán incluso con el navegador cerrado.'
              : '¡Alertas activadas! Ya estás conectado a nuestras notificaciones en vivo.'}
          </p>
        </div>
      )}

      {/* 3. Visitor Opt-In Prompt Banner (Bottom Left) */}
      {showOptInCard && (
        <div className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-[90] w-[calc(100vw-2rem)] max-w-xs rounded-2xl bg-[#0d1424]/95 backdrop-blur-xl border border-amber-500/30 shadow-2xl p-4 text-white animate-fade-in-up">
          <button
            type="button"
            onClick={handleDismissPrompt}
            className="absolute top-2.5 right-2.5 text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>

          <div className="flex items-start gap-3 pr-5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center flex-shrink-0 shadow-lg shadow-amber-900/30">
              {showIOSInstallHint ? (
                <Smartphone size={19} className="text-white" />
              ) : (
                <BellRing size={19} className="text-white animate-bounce" />
              )}
            </div>
            <div>
              <h4 className="text-sm font-black text-white leading-tight">
                {pushConfig?.optInTitle || '¡Activa las Alertas En Vivo!'}
              </h4>
              <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">
                {showIOSInstallHint
                  ? 'En iPhone/iPad: toca el botón Compartir y elige "Agregar a pantalla de inicio" para recibir notificaciones.'
                  : pushConfig?.optInSubtitle || 'Entérate al instante en tu celular de estrenos, concursos, saludos y programas en vivo.'}
              </p>
            </div>
          </div>

          {optInErrorMsg && (
            <p className="mt-2 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
              {optInErrorMsg}
            </p>
          )}

          <div className="mt-3 flex items-center gap-2">
            {!showIOSInstallHint ? (
              <button
                type="button"
                disabled={isSubscribing}
                onClick={handleRequestPermission}
                className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs py-2 px-3 rounded-xl transition-all shadow-md disabled:opacity-60"
              >
                {isSubscribing ? 'Activando...' : pushConfig?.optInButtonText || 'Activar Alertas'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDismissPrompt}
                className="flex-1 bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold text-xs py-2 px-3 rounded-xl transition-all"
              >
                Entendido
              </button>
            )}
            <button
              type="button"
              onClick={handleDismissPrompt}
              className="px-3 py-2 text-[11px] font-semibold text-gray-400 hover:text-white rounded-xl hover:bg-white/5 transition-colors"
            >
              Ahora no
            </button>
          </div>
        </div>
      )}

      {/* 4. Discrete Floating Bell to re-open Active Push or Enable Alerts */}
      {showFloatingBell && (
        <button
          type="button"
          onClick={() => {
            if (pushConfig?.activeNotification?.active && !visibleToast) {
              setVisibleToast(pushConfig.activeNotification);
            } else if (permission === 'default') {
              handleRequestPermission();
            } else if (permission === 'granted') {
              syncWebPushSubscription().then(() => {
                setOptInSuccessBanner(true);
                setTimeout(() => setOptInSuccessBanner(false), 3500);
              });
            }
          }}
          title={
            pushConfig?.activeNotification?.active
              ? 'Ver anuncio en vivo'
              : permission === 'granted'
                ? 'Alertas activadas en este dispositivo'
                : 'Activar alertas en vivo'
          }
          className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-[88] w-11 h-11 rounded-full bg-[#0d1424]/90 hover:bg-amber-500 text-amber-400 hover:text-slate-950 border border-amber-500/40 shadow-xl flex items-center justify-center transition-all hover:scale-105"
        >
          <Bell size={19} />
          {pushConfig?.activeNotification?.active && (
            <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-500 border-2 border-[#0d1424] animate-ping" />
          )}
          {!pushConfig?.activeNotification?.active && permission === 'granted' && (
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#0d1424]" />
          )}
        </button>
      )}
    </>
  );
};
