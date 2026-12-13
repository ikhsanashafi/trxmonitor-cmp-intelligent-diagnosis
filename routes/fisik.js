// routes/fisik.js
const express = require("express");
const router = express.Router();
const sql = require("../services/sqlserver");
const mssql = require("mssql");
const ExcelJS = require('exceljs');

/**
 * Membersihkan dan memvalidasi daftar Serial Number dari input pengguna.
 * @param {string} snInput - String dari textarea, dipisahkan oleh baris baru atau koma.
 * @returns {string[]} Array dari SN yang sudah dibersihkan dan unik.
 */
function parseSnInput(snInput) {
  if (!snInput) return [];
  // Ganti koma dengan baris baru, lalu pisahkan berdasarkan baris baru
  const sns = snInput
    .replace(/,/g, "\n")
    .split(/\r?\n/)
    .map(sn => sn.trim()) // Hapus spasi di awal/akhir
    .filter(sn => sn.length > 0); // Hapus baris kosong
  return [...new Set(sns)]; // Kembalikan nilai unik
}

// GET: Menampilkan halaman pencarian awal
router.get("/", async (req, res) => {
  res.render("fisik", { sns: "", results: [], error: null, csrfToken: req.csrfToken() });
});

// POST: Menangani pencarian SN
router.post("/search", async (req, res) => {
  const { sn_list } = req.body;
  const sns = parseSnInput(sn_list);

  if (sns.length === 0) {
    return res.render("fisik", { sns: sn_list, results: [], error: "Mohon masukkan setidaknya satu Serial Number.", csrfToken: req.csrfToken() });
  }

  try {
    // Membuat parameter untuk keamanan dari SQL Injection
    const params = sns.map((sn, i) => ({ name: `sn${i}`, type: mssql.NVarChar, value: sn }));
    const inClause = params.map(p => `@${p.name}`).join(",");

    const queryText = `
      SELECT 
        kode_produk, vn, sn, 
        CASE status
          WHEN 1 THEN 'Active'
          WHEN 2 THEN 'Used'
          ELSE CAST(status AS VARCHAR(20))
        END AS status,
        kode_transaksi, 
        FORMAT(tgl_entri, 'yyyy-MM-dd HH:mm:ss') as tgl_entri, 
        FORMAT(tgl_kadaluarsa, 'yyyy-MM-dd HH:mm:ss') as tgl_kadaluarsa, 
        keterangan 
      FROM [fisik] 
      WHERE sn IN (${inClause}) OR vn IN (${inClause})
    `;
    const results = await sql.query(queryText, params);

    res.render("fisik", { sns: sn_list, results: results, error: null, csrfToken: req.csrfToken() });
  } catch (err) {
    console.error("Error saat mencari data fisik:", err);
    res.render("fisik", { sns: sn_list, results: [], error: "Error saat mengambil data: " + err.message, csrfToken: req.csrfToken() });
  }
});

// POST: Export to Excel
router.post("/export", async (req, res) => {
  const { sn_list } = req.body;
  const sns = parseSnInput(sn_list);

  if (sns.length === 0) {
    // Sebaiknya redirect atau tampilkan error, tapi untuk sekarang kita kirim file kosong
    return res.status(400).send("Tidak ada data untuk diekspor.");
  }

  try {
    const params = sns.map((sn, i) => ({ name: `sn${i}`, type: mssql.NVarChar, value: sn }));
    const inClause = params.map(p => `@${p.name}`).join(",");

    const queryText = `
      SELECT 
        kode_produk, vn, sn, 
        CASE status
          WHEN 1 THEN 'Active'
          WHEN 2 THEN 'Used'
          ELSE CAST(status AS VARCHAR(20))
        END AS status,
        kode_transaksi, 
        FORMAT(tgl_entri, 'yyyy-MM-dd HH:mm:ss') as tgl_entri, 
        FORMAT(tgl_kadaluarsa, 'yyyy-MM-dd HH:mm:ss') as tgl_kadaluarsa, 
        keterangan 
      FROM [fisik] 
      WHERE sn IN (${inClause}) OR vn IN (${inClause})
    `;
    const results = await sql.query(queryText, params);

    // Membuat file Excel
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Data Fisik');

    worksheet.columns = [
      { header: 'Kode Produk', key: 'kode_produk', width: 15 },
      { header: 'VN', key: 'vn', width: 25 },
      { header: 'SN', key: 'sn', width: 25 },
      { header: 'Status', key: 'status', width: 10 },
      { header: 'Kode Transaksi', key: 'kode_transaksi', width: 20 },
      { header: 'Tgl Entri', key: 'tgl_entri', width: 20 },
      { header: 'Tgl Kadaluarsa', key: 'tgl_kadaluarsa', width: 20 },
      { header: 'Keterangan', key: 'keterangan', width: 30 }
    ];

    worksheet.addRows(results);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="data-fisik.xlsx"');

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error("Error saat export data fisik:", err);
    res.status(500).send("Gagal mengekspor data: " + err.message);
  }
});

module.exports = router;