# Sistem Printing PFT

Report System menyediakan Input Produksi Printing di `/printing`, Rekap Produksi Printing di `/printing/recap`, serta Proses Produksi di `/dashboard/processes`. Setiap halaman memiliki URL tersendiri dan sidebar yang sama. Proses Produksi membaca modul PPC yang sama, khusus akun printing hanya baca. Data lost time berada di tabel `public.printing_lost_time` proyek Supabase `ppc-system`; tabel dan akses `printing` sudah diterapkan.

Pakai folder ini untuk memperbarui proyek Next.js PPC, kemudian deploy ulang dengan `DATABASE_URL` yang sudah dipakai PPC. Berkas `.env.local` pribadi tidak disertakan.

Buat akun lewat terminal interaktif: `npm run user:create -- --printing`. Masukkan username dan password minimal 5 karakter saat diminta. Password disimpan sebagai hash. Login melalui `/login`; akun printing diarahkan ke `/printing`. Tidak ada akun yang dibuat otomatis.

Rekap menampilkan maksimal 5.000 catatan terbaru. Produksi dan lost time diinput terpisah karena belum ditentukan relasi per nomor order.

## Beberapa kendala dalam satu catatan

Form menyediakan baris Downtime dan Kendala yang dapat ditambah atau dihapus sebelum disimpan. Produksi disimpan sekali untuk setiap catatan. Migrasi `supabase/printing_multiple_issues.sql` sudah diterapkan pada database PPC; gunakan berkas SQL ini untuk database lain yang masih memakai skema lama.

## Satuan dan downtime
Versi terbaru memilih satuan Meter atau Kodi dan menampilkan total terpisah per satuan. Jalankan migrasi `supabase/printing_production_units.sql` sekali pada database yang belum memilikinya. Nama tabel lama dipertahankan agar data dan aplikasi lama tetap kompatibel selama proses deploy.
