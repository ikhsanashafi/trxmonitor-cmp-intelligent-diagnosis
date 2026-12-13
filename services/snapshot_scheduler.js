const cron = require('node-cron');
const { saveStockSnapshot } = require('./stock_service');

function formatDate(date) {
  const d = new Date(date);
  let month = '' + (d.getMonth() + 1);
  let day = '' + d.getDate();
  const year = d.getFullYear();

  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;

  return [year, month, day].join('-');
}

function start() {
  // Jadwal berjalan setiap hari pukul 23:59
  // Format: 'menit jam hari-bulan bulan hari-minggu'
  cron.schedule('59 23 * * *', async () => {
    const today = formatDate(new Date());
    console.log(`[Scheduler] Memulai snapshot stok otomatis untuk tanggal ${today}...`);
    const result = await saveStockSnapshot(today);
    console.log(`[Scheduler] ${result.message}`);
  }, {
    scheduled: true,
    timezone: "Asia/Jakarta" // PENTING: Sesuaikan dengan zona waktu server Anda
  });

  console.log('[Scheduler] Penjadwal snapshot stok harian telah dimulai.');
}

module.exports = { start };