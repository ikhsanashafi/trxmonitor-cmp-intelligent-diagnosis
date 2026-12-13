// d:\Kerja\trx-monitor\services\autoblock.js
const db = require("../config/db");
const sqlsvc = require("./sqlserver");
const mssql = require("mssql");
const telegram = require("./telegram");
const { getCfgNumber } = require("./utils");

/* ============================================================
   AUTO BLOCK RESELLER (1x PER HARI)
   ============================================================ */
async function checkAndAutoBlockReseller() {
  // ===============================
  // 🔧 CEK FITUR AUTO BLOCK AKTIF?
  // ===============================
  const autoblockEnabled = await getCfgNumber("autoblock_enabled", 0);
  if (autoblockEnabled !== 1) {
    // console.log("[autoblock] auto block dimatikan (OFF).");
    return; // stop seluruh proses auto-block
  }
  // ===============================

  const threshold = await getCfgNumber("block_threshold", 3);

  // ===============================
  // 🛡️ AMBIL WHITELIST
  // ===============================
  const whitelistRows = await new Promise((resolve) => {
    db.all(
      "SELECT kode_reseller FROM autoblock_whitelist",
      [],
      (err, rows) => resolve(rows || [])
    );
  });
  const whitelist = new Set(whitelistRows.map(r => r.kode_reseller));
  // ===============================


  const sql = `
    SELECT tujuan, kode_reseller
    FROM transaksi
    WHERE CAST(tgl_entri AS DATE) = CAST(GETDATE() AS DATE)
    GROUP BY tujuan, kode_reseller
  `;

  let rows = [];
  try {
    rows = await sqlsvc.query(sql);
  } catch (e) {
    console.error("[autoblock] checkAndAutoBlockReseller error:", e);
    return;
  }

  for (const r of rows) {
    const kodeReseller = r.kode_reseller;
    const tujuan = r.tujuan;

    if (!kodeReseller) continue;
    if (["000", "ADM", "SYSTEM"].includes(String(kodeReseller))) continue;

    // Lewati jika reseller ada di dalam whitelist
    if (whitelist.has(kodeReseller)) {
      // console.log(`[autoblock] skip block ${kodeReseller}, ada di whitelist.`);
      continue;
    }

    // ambil log hari ini
    const log = await new Promise((resolve) => {
      db.get(
        `SELECT id, unblocked_at, total FROM blocked_reseller_log 
         WHERE kode_reseller = ? AND DATE(waktu) = DATE('now') LIMIT 1`,
        [kodeReseller],
        (err, row) => resolve(row)
      );
    });

    let txCount = 0;

    if (log?.unblocked_at) {
      // hitung transaksi **setelah unblock**
      const txAfterUnblock = await sqlsvc.query(`
        SELECT COUNT(*) AS c
        FROM transaksi
        WHERE kode_reseller = @kode
          AND tujuan = @tujuan
          AND tgl_entri >= '${log.unblocked_at}'
      `, [
        { name: 'kode', type: mssql.NVarChar, value: kodeReseller },
        { name: 'tujuan', type: mssql.NVarChar, value: tujuan }
      ]);
      txCount = txAfterUnblock?.[0]?.c || 0;

      if (txCount < threshold) {
        // console.log(`[autoblock] skip block ${kodeReseller}, transaksi < ${threshold} setelah unblock`);
        continue;
      }
    } else if (log) {
      // sudah diblokir hari ini dan belum di-unblock → skip
      continue;
    } else {
      // belum pernah diblokir → hitung semua transaksi hari ini
      const txToday = await sqlsvc.query(`
        SELECT COUNT(*) AS c
        FROM transaksi
        WHERE kode_reseller = @kode
          AND tujuan = @tujuan
          AND CAST(tgl_entri AS DATE) = CAST(GETDATE() AS DATE)
      `, [
        { name: 'kode', type: mssql.NVarChar, value: kodeReseller },
        { name: 'tujuan', type: mssql.NVarChar, value: tujuan }
      ]);
      txCount = txToday?.[0]?.c || 0;

      if (txCount < threshold) continue;
    }

    // 🔴 Block reseller
    try {
      await sqlsvc.query(
        `UPDATE reseller SET aktif = 0 WHERE kode = @kode`,
        [{ name: 'kode', type: mssql.NVarChar, value: kodeReseller }]
      );

      db.run(
        `INSERT INTO blocked_reseller_log (kode_reseller, tujuan, total, waktu) 
         VALUES (?, ?, ?, datetime('now'))`,
        [kodeReseller, tujuan, txCount]
      );

      await telegram.sendMessage(
        `⛔ <b>Reseller Diblokir Otomatis</b>
Kode: ${kodeReseller}
Tujuan: ${tujuan}
Transaksi hari ini: ${txCount}`
      );

      console.log(
        `[autoblock] reseller ${kodeReseller} diblokir, total transaksi ${txCount}`
      );
    } catch (e) {
      console.error("[autoblock] block reseller error:", e);
    }
  }
}

module.exports = {
  checkAndAutoBlockReseller,
};