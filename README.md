# TRX Monitor CMP - Dokumentasi Lengkap

Dokumentasi ini mencakup Spesifikasi Teknis, Laporan Keamanan, Panduan Instalasi, dan Panduan Penggunaan untuk aplikasi TRX Monitor CMP.

---

## BAGIAN I: SPESIFIKASI TEKNIS

### 1. Ringkasan Arsitektur
Aplikasi ini adalah dashboard monitoring dan pelaporan untuk server pulsa Otomax, dibangun menggunakan **Node.js** sebagai backend dan antarmuka web responsif. Aplikasi menghubungkan dua sumber data utama: database lokal (SQLite) untuk konfigurasi/session, dan database remote (MSSQL) untuk data transaksi Otomax.

- **Backend**: Node.js (Runtime), Express (Framework).
- **Database 1 (Lokal)**: SQLite (`config.sqlite`) - Menyimpan data user, session, log aktivitas, dan konfigurasi monitoring.
- **Database 2 (Remote)**: Microsoft SQL Server - Sumber data transaksi, stok, dan mutasi dari software Otomax.
- **Frontend**: EJS (Templating Engine), Bootstrap 5 (CSS Framework), DataTables.
- **Environment**: Windows Server / Desktop (Target Deployment).

### 2. Peta Teknologi (Tech Stack)

#### Core
- **Bahasa Pemrograman**: JavaScript (Node.js).
- **Framework Web**: Express.js v4.18+.
- **Engine View**: EJS dengan `ejs-mate` untuk layout.

#### Keamanan (Security)
- **Helmet**: `helmet` (HTTP Headers Security, XSS Filter, X-Frame-Options).
- **CSRF Protection**: `csurf` (Cookie-based tokens) untuk mencegah Cross-Site Request Forgery pada form input.
- **Rate Limiting**: `express-rate-limit` untuk mencegah Brute Force dan DoS (Limit: 200 request/menit).
- **Session Management**: `express-session` dengan keamanan cookie (`httpOnly`, `secure` di production).
- **CSP**: Content Security Policy dikonfigurasi manual untuk mengizinkan resource aman (nonce-based).
- **Enkripsi**: `bcryptjs` untuk hashing password user.

#### Integrasi Database
- **SQLite**: Menggunakan driver `sqlite3` atau `better-sqlite3` (via wrapper).
- **MSSQL**: Menggunakan driver `mssql` untuk koneksi ke database Otomax.

### 3. Fitur Utama
1.  **Dashboard Monitoring**: Visualisasi real-time status transaksi dan stok.
2.  **Rekonsiliasi Transaksi**: Membandingkan data transaksi internal Otomax dengan laporan Excel/CSV dari supplier.
3.  **Manajemen User**: Sistem login multi-user dengan role (admin).
4.  **Auto Block Reseller**: Fitur otomatis memblokir reseller berdasarkan kriteria tertentu (saldo minus, dll).
5.  **Laporan Supplier & Produk**: Analisis margin dan performa produk.

### 4. Keamanan Data
- **Sanitasi Input**: Parameter query ke MSSQL di-escape menggunakan fungsi khusus untuk mencegah SQL Injection.
- **Upload File**: File upload (Excel/CSV) diproses di folder sementara (`uploads/`) dan langsung dihapus setelah parsing selesai. Validasi tipe file dilakukan saat parsing.
- **Log Aktivitas**: Setiap tindakan sensitif (login, ubah config, delete user) dicatat dalam tabel `activity_logs`.

---

## BAGIAN II: LAPORAN AUDIT KEAMANAN

**Status**: AMAN (Siap Produksi) - Tanggal Audit: 31 Januari 2026

### 1. Ringkasan Eksekutif
Berdasarkan audit menyeluruh terhadap kode sumber (backend dan frontend), aplikasi TRX Monitor CMP dinilai **AMAN** untuk digunakan di lingkungan produksi standar. Aplikasi telah menerapkan standar keamanan industri untuk mencegah serangan umum.

### 2. Detail Evaluasi

#### A. Backend & Database (Sangat Aman)
1.  **SQL Injection (Prioritas Utama)**:
    -   Aplikasi menggunakan *Parameterized Queries* (?) untuk semua operasi database SQLite dan MSSQL.
    -   Fungsi `escapeSql` tersedia sebagai lapisan pertahanan tambahan.
    -   **Hasil**: Kebal terhadap serangan injeksi SQL standar.
2.  **Autentikasi & Sesi**:
    -   Password pengguna di-hash menggunakan `bcryptjs`.
    -   Sesi dilindungi dengan `httpOnly` cookie dan regenerasi ID saat login.
3.  **Proteksi CSRF**:
    -   Setiap formulir wajib menyertakan token CSRF unik (via `csurf`).

#### B. Frontend (Aman)
1.  **Cross-Site Scripting (XSS)**:
    -   Template EJS melakukan escaping output (`<%= %>`) secara default.
    -   Penggunaan raw output (`<%-`) sangat minimal dan aman.
2.  **Content Security Policy (CSP)**:
    -   Diimplementasikan menggunakan `helmet`.

#### C. Upload File (Aman)
1.  **Validasi**:
    -   File sementara di folder `uploads/` langsung dihapus setelah diproses, mencegah eksekusi file berbahaya.

#### D. Kontrol Akses
1.  **Role-Based Access**:
    -   Menu Manajemen User dilindungi middleware `ensureAdmin`.

### 3. Rekomendasi Deployment
-   **HTTPS Wajib**: Gunakan SSL di production.
-   **Firewall**: Batasi akses port 1433 (SQL Server) hanya untuk localhost/server aplikasi.

---

## BAGIAN III: PANDUAN INSTALASI

### 1. Prasyarat Sistem
-   **Node.js**: Versi 16+ (Disarankan v18/v20 LTS).
-   **SQL Server**: Akses ke database Otomax.

### 2. Langkah Instalasi

#### Langkah 1: Siapkan Aplikasi
Ekstrak file aplikasi dan buka Command Prompt di foldernya:
```cmd
cd C:\Addon\trx-monitor
```

#### Langkah 2: Instal Dependensi
```cmd
npm install
```

#### Langkah 3: Generate Kunci Keamanan
```cmd
npm run generate-key
```

#### Langkah 4: Konfigurasi Database
Pastikan file `config.sqlite` tersedia. Koneksi SQL Server dapat dikonfigurasi nanti via Admin Panel atau langsung di file konfigurasi jika paham.

### 3. Menjalankan Aplikasi
-   Mode Dev: `npm run dev`
-   Mode Production: `npm start`
-   Service (Auto-start): Gunakan `pm2` atau `NSSM`.

---

## BAGIAN IV: PANDUAN PENGGUNAAN

### 1. Login
-   Akses URL (misal `http://localhost:3000`).
-   Default Login: `admin` / `admin123`.

### 2. Dashboard
Menampilkan grafik transaksi 24 jam, status stok, dan top produk.

### 3. Rekonsiliasi (Cek Laporan Supplier)
Fitur untuk mencocokkan data Otomax vs Supplier.
1.  Menu **Laporan Modul** > **Rekonsiliasi**.
2.  Pilih Supplier dan Upload File Excel/CSV.
3.  Mapping kolom (Tujuan, Status, SN) akan dideteksi otomatis.
4.  Klik **Proses**. Hasil akan menampilkan selisih (Match/Mismatch).

### 4. Manajemen User (Admin)
1.  Menu **Users**.
2.  Bisa Tambah, Edit, atau Hapus user.
3.  Hanya user rol 'admin' yang bisa mengakses menu ini.

### 5. Keamanan
-   Selalu Logout setelah selesai.
-   Ganti password default segera setelah instalasi di menu Profil.