// Service Worker for BUENÍSIMA 98.7 FM - Background & Mobile Web Push Notifications

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

const sanitizeIconUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return '/images/pwa-192x192.png';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase().endsWith('.svg')) {
    return '/images/pwa-192x192.png';
  }
  return trimmed;
};

self.addEventListener('push', (event) => {
  let payload = {
    id: 'buenisima-live-' + Date.now(),
    title: 'BUENÍSIMA 98.7 FM',
    message: '¡Nueva transmisión en vivo!',
    icon: '/images/pwa-192x192.png',
    badge: '/images/pwa-192x192.png',
    actionUrl: '/',
    badgeText: 'EN VIVO',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch (_) {
      try {
        const text = event.data.text();
        if (text) payload.message = text;
      } catch (_) {}
    }
  }

  const title = payload.title || 'BUENÍSIMA 98.7 FM';
  const body = payload.message || payload.body || '¡Escucha nuestra señal en vivo!';
  const icon = sanitizeIconUrl(payload.imageUrl || payload.icon);
  const badge = '/images/pwa-192x192.png';
  const tag = payload.id || 'buenisima-live';

  const notifOptions = {
    body,
    icon,
    badge,
    tag,
    renotify: true,
    vibrate: [220, 100, 220],
    requireInteraction: false,
    timestamp: Date.now(),
    data: {
      url: payload.actionUrl || '/',
      pushId: payload.id,
      payload,
    },
  };

  if (payload.imageUrl && typeof payload.imageUrl === 'string' && payload.imageUrl.startsWith('http')) {
    notifOptions.image = payload.imageUrl;
  }

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, notifOptions),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          clientList.forEach((client) => {
            client.postMessage({
              type: 'PUSH_RECEIVED',
              payload,
            });
          });
        })
        .catch(() => {}),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const targetUrl = rawUrl.startsWith('#')
    ? new URL('/' + rawUrl, self.location.origin).href
    : rawUrl.startsWith('http')
      ? rawUrl
      : new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then(() => {
              if (rawUrl.startsWith('#')) {
                client.postMessage({ type: 'NAVIGATE_SECTION', section: rawUrl.replace('#', '') });
              }
              return client;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    fetch('/api/push/vapid-public-key')
      .then((res) => res.json())
      .then((data) => {
        if (!data || !data.publicKey) return null;
        return self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(data.publicKey),
        });
      })
      .then((sub) => {
        if (!sub) return null;
        return fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: sub.toJSON() }),
        });
      })
      .catch(() => {})
  );
});
