// services/monitor.js
const db = require("../config/db");
const sqlsvc = require("./sqlserver");
const pendingService = require("./pending");
const autoblockService = require("./autoblock"); // utils.js is now in services
const { escapeSql } = require("./utils");

let schedulerHandle = null;
let running = false;

/* ============================================================
   CLEAR LOG SAAT RESELLER DI-UNBLOCK
   ============================================================ */
async function clearBlockLogIfUnblocked() {
  try {
    db.all(
      `SELECT kode_reseller 
       FROM blocked_reseller_log 
       WHERE DATE(waktu) = DATE('now')
       GROUP BY kode_reseller`,
      [],
      async (err, rows) => {
        if (err || !rows) return;

        for (const r of rows) {
          const kode = r.kode_reseller;

          const check = await sqlsvc.query(`
            SELECT aktif FROM reseller WHERE kode = ${escapeSql(kode)}
          `);

          if (!check?.[0]) continue;

          if (Number(check[0].aktif) === 1) {
            // update unblocked_at
            db.run(
              `UPDATE blocked_reseller_log
               SET unblocked_at = datetime('now')
               WHERE kode_reseller = ? AND DATE(waktu) = DATE('now')`,
              [kode]
            );

            await telegram.sendMessage(
              `♻️ <b>Log Block Dibersihkan</b>
Reseller: ${kode}
Status: Diaktifkan kembali`
            );

            console.log(`[monitor] log cleared for reseller ${kode}`);
          }
        }
      }
    );
  } catch (e) {
    console.error("[monitor] clearBlockLogIfUnblocked error:", e);
  }
}

/* ============================================================
   MASTER SCHEDULER
   ============================================================ */
async function tickOnce() {
  // Cek koneksi SQL Server dulu agar tidak spam error jika belum dikonfigurasi
  const sqlCheck = await sqlsvc.testConnection();
  if (!sqlCheck.ok) return;

  await pendingService.checkPendingAndNotify();
  await autoblockService.checkAndAutoBlockReseller();
  await clearBlockLogIfUnblocked();
}

async function startScheduler(intervalMs = 30000) {
  if (running) return;
  running = true;

  console.log("[monitor] scheduler starting...");
  tickOnce();

  schedulerHandle = setInterval(() => {
    tickOnce();
  }, intervalMs);

  console.log(`[monitor] scheduler started (interval ${intervalMs} ms)`);
}

async function stopScheduler() {
  if (!running) return;
  running = false;

  if (schedulerHandle) clearInterval(schedulerHandle);

  pendingService.stopAllNotifiers();
  console.log("[monitor] scheduler stopped");
}

async function forceCheck() {
  await tickOnce();
}

module.exports = {
  startScheduler,
  stopScheduler,
  forceCheck,
  activeAlerts: pendingService.activeAlerts, // Tetap ekspor untuk dashboard
};
