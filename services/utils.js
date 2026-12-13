// d:\Kerja\trx-monitor\lib\utils.js
const db = require("../config/db");

function escapeSql(s) {
  if (s === null || s === undefined) return "NULL";
  if (typeof s === 'boolean') return s ? 1 : 0;
  if (typeof s === 'number') return s;
  return `'${String(s).replace(/'/g, "''")}'`;
}

async function getCfgNumber(key, fallback) {
  return new Promise((resolve) => {
    db.get(
      "SELECT value FROM config WHERE key = ? LIMIT 1",
      [key],
      (err, row) => {
        if (err || !row) return resolve(fallback);
        const v = Number(row.value);
        resolve(isNaN(v) ? fallback : v);
      }
    );
  });
}

function formatStatus(st) {
  switch (Number(st)) {
    case 0: return "Pending";
    case 1: return "Sukses";
    case 2: return "Proses";
    case 3: return "Gagal";
    default: return st;
  }
}

function formatDateTime(dt) {
  if (!dt) return "-";
  try {
    // Mengonversi tanggal ke objek Date.
    const d = new Date(dt);
    // Paksa format ke YYYY-MM-DD HH:mm:ss menggunakan metode UTC
    // untuk memastikan tidak ada konversi zona waktu oleh host.
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    const time = d.toISOString().substr(11, 8);
    return `${day}/${month}/${year}, ${time}`;
  } catch (e) {
    // Fallback jika terjadi error saat parsing tanggal
    return String(dt);
  }
}

module.exports = {
  escapeSql,
  getCfgNumber,
  formatStatus,
  formatDateTime,
};