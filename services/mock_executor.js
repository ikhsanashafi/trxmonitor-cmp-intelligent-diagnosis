// services/mock_executor.js
/**
 * Mock Query Executor for TRX Monitor (Demo & Portfolio Mode)
 * Parses and responds to SQL queries with rich mock datasets.
 */

const mock = require('./mock_data');

function executeMockQuery(sql, params = []) {
  const normalizedSql = sql.replace(/\s+/g, ' ').trim();
  const lowerSql = normalizedSql.toLowerCase();

  // Helper to extract param value
  const getParam = (name) => {
    const p = params.find(item => item.name === name);
    return p ? p.value : null;
  };

  let transactions = mock.getTransactions();
  let mutations = mock.getMutations();
  let resellers = mock.resellers;
  let modules = mock.modules;
  let products = mock.products;

  // 1. Pending count for dashboard
  if (lowerSql.includes('select count(*) as c from transaksi where status in (0,2)') ||
      lowerSql.includes('select count(*) as c from transaksi where status in (0, 2)')) {
    const count = transactions.filter(t => [0, 2].includes(t.status)).length;
    return [{ c: count }];
  }

  // 2. Single transaction lookup by kode
  if (lowerSql.includes('from transaksi') && lowerSql.includes('where kode = @kode')) {
    const kode = getParam('kode');
    const trx = transactions.find(t => String(t.kode) === String(kode));
    if (trx) {
      return [{
        kode_produk: trx.kode_produk,
        tgl_entri: trx.tgl_entri
      }];
    }
    return [];
  }

  // 3. Monitor: Total Rows Count
  if (lowerSql.includes('select count_big(1) as c from transaksi') ||
      (lowerSql.includes('select count(') && lowerSql.includes('from transaksi'))) {
    const filtered = filterTransactions(transactions, params);
    return [{ c: filtered.length }];
  }

  // 4. Monitor: Summary (Pending, Success, Failed, Laba, Omset)
  if (lowerSql.includes('sum(case when status = 2 then 1 else 0 end) as pending') ||
      lowerSql.includes('totallaba')) {
    const filtered = filterTransactions(transactions, params);
    let pending = 0, success = 0, failed = 0;
    let totalLaba = 0, totalHargaJual = 0, totalHargaBeli = 0;

    for (const t of filtered) {
      if (t.status === 2) pending++;
      else if (t.status === 20) {
        success++;
        totalLaba += t.laba;
        totalHargaJual += t.harga;
        totalHargaBeli += t.harga_beli;
      } else {
        failed++;
      }
    }
    return [{
      pending,
      success,
      failed,
      totalLaba,
      totalHargaJual,
      totalHargaBeli
    }];
  }

  // 5. Monitor: Hourly Breakdown Chart
  if (lowerSql.includes('datepart(hour, tgl_entri)') || lowerSql.includes('as jam')) {
    const hourlyData = [];
    for (let h = 0; h < 24; h++) {
      const jamStr = String(h).padStart(2, '0');
      // Generate nice bell curve of transactions
      const base = Math.max(2, Math.floor(Math.sin((h / 24) * Math.PI) * 28 + (h % 3) * 2));
      const success = Math.floor(base * 0.88);
      const pending = h > 18 ? 2 : (h % 5 === 0 ? 1 : 0);
      const failed = base - success - pending;

      hourlyData.push({
        jam: jamStr,
        sukses: success,
        pending: pending,
        gagal: Math.max(0, failed),
        total_trx: base,
        total_omset: success * 32500,
        total_laba: success * 450
      });
    }
    return hourlyData;
  }

  // 6. Monitor: Paginated Transaction Rows
  if (lowerSql.includes('from transaksi') && lowerSql.includes('offset')) {
    const filtered = filterTransactions(transactions, params);
    const offset = getParam('offset') || 0;
    const perpage = getParam('perpage') || 10;
    const paged = filtered.slice(offset, offset + perpage);
    return paged;
  }

  // 7. Product Report
  if (lowerSql.includes('laporan_produk') || (lowerSql.includes('from transaksi') && lowerSql.includes('group by kode_produk'))) {
    const prodMap = {};
    transactions.forEach(t => {
      if (!prodMap[t.kode_produk]) {
        prodMap[t.kode_produk] = {
          kode_produk: t.kode_produk,
          nama_produk: t.nama_produk,
          total_trx: 0,
          sukses: 0,
          gagal: 0,
          pending: 0,
          total_omset: 0,
          total_hpp: 0,
          total_laba: 0
        };
      }
      prodMap[t.kode_produk].total_trx++;
      if (t.status === 20) {
        prodMap[t.kode_produk].sukses++;
        prodMap[t.kode_produk].total_omset += t.harga;
        prodMap[t.kode_produk].total_hpp += t.harga_beli;
        prodMap[t.kode_produk].total_laba += t.laba;
      } else if (t.status === 2) {
        prodMap[t.kode_produk].pending++;
      } else {
        prodMap[t.kode_produk].gagal++;
      }
    });
    return Object.values(prodMap).sort((a, b) => b.total_trx - a.total_trx);
  }

  // 8. Reseller queries
  if (lowerSql.includes('from reseller')) {
    if (lowerSql.includes('count(')) {
      return [{ c: resellers.length }];
    }
    const kodeParam = getParam('kode');
    if (kodeParam) {
      return resellers.filter(r => r.kode === kodeParam);
    }
    return resellers;
  }

  // 9. Unblock / Update Reseller
  if (lowerSql.includes('update reseller')) {
    const kodeParam = getParam('kode');
    if (kodeParam) {
      const res = resellers.find(r => r.kode === kodeParam);
      if (res) res.aktif = 1;
    }
    return [{ rowsAffected: [1] }];
  }

  // 10. Modul Queries
  if (lowerSql.includes('from modul')) {
    return modules;
  }

  // 11. Mutasi Queries
  if (lowerSql.includes('from mutasi')) {
    if (lowerSql.includes('count(')) {
      return [{ c: mutations.length }];
    }
    return mutations.slice(0, 25);
  }

  // 12. Reconcile Internal Query
  if (lowerSql.includes('from transaksi') && (lowerSql.includes('sn') || lowerSql.includes('tujuan'))) {
    return transactions.slice(0, 100).map(t => ({
      kode: t.kode,
      tujuan: t.tujuan,
      sn: t.sn,
      status: t.status,
      harga_beli: t.harga_beli,
      tgl_entri: t.tgl_entri
    }));
  }

  // Default fallback for any other SELECT
  if (lowerSql.startsWith('select')) {
    return transactions.slice(0, 15);
  }

  return [];
}

function filterTransactions(transactions, params) {
  let list = [...transactions];

  const getParam = (name) => {
    const p = params.find(item => item.name === name);
    return p ? p.value : null;
  };

  const kodeProduk = getParam('kode_produk');
  if (kodeProduk) {
    const cleaned = String(kodeProduk).replace(/%/g, '').toLowerCase();
    list = list.filter(t => t.kode_produk.toLowerCase().includes(cleaned));
  }

  const tujuan = getParam('tujuan');
  if (tujuan) {
    const cleaned = String(tujuan).replace(/%/g, '');
    list = list.filter(t => t.tujuan.includes(cleaned));
  }

  const reseller = getParam('reseller');
  if (reseller) {
    const cleaned = String(reseller).replace(/%/g, '').toLowerCase();
    list = list.filter(t => t.kode_reseller.toLowerCase().includes(cleaned));
  }

  const modul = getParam('modul');
  if (modul) {
    const cleaned = String(modul).replace(/%/g, '').toLowerCase();
    list = list.filter(t => t.kode_modul.toLowerCase().includes(cleaned));
  }

  return list;
}

module.exports = {
  executeMockQuery
};
