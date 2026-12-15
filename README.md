# Report System — Finishing, Resep FA, Printing

## Halaman aktif
- `/users` — kelola pengguna (khusus role admin): tambah, edit, ganti password, dan aktif/nonaktif akun. Penghapusan permanen tidak disediakan agar riwayat pembuat data produksi tetap terjaga.
- `/` — scan identitas produk resep FA dan validasi hasil baca (akun dengan grup akses `all` atau `resep`).
- `/recipes/archive` — arsip resep FA (akun dengan grup akses `all` atau `resep`).
- `/printing` — input produksi printing (akun dengan grup akses `all` atau `printing`).
- `/printing/recap` — rekap produksi printing (akun dengan grup akses `all` atau `printing`).
- `/finishing` — input produksi finishing (akun dengan grup akses `all` atau `finishing`).
- `/finishing/recap` — rekap finishing: filter tanggal, bagian, mesin, shift, satuan; total produksi per satuan untuk seluruh hasil filter; edit/hapus; ekspor Excel sesuai filter untuk semua hasil, termasuk yang tidak terlihat pada halaman tabel saat ini.
- `/finishing/report` — laporan produksi finishing harian per bagian dan shift (akun dengan grup akses `finishing` atau `all`).

## Laporan produksi finishing
Setiap entri laporan disimpan per tanggal, bagian, dan shift (Shift 1–3). Data lama yang belum memiliki shift ditampilkan sebagai "Tanpa Shift" dan tidak diubah otomatis. Sebelum deploy, jalankan `supabase/finishing_report_shift.sql` satu kali pada database yang sudah memiliki tabel `finishing_daily_report`.

Halaman dan API modul dashboard PPC lama telah dihapus dari aplikasi. Data lama pada tabel `ppc_module_records` tidak dihapus.

## Scan resep FA
OCR hanya membaca identitas produk dari kepala dokumen, motif pada kotak RS, dan tanggal dokumen di bagian bawah. Contoh motif `RS 139 CM` dan tanggal `7 November 2026` diisi otomatis jika terbaca; tanggal awal tetap mengikuti Asia/Jakarta bila tanggal dokumen tidak terbaca. Petugas harus memeriksa identitas, mesin, motif, serta tanggal sebelum menyimpan. Rincian kebutuhan benang tidak dipindai atau diwajibkan lagi. Data rincian pada arsip lama tidak dihapus dari database, tetapi tidak ditampilkan dalam formulir, detail, maupun ekspor terbaru.

## Form finishing
Bagian dan mesin: Bakar Bulu (Mesin 1, Mesin 2); Stenter (Yamuma, MW1, MW2); Desizing/Washing (Panon, Xilian, Haspel); Calendar (Ramish, Wakayama, Sadhu). Shift 1–3. Satuan Meter, Kodi, Potong. Kendala: Tidak Ada, Kebersihan, Sambung Kain, Kerusakan Mesin, Tunggu Air, Tunggu Sangan, Bikin Obat, Istirahat, Sholat, Lain Lain. Daftar downtime dapat ditambah/dihapus (maksimal 30) dengan durasi menit opsional dan jumlah durasi maksimal 1.440 menit. Keterangan opsional. Tanggal awal mengikuti kalender Asia/Jakarta. Kecepatan mesin berupa angka tanpa satuan karena satuannya belum ditentukan.

Hak akses baru menggunakan `role` (`admin` atau `user`) dan `access_group` (`all`, `printing`, `finishing`, atau `resep`). Role `admin` selalu memiliki grup `all` dan dapat membuka `/users`; role `user` tidak dapat membuka halaman atau API pengelolaan pengguna. Grup `all` dapat membuka seluruh modul, sedangkan grup lainnya hanya dapat membuka bagiannya. Kolom `access_role` lama tetap disinkronkan sementara agar endpoint yang belum dimigrasikan tetap berjalan.

## Setup
1. Instal: `npm ci`.
2. Atur `.env.local`: `DATABASE_URL` koneksi PostgreSQL Supabase proyek PPC; `APP_ORIGIN` URL produksi (tanpa slash akhir). Jangan commit `.env.local`.
3. Jika struktur manajemen pengguna belum diterapkan, jalankan `supabase/user_management.sql` satu kali pada project PPC. Skrip mempertahankan ID pengguna serta relasi data produksi yang sudah ada.
4. Jika tabel finishing belum ada, jalankan `supabase/finishing_production.sql` di SQL Editor project PPC. Jika tabel sudah ada, **jangan jalankan ulang skrip awal**; jalankan `supabase/finishing_multiple_issues.sql` sebelum menjalankan aplikasi versi ini. Migrasi mempertahankan kendala lama tanpa mengarang durasi menit.
5. Untuk data Printing yang sudah ada, jalankan `supabase/printing_production_units.sql` satu kali. Data lama mendapat satuan Meter. Migrasi ini sudah diterapkan pada database `ppc-system`.
6. Opsional: buat akun melalui perintah `npm run user:create -- --finishing` (atau `--admin`, `--ppc`, `--printing`, `--resep`); nama dan password dimasukkan secara interaktif. Password minimal 5 karakter.
7. Jalankan `npm run dev`; verifikasi `npm test` dan `npm run build` sebelum deploy.

Koneksi database melalui server dengan query berparameter. Sesi disimpan pada `ppc_sessions` dan cookie HttpOnly. Tabel finishing menerapkan RLS serta menolak akses anonim. Filter dan hak akses diverifikasi di server. Beberapa kendala dapat disimpan dalam satu input produksi; kolom `issue` lama tetap berisi kendala pertama untuk kompatibilitas.

## Printing
Menu menggunakan nama Input Produksi Printing dan Rekap Produksi Printing. Jumlah produksi memilih Meter atau Kodi, sehingga total rekap dipisah sesuai satuannya. Downtime (menit) opsional; kendala dapat dipilih Tidak Ada. Catatan Printing lama tetap disimpan di tabel `printing_lost_time`, dan kolom `production_meters` lama tetap dipertahankan untuk kompatibilitas sementara.


## Update input produksi Finishing: tiga kolom jumlah

Setelah memperbarui kode, jalankan SQL `supabase/finishing_three_production_columns.sql`
satu kali pada SQL Editor Supabase yang terhubung ke database Report System.
Migrasi ini hanya menambahkan kolom jumlah produksi kedua dan ketiga beserta satuannya;
data lama tidak dihapus. Sesudah migrasi berhasil, deploy ulang aplikasi.
