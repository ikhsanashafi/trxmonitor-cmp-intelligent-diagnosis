// routes/dashboard.js
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const sqlsvc = require("../services/sqlserver");
const telegram = require("../services/telegram");

function escapeSql(str) {
  return String(str).replace(/'/g, "''");
}

// ==========================
// GET DASHBOARD
// ==========================
router.get("/", async (req, res) => {
  const sqlStatus = await sqlsvc.testConnection();
  const tgStatus = await telegram.testTelegram();

  // --------------------------
  // Hitung pending SQL Server
  // --------------------------
  let pendingCount = 0;
  try {
    const rows = await sqlsvc.query(
      "SELECT COUNT(*) AS c FROM transaksi WHERE status IN (0,2)"
    );
    pendingCount = rows?.[0]?.c || 0;
  } catch (e) {
    pendingCount = "ERR";
  }

  // ==========================
  // FILTER
  // ==========================
  const kode_produk_filter = req.query.kode_produk || "";
  const tujuan_filter = req.query.tujuan || "";

  let where = "WHERE 1=1";
  let params = [];

  if (kode_produk_filter) {
    where += " AND kode_produk LIKE ?";
    params.push(`%${kode_produk_filter}%`);
  }

  if (tujuan_filter) {
    where += " AND tujuan LIKE ?";
    params.push(`%${tujuan_filter}%`);
  }

  // ==========================
  // PAGINATION
  // ==========================
  const page = parseInt(req.query.page) || 1;
  const perPage = 15;
  const offset = (page - 1) * perPage;

  const totalRows = await new Promise((resolve) => {
    db.get(
      `SELECT COUNT(*) AS c FROM notif_log ${where}`,
      params,
      (err, row) => resolve(row ? row.c : 0)
    );
  });

  const totalPages = Math.max(1, Math.ceil(totalRows / perPage));

  // ==========================
  // Query notif_log (SQLite)
  // ==========================
  db.all(
    `SELECT * FROM notif_log ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, perPage, offset],
    async (err, notifRows) => {
      let enriched = [];

      for (const n of notifRows) {
        let kode_produk = "-";
        let tgl_entri = "-";

        try {
          const mssql = require("mssql");
          const q = `
            SELECT 
              kode_produk,
              FORMAT(tgl_entri, 'yyyy-MM-dd HH:mm:ss') AS tgl_entri
            FROM transaksi
            WHERE kode = @kode
          `;
          const rs = await sqlsvc.query(q, [{ name: "kode", type: mssql.NVarChar, value: n.kode }]);

          if (rs?.[0]) {
            kode_produk = rs[0].kode_produk || "-";
            tgl_entri = rs[0].tgl_entri || "-";
          }
        } catch (e) {
          console.error("[dashboard] error fetch transaksi:", e.message);
        }

        enriched.push({
          id: n.id,
          kode_produk,
          tujuan: n.tujuan,
          status: n.status,
          waktu: tgl_entri,
        });
      }

      // ==========================
      // Ambil blocked reseller hari ini
      // ==========================
      const blockedResellers = await new Promise((resolve) => {
        db.all(
          `SELECT kode_reseller, tujuan, total 
           FROM blocked_reseller_log 
           WHERE DATE(waktu) = DATE('now')`,
          [],
          (err, rows) => resolve(rows || [])
        );
      });

      // ==========================
      // Ambil status AutoBlock
      // ==========================
      const autoblock_enabled = await new Promise((resolve) => {
        db.get(
          "SELECT value FROM config WHERE key = 'autoblock_enabled'",
          [],
          (err, row) => resolve(row ? parseInt(row.value) : 0)
        );
      });

      // ==========================
      // RENDER
      // ==========================
      res.render("index", {
        sqlStatus,
        tgStatus,
        pendingCount,
        notifRows: enriched,
        page,
        totalPages,
        kode_produk_filter,
        tujuan_filter,
        blockedResellers,
        autoblock_enabled,
        csrfToken: (typeof req.csrfToken === 'function') ? req.csrfToken() : ''
      });
    }
  );
});

// =====================================================
// POST: Unblock Reseller (PINDAH KE LUAR router.get())
// ======================================================
router.post("/reseller/unblock/:kode", async (req, res) => {
  let kode = req.params.kode;

  // Input validation
  if (!kode || kode.trim().length === 0 || kode.trim().length > 50) {
    return res.status(400).json({ ok: false, message: "Invalid kode" });
  }
  kode = kode.trim();

  try {
    const mssql = require("mssql");
    await sqlsvc.query(
      `UPDATE reseller SET aktif = 1 WHERE kode = @kode`,
      [{ name: "kode", type: mssql.NVarChar, value: kode }]
    );

    db.run(
      `DELETE FROM blocked_reseller_log 
       WHERE kode_reseller = ? AND DATE(waktu) = DATE('now')`,
      [kode]
    );

    await telegram.sendMessage(
      `♻️ Reseller ${kode} diaktifkan kembali & log dibersihkan`
    );

    res.json({ ok: true, kode });
  } catch (e) {
    console.error("[dashboard] unblock reseller error:", e);
    res.json({ ok: false, message: e.message });
  }
});

module.exports = router;
