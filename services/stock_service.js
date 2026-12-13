const sql = require("./sqlserver");
const db = require("../config/db");

/**
 * Mengambil data stok aktif (status=1) dari SQL Server dan menyimpannya ke SQLite.
 * @param {string} date - Tanggal snapshot dalam format YYYY-MM-DD.
 * @returns {Promise<{ok: boolean, message: string}>}
 */
async function saveStockSnapshot(date) {
  try {
    // 1. Ambil stok aktif saat ini dari SQL Server
    const query = `
      SELECT kode_produk, COUNT(vn) as cnt 
      FROM fisik 
      WHERE status = 1 
      GROUP BY kode_produk
    `;
    const result = await sql.query(query);
    const rows = Array.isArray(result) ? result : (result.recordset || []);

    if (rows.length === 0) {
      return { ok: true, message: `Tidak ada stok aktif untuk disimpan pada ${date}.` };
    }

    // 2. Simpan ke SQLite
    await new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        const stmt = db.prepare("INSERT OR REPLACE INTO daily_stock_snapshot (date, kode_produk, real_stock) VALUES (?, ?, ?)");
        rows.forEach(row => {
          stmt.run(date, row.kode_produk, row.cnt);
        });
        stmt.finalize(err => {
          if (err) return reject(err);
          db.run("COMMIT", commitErr => {
            if (commitErr) return reject(commitErr);
            resolve();
          });
        });
      });
    });

    return { ok: true, message: `Snapshot stok untuk tanggal ${date} berhasil disimpan (${rows.length} produk).` };
  } catch (err) {
    console.error("[StockService] Error saving snapshot:", err);
    return { ok: false, message: err.message };
  }
}

module.exports = { saveStockSnapshot };