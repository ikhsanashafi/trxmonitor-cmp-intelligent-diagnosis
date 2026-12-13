const xlsx = require('xlsx');
const csv = require('csv-parser');
const fs = require('fs');
const sqlsvc = require('./sqlserver');
const supplierService = require('./supplier_service'); // To look up module codes if needed

// Helper to normalize status text from supplier file
function normalizeSupplierStatus(statusText) {
    if (!statusText) return 'UNKNOWN';
    const lower = String(statusText).toLowerCase();

    if (lower.includes('sukses') || lower.includes('berhasil')) {
        return 'SUKSES';
    }
    if (lower.includes('gagal') || lower.includes('dibatalkan') || lower.includes('salah') || lower.includes('gangguan')) {
        return 'GAGAL';
    }
    return 'PENDING/UNKNOWN'; // Default fallback
}

// Convert Otomax integer status to standardized string
function normalizeOtomaxStatus(statusCode) {
    if (statusCode == 20) return 'SUKSES';
    if (statusCode == 2) return 'PENDING'; // Optional, but useful context
    return 'GAGAL'; // 40, 50, etc.
}

async function parseFile(filePath, mimeType) {
    const records = [];

    if (mimeType.includes('csv') || filePath.endsWith('.csv')) {
        return new Promise((resolve, reject) => {
            fs.createReadStream(filePath)
                .pipe(csv())
                .on('data', (data) => {
                    // Normalize keys to lowercase to avoid case issues
                    const normalized = {};
                    Object.keys(data).forEach(k => normalized[k.toLowerCase()] = data[k]);
                    records.push(normalized);
                })
                .on('end', () => resolve(records))
                .on('error', (err) => reject(err));
        });
    } else {
        // Excel
        const workbook = xlsx.readFile(filePath);
        const sheetName = workbook.SheetNames[0];
        const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
        // Normalize
        rawData.forEach(row => {
            const normalized = {};
            Object.keys(row).forEach(k => normalized[k.toLowerCase()] = row[k]);
            records.push(normalized);
        });
        return records;
    }
}

async function compareTransactions(supplierId, filePath, mimeType, mapping, dateStr) {
    // 1. Parse File
    console.log(`[ReconcileService] Parsing file: ${filePath}`);
    const fileData = await parseFile(filePath, mimeType);
    console.log(`[ReconcileService] Text rows parsed: ${fileData.length}`);

    // 2. Extract standardized fields from file based on user mapping (or auto-detect)
    // We expect the user to tell us which columns are 'tujuan' and 'status' or we guess.
    const headers = Object.keys(fileData[0] || {});
    console.log(`[ReconcileService] Detected headers: ${headers.join(', ')}`);

    const findHeader = (preferred, candidates) => {
        // If user specified a mapping and it exists, use it
        if (preferred && headers.includes(preferred.toLowerCase())) return preferred.toLowerCase();

        // precise match check from candidates
        const found = headers.find(h => candidates.includes(h));
        if (found) return found;

        // fuzzy match (contains)
        const fuzzy = headers.find(h => candidates.some(c => h.includes(c)));
        return fuzzy || null;
    };

    const colTujuan = findHeader(mapping.col_tujuan, ['tujuan', 'nomor', 'no_hp', 'nohp', 'number', 'dest', 'id_pel', 'id_pelanggan', 'no tujuan', 'notujuan']);
    const colStatus = findHeader(mapping.col_status, ['status', 'keterangan', 'ket', 'state', 'stts']);
    const colVsn = findHeader(mapping.col_vsn, ['sn', 'vsn', 'serial', 'reff']);

    if (!colTujuan) {
        throw new Error(`Kolom Tujuan tidak ditemukan otomatis. Pastikan ada kolom bernama 'tujuan', 'nomor', 'no_hp', dll. (Kolom tersedia: ${headers.join(', ')})`);
    }

    const supplierTrxMap = new Map();

    fileData.forEach(row => {
        // Cleaning up the phone number
        let tujuan = row[colTujuan];
        if (tujuan) {
            tujuan = String(tujuan).replace(/[^0-9]/g, '');
            if (tujuan.startsWith('62')) tujuan = '0' + tujuan.substring(2);

            const rawStatus = row[colStatus];
            const normalizedStatus = normalizeSupplierStatus(rawStatus);
            const sn = row[colVsn] || '';

            // Handle duplicates in file? Use last or first? 
            // Usually we might have multiple try, but let's assume one unique per day per number for simplicity first, 
            // or store Array. For reconciliation, usually checking if ANY success exists for that number is key.
            if (!supplierTrxMap.has(tujuan)) {
                supplierTrxMap.set(tujuan, {
                    tujuan,
                    rawStatus,
                    status: normalizedStatus,
                    sn,
                    rawRow: row
                });
            } else {
                // If existing is failed and new is success, overwrite. 
                // Because usually we care if it EVENTUALLY succeeded.
                if (supplierTrxMap.get(tujuan).status !== 'SUKSES' && normalizedStatus === 'SUKSES') {
                    supplierTrxMap.set(tujuan, {
                        tujuan,
                        rawStatus,
                        status: normalizedStatus,
                        sn,
                        rawRow: row
                    });
                }
            }
        }
    });

    // 3. Fetch Otomax Transactions
    // We need to know which modules belong to this supplier to filter efficiently, 
    // OR we just fetch ALL transactions for that day matching the 'tujuan' list from the file.
    // Fetching by module is safer to avoid cross-supplier matches (e.g. HLR same number).

    const supplierModules = await supplierService.getSupplierModules(supplierId);
    const moduleCodes = supplierModules.map(m => m.module_code);

    // If no modules linked, we might return error or try to match strictly by Number only (risky)
    // For now assuming modules are linked.
    let otomaxTrx = [];
    if (moduleCodes.length > 0) {
        const codesStr = moduleCodes.map(c => `'${c}'`).join(',');
        const qry = `
            SELECT tgl_entri, kode_produk, tujuan, status, sn, kode_modul 
            FROM transaksi 
            WHERE kode_modul IN (${codesStr}) 
            AND tgl_entri >= '${dateStr} 00:00:00' 
            AND tgl_entri <= '${dateStr} 23:59:59'
        `;
        otomaxTrx = await sqlsvc.query(qry);
    }

    // 4. Perform Comparison
    const results = [];

    // Create map for Otomax data for O(1) lookup
    const otomaxMap = new Map(); // Key: tujuan
    otomaxTrx.forEach(trx => {
        // Similar to supplier, if duplicate purposes exist, prioritize SUCCESS
        const t = trx.tujuan;
        const s = normalizeOtomaxStatus(trx.status);

        if (!otomaxMap.has(t)) {
            otomaxMap.set(t, { ...trx, simpleStatus: s });
        } else {
            if (otomaxMap.get(t).simpleStatus !== 'SUKSES' && s === 'SUKSES') {
                otomaxMap.set(t, { ...trx, simpleStatus: s });
            }
        }
    });

    // A. Iterate Supplier Data (Check Matches & Missing in Otomax)
    supplierTrxMap.forEach((sVal, key) => {
        const oVal = otomaxMap.get(key);

        if (oVal) {
            // Exists in both -- Compare Status
            let matchType = 'MATCH';
            if (sVal.status === 'SUKSES' && oVal.simpleStatus === 'SUKSES') matchType = 'MATCH_SUCCESS';
            else if (sVal.status === 'GAGAL' && oVal.simpleStatus === 'GAGAL') matchType = 'MATCH_FAILED';
            else if (sVal.status === 'SUKSES' && oVal.simpleStatus !== 'SUKSES') matchType = 'MISMATCH_SUPPLIER_SUCCESS_OTOMAX_FAILED'; // CRITICAL
            else if (sVal.status === 'GAGAL' && oVal.simpleStatus === 'SUKSES') matchType = 'MISMATCH_SUPPLIER_FAILED_OTOMAX_SUCCESS'; // RECHECK

            results.push({
                tujuan: key,
                otomax: oVal,
                supplier: sVal,
                type: matchType
            });

            // Mark as processed needed? No, we can just iterate map keys.
            otomaxMap.delete(key);
        } else {
            // Missing in Otomax
            results.push({
                tujuan: key,
                otomax: null,
                supplier: sVal,
                type: 'MISSING_OTOMAX'
            });
        }
    });

    // B. Remaining Otomax Data (Missing in Supplier)
    otomaxMap.forEach((oVal, key) => {
        results.push({
            tujuan: key,
            otomax: oVal,
            supplier: null,
            type: 'MISSING_SUPPLIER'
        });
    });

    return {
        summary: {
            total_supplier: supplierTrxMap.size,
            total_otomax: otomaxTrx.length, // Raw count
            matches: results.filter(r => r.type.startsWith('MATCH')).length,
            mismatches: results.filter(r => r.type.startsWith('MISMATCH')).length,
            missing_otomax: results.filter(r => r.type === 'MISSING_OTOMAX').length,
            missing_supplier: results.filter(r => r.type === 'MISSING_SUPPLIER').length
        },
        mismatches_only: results.filter(r => !r.type.startsWith('MATCH')),
        all_results: results,
        detected_columns: {
            tujuan: colTujuan,
            status: colStatus,
            sn: colVsn
        }
    };
}

module.exports = {
    compareTransactions
};
