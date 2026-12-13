// routes/reseller.js
const express = require("express");
const router = express.Router();
const sql = require("../services/sqlserver");
const mssql = require("mssql");

// Helper untuk membangun parameter query dengan aman
function buildParams(paramsObj) {
  const params = [];
  for (const key in paramsObj) {
    let type = mssql.NVarChar; // Default type
    if (typeof paramsObj[key] === 'number' && Number.isInteger(paramsObj[key])) type = mssql.Int;
    params.push({ name: key, type: type, value: paramsObj[key] });
  }
  return params;
}

/**
 * GET: Menampilkan daftar reseller dari database
 */
router.get("/", async (req, res) => {
  try {
    // Filter dari query string (disiapkan untuk masa depan)
    const { kode, nama, pemilik, status, level } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 100;
    const offset = (page - 1) * limit;

    const whereClauses = ["ISNULL(deleted, 0) = 0"];
    const params = {};

    if (kode) { whereClauses.push(`kode LIKE @kode`); params.kode = `%${kode}%`; }
    if (nama) { whereClauses.push(`nama LIKE @nama`); params.nama = `%${nama}%`; }
    if (pemilik) { whereClauses.push(`nama_pemilik LIKE @pemilik`); params.pemilik = `%${pemilik}%`; }
    if (level) { whereClauses.push(`kode_level = @level`); params.level = level; }
    if (status) { whereClauses.push(`aktif = @status`); params.status = status === 'aktif' ? 1 : 0; }

    const whereSQL = `WHERE ${whereClauses.join(" AND ")}`;

    // 1. Hitung Total Data & Level Unik
    const countQuery = `SELECT COUNT(*) AS total FROM reseller ${whereSQL}`;
    const countRes = await sql.query(countQuery, buildParams(params));
    const totalRows = countRes[0]?.total || 0;
    const totalPages = Math.ceil(totalRows / limit);

    const levelsQuery = "SELECT DISTINCT kode_level FROM reseller WHERE kode_level IS NOT NULL AND kode_level <> '' ORDER BY kode_level";
    const levelsRes = await sql.query(levelsQuery);
    const uniqueLevels = levelsRes.map(r => r.kode_level);

    // 2. Ambil Data Paginasi
    const queryText = `
      SELECT 
        kode, 
        nama, 
        saldo, 
        alamat, 
        kode_level, 
        nama_pemilik,
        aktif
      FROM reseller 
      ${whereSQL}
      ORDER BY nama ASC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `;

    params.offset = offset;
    params.limit = limit;

    const resellers = await sql.query(queryText, buildParams(params));

    res.render("reseller_list", { 
        resellers, 
        uniqueLevels,
        error: null, 
        csrfToken: req.csrfToken(),
        page,
        totalPages,
        filters: req.query
    });
  } catch (err) {
    console.error("Error saat mengambil data reseller:", err);
    // Memberikan pesan error yang lebih aman ke view
    res.render("reseller_list", { resellers: [], uniqueLevels: [], error: "Gagal mengambil data dari database. Silakan coba lagi.", csrfToken: req.csrfToken(), page: 1, totalPages: 0, filters: {} });
  }
});

module.exports = router;