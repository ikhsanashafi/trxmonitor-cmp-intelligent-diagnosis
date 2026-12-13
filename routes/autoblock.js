// routes/autoblock.js
const express = require("express");
const router = express.Router();
const db = require("../config/db");
const sqlsvc = require("../services/sqlserver");
const mssql = require("mssql");
const telegram = require("../services/telegram");

// ======================================================================
// GET: Halaman Setting AutoBlock
// ======================================================================
router.get("/", async (req, res) => {
  try {
    // status ON/OFF
    const autoblock_enabled = await new Promise((resolve) => {
      db.get(
        "SELECT value FROM config WHERE key='autoblock_enabled'",
        [],
        (err, row) => resolve(row ? parseInt(row.value) : 0)
      );
    });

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

    // daftar reseller yang di-whitelist
    const whitelist = await new Promise((resolve) => {
      db.all(
        "SELECT kode_reseller FROM autoblock_whitelist ORDER BY kode_reseller",
        [],
        (err, rows) => resolve(rows || [])
      );
    });

    res.render("autoblock", {
      autoblock_enabled,
      whitelist,
      blockedResellers,
      csrfToken: req.csrfToken()
    });
  } catch (e) {
    console.error("[autoblock] GET error:", e);
    res.status(500).send("Internal Server Error");
  }
});

// ======================================================================
// POST: Toggle AutoBlock ON/OFF
// ======================================================================
router.post("/toggle", (req, res) => {
  let { enabled } = req.body;
  enabled = Number(enabled);

  if (enabled !== 0 && enabled !== 1)
    return res.json({ ok: false, message: "enabled harus 0 atau 1" });

  db.run(
    "INSERT OR REPLACE INTO config (key, value) VALUES ('autoblock_enabled', ?)",
    [enabled],
    (err) => {
      if (err) return res.json({ ok: false, message: err.message });
      res.json({ ok: true, enabled });
    }
  );
});

// ======================================================================
// POST: Tambah WhiteList
// ======================================================================
router.post("/whitelist/add", (req, res) => {
  const { kode_reseller } = req.body;

  if (!kode_reseller)
    return res.json({ ok: false, message: "kode_reseller kosong" });

  db.run(
    `INSERT INTO autoblock_whitelist (kode_reseller)
     VALUES (?)`,
    [kode_reseller],
    (err) => {
      if (err)
        return res.json({ ok: false, message: err.message });

      return res.json({ ok: true, kode_reseller });
    }
  );
});

// ======================================================================
// POST: Hapus WhiteList
// ======================================================================
router.post("/whitelist/delete", (req, res) => {
  const { kode_reseller } = req.body;

  db.run(
    "DELETE FROM autoblock_whitelist WHERE kode_reseller = ?",
    [kode_reseller],
    (err) => {
      if (err)
        return res.json({ ok: false, message: err.message });

      return res.json({ ok: true, kode_reseller });
    }
  );
});

// ======================================================================
// POST: Unblock Reseller (hapus dari blocked_reseller_log hari ini)
// ======================================================================
router.post("/unblock", async (req, res) => {
  const { kode_reseller } = req.body;

  if (!kode_reseller)
    return res.json({ ok: false, message: "kode_reseller tidak boleh kosong" });

  try {
    // 1. Update status di SQL Server menjadi AKTIF
    await sqlsvc.query(
      `UPDATE reseller SET aktif = 1 WHERE kode = @kode`,
      [{ name: 'kode', type: mssql.NVarChar, value: kode_reseller }]
    );

    // 2. Hapus dari log pemblokiran lokal (SQLite)
    await new Promise((resolve, reject) => {
      db.run(
        `DELETE FROM blocked_reseller_log 
         WHERE kode_reseller = ? 
           AND DATE(waktu) = DATE('now')`,
        [kode_reseller],
        (err) => {
          if (err) return reject(new Error(`Gagal hapus log: ${err.message}`));
          resolve();
        }
      );
    });

    // 3. Kirim notifikasi ke Telegram
    const message = `♻️ Unblock Notification \n\nReseller *${kode_reseller}* telah diaktifkan kembali.`;
    await telegram.sendMessage(message);

    return res.json({ ok: true, message: `Reseller ${kode_reseller} berhasil diaktifkan kembali.` });
  } catch (e) {
    console.error(`[unblock] Gagal unblock reseller ${kode_reseller}:`, e);
    return res.status(500).json({ ok: false, message: e.message });
  }
});



module.exports = router;
