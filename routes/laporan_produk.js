// d:\Kerja\trx-monitor\routes\laporan_produk.js
const express = require("express");
const router = express.Router();
const productReportService = require("../services/product_report_service");
const ExcelJS = require('exceljs');

// Helper format rupiah
const formatRupiah = (num) => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(num);
};

router.get("/", async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    
    // Default tanggal hari ini (WIB)
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const sDate = start_date || today;
    const eDate = end_date || today;

    // Panggilan tunggal ini sudah mendapatkan semua data untuk laporan dan modal
    const reportData = await productReportService.getGroupedProductReport(sDate, eDate);
    
    // Data untuk modal sudah ada di dalam reportData. Kita hanya perlu memetakannya
    // ke struktur yang diharapkan oleh modal: { id, name, items }
    const groupsForModal = reportData.map(data => ({
      id: data.group_id,
      name: data.group_name,
      items: data.items
    }));

    res.render("laporan_produk/index", {
      title: "Laporan Produk per Modul",
      reportData,
      groups: groupsForModal, // Mengoper data yang sudah diolah
      start_date: sDate,
      end_date: eDate,
      date: sDate,
      formatRupiah,
      page: 'laporan-produk',
      csrfToken: req.csrfToken()
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error: " + err.message);
  }
});

// GET Export Excel
router.get("/export", async (req, res) => {
  try {
    const { start_date, end_date } = req.query;
    
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    const sDate = start_date || today;
    const eDate = end_date || today;

    const reportData = await productReportService.getGroupedProductReport(sDate, eDate);

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Laporan Produk');

    worksheet.columns = [
      { header: 'Grup Produk', key: 'group_name', width: 20 },
      { header: 'Kode Modul', key: 'kode_modul', width: 15 },
      { header: 'Nama Modul', key: 'nama_modul', width: 25 },
      { header: 'Total Trx', key: 'total_trx', width: 10 },
      { header: 'Sukses', key: 'sukses', width: 10 },
      { header: 'Total Pemakaian', key: 'total_pemakaian', width: 20, style: { numFmt: '#,##0' } },
    ];

    worksheet.getRow(1).font = { bold: true };

    reportData.forEach(group => {
      if (group.stats.length > 0) {
        group.stats.forEach(stat => {
          worksheet.addRow({
            group_name: group.group_name,
            kode_modul: stat.kode_modul,
            nama_modul: stat.nama_modul,
            total_trx: stat.total_trx,
            sukses: stat.sukses,
            total_pemakaian: stat.total_pemakaian
          });
        });
        
        // Baris kosong antar grup
        worksheet.addRow([]);
      }
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Laporan_Produk_${sDate}_${eDate}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error(err);
    res.status(500).send("Internal Server Error: " + err.message);
  }
});

// POST Add Group
router.post("/group", async (req, res) => {
  try {
    const { name } = req.body;
    if (name) await productReportService.addProductGroup(name);
    res.redirect("/laporan-produk");
  } catch (err) { res.status(500).send(err.message); }
});

// POST Update Group Name
router.post("/group/update", async (req, res) => {
  try {
    const { id, name } = req.body;
    if (id && name) await productReportService.updateProductGroup(id, name);
    res.redirect("/laporan-produk");
  } catch (err) { res.status(500).send(err.message); }
});

// POST Delete Group
router.post("/group/delete", async (req, res) => {
  try {
    const { id } = req.body;
    if (id) await productReportService.deleteProductGroup(id);
    res.redirect("/laporan-produk");
  } catch (err) { res.status(500).send(err.message); }
});

// POST Add Item to Group
router.post("/group/item", async (req, res) => {
  try {
    const { group_id, product_code } = req.body;
    if (group_id && product_code) {
      const codes = product_code.split(/[\r\n,\s]+/).map(s => s.trim()).filter(s => s.length > 0);
      for (const code of codes) {
        await productReportService.addProductGroupItem(group_id, code);
      }
    }
    res.redirect("/laporan-produk");
  } catch (err) { res.status(500).send(err.message); }
});

// POST Remove Item from Group
router.post("/group/item/delete", async (req, res) => {
  try {
    const { id } = req.body;
    if (id) await productReportService.removeProductGroupItem(id);
    res.redirect("/laporan-produk");
  } catch (err) { res.status(500).send(err.message); }
});

module.exports = router;
