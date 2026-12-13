// services/mock_data.js
/**
 * Mock Data Engine for TRX Monitor (Portfolio & Demo Mode)
 * Provides dynamic, realistic OtomaX transaction data, reseller balances,
 * module statuses, and financial metrics without requiring a live MSSQL instance.
 */

const products = [
  { kode: 'T10', nama: 'Telkomsel 10.000', harga_beli: 10150, harga_jual: 10450, modul: 'DIGIPOS-01' },
  { kode: 'T20', nama: 'Telkomsel 20.000', harga_beli: 20050, harga_jual: 20400, modul: 'DIGIPOS-01' },
  { kode: 'T50', nama: 'Telkomsel 50.000', harga_beli: 49800, harga_jual: 50350, modul: 'DIGIPOS-02' },
  { kode: 'T100', nama: 'Telkomsel 100.000', harga_beli: 98500, harga_jual: 99400, modul: 'DIGIPOS-02' },
  { kode: 'I10', nama: 'Indosat 10.000', harga_beli: 10100, harga_jual: 10375, modul: 'ISAT-H2H' },
  { kode: 'I25', nama: 'Indosat 25.000', harga_beli: 24750, harga_jual: 25200, modul: 'ISAT-H2H' },
  { kode: 'I50', nama: 'Indosat 50.000', harga_beli: 49200, harga_jual: 49950, modul: 'ISAT-H2H' },
  { kode: 'X10', nama: 'XL 10.000', harga_beli: 10200, harga_jual: 10500, modul: 'XL-VIP' },
  { kode: 'X25', nama: 'XL 25.000', harga_beli: 24800, harga_jual: 25300, modul: 'XL-VIP' },
  { kode: 'PLN20', nama: 'Token PLN 20.000', harga_beli: 20200, harga_jual: 20600, modul: 'PLN-API' },
  { kode: 'PLN50', nama: 'Token PLN 50.000', harga_beli: 50200, harga_jual: 50600, modul: 'PLN-API' },
  { kode: 'PLN100', nama: 'Token PLN 100.000', harga_beli: 100200, harga_jual: 100600, modul: 'PLN-API' },
  { kode: 'FF86', nama: 'Free Fire 86 Diamond', harga_beli: 11400, harga_jual: 12100, modul: 'GAME-VIP' },
  { kode: 'ML86', nama: 'Mobile Legends 86 Diamond', harga_beli: 19300, harga_jual: 20400, modul: 'GAME-VIP' },
  { kode: 'DANA10', nama: 'Saldo DANA 10.000', harga_beli: 10250, harga_jual: 10600, modul: 'EWALLET-01' },
  { kode: 'GOPAY20', nama: 'Saldo GoPay 20.000', harga_beli: 20300, harga_jual: 20700, modul: 'EWALLET-01' }
];

const resellers = [
  { kode: 'RS001', nama: 'Berkah Cellindo', saldo: 3450000, pengingat_saldo: 500000, aktif: 1 },
  { kode: 'RS002', nama: 'Mitra Flash Reload', saldo: 12800000, pengingat_saldo: 1000000, aktif: 1 },
  { kode: 'RS003', nama: 'Sentral Pulsa Jaya', saldo: 560000, pengingat_saldo: 200000, aktif: 1 },
  { kode: 'RS004', nama: 'Bintang Voucher', saldo: 8920000, pengingat_saldo: 500000, aktif: 1 },
  { kode: 'RS005', nama: 'Anugerah Cell', saldo: 120000, pengingat_saldo: 100000, aktif: 1 },
  { kode: 'RS006', nama: 'Surya Komunika', saldo: 14200000, pengingat_saldo: 2000000, aktif: 1 },
  { kode: 'RS007', nama: 'Prima Payment', saldo: 45000, pengingat_saldo: 50000, aktif: 0 },
  { kode: 'RS008', nama: 'Delta Tronik', saldo: 2150000, pengingat_saldo: 300000, aktif: 1 }
];

const modules = [
  { kode: 'DIGIPOS-01', nama: 'Digipos Telkomsel Primary', saldo: 28450000, aktif: 1 },
  { kode: 'DIGIPOS-02', nama: 'Digipos Telkomsel Backup', saldo: 14200000, aktif: 1 },
  { kode: 'ISAT-H2H', nama: 'Indosat API Switch', saldo: 18750000, aktif: 1 },
  { kode: 'XL-VIP', nama: 'XL Direct VIP Link', saldo: 11300000, aktif: 1 },
  { kode: 'PLN-API', nama: 'PLN Prepaid Host', saldo: 42600000, aktif: 1 },
  { kode: 'GAME-VIP', nama: 'Multi Game Gateway', saldo: 8900000, aktif: 1 },
  { kode: 'EWALLET-01', nama: 'E-Wallet Aggregator', saldo: 19500000, aktif: 1 }
];

// Generate dynamic transactions for today and recent days
function generateMockTransactions(count = 350) {
  const transactions = [];
  const now = new Date();
  const statuses = [20, 20, 20, 20, 20, 20, 20, 2, 40, 47, 50, 52]; // Weighted towards 20 (Success)

  for (let i = 1; i <= count; i++) {
    const prod = products[i % products.length];
    const res = resellers[i % resellers.length];
    const status = statuses[i % statuses.length];

    // Distribute time across today and past 3 days
    const minutesAgo = (count - i) * 6;
    const trxTime = new Date(now.getTime() - minutesAgo * 60 * 1000);
    const dateStr = trxTime.toISOString().slice(0, 10);
    const timeStr = trxTime.toTimeString().slice(0, 8);
    const fullDateTime = `${dateStr} ${timeStr}`;

    const destPrefix = prod.kode.startsWith('PLN') ? '32' : '08';
    const destination = `${destPrefix}${1000000000 + ((i * 1234567) % 8999999999)}`;
    const sn = status === 20 ? `SN${dateStr.replace(/-/g, '')}${100000 + i}` : '';

    transactions.push({
      kode: 1000000 + i,
      tgl_entri: fullDateTime,
      tgl_data: fullDateTime,
      tgl_status: fullDateTime,
      kode_produk: prod.kode,
      nama_produk: prod.nama,
      tujuan: destination,
      kode_reseller: res.kode,
      nama_reseller: res.nama,
      kode_modul: prod.modul,
      harga_beli: prod.harga_beli,
      harga: prod.harga_jual,
      laba: prod.harga_jual - prod.harga_beli,
      status: status,
      sn: sn,
      pengirim: 'WHATSAPP/TELEGRAM',
      status_text: getStatusText(status)
    });
  }

  return transactions;
}

function getStatusText(st) {
  switch (st) {
    case 2: return 'Pending';
    case 20: return 'Sukses';
    case 40: return 'Gagal';
    case 47: return 'Produk Gangguan';
    case 50: return 'Dibatalkan';
    case 52: return 'Tujuan Salah';
    case 53: return 'Luar Wilayah';
    default: return `Status ${st}`;
  }
}

// Cached mock data
let mockTransactions = generateMockTransactions(450);

// Generate mock mutations
function generateMockMutations(count = 80) {
  const mutations = [];
  const now = new Date();
  const types = ['TIKET DEPOSIT', 'DEPOSIT BANK BCA', 'DEPOSIT BANK MANDIRI', 'MANUAL ADMIN', 'TRANSFER SALDO'];

  for (let i = 1; i <= count; i++) {
    const res = resellers[i % resellers.length];
    const amount = (Math.floor((i * 73) % 40) + 1) * 50000 + (i % 999);
    const mTime = new Date(now.getTime() - (count - i) * 35 * 60 * 1000);
    const dateStr = mTime.toISOString().slice(0, 10);
    const timeStr = mTime.toTimeString().slice(0, 8);

    mutations.push({
      kode: 50000 + i,
      kode_reseller: res.kode,
      tanggal: `${dateStr} ${timeStr}`,
      jumlah: amount,
      keterangan: `${types[i % types.length]} #${1000 + i}`,
      kode_reseller_2: '',
      jenis: 'C',
      kode_transaksi: '',
      kode_outbox: '',
      saldo_akhir: res.saldo + amount,
      kode_pemakai: 'ADM01',
      wrkirim: '',
      kode_dompet: 'UTAMA'
    });
  }
  return mutations;
}

let mockMutations = generateMockMutations(120);

module.exports = {
  products,
  resellers,
  modules,
  getTransactions: () => mockTransactions,
  getMutations: () => mockMutations,
  getStatusText
};
