import type { Metadata } from 'next';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: 'Tidak Ada Koneksi',
  description: 'Halaman offline Report System.',
};

export default function OfflinePage() {
  return (
    <main className="offline-page">
      <section className="offline-card">
        <img src="/icons/icon-192.png" alt="" width={96} height={96} />
        <h1>Anda sedang offline</h1>
        <p>
          Koneksi internet tidak tersedia. Periksa jaringan Anda, lalu muat
          ulang halaman untuk melanjutkan.
        </p>
        <a href="/">Coba Lagi</a>
      </section>
    </main>
  );
}
