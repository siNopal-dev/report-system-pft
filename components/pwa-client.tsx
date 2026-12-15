'use client';

import { useEffect, useRef, useState } from 'react';

export default function PwaClient() {
  const [offline, setOffline] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);

    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);

    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production' ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }

    let registration: ServiceWorkerRegistration | null = null;

    const onControllerChange = () => {
      if (!applyingRef.current) return;
      applyingRef.current = false;
      window.location.reload();
    };

    const watchInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return;

      worker.addEventListener('statechange', () => {
        if (
          worker.state === 'installed' &&
          navigator.serviceWorker.controller
        ) {
          setWaiting(worker);
        }
      });
    };

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
        });

        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaiting(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          watchInstalling(registration?.installing ?? null);
        });
      } catch {
        // Registrasi gagal (mis. bukan HTTPS); aplikasi tetap berjalan normal.
      }
    };

    navigator.serviceWorker.addEventListener(
      'controllerchange',
      onControllerChange
    );
    void register();

    // Periksa pembaruan saat tab kembali aktif.
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void registration?.update().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', onVisible);

    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange
      );
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  function applyUpdate() {
    if (!waiting) return;

    applyingRef.current = true;
    setApplying(true);
    waiting.postMessage({ type: 'SKIP_WAITING' });

    // Jaring pengaman bila controllerchange tidak terpicu.
    window.setTimeout(() => {
      if (applyingRef.current) window.location.reload();
    }, 3000);
  }

  const showUpdate = Boolean(waiting) && !dismissed;

  if (!showUpdate && !offline) return null;

  return (
    <div
      className={offline && !showUpdate ? 'pwa-toast offline' : 'pwa-toast'}
      role="status"
      aria-live="polite"
    >
      {showUpdate ? (
        <>
          <span>Versi baru aplikasi tersedia.</span>
          <button type="button" onClick={applyUpdate} disabled={applying}>
            {applying ? 'Memuat…' : 'Muat ulang'}
          </button>
          <button
            type="button"
            className="pwa-dismiss"
            aria-label="Tutup pemberitahuan"
            onClick={() => setDismissed(true)}
          >
            ×
          </button>
        </>
      ) : (
        <span>Anda sedang offline. Data akan dimuat saat koneksi kembali.</span>
      )}
    </div>
  );
}
