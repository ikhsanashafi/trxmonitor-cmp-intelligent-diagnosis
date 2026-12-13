# Dokumentasi Teknis (Doktek) — TRX Monitor CMP (Otomax Monitor)

**Versi Dokumen:** 1.0 (Baseline Sebelum Penambahan Modul AI)  
**Nama Aplikasi:** `otomax-monitor` / TRX Monitor CMP  
**Versi Aplikasi:** `1.0.0` (dengan dukungan `DEMO_MODE`)  
**Runtime:** Node.js + Express.js  

---

## 1. Gambaran Umum Sistem

**TRX Monitor CMP (Otomax Monitor)** adalah aplikasi web berbasis Node.js untuk memantau transaksi server pulsa/PPOB **OtomaX**, mengelola rekonsiliasi data supplier, memantau mutasi deposit bank, menghitung performa modul/produk, memantau stok fisik harian, serta menjalankan otomasi operasional (peringatan transaksi pending dan pemblokiran reseller otomatis) dengan notifikasi Telegram.

Untuk mendukung pengujian dan portofolio tanpa memerlukan server Microsoft SQL Server (MSSQL) aktif, sistem dilengkapi **Demo & Portfolio Mode** (`DEMO_MODE=true`) yang menyediakan *mock data engine* dan *mock SQL query executor*.

### Stack Teknologi (`package.json`)

| Kategori | Teknologi / Paket | Versi | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| **Core Runtime & Web** | `express` | `^4.18.2` | Routing HTTP & middleware |
| **View Engine** | `ejs`, `ejs-mate` | `^3.1.9`, `^4.0.0` | Server-side HTML rendering & layout |
| **Database Lokal** | `sqlite3` | `^5.1.6` | Penyimpanan config, user, log, grup, supplier |
| **Database Remote** | `mssql` | `^11.0.0` | Koneksi ke database OtomaX (SQL Server) |
| **Keamanan** | `helmet`, `csurf`, `express-rate-limit`, `express-session`, `bcryptjs`, `crypto-js`, `cookie-parser` | `^8.1.0`, `^1.11.0`, `^6.8.0`, `^1.18.2`, `^3.0.3`, `^4.2.0`, `^1.4.6` | Security headers, CSP nonce, CSRF, rate limit, session, hashing password, enkripsi AES |
| **Parsing & Ekspor File** | `multer`, `xlsx`, `exceljs`, `csv-parser` | `^2.0.2`, `^0.18.5`, `^4.4.0`, `^3.2.0` | Upload laporan supplier/mutasi & ekspor Excel |
| **Scheduler & HTTP** | `node-cron`, `axios`, `dotenv`, `ini` | `^3.0.2`, `^1.5.1`, `^17.2.3`, `^6.0.0` | Snapshot stok harian, Telegram Bot API, env config |
| **Packaging** | `pkg` | (build script) | Kompilasi ke executable Windows (`otomaxmonitor.exe`) |

---

## 2. Arsitektur Sistem & Alur Request

Aplikasi menerapkan arsitektur **MVC / Layered Service** dengan pola dual-database (SQLite lokal + MSSQL remote atau Mock Executor saat Demo Mode).

```mermaid
flowchart LR
    U["Browser / Admin"] -->|"HTTP + Cookie Session + CSRF"| E["Express App (app.js)"]
    E --> MW["Security Middleware: Helmet, CSP Nonce, RateLimit (200/m), Session, Auth, ActivityLogger"]
    MW --> R["Routes (routes/*.js)"]
    R --> S["Services (services/*.js)"]
    S -->|"Konfigurasi, User, Log, Supplier, Grup"| SQLite[("SQLite: config.sqlite")]
    S -->|"Query Data OtomaX"| DBGate["services/sqlserver.js"]
    DBGate -->|"DEMO_MODE=false & Terhubung"| MSSQL[("Remote MSSQL OtomaX")]
    DBGate -->|"DEMO_MODE=true atau Fallback"| Mock["services/mock_executor.js + mock_data.js"]
    S -->|"Notifikasi Alert"| TG["Telegram Bot API (services/telegram.js)"]
    Cron["Background Schedulers (30s interval & 23:59 WIB)"] --> S
```

### Urutan Eksekusi Middleware di `app.js`
1. `app.set('trust proxy', 1)` dan `app.disable('x-powered-by')`.
2. `helmet()` + generator CSP `nonce` per-request (`res.locals.cspNonce`).
3. `bodyParser` (`urlencoded` & `json` dengan batas payload `100kb`) dan `cookieParser()`.
4. `express-session` (`maxAge` 24 jam, `httpOnly: true`, `sameSite: 'lax'`, `secure` aktif hanya jika `NODE_ENV === 'production'`).
5. `express-rate-limit` (maksimal `200` request per IP per `1` menit).
6. Injeksi `res.locals.user` dan `res.locals.isDemoMode`.
7. File statis (`public/`) dan `/favicon.ico` (`204`).
8. Route publik: `/auth` (dengan `csrfProtection`).
9. Middleware autentikasi global: `ensureAuthenticated` (`middleware/auth.js`).
10. `activityLogger` (`middleware/activity_logger.js`) mencatat seluruh request user yang sudah login.
11. Protected routes (`/fisik-harian`, `/mutasi`, `/laporan-modul`, `/laporan-produk`, `/users`, `/activity-logs`, `/`, `/config`, `/monitor`, `/autoblock`, `/modul`, `/telegram-log`, `/reseller`, `/fisik`, `/reconcile`).
12. Global CSRF error handler (`EBADCSRFTOKEN` → HTTP `403`).

---

## 3. Struktur Direktori & Modul

| Path | Peran / Tanggung Jawab |
| :--- | :--- |
| [app.js](./app.js) | Entry point Express, middleware keamanan, mount router, inisialisasi DB & scheduler |
| [config/db.js](./config/db.js) | Koneksi SQLite `config.sqlite` & inisialisasi tabel awal (`config`, `notif_log`, `blocked_reseller_log`) |
| [config/encryption.js](./config/encryption.js) | Enkripsi/dekripsi AES (`CryptoJS`) memakai `ENCRYPTION_KEY` dari `.env` |
| [middleware/auth.js](./middleware/auth.js) | Guard sesi `ensureAuthenticated` & RBAC `ensureAdmin` (`role === 'admin'`) |
| [middleware/activity_logger.js](./middleware/activity_logger.js) | Audit logger otomatis setiap request user terautentikasi |
| [routes/auth.js](./routes/auth.js) | Halaman login, proses autentikasi `bcryptjs`, dan logout |
| [routes/dashboard.js](./routes/dashboard.js) | Dashboard utama, hitung pending, log notifikasi, daftar blokir, dan unblock reseller |
| [routes/monitor.js](./routes/monitor.js) | Monitoring transaksi paginasi/filter, grafik per jam, dan perbandingan harian |
| [routes/reconcile.js](./routes/reconcile.js) | Upload laporan supplier, unduh contoh CSV, eksekusi perbandingan rekonsiliasi |
| [routes/mutasi.js](./routes/mutasi.js) | Mutasi deposit OtomaX, pencocokan mutasi bank multi-file, dan debug parser |
| [routes/autoblock.js](./routes/autoblock.js) | Pengaturan toggle auto-block, whitelist reseller, dan manual unblock |
| [routes/modul.js](./routes/modul.js) | Daftar modul OtomaX dan pemetaan `telegram_chat_id` per modul |
| [routes/supplier_report.js](./routes/supplier_report.js) | CRUD supplier, mapping modul-supplier, input deposit harian, dan ekspor laporan |
| [routes/laporan_produk.js](./routes/laporan_produk.js) | Laporan performa produk, CRUD grup produk, dan ekspor Excel |
| [routes/fisik.js](./routes/fisik.js) & [routes/fisik_harian.js](./routes/fisik_harian.js) | Pencarian stok fisik voucher, laporan stok harian, dan trigger snapshot manual |
| [routes/reseller.js](./routes/reseller.js) | Daftar status aktif dan saldo reseller |
| [routes/users.js](./routes/users.js) | Manajemen user (`ensureAdmin`) & ganti password |
| [routes/config.js](./routes/config.js) | Konfigurasi SQL Server (terenkripsi), token/chat Telegram, dan threshold (`ensureAdmin`) |
| [routes/activity_logs.js](./routes/activity_logs.js) | Penampil riwayat audit aktivitas user (`ensureAdmin`) |
| [routes/telegram_log.js](./routes/telegram_log.js) | Penampil riwayat pesan & status pengiriman Telegram |
| [services/sqlserver.js](./services/sqlserver.js) | Connection pool MSSQL dengan switch otomatis ke Demo Mode / Offline Fallback |
| [services/mock_data.js](./services/mock_data.js) & [services/mock_executor.js](./services/mock_executor.js) | Dataset simulasi dan emulator query T-SQL untuk Demo Mode |
| [services/reconcile_service.js](./services/reconcile_service.js) | Parser CSV/XLSX, deteksi header kolom, normalisasi nomor/status, komparasi transaksi |
| [services/pending.js](./services/pending.js) | Pemeriksa transaksi pending melewati batas menit dan pengirim alert Telegram |
| [services/autoblock.js](./services/autoblock.js) | Logika deteksi transaksi berulang pada nomor tujuan yang sama & pemblokiran reseller |
| [services/monitor.js](./services/monitor.js) | Master scheduler (interval 30 detik) & pembersih log unblock |
| [services/snapshot_scheduler.js](./services/snapshot_scheduler.js) & [services/stock_service.js](./services/stock_service.js) | Cron `23:59` WIB untuk menyimpan snapshot stok fisik aktif ke SQLite |
| [services/mutasi.js](./services/mutasi.js) | Query mutasi deposit OtomaX & logika pencocokan mutasi bank |
| [services/supplier_service.js](./services/supplier_service.js) & [services/product_report_service.js](./services/product_report_service.js) | Logika bisnis laporan supplier/deposit & pengelompokan produk |
| [services/telegram.js](./services/telegram.js) | Pengirim pesan HTTP ke `api.telegram.org` & pencatat `telegram_log` |
| [services/user_service.js](./services/user_service.js) & [services/activity_log_service.js](./services/activity_log_service.js) | CRUD user (`admin`/`demo` seeding) dan penyimpanan audit log |
| [services/auto_complaint.js](./services/auto_complaint.js) | Modul prototipe pengecekan pending per modul menggunakan tabel `modul_telegram` |
| [services/utils.js](./services/utils.js) | Helper `escapeSql`, `getCfgNumber`, `formatStatus`, `formatDateTime` |
| [scripts/generate-key.js](./scripts/generate-key.js) | Generator kunci AES 256-bit (`ENCRYPTION_KEY`) ke `.env` |
| [scripts/generate-demo-files.js](./scripts/generate-demo-files.js) | Generator file contoh `public/sample_reconcile.csv` & `.xlsx` |
| [views/](./views/) & [public/](./public/) | Template EJS (Bootstrap 5) & aset publik (`logo.png`, sampel CSV/XLSX) |

---

## 4. Skema Database

### A. Database Lokal SQLite (`config.sqlite`)

Berdasarkan inspeksi langsung terhadap `config.sqlite`, terdapat **15 tabel pengguna**:

| Tabel | Kolom Utama | Fungsi |
| :--- | :--- | :--- |
| `users` | `id`, `username` (UNIQUE), `password` (bcrypt), `full_name`, `role`, `created_at` | Akun pengguna aplikasi (`admin`, `demo`) |
| `activity_logs` | `id`, `user_id`, `username`, `method`, `url`, `ip`, `user_agent`, `created_at` | Jejak audit seluruh request terautentikasi |
| `config` | `key` (PK), `value` | Pengaturan sistem (`sql_conn` terenkripsi AES, `bot_token`, `chat_id`, `notif_delay_minutes`, `notif_repeat_seconds`, `block_threshold`, `autoblock_enabled`, dll.) |
| `notif_log` | `id`, `kode`, `tujuan`, `status`, `message`, `waktu` | Log pengiriman alert transaksi pending |
| `blocked_reseller_log` | `id`, `kode_reseller`, `tujuan`, `total`, `waktu`, `unblocked_at` | Riwayat pemblokiran otomatis reseller & timestamp unblock |
| `autoblock_whitelist` | `kode_reseller` (PK) | Daftar kode reseller yang dikecualikan dari auto-block |
| `modul_telegram` | `kode` (PK), `telegram_chat_id` | Pemetaan kode modul OtomaX ke Chat ID Telegram tujuan |
| `telegram_log` | `id`, `message`, `response`, `created_at` | Riwayat pesan keluar Telegram dan respons API |
| `complain_log` | `trxid` (PK), `sent_at` | Log ID transaksi yang sudah dikomplain |
| `daily_stock_snapshot` | `date`, `kode_produk` (PK komposit), `real_stock` | Snapshot harian jumlah stok fisik aktif (`status = 1`) |
| `suppliers` | `id`, `name` | Master nama supplier untuk laporan modul & rekonsiliasi |
| `supplier_modules` | `id`, `supplier_id` (FK), `module_code` | Relasi many-to-one kode modul ke supplier |
| `supplier_deposits` | `id`, `supplier_id`, `date`, `amount`, `description` (UNIQUE `supplier_id, date`) | Pencatatan nominal deposit harian per supplier |
| `product_groups` | `id`, `name` | Master kelompok produk untuk laporan produk |
| `product_group_items` | `id`, `group_id` (FK), `product_code` | Anggota kode produk pada tiap grup produk |

### B. Database Remote MSSQL (OtomaX) & Simulasi Mock

Query aplikasi berinteraksi dengan tabel-tabel OtomaX berikut (dilayani langsung oleh `services/mock_executor.js` ketika `DEMO_MODE=true`):
- `transaksi`: `kode`, `tgl_entri`, `tgl_data`, `tgl_status`, `kode_produk`, `tujuan`, `kode_reseller`, `kode_modul`/`ket_modul`, `harga_beli`, `harga`, `laba`, `status` (`0`/`2` Pending/Proses, `20` Sukses, `40`/`47`/`50`/`52` Gagal), `sn`.
- `mutasi`: `kode`, `kode_reseller`, `tanggal`, `jumlah`, `keterangan`, `jenis`, `saldo_akhir`, `kode_pemakai`, `kode_dompet`.
- `reseller`: `kode`, `nama`, `saldo`, `pengingat_saldo`, `aktif` (`1` aktif, `0` terblokir).
- `modul`: `kode`, `nama`, `saldo`, `aktif`.
- `produk`: `kode`, `nama`.
- `fisik`: `kode_produk`, `vn`, `status`.

---

## 5. Daftar Endpoint & Routing Utama

Seluruh route selain `/auth/*` dilindungi oleh `ensureAuthenticated`. Route tertentu ditambah guard `ensureAdmin` dan `csrfProtection`.

| Prefix Route | Endpoint | Method | Proteksi Tambahan | Fungsi |
| :--- | :--- | :--- | :--- | :--- |
| `/auth` | `/login`, `/logout` | `GET`, `POST` | CSRF | Autentikasi session & logout |
| `/` | `/` | `GET` | - | Dashboard ringkasan status, pending, notif log, dan blocked reseller |
| `/` | `/reseller/unblock/:kode` | `POST` | - | Mengaktifkan kembali reseller (`aktif = 1`) & hapus log blokir hari ini |
| `/monitor` | `/`, `/compare`, `/compare/export` | `GET` | - | Daftar transaksi filter/paginasi, grafik per jam, & ekspor perbandingan |
| `/reconcile` | `/`, `/download-sample`, `/compare` | `GET`, `POST` | CSRF, Multer | Halaman rekonsiliasi, unduh sample CSV, & proses upload `.csv`/`.xlsx` |
| `/mutasi` | `/`, `/deposit`, `/cocokkan`, `/debug` | `GET`, `POST` | CSRF, Multer | Monitoring mutasi deposit & pencocokan mutasi bank multi-file |
| `/autoblock` | `/`, `/toggle`, `/whitelist/add`, `/whitelist/delete`, `/unblock` | `GET`, `POST` | CSRF | Pengaturan auto-block, whitelist reseller, & unblock |
| `/modul` | `/`, `/edit/:kode`, `/save` | `GET`, `POST` | CSRF | Daftar modul & mapping `telegram_chat_id` |
| `/laporan-modul` | `/`, `/export`, `/supplier*`, `/deposit` | `GET`, `POST` | CSRF | Laporan margin supplier, mapping modul, & input deposit |
| `/laporan-produk` | `/`, `/export`, `/group*` | `GET`, `POST` | CSRF | Laporan performa produk, CRUD grup produk, & ekspor |
| `/fisik` | `/`, `/search`, `/export` | `GET`, `POST` | CSRF | Cek & ekspor stok fisik voucher |
| `/fisik-harian` | `/`, `/detail/:kode_produk`, `/detail-penambahan/:kode_produk`, `/save-snapshot` | `GET`, `POST` | CSRF | Laporan stok fisik harian & simpan snapshot |
| `/reseller` | `/` | `GET` | - | Daftar reseller & status saldo |
| `/telegram-log` | `/` | `GET` | - | Riwayat pengiriman notifikasi Telegram |
| `/config` | `/`, `/save` | `GET`, `POST` | `ensureAdmin`, CSRF | Pengaturan koneksi SQL Server terenkripsi, Telegram, & threshold |
| `/users` | `/`, `/form`, `/save`, `/delete`, `/change-password` | `GET`, `POST` | `ensureAdmin` (kecuali ganti password), CSRF | Manajemen akun pengguna |
| `/activity-logs` | `/` | `GET` | `ensureAdmin`, CSRF | Audit trail aktivitas user |

---

## 6. Mekanisme Background Scheduler & Demo Mode

### A. Background Schedulers (`app.js`)
1. **Monitor Scheduler (`services/monitor.js`)**:
   - Berjalan setiap **30.000 ms (30 detik)** via `setInterval`.
   - Mengecek koneksi via `sqlsvc.testConnection()`, lalu menjalankan:
     - `pendingService.checkPendingAndNotify()`: mencari transaksi `status IN (0, 2)` yang melebihi batas menit dan mengirim alert Telegram.
     - `autoblockService.checkAndAutoBlockReseller()`: jika `autoblock_enabled = 1`, menghitung pengulangan transaksi ke `tujuan` yang sama oleh satu `kode_reseller` pada hari yang sama; jika `>= block_threshold` (default `3`) dan tidak masuk `autoblock_whitelist` / akun sistem (`000`, `ADM`, `SYSTEM`), sistem mengeset `reseller.aktif = 0` dan mencatat ke `blocked_reseller_log`.
     - `clearBlockLogIfUnblocked()`: memeriksa apakah reseller yang tercatat terblokir hari ini sudah diaktifkan kembali (`aktif = 1`) dan memperbarui `unblocked_at`.
2. **Daily Stock Snapshot Scheduler (`services/snapshot_scheduler.js`)**:
   - Menggunakan `node-cron` dengan ekspresi `'59 23 * * *'` (pukul **23:59 WIB** / `Asia/Jakarta`).
   - Memanggil `saveStockSnapshot(today)` di `services/stock_service.js` untuk merekap jumlah stok aktif (`fisik.status = 1`) ke tabel `daily_stock_snapshot`.

### B. Mekanisme Demo Mode (`services/sqlserver.js`)
- Aktif jika `process.env.DEMO_MODE === 'true'` atau `process.env.NODE_ENV === 'demo'`, atau otomatis sebagai *offline fallback* ketika koneksi MSSQL gagal.
- Seluruh pemanggilan `sqlsvc.query(sql, params)` dialihkan ke `executeMockQuery(sql, params)` di `services/mock_executor.js` yang mencocokkan pola SQL dan mengembalikan dataset realistis dari `services/mock_data.js` (`450` transaksi, `120` mutasi, `16` produk, `8` reseller, `7` modul).

---

## 7. Keamanan Sistem

- **Proteksi Transport & Header**: `helmet()`, penghapusan `X-Powered-By`, dan `Content-Security-Policy` berbasis *random cryptographic nonce* per request.
- **Proteksi CSRF & Rate Limiting**: `csurf` berbasis cookie pada endpoint mutasi dan pembatasan 200 request/menit per IP.
- **Autentikasi & Otorisasi**: Password di-hash menggunakan `bcryptjs` (cost factor `10`), cookie session `httpOnly` + `sameSite: 'lax'`, serta pemisahan hak akses admin melalui `ensureAdmin`.
- **Enkripsi Kredensial**: Konfigurasi koneksi MSSQL (`sql_conn`) dienkripsi dengan AES (`CryptoJS`) menggunakan `ENCRYPTION_KEY` sebelum disimpan ke tabel `config` SQLite.
- **Sanitasi Upload**: File `.csv`/`.xlsx` yang diunggah ke folder sementara `uploads/` langsung dihapus (`fs.unlink`) setelah proses parsing rekonsiliasi selesai.

---

## 8. Panduan Instalasi & Menjalankan Aplikasi

1. **Prasyarat**: Node.js v18/v20 LTS (teruji berjalan pada lingkungan Windows).
2. **Instalasi Dependensi**:
   ```cmd
   cd trx-monitor
   npm install
   ```
3. **Konfigurasi Environment (`.env`)**:
   Konfigurasi saat ini pada [.env](./.env):
   ```env
   PORT=4010
   ENCRYPTION_KEY=cec06008202636a6d855dec2359f6fe36f2aa57e1050469781ffff92675b4d5f
   SESSION_SECRET=trx_monitor_secret_key_demo_mode_2026
   DEMO_MODE=true
   ```
   *(Untuk produksi, jalankan `npm run generate-key` untuk membuat kunci baru, ubah `SESSION_SECRET`, dan set `DEMO_MODE=false`.)*
4. **Generate File Sample Demo (Opsional)**:
   ```cmd
   node scripts/generate-demo-files.js
   ```
5. **Menjalankan Aplikasi**:
   ```cmd
   npm start
   ```
   Akses di browser melalui `http://localhost:4010`. Kredensial default: `admin` / `admin123` (atau `demo` / `demo123`).

---

## 9. Analisis Kesiapan Terhadap Ketentuan UAS Kecerdasan Buatan

Berdasarkan **Dokumen Penugasan UAS Kecerdasan Buatan (Universitas Pamulang — Fakultas Ilmu Komputer)**, berikut pemetaan kondisi *baseline* source code **saat ini (sebelum diubah)**:

### A. Pemetaan Fitur Minimum Aplikasi (Bagian 6 Dokumen Penugasan)

| Kriteria Penugasan | Status Saat Ini | Kondisi di Source Code Eksisting |
| :--- | :--- | :--- |
| 1. Beranda atau petunjuk singkat fungsi aplikasi dan cara penggunaan | **Terpenuhi Sebagian** | Terdapat dashboard (`/`) dan panduan di halaman `/reconcile`, namun belum ada ringkasan/panduan khusus fitur AI. |
| 2. Form masukan, konsultasi, atau pengaturan skenario; disertai validasi kesalahan input | **Terpenuhi untuk Operasional** | Ada form di `/reconcile`, `/config`, `/monitor`, `/mutasi/cocokkan` dengan validasi dasar, namun belum ada form skenario/parameter AI. |
| 3. **Modul inti AI yang dapat ditunjukkan dalam kode dan dijelaskan pada laporan** | **Belum Tersedia** | Saat ini seluruh logika di `services/` bersifat **deterministik / berbasis ambang batas statis** (`autoblock.js` menghitung `txCount >= threshold`, `pending.js` mengecek `elapsed_minutes >= threshold`, `reconcile_service.js` melakukan *string/header matching*). Belum ada algoritma AI (seperti *Rule-Based Expert System* dengan inferensi/CF, *Fuzzy Logic*, *Anomaly Detection*, *Scoring/Classification*, atau *Smart Routing*). |
| 4. Tampilan hasil akhir dan penjelasan pendukung (aturan, perhitungan, skor, rute, alasan, atau keterbatasan hasil) | **Belum Tersedia (Untuk AI)** | Output saat ini menampilkan status Match/Mismatch rekonsiliasi dan statistik transaksi, belum menampilkan skor keyakinan, bobot aturan, atau alasan inferensi AI. |
| 5. Fasilitas menjalankan ulang proses agar beberapa skenario bisa diuji secara mandiri | **Terpenuhi di Rekonsiliasi** | Pengguna dapat mengunggah ulang file CSV/XLSX berbeda di `/reconcile` atau mengganti filter di `/monitor`, dan akan lebih kuat jika ditambah tombol *reset/re-run scenario* pada modul AI. |

### B. Catatan Teknis Kode Eksisting (Observasi Read-Only)
Selama peninjauan kode tanpa mengubah file sumber, ditemukan dua hal kecil pada kode eksisting yang perlu diperhatikan ketika nanti mulai menyunting kode:
1. Pada [routes/reconcile.js](./routes/reconcile.js) baris 34, endpoint `GET /reconcile/download-sample` memanggil `path.join(...)`, namun modul `path` belum di-`require` di bagian atas file tersebut.
2. Pada [services/monitor.js](./services/monitor.js) baris 43, fungsi `clearBlockLogIfUnblocked()` memanggil `telegram.sendMessage(...)`, namun modul `telegram` belum di-`require` di bagian atas file tersebut.
