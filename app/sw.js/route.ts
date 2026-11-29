// src/app/sw.js/route.ts
import { NextResponse } from 'next/server';

export async function GET() {
  const swCode = `
    self.addEventListener('install', (event) => {
      self.skipWaiting();
    });

    self.addEventListener('activate', (event) => {
      // activated
    });

    self.addEventListener('push', (event) => {
      const payload = event.data ? event.data.text() : '';
      let data;
      try {
        data = payload ? JSON.parse(payload) : {};
      } catch {
        data = { body: payload };
      }
      const title = data.title || 'FLIP-N PRO';
      const options = {
        body: data.body || '復習の時間です！',
        icon: '/icon.png',
        badge: '/icon.png',
        data: { url: data.url || '/' },
      };
      event.waitUntil(self.registration.showNotification(title, options));
    });

    self.addEventListener('notificationclick', (event) => {
      event.notification.close();
      const target = new URL(event.notification.data?.url || '/', self.location.origin);
      if (target.origin !== self.location.origin) return;
      event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
        for (const client of windows) {
          if (new URL(client.url).origin !== self.location.origin) continue;
          await client.navigate(target.href);
          return client.focus();
        }
        return clients.openWindow(target.href);
      }));
    });
  `;

  return new NextResponse(swCode, {
    headers: {
      'Content-Type': 'application/javascript',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    },
  });
}