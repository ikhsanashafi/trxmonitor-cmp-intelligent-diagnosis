# User Guide — TRX Monitor CMP (Otomax Monitor)

Panduan penggunaan lengkap aplikasi **TRX Monitor CMP (Otomax Monitor)** untuk operator, CS, dan administrator, disertai penjelasan fungsi masing-masing halaman.

---

## Ringkasan Fungsi Setiap Halaman

| Menu / Halaman | URL | Fungsi Utama Halaman |
| :--- | :--- | :--- |
| **Login** | `/auth/login` | Gerbang masuk aplikasi untuk memverifikasi identitas pengguna sebelum mengakses data operasional. |
| **Dashboard** | `/` | Pusat pemantauan cepat kesehatan koneksi (SQL Server & Telegram), jumlah transaksi pending, log notifikasi terbaru, dan kontrol cepat Auto Block. |
| **Monitor Transaksi** | `/monitor` | Analisa dan pemantauan transaksi secara real-time lengkap dengan ringkasan status (Sukses/Pending/Gagal), omset, HPP, laba, dan grafik per jam. |
| **Compare Transaksi** | `/monitor/compare` | Mengecek konsistensi transaksi produk/reseller (apakah produk sudah ada transaksi di rentang tanggal & hari ini atau belum) beserta total laba. |
| **Mutasi Deposit** | `/mutasi/deposit` | Melihat dan memfilter riwayat mutasi penambahan/tiket deposit saldo reseller di sistem OtomaX. |
| **Cocokkan Mutasi Bank** | `/mutasi/cocokkan` | Mencocokkan data deposit OtomaX dengan file mutasi rekening internet banking (BCA, BCA PT, BRI) untuk mendeteksi selisih atau mutasi belum masuk. |
| **Auto Block** | `/autoblock` | Mengontrol sistem pemblokiran otomatis reseller yang melakukan transaksi berulang ke nomor yang sama dalam satu hari, mengelola whitelist, dan membuka blokir. |
| **Modul** | `/modul` | Melihat daftar modul transaksi OtomaX, memantau sisa saldo & status aktif modul, serta mengatur Telegram Chat ID tujuan notifikasi per modul. |
| **Laporan Modul** | `/laporan-modul` | Memantau pemakaian saldo harian per supplier/modul (saldo awal, penambahan deposit, pemakaian sukses/pending, stok akhir hitung vs saldo real, dan selisih). |
| **Rekonsiliasi** | `/reconcile` | Membandingkan status transaksi dan Serial Number (SN) antara catatan internal OtomaX dengan file laporan Excel/CSV dari pihak supplier. |
| **Laporan Produk** | `/laporan-produk` | Menganalisa performa transaksi per kelompok (grup) produk beserta distribusi pemakaiannya di masing-masing modul dan reseller. |
| **Fisik Harian** | `/fisik-harian` | Memantau pergerakan stok voucher fisik harian (stok awal, penambahan, terpakai, stok akhir hitung vs real stock, selisih) dan menyimpan snapshot stok. |
| **Pencarian Fisik** | `/fisik` | Mencari dan memverifikasi status voucher fisik (`SN`/`VN`) secara massal sekaligus mengekspor hasilnya ke Excel. |
| **Reseller** | `/reseller` | Direktori data master reseller untuk mengecek saldo, level harga, pemilik, alamat, dan status keaktifan reseller. |
| **Telegram Logs** | `/telegram-log` | Memeriksa riwayat seluruh notifikasi Telegram yang dikirim sistem beserta waktu (WIB) dan status respons pengirimannya. |
| **Config** *(Admin)* | `/config` | Mengatur kredensial koneksi database SQL Server (terenkripsi), konfigurasi Bot Telegram, dan parameter ambang batas notifikasi/auto-block. |
| **Users** *(Admin)* | `/users` | Mengelola akun pengguna aplikasi (tambah, ubah, hapus, dan atur hak akses/role). |
| **Activity Logs** *(Admin)* | `/activity-logs` | Jejak audit keamanan untuk memantau seluruh aktivitas akses halaman dan permintaan HTTP setiap pengguna. |
| **Ganti Password** | `/users/change-password` | Mengubah password akun yang sedang login demi keamanan akses pribadi. |

---

## 1. Memulai & Login (`/auth/login`)

**Fungsi Halaman:**  
Menjadi gerbang autentikasi untuk melindungi seluruh data transaksi, saldo, dan konfigurasi server agar hanya dapat diakses oleh pengguna yang terdaftar.

**Cara Menggunakan:**
1. Pastikan aplikasi berjalan (default di port `.env`: `http://localhost:4010`, atau jalankan `npm start` / `run.bat`).
2. Buka alamat aplikasi di browser. Jika belum login, sistem otomatis mengarahkan ke `/auth/login`.
3. Masukkan **Username** dan **Password**, lalu klik **Masuk Dashboard**.
   - **Akun Default / Demo Portofolio:**
     - `admin` / `admin123` (Role: `admin`)
     - `demo` / `demo123` (Role: `admin`, *Portfolio Demo Visitor*)
   > **Tips Keamanan:** Segera ganti password default melalui menu profil di pojok kanan atas (**Ganti Password**) jika digunakan pada server produksi.
4. Jika aplikasi berjalan dengan `DEMO_MODE=true`, pada navbar atas muncul badge **`Demo Portfolio Mode`** yang menandakan data transaksi, mutasi, modul, dan reseller berasal dari simulasi tanpa membutuhkan SQL Server live.

### Navigasi Umum & Tema
- **Sidebar Kiri** terbagi menjadi 3 kelompok:
  - **Main:** `Dashboard`, `Monitor Transaksi`, `Compare Transaksi`, `Mutasi`.
  - **Features:** `Auto Block`, `Modul`, `Laporan Modul`, `Rekonsiliasi`, `Laporan Produk`, `Fisik`, `Reseller`, `Telegram Logs`.
  - **Settings** *(khusus role `admin`)*: `Config`, `Users`, `Activity Logs`.
- **Mode Gelap/Terang:** Klik ikon **🌙** di kanan atas navbar untuk mengganti tema tampilan.
- **Profil User:** Klik nama user di kanan atas atau kiri bawah sidebar untuk membuka menu **Ganti Password** atau **Logout**.

---

## 2. Menu Main

### 2.1 Dashboard (`/`)
**Fungsi Halaman:**  
Memberikan gambaran menyeluruh kondisi operasional dalam satu layar—mulai dari status koneksi database OtomaX, kesiapan bot Telegram, jumlah transaksi pending saat ini, riwayat alert pending terbaru, hingga kontrol cepat untuk mengaktifkan/mematikan Auto Block.

**Cara Menggunakan:**
- **System Overview (Kiri):**
  - **SQL Server:** Menampilkan status koneksi (`Connected` atau `Error`, serta keterangan Demo Mode jika aktif).
  - **Telegram:** Menampilkan status konfigurasi bot (`Configured` atau `Missing`).
  - **Pending:** Menampilkan jumlah transaksi berstatus `0` atau `2` saat ini.
- **Recent Notifications (Kanan Atas):**
  - Menampilkan log notifikasi transaksi pending yang dikirim sistem.
  - Isi **Kode Produk** dan/atau **Tujuan**, lalu klik **Filter** (atau **Reset** untuk menampilkan semua).
- **Manual Actions (Kanan Bawah):**
  - Klik tombol **Auto-Block: ON / OFF** untuk mengubah status fitur auto-block secara cepat.
  - Klik **Open Config** untuk langsung menuju halaman pengaturan Auto Block (`/autoblock`).

### 2.2 Monitor Transaksi (`/monitor`)
**Fungsi Halaman:**  
Digunakan untuk memantau arus transaksi secara real-time sekaligus menganalisa performa keuangan (total transaksi, jumlah Pending/Sukses/Gagal, Total Beli/HPP, Total Jual, dan Total Laba) berdasarkan filter waktu, produk, nomor tujuan, reseller, atau modul.

**Cara Menggunakan:**
1. Klik tombol **Tampilkan Filter** di kanan atas untuk membuka form filter.
2. Isi kriteria yang dibutuhkan: **Tanggal Awal**, **Tanggal Akhir**, **Kode Produk**, **Tujuan**, **Reseller**, atau **Modul**, lalu klik **Terapkan** (atau **Reset Filter**).
3. Periksa ringkasan angka di kartu metrik bagian atas, grafik breakdown per jam, serta daftar detail transaksi di tabel bawah.

### 2.3 Compare Transaksi (`/monitor/compare`)
**Fungsi Halaman:**  
Digunakan untuk memeriksa aktivitas transaksi produk reseller (**Cek Transaksi Produk Reseller**)—membantu operator mengetahui produk mana yang **Sudah** bertransaksi dan mana yang **Belum Hari Ini**, kapan transaksi terakhir terjadi, serta total harga beli, harga jual, laba, dan jumlah transaksinya.

**Cara Menggunakan:**
1. Isi filter **Tanggal Dari**, **Tanggal Sampai**, **Reseller** (Kode/Nama), **Produk**, dan **Status** (`Semua`, `Sudah`, atau `Belum Hari Ini`).
2. Klik **Filter** (atau **Reset** untuk mengosongkan filter).
3. Klik **Export Excel** di kanan atas untuk mengunduh hasil perbandingan ke file Excel.

### 2.4 Mutasi Deposit (`/mutasi/deposit`) & Cocokkan Mutasi (`/mutasi/cocokkan`)

#### A. Halaman Mutasi Deposit (`/mutasi/deposit`)
**Fungsi Halaman:**  
Menampilkan riwayat mutasi deposit, tiket deposit, dan input saldo manual dari database OtomaX agar operator dapat menelusuri penambahan saldo reseller sebelum atau sesudah dicocokkan dengan rekening bank.

**Cara Menggunakan:**
1. Filter berdasarkan **Kode Reseller**, **Tanggal Awal**, **Tanggal Akhir**, atau **Keterangan**, lalu klik **Filter**.
2. Klik **Reset** untuk mengulang filter, atau klik tombol **Cocokkan** untuk langsung berpindah ke halaman pencocokan mutasi bank dengan membawa filter yang sedang aktif.

#### B. Halaman Cocokkan Mutasi Bank (`/mutasi/cocokkan`)
**Fungsi Halaman:**  
Membandingkan mutasi kredit dari rekening koran/internet banking (file CSV/Excel) terhadap catatan deposit di OtomaX guna mendeteksi transfer masuk yang belum tercatat atau nominal yang tidak sesuai.

**Cara Menggunakan:**
1. *(Panel Kiri — 1. Filter Data Pembanding)* Tentukan **Tanggal Awal**, **Tanggal Akhir**, **Kode Reseller**, dan **Keterangan (Keyword)** data OtomaX, lalu klik **Terapkan Filter**.
2. *(Panel Kanan — 2. Upload Mutasi)* Pada **Pilih Bank**, pilih `Semua Bank`, `BCA`, `BCA PT`, atau `BRI`.
3. Unggah satu atau beberapa file mutasi (`.csv`, `.xlsx`, `.xls` — maksimal 10 file) di **File Mutasi**, lalu klik **Proses Pencocokan**.
4. Tinjau tabel hasil pencocokan di bagian bawah halaman.

---

## 3. Menu Features

### 3.1 Auto Block (`/autoblock`)
**Fungsi Halaman:**  
Melindungi server dari spam atau transaksi berulang ke nomor tujuan yang sama oleh satu reseller dalam satu hari dengan memblokir akun reseller secara otomatis (`aktif = 0`) apabila melewati batas (`block_threshold`), serta menyediakan kontrol whitelist dan pembukaan blokir manual.

**Cara Menggunakan:**
- **Status Auto Block:** Gunakan saklar **ON / OFF** di kanan atas untuk mengaktifkan atau mematikan penjadwalan auto-block.
- **Blocked Resellers Hari Ini:** Menampilkan daftar reseller yang otomatis terblokir hari ini beserta nomor tujuan dan jumlah pengulangannya. Klik **Unblock** jika reseller sudah terverifikasi aman dan ingin diaktifkan kembali.
- **Whitelist Reseller:** Masukkan **Kode Reseller** lalu klik **Tambah** untuk mengecualikan reseller prioritas/terpercaya dari aturan Auto Block. Klik **Hapus** untuk mencabut dari whitelist.

### 3.2 Modul (`/modul`)
**Fungsi Halaman:**  
Menampilkan daftar modul/jalur transaksi supplier yang terdaftar di OtomaX beserta sisa saldo dan status aktifnya, sekaligus menjadi tempat mengatur mapping **Telegram Chat ID** per modul agar keluhan/notifikasi pending terkirim ke grup supplier yang tepat.

**Cara Menggunakan:**
1. Gunakan filter **Kode**, **Nama**, dan **Status** (`Semua`, `Aktif`, `Nonaktif`), lalu klik **Cari** (atau **Reset**).
2. Lihat kolom **Saldo**, **Status**, dan **Chat ID** pada tabel.
3. Klik tombol edit (ikon pensil) pada kolom **Aksi** untuk mengatur atau mengubah Telegram Chat ID modul tersebut.

### 3.3 Laporan Modul (`/laporan-modul`)
**Fungsi Halaman:**  
Menyajikan laporan keuangan & pemakaian saldo harian per supplier/modul—membandingkan **Saldo Awal (00:00)**, **Penambahan** (deposit ke supplier), **Pemakaian (Sukses/Pending)**, **Stok Akhir (Calc)** dengan **Saldo Real** agar tim keuangan dapat langsung melihat apakah ada **Selisih** saldo supplier.

**Cara Menggunakan:**
1. Klik **Kelola Supplier** untuk menambah/mengubah master supplier, memetakan kode modul ke supplier, dan mencatat penambahan deposit harian.
2. Pilih tanggal pada kolom tanggal di kanan atas lalu klik tombol filter (ikon corong).
3. Klik **Export** untuk mengunduh laporan pemakaian modul dalam format Excel.

### 3.4 Rekonsiliasi (`/reconcile`)
**Fungsi Halaman:**  
Digunakan untuk mengaudit kesesuaian data transaksi harian antara database **OtomaX** dan **file laporan dari Supplier** (Excel/CSV)—secara otomatis mendeteksi transaksi yang cocok (**Matches**), berbeda status (**Selisih**), hanya ada di supplier (**Missing Otomax**), atau hanya ada di OtomaX (**Missing Supplier**), lengkap dengan perbandingan Serial Number (SN).

**Cara Menggunakan:**
1. *(Opsional untuk uji coba)* Klik **Download Contoh File Rekonsiliasi (Sample CSV)** pada kotak *Panduan Penggunaan*.
2. Pada panel **Upload File Supplier (Excel/CSV)**:
   - Pilih **Supplier**.
   - Pilih **Tanggal Transaksi**.
   - Pilih **File Laporan Supplier** (`.csv`, `.xlsx`, atau `.xls`). Kolom `tujuan`, `status`, dan `sn` dideteksi otomatis (*case-insensitive*).
3. Klik **Bandingkan Data**.
4. Pada panel **Hasil Perbandingan**:
   - Gunakan filter radio **Semua Data** atau **Hanya Selisih** untuk memfokuskan pengecekan kasus bermasalah.
   - Klik **Export Excel** untuk mengunduh laporan hasil rekonsiliasi.

### 3.5 Laporan Produk (`/laporan-produk`)
**Fungsi Halaman:**  
Menganalisa volume transaksi dan total pemakaian per kelompok produk (**Grup Produk**) pada rentang tanggal tertentu—berguna untuk melihat kontribusi tiap modul terhadap grup produk tertentu serta daftar reseller yang menggunakannya.

**Cara Menggunakan:**
1. Klik **Kelola Produk** untuk membuat/mengubah grup produk dan mendaftarkan kode-kode produk ke dalamnya.
2. Pilih **Tanggal Awal** dan **Tanggal Akhir**, lalu klik **Filter** (atau **Export Excel** untuk mengunduh laporan).
3. Pada kartu masing-masing grup, klik **Reseller** untuk melihat rincian per reseller atau **Detail** untuk melihat rincian produk di dalam grup tersebut.

### 3.6 Fisik (`/fisik-harian` & `/fisik`)

#### A. Dashboard Fisik Harian (`/fisik-harian`)
**Fungsi Halaman:**  
Memantau mutasi stok voucher fisik harian per kode produk (**Stok Awal**, **Penambahan**, **Total Active**, **Terpakai**, **Stok Akhir** hitung, **Real Stock** di database, **Selisih**, dan **Total Beli (Terpakai)**) untuk memastikan tidak ada voucher hilang atau selisih stok.

**Cara Menggunakan:**
1. Pilih tanggal pada filter di kanan atas lalu klik ikon filter.
2. Klik angka pada kolom **Penambahan** atau tombol pada kolom **Aksi** untuk melihat rincian transaksi/penambahan voucher fisik per kode produk.
3. Klik **Snapshot** untuk menyimpan cadangan stok aktif saat ini secara manual (di samping snapshot otomatis tiap pukul `23:59` WIB).
4. Klik **Pencarian** untuk berpindah ke halaman pencarian voucher fisik massal (`/fisik`).

#### B. Pencarian Data Fisik (`/fisik`)
**Fungsi Halaman:**  
Memudahkan operator atau CS melacak status voucher fisik (`SN`/`VN`) dalam jumlah banyak sekaligus (misalnya untuk mengecek apakah sekumpulan voucher sudah terpakai, masih aktif, atau kadaluarsa).

**Cara Menggunakan:**
1. Tempel daftar **SN / VN** ke kotak **Daftar SN / VN** (pisahkan dengan baris baru/Enter atau koma), lalu klik **Cari Data**.
2. Gunakan filter cepat (**Filter VN/SN...**, **Filter Produk...**, **Filter Status...**) di atas tabel hasil untuk menyaring tampilan.
3. Klik **Export Excel** untuk menyimpan hasil pencarian.

### 3.7 Reseller (`/reseller`)
**Fungsi Halaman:**  
Menjadi halaman direktori untuk melihat seluruh data master reseller OtomaX—memudahkan pengecekan saldo terkini, level harga, pemilik, alamat, dan status aktif/nonaktif reseller tanpa harus membuka aplikasi desktop OtomaX.

**Cara Menggunakan:**
1. Gunakan filter **Kode**, **Nama**, **Pemilik**, **Level**, dan **Status** (`Semua`, `Aktif`, `Tidak Aktif`).
2. Klik **Cari** untuk menyaring daftar reseller, atau **Reset** untuk menampilkan ulang seluruh data.

### 3.8 Telegram Logs (`/telegram-log`)
**Fungsi Halaman:**  
Berfungsi sebagai log monitoring untuk memastikan apakah notifikasi alert dari sistem (seperti transaksi pending atau status auto-block) benar-benar berhasil terkirim ke Telegram atau mengalami kegagalan API.

**Cara Menggunakan:**
- Buka menu **Telegram Logs** untuk meninjau kolom **ID**, **Waktu** (WIB), **Pesan**, dan **Response** (`OK` menandakan berhasil terkirim; pesan error menunjukkan kendala seperti token/chat ID belum diisi).

---

## 4. Menu Settings *(Khusus Admin)*

### 4.1 Config (`/config`)
**Fungsi Halaman:**  
Pusat konfigurasi teknis aplikasi untuk menghubungkan aplikasi ke database MSSQL OtomaX (tersimpan terenkripsi AES), mengatur kredensial Bot Telegram, dan menentukan parameter ambang batas alert serta auto-block.

**Cara Menggunakan:**
1. **Telegram:** Isi **Telegram Bot Token** dan **Telegram Chat ID** (kosongkan jika tidak ingin mengubah nilai yang sudah tersimpan).
2. **SQL Server Connection:** Isi **Host**, **Database**, **User**, dan **Password** server MSSQL OtomaX.
3. **Notification Settings:** Atur **Notif delay minutes** (default `5`), **Notif repeat seconds** (default `60`), dan **Block threshold** (default `3`).
4. Klik **Save** untuk menyimpan perubahan.

### 4.2 Users (`/users`)
**Fungsi Halaman:**  
Mengelola daftar akun pengguna yang memiliki akses ke dashboard web ini, termasuk pengaturan nama lengkap, role akses, dan reset password.

**Cara Menggunakan:**
- Klik tombol tambah user untuk membuat akun baru, edit untuk memperbarui profil/role/password, atau hapus untuk mencabut akses pengguna tertentu.

### 4.3 Activity Logs (`/activity-logs`)
**Fungsi Halaman:**  
Menyediakan jejak audit (*audit trail*) keamanan agar administrator dapat melacak siapa saja yang login dan halaman/aksi apa yang diakses beserta alamat IP dan waktu aksesnya.

**Cara Menggunakan:**
- Buka menu **Activity Logs** untuk meninjau riwayat aktivitas seluruh pengguna secara kronologis dari yang terbaru.

### 4.4 Ganti Password (`/users/change-password`)
**Fungsi Halaman:**  
Memungkinkan setiap pengguna yang sedang login untuk memperbarui password akunnya sendiri secara mandiri.

**Cara Menggunakan:**
- Klik nama akun di pojok kanan atas navbar (atau kiri bawah sidebar) → pilih **Ganti Password**, isi password baru, lalu simpan.

---

## 5. Penjadwalan Otomatis (Berjalan di Background)

Selama aplikasi berjalan (`node app.js`), dua tugas otomatis bekerja di latar belakang tanpa perlu dibuka di browser:
1. **Monitor Scheduler (setiap 30 detik):** Memeriksa transaksi pending melewati batas waktu untuk dikirimkan notifikasinya ke Telegram, serta mengecek transaksi berulang reseller untuk fitur Auto Block apabila statusnya **ON**.
2. **Snapshot Stok Harian (setiap hari pukul 23:59 WIB):** Mencatat jumlah stok fisik aktif (`status = 1`) ke database lokal sebagai acuan **Stok Awal** pada halaman **Fisik Harian** keesokan harinya.
