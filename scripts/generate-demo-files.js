// scripts/generate-demo-files.js
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const mock = require('../services/mock_data');

async function generateSampleFiles() {
  const publicDir = path.join(__dirname, '..', 'public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  const transactions = mock.getTransactions().slice(0, 50);

  // 1. Generate Excel Sample
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Laporan Supplier');

  worksheet.columns = [
    { header: 'No Transaksi', key: 'trx_id', width: 18 },
    { header: 'Nomor Tujuan', key: 'tujuan', width: 18 },
    { header: 'Kode Produk', key: 'kode_produk', width: 15 },
    { header: 'Serial Number (SN)', key: 'sn', width: 25 },
    { header: 'Status Supplier', key: 'status', width: 15 },
    { header: 'Harga Beli (HPP)', key: 'harga_beli', width: 18 },
    { header: 'Waktu Transaksi', key: 'waktu', width: 22 }
  ];

  transactions.forEach((t, index) => {
    worksheet.addRow({
      trx_id: `SUP-${t.kode}`,
      tujuan: t.tujuan,
      kode_produk: t.kode_produk,
      sn: t.sn || `SN-MOCK-${1000 + index}`,
      status: t.status === 20 ? 'SUKSES' : (t.status === 2 ? 'PENDING' : 'GAGAL'),
      harga_beli: t.harga_beli,
      waktu: t.tgl_entri
    });
  });

  const xlsxPath = path.join(publicDir, 'sample_reconcile.xlsx');
  await workbook.xlsx.writeFile(xlsxPath);
  console.log(`[Demo] Generated Excel sample: ${xlsxPath}`);

  // 2. Generate CSV Sample
  const csvHeaders = 'No Transaksi,Nomor Tujuan,Kode Produk,Serial Number,Status,Harga Beli,Waktu\n';
  const csvRows = transactions.map((t, index) => {
    const sn = t.sn || `SN-MOCK-${1000 + index}`;
    const st = t.status === 20 ? 'SUKSES' : (t.status === 2 ? 'PENDING' : 'GAGAL');
    return `SUP-${t.kode},${t.tujuan},${t.kode_produk},${sn},${st},${t.harga_beli},${t.tgl_entri}`;
  }).join('\n');

  const csvPath = path.join(publicDir, 'sample_reconcile.csv');
  fs.writeFileSync(csvPath, csvHeaders + csvRows);
  console.log(`[Demo] Generated CSV sample: ${csvPath}`);
}

generateSampleFiles().catch(console.error);
