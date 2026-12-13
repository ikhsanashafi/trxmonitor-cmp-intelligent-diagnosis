const express = require('express');
const router = express.Router();
const multer = require('multer');
const upload = multer({ dest: 'uploads/' });
const supplierService = require('../services/supplier_service');
const reconcileService = require('../services/reconcile_service');
const fs = require('fs');

// GET /reconcile
router.get('/', async (req, res) => {
    try {
        let suppliers = await supplierService.getSuppliers();
        // Seed default suppliers if none exist (for demo mode)
        if (!suppliers || suppliers.length === 0) {
            await supplierService.addSupplier('DIGIPOS TELKOMSEL');
            await supplierService.addSupplier('INDOSAT H2H');
            await supplierService.addSupplier('XL VIP SERVER');
            suppliers = await supplierService.getSuppliers();
        }
        res.render('reconcile/index', {
            suppliers,
            title: 'Rekonsiliasi Transaksi',
            page: 'reconcile',
            csrfToken: req.csrfToken()
        });
    } catch (err) {
        console.error(err);
        res.status(500).send("Server Error");
    }
});

// GET /reconcile/download-sample
router.get('/download-sample', (req, res) => {
    const samplePath = path.join(__dirname, '..', 'public', 'sample_reconcile.csv');
    if (fs.existsSync(samplePath)) {
        res.download(samplePath, 'sample_laporan_supplier.csv');
    } else {
        res.status(404).send('Sample file not found');
    }
});

// POST /reconcile/compare
router.post('/compare', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        console.log(`[Reconcile] Request received. Supplier: ${req.body.supplier_id}, Date: ${req.body.date}`);
        console.log(`[Reconcile] File: ${req.file.originalname}, Path: ${req.file.path}, Mime: ${req.file.mimetype}`);

        const { supplier_id, date, col_tujuan, col_status, col_vsn } = req.body;
        const filePath = req.file.path;
        const mimeType = req.file.mimetype || req.file.originalname;

        const mapping = {
            col_tujuan: col_tujuan || 'tujuan',
            col_status: col_status || 'status',
            col_vsn: col_vsn || 'sn'
        };

        const result = await reconcileService.compareTransactions(supplier_id, filePath, mimeType, mapping, date);

        // Cleanup uploaded file
        fs.unlink(filePath, (err) => {
            if (err) console.error("Failed to delete temp file:", err);
        });

        res.json(result);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
