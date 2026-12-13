// C:/Addon/trx-monitor - Copy/services/auto_complaint.js
const sqlsvc = require("./sqlserver");
const sqlite = require("../config/db");
const telegram = require("./telegram");
const { getCfgNumber } = require("./utils");

// Menyimpan cache waktu notifikasi terakhir untuk setiap transaksi
// agar tidak mengirim notifikasi berulang kali dalam waktu singkat.
const lastNotifCache = new Map();

/**
 * Mengambil pemetaan kode modul ke chat_id dari database SQLite.
 * @returns {Promise<Map<string, string>>} Peta dari kode modul ke chat_id.
 */
async function getChatIdMap() {
  return new Promise((resolve) => {
    sqlite.all("SELECT kode, telegram_chat_id FROM modul_telegram", (err, rows) => {
      if (err) {
        console.error("[AutoComplaint] Gagal mengambil chat_id map:", err);
        return resolve(new Map());
      }
      const chatMap = new Map();
      rows.forEach(r => {
        if (r.kode && r.telegram_chat_id) {
          chatMap.set(r.kode, r.telegram_chat_id);
        }
      });
      resolve(chatMap);
    });
  });
}

/**
 * Memeriksa transaksi yang pending dan mengirimkan notifikasi.
 */
async function checkPendingTransactions() {
  // Ambil konfigurasi dari DB, dengan fallback ke 5 menit
  const pendingMinutes = await getCfgNumber("pending_minutes", 5);
  const notifInterval = await getCfgNumber("notif_interval", 5);

  console.log(`[AutoComplaint] Menjalankan pengecekan untuk transaksi pending > ${pendingMinutes} menit...`);

  try {
    // 1. Ambil transaksi yang statusnya 0 (Pending) dan lebih lama dari `pendingMinutes`
    // Query disesuaikan dengan skema tabel 'transaksi' yang diberikan
    const pendingTransactions = await sqlsvc.query(`
      SELECT 
        kode AS id_transaksi, 
        tgl_entri AS tanggal, 
        kode_modul AS modul, 
        tujuan, 
        kode_produk AS produk
      FROM transaksi
      WHERE status = 0 AND tgl_entri < DATEADD(minute, -${pendingMinutes}, GETDATE())
    `);

    if (pendingTransactions.length === 0) {
      return; // Tidak ada transaksi pending, selesai.
    }

    console.log(`[AutoComplaint] Ditemukan ${pendingTransactions.length} transaksi pending.`);

    // 2. Ambil mapping chat_id dari SQLite
    const chatMap = await getChatIdMap();
    if (chatMap.size === 0) {
      console.warn("[AutoComplaint] Tidak ada mapping chat_id modul yang ditemukan di SQLite.");
      return;
    }

    // 3. Proses setiap transaksi pending
    for (const trx of pendingTransactions) {
      const chatId = chatMap.get(trx.modul);
      if (!chatId) {
        continue; // Lewati jika modul tidak memiliki chat_id terdaftar
      }

      const now = Date.now();
      const lastNotifTime = lastNotifCache.get(trx.id_transaksi) || 0;

      // Cek apakah sudah waktunya mengirim notifikasi lagi (interval 5 menit)
      if (now - lastNotifTime > notifInterval * 60 * 1000) {
        const message = `
⚠️ **TRANSAKSI PENDING** ⚠️

**ID Transaksi:** \`${trx.id_transaksi}\`
**Waktu Entri:** \`${new Date(trx.tanggal).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}\`
**Modul:** \`${trx.modul}\`
**Produk:** \`${trx.produk}\`
**Tujuan:** \`${trx.tujuan}\`

Mohon untuk segera diperiksa.
        `.trim();

        console.log(`[AutoComplaint] Mengirim notifikasi untuk trx #${trx.id_transaksi} ke chat_id ${chatId}`);
        await telegram.sendMessageToChat(chatId, message);

        // Update cache waktu notifikasi terakhir
        lastNotifCache.set(trx.id_transaksi, now);
      }
    }
  } catch (err) {
    console.error("[AutoComplaint] Error saat memeriksa transaksi pending:", err.message);
  }
}

module.exports = { checkPendingTransactions };