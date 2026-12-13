const express = require("express");
const router = express.Router();
const sql = require("../services/sqlserver");
const mssql = require("mssql");
const db = require("../config/db"); // Koneksi SQLite
const { saveStockSnapshot } = require("../services/stock_service");

// Inisialisasi tabel snapshot di SQLite
db.run(`
  CREATE TABLE IF NOT EXISTS daily_stock_snapshot (
    date TEXT,
    kode_produk TEXT,
    real_stock INTEGER,
    PRIMARY KEY (date, kode_produk)
  )
`);

// Helper: Format date YYYY-MM-DD
function formatDate(date) {
  const d = new Date(date);
  let month = '' + (d.getMonth() + 1);
  let day = '' + d.getDate();
  const year = d.getFullYear();

  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;

  return [year, month, day].join('-');
}

// Helper: Ambil Summary Harian (Gabungan SQL Server & SQLite Snapshot)
async function getDailySummary(selectedDate) {
  // Hitung tanggal kemarin untuk Stok Awal
  const d = new Date(selectedDate);
  d.setDate(d.getDate() - 1);
  const prevDate = formatDate(d);

  // 1. Query SQL Server (Data Transaksi & Stok Realtime)
  const queryText = `
    DECLARE @date DATE = @selectedDate;
    SELECT 
        f.kode_produk,
        COUNT(DISTINCT CASE WHEN CAST(f.tgl_entri AS DATE) = @date THEN f.vn END) as penambahan,
        COUNT(DISTINCT CASE WHEN t.sn IS NOT NULL AND CAST(t.tgl_entri AS DATE) = @date THEN f.vn END) as terpakai,
        COUNT(DISTINCT CASE WHEN f.status = 1 THEN f.vn END) as real_stock,
        SUM(CASE WHEN t.sn IS NOT NULL AND CAST(t.tgl_entri AS DATE) = @date THEN t.harga_beli ELSE 0 END) as total_harga_beli
    FROM fisik f
    LEFT JOIN transaksi t ON f.vn = t.sn
    WHERE f.status <> 0
    GROUP BY f.kode_produk
    HAVING 
       COUNT(DISTINCT CASE WHEN CAST(f.tgl_entri AS DATE) = @date THEN f.vn END) > 0
       OR COUNT(DISTINCT CASE WHEN t.sn IS NOT NULL AND CAST(t.tgl_entri AS DATE) = @date THEN f.vn END) > 0
       OR COUNT(DISTINCT CASE WHEN f.status = 1 THEN f.vn END) > 0
    ORDER BY f.kode_produk ASC;
  `;
  
  const result = await sql.query(queryText, [{ name: 'selectedDate', type: mssql.Date, value: selectedDate }]);
  const rawSummary = Array.isArray(result) ? result : (result.recordset || []);

  // 2. Ambil Snapshot dari SQLite
  // Kita ambil snapshot untuk tanggal yang dipilih (untuk real_stock) 
  // DAN tanggal kemarin (untuk stok_awal)
  const snapshotRows = await new Promise((resolve) => {
      db.all("SELECT date, kode_produk, real_stock FROM daily_stock_snapshot WHERE date IN (?, ?)", [selectedDate, prevDate], (err, rows) => resolve(rows || []));
  });
  
  const snapshotMap = {}; // Key: "YYYY-MM-DD_KodeProduk" -> real_stock
  snapshotRows.forEach(r => {
      snapshotMap[`${r.date}_${r.kode_produk}`] = r.real_stock;
  });

  // 3. Hitung Field Turunan (Stok Awal, Akhir, Selisih)
  return rawSummary.map(item => {
      const keyToday = `${selectedDate}_${item.kode_produk}`;
      const keyPrev = `${prevDate}_${item.kode_produk}`;

      // Real Stock: Gunakan snapshot jika ada (data final hari itu), jika tidak gunakan data realtime (status=1).
      const real_stock = snapshotMap.hasOwnProperty(keyToday) ? snapshotMap[keyToday] : item.real_stock;
      
      // LOGIKA STOK AWAL:
      // Stok Awal hari ini = Real Stock (Snapshot) hari kemarin (jam 23:59).
      // Jika snapshot kemarin belum ada, gunakan rumus hitung mundur (fallback): Real Stock + Terpakai - Penambahan.
      const stok_awal = snapshotMap.hasOwnProperty(keyPrev) ? snapshotMap[keyPrev] : (real_stock + item.terpakai - item.penambahan);
      
      const total_stok = stok_awal + item.penambahan;
      const stok_akhir = total_stok - item.terpakai;
      const selisih = stok_akhir - real_stock;
      return { ...item, real_stock, stok_awal, total_stok, stok_akhir, selisih };
  });
}

// GET: Dashboard Harian
router.get("/", async (req, res) => {
  try {
    const selectedDate = req.query.date || formatDate(new Date());
    const summary = await getDailySummary(selectedDate);

    res.render("fisik_harian", { 
      summary, 
      selectedDate, 
      detail: null, 
      detailPenambahan: null,
      error: null, 
      csrfToken: req.csrfToken() 
    });
  } catch (err) {
    console.error("Error loading daily summary:", err);
    res.render("fisik_harian", { summary: [], selectedDate: formatDate(new Date()), detail: null, error: "Gagal memuat data: " + err.message, csrfToken: req.csrfToken() });
  }
});

// GET: Detail Transaksi per Produk per Tanggal
router.get("/detail/:kode_produk", async (req, res) => {
  const { kode_produk } = req.params;
  const selectedDate = req.query.date || formatDate(new Date());

  try {
    const detailQuery = `
      SELECT TOP 10000 t.kode, FORMAT(t.tgl_entri, 'yyyy-MM-dd HH:mm:ss') as tgl_entri, t.tujuan, t.sn, t.harga, f.vn, t.harga_beli
      FROM transaksi t
      JOIN fisik f ON t.sn = f.vn
      WHERE f.kode_produk = @kode_produk 
        AND CAST(t.tgl_entri AS DATE) = @selectedDate
        AND f.status <> 0
      ORDER BY t.tgl_entri DESC
    `;
    
    const detailResult = await sql.query(detailQuery, [
      { name: 'kode_produk', type: mssql.NVarChar, value: kode_produk },
      { name: 'selectedDate', type: mssql.Date, value: selectedDate }
    ]);

    const detailData = Array.isArray(detailResult) ? detailResult : (detailResult.recordset || []);

    // Ambil summary menggunakan helper yang sama
    const summary = await getDailySummary(selectedDate);

    res.render("fisik_harian", { 
      summary, 
      selectedDate, 
      detail: { kode_produk, data: detailData }, 
      detailPenambahan: null,
      error: null, 
      csrfToken: req.csrfToken() 
    });

  } catch (err) {
    console.error("Error loading detail:", err);
    res.redirect("/fisik-harian?date=" + selectedDate);
  }
});

// GET: Detail Penambahan Stok per Produk per Tanggal
router.get("/detail-penambahan/:kode_produk", async (req, res) => {
  const { kode_produk } = req.params;
  const selectedDate = req.query.date || formatDate(new Date());

  try {
    // Ambil seluruh field dari tabel fisik untuk penambahan hari ini
    const detailQuery = `
      SELECT TOP 10000
        kode_produk, 
        vn, 
        sn, 
        status, 
        kode_transaksi, 
        FORMAT(tgl_entri, 'yyyy-MM-dd HH:mm:ss') as tgl_entri, 
        FORMAT(tgl_kadaluarsa, 'yyyy-MM-dd HH:mm:ss') as tgl_kadaluarsa, 
        harga_beli, 
        keterangan
      FROM fisik
      WHERE kode_produk = @kode_produk 
        AND CAST(tgl_entri AS DATE) = @selectedDate
        AND status <> 0
      ORDER BY tgl_entri DESC
    `;
    
    const detailResult = await sql.query(detailQuery, [
      { name: 'kode_produk', type: mssql.NVarChar, value: kode_produk },
      { name: 'selectedDate', type: mssql.Date, value: selectedDate }
    ]);

    const detailData = Array.isArray(detailResult) ? detailResult : (detailResult.recordset || []);

    // Ambil summary menggunakan helper yang sama
    const summary = await getDailySummary(selectedDate);

    res.render("fisik_harian", { 
      summary, 
      selectedDate, 
      detail: null, 
      detailPenambahan: { kode_produk, data: detailData }, // Kirim data detail penambahan
      error: null, 
      csrfToken: req.csrfToken() 
    });

  } catch (err) {
    console.error("Error loading detail penambahan:", err);
    res.redirect("/fisik-harian?date=" + selectedDate);
  }
});

// POST: Simpan Snapshot Real Stock (Trigger Manual/Cron)
router.post("/save-snapshot", async (req, res) => {
  const date = req.body.date || formatDate(new Date());
  const result = await saveStockSnapshot(date);
  if (result.ok) {
    res.json(result);
  } else {
    res.status(500).json(result);
  }
});

module.exports = router;