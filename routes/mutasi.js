const express = require('express');
  const router = express.Router();
  const mutasiService = require('../services/mutasi');
  const multer = require('multer');
  const path = require('path');
  const fs = require('fs');
  const csv = require('csv-parser');
  const xlsx = require('xlsx');

  // Redirect /mutasi ke /mutasi/deposit
  router.get('/', (req, res) => {
    res.redirect('/mutasi/deposit');
  });

  // GET /mutasi/deposit
  router.get('/deposit', async (req, res) => {
    let deposits = [];
    let error = null;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 20;
    let totalPages = 1;
    // Ambil filter dari query
    const { kode_reseller, tanggal_awal, tanggal_akhir, keterangan } = req.query;
    const filters = { kode_reseller, tanggal_awal, tanggal_akhir, keterangan };
    try {
      // Hitung total data
      const totalData = await mutasiService.getDepositMutasiCount(filters);
      totalPages = Math.max(1, Math.ceil(totalData / limit));
      // Ambil data sesuai page
      deposits = await mutasiService.getDepositMutasi(limit, (page-1)*limit, filters);
    } catch (err) {
      error = 'Gagal mengambil data mutasi deposit';
      deposits = [];
    }
    res.render('mutasi/deposit', { deposits, error, page, totalPages, filters, csrfToken: req.csrfToken() });
  });

  // GET form cocokkan mutasi bank
  router.get('/cocokkan', async (req, res) => {
    // Ambil filter dari query
    const { kode_reseller, tanggal_awal, tanggal_akhir, keterangan, pageResults } = req.query;
    const filters = { kode_reseller, tanggal_awal, tanggal_akhir, keterangan };
    let mutasiList = [];
    let error = null;
    let results = null;
    let paginationResults = null;
    try {
      mutasiList = await mutasiService.getDepositMutasi(50, 0, filters);
      // Jika ada pencocokan hasil (misal: dari query string), lakukan paginasi kosong
      if (Array.isArray(results) && results.length > 0) {
        const pageRes = Math.max(1, parseInt(pageResults) || 1);
        const limitRes = 20;
        const totalPagesRes = Math.max(1, Math.ceil(results.length / limitRes));
        results = results.slice((pageRes-1)*limitRes, pageRes*limitRes);
        paginationResults = {
          currentPage: pageRes,
          totalPages: totalPagesRes
        };
      }
    } catch (err) {
      error = 'Gagal mengambil data mutasi deposit';
      mutasiList = [];
    }
    res.render('mutasi/cocokkan', { results, mutasiList, error, filters, csrfToken: req.csrfToken(), paginationResults });
  });

  // Setup multer for file upload
  const uploadDir = path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const upload = multer({ 
    dest: uploadDir,
    limits: { fileSize: 5 * 1024 * 1024 } // Limit 5MB per file
  });

  // POST cocokkan mutasi bank - Menerima multiple files
  router.post('/cocokkan', upload.array('mutasiFile', 10), async (req, res) => {
    const files = req.files;
    // Ambil filter dari body
    const { kode_reseller, tanggal_awal, tanggal_akhir, keterangan, _csrf } = req.body;
    const filters = { kode_reseller, tanggal_awal, tanggal_akhir, keterangan };
    let mutasiList = [];
    let error = null;
    try {
      mutasiList = await mutasiService.getDepositMutasi(50, 0, filters);
    } catch (err) {
      error = 'Gagal mengambil data mutasi deposit';
      mutasiList = [];
    }
    if (!files || files.length === 0) {
      return res.render('mutasi/cocokkan', { results: null, mutasiList, error: 'File belum dipilih atau gagal diupload.', filters, csrfToken: req.csrfToken(), paginationResults: null });
    }

    // DEBUG: Pastikan service loaded
    if (typeof mutasiService.cocokkanMutasiBank !== 'function') {
      console.error('[FATAL] mutasiService.cocokkanMutasiBank is NOT a function.');
      console.error('Available keys in mutasiService:', Object.keys(mutasiService));
      try { console.error('Loaded from:', require.resolve('../services/mutasi')); } catch(e){}
      return res.status(500).send('Terjadi kesalahan konfigurasi server (Fungsi Mutasi tidak ditemukan). Cek Console.');
    }

    try {
      let bankData = [];
      const filePromises = files.map(file => {
        return new Promise((resolve, reject) => {
          console.log(`[mutasi] Processing: ${file.originalname} (${file.mimetype})`);
          const lowerName = file.originalname.toLowerCase();
          const isCsv = file.mimetype.includes('csv') || lowerName.endsWith('.csv') || file.mimetype === 'text/plain';
          const isExcel = file.mimetype.includes('excel') || file.mimetype.includes('spreadsheet') || lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

          if (isCsv) {
            const rows = [];
            fs.createReadStream(file.path)
              .pipe(csv({ headers: false }))
              .on('error', (err) => reject(err))
              .on('data', (data) => rows.push(data))
              .on('end', () => {
                fs.unlinkSync(file.path); // Hapus file setelah dibaca
                resolve(rows);
              });
          } else if (isExcel) {
            const workbook = xlsx.readFile(file.path);
            const sheetName = workbook.SheetNames[0];
            const data = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
            fs.unlinkSync(file.path); // Hapus file setelah dibaca
            resolve(data);
          } else {
            fs.unlinkSync(file.path);
            reject(new Error(`Format file tidak didukung untuk ${file.originalname}`));
          }
        });
      });

      const allFilesData = await Promise.all(filePromises);
      // Jangan gabungkan data mentah, biarkan service yang memprosesnya
      const { results } = await mutasiService.cocokkanMutasiBank(allFilesData, mutasiList);
      
      res.render('mutasi/cocokkan', {
        results: results,
        mutasiList: [],
        error,
        filters,
        csrfToken: req.csrfToken(),
        paginationResults: null
      });

    } catch (err) {
      files.forEach(file => {
        if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      });
      console.error('[mutasi] Error processing files:', err);
      return res.status(500).send('Gagal memproses file: ' + err.message);
    }
  });

  // GET Debug Page
  router.get('/debug', (req, res) => {
    res.render('mutasi/debug', { 
      result: null, 
      error: null, 
      csrfToken: req.csrfToken() 
    });
  });

  // POST Debug File
  router.post('/debug', upload.single('debugFile'), async (req, res) => {
    const file = req.file;
    if (!file) {
      return res.render('mutasi/debug', { result: null, error: 'File wajib diupload', csrfToken: req.csrfToken() });
    }

    try {
      let fileContent = [];
      const lowerName = file.originalname.toLowerCase();
      const isCsv = file.mimetype.includes('csv') || lowerName.endsWith('.csv') || file.mimetype === 'text/plain';
      const isExcel = file.mimetype.includes('excel') || file.mimetype.includes('spreadsheet') || lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

      if (isCsv) {
        await new Promise((resolve, reject) => {
          fs.createReadStream(file.path)
            .pipe(csv({ headers: false }))
            .on('error', reject)
            .on('data', (data) => fileContent.push(data))
            .on('end', resolve);
        });
      } else if (isExcel) {
        const workbook = xlsx.readFile(file.path);
        const sheetName = workbook.SheetNames[0];
        fileContent = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
      }
      
      fs.unlinkSync(file.path);
      const debugResult = await mutasiService.debugFile(fileContent);
      res.render('mutasi/debug', { result: debugResult, error: null, csrfToken: req.csrfToken() });

    } catch (err) {
      if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      res.render('mutasi/debug', { result: null, error: 'Error: ' + err.message, csrfToken: req.csrfToken() });
    }
  });

  module.exports = router;
