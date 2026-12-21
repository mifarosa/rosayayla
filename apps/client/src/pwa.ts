// Registers the Workbox service worker on web (no-op on native).
import { Platform } from 'react-native';

export function registerServiceWorker(): void {
  if (Platform.OS !== 'web') return;
  const nav = (
    globalThis as { navigator?: { serviceWorker?: { register: (u: string) => Promise<unknown> } } }
  ).navigator;
  if (!nav?.serviceWorker || process.env.NODE_ENV !== 'production') return;
  nav.serviceWorker.register('/sw.js').catch(() => undefined);
}
