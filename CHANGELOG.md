# Changelog

Semua perubahan penting pada proyek **TRX Monitor CMP (Otomax Monitor)** didokumentasikan dalam file ini.

> **Catatan Sumber Riwayat:** Direktori proyek saat ini belum memiliki riwayat commit Git (`.git`). Pencatatan tanggal dan versi di bawah ini disusun berdasarkan metadata waktu modifikasi berkas (*file timestamps*), catatan audit pada [README.md](./README.md), serta implementasi aktual di dalam source code.

---

## [1.1.0-demo] - 2026-09-13

Pembaruan difokuskan pada penambahan **Demo & Portfolio Mode** agar aplikasi dapat dijalankan dan didemonstrasikan secara mandiri tanpa memerlukan koneksi Microsoft SQL Server (OtomaX) live.

### Added
- **Mock Data Engine** ([services/mock_data.js](./services/mock_data.js)):
  - Dataset simulasi untuk 16 produk (`T10`–`GOPAY20`), 8 reseller (`RS001`–`RS008`), dan 7 modul (`DIGIPOS-01`–`EWALLET-01`).
  - Generator transaksi dinamis (`generateMockTransactions`, default cache 450 transaksi) dan mutasi saldo (`generateMockMutations`, default cache 120 mutasi).
- **Mock SQL Query Executor** ([services/mock_executor.js](./services/mock_executor.js)):
  - Parser & simulator query T-SQL (`executeMockQuery`) yang melayani kebutuhan dashboard pending count, monitor transaksi + paginasi + filter (`kode_produk`, `tujuan`, `reseller`, `modul`), ringkasan omset/laba, breakdown per jam, laporan produk, daftar/update reseller, modul, mutasi, serta data internal rekonsiliasi.
- **Generator File Uji Rekonsiliasi** ([scripts/generate-demo-files.js](./scripts/generate-demo-files.js)):
  - Skrip pembuat berkas contoh laporan supplier ke `public/sample_reconcile.xlsx` dan `public/sample_reconcile.csv` (50 baris pertama dari mock transaksi).
- **Endpoint & Tombol Unduh Contoh CSV Rekonsiliasi** ([routes/reconcile.js](./routes/reconcile.js), [views/reconcile/index.ejs](./views/reconcile/index.ejs)):
  - Penambahan endpoint `GET /reconcile/download-sample` dan tombol *Download Contoh File Rekonsiliasi (Sample CSV)* pada halaman `/reconcile`.
  - Auto-seeding 3 supplier default (`DIGIPOS TELKOMSEL`, `INDOSAT H2H`, `XL VIP SERVER`) apabila tabel `suppliers` masih kosong.
- **Akun Demo Portofolio** ([services/user_service.js](./services/user_service.js), [views/auth/login.ejs](./views/auth/login.ejs)):
  - Auto-seeding user `demo` (password `demo123`, role `admin`) saat inisialisasi jika belum tersedia.
  - Penambahan info box kredensial demo (`admin` / `admin123`) pada halaman login.
- **Indikator Demo Mode Global** ([app.js](./app.js), [views/layout.ejs](./views/layout.ejs), [.env](./.env)):
  - Middleware global `res.locals.isDemoMode` berdasarkan `DEMO_MODE === 'true'` atau `NODE_ENV === 'demo'`.
  - Badge indikator Demo Mode di navbar pada `views/layout.ejs`.
  - Konfigurasi `.env` dengan `PORT=4010` dan `DEMO_MODE=true`.

### Changed
- **Konektor SQL Server dengan Offline Fallback** ([services/sqlserver.js](./services/sqlserver.js)):
  - Penambahan fungsi `isDemoMode()`.
  - `connect()`, `testConnection()`, dan `query()` otomatis mengarahkan query ke `executeMockQuery()` ketika `DEMO_MODE=true` atau saat koneksi ke MSSQL gagal/offline (*Demo Fallback*).

---

## [1.0.0] - 2026-01-31

Rilis baseline produksi lengkap mencakup modul monitoring, rekonsiliasi, otomasi operasional, pelaporan keuangan/stok, manajemen pengguna, serta pengerasan keamanan (*security hardening*).

### Added
- **Autentikasi, RBAC, & Audit Trail** (`2026-01-12` – `2026-01-13`):
  - Login/Logout berbasis session (`routes/auth.js`, `middleware/auth.js`: `ensureAuthenticated`, `ensureAdmin`).
  - Manajemen user & ganti password dengan hashing `bcryptjs` (`routes/users.js`, `services/user_service.js`, `views/users/*`).
  - Pencatatan aktivitas HTTP setiap user terautentikasi ke tabel `activity_logs` (`middleware/activity_logger.js`, `services/activity_log_service.js`, `routes/activity_logs.js`).
- **Rekonsiliasi Transaksi Supplier** (`2026-01-28`):
  - Upload file `.xlsx`/`.csv` via `multer`, deteksi header kolom otomatis (*case-insensitive & fuzzy match*), normalisasi nomor `62` → `0`, pencocokan status/SN terhadap data OtomaX, serta ekspor Excel (`routes/reconcile.js`, `services/reconcile_service.js`, `views/reconcile/index.ejs`).
- **Laporan Modul/Supplier & Deposit** (`2026-01-28`):
  - Pengelolaan data supplier, pemetaan kode modul ke supplier, pencatatan deposit harian (`supplier_deposits`), perhitungan HPP/margin, dan ekspor laporan (`routes/supplier_report.js`, `services/supplier_service.js`, `views/supplier_report/index.ejs`).
- **Monitoring Transaksi & Dashboard** (`2026-01-04` – `2026-01-25`):
  - Dashboard utama: status SQL Server & Telegram, jumlah transaksi pending, log notifikasi, dan daftar reseller terblokir (`routes/dashboard.js`, `views/index.ejs`).
  - Halaman monitor transaksi real-time dengan filter multi-kriteria, paginasi, grafik per jam, dan perbandingan harian (`routes/monitor.js`, `views/monitor.ejs`, `views/monitor_compare.ejs`).
- **Mutasi Deposit & Pencocokan Mutasi Bank** (`2026-01-09`):
  - Monitoring mutasi deposit OtomaX dan pencocokan multi-file mutasi bank serta fitur debug parser (`routes/mutasi.js`, `services/mutasi.js`, `views/mutasi/*`).
- **Auto-Block Reseller & Pending Notifier** (`2026-01-09` – `2026-01-12`):
  - Scheduler interval 30 detik (`services/monitor.js`) yang menjalankan pemeriksaan transaksi pending (`services/pending.js`) dan auto-block reseller berdasar threshold transaksi berulang (`services/autoblock.js`).
  - Manajemen whitelist dan unblock reseller (`routes/autoblock.js`, `routes/reseller.js`).
- **Manajemen Modul & Notifikasi Telegram** (`2026-01-04` – `2026-01-12`):
  - Pemetaan `chat_id` Telegram per modul (`routes/modul.js`), pengiriman pesan HTML via Bot API (`services/telegram.js`), dan riwayat log Telegram (`routes/telegram_log.js`).
- **Laporan Produk & Pengelompokan Produk** (`2026-01-04` – `2026-01-12`):
  - CRUD grup produk di SQLite (`product_groups`, `product_group_items`), rekap omset/HPP/laba per produk, dan ekspor (`routes/laporan_produk.js`, `services/product_report_service.js`).
- **Stok Fisik & Snapshot Harian Otomatis** (`2026-01-04` – `2026-01-09`):
  - Pencarian & ekspor stok fisik (`routes/fisik.js`), laporan fisik harian (`routes/fisik_harian.js`), penyimpanan snapshot ke `daily_stock_snapshot` (`services/stock_service.js`), dan cron harian pukul `23:59` WIB (`services/snapshot_scheduler.js`).
- **Konfigurasi Sistem & Dokumentasi** (`2026-01-25` – `2026-01-31`):
  - Halaman pengaturan koneksi SQL Server terenkripsi AES, token Telegram, dan parameter threshold (`routes/config.js`, `views/config.ejs`).
  - Dokumentasi spesifikasi teknis, laporan audit keamanan, instalasi, dan penggunaan pada [README.md](./README.md).

### Security
- Penerapan `helmet` dan `Content-Security-Policy` berbasis nonce per request pada `app.js`.
- Proteksi CSRF (`csurf` berbasis cookie) pada seluruh route form dan mutasi data.
- Pembatasan rate request (`express-rate-limit`, maks. 200 req/menit per IP) dan batas ukuran body `100kb`.
- Penggunaan *parameterized queries* untuk SQLite (`?`) dan MSSQL (`@param`) serta helper `escapeSql`.
- Pembersihan berkas upload sementara setelah parsing selesai.

---

## [0.1.0] - 2025-11-21 s/d 2025-12-23

Inisialisasi fondasi proyek dan utilitas dasar.

### Added
- Skema awal database lokal SQLite `config.sqlite` (`config`, `notif_log`, `blocked_reseller_log`) di [config/db.js](./config/db.js).
- Utilitas enkripsi/dekripsi AES (`CryptoJS`) untuk kredensial SQL Server di [config/encryption.js](./config/encryption.js).
- Skrip generator `ENCRYPTION_KEY` di [scripts/generate-key.js](./scripts/generate-key.js).
- Skrip peluncur Windows [run.bat](./run.bat).
- Prototipe modul pemeriksaan pending per modul [services/auto_complaint.js](./services/auto_complaint.js).
- Aset UI template dasar (`mantis-free-bootstrap-admin-template`).
