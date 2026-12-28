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
Bagian dan mesin: Bakar Bulu (Mesin 1, Mesin 2); Stenter (Yamuna, Mikwang I, Mikwang II); Desizing/Washing (Xian Lian, Panon, Haspel); Calendar (Sando, Wakayama, Ramish). Shift 1–3. Satuan Meter, Kodi, Potong. Satu laporan dapat memiliki hingga 500 kelompok produksi. Setiap kelompok menyimpan jumlah, satuan, Kode Produksi, Kode Global opsional, Konstruksi yang dapat diisi manual atau dipilih dari master 243 kode (otomatis terisi saat Kode Produksi cocok), dan catatan masing-masing. Daftar downtime/kendala dapat ditambah/dihapus (maksimal 30) dengan durasi menit opsional, catatan per kendala, dan jumlah durasi maksimal 1.440 menit. Kecepatan mesin berupa angka tanpa satuan karena satuannya belum ditentukan. Tanggal awal mengikuti kalender Asia/Jakarta.

Rekap Finishing menyediakan filter Kode Produksi serta menampilkan Kode Produksi, Kode Global, Konstruksi, catatan produksi, dan catatan setiap kendala. Ekspor Excel terdiri dari dua sheet: `Produksi` dan `Kendala`, sehingga detail kelompok produksi (termasuk Kode Global) dan downtime dapat dianalisis secara terpisah.

Hak akses baru menggunakan `role` (`admin` atau `user`) dan `access_group` (`all`, `printing`, `finishing`, atau `resep`). Role `admin` selalu memiliki grup `all` dan dapat membuka `/users`; role `user` tidak dapat membuka halaman atau API pengelolaan pengguna. Grup `all` dapat membuka seluruh modul, sedangkan grup lainnya hanya dapat membuka bagiannya. Kolom `access_role` lama tetap disinkronkan sementara agar endpoint yang belum dimigrasikan tetap berjalan.

## Setup
1. Instal: `npm ci`.
2. Atur `.env.local`: `DATABASE_URL` koneksi PostgreSQL Supabase proyek PPC; `APP_ORIGIN` URL produksi (tanpa slash akhir). Jangan commit `.env.local`.
3. Jika struktur manajemen pengguna belum diterapkan, jalankan `supabase/user_management.sql` satu kali pada project PPC. Skrip mempertahankan ID pengguna serta relasi data produksi yang sudah ada.
4. Jika tabel finishing belum ada, jalankan `supabase/finishing_production.sql` di SQL Editor project PPC. Jika tabel sudah ada, **jangan jalankan ulang skrip awal**.
5. Setelah tabel Finishing tersedia, jalankan `supabase/finishing_multiple_issues.sql` (bila belum pernah dijalankan), lalu jalankan `supabase/finishing_enhancements.sql`. Migrasi enhancements memastikan kolom jumlah kedua/ketiga dan JSON kelompok produksi tersedia, menambahkan Kode Produksi serta Kode Global opsional, menambahkan catatan per kendala, menyeragamkan nama bagian dan mesin lama, serta memindahkan nilai dari kolom jumlah lama ke JSON tanpa menghapus kolom kompatibilitas. Jalankan sebelum deploy aplikasi baru.
6. Untuk data Printing yang sudah ada, jalankan `supabase/printing_production_units.sql` satu kali. Data lama mendapat satuan Meter. Migrasi ini sudah diterapkan pada database `ppc-system`.
   Untuk database yang sebelumnya sudah menjalankan migrasi Finishing versi lama dan hanya membutuhkan penambahan Kode Global, tersedia migrasi inkremental `supabase/finishing_kode_global_and_group_metadata.sql` (sudah diterapkan pada `ppc-system`). Pada instalasi baru, `supabase/finishing_enhancements.sql` sudah mencakup kolom tersebut.
7. Opsional: buat akun melalui perintah `npm run user:create -- --finishing` (atau `--admin`, `--ppc`, `--printing`, `--resep`); nama dan password dimasukkan secara interaktif. Password minimal 5 karakter.
8. Jalankan `npm run dev`; verifikasi `npm test` dan `npm run build` sebelum deploy.

Koneksi database melalui server dengan query berparameter. Sesi disimpan pada `ppc_sessions` dan cookie HttpOnly. Tabel finishing menerapkan RLS serta menolak akses anonim. Filter dan hak akses diverifikasi di server. Beberapa kendala dapat disimpan dalam satu input produksi; kolom `issue` lama tetap berisi kendala pertama untuk kompatibilitas.

## Printing
Menu menggunakan nama Input Produksi Printing dan Rekap Produksi Printing. Jumlah produksi memilih Meter atau Kodi, sehingga total rekap dipisah sesuai satuannya. Downtime (menit) opsional. Dropdown kendala Printing menggunakan daftar terbaru: Ganti Motif, Cuci Plangkan, Persiapan Produksi, Ganti Warna, Boiler Thouble, Perbaikan Screen, Mesin Throuble, Uap Down, Couting Blanket, Perbaikan Rakel, Screen Sobek/Bocor, Tunggu Pasta, Tunggu Kain, Cuci Washer, Cuci Spray, Kain Throuble, Air Habis, Listrik Padam, Kebersihan Mesin, Screen Kotor, dan Lain-lain. Nilai kendala historis tetap diterima API agar data lama bisa diedit tanpa mengubah riwayat. Jalankan `supabase/printing_issue_options_update.sql` pada database yang sudah berjalan sebelum deploy versi ini; migrasi hanya memperbarui constraint header kendala dan tidak mengubah catatan lama.


## Migrasi lama tiga kolom jumlah

`supabase/finishing_three_production_columns.sql` tetap disertakan sebagai catatan migrasi versi lama. Untuk versi gabungan terbaru, gunakan `supabase/finishing_enhancements.sql`; skrip tersebut juga menambahkan kolom kedua/ketiga bila belum ada dan memindahkan data lamanya ke kelompok produksi tanpa menghapus kolom sumber.
