// d:\Kerja\trx-monitor\services\pending.js
const db = require("../config/db");
const sqlsvc = require("./sqlserver");
const mssql = require("mssql");
const telegram = require("./telegram");
const { getCfgNumber, formatDateTime, formatStatus } = require("./utils");

const activeAlerts = new Map(); // key: kode -> { interval, lastSentAt }

/* ============================================================
   FETCH TRANSAKSI LEBIH DARI threshold MENIT
   ============================================================ */
async function fetchOverdueTransactions(thresholdMinutes) {
  try {
    const q = `
      SELECT 
        kode,
        kode_produk,
        tujuan,
        status,
        tgl_status,
        tgl_entri,
        ket_modul,
        DATEDIFF(MINUTE, COALESCE(tgl_status, tgl_entri), GETDATE()) AS elapsed_minutes
      FROM transaksi
      WHERE status IN (0,2)
        AND DATEDIFF(MINUTE, COALESCE(tgl_status, tgl_entri), GETDATE()) >= ${Number(thresholdMinutes)}
    `;
    const rows = await sqlsvc.query(q);
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    console.error("[pending] fetchOverdueTransactions error:", e);
    return [];
  }
}

/* ============================================================
   SEND TELEGRAM NOTIFICATION
   ============================================================ */
async function sendPendingNotif(trx) {
  try {
    let productName = trx.kode_produk || trx.kode;
    console.log(`[pending] Raw tgl_entri for ${trx.kode}: ${trx.tgl_entri}`); // Added for debugging
    try {
      if (trx.kode_produk) {
        const pn = await sqlsvc.query(
          `SELECT nama FROM produk WHERE kode = @kode`,
          [{ name: 'kode', type: mssql.NVarChar, value: String(trx.kode_produk) }]
        );
        if (pn?.[0]?.nama) productName = pn[0].nama;
      }
    } catch {}

    const tglStatus = formatDateTime(trx.tgl_entri);
    const trxid = trx.kode ? trx.kode : "-";
    const modul = trx.ket_modul ? trx.ket_modul : "-";
    const text = `⚠️ <b>Transaksi Pending</b>
<b>Produk:</b> ${productName}
<b>TrxId:</b> ${trxid}
<b>Tujuan:</b> ${trx.tujuan}
<b>Status:</b> ${formatStatus(trx.status)}
<b>Jam:</b> ${tglStatus}
<b>Modul:</b> ${modul}

<b>Pending Lebih Dari 5 Menit</b>`;

    const r = await telegram.sendMessage(text);

    db.run(
      `INSERT INTO notif_log (kode, tujuan, status, message, waktu) VALUES (?, ?, ?, ?, datetime('now'))`,
      [trx.kode, trx.tujuan, trx.status, r.ok ? "sent" : r.message]
    );

    return r;
  } catch (e) {
    console.error("[pending] sendPendingNotif error:", e);
    try {
      db.run(
        `INSERT INTO notif_log (kode, tujuan, status, message, waktu) VALUES (?, ?, ?, ?, datetime('now'))`,
        [trx.kode, trx.tujuan, trx.status, e.message]
      );
    } catch {}
    return { ok: false, message: e.message };
  }
}

/* ============================================================
   CEK PENDING DAN NOTIFY BERULANG
   ============================================================ */
async function checkPendingAndNotify() {
  const thresholdMinutes = await getCfgNumber("notif_delay_minutes", 5);
  const repeatIntervalSeconds = await getCfgNumber("notif_repeat_seconds", 60);

  const overdue = await fetchOverdueTransactions(thresholdMinutes);
  const now = Date.now();

  for (const trx of overdue) {
    const kode = trx.kode;

    if (activeAlerts.has(kode)) continue;

    let fresh = trx;
    try {
      const freshRows = await sqlsvc.query(`
        SELECT kode, kode_produk, tujuan, status, tgl_status, tgl_entri, ket_modul
        FROM transaksi 
        WHERE kode = @kode
      `, [{ name: 'kode', type: mssql.NVarChar, value: String(kode) }]);
      
      if (freshRows?.[0]) fresh = freshRows[0];
    } catch {}

    await sendPendingNotif(fresh);

    const interval = setInterval(async () => {
      try {
        const rows = await sqlsvc.query(`
          SELECT kode, kode_produk, tujuan, status, tgl_status, tgl_entri, ket_modul
          FROM transaksi 
          WHERE kode = @kode
        `, [{ name: 'kode', type: mssql.NVarChar, value: String(kode) }]);

        if (!rows?.[0] || ![0, 2].includes(rows[0].status)) {
          clearInterval(interval);
          activeAlerts.delete(kode);
          console.log(`[pending] notifier stopped for ${kode}`);
          return;
        }

        await sendPendingNotif(rows[0]);
      } catch (e) {
        console.error(`[pending] interval error for ${kode}:`, e);
      }
    }, repeatIntervalSeconds * 1000);

    activeAlerts.set(kode, { interval, createdAt: now });
    console.log(`[pending] notifier started for kode=${kode}`);
  }
}

function stopAllNotifiers() {
  for (const [_, meta] of activeAlerts.entries()) {
    clearInterval(meta.interval);
  }
  activeAlerts.clear();
  console.log("[pending] all notifiers stopped");
}

module.exports = {
  checkPendingAndNotify,
  stopAllNotifiers,
  activeAlerts,
};