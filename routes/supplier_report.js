// d:\Kerja\trx-monitor\routes\supplier_report.js
const express = require("express");
const router = express.Router();
const supplierService = require("../services/supplier_service");
const { formatDateTime } = require("../services/utils");
const ExcelJS = require('exceljs');

// --- Helpers ---
const formatRupiah = (num) => {
  if (isNaN(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(num);
};

// Mencegah Excel/CSV Injection (Formula Injection)
const sanitizeExcelValue = (value) => {
  if (typeof value === 'string' && /^[\=\+\-\@]/.test(value)) {
    return "'" + value; // Paksa menjadi string text di Excel
  }
  return value;
};

// Fungsi penanganan error terpusat untuk rute ini
const handleError = (err, res, customMessage = "Terjadi kesalahan pada server.") => {
  console.error(err); // Log error asli untuk debugging
  // Hindari mengirimkan detail error ke client
  res.status(500).send(customMessage + " Silakan coba lagi nanti.");
};

// --- Rute ---

// GET Report Page
router.get("/", async (req, res) => {
  try {
    // Validasi input tanggal (opsional)
    const date = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

    const reportData = await supplierService.getModuleReport(date);
    const suppliersWithModules = await supplierService.getSuppliersWithModules();

    res.render("supplier_report/index", {
      title: "Laporan Pemakaian Modul",
      reportData,
      suppliers: suppliersWithModules,
      page: 'laporan-modul',
      date,
      csrfToken: req.csrfToken(),
      formatRupiah
    });
  } catch (err) {
    handleError(err, res, "Gagal memuat laporan modul.");
  }
});

// GET Export Excel
router.get("/export", async (req, res) => {
  try {
    const date = req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const reportData = await supplierService.getModuleReport(date);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Laporan Supplier');

    worksheet.columns = [
      { header: 'Supplier', key: 'supplier_name', width: 25 },
      { header: 'Modul', key: 'modules', width: 40 },
      { header: 'Trx Sukses', key: 'trx_sukses', width: 12 },
      { header: 'Trx Gagal', key: 'trx_gagal', width: 12 },
      { header: 'Saldo Awal', key: 'saldo_awal', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Penambahan', key: 'penambahan', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Keterangan', key: 'keterangan', width: 30 },
      { header: 'Total Saldo', key: 'total_saldo', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Pakai Sukses', key: 'pemakaian_sukses', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Pakai Pending', key: 'pemakaian_pending', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Stok Akhir', key: 'stok_akhir', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Saldo Real', key: 'saldo_real', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Selisih', key: 'selisih', width: 15, style: { numFmt: '#,##0' } },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F81BD' } };
    worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

    reportData.forEach(row => {
      const modulesStr = row.modules.map(m => {
        const label = (m.label && m.label !== m.code) ? ` (${m.label})` : '';
        return `${m.code}${label} : ${formatRupiah(m.pemakaian)} [S:${m.trx_sukses} / G:${m.trx_gagal}]`;
      }).join('\n');

      worksheet.addRow({
        supplier_name: sanitizeExcelValue(row.supplier_name),
        modules: modulesStr,
        trx_sukses: row.trx_sukses,
        trx_gagal: row.trx_gagal,
        saldo_awal: row.saldo_awal,
        penambahan: row.penambahan,
        keterangan: row.keterangan || '',
        total_saldo: row.total_saldo,
        pemakaian_sukses: row.pemakaian_sukses,
        pemakaian_pending: row.pemakaian_pending,
        stok_akhir: row.stok_akhir,
        saldo_real: row.saldo_real,
        selisih: row.selisih
      }).eachCell((cell) => {
        cell.alignment = { vertical: 'top', wrapText: cell.address.includes('B') };
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Laporan_Supplier_${date}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    handleError(err, res, "Gagal mengekspor laporan.");
  }
});

// POST Add Supplier
router.post("/supplier", async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).send("Nama supplier tidak valid.");
    }
    await supplierService.addSupplier(name.trim());
    res.redirect("/laporan-modul");
  } catch (err) {
    handleError(err, res, "Gagal menambahkan supplier.");
  }
});

// POST Update Supplier Name
router.post("/supplier/update", async (req, res) => {
  try {
    const { id, name } = req.body;
    if (!id || isNaN(parseInt(id, 10))) {
      return res.status(400).send("ID supplier tidak valid.");
    }
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).send("Nama supplier tidak valid.");
    }
    await supplierService.updateSupplier(parseInt(id, 10), name.trim());
    res.redirect("/laporan-modul");
  } catch (err) {
    handleError(err, res, "Gagal memperbarui supplier.");
  }
});

// POST Delete Supplier
router.post("/supplier/delete", async (req, res) => {
  try {
    const { id } = req.body;
    if (!id || isNaN(parseInt(id, 10))) {
      return res.status(400).send("ID supplier tidak valid.");
    }
    await supplierService.deleteSupplier(parseInt(id, 10));
    res.redirect("/laporan-modul");
  } catch (err) {
    handleError(err, res, "Gagal menghapus supplier.");
  }
});

// POST Add Module to Supplier
router.post("/supplier/modul", async (req, res) => {
  try {
    const { supplier_id, module_code } = req.body;
    if (!supplier_id || isNaN(parseInt(supplier_id, 10))) {
      return res.status(400).send("ID supplier tidak valid.");
    }
    if (!module_code || typeof module_code !== 'string' || module_code.trim().length === 0) {
      return res.status(400).send("Kode modul tidak boleh kosong.");
    }
    const codes = module_code.split(/[\r\n,\s]+/).map(s => s.trim()).filter(Boolean);
    if (codes.length === 0) {
      return res.status(400).send("Tidak ada kode modul yang valid untuk ditambahkan.");
    }

    // Optimasi: Jalankan query secara paralel menggunakan Promise.all
    await Promise.all(codes.map(code => supplierService.addSupplierModule(parseInt(supplier_id, 10), code)));

    res.redirect("/laporan-modul");
  } catch (err) {
    handleError(err, res, "Gagal menambahkan modul ke supplier.");
  }
});

// POST Remove Module from Supplier
router.post("/supplier/modul/delete", async (req, res) => {
  try {
    const { id } = req.body;
    if (!id || isNaN(parseInt(id, 10))) {
      return res.status(400).send("ID modul tidak valid.");
    }
    await supplierService.removeSupplierModule(parseInt(id, 10));
    res.redirect("/laporan-modul");
  } catch (err) {
    handleError(err, res, "Gagal menghapus modul dari supplier.");
  }
});

// POST Set Deposit Manual
router.post("/deposit", async (req, res) => {
  try {
    const { supplier_id, date, amount, description } = req.body;

    if (!supplier_id || isNaN(parseInt(supplier_id, 10))) {
      return res.status(400).send("ID supplier tidak valid.");
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).send("Format tanggal tidak valid. Gunakan YYYY-MM-DD.");
    }

    const val = parseFloat(String(amount).replace(/[^0-9.-]+/g, ""));
    if (isNaN(val)) {
      return res.status(400).send("Jumlah deposit tidak valid.");
    }

    await supplierService.setSupplierDeposit(parseInt(supplier_id, 10), date, val, description);
    res.redirect(`/laporan-modul?date=${date}`);
  } catch (err) {
    handleError(err, res, "Gagal mengatur deposit manual.");
  }
});

module.exports = router;
